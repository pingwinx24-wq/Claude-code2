// The single map: "Сонячні острови" — ocean, islands, clouds, launch ramp, collectibles.
import * as THREE from 'three';
import { RAMP } from './physics.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, envMapIntensity: 0.35, ...extra });
const MAT = {
  sand: std('#f3d58e'),
  grass: std('#5fd068'),
  grassDark: std('#3fb455'),
  rock: std('#9aa3ad'),
  trunk: std('#a0703c'),
  leaf: std('#2fbf5a'),
  cloud: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, emissive: '#dfefff', emissiveIntensity: 0.35, envMapIntensity: 0.3, transparent: true, opacity: 0.88, depthWrite: false }),
  wood: std('#b77b42'),
  woodDark: std('#7d4d25'),
  red: std('#ef3b2d'),
  white: std('#ffffff'),
  coin: new THREE.MeshStandardMaterial({ color: '#ffc61a', metalness: 0.55, roughness: 0.25, emissive: '#ffae00', emissiveIntensity: 0.35 }),
  ring: new THREE.MeshStandardMaterial({ color: '#ff7a1a', emissive: '#ff5a00', emissiveIntensity: 0.6, roughness: 0.4 }),
  sail: std('#fff8e8', { side: THREE.DoubleSide }),
  hull: std('#3d7bd9'),
};

function textSprite(text, { bg = 'rgba(0,0,0,.45)', color = '#fff', w = 256, h = 96, font = 54, scale = 6 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    const r = 24;
    g.beginPath();
    g.roundRect ? g.roundRect(4, 4, w - 8, h - 8, r) : g.rect(4, 4, w - 8, h - 8);
    g.fill();
  }
  g.font = `900 ${font}px Rubik, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(0,0,0,.6)';
  g.strokeText(text, w / 2, h / 2 + 3);
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(scale, (scale * h) / w, 1);
  return s;
}

function waterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1e9fd8';
  g.fillRect(0, 0, 256, 256);
  const r = rng(7);
  for (let i = 0; i < 70; i++) {
    const x = r() * 256, y = r() * 256, l = 10 + r() * 30;
    g.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.25})`;
    g.lineWidth = 2 + r() * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + l / 2, y - 4, x + l, y);
    g.stroke();
    // wrap
    g.beginPath();
    g.moveTo(x - 256, y);
    g.quadraticCurveTo(x - 256 + l / 2, y - 4, x - 256 + l, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function palm(r, x, y, z, s = 1) {
  const g = new THREE.Group();
  const h = (3 + r() * 2.5) * s;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.3 * s, h, 6), MAT.trunk);
  trunk.position.y = h / 2;
  trunk.rotation.z = (r() - 0.5) * 0.25;
  g.add(trunk);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5 * s, 2.6 * s, 4), MAT.leaf);
    leaf.geometry.translate(0, 1.3 * s, 0);
    leaf.scale.z = 0.3;
    leaf.position.y = h;
    leaf.rotation.y = (i / 6) * Math.PI * 2;
    leaf.rotation.z = 1.9;
    const piv = new THREE.Group();
    piv.rotation.y = (i / 6) * Math.PI * 2 + r();
    leaf.rotation.y = 0;
    piv.add(leaf);
    g.add(piv);
  }
  g.position.set(x, y, z);
  return g;
}

