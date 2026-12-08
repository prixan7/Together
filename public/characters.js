import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const bodies = {};

function stripRootXZ(clip) {
  const c = clip.clone();
  c.tracks.forEach((t) => {
    if (t.name === 'Hips.position' || t.name.endsWith('.Hips.position')) {
      for (let i = 0; i < t.values.length; i += 3) {
        t.values[i] = 0;
        t.values[i + 2] = 0;
      }
    }
  });
  return c;
}

// Loads bundled game-ready rigged .glb avatars & idle/walk motion-capture clips
export async function loadBodies() {
  let avail = { m: null, f: null };
  try {
    const r = await fetch('/api/models');
    if (r.ok) avail = await r.json();
  } catch { return; }

  const gltfLoader = new GLTFLoader();
  await Promise.all([['m', 'male'], ['f', 'female']].map(async ([g, n]) => {
    try {
      if (avail[g] === 'glb') {
        const [modelRes, idleRes, walkRes] = await Promise.all([
          gltfLoader.loadAsync(`/models/${n}.glb`),
          gltfLoader.loadAsync(`/models/${g}_idle.glb`).catch(() => null),
          gltfLoader.loadAsync(`/models/${g}_walk.glb`).catch(() => null)
        ]);
        const clips = [...(modelRes.animations || [])];
        if (idleRes && idleRes.animations.length) {
          const ic = stripRootXZ(idleRes.animations[0]); ic.name = 'idle'; clips.push(ic);
        }
        if (walkRes && walkRes.animations.length) {
          const wc = stripRootXZ(walkRes.animations[0]); wc.name = 'walk'; clips.push(wc);
        }
        bodies[g] = { obj: modelRes.scene, clips };
      } else if (avail[g] === 'fbx') {
        const l = new FBXLoader();
        const idle = await l.loadAsync(`/models/${n}_idle.fbx`);
        idle.animations.forEach((a) => { a.name = 'idle'; });
        const clips = [...idle.animations];
        try {
          const w = await l.loadAsync(`/models/${n}_walk.fbx`);
          w.animations.forEach((a) => { a.name = 'walk'; });
          clips.push(...w.animations);
        } catch {}
        bodies[g] = { obj: idle, clips };
      }
    } catch (e) {
      console.warn('Could not load ' + n + ' GLB model, using fallback avatar', e);
    }
  }));
}

// ---------- Shared 3D Rose & UI Sprite Helpers ----------
export function createRose() {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x265c2e, roughness: 0.65 });
  const petalMat = new THREE.MeshPhysicalMaterial({
    color: 0xc81632, roughness: 0.38, sheen: 0.7, sheenColor: new THREE.Color(0xff708a), side: THREE.DoubleSide
  });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0075, 0.34, 8), stemMat);
  stem.position.y = 0.14;
  g.add(stem);
  [-1, 1].forEach((s, i) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), stemMat);
    leaf.scale.set(0.55, 1.3, 0.18);
    leaf.position.set(s * 0.024, 0.15 + i * 0.05, 0.01);
    leaf.rotation.z = -s * 0.85;
    g.add(leaf);
  });
  const head = new THREE.Group();
  head.position.y = 0.32;
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), petalMat));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i < 4 ? 0.022 : 0.034;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8, 0, Math.PI * 1.1, 0, Math.PI * 0.75), petalMat);
    p.position.set(Math.cos(a) * r * 0.5, i < 4 ? 0.008 : 0.002, Math.sin(a) * r * 0.5);
    p.rotation.y = -a + Math.PI / 2;
    p.rotation.x = i < 4 ? 0.35 : 0.65;
    head.add(p);
  }
  g.add(head);
  return g;
}

const blobTexCache = { tex: null };
export function blob() {
  if (!blobTexCache.tex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,0.52)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    blobTexCache.tex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: blobTexCache.tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02;
  return m;
}

