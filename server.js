const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const ADMIN_ID = process.env.ADMIN_ID || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'changeme';
const SLOTS = 30;
const SHIRTS = { m: ['#3f7fd9', '#2f9e6b'], f: ['#e85d8f', '#8a5be0'] };

const DATA = path.join(__dirname, 'data'), UPLOADS = path.join(__dirname, 'uploads'), DB = path.join(DATA, 'frames.json'), ADMIN_DB = path.join(DATA, 'admin.json');
fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(UPLOADS, { recursive: true });
const loadFrames = () => { try { return JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { return {}; } };
const saveFrames = (f) => fs.writeFileSync(DB, JSON.stringify(f, null, 2));
const removeFile = (n) => { if (n) fs.unlink(path.join(UPLOADS, path.basename(n)), () => {}); };
function verifyAdminPassword(pw) {
  if (typeof pw !== 'string') return false;
  try {
    const rec = JSON.parse(fs.readFileSync(ADMIN_DB, 'utf8'));
    if (rec && rec.salt && rec.hash) {
      const derived = crypto.scryptSync(pw, rec.salt, 64);
      const expected = Buffer.from(rec.hash, 'hex');
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    }
  } catch {}
  return pw === ADMIN_PASSWORD;
}
function saveAdminPassword(newPw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(newPw, salt, 64).toString('hex');
  fs.writeFileSync(ADMIN_DB, JSON.stringify({ salt, hash }, null, 2));
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });
const tokens = new Set();
const players = {};
let handPair = null;
let movieMode = false;
const seated = new Set();
const chatHistory = [];
const syncMovieOff = () => {
  if (!seated.size && movieMode) {
    movieMode = false;
    io.emit('movieMode', { active: false });
  }
};

app.use(express.json());
const auth = (req, res, next) => (tokens.has(req.headers['x-token']) ? next() : res.status(401).json({ error: 'Login required' }));

app.post('/api/admin/login', (req, res) => {
  const { id, password } = req.body || {};
  if (id === ADMIN_ID && verifyAdminPassword(password)) {
    const t = crypto.randomBytes(24).toString('hex'); tokens.add(t); return res.json({ token: t });
  }
  setTimeout(() => res.status(401).json({ error: 'Wrong ID or password' }), 600);
});

app.post('/api/admin/password', auth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!verifyAdminPassword(currentPassword)) return res.status(400).json({ error: 'Current password is wrong' });
  if (typeof newPassword !== 'string' || newPassword.length < 4 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be 4-128 characters' });
  }
  saveAdminPassword(newPassword);
  res.json({ ok: true });
});