function island(r, radius, height, hill = true) {
  const g = new THREE.Group();
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius, height, 18), MAT.sand);
  sand.position.y = height / 2 - 1.2;
  g.add(sand);
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius * 0.78, 0.6, 18), MAT.grass);
  grass.position.y = height - 1.2 + 0.25;
  g.add(grass);
  if (hill && radius > 18 && r() < 0.7) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius * (0.4 + r() * 0.5), 9), MAT.grassDark);
    hill.position.set((r() - 0.5) * radius * 0.4, height - 1.2 + radius * 0.2, (r() - 0.5) * radius * 0.4);
    g.add(hill);
  }
  const top = height - 1.2 + 0.5;
  const palms = Math.floor(1 + radius / 7);
  for (let i = 0; i < palms; i++) {
    const a = r() * Math.PI * 2, d = radius * (0.35 + r() * 0.35);
    g.add(palm(r, Math.cos(a) * d, top, Math.sin(a) * d, 0.8 + radius / 40));
  }
  for (let i = 0; i < 3; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + r() * 2.5, 0), MAT.rock);
    const a = r() * Math.PI * 2;
    rock.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    g.add(rock);
  }
  return g;
}

function cloud(r, s) {
  const g = new THREE.Group();
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), MAT.cloud);
    const k = (0.6 + r() * 0.7) * s;
    m.scale.set(k * 1.3, k, k);
    m.position.set((i - n / 2) * s * 0.9 + r() * s * 0.4, r() * s * 0.4, (r() - 0.5) * s * 0.8);
    g.add(m);
  }
  return g;
}

