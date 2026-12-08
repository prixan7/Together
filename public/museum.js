import * as THREE from 'three';
import { buildRealisticAvatar, animateSculpted } from './characters.js';

export const R = [
  'Limestone Atrium',
  'Sculpted Light Pavilion',
  'Terracotta Sky Vault',
  'Sapphire Rotunda',
  'Memories Theatre'
];

export const P = [
  'Left wall near',
  'Left wall far',
  'Right wall near',
  'Right wall far',
  'Feature alcove left',
  'Feature alcove right'
];

export const slotName = (i) => R[(i / 6) | 0] + ' · ' + P[i % 6];

export function buildMuseum(scene) {
  const mat = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const addStatic = (mesh) => {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
    return mesh;
  };
  const B = (w, h, d, x, y, z, m, ry = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    if (ry) o.rotation.y = ry;
    return addStatic(o);
  };

  // ---------- Cached High-Detail Procedural PBR Textures (Albedo + Bump + Roughness) ----------
  const texCache = {};
  const cTex = (key, w, h, repX, repY, srgb, draw) => {
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texCache[key] = t;
    return t;
  };

  // Venetian plaster wall albedo + subtle architectural shading + bump
  const plasterTex = cTex('plaster', 512, 512, 4, 2, true, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#eae6df');
    gr.addColorStop(0.15, '#f6f3ed');
    gr.addColorStop(0.85, '#f2eee6');
    gr.addColorStop(1, '#ded8ce');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      const v = (218 + Math.random() * 34) | 0;
      g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 2 + Math.random() * 10);
    }
  });
  const plasterBump = cTex('plaster_b', 256, 256, 6, 3, false, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      const v = (112 + Math.random() * 32) | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 2 + Math.random() * 6);
    }
  });

  // Polished limestone tiles (albedo + grout bump + roughness)
  const limestoneTex = cTex('limestone', 512, 512, 4, 4, true, (g, w, h) => {
    g.fillStyle = '#c5bdb0'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const shade = ((x + y) % 2 ? 5 : -5) + (Math.random() * 6 - 3);
        g.fillStyle = `rgb(${224 + shade},${216 + shade},${202 + shade})`;
        g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      }
    }
    g.strokeStyle = 'rgba(135,120,100,0.16)'; g.lineWidth = 1.5;
    for (let i = 0; i < 60; i++) {
      g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h);
      g.quadraticCurveTo(Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h);
      g.stroke();
    }
  });
  const tileBump = cTex('tile_b', 512, 512, 4, 4, false, (g, w, h) => {
    g.fillStyle = '#303030'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8c8c8';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
  });
  const tileRough = cTex('tile_r', 512, 512, 4, 4, false, (g, w, h) => {
    g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const r = (45 + Math.random() * 20) | 0;
        g.fillStyle = `rgb(${r},${r},${r})`;
        g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      }
    }
  });

  // Dark architectural slate slabs
  const slateTex = cTex('slate', 512, 512, 5, 4, true, (g, w, h) => {
    g.fillStyle = '#1f2226'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const v = (36 + ((x + y) % 2) * 5 + Math.random() * 5) | 0;
        g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      }
    }
    for (let i = 0; i < 3500; i++) {
      const v = (32 + Math.random() * 22) | 0;
      g.fillStyle = `rgba(${v},${v + 2},${v + 5},0.28)`;
      g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 14, 2 + Math.random() * 6);
    }
  });

  // Rich Walnut Hardwood Planks (albedo + bump + roughness)
  const walnutTex = cTex('walnut', 512, 512, 4, 5, true, (g, w, h) => {
    g.fillStyle = '#3f2212'; g.fillRect(0, 0, w, h);
    for (let col = 0; col < 10; col++) {
      let y = 0;
      while (y < h) {
        const len = 100 + Math.random() * 170;
        const v = Math.random() * 28 - 14;
        g.fillStyle = `rgb(${(152 + v) | 0},${(96 + v * 0.7) | 0},${(54 + v * 0.5) | 0})`;
        const px = col * (w / 10) + 1.5, pw = w / 10 - 3;
        g.fillRect(px, y, pw, len - 2.5);
        g.fillStyle = 'rgba(65,35,18,0.16)';
        for (let k = 0; k < 5; k++) g.fillRect(px + (k + 0.5) * (pw / 5), y, 1, len - 2.5);
        y += len;
      }
    }
  });
  const plankBump = cTex('plank_b', 512, 512, 4, 5, false, (g, w, h) => {
    g.fillStyle = '#383838'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c4c4c4';
    for (let col = 0; col < 10; col++) g.fillRect(col * (w / 10) + 2, 0, w / 10 - 4, h);
  });
  const plankRough = cTex('plank_r', 512, 512, 4, 5, false, (g, w, h) => {
    g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, w, h);
    for (let col = 0; col < 10; col++) {
      const r = (48 + (col % 3) * 14) | 0;
      g.fillStyle = `rgb(${r},${r},${r})`;
      g.fillRect(col * (w / 10) + 2, 0, w / 10 - 4, h);
    }
  });

  const darkWoodTex = cTex('darkwood', 512, 512, 4, 5, true, (g, w, h) => {
    g.fillStyle = '#2b180e'; g.fillRect(0, 0, w, h);
    for (let col = 0; col < 12; col++) {
      let y = 0;
      while (y < h) {
        const len = 85 + Math.random() * 150;
        const v = Math.random() * 20 - 10;
        g.fillStyle = `rgb(${(78 + v) | 0},${(46 + v * 0.7) | 0},${(30 + v * 0.5) | 0})`;
        g.fillRect(col * (w / 12) + 1.5, y, w / 12 - 3, len - 2.5);
        y += len;
      }
    }
  });

  const radialMarbleTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#e7dfd3'; g.fillRect(0, 0, 512, 512);
    const cx = 256, cy = 256;
    for (let i = 0; i < 16; i++) {
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, 256, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8);
      g.closePath();
      g.fillStyle = i % 2 ? '#e2d9cb' : '#262932';
      g.fill();
    }
    [224, 152, 76].forEach((r, idx) => {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.strokeStyle = idx === 1 ? '#c99f44' : '#f4efe6';
      g.lineWidth = idx === 1 ? 7 : 3;
      g.stroke();
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })();

  const skyFoliageTex = cTex('skyfoliage', 512, 256, 1, 1, true, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#7fc0e8'); gr.addColorStop(0.6, '#d9eef9'); gr.addColorStop(1, '#8fb27c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 55; i++) {
      g.fillStyle = `rgba(${60 + (i % 3) * 20},${108 + (i % 4) * 14},60,0.24)`;
      g.beginPath(); g.arc(Math.random() * w, h * (0.55 + Math.random() * 0.45), 14 + Math.random() * 28, 0, Math.PI * 2); g.fill();
    }
  });

  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,228,185,0.9)'); r.addColorStop(1, 'rgba(255,228,185,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();

  const wallMat = (hex) => new THREE.MeshStandardMaterial({
    color: hex, map: plasterTex, bumpMap: plasterBump, bumpScale: 0.015, roughness: 0.88, envMapIntensity: 0.2
  });
  const goldMat = mat(0xd1a74b, 0.26, 0.85);
  const darkMetal = mat(0x1b1d22, 0.35, 0.8);
  const chromeMat = mat(0xd5dae2, 0.18, 0.9);
  const warmOak = mat(0x9e6334, 0.52);
  const darkWalnut = mat(0x462818, 0.48);
  const creamTrim = mat(0xe6dfd3, 0.65);
  const whiteGallery = wallMat(0xf5f2eb);
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff5e2 });
  const coveLedMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });

  // ---------- Architectural Trim, Furniture & Stanchion Helpers ----------
  function wallTrim(x, z, len, rotY, trimM = creamTrim, dadoM = trimM, h = 8.4) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.08), trimM);
    base.position.y = 0.12;
    const dado = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), dadoM);
    dado.position.y = 1.15;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.12), trimM);
    crown.position.y = h - 0.12;
    g.add(base, dado, crown);
    return addStatic(g);
  }

  function museumBench(x, z, rotY, leatherHex = 0x382822) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.15, 0.78),
      new THREE.MeshPhysicalMaterial({ color: leatherHex, roughness: 0.45, sheen: 0.35, sheenColor: new THREE.Color(0x9a8878) })
    );
    cushion.position.y = 0.46;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.07, 0.82), darkWalnut);
    frame.position.y = 0.36;
    g.add(cushion, frame);
    [-0.95, 0.95].forEach((lx) => [-0.28, 0.28].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.35, 8), darkMetal);
      leg.position.set(lx, 0.175, lz);
      g.add(leg);
    }));
    return addStatic(g);
  }

  function velvetStanchion(x1, z1, x2, z2) {
    const g = new THREE.Group();
    [[x1, z1], [x2, z2]].forEach(([px, pz]) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.05, 16), goldMat);
      base.position.set(px, 0.025, pz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.92, 12), goldMat);
      post.position.set(px, 0.48, pz);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), goldMat);
      finial.position.set(px, 0.96, pz);
      g.add(base, post, finial);
    });
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x1, 0.88, z1),
      new THREE.Vector3((x1 + x2) / 2, 0.64, (z1 + z2) / 2),
      new THREE.Vector3(x2, 0.88, z2)
    );
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.022, 8, false), mat(0x7c162b, 0.82));
    g.add(rope);
    return addStatic(g);
  }

  function oliveTreePlanter(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.68, 20), mat(0xd8d0c4, 0.72));
    pot.position.y = 0.34;
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), mat(0x3a2a1e, 0.95));
    soil.rotation.x = -Math.PI / 2; soil.position.y = 0.67;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 1.35, 10), mat(0x5b4230, 0.9));
    trunk.position.y = 1.15;
    g.add(pot, soil, trunk);
    const leafMat = mat(0x4f6d46, 0.78);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.22 + (i % 3) * 0.14;
      const cluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (i % 2) * 0.07, 1), leafMat);
      cluster.position.set(Math.cos(a) * r, 1.65 + (i % 3) * 0.22, Math.sin(a) * r);
      cluster.scale.set(1.15, 0.85, 1.15);
      g.add(cluster);
    }
    return addStatic(g);
  }

  // ---------- Curved Architecture Mesh Helpers ----------
  function buildCurvedWall(cx, cz, r, thickness, aStart, aEnd, h, m, segs = 24, y0 = 0) {
    const rIn = r - thickness / 2, rOut = r + thickness / 2;
    const pos = [], uvs = [], idx = [];
    const pushQuad = (ax, az, bx, bz, yb, yt, u0, u1) => {
      const i0 = pos.length / 3;
      pos.push(ax, yb, az, bx, yb, bz, ax, yt, az, bx, yt, bz);
      uvs.push(u0, 0, u1, 0, u0, 1, u1, 1);
      idx.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
    };
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a0 = aStart + (aEnd - aStart) * t0;
      const a1 = aStart + (aEnd - aStart) * t1;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      pushQuad(cx + rOut * c0, cz + rOut * s0, cx + rOut * c1, cz + rOut * s1, y0, h, t0 * 4, t1 * 4);
      pushQuad(cx + rIn * c1, cz + rIn * s1, cx + rIn * c0, cz + rIn * s0, y0, h, t1 * 4, t0 * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m);
    mesh.material.side = THREE.DoubleSide;
    return addStatic(mesh);
  }

  function buildRingFloor(cx, cz, rIn, rOut, aStart, aEnd, y, m, flip = false, segs = 24) {
    const pos = [], uvs = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = aStart + (aEnd - aStart) * t;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(cx + rIn * ca, y, cz + rIn * sa);
      pos.push(cx + rOut * ca, y, cz + rOut * sa);
      uvs.push(t * 3, 0, t * 3, 1);
    }
    for (let i = 0; i < segs; i++) {
      const b = i * 2;
      if (!flip) idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      else idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m);
    mesh.material.side = THREE.DoubleSide;
    return addStatic(mesh);
  }

  function wallWithDoor(x, z, w, h, dw, dh, rotY, m) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    const sideW = (w - dw) / 2;
    const makeB = (bw, bh, bx, by) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.35), m);
      o.position.set(bx, by, 0);
      g.add(o);
    };
    makeB(sideW, h, -dw / 2 - sideW / 2, h / 2);
    makeB(sideW, h, dw / 2 + sideW / 2, h / 2);
    makeB(dw, h - dh, 0, dh + (h - dh) / 2);
    return addStatic(g);
  }

  // ---------- Animated Doors Between Halls ----------
  const doors = [];
  function addPortalDoor(x, z, rotY, style) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    scene.add(g);
    const door = { x, z, open: 0, style, panels: [] };

    if (style === 'pointed-oak') {
      [-1, 1].forEach((s) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.4, 0.55), warmOak);
        post.position.set(s * 2.15, 2.2, 0); g.add(post);
      });
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.32, 0.58), warmOak);
      lintel.position.set(0, 4.5, 0); g.add(lintel);
      const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xe6f2f7, transparent: true, opacity: 0.25, roughness: 0.08 });
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 2.0, 0, 0);
        const leaf = new THREE.Group();
        const stileOut = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.3, 0.09), warmOak);
        stileOut.position.set(-s * 0.11, 2.15, 0);
        const stileIn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.3, 0.09), warmOak);
        stileIn.position.set(-s * 1.88, 2.15, 0);
        const railBot = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.55, 0.09), warmOak);
        railBot.position.set(-s * 0.98, 0.28, 0);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.28, 0.09), warmOak);
        railTop.position.set(-s * 0.98, 4.16, 0);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(1.62, 3.48, 0.03), glassMat);
        pane.position.set(-s * 0.98, 2.28, 0);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), goldMat);
        handle.position.set(-s * 1.75, 1.35, 0.08);
        leaf.add(stileOut, stileIn, railBot, railTop, pane, handle);
        pivot.add(leaf); g.add(pivot);
        door.panels.push({ mesh: pivot, side: s, mode: 'swing' });
      });
    } else if (style === 'chrome-slide') {
      [-1, 1].forEach((s) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.55), chromeMat);
        p.position.set(s * 2.18, 2.2, 0); g.add(p);
      });
      const head = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 0.6), chromeMat);
      head.position.set(0, 4.52, 0); g.add(head);
      const frost = new THREE.MeshPhysicalMaterial({ color: 0xdbe6ee, transparent: true, opacity: 0.45, roughness: 0.25 });
      [-1, 1].forEach((s) => {
        const panel = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(2.05, 4.35, 0.08), frost);
        pane.position.set(s * 1.02, 2.18, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.14), chromeMat);
        bar.position.set(s * 0.22, 1.6, 0);
        panel.add(pane, bar); g.add(panel);
        door.panels.push({ mesh: panel, side: s, mode: 'slide' });
      });
    } else if (style === 'walnut-brass') {
      [-1, 1].forEach((s) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.6), darkWalnut);
        p.position.set(s * 2.15, 2.2, 0); g.add(p);
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.22, 8, 24, Math.PI), darkWalnut);
      arch.position.set(0, 4.2, 0); g.add(arch);
      const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xf4e8d8, transparent: true, opacity: 0.25, roughness: 0.1 });
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 2.0, 0, 0);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.25, 0.1), darkWalnut);
        frame.position.set(-s * 0.12, 2.12, 0);
        const frameIn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.25, 0.1), darkWalnut);
        frameIn.position.set(-s * 1.88, 2.12, 0);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 0.04), glassMat);
        pane.position.set(-s * 0.99, 2.2, 0);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.8, 0.12), goldMat);
        strip.position.set(-s * 0.25, 2.12, 0);
        pivot.add(frame, frameIn, pane, strip); g.add(pivot);
        door.panels.push({ mesh: pivot, side: s, mode: 'swing' });
      });
    } else if (style === 'cinema-door') {
      // Intimate smaller dark acoustic cinema entrance doors with glowing marquee
      [-1, 1].forEach((s) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.55), darkMetal);
        post.position.set(s * 1.48, 1.8, 0); g.add(post);
      });
      const hdr = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.42, 0.58), darkMetal);
      hdr.position.set(0, 3.7, 0); g.add(hdr);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.62), new THREE.MeshBasicMaterial({ color: 0x35c9ff }));
      sign.position.set(0, 3.72, 0); g.add(sign);
      const acDoor = mat(0x161923, 0.72);
      const cyanTrim = new THREE.MeshBasicMaterial({ color: 0x2cbdff });
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 1.34, 0, 0);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 3.48, 0.1), acDoor);
        leaf.position.set(-s * 0.66, 1.74, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.14), cyanTrim);
        bar.position.set(-s * 1.18, 1.5, 0);
        const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), new THREE.MeshBasicMaterial({ color: 0x1e5a9e }));
        porthole.position.set(-s * 0.66, 2.35, 0.06);
        pivot.add(leaf, bar, porthole); g.add(pivot);
        door.panels.push({ mesh: pivot, side: s, mode: 'swing' });
      });
    } else {
      [-1, 1].forEach((s) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.5, 16), goldMat);
        col.position.set(s * 2.2, 2.25, 0); g.add(col);
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 10, 24, Math.PI), goldMat);
      arch.position.set(0, 4.3, 0); g.add(arch);
      const velvet = mat(0x5a182b, 0.8);
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 2.0, 0, 0);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.98, 4.3, 0.1), velvet);
        leaf.position.set(-s * 0.99, 2.15, 0);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 0.12), goldMat);
        trim.position.set(-s * 0.99, 2.15, 0);
        pivot.add(leaf, trim); g.add(pivot);
        door.panels.push({ mesh: pivot, side: s, mode: 'swing' });
      });
    }
    doors.push(door);
  }

  function trackLightRail(x, z, len, rotY = 0, y = 7.8) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = rotY;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), darkMetal);
    g.add(rail);
    const count = Math.max(2, Math.floor(len / 3.2));
    for (let i = 0; i < count; i++) {
      const zp = -len / 2 + (i + 0.5) * (len / count);
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.25, 10), darkMetal);
      can.position.set(0, -0.18, zp); can.rotation.x = 0.35;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 10), warmGlowMat);
      lens.rotation.x = Math.PI / 2 + 0.35; lens.position.set(0, -0.29, zp + 0.05);
      g.add(can, lens);
    }
    return addStatic(g);
  }

  function sculpturePedestal(x, z, kind = 'geo') {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.18), creamTrim);
    plinth.position.y = 0.06;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.18, 1.02), whiteGallery);
    ped.position.y = 0.71;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 1.08), creamTrim);
    cap.position.y = 1.32;
    g.add(plinth, ped, cap);

    if (kind === 'geo') {
      const bronzeMat = mat(0x9a754f, 0.25, 0.78);
      const sc = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), bronzeMat);
      sc.scale.set(0.75, 1.48, 0.68);
      sc.position.y = 1.92; sc.rotation.set(0.4, 0.5, 0.3);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 10, 24), bronzeMat);
      ring.position.y = 1.88; ring.rotation.x = 0.9;
      g.add(sc, ring);
    } else if (kind === 'orb') {
      g.remove(plinth, ped, cap);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.36, 0.14, 28), creamTrim);
      disc.position.y = 0.07;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 22), warmOak);
      orb.position.y = 0.76;
      const glassTop = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.05, 28),
        new THREE.MeshPhysicalMaterial({ color: 0xeaf6fb, transparent: true, opacity: 0.45, roughness: 0.06 }));
      glassTop.position.y = 1.38;
      g.add(disc, orb, glassTop);
    } else if (kind === 'heart') {
      g.remove(plinth, ped, cap);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 1.25, 24), creamTrim);
      col.position.y = 0.625;
      g.add(col);
      const s = new THREE.Shape();
      s.moveTo(0, 0.35);
      s.bezierCurveTo(0, 0.65, -0.55, 0.65, -0.55, 0.25);
      s.bezierCurveTo(-0.55, -0.1, 0, -0.35, 0, -0.6);
      s.bezierCurveTo(0, -0.35, 0.55, -0.1, 0.55, 0.25);
      s.bezierCurveTo(0.55, 0.65, 0, 0.65, 0, 0.35);
      const heart = new THREE.Mesh(
        new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 }),
        new THREE.MeshPhysicalMaterial({ color: 0xd93654, roughness: 0.18, metalness: 0.35, clearcoat: 0.9 })
      );
      heart.position.set(0, 1.95, -0.11);
      g.add(heart);
    }
    return addStatic(g);
  }

  // ---------- Curved Bend Architectural Ribs & Brass Wall Sconces ----------
  function decorateBend(cx, cz, aStart, aEnd, trimM = creamTrim) {
    // Curved floor baseboards & crown strips
    buildCurvedWall(cx, cz, 7.8, 0.08, aStart, aEnd, 0.22, trimM, 18);
    buildCurvedWall(cx, cz, 12.2, 0.08, aStart, aEnd, 0.22, trimM, 18);
    // Overhead curved gallery arch ribs + outer-wall brass sconces
    for (let i = 1; i <= 3; i++) {
      const a = aStart + (aEnd - aStart) * (i / 4);
      const ca = Math.cos(a), sa = Math.sin(a);
      // Arch rib spanning inner (7.6) to outer (12.4) wall at y = 6.6
      const rx = cx + 10 * ca, rz = cz + 10 * sa;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 0.24), trimM);
      rib.position.set(rx, 6.62, rz);
      rib.rotation.y = -a;
      addStatic(rib);
      // Brass wall sconce on outer curved wall (r = 12.15)
      const sx = cx + 12.15 * ca, sz = cz + 12.15 * sa;
      const sg = new THREE.Group();
      sg.position.set(sx, 2.75, sz);
      sg.rotation.y = -a + Math.PI / 2;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), goldMat);
      plate.rotation.x = Math.PI / 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), goldMat);
      arm.position.set(0, -0.04, 0.1);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.22, 12), warmGlowMat);
      shade.position.set(0, 0.08, 0.18);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({
        map: glowTex, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      halo.position.set(0, 0.15, 0.02);
      sg.add(plate, arm, shade, halo);
      addStatic(sg);
    }
  }

  // ---------- HALL 0: Sunlit Limestone Atrium (Ref 5) ----------
  const rooms = [
    { n: R[0], cx: 0, cz: 0 },
    { n: R[1], cx: 21, cz: -19 },
    { n: R[2], cx: 42, cz: -40 },
    { n: R[3], cx: 21, cz: -61 },
    { n: R[4], cx: 0, cz: -82 }
  ];

  const fl0 = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 18.4), new THREE.MeshStandardMaterial({
    map: limestoneTex, bumpMap: tileBump, bumpScale: 0.015, roughnessMap: tileRough, roughness: 1.0, envMapIntensity: 0.65
  }));
  fl0.rotation.x = -Math.PI / 2; fl0.position.set(0, 0, 0); addStatic(fl0);
  B(18.6, 0.3, 18.6, 0, 8.65, 0, whiteGallery);
  // Coffered ceiling beams
  [-4.5, 0, 4.5].forEach((z) => B(18.2, 0.35, 0.42, 0, 8.35, z, creamTrim));
  [-4.5, 4.5].forEach((x) => B(0.42, 0.35, 18.2, x, 8.35, 0, creamTrim));
  [-3.2, 2.8].forEach((z) => {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.1), new THREE.MeshBasicMaterial({ color: 0xfff3d8, transparent: true, opacity: 0.12, depthWrite: false }));
    beam.rotation.x = -Math.PI / 2; beam.rotation.z = 0.2; beam.position.set(1.2, 0.015, z);
    addStatic(beam);
  });
  B(0.35, 8.5, 18.4, -9.1, 4.25, 0, whiteGallery);
  B(0.35, 8.5, 18.4, 9.1, 4.25, 0, whiteGallery);
  B(18.4, 8.5, 0.35, 0, 4.25, 9.1, whiteGallery);
  wallWithDoor(0, -9, 18.4, 8.5, 4.4, 4.4, 0, whiteGallery);
  addPortalDoor(0, -9, 0, 'pointed-oak');
  wallTrim(-8.9, 0, 18, Math.PI / 2);
  wallTrim(8.9, 0, 18, -Math.PI / 2);
  wallTrim(0, 8.9, 18, 0);
  // Architectural wall pilasters framing bays
  [-1, 1].forEach((s) => [-7.2, -1.0, 1.0, 7.2].forEach((z) => B(0.22, 8.3, 0.32, s * 8.85, 4.15, z, creamTrim)));

  // Tall arched honey-oak clerestory windows with arches, sills & mullions (Ref 5)
  [-1, 1].forEach((s) => {
    [-5.5, -2.5, 0.5, 3.5, 6.5].forEach((z) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.3), warmOak);
      win.position.set(s * 8.9, 6.1, z); addStatic(win);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 1.45), creamTrim);
      sill.position.set(s * 8.84, 5.0, z); addStatic(sill);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 0.05), warmOak);
      mullion.position.set(s * 8.84, 6.1, z); addStatic(mullion);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.08, 8, 16, Math.PI), warmOak);
      arch.rotation.y = Math.PI / 2; arch.position.set(s * 8.88, 7.18, z); addStatic(arch);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.05), warmGlowMat);
      pane.rotation.y = -s * Math.PI / 2; pane.position.set(s * 8.79, 6.1, z); addStatic(pane);
    });
  });
  // Freestanding white partitions, bronze sculptures, velvet stanchions, olive trees & museum bench
  B(0.32, 4.4, 3.6, -4.6, 2.2, 0, whiteGallery);
  B(0.32, 4.4, 3.6, 4.6, 2.2, 0, whiteGallery);
  sculpturePedestal(-2.7, -3.2, 'geo');
  sculpturePedestal(2.7, 2.6, 'geo');
  velvetStanchion(-3.55, -2.35, -1.85, -2.35);
  velvetStanchion(1.85, 1.75, 3.55, 1.75);
  museumBench(0, 1.2, Math.PI / 2, 0x3a2820);
  oliveTreePlanter(-7.8, 7.8);
  oliveTreePlanter(7.8, 7.8);
  trackLightRail(-4.5, 0, 15, 0, 8.0);
  trackLightRail(4.5, 0, 15, 0, 8.0);

  // ---------- CURVED BEND 0 -> 1: North -> East ----------
  const bendFloor0 = new THREE.MeshStandardMaterial({
    map: limestoneTex, bumpMap: tileBump, bumpScale: 0.014, roughnessMap: tileRough, roughness: 1.0, envMapIntensity: 0.55
  });
  buildRingFloor(10, -9, 7.5, 12.5, Math.PI, Math.PI * 1.5, 0.005, bendFloor0);
  buildRingFloor(10, -9, 7.5, 12.5, Math.PI, Math.PI * 1.5, 6.8, whiteGallery, true);
  buildCurvedWall(10, -9, 7.6, 0.35, Math.PI, Math.PI * 1.5, 6.8, whiteGallery);
  buildCurvedWall(10, -9, 12.4, 0.35, Math.PI, Math.PI * 1.5, 6.8, whiteGallery);
  decorateBend(10, -9, Math.PI, Math.PI * 1.5, creamTrim);

  // ---------- HALL 1: Sculpted Light Pavilion (Ref 2) ----------
  const fl1 = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 16.4), new THREE.MeshStandardMaterial({
    map: slateTex, bumpMap: tileBump, bumpScale: 0.01, roughnessMap: tileRough, roughness: 0.85, envMapIntensity: 0.7
  }));
  fl1.rotation.x = -Math.PI / 2; fl1.position.set(21, 0, -19); addStatic(fl1);
  B(22.4, 0.3, 16.4, 21, 8.15, -19, whiteGallery);
  B(22.4, 8.0, 0.35, 21, 4.0, -27.1, whiteGallery);
  B(22.4, 8.0, 0.35, 21, 4.0, -10.9, whiteGallery);
  wallWithDoor(10, -19, 16.4, 8.0, 4.4, 4.4, Math.PI / 2, whiteGallery);
  wallWithDoor(32, -19, 16.4, 8.0, 4.4, 4.4, Math.PI / 2, whiteGallery);
  addPortalDoor(32, -19, Math.PI / 2, 'chrome-slide');
  wallTrim(21, -26.9, 22, 0, darkMetal, darkMetal, 8.0);
  wallTrim(21, -11.1, 22, 0, darkMetal, darkMetal, 8.0);
  // Vertical glowing architectural light fins on outer gallery walls
  [-26.85, -11.15].forEach((z) => [12.5, 21, 29.5].forEach((x) => B(0.12, 6.8, 0.08, x, 3.6, z, coveLedMat)));

  const podProfile = [
    new THREE.Vector2(2.35, 0.0), new THREE.Vector2(1.85, 0.55), new THREE.Vector2(1.65, 1.5),
    new THREE.Vector2(1.62, 4.6), new THREE.Vector2(1.88, 5.7), new THREE.Vector2(2.45, 6.2), new THREE.Vector2(0.0, 6.2)
  ];
  const podGeo = new THREE.LatheGeometry(podProfile, 30);
  const coveGeo = new THREE.RingGeometry(2.15, 2.55, 30);
  [[16.2, -14.6], [16.2, -23.4], [25.8, -14.6], [25.8, -23.4]].forEach(([px, pz]) => {
    const pod = new THREE.Mesh(podGeo, whiteGallery); pod.position.set(px, 0, pz); addStatic(pod);
    const cove = new THREE.Mesh(coveGeo, coveLedMat); cove.rotation.x = -Math.PI / 2; cove.position.set(px, 0.02, pz); addStatic(cove);
  });
  [14.5, 18.8, 23.2, 27.5].forEach((x) => {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 22), coveLedMat);
    disc.position.set(x, 7.2, -19); addStatic(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.05, 8, 24), darkMetal);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 7.1, -19); addStatic(rim);
  });
  museumBench(21, -19, 0, 0x202226);
  trackLightRail(21, -19, 18, Math.PI / 2, 7.6);

  // ---------- CURVED BEND 1 -> 2: East -> North ----------
  buildRingFloor(32, -29, 7.5, 12.5, 0, Math.PI / 2, 0.005, new THREE.MeshStandardMaterial({ map: slateTex, roughness: 0.35, envMapIntensity: 0.6 }));
  buildRingFloor(32, -29, 7.5, 12.5, 0, Math.PI / 2, 6.8, whiteGallery, true);
  buildCurvedWall(32, -29, 7.6, 0.35, 0, Math.PI / 2, 6.8, whiteGallery);
  buildCurvedWall(32, -29, 12.4, 0.35, 0, Math.PI / 2, 6.8, whiteGallery);
  decorateBend(32, -29, 0, Math.PI / 2, darkMetal);

  // ---------- HALL 2: Terracotta Sky Vault (Ref 3) ----------
  const terraMat = wallMat(0xb14326);
  const taupeMat = wallMat(0x413a36);
  const fl2 = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 22.4), new THREE.MeshStandardMaterial({
    map: walnutTex, bumpMap: plankBump, bumpScale: 0.015, roughnessMap: plankRough, roughness: 0.85, envMapIntensity: 0.72
  }));
  fl2.rotation.x = -Math.PI / 2; fl2.position.set(42, 0, -40); addStatic(fl2);
  B(0.45, 8.6, 22.4, 51.1, 4.3, -40, terraMat);
  B(0.45, 8.6, 22.4, 32.9, 4.3, -40, taupeMat);
  wallWithDoor(42, -29, 18.4, 8.5, 4.4, 4.4, 0, taupeMat);
  wallWithDoor(42, -51, 18.4, 8.5, 4.4, 4.4, 0, terraMat);
  addPortalDoor(42, -51, 0, 'walnut-brass');
  wallTrim(33.15, -40, 21.8, Math.PI / 2, darkWalnut, darkWalnut, 8.5);
  wallTrim(50.85, -40, 21.8, -Math.PI / 2, darkWalnut, darkWalnut, 8.5);

  const skyPanel = new THREE.Mesh(new THREE.PlaneGeometry(14, 20), new THREE.MeshBasicMaterial({ map: skyFoliageTex }));
  skyPanel.rotation.x = Math.PI / 2; skyPanel.position.set(42, 8.6, -40); addStatic(skyPanel);
  // Skylight longitudinal mullions + curved organic ribs
  [-4, 0, 4].forEach((ox) => B(0.14, 0.14, 20, 42 + ox, 8.48, -40, darkWalnut));
  for (let z = -49; z <= -31; z += 3.6) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.26, 8, 22, Math.PI), darkWalnut);
    rib.position.set(42, 5.2, z); rib.scale.set(1.0, 0.38, 1.0);
    addStatic(rib);
  }
  B(1.0, 0.45, 16, 50.4, 0.55, -40, warmOak);
  B(1.0, 0.45, 16, 33.6, 0.55, -40, warmOak);
  // Illuminated cove strips & ceramic vases along display ledges
  B(0.1, 0.05, 15.8, 50.0, 0.8, -40, coveLedMat);
  B(0.1, 0.05, 15.8, 34.0, 0.8, -40, coveLedMat);
  [-37.2, -42.8].forEach((vz) => {
    const v1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.48, 14), creamTrim);
    v1.position.set(50.35, 1.02, vz); addStatic(v1);
    const v2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.42, 14), mat(0xc79e47, 0.3, 0.6));
    v2.position.set(33.65, 0.99, vz); addStatic(v2);
  });
  sculpturePedestal(42, -40, 'orb');
  oliveTreePlanter(34.5, -30.6);
  oliveTreePlanter(49.5, -30.6);

  // ---------- CURVED BEND 2 -> 3: North -> West ----------
  const sapWall = wallMat(0x1d3149);
  buildRingFloor(32, -51, 7.5, 12.5, -Math.PI / 2, 0, 0.005, new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.28, envMapIntensity: 0.6 }));
  buildRingFloor(32, -51, 7.5, 12.5, -Math.PI / 2, 0, 6.8, sapWall, true);
  buildCurvedWall(32, -51, 7.6, 0.35, -Math.PI / 2, 0, 6.8, sapWall);
  buildCurvedWall(32, -51, 12.4, 0.35, -Math.PI / 2, 0, 6.8, sapWall);
  decorateBend(32, -51, -Math.PI / 2, 0, goldMat);

  // ---------- HALL 3: Sapphire Dome Rotunda ----------
  const fl3 = new THREE.Mesh(new THREE.CircleGeometry(11.3, 44), new THREE.MeshStandardMaterial({
    map: radialMarbleTex, roughness: 0.2, envMapIntensity: 0.78
  }));
  fl3.rotation.x = -Math.PI / 2; fl3.position.set(21, 0, -61); addStatic(fl3);
  buildCurvedWall(21, -61, 11.1, 0.4, 0.21, Math.PI - 0.21, 7.6, sapWall, 28);
  buildCurvedWall(21, -61, 11.1, 0.4, Math.PI + 0.21, Math.PI * 2 - 0.21, 7.6, sapWall, 28);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.28) continue;
    const px = 21 + Math.cos(a) * 10.75, pz = -61 + Math.sin(a) * 10.75;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.5, 12), goldMat);
    pil.position.set(px, 3.75, pz); addStatic(pil);
    // Radial coffered dome rib rising up to the oculus
    const rib = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.12, 6, 16, Math.PI * 0.34), goldMat);
    rib.position.set(21, 7.2, -61);
    rib.rotation.y = -a;
    addStatic(rib);
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(11.2, 32, 16, 0, Math.PI * 2, 0.28, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({ color: 0x223854, roughness: 0.85, side: THREE.BackSide })
  );
  dome.scale.set(1, 0.45, 1); dome.position.set(21, 7.2, -61); addStatic(dome);
  const oculus = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28), coveLedMat);
  oculus.rotation.x = Math.PI / 2; oculus.position.set(21, 11.6, -61); addStatic(oculus);
  const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.12, 8, 28), goldMat);
  oculusRing.rotation.x = Math.PI / 2; oculusRing.position.set(21, 11.52, -61); addStatic(oculusRing);
  const benchBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.42, 28), creamTrim);
  benchBase.position.set(21, 0.21, -61); addStatic(benchBase);
  const benchPad = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.14, 28), mat(0x7c243a, 0.78));
  benchPad.position.set(21, 0.48, -61); addStatic(benchPad);
  addPortalDoor(10, -61, Math.PI / 2, 'royal-brass');

  // ---------- CURVED BEND 3 -> 4: West -> North ----------
  const roseWall = wallMat(0x4c1d2d);
  buildRingFloor(10, -71, 7.5, 12.5, Math.PI / 2, Math.PI, 0.005, new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.28, envMapIntensity: 0.6 }));
  buildRingFloor(10, -71, 7.5, 12.5, Math.PI / 2, Math.PI, 6.8, roseWall, true);
  buildCurvedWall(10, -71, 7.6, 0.35, Math.PI / 2, Math.PI, 6.8, roseWall);
  buildCurvedWall(10, -71, 12.4, 0.35, Math.PI / 2, Math.PI, 6.8, roseWall);
  decorateBend(10, -71, Math.PI / 2, Math.PI, goldMat);

  // ---------- HALL 4: Deep Stepped Memories Theatre (Stadium Risers, Under-Tread LEDs & Movie Mode) ----------
  const theatreWall = new THREE.MeshStandardMaterial({ color: 0x0b0e18, roughness: 0.94, metalness: 0, envMapIntensity: 0.06 });
  const darkAcoustic = new THREE.MeshStandardMaterial({ color: 0x101522, roughness: 0.92, metalness: 0, envMapIntensity: 0.06 });
  const cinemaFloorMat = new THREE.MeshStandardMaterial({ color: 0x0d111c, roughness: 0.88, metalness: 0, envMapIntensity: 0.06 });
  const blueLedMat = new THREE.MeshBasicMaterial({ color: 0x2ec8ff });
  const warmStepMat = new THREE.MeshBasicMaterial({ color: 0xffcf82 });

  // Upper cinema balcony landing (z: -71..-72.8, y=0) -> 8 stadium steps down (-0.22m/step) to deep pit (y=-1.76m)
  const flEntry = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 2.1), cinemaFloorMat);
  flEntry.rotation.x = -Math.PI / 2; flEntry.position.set(0, 0.002, -71.85); addStatic(flEntry);
  for (let st = 0; st < 8; st++) {
    const sy = -(st + 1) * 0.22;
    const sz = -73.225 - st * 0.85;
    // Solid stadium step tier across hall
    B(18.2, 0.28, 0.90, 0, sy - 0.14, sz, cinemaFloorMat);
    // Illuminated under-tread LED strip along central aisle (4.6m wide) + subtle outer edge markers
    B(4.6, 0.03, 0.04, 0, sy + 0.015, sz + 0.43, warmStepMat);
    [-2.25, 2.25].forEach((ax) => {
      B(0.10, 0.025, 0.20, ax, sy + 0.015, sz, blueLedMat);
    });
  }
  // Sleek sloped cinema stair handrails flanking the downward center aisle (x = ±2.38)
  [-2.38, 2.38].forEach((rx) => {
    for (let st = 0; st <= 8; st += 2) {
      const py = -(st * 0.22);
      const pz = -72.8 - st * 0.85;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.95, 10), darkMetal);
      post.position.set(rx, py + 0.47, pz);
      addStatic(post);
    }
    const railLen = Math.hypot(6.8, 1.76);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, railLen, 10), chromeMat);
    rail.position.set(rx, 0.94 - 0.88, -76.2);
    rail.rotation.x = Math.PI / 2 - Math.atan2(1.76, 6.8);
    addStatic(rail);
  });

  // Lower main cinema floor pit (z: -79.5..-92.5, y = -1.76m) + curved screen apse floor
  const flPit = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 13.8), cinemaFloorMat);
  flPit.rotation.x = -Math.PI / 2; flPit.position.set(0, -1.76, -86.2); addStatic(flPit);
  const apseFl = new THREE.Mesh(new THREE.CircleGeometry(9.2, 32, Math.PI, Math.PI), cinemaFloorMat);
  apseFl.rotation.x = -Math.PI / 2; apseFl.position.set(0, -1.758, -84); addStatic(apseFl);

  // Subtle central glowing cinema aisle carpet + raised plush carpet dais for ONLY ONE sofa (y = -1.60m)
  const aisleStrip = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 10.6), new THREE.MeshStandardMaterial({ color: 0x151c2d, roughness: 0.9, envMapIntensity: 0.05 }));
  aisleStrip.rotation.x = -Math.PI / 2; aisleStrip.position.set(0, -1.752, -84.6); addStatic(aisleStrip);
  [-1.92, 1.92].forEach((ax) => {
    for (let pz = -79.9; pz >= -88.6; pz -= 1.05) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.22), blueLedMat);
      dot.position.set(ax, -1.745, pz); addStatic(dot);
    }
  });
  B(3.6, 0.18, 2.3, 0, -1.69, -82.8, darkAcoustic);
  B(3.64, 0.025, 2.34, 0, -1.595, -82.8, new THREE.MeshStandardMaterial({ color: 0x2a1421, roughness: 0.92, envMapIntensity: 0.05 }));
  B(3.66, 0.02, 0.04, 0, -1.585, -83.95, warmStepMat);

  // Dark acoustic ceiling + longitudinal electric-blue LED lines + full-depth walls down to -2.2m
  B(18.6, 0.3, 24, 0, 8.3, -82, theatreWall);
  [-6.2, -2.2, 2.2, 6.2].forEach((lx) => {
    B(0.08, 0.06, 18.8, lx, 8.10, -81.2, blueLedMat);
  });
  wallWithDoor(0, -71, 18.4, 8.2, 2.8, 3.5, 0, theatreWall);
  B(18.4, 2.4, 0.35, 0, -1.2, -71, theatreWall);
  addPortalDoor(0, -71, 0, 'cinema-door');
  B(0.35, 10.8, 13.4, -9.1, 3.0, -77.5, theatreWall);
  B(0.35, 10.8, 13.4, 9.1, 3.0, -77.5, theatreWall);
  buildCurvedWall(0, -84, 9.1, 0.35, Math.PI, Math.PI * 2, 8.4, theatreWall, 28, -2.4);

  // Angled geometric acoustic wall panels + glowing vertical electric-blue LED strips on left & right
  [-1, 1].forEach((s) => {
    for (let z = -73.5; z >= -87.5; z -= 2.8) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.4, 1.35), darkAcoustic);
      fin.position.set(s * 8.75, 3.0, z);
      fin.rotation.y = s * 0.22;
      addStatic(fin);
      const vLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 10.0, 0.06), blueLedMat);
      vLed.position.set(s * 8.55, 3.0, z);
      addStatic(vLed);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.14), blueLedMat);
      marker.position.set(s * 8.52, -0.35, z - 1.4);
      addStatic(marker);
    }
  });

  // Cinema Projector Housing on rear ceiling + subtle light beam toward big screen
  const proj = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 1.2), darkMetal);
  proj.position.set(0, 7.65, -72.8); addStatic(proj);
  const projLens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.25, 14), blueLedMat);
  projLens.rotation.x = Math.PI / 2; projLens.position.set(0, 7.58, -73.45); addStatic(projLens);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x7bc8ff, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 17.5, 18, 1, true), beamMat);
  beamCone.rotation.x = -Math.PI / 2 + 0.29;
  beamCone.position.set(0, 4.9, -81.8);
  addStatic(beamCone);

  // Massive Wall-to-Wall Cinema Screen (14.6m x 6.9m) at z = -90.6 facing +Z toward the sofa!
  const stage = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.65, 2.4), darkAcoustic);
  stage.position.set(0, -1.50, -90.0); addStatic(stage);
  const screenBorder = new THREE.Mesh(new THREE.BoxGeometry(15.0, 7.25, 0.18), darkMetal);
  screenBorder.position.set(0, 2.45, -90.75); addStatic(screenBorder);
  const screenDefaultTex = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(512, 240, 30, 512, 256, 560);
    gr.addColorStop(0, '#184b8a'); gr.addColorStop(0.55, '#0b1e42'); gr.addColorStop(1, '#060a18');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = 'rgba(85,205,255,0.55)'; g.lineWidth = 4; g.strokeRect(24, 24, 976, 464);
    g.fillStyle = '#e8f6ff'; g.font = 'italic 54px Georgia'; g.textAlign = 'center';
    g.fillText('Our Memories Theatre', 512, 232);
    g.fillStyle = 'rgba(215,235,255,0.82)'; g.font = '25px Georgia';
    g.fillText('Sit together on the sofa and turn on Movie Mode', 512, 294);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const screenMat = new THREE.MeshBasicMaterial({ map: screenDefaultTex });
  const bigScreen = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 6.8), screenMat);
  bigScreen.position.set(0, 2.45, -90.63); addStatic(bigScreen);

  // Soft screen bounce light + dedicated Movie-Mode couple fill light so characters remain visible in the dark!
  const screenGlowLight = new THREE.PointLight(0x78c8ff, 34, 24, 1.5);
  screenGlowLight.position.set(0, 2.2, -87.6);
  const sofaCharLight = new THREE.PointLight(0xd9e8ff, 0, 4.6, 1.8);
  sofaCharLight.position.set(0, -0.15, -83.85);
  scene.add(screenGlowLight, sofaCharLight);

  // ONLY ONE Plush Velvet Loveseat Sofa in the lower center (on the -1.60m dais!)
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(0, -1.60, -82.8);
  const sofaVelvet = new THREE.MeshPhysicalMaterial({ color: 0x5c1830, roughness: 0.78, sheen: 0.45, sheenColor: new THREE.Color(0xc45878) });
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.06, 0.88), darkWalnut);
  sofaBase.position.y = 0.11;
  [-1.16, 1.16].forEach((lx) => [-0.34, 0.34].forEach((lz) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.08, 10), goldMat);
    leg.position.set(lx, 0.04, lz); sofaGroup.add(leg);
  }));
  const seatL = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.74), sofaVelvet);
  seatL.position.set(-0.58, 0.21, -0.02);
  const seatR = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.74), sofaVelvet);
  seatR.position.set(0.58, 0.21, -0.02);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.72, 0.22), sofaVelvet);
  backrest.position.set(0, 0.56, 0.36); backrest.rotation.x = 0.12;
  [-1.22, 1.22].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.88), sofaVelvet);
    arm.position.set(ax, 0.36, 0);
    const armRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.88, 14), sofaVelvet);
    armRoll.rotation.x = Math.PI / 2; armRoll.position.set(ax, 0.57, 0);
    sofaGroup.add(arm, armRoll);
  });
  [-0.95, 0.95].forEach((px, idx) => {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.14), mat(0xd8b978, 0.75));
    pillow.position.set(px, 0.42, 0.16); pillow.rotation.set(-0.25, idx ? -0.35 : 0.35, idx ? 0.15 : -0.15);
    sofaGroup.add(pillow);
  });
  sofaGroup.add(sofaBase, seatL, seatR, backrest);
  addStatic(sofaGroup);

  const THEATRE_SOFA = {
    x: 0, z: -82.8,
    boySeat: { x: 0.25, y: -1.60, z: -82.92, ry: Math.PI },
    girlSeat: { x: -0.25, y: -1.60, z: -82.92, ry: Math.PI },
    exitSpot: { x: 0, z: -84.15 }
  };

  // ---------- Lighting (Optimized: Hemisphere + Key Dir + 2 Dynamic Room Lights) ----------
  const hemiLight = new THREE.HemisphereLight(0xfff4e6, 0x3a2e38, 1.08);
  scene.add(hemiLight);
  const dirLight = new THREE.DirectionalLight(0xfff1dd, 0.72);
  dirLight.position.set(12, 24, 10);
  scene.add(dirLight);
  const nearLightA = new THREE.PointLight(0xffe7c8, 125, 34, 1.6);
  const nearLightB = new THREE.PointLight(0xffe7c8, 95, 30, 1.6);
  nearLightA.position.set(0, 6.6, 0);
  nearLightB.position.set(21, 6.6, -19);
  scene.add(nearLightA, nearLightB);

  // ---------- 30 Museum Frame Slots with Beveled Matboards & Gallery Picture Lights ----------
  const h = Math.PI / 2;
  const slotDefs = [
    [-8.85, 4.2, h], [-8.85, -4.2, h], [8.85, 4.2, -h], [8.85, -4.2, -h], [-5.2, -8.75, 0], [5.2, -8.75, 0],
    [15.2, -11.15, Math.PI], [26.8, -11.15, Math.PI], [15.2, -26.85, 0], [26.8, -26.85, 0], [16.2, -16.28, Math.PI], [25.8, -21.72, 0],
    [33.18, -34.5, h], [33.18, -40, h], [33.18, -45.5, h], [50.82, -34.5, -h], [50.82, -40, -h], [50.82, -45.5, -h],
    ...[0.7, 1.57, 2.44, -2.44, -1.57, -0.7].map((a) => [
      21 + Math.cos(a) * 10.72, -61 + Math.sin(a) * 10.72, Math.atan2(-Math.cos(a), -Math.sin(a))
    ]),
    [-8.85, -75, h], [-8.85, -80.5, h], [8.85, -75, -h], [8.85, -80.5, -h], [-7.4, -87.4, 0.62], [7.4, -87.4, -0.62]
  ];

  const slots = slotDefs.map(([x, z, ry], idx) => ({ x, z, ry, room: (idx / 6) | 0 }));
  const loader = new THREE.TextureLoader();
  const outerMat = goldMat;
  const matboardMat = mat(0xf2ece1, 0.85);
  const innerMat = mat(0x18120e);
  const plaqueMat = mat(0xdfd7c6, 0.35, 0.3);

  function galleryPlaceholderTex(idx) {
    const palettes = [
      ['#ebe4d8', '#c88d55', '#2c353d'],
      ['#e8eaee', '#4e6f8c', '#1e242b'],
      ['#f0dfd2', '#b94827', '#382a24'],
      ['#dfe5ee', '#284a70', '#c79e47'],
      ['#f2e2e7', '#8c2c4a', '#c79e47']
    ];
    const [bg, acc, ink] = palettes[(idx / 6) | 0] || palettes[0];
    const c = document.createElement('canvas'); c.width = 512; c.height = 384;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 384);
    g.fillStyle = acc; g.globalAlpha = 0.82;
    if (idx % 3 === 0) {
      g.beginPath(); g.arc(210 + (idx % 5) * 18, 185, 92, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.globalAlpha = 0.72; g.fillRect(265, 110, 88, 170);
    } else if (idx % 3 === 1) {
      g.beginPath(); g.moveTo(90, 320); g.lineTo(250, 90); g.lineTo(410, 320); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(48, 42, 416, 300);
    } else {
      g.fillRect(90, 75, 160, 230);
      g.fillStyle = ink; g.beginPath(); g.arc(325, 200, 75, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 0.55; g.fillStyle = ink; g.font = 'italic 20px Georgia'; g.textAlign = 'center';
    g.fillText('Frame ' + (idx + 1) + ' · Ready for a memory', 256, 355);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  slots.forEach((s, idx) => {
    const g = new THREE.Group();
    g.position.set(s.x, 3.25, s.z); g.rotation.y = s.ry;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(4.32, 3.32, 0.14), outerMat);
    const matboard = new THREE.Mesh(new THREE.BoxGeometry(4.02, 3.02, 0.15), matboardMat);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 0.16), innerMat);
    s.defaultTex = galleryPlaceholderTex(idx);
    s.photo = new THREE.Mesh(new THREE.PlaneGeometry(3.66, 2.66), new THREE.MeshBasicMaterial({ map: s.defaultTex }));
    s.photo.position.z = 0.095;
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.03), plaqueMat);
    plaque.position.set(0, -1.96, 0.03);
    // Gallery picture light arm & warm LED lamp over the frame
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.42), goldMat);
    lampArm.position.set(0, 1.85, 0.18);
    const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 10), goldMat);
    lampBar.rotation.z = Math.PI / 2; lampBar.position.set(0, 1.84, 0.36);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.8), new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, opacity: idx >= 24 ? 0.08 : 0.42, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.position.z = -0.05;
    if (idx >= 24) g.visible = false; // Keep dark theatre walls clean & distraction-free for the big screen!
    g.add(glow, outer, matboard, inner, s.photo, plaque, lampArm, lampBar);
    addStatic(g);
  });

  function noteTex(text) {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = '#f5ede0'; g.fillRect(0, 0, 800, 600);
    g.strokeStyle = '#c79e47'; g.lineWidth = 8; g.strokeRect(20, 20, 760, 560);
    g.fillStyle = '#2b1d14'; g.font = '36px Georgia';
    const lines = [];
    text.split('\n').forEach((para) => {
      let line = '';
      para.split(' ').forEach((w) => {
        const t = line ? line + ' ' + w : w;
        if (g.measureText(t).width > 680 && line) { lines.push(line); line = w; }
        else line = t;
      });
      lines.push(line);
    });
    lines.slice(0, 10).forEach((l, k) => g.fillText(l, 60, 100 + k * 46));
    return new THREE.CanvasTexture(c);
  }

  let theatreSlides = [], slideIdx = 0, slideTimer = 0;
  function showTheatreSlide(idx) {
    if (!theatreSlides.length) {
      screenMat.map = screenDefaultTex;
      bigScreen.scale.set(1, 1, 1);
      screenMat.needsUpdate = true;
      return;
    }
    const sl = theatreSlides[idx % theatreSlides.length];
    if (sl && sl.photo && sl.photo.material && sl.photo.material.map) {
      screenMat.map = sl.photo.material.map;
      const sx = sl.photo.scale.x, sy = sl.photo.scale.y;
      const aspect = (sx * 3.66) / Math.max(0.1, sy * 2.66);
      const w = aspect > 14.5 / 6.8 ? 14.5 : 6.8 * aspect;
      const h = aspect > 14.5 / 6.8 ? 14.5 / aspect : 6.8;
      bigScreen.scale.set(w / 14.5, h / 6.8, 1);
      screenMat.needsUpdate = true;
    }
  }

  function applyFrames(frames) {
    theatreSlides = [];
    slots.forEach((s, i) => {
      const f = frames[i];
      s.caption = f ? f.caption : '';
      s.title = slotName(i);
      s.has = !!f;
      if (s.video) { s.video.pause(); s.video.removeAttribute('src'); s.video.load(); s.video = null; }
      const m = s.photo.material;
      const setTex = (tex, a) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const w = a > 3.66 / 2.66 ? 3.66 : 2.66 * a;
        const h = a > 3.66 / 2.66 ? 3.66 / a : 2.66;
        s.photo.scale.set(w / 3.66, h / 2.66, 1);
        m.map = tex; m.color.set(0xffffff); m.needsUpdate = true;
        if (theatreSlides.includes(s) && theatreSlides[slideIdx % theatreSlides.length] === s) showTheatreSlide(slideIdx);
      };
      if (!f) {
        s.frameType = ''; s.frameSrc = ''; s.frameText = '';
        m.map = s.defaultTex; m.color.set(0xffffff); m.needsUpdate = true; s.photo.scale.set(1, 1, 1); return;
      }
      theatreSlides.push(s);
      const file = f.file || f.image, type = f.type || 'image';
      s.frameType = type;
      s.frameSrc = file ? '/uploads/' + file : '';
      s.frameText = f.text || '';
      if (type === 'note') setTex(noteTex(f.text || ''), 4 / 3);
      else if (type === 'video') {
        const v = document.createElement('video');
        v.src = '/uploads/' + file; v.loop = true; v.muted = true; v.playsInline = true; v.crossOrigin = 'anonymous';
        s.video = v;
        v.addEventListener('loadedmetadata', () => setTex(new THREE.VideoTexture(v), v.videoWidth / v.videoHeight));
      } else loader.load('/uploads/' + file, (t) => setTex(t, t.image.width / t.image.height));
    });
    slideIdx = 0; slideTimer = 0;
    showTheatreSlide(0);
  }

  // ---------- Exact Walkable Area & Curved Collision Math ----------
  const obstacles = [
    { type: 'box', x: -4.6, z: 0, hw: 0.55, hd: 2.15 },
    { type: 'box', x: 4.6, z: 0, hw: 0.55, hd: 2.15 },
    { type: 'circle', x: -2.7, z: -3.2, r: 1.0 },
    { type: 'circle', x: 2.7, z: 2.6, r: 1.0 },
    { type: 'box', x: 0, z: 1.2, hw: 0.55, hd: 1.3 },
    { type: 'circle', x: -7.8, z: 7.8, r: 0.65 },
    { type: 'circle', x: 7.8, z: 7.8, r: 0.65 },
    { type: 'circle', x: 16.2, z: -14.6, r: 2.25 },
    { type: 'circle', x: 16.2, z: -23.4, r: 2.25 },
    { type: 'circle', x: 25.8, z: -14.6, r: 2.25 },
    { type: 'circle', x: 25.8, z: -23.4, r: 2.25 },
    { type: 'box', x: 21, z: -19, hw: 1.3, hd: 0.55 },
    { type: 'circle', x: 42, z: -40, r: 1.65 },
    { type: 'circle', x: 21, z: -61, r: 2.15 },
    { type: 'box', x: -2.38, z: -76.2, hw: 0.14, hd: 3.45 },
    { type: 'box', x: 2.38, z: -76.2, hw: 0.14, hd: 3.45 },
    { type: 'box', x: 0, z: -82.8, hw: 1.42, hd: 0.56 },
    { type: 'box', x: 0, z: -90.0, hw: 7.8, hd: 1.6 }
  ];

  function inBend(x, z, cx, cz, a0, a1, pad = 0.55) {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d < 7.6 + pad || d > 12.4 - pad) return false;
    let a = Math.atan2(dz, dx);
    while (a < a0 - 0.2) a += Math.PI * 2;
    while (a > a1 + 0.2) a -= Math.PI * 2;
    return a >= a0 - 0.12 && a <= a1 + 0.12;
  }

  // Wall-only bounds check (used by camera so benches/pedestals/sofas NEVER cause sudden zoom-ins!)
  function isInsideWalls(x, z, pad = 0.35) {
    if (Math.abs(x) <= 8.9 - pad && Math.abs(z) <= 8.9 - pad) return true;
    if (Math.abs(x) <= 2.1 - pad * 0.5 && z >= -9.6 && z <= -8.2) return true;
    if (inBend(x, z, 10, -9, Math.PI, Math.PI * 1.5, pad)) return true;
    if (x >= 10.1 + pad && x <= 31.9 - pad && z >= -26.9 + pad && z <= -11.1 - pad) return true;
    if (Math.abs(z + 19) <= 2.1 - pad * 0.5 && ((x >= 9.5 && x <= 10.8) || (x >= 31.2 && x <= 32.5))) return true;
    if (inBend(x, z, 32, -29, 0, Math.PI / 2, pad)) return true;
    if (x >= 33.2 + pad && x <= 50.8 - pad && z >= -50.9 + pad && z <= -29.1 - pad) return true;
    if (Math.abs(x - 42) <= 2.1 - pad * 0.5 && ((z >= -29.85 && z <= -28.2) || (z >= -51.8 && z <= -50.15))) return true;
    if (inBend(x, z, 32, -51, -Math.PI / 2, 0, pad)) return true;
    if (Math.hypot(x - 21, z + 61) <= 10.9 - pad) return true;
    if (Math.abs(z + 61) <= 2.1 - pad * 0.5 && ((x >= 31.0 && x <= 32.6) || (x >= 9.4 && x <= 11.0))) return true;
    if (inBend(x, z, 10, -71, Math.PI / 2, Math.PI, pad)) return true;
    if (Math.abs(x) <= 8.4 - pad && z >= -84 && z <= -71.1 - pad) return true;
    if (z <= -84 && Math.hypot(x, z + 84) <= 8.5 - pad) return true;
    if (Math.abs(x) <= 1.35 - pad * 0.3 && z >= -71.85 && z <= -70.2) return true;
    return false;
  }

  function hitsObstacle(x, z, pad = 0.55) {
    for (const o of obstacles) {
      if (o.type === 'circle' && Math.hypot(x - o.x, z - o.z) < o.r + pad * 0.4) return o;
      if (o.type === 'box' && Math.abs(x - o.x) < o.hw + pad * 0.4 && Math.abs(z - o.z) < o.hd + pad * 0.4) return o;
    }
    return null;
  }

  function isWalkable(x, z, pad = 0.55) {
    return !hitsObstacle(x, z, pad) && isInsideWalls(x, z, pad);
  }

  function clampWalk(x, z, nx, nz) {
    if (isWalkable(nx, nz)) return [nx, nz];
    // If starting inside an obstacle (e.g. standing up from sofa), allow escaping outward!
    const stuckIn = hitsObstacle(x, z);
    if (stuckIn && isInsideWalls(nx, nz)) {
      const dOld = Math.hypot(x - stuckIn.x, z - stuckIn.z);
      const dNew = Math.hypot(nx - stuckIn.x, nz - stuckIn.z);
      if (dNew >= dOld) return [nx, nz];
    }
    if (isWalkable(nx, z)) return [nx, z];
    if (isWalkable(x, nz)) return [x, nz];
    const dx = nx - x, dz = nz - z, step = Math.hypot(dx, dz);
    if (step > 0.0001) {
      const baseA = Math.atan2(dz, dx);
      for (const off of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
        const tx = x + Math.cos(baseA + off) * step * 0.8;
        const tz = z + Math.sin(baseA + off) * step * 0.8;
        if (isWalkable(tx, tz)) return [tx, tz];
      }
    }
    return [x, z];
  }

  function clampCamera(px, pz, cx, cz) {
    // Only collide camera against perimeter walls (fine steps, never snaps on low benches/sofas)
    for (let t = 1.0; t >= 0.35; t -= 0.04) {
      const tx = px + (cx - px) * t, tz = pz + (cz - pz) * t;
      if (isInsideWalls(tx, tz, 0.32)) return [tx, tz];
    }
    return [px, pz];
  }

  // Exact floor height so players step cleanly down 8 stadium stairs into the lower theatre & onto sofa dais
  function getFloorY(x, z) {
    if (z > -72.8) return 0;
    if (z > -79.6) {
      const st = Math.min(7, Math.floor((-72.8 - z) / 0.85));
      return -(st + 1) * 0.22;
    }
    if (Math.abs(x) <= 1.85 && z >= -83.95 && z <= -81.65) return -1.60;
    return -1.76;
  }

  function getRoomAt(x, z) {
    let best = 0, minD = Infinity;
    rooms.forEach((rm, i) => {
      const d = Math.hypot(x - rm.cx, z - rm.cz);
      if (d < minD) { minD = d; best = i; }
    });
    return best;
  }

  const _cBlueOn = new THREE.Color(0x2ec8ff), _cBlueOff = new THREE.Color(0x010306);
  const _cStepOn = new THREE.Color(0xffcf82), _cStepOff = new THREE.Color(0x030201);
  const _cBgOn = new THREE.Color(0x0e0c10), _cBgMovie = new THREE.Color(0x010103);
  const _cFogOn = new THREE.Color(0x141016), _cFogMovie = new THREE.Color(0x010103);
  let movieDarkBlend = 0;

  function updateMuseum(dt, playerCoords, activeRoom, movieMode = false) {
    doors.forEach((d) => {
      const near = !movieMode && playerCoords.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < 5.6);
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 6.5);
      d.panels.forEach((p) => {
        if (p.mode === 'swing') p.mesh.rotation.y = p.side * d.open * 1.38;
        else p.mesh.position.x = p.side * d.open * 1.85;
      });
    });
    const inTheatre = activeRoom === 4;
    const rA = rooms[activeRoom] || rooms[0];
    const rB = rooms[Math.min(4, activeRoom + 1)] || rA;
    nearLightA.position.x += (rA.cx - nearLightA.position.x) * Math.min(1, dt * 4);
    nearLightA.position.z += (rA.cz - nearLightA.position.z) * Math.min(1, dt * 4);
    nearLightB.position.x += (rB.cx - nearLightB.position.x) * Math.min(1, dt * 4);
    nearLightB.position.z += (rB.cz - nearLightB.position.z) * Math.min(1, dt * 4);

    movieDarkBlend += ((movieMode ? 1 : 0) - movieDarkBlend) * Math.min(1, dt * 3.5);
    const targetHemi = movieMode ? 0.015 : (inTheatre ? 0.34 : 1.08);
    const targetDir = movieMode ? 0.0 : (inTheatre ? 0.16 : 0.72);
    const targetNA = movieMode ? 0.0 : (inTheatre ? 12 : 125);
    const targetNB = movieMode ? 0.0 : (inTheatre ? 10 : 95);

    hemiLight.intensity += (targetHemi - hemiLight.intensity) * Math.min(1, dt * 3.5);
    dirLight.intensity += (targetDir - dirLight.intensity) * Math.min(1, dt * 3.5);
    nearLightA.intensity += (targetNA - nearLightA.intensity) * Math.min(1, dt * 3.5);
    nearLightB.intensity += (targetNB - nearLightB.intensity) * Math.min(1, dt * 3.5);

    // Movie Mode: darken room walls/LEDs completely while keeping the giant screen & seated couple visible
    blueLedMat.color.lerpColors(_cBlueOn, _cBlueOff, movieDarkBlend);
    warmStepMat.color.lerpColors(_cStepOn, _cStepOff, movieDarkBlend);
    if (scene.background && scene.background.isColor) scene.background.lerpColors(_cBgOn, _cBgMovie, movieDarkBlend);
    if (scene.fog && scene.fog.color) scene.fog.color.lerpColors(_cFogOn, _cFogMovie, movieDarkBlend);
    beamMat.opacity = 0.045 + movieDarkBlend * 0.035;
    screenGlowLight.intensity += ((movieMode ? 52 : 34) - screenGlowLight.intensity) * Math.min(1, dt * 3.5);
    sofaCharLight.intensity += ((movieMode ? 18 : 0) - sofaCharLight.intensity) * Math.min(1, dt * 3.5);

    if (theatreSlides.length > 1) {
      slideTimer += dt;
      if (slideTimer > (movieMode ? 4.5 : 5.5)) {
        slideTimer = 0;
        slideIdx = (slideIdx + 1) % theatreSlides.length;
        showTheatreSlide(slideIdx);
      }
    }
  }

  const makeAvatar = (female, name) => {
    const av = buildRealisticAvatar(female, name);
    scene.add(av);
    return av;
  };
  const animate = (av, speed, dt) => animateSculpted(av, speed, dt);

  return {
    rooms, slots, THEATRE_SOFA, applyFrames, makeAvatar, animate,
    clampWalk, clampCamera, getFloorY, getRoomAt, updateMuseum
  };
}