function nameLabel(text, y = 1.98) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 28px Georgia, serif'; g.textAlign = 'center';
  g.fillStyle = '#fff8ef'; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 8;
  g.fillText(text, 128, 42);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.scale.set(1.25, 0.31, 1); s.position.y = y;
  return s;
}

// ---------- World-Space Bone Rotation & 2-Bone Analytical IK ----------
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vN = new THREE.Vector3();
const _qP = new THREE.Quaternion();
const _qPI = new THREE.Quaternion();
const _qW = new THREE.Quaternion();
const _qL = new THREE.Quaternion();
const _qId = new THREE.Quaternion();

function rotateBoneWorld(bone, worldAxis, angle) {
  if (!bone || !bone.parent || Math.abs(angle) < 1e-4) return;
  bone.parent.getWorldQuaternion(_qP);
  _qPI.copy(_qP).invert();
  _qW.setFromAxisAngle(worldAxis, angle);
  _qL.copy(_qPI).multiply(_qW).multiply(_qP);
  bone.quaternion.premultiply(_qL);
}

function aimBoneToward(bone, currentEndWorld, desiredDirWorld, blend) {
  if (!bone || !bone.parent || blend <= 0.001) return;
  bone.getWorldPosition(_vA);
  _vB.subVectors(currentEndWorld, _vA);
  if (_vB.lengthSq() < 1e-6) return;
  _vB.normalize();
  _vC.copy(desiredDirWorld).normalize();
  _qW.setFromUnitVectors(_vB, _vC);
  _qW.slerp(_qId, 1 - THREE.MathUtils.clamp(blend, 0, 1));
  bone.parent.getWorldQuaternion(_qP);
  _qPI.copy(_qP).invert();
  _qL.copy(_qPI).multiply(_qW).multiply(_qP);
  bone.quaternion.premultiply(_qL);
}

function solveArmIK(arm, fore, hand, targetWorld, poleDirWorld, blend) {
  if (!arm || !fore || !hand || blend <= 0.005) return;
  arm.updateMatrixWorld(true);
  arm.getWorldPosition(_vA);
  fore.getWorldPosition(_vB);
  hand.getWorldPosition(_vC);
  const L1 = Math.max(0.08, _vA.distanceTo(_vB));
  const L2 = Math.max(0.08, _vB.distanceTo(_vC));
  _vD.subVectors(targetWorld, _vA);
  const maxD = (L1 + L2) * 0.985;
  const dist = THREE.MathUtils.clamp(_vD.length(), Math.abs(L1 - L2) + 0.04, maxD);
  if (dist < 1e-4) return;
  const dir = _vD.clone().divideScalar(_vD.length());

  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const angleA = Math.acos(cosA);
  _vN.crossVectors(dir, poleDirWorld);
  if (_vN.lengthSq() < 1e-5) _vN.set(0, 1, 0);
  _vN.normalize();

  const upperDir = dir.clone().applyAxisAngle(_vN, angleA).normalize();
  _vE.copy(_vA).addScaledVector(upperDir, L1); // Ideal elbow position

  aimBoneToward(arm, _vB, upperDir, blend);
  arm.updateMatrixWorld(true);
  hand.getWorldPosition(_vC);
  const foreDir = _vD.subVectors(targetWorld, _vE).normalize();
  aimBoneToward(fore, _vC, foreDir, blend);
}