const upload = multer({
  storage: multer.diskStorage({ destination: UPLOADS, filename: (r, f, cb) => cb(null, Date.now() + path.extname(f.originalname).toLowerCase()) }),
  limits: { fileSize: 80 * 1024 * 1024 },
  fileFilter: (r, f, cb) => cb(null, /^(image|video)\//.test(f.mimetype))
});

app.use('/uploads', express.static(UPLOADS));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/frames', (req, res) => res.json(loadFrames()));
app.get('/api/models', (req, res) => {
  const dir = path.join(__dirname, 'public', 'models');
  const has = (f) => fs.existsSync(path.join(dir, f));
  res.json({
    m: has('male.glb') ? 'glb' : has('male_idle.fbx') ? 'fbx' : null,
    f: has('female.glb') ? 'glb' : has('female_idle.fbx') ? 'fbx' : null
  });
});

app.post('/api/admin/frame', auth, upload.single('photo'), (req, res) => {
  const slot = parseInt(req.body.slot, 10);
  if (!(slot >= 0 && slot < SLOTS)) return res.status(400).json({ error: 'Bad slot' });
  const frames = loadFrames(), old = frames[slot] || null;
  const caption = (req.body.caption || '').slice(0, 200), text = (req.body.text || '').slice(0, 600);
  if (req.file) {
    removeFile(old && (old.file || old.image));
    frames[slot] = { type: req.file.mimetype.startsWith('video/') ? 'video' : 'image', file: req.file.filename, caption };
  } else if (text.trim()) {
    removeFile(old && (old.file || old.image));
    frames[slot] = { type: 'note', text, caption };
  } else if (old) old.caption = caption;
  else return res.status(400).json({ error: 'Add a photo, video or note first' });
  saveFrames(frames); io.emit('frames', frames); res.json({ ok: true });
});

app.delete('/api/admin/frame/:slot', auth, (req, res) => {
  const frames = loadFrames(), f = frames[req.params.slot];
  removeFile(f && (f.file || f.image)); delete frames[req.params.slot];
  saveFrames(frames); io.emit('frames', frames); res.json({ ok: true });
});

app.post('/api/admin/kick', auth, (req, res) => {
  Object.keys(players).forEach((id) => { const s = io.sockets.sockets.get(id); if (s) { s.emit('kicked'); s.disconnect(true); } });
  res.json({ ok: true });
});

app.post('/api/admin/kick/:id', auth, (req, res) => {
  const id = req.params.id;
  const s = io.sockets.sockets.get(id);
  if (!s || !players[id]) return res.status(404).json({ error: 'Visitor not found' });
  s.emit('kicked');
  s.disconnect(true);
  res.json({ ok: true });
});

io.on('connection', (socket) => {
  const a = socket.handshake.auth || {};
  if (tokens.has(a.token)) return socket.emit('init', { you: null, players, frames: loadFrames(), handPair, seated: [...seated], movieMode }); // admin watches, does not play
  const clientId = typeof a.clientId === 'string' ? a.clientId.slice(0, 48) : '';
  if (clientId) {
    for (const [oldId, oldP] of Object.entries(players)) {
      if (oldP.clientId === clientId) {
        const oldSock = io.sockets.sockets.get(oldId);
        delete players[oldId];
        if (handPair && handPair.includes(oldId)) { handPair = null; io.emit('hand', { pair: null }); }
        io.emit('left', oldId);
        if (oldSock) oldSock.disconnect(true);
      }
    }
  }
  if (Object.keys(players).length >= 2) { socket.emit('full'); return socket.disconnect(true); }
  const gender = a.gender === 'f' ? 'f' : 'm';
  const name = String(a.name || 'Guest').replace(/[<>]/g, '').trim().slice(0, 16) || 'Guest';
  const same = Object.values(players).filter((p) => p.gender === gender).length;
  const sx = typeof a.x === 'number' && Number.isFinite(a.x) ? a.x : (Object.keys(players).length ? 1.4 : -1.4);
  const sz = typeof a.z === 'number' && Number.isFinite(a.z) ? a.z : 4;
  const sry = typeof a.ry === 'number' && Number.isFinite(a.ry) ? a.ry : Math.PI;
  const p = { id: socket.id, clientId, name, gender, shirt: SHIRTS[gender][same % 2], x: sx, z: sz, ry: sry, micOn: false };
  players[socket.id] = p;
  socket.emit('init', { you: socket.id, players, frames: loadFrames(), handPair, seated: [...seated], chatHistory, movieMode });
  socket.broadcast.emit('joined', p);
  socket.on('move', (m) => {
    const me = players[socket.id];
    if (!me || typeof m.x !== 'number' || typeof m.z !== 'number') return;
    me.x = m.x; me.z = m.z; me.ry = m.ry || 0;
    socket.broadcast.emit('move', { id: socket.id, x: me.x, z: me.z, ry: me.ry });
  });
  socket.on('hand', (d) => {
    const me = players[socket.id]; if (!me) return;
    const other = Object.values(players).find((x) => x.id !== socket.id);
    handPair = d && d.active && other ? [socket.id, other.id] : null;
    if (handPair) {
      let sitChanged = false;
      if (seated.delete(socket.id)) sitChanged = true;
      if (other && seated.delete(other.id)) sitChanged = true;
      if (sitChanged) { io.emit('sit', { seated: [...seated], by: socket.id, name: me.name }); syncMovieOff(); }
    }
    io.emit('hand', { pair: handPair, by: socket.id, name: me.name });
  });
  socket.on('rose', () => {
    const me = players[socket.id]; if (!me) return;
    if (handPair) { handPair = null; io.emit('hand', { pair: null, by: socket.id, name: me.name }); }
    if (seated.delete(socket.id)) { io.emit('sit', { seated: [...seated], by: socket.id, name: me.name }); syncMovieOff(); }
    io.emit('rose', { from: socket.id, name: me.name });
  });
  socket.on('hug', () => {
    const me = players[socket.id]; if (!me) return;
    if (handPair) { handPair = null; io.emit('hand', { pair: null, by: socket.id, name: me.name }); }
    if (seated.size) { seated.clear(); io.emit('sit', { seated: [], by: socket.id, name: me.name }); syncMovieOff(); }
    io.emit('hug', { from: socket.id, name: me.name });
  });
  socket.on('heart', () => {
    const me = players[socket.id]; if (!me) return;
    io.emit('heart', { from: socket.id, name: me.name });
  });
  socket.on('sit', (d) => {
    const me = players[socket.id]; if (!me) return;
    if (d && d.active === false) { seated.delete(socket.id); syncMovieOff(); }
    else {
      if (handPair) { handPair = null; io.emit('hand', { pair: null, by: socket.id, name: me.name }); }
      seated.add(socket.id);
    }
    io.emit('sit', { seated: [...seated], by: socket.id, name: me.name });
  });
  socket.on('movieMode', (d) => {
    const me = players[socket.id]; if (!me) return;
    movieMode = !!(d && d.active);
    io.emit('movieMode', { active: movieMode, by: socket.id, name: me.name });
  });
  socket.on('cancelPose', () => {
    const me = players[socket.id]; if (!me) return;
    if (seated.delete(socket.id)) { io.emit('sit', { seated: [...seated], by: socket.id, name: me.name }); syncMovieOff(); }
    io.emit('cancelPose', { from: socket.id });
  });
  socket.on('chat', (d) => {
    const me = players[socket.id]; if (!me) return;
    const text = String((d && d.text) || '').replace(/[<>]/g, '').trim().slice(0, 240);
    if (!text) return;
    const entry = { id: socket.id, name: me.name, gender: me.gender, text, ts: Date.now() };
    chatHistory.push(entry);
    if (chatHistory.length > 40) chatHistory.shift();
    io.emit('chat', entry);
  });
  socket.on('voice:state', (d) => {
    const me = players[socket.id]; if (!me) return;
    me.micOn = !!(d && d.micOn);
    socket.broadcast.emit('voice:state', { id: socket.id, name: me.name, micOn: me.micOn });
  });
  socket.on('rtc:signal', (d) => {
    if (!players[socket.id] || !d || !d.signal) return;
    if (d.to && players[d.to]) io.to(d.to).emit('rtc:signal', { from: socket.id, signal: d.signal });
    else socket.broadcast.emit('rtc:signal', { from: socket.id, signal: d.signal });
  });
  socket.on('disconnect', () => {
    delete players[socket.id];
    if (seated.delete(socket.id)) { io.emit('sit', { seated: [...seated] }); syncMovieOff(); }
    if (handPair && handPair.includes(socket.id)) { handPair = null; io.emit('hand', { pair: null }); }
    io.emit('left', socket.id);
  });
});

server.listen(PORT, () => console.log(`Museum on http://localhost:${PORT}  (admin ID: ${ADMIN_ID})`));