function boat(r) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 1.8), MAT.hull);
  hull.position.y = 0.3;
  g.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5), MAT.woodDark);
  mast.position.y = 3;
  g.add(mast);
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(2.6, 0); sh.lineTo(0, 4.2); sh.closePath();
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sh), MAT.sail);
  sail.position.set(0.1, 1.1, 0);
  g.add(sail);
  g.rotation.y = r() * Math.PI * 2;
  return g;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    // sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#1c86ea') }, mid: { value: new THREE.Color('#62b8f5') }, bottom: { value: new THREE.Color('#d4f0ff') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.7, h)) : mix(bottom, mid, smoothstep(-0.05, 0.15, h)); gl_FragColor = vec4(c,1.0); }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 24, 16), skyMat);
    this.sky.renderOrder = -1;
    scene.add(this.sky);
    scene.fog = new THREE.Fog('#cdeeff', 250, 2600);

    scene.add(new THREE.HemisphereLight('#dff3ff', '#3a7fa8', 0.9));
    const sun = new THREE.DirectionalLight('#fff6e0', 2.2);
    sun.position.set(-40, 80, 60);
    scene.add(sun);
    this.sun = sun;
    scene.add(sun.target);

    // ocean
    this.waterTex = waterTexture();
    this.waterTex.repeat.set(300, 300);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000),
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: this.waterTex, roughness: 0.4, metalness: 0.0, envMapIntensity: 0.15 })
    );
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    this.water = water;

    this.buildLaunchSite();

    this.chunks = new Map(); // scenery
    this.pathChunks = new Map(); // collectibles
    this.coinGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.2, 20);
    this.coinGeo.rotateZ(Math.PI / 2);
    this.ringGeo = new THREE.TorusGeometry(3.6, 0.38, 10, 36);
    this.ringGeo.rotateY(Math.PI / 2);
    this.coins = [];
    this.rings = [];

    // record flag
    this.record = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 26, 8), MAT.white);
    pole.position.y = 13;
    this.record.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.5), new THREE.MeshStandardMaterial({ color: '#ff2d55', side: THREE.DoubleSide, emissive: '#801030', emissiveIntensity: 0.4 }));
    flag.position.set(0, 24, 3);
    flag.rotation.y = Math.PI / 2;
    this.record.add(flag);
    this.recordFlag = flag;
    this.recordLabel = null;
    this.record.position.set(0, 0, -9);
    this.record.visible = false;
    scene.add(this.record);

    // particles
    this.parts = [];
    this.partGeo = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 220; i++) {
      const m = new THREE.Mesh(this.partGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      this.parts.push({ m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, grav: 0 });
    }
    this.partIdx = 0;

    // blob shadow
    const sc = document.createElement('canvas');
    sc.width = sc.height = 64;
    const sg = sc.getContext('2d');
    const grd = sg.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,30,60,.55)');
    grd.addColorStop(1, 'rgba(0,30,60,0)');
    sg.fillStyle = grd;
    sg.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.08;
    scene.add(this.shadow);
  }

  buildLaunchSite() {
    const g = new THREE.Group();
    const r = rng(42);
    const isl = island(r, 23, 2.35, false);
    isl.position.set(-18, 0, 0);
    // remove palms that would sit on the ramp
    isl.children = isl.children.filter((c) => !(c.isGroup && c.position.z > -5));
    for (let i = 0; i < 4; i++) isl.add(palm(r, -14 + i * 7, 2.5, -9 - (i % 2) * 5, 1.2));
    g.add(isl);
    const a = RAMP.angle, len = RAMP.len;
    const sx = RAMP.endX - Math.cos(a) * len, sy = RAMP.endY - Math.sin(a) * len;
    this.rampStart = new THREE.Vector2(sx, sy);
    // flat launch pad in front of the ramp
    const pad = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 3.4), MAT.woodDark);
    pad.position.set(sx - 4.3, sy - 0.2, 0);
    g.add(pad);
    for (const z of [1.6, -1.6]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(9, 0.42, 0.25), MAT.white);
      stripe.position.set(sx - 4.3, sy - 0.19, z);
      g.add(stripe);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.35, 2.6), MAT.wood);
    deck.position.set((sx + RAMP.endX) / 2 - Math.sin(a) * 0.175, (sy + RAMP.endY) / 2 - Math.cos(a) * 0.175, 0);
    deck.rotation.z = a;
    g.add(deck);
    for (const z of [1.35, -1.35]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.25, 0.18), MAT.red);
      rail.position.set(deck.position.x - Math.sin(a) * -0.25, deck.position.y + Math.cos(a) * 0.25, z);
      rail.rotation.z = a;
      g.add(rail);
    }
    // legs
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const x = sx + (RAMP.endX - sx) * t, y = sy + (RAMP.endY - sy) * t;
      const h = y - 1.5;
      if (h < 0.4) continue;
      for (const z of [1.1, -1.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), MAT.woodDark);
        leg.position.set(x, 1.5 + h / 2 - 0.2, z);
        g.add(leg);
      }
    }
    // lighthouse
    const lh = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.6 - i * 0.18, 1.8 - i * 0.18, 2.4, 14), i % 2 ? MAT.red : MAT.white);
      seg.position.y = 1.2 + i * 2.4;
      lh.add(seg);
    }
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 10), new THREE.MeshBasicMaterial({ color: '#fff3a0' }));
    lamp.position.y = 12.7;
    lh.add(lamp);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.4, 10), MAT.red);
    roof.position.y = 14.1;
    lh.add(roof);
    lh.position.set(-28, 2, -10);
    g.add(lh);
    // flags at the ramp end
    for (const z of [2.2, -2.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3), MAT.white);
      p.position.set(RAMP.endX - 0.6, RAMP.endY + 1.1, z);
      g.add(p);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshStandardMaterial({ color: '#ffd21a', side: THREE.DoubleSide }));
      f.position.set(RAMP.endX - 1.1, RAMP.endY + 2.25, z);
      g.add(f);
    }
    this.scene.add(g);
    this.launchSite = g;
  }

  // ---------- scenery ----------
  buildChunk(i) {
    const g = new THREE.Group();
    const r = rng(1000 + i * 7919);
    const x0 = i * 100;
    if (i >= 1) {
      // distance buoy
      const b = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 1.6, 10), i % 5 === 0 ? MAT.red : MAT.white);
      body.position.y = 0.4;
      b.add(body);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 10), MAT.red);
      top.position.y = 1.8;
      b.add(top);
      const label = textSprite(`${x0} м`, { scale: i % 5 === 0 ? 9 : 6 });
      label.position.y = i % 5 === 0 ? 6 : 4.5;
      b.add(label);
      b.position.set(x0, 0, -7);
      g.add(b);
    }
    if (i >= 0) {
      const n = r() < 0.55 ? 1 : r() < 0.5 ? 2 : 0;
      for (let k = 0; k < n; k++) {
        const rad = 10 + r() * 34;
        const side = r() < 0.5 ? -1 : 1;
        const z = side * (rad + 30 + r() * 380);
        const isl = island(r, rad, 2.2 + r() * 3);
        isl.position.set(x0 + r() * 100, 0, z);
        g.add(isl);
      }
      if (r() < 0.35) {
        const bt = boat(r);
        bt.position.set(x0 + r() * 100, 0, (r() < 0.5 ? -1 : 1) * (25 + r() * 120));
        g.add(bt);
      }
    }
    const nc = 2 + Math.floor(r() * 3);
    for (let k = 0; k < nc; k++) {
      const s = 4 + r() * 10;
      const c = cloud(r, s);
      const near = r() < 0.3;
      c.position.set(x0 + r() * 100, 25 + r() * (near ? 150 : 600), (r() < 0.5 ? -1 : 1) * ((near ? 35 : 80) + r() * (near ? 60 : 600)));
      g.add(c);
    }
    this.scene.add(g);
    return g;
  }

  updateChunks(camX) {
    const from = Math.floor((camX - 250) / 100), to = Math.floor((camX + 2200) / 100);
    for (const [i, g] of this.chunks) {
      if (i < from || i > to) { this.scene.remove(g); disposeGroup(g); this.chunks.delete(i); }
    }
    for (let i = Math.max(-1, from); i <= to; i++) if (!this.chunks.has(i)) this.chunks.set(i, this.buildChunk(i));
  }

  // ---------- collectibles ----------
  resetPath(seed) {
    for (const c of this.coins) this.scene.remove(c.m);
    for (const c of this.rings) this.scene.remove(c.m);
    this.coins = [];
    this.rings = [];
    this.pathSeed = seed;
    this.pathUntil = 1; // chunk index generated up to
  }

  genPath(i, py, slope) {
    const r = rng(this.pathSeed * 31 + i * 104729);
    const x0 = i * 60;
    // place coins near the altitude the plane is flying at, so the player can steer into them
    const pattern = r();
    const ahead = x0 - this.lastPx;
    const predicted = py + Math.max(-40, Math.min(40, slope * ahead));
    const baseY = Math.max(2.5, predicted + (r() - 0.5) * 14);
    const add = (x, y) => {
      const m = new THREE.Mesh(this.coinGeo, MAT.coin);
      m.position.set(x, y, 0);
      this.scene.add(m);
      this.coins.push({ m, x, y, taken: false });
    };
    if (pattern < 0.4) {
      for (let k = 0; k < 5; k++) add(x0 + 10 + k * 4, baseY);
    } else if (pattern < 0.7) {
      for (let k = 0; k < 7; k++) add(x0 + 6 + k * 4, baseY + Math.sin((k / 6) * Math.PI) * 6);
    } else if (pattern < 0.85) {
      for (let k = 0; k < 5; k++) add(x0 + 20, baseY + k * 2.6);
    } else {
      for (let k = 0; k < 6; k++) add(x0 + 8 + k * 4, baseY + (k % 2) * 3);
    }
    if (i > 3 && r() < 0.28) {
      const y = Math.max(5, predicted + (r() - 0.5) * 12);
      const m = new THREE.Mesh(this.ringGeo, MAT.ring);
      m.position.set(x0 + 45, y, 0);
      this.scene.add(m);
      this.rings.push({ m, x: x0 + 45, y, taken: false });
    }
  }

  updatePath(px, py = 8, slope = 0) {
    const need = Math.floor((px + 320) / 60);
    this.lastPx = px;
    while (this.pathUntil <= need) this.genPath(this.pathUntil++, py, slope);
    // drop far-behind collectibles
    if (this.coins.length > 400) {
      this.coins = this.coins.filter((c) => {
        if (c.x < px - 150) { this.scene.remove(c.m); return false; }
        return true;
      });
    }
  }

  // ---------- record flag ----------
  setRecord(best) {
    if (best < 15) { this.record.visible = false; return; }
    this.record.visible = true;
    this.record.position.x = best;
    if (this.recordLabel) { this.record.remove(this.recordLabel); this.recordLabel.material.map.dispose(); }
    this.recordLabel = textSprite(`РЕКОРД ${Math.floor(best)} м`, { bg: 'rgba(255,45,85,.85)', w: 512, h: 110, font: 60, scale: 12 });
    this.recordLabel.position.set(0, 29, 0);
    this.record.add(this.recordLabel);
  }

  // ---------- particles ----------
  emit(x, y, z, { color = '#ffffff', vx = 0, vy = 0, vz = 0, spread = 1, life = 0.8, s0 = 0.3, s1 = 1.2, grav = 0, opacity = 0.8 } = {}) {
    const p = this.parts[this.partIdx];
    this.partIdx = (this.partIdx + 1) % this.parts.length;
    p.m.visible = true;
    p.m.position.set(x, y, z);
    p.m.material.color.set(color);
    p.m.material.opacity = opacity;
    p.o = opacity;
    p.vx = vx + (Math.random() - 0.5) * spread;
    p.vy = vy + (Math.random() - 0.5) * spread;
    p.vz = vz + (Math.random() - 0.5) * spread;
    p.life = 0; p.max = life; p.s0 = s0; p.s1 = s1; p.grav = grav;
    p.m.scale.setScalar(s0);
  }

  splash(x, big = true) {
    const n = big ? 40 : 18;
    for (let i = 0; i < n; i++) {
      this.emit(x + (Math.random() - 0.5) * 2, 0.3, (Math.random() - 0.5) * 2, {
        color: i % 3 ? '#ffffff' : '#bfefff', vx: (Math.random() - 0.3) * 6, vy: 6 + Math.random() * (big ? 12 : 7), vz: (Math.random() - 0.5) * 8,
        spread: 1, life: 1.1, s0: 0.35, s1: 0.15, grav: 22, opacity: 0.95,
      });
    }
  }

  sparkle(x, y, z) {
    for (let i = 0; i < 8; i++) {
      this.emit(x, y, z, { color: '#ffe066', vx: 0, vy: 2, spread: 9, life: 0.45, s0: 0.25, s1: 0.05, opacity: 1 });
    }
  }

  update(dt, camera) {
    this.time += dt;
    const cx = camera.position.x, cz = camera.position.z;
    this.water.position.set(cx, 0, cz);
    this.waterTex.offset.set(cx / 20 + this.time * 0.01, -cz / 20 + this.time * 0.006);
    this.sky.position.copy(camera.position);
    this.sun.position.set(cx - 40, 80, cz + 60);
    this.sun.target.position.set(cx, 0, cz);
    this.scene.fog.far = 2600 + Math.max(0, camera.position.y) * 1.6;
    this.scene.fog.near = 250 + Math.max(0, camera.position.y) * 0.8;
    for (const c of this.coins) if (!c.taken) c.m.rotation.y += dt * 3;
    for (const c of this.rings) c.m.rotation.x += dt * 1.5;
    if (this.record.visible) this.recordFlag.rotation.x = Math.sin(this.time * 3) * 0.15;
    for (const p of this.parts) {
      if (!p.m.visible) continue;
      p.life += dt;
      if (p.life >= p.max) { p.m.visible = false; continue; }
      const k = p.life / p.max;
      p.vy -= p.grav * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;
      if (p.grav && p.m.position.y < 0) { p.m.visible = false; continue; }
      p.m.scale.setScalar(p.s0 + (p.s1 - p.s0) * k);
      p.m.material.opacity = p.o * (1 - k);
    }
  }
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.isMesh && o.geometry) o.geometry.dispose();
    if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
  });
}