// ---------- Rigged 3D Game Character Instantiator ----------
export function modelAvatar(gender, name) {
  const b = bodies[gender];
  if (!b) return null;
  const o = clone(b.obj);

  // Measure rest-pose static geometry bounds (avoids Three.js SkinnedMesh Box3 exaggeration!)
  let minY = Infinity, maxY = -Infinity;
  o.traverse((m) => {
    if (m.isMesh && m.geometry) {
      m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        minY = Math.min(minY, m.geometry.boundingBox.min.y);
        maxY = Math.max(maxY, m.geometry.boundingBox.max.y);
      }
      if (m.material) {
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => {
          if ('envMapIntensity' in x) x.envMapIntensity = 0.75;
          if (x.name && /hair/i.test(x.name)) x.roughness = 0.68;
        });
      }
    }
  });
  const targetH = gender === 'f' ? 1.66 : 1.78;
  const rawH = Number.isFinite(maxY - minY) && (maxY - minY) > 0.2 ? (maxY - minY) : 1.76;
  const s = targetH / rawH;
  o.scale.setScalar(s);
  o.position.y = -(Number.isFinite(minY) ? minY : 0) * s;

  const g = new THREE.Group();
  g.add(o, blob(), nameLabel(name, targetH + 0.22));

  g.mixer = new THREE.AnimationMixer(o);
  const walk = b.clips.find((c) => /walk|run/i.test(c.name));
  const idle = b.clips.find((c) => /idle|stand|breath/i.test(c.name)) || b.clips.find((c) => c !== walk);
  g.walk = walk && g.mixer.clipAction(walk);
  g.idle = idle && idle !== walk ? g.mixer.clipAction(idle) : null;
  g.moving = false;
  if (g.idle) g.idle.play(); else if (g.walk) { g.walk.play(); g.walk.paused = true; }

  const rightHand = o.getObjectByName('RightHand');
  const rose = createRose();
  rose.scale.setScalar(0.85);
  rose.position.set(0.015, 0.085, 0.035);
  rose.rotation.set(0.35, 0, -0.35);
  rose.visible = false;
  (rightHand || o).add(rose);

  const headMesh = o.getObjectByName('Wolf3D_Head') || o.getObjectByName('Wolf3D_Avatar');
  const blinkIdx = headMesh?.morphTargetDictionary?.eyesClosed ?? -1;
  const smileIdx = headMesh?.morphTargetDictionary?.mouthSmileLeft ?? -1;
  const smileRIdx = headMesh?.morphTargetDictionary?.mouthSmileRight ?? -1;

  const fingerBones = [];
  o.traverse((n) => {
    if (n.isBone && /(Left|Right)Hand(Index|Middle|Ring|Pinky)[12]/.test(n.name)) fingerBones.push(n);
  });

  g.rig = {
    modelRoot: o,
    gender,
    targetH,
    rose,
    roseTimer: 0,
    roseRole: 'none', // 'giver' (kneels down!) or 'none'
    roseKneelBlend: 0,
    hugTimer: 0,
    hugBlend: 0,
    hugPhase: Math.random() * 4,
    hugTargetPos: null,
    hugPartnerH: 1.72,
    handHoldBlend: 0,
    handSide: 0,
    handSwingPhase: 0,
    handTargetWorld: null,
    sitting: false, // false | 'upright' | 'lean'
    sitBlend: 0,
    sitPartnerPresent: false,
    blinkTimer: 1.5 + Math.random() * 3,
    hips: o.getObjectByName('Hips'),
    spine: o.getObjectByName('Spine'),
    spine1: o.getObjectByName('Spine1'),
    spine2: o.getObjectByName('Spine2'),
    neck: o.getObjectByName('Neck'),
    head: o.getObjectByName('Head'),
    leftShoulder: o.getObjectByName('LeftShoulder'),
    rightShoulder: o.getObjectByName('RightShoulder'),
    leftArm: o.getObjectByName('LeftArm'),
    leftFore: o.getObjectByName('LeftForeArm'),
    leftHand: o.getObjectByName('LeftHand'),
    rightArm: o.getObjectByName('RightArm'),
    rightFore: o.getObjectByName('RightForeArm'),
    rightHand,
    leftUpLeg: o.getObjectByName('LeftUpLeg'),
    leftLeg: o.getObjectByName('LeftLeg'),
    leftFoot: o.getObjectByName('LeftFoot'),
    rightUpLeg: o.getObjectByName('RightUpLeg'),
    rightLeg: o.getObjectByName('RightLeg'),
    rightFoot: o.getObjectByName('RightFoot'),
    fingerBones,
    headMesh,
    blinkIdx,
    smileIdx,
    smileRIdx
  };
  return g;
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();

export function animateModel(g, speed, dt) {
  const r = g.rig;
  const mv = speed > 0.25;
  if (mv !== g.moving) {
    g.moving = mv;
    if (mv) {
      if (g.walk) { g.walk.paused = false; g.walk.reset().fadeIn(0.24).play(); }
      if (g.idle) g.idle.fadeOut(0.24);
    } else if (g.idle) {
      g.idle.reset().fadeIn(0.26).play();
      if (g.walk) g.walk.fadeOut(0.26);
    } else if (g.walk) g.walk.paused = true;
  }
  if (g.walk && mv) g.walk.timeScale = Math.max(0.7, Math.min(1.22, speed / 4.0));
  g.mixer.update(dt);
  if (!r) return;

  // Cancel kneeling/rose/hug poses immediately if character starts walking
  if (speed > 0.35) {
    if (r.roseTimer > 0 || r.roseKneelBlend > 0) {
      r.roseTimer = 0; r.roseKneelBlend = 0; r.roseRole = 'none';
      if (r.rose) r.rose.visible = false;
    }
    if (r.hugTimer > 0 || r.hugBlend > 0) {
      r.hugTimer = 0; r.hugBlend = 0;
    }
  }

  // Natural eye blinking + gentle smile
  if (r.headMesh && r.blinkIdx >= 0 && r.headMesh.morphTargetInfluences) {
    r.blinkTimer -= dt;
    if (r.blinkTimer <= 0) r.blinkTimer = 2.6 + Math.random() * 3.2;
    const blinkVal = r.blinkTimer < 0.14 ? Math.sin((r.blinkTimer / 0.14) * Math.PI) : 0;
    const hugClose = r.hugBlend > 0.25 ? Math.min(0.92, r.hugBlend * 0.92) : 0;
    r.headMesh.morphTargetInfluences[r.blinkIdx] = Math.max(blinkVal, hugClose);
    const sm = r.hugBlend > 0.1 || r.roseTimer > 0 ? 0.35 : 0.08;
    if (r.smileIdx >= 0) r.headMesh.morphTargetInfluences[r.smileIdx] = sm;
    if (r.smileRIdx >= 0) r.headMesh.morphTargetInfluences[r.smileRIdx] = sm;
  }

  // Character world orientation basis
  const ry = g.rotation.y;
  _fwd.set(Math.sin(ry), 0, Math.cos(ry));
  _right.set(-Math.cos(ry), 0, Math.sin(ry));
  g.updateMatrixWorld(true);

  // 1) Giver-Only Kneel Down & Give Rose Pose (never duplicates on receiver!)
  if (r.roseTimer > 0) r.roseTimer = Math.max(0, r.roseTimer - dt);
  const wantKneel = r.roseTimer > 0.25 && r.roseRole === 'giver' ? 1 : 0;
  if (r.roseTimer <= 0.01) r.roseKneelBlend = 0;
  else r.roseKneelBlend += (wantKneel - r.roseKneelBlend) * Math.min(1, dt * 7);
  const kb = r.roseKneelBlend;

  if (r.roseTimer > 0 && r.roseRole === 'giver') {
    r.rose.visible = true;
    const rb = Math.min(1, r.roseTimer * 2.5, (7.5 - r.roseTimer + 0.5) * 2.5);
    if (kb > 0.02) {
      if (r.hips) r.hips.position.y -= 0.41 * kb;
      rotateBoneWorld(r.leftUpLeg, _right, 1.22 * kb);
      rotateBoneWorld(r.leftLeg, _right, -1.26 * kb);
      rotateBoneWorld(r.leftFoot, _right, 0.06 * kb);
      rotateBoneWorld(r.rightUpLeg, _right, -0.22 * kb);
      rotateBoneWorld(r.rightLeg, _right, -1.42 * kb);
      rotateBoneWorld(r.spine, _right, -0.10 * kb);
      rotateBoneWorld(r.head, _right, 0.18 * kb);
    }
    g.updateMatrixWorld(true);
    _target.copy(g.position).addScaledVector(_fwd, 0.56).addScaledVector(_right, 0.12);
    _target.y += r.targetH * (kb > 0.2 ? 0.62 : 0.78);
    _pole.copy(_fwd).multiplyScalar(-0.4).addScaledVector(_up, -0.6).addScaledVector(_right, 0.35).normalize();
    solveArmIK(r.rightArm, r.rightFore, r.rightHand, _target, _pole, Math.min(1, rb));
  } else {
    r.rose.visible = false;
  }

  // 2) Natural Two-Arm Embrace Hug with Micro-Movements (sway, breath, back-pat, nuzzle)
  if (r.hugTimer > 0) {
    r.hugTimer = Math.max(0, r.hugTimer - dt);
    r.hugPhase += dt * 2.2;
  }
  const wantHug = r.hugTimer > 0.2 ? 1 : 0;
  if (r.hugTimer <= 0.01) r.hugBlend = 0;
  else r.hugBlend += (wantHug - r.hugBlend) * Math.min(1, dt * 6);
  const hugB = r.hugBlend;

  if (hugB > 0.02) {
    const sway = Math.sin(r.hugPhase) * 0.032 * hugB;
    const breath = Math.sin(r.hugPhase * 1.45) * 0.024 * hugB;
    const pat = Math.sin(r.hugPhase * 2.6) * 0.035 * hugB;
    const taller = r.targetH >= (r.hugPartnerH || r.targetH);

    // Subtle body sway, breathing chest motion & tender head nuzzle onto partner's shoulder
    if (r.hips) r.hips.position.y -= 0.02 * hugB;
    rotateBoneWorld(r.spine, _fwd, sway);
    rotateBoneWorld(r.spine1, _right, (taller ? -0.07 : -0.11) + breath);
    rotateBoneWorld(r.spine2, _right, -0.04 * hugB + breath);
    rotateBoneWorld(r.neck, _fwd, 0.12 * hugB);
    rotateBoneWorld(r.head, _fwd, 0.18 * hugB + sway * 0.6);
    rotateBoneWorld(r.head, _up, 0.18 * hugB);
    rotateBoneWorld(r.head, _right, (taller ? -0.12 : 0.10) * hugB);

    // Relax shoulders slightly forward into the embrace
    rotateBoneWorld(r.rightShoulder, _up, 0.08 * hugB);
    rotateBoneWorld(r.leftShoulder, _up, -0.08 * hugB);

    // Gentle finger curl so hands rest warmly on partner's back/shoulders
    r.fingerBones.forEach((fb) => { fb.rotation.z += (fb.name.startsWith('Left') ? 0.38 : -0.38) * hugB; });

    g.updateMatrixWorld(true);
    const pCenter = r.hugTargetPos || _vE.copy(g.position).addScaledVector(_fwd, 0.40);
    const wrapHigh = taller ? 0.64 : 0.78; // Shorter reaches up to shoulders, taller wraps waist/mid-back
    const wrapLow = taller ? 0.58 : 0.72;

    // Right arm wraps around partner's LEFT flank (+_right side) onto their back
    const rTarget = new THREE.Vector3().copy(pCenter)
      .addScaledVector(_fwd, 0.16 + pat * 0.45)
      .addScaledVector(_right, 0.13);
    rTarget.y = r.targetH * wrapHigh + pat * 0.35;
    const rPole = new THREE.Vector3().copy(_right).multiplyScalar(0.88).addScaledVector(_fwd, -0.25).addScaledVector(_up, -0.28).normalize();
    solveArmIK(r.rightArm, r.rightFore, r.rightHand, rTarget, rPole, hugB);

    // Left arm wraps around partner's RIGHT flank (-_right side) onto their back
    const lTarget = new THREE.Vector3().copy(pCenter)
      .addScaledVector(_fwd, 0.15)
      .addScaledVector(_right, -0.13);
    lTarget.y = r.targetH * wrapLow;
    const lPole = new THREE.Vector3().copy(_right).multiplyScalar(-0.88).addScaledVector(_fwd, -0.25).addScaledVector(_up, -0.32).normalize();
    solveArmIK(r.leftArm, r.leftFore, r.leftHand, lTarget, lPole, hugB);
  }

  // 3) Theatre Sofa Seated Pose ('upright' boy, 'lean' girl resting head on his shoulder)
  const wantSit = r.sitting ? 1 : 0;
  if (!r.sitting) r.sitBlend = 0;
  else r.sitBlend += (wantSit - r.sitBlend) * Math.min(1, dt * 6);
  const sb = r.sitBlend;
  if (sb > 0.02 && kb < 0.1 && hugB < 0.1) {
    if (r.hips) r.hips.position.y -= 0.45 * sb;
    rotateBoneWorld(r.leftUpLeg, _right, 1.48 * sb);
    rotateBoneWorld(r.leftLeg, _right, -1.50 * sb);
    rotateBoneWorld(r.leftFoot, _right, 0.06 * sb);
    rotateBoneWorld(r.rightUpLeg, _right, 1.48 * sb);
    rotateBoneWorld(r.rightLeg, _right, -1.50 * sb);
    rotateBoneWorld(r.rightFoot, _right, 0.06 * sb);
    if (r.sitting === 'lean') {
      // Girl leans tenderly right onto his shoulder & rests her head
      rotateBoneWorld(r.spine, _fwd, 0.14 * sb);
      rotateBoneWorld(r.spine1, _fwd, 0.14 * sb);
      rotateBoneWorld(r.neck, _fwd, 0.10 * sb);
      rotateBoneWorld(r.head, _fwd, 0.18 * sb);
      rotateBoneWorld(r.head, _right, -0.06 * sb);
      rotateBoneWorld(r.spine, _right, -0.08 * sb);
      g.updateMatrixWorld(true);
      // Right hand rests gently on his arm/lap
      const lapR = new THREE.Vector3().copy(g.position).addScaledVector(_fwd, 0.28).addScaledVector(_right, 0.18);
      lapR.y = g.position.y + 0.58;
      const pR = new THREE.Vector3().copy(_right).multiplyScalar(0.5).addScaledVector(_fwd, -0.4).addScaledVector(_up, -0.5).normalize();
      solveArmIK(r.rightArm, r.rightFore, r.rightHand, lapR, pR, sb);
      const lapL = new THREE.Vector3().copy(g.position).addScaledVector(_fwd, 0.25).addScaledVector(_right, -0.10);
      lapL.y = g.position.y + 0.54;
      const pL = new THREE.Vector3().copy(_right).multiplyScalar(-0.6).addScaledVector(_fwd, -0.4).addScaledVector(_up, -0.5).normalize();
      solveArmIK(r.leftArm, r.leftFore, r.leftHand, lapL, pL, sb);
    } else {
      // Boy reclines comfortably, tilts slightly toward her, and drapes left arm around her if seated beside him
      rotateBoneWorld(r.spine, _right, -0.14 * sb);
      if (r.sitPartnerPresent) {
        rotateBoneWorld(r.head, _fwd, -0.08 * sb);
        rotateBoneWorld(r.head, _up, -0.12 * sb);
      }
      g.updateMatrixWorld(true);
      if (r.sitPartnerPresent) {
        const armAround = new THREE.Vector3().copy(g.position).addScaledVector(_fwd, -0.02).addScaledVector(_right, -0.46);
        armAround.y = g.position.y + r.targetH * 0.53;
        const pL = new THREE.Vector3().copy(_right).multiplyScalar(-0.6).addScaledVector(_fwd, -0.7).addScaledVector(_up, 0.1).normalize();
        solveArmIK(r.leftArm, r.leftFore, r.leftHand, armAround, pL, sb);
      } else {
        const lapL = new THREE.Vector3().copy(g.position).addScaledVector(_fwd, 0.26).addScaledVector(_right, -0.16);
        lapL.y = g.position.y + 0.55;
        const pL = new THREE.Vector3().copy(_right).multiplyScalar(-0.6).addScaledVector(_fwd, -0.4).addScaledVector(_up, -0.5).normalize();
        solveArmIK(r.leftArm, r.leftFore, r.leftHand, lapL, pL, sb);
      }
      const lapR = new THREE.Vector3().copy(g.position).addScaledVector(_fwd, 0.26).addScaledVector(_right, 0.16);
      lapR.y = g.position.y + 0.55;
      const pR = new THREE.Vector3().copy(_right).multiplyScalar(0.6).addScaledVector(_fwd, -0.4).addScaledVector(_up, -0.5).normalize();
      solveArmIK(r.rightArm, r.rightFore, r.rightHand, lapR, pR, sb);
    }
  }

  // 4) Natural Synchronized Hand-Holding IK (relaxed shoulder, gentle swing, clasped palm)
  if (r.handHoldBlend > 0.02 && r.handSide !== 0 && r.handTargetWorld && kb < 0.1 && hugB < 0.1 && sb < 0.1) {
    const hb = r.handHoldBlend;
    if (mv) r.handSwingPhase += dt * Math.max(2.6, speed * 1.85);
    else r.handSwingPhase += dt * 1.15;
    const swing = Math.sin(r.handSwingPhase) * (mv ? 0.105 : 0.016);
    const lift = Math.abs(Math.cos(r.handSwingPhase)) * (mv ? 0.022 : 0.005);

    // Subtle natural body turn toward partner + relaxed inner shoulder
    rotateBoneWorld(r.spine1, _up, -r.handSide * 0.05 * hb);
    rotateBoneWorld(r.head, _up, r.handSide * 0.04 * hb);
    const sh = r.handSide < 0 ? r.leftShoulder : r.rightShoulder;
    const handB = r.handSide < 0 ? r.leftHand : r.rightHand;
    rotateBoneWorld(sh, _fwd, r.handSide * 0.09 * hb);
    rotateBoneWorld(sh, _up, -r.handSide * 0.08 * hb);

    _target.copy(r.handTargetWorld).addScaledVector(_fwd, swing);
    _target.y += lift;
    r.fingerBones.forEach((fb) => {
      if ((r.handSide < 0 && fb.name.startsWith('Left')) || (r.handSide > 0 && fb.name.startsWith('Right'))) {
        fb.rotation.z += (r.handSide < 0 ? 0.40 : -0.40) * hb;
      }
    });
    g.updateMatrixWorld(true);
    _pole.copy(_fwd).multiplyScalar(-0.78).addScaledVector(_up, -0.48).addScaledVector(_right, r.handSide * 0.36).normalize();
    if (r.handSide < 0) {
      solveArmIK(r.leftArm, r.leftFore, r.leftHand, _target, _pole, hb * 0.92);
    } else {
      solveArmIK(r.rightArm, r.rightFore, r.rightHand, _target, _pole, hb * 0.92);
    }
    rotateBoneWorld(handB, _fwd, -r.handSide * 0.25 * hb);
  }
}

// Fallback lightweight procedural avatar (only used if GLB files are missing)
export function buildRealisticAvatar(female, name) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: female ? 0xd97d98 : 0x567ba8, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.9, 6, 12), m);
  body.position.y = 0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), new THREE.MeshStandardMaterial({ color: 0xf1c7a7, roughness: 0.6 }));
  head.position.y = 1.58;
  g.add(body, head, blob(), nameLabel(name, 1.92));
  return g;
}
export function animateSculpted() {}
