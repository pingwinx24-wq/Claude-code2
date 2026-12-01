// Procedural plane model. Each upgrade level changes the look:
// wooden crate -> painted box -> fuselage -> cockpit -> tail -> sleek mini plane,
// wings grow, engine goes propeller -> big propeller -> jet -> twin jet, turbo adds boosters.
import * as THREE from 'three';
import { tier } from './upgrades.js';

const cache = {};
function mat(key, make) {
  if (!cache[key]) cache[key] = make();
  return cache[key];
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c08a4e';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#b57f45' : '#c9955a';
    g.fillRect(0, i * 32 + 2, 128, 28);
    g.strokeStyle = 'rgba(90,50,20,.35)';
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      const y = i * 32 + 6 + k * 4;
      g.moveTo(0, y);
      g.bezierCurveTo(40, y + 2, 80, y - 2, 128, y + 1);
      g.stroke();
    }
  }
  g.fillStyle = '#6e4420';
  for (let i = 0; i <= 4; i++) g.fillRect(0, i * 32 - 1, 128, 3);
  // nails
  g.fillStyle = '#555';
  for (let i = 0; i < 4; i++) { g.fillRect(6, i * 32 + 14, 4, 4); g.fillRect(118, i * 32 + 14, 4, 4); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const M = {
  wood: () => mat('wood', () => new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.85 })),
  woodDark: () => mat('woodDark', () => new THREE.MeshStandardMaterial({ color: '#7a4a22', roughness: 0.9 })),
  orange: () => mat('orange', () => new THREE.MeshStandardMaterial({ color: '#ff8a1e', roughness: 0.5 })),
  red: () => mat('red', () => new THREE.MeshStandardMaterial({ color: '#e8352a', roughness: 0.35, metalness: 0.15 })),
  white: () => mat('white', () => new THREE.MeshStandardMaterial({ color: '#f5f6fa', roughness: 0.35, metalness: 0.1 })),
  yellow: () => mat('yellow', () => new THREE.MeshStandardMaterial({ color: '#ffc41f', roughness: 0.4, metalness: 0.2 })),
  gold: () => mat('gold', () => new THREE.MeshStandardMaterial({ color: '#ffcc33', roughness: 0.25, metalness: 0.8 })),
  dark: () => mat('dark', () => new THREE.MeshStandardMaterial({ color: '#2d3038', roughness: 0.5, metalness: 0.5 })),
  metal: () => mat('metal', () => new THREE.MeshStandardMaterial({ color: '#b9c0cc', roughness: 0.25, metalness: 0.85 })),
  glass: () => mat('glass', () => new THREE.MeshStandardMaterial({ color: '#4fc8ff', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 })),
  rubber: () => mat('rubber', () => new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: 0.9 })),
  glowRed: () => mat('glowRed', () => new THREE.MeshBasicMaterial({ color: '#ff2a2a' })),
  glowGreen: () => mat('glowGreen', () => new THREE.MeshBasicMaterial({ color: '#2aff6a' })),
  glowOrange: () => mat('glowOrange', () => new THREE.MeshBasicMaterial({ color: '#ffae3a' })),
  flame: () => mat('flame', () => new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })),
  flameBlue: () => mat('flameBlue', () => new THREE.MeshBasicMaterial({ color: '#7fd7ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })),
};

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

// Cylinder whose axis lies along X (top = +X).
function cylX(rFront, rBack, len, seg, material) {
  const g = new THREE.CylinderGeometry(rFront, rBack, len, seg);
  g.rotateZ(-Math.PI / 2);
  return new THREE.Mesh(g, material);
}

// One wing half: planform in X/Z, extruded in Y. Leading edge root at origin, span towards +Z.
function wingHalf(span, rootChord, tipChord, sweep, thick, material) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(-rootChord, 0);
  s.lineTo(-sweep - tipChord, span);
  s.lineTo(-sweep, span);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.rotateX(Math.PI / 2); // shape y -> world z, extrusion -> world -y
  g.translate(0, thick / 2, 0);
  return new THREE.Mesh(g, material);
}

function finShape(h, root, tip, sweep, thick, material) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(-root, 0);
  s.lineTo(-sweep - tip, h);
  s.lineTo(-sweep, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  return new THREE.Mesh(g, material);
}

function propeller(radius, blades, bladeMat, hubMat) {
  const p = new THREE.Group();
  const hub = cylX(0.09, 0.11, 0.14, 12, hubMat);
  p.add(hub);
  for (let i = 0; i < blades; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, radius, 0.12), bladeMat);
    b.geometry.translate(0, radius / 2, 0);
    b.geometry.rotateY(0.35); // blade pitch
    b.rotation.x = (i / blades) * Math.PI * 2;
    p.add(b);
  }
  // translucent disk for motion blur when spinning
  const disk = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  disk.rotation.y = Math.PI / 2;
  disk.name = 'blurDisk';
  p.add(disk);
  return p;
}

export function buildPlane(L) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const tb = tier(L.body), tw = tier(L.wings), te = tier(L.engine), tf = tier(L.fuel);
  const fx = { props: [], flames: [], turboFlames: [], exhausts: [], smokePoints: [] };

  // ---------------- BODY ----------------
  let noseX, tailX, topY, bottomY, bodyR;
  if (tb === 0) {
    const crate = mesh(new THREE.BoxGeometry(1.9, 0.85, 0.85), M.wood());
    model.add(crate);
    // reinforcement frames
    for (const x of [-0.92, 0.92]) model.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.9), M.woodDark(), x, 0, 0));
    noseX = 0.96; tailX = -0.96; topY = 0.43; bottomY = -0.43; bodyR = 0.43;
  } else if (tb === 1) {
    model.add(mesh(new THREE.BoxGeometry(2.0, 0.8, 0.8), M.orange()));
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 0.5, 4), M.orange());
    nose.geometry.rotateY(Math.PI / 4);
    nose.geometry.rotateZ(-Math.PI / 2);
    nose.position.x = 1.25;
    model.add(nose);
    model.add(mesh(new THREE.BoxGeometry(2.02, 0.12, 0.82), M.white(), 0, 0.05, 0));
    // little seat back
    model.add(mesh(new THREE.BoxGeometry(0.12, 0.35, 0.6), M.dark(), -0.2, 0.55, 0));
    noseX = 1.5; tailX = -1.0; topY = 0.4; bottomY = -0.4; bodyR = 0.4;
  } else {
    const len = tb === 2 ? 2.6 : tb === 3 ? 2.7 : tb === 4 ? 2.85 : 3.0;
    const rF = tb >= 5 ? 0.4 : 0.42;
    const rB = tb >= 4 ? 0.14 : 0.18;
    const fus = cylX(rF, rB, len, 20, M.red());
    model.add(fus);
    const cap = mesh(new THREE.SphereGeometry(rF, 20, 14), M.red(), len / 2, 0, 0);
    cap.scale.set(tb >= 5 ? 1.1 : 0.65, 1, 1);
    model.add(cap);
    const tailCap = mesh(new THREE.SphereGeometry(rB, 12, 8), M.red(), -len / 2, 0, 0);
    model.add(tailCap);
    noseX = len / 2 + rF * cap.scale.x; tailX = -len / 2; topY = rF; bottomY = -rF; bodyR = rF;
    if (tb >= 3) {
      const canopy = mesh(new THREE.SphereGeometry(0.3, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.glass(), 0.35, rF * 0.72, 0);
      canopy.scale.set(1.9, 1.0, 0.95);
      model.add(canopy);
      // white band
      const band = cylX(rF * 0.86 + 0.012, rF * 0.78 + 0.012, 0.25, 20, M.white());
      band.position.x = -len * 0.18;
      model.add(band);
    }
    if (tb >= 4) {
      const fin = finShape(0.75, 0.75, 0.32, 0.38, 0.06, M.yellow());
      fin.position.set(tailX + 0.75, rB * 0.6, 0);
      model.add(fin);
      for (const side of [1, -1]) {
        const st = wingHalf(0.62, 0.45, 0.25, 0.15, 0.05, M.yellow());
        st.position.set(tailX + 0.5, 0.02, 0);
        st.scale.z = side;
        model.add(st);
      }
    }
    if (tb >= 5) {
      // racing stripes + landing gear
      const stripe = cylX(rF + 0.01, rF * 0.7 + 0.01, 0.12, 20, M.yellow());
      stripe.position.x = len * 0.18;
      model.add(stripe);
      for (const z of [0.42, -0.42]) {
        const strut = mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), M.dark(), 0.45, -rF - 0.08, z * 0.8);
        strut.rotation.x = z > 0 ? -0.35 : 0.35;
        model.add(strut);
        const wheel = cylX(0.14, 0.14, 0.1, 16, M.rubber());
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(0.45, -rF - 0.28, z);
        model.add(wheel);
      }
      const tw2 = mesh(new THREE.SphereGeometry(0.07, 10, 8), M.rubber(), tailX + 0.1, -rB - 0.05, 0);
      model.add(tw2);
      model.add(mesh(new THREE.BoxGeometry(0.03, 0.3, 0.03), M.dark(), -0.4, rF + 0.12, 0));
      bottomY = -rF - 0.42;
    }
  }

  // ---------------- WINGS ----------------
  let wingSpan = 0, wingY = 0, wingX = 0, wingChord = 0;
  if (L.wings > 0) {
    wingSpan = 0.45 + L.wings * 0.085; // per side
    const highWing = tw <= 2;
    wingY = highWing ? topY + 0.04 : tb >= 2 ? -bodyR * 0.25 : 0;
    wingX = tb >= 2 ? 0.25 : 0.05;
    if (tw === 1) {
      wingChord = 0.6;
      const plank = mesh(new THREE.BoxGeometry(wingChord, 0.06, wingSpan * 2 + 0.6), M.wood(), wingX, wingY, 0);
      model.add(plank);
    } else if (tw === 2) {
      wingChord = 0.7;
      for (const side of [1, -1]) {
        const w = mesh(new THREE.BoxGeometry(wingChord, 0.08, wingSpan + 0.3), M.white(), wingX, wingY, side * (wingSpan + 0.3) / 2);
        w.rotation.x = side * -0.06;
        model.add(w);
      }
      // struts to body
      for (const side of [1, -1]) {
        const s = mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), M.dark(), wingX, wingY - 0.3, side * 0.7);
        s.rotation.x = side * 0.7;
        model.add(s);
      }
    } else {
      wingChord = 0.95;
      const tip = tw >= 5 ? 0.38 : 0.5;
      const sweep = tw >= 5 ? wingSpan * 0.4 : tw >= 4 ? 0.25 : 0.12;
      for (const side of [1, -1]) {
        const w = wingHalf(wingSpan, wingChord, tip, sweep, 0.09, M.white());
        w.position.set(wingX + wingChord / 2, wingY, 0);
        w.scale.z = side;
        w.rotation.x = side * -0.05;
        model.add(w);
        // red tip
        const tipM = mesh(new THREE.BoxGeometry(tip, 0.1, 0.2), M.red(), wingX + wingChord / 2 - sweep - tip / 2, wingY + side * 0 , side * (wingSpan - 0.1));
        model.add(tipM);
        if (tw >= 4) {
          const wl = finShape(0.38, tip, tip * 0.5, 0.18, 0.04, M.red());
          wl.position.set(wingX + wingChord / 2 - sweep, wingY + 0.04, side * wingSpan);
          model.add(wl);
        }
        if (tw >= 5) {
          const light = mesh(new THREE.SphereGeometry(0.06, 8, 6), side > 0 ? M.glowRed() : M.glowGreen(), wingX + wingChord / 2 - sweep - 0.05, wingY, side * (wingSpan + 0.02));
          model.add(light);
          const stripe = mesh(new THREE.BoxGeometry(0.12, 0.1, wingSpan * 0.7), M.yellow(), wingX + wingChord / 2 - 0.12 - sweep * 0.4, wingY + 0.005, side * wingSpan * 0.5);
          stripe.rotation.y = side * -Math.atan2(sweep, wingSpan);
          model.add(stripe);
        }
      }
    }
  }

  // ---------------- ENGINE ----------------
  let rearX = tailX;
  if (te >= 1 && te <= 3) {
    const r = 0.38 + L.engine * 0.022;
    const blades = te === 1 ? 2 : te === 2 ? 3 : 4;
    let px = noseX + 0.08;
    if (te >= 2) {
      const cowl = cylX(0.34, 0.4, 0.4, 20, te === 3 ? M.dark() : M.metal());
      cowl.position.x = noseX - 0.05;
      model.add(cowl);
      px = noseX + 0.2;
    } else {
      // small motor block
      const motor = cylX(0.16, 0.2, 0.3, 12, M.dark());
      motor.position.x = noseX + 0.05;
      model.add(motor);
      px = noseX + 0.25;
    }
    const prop = propeller(r, blades, te === 3 ? M.dark() : M.woodDark(), te >= 2 ? M.metal() : M.dark());
    prop.position.x = px;
    if (te === 3) {
      const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 16), M.red());
      spinner.geometry.rotateZ(-Math.PI / 2);
      spinner.position.x = 0.16;
      prop.add(spinner);
      for (const side of [1, -1]) {
        const ex = cylX(0.04, 0.05, 0.4, 8, M.metal());
        ex.position.set(noseX - 0.45, -0.1, side * (bodyR + 0.02));
        model.add(ex);
        fx.smokePoints.push(new THREE.Vector3(noseX - 0.65, -0.1, side * (bodyR + 0.02)));
      }
    } else {
      fx.smokePoints.push(new THREE.Vector3(noseX - 0.3, 0, 0));
    }
    model.add(prop);
    fx.props.push(prop);
  } else if (te >= 4) {
    // jet engine at the back
    const big = te >= 5;
    const nozR = big ? 0.3 : 0.25;
    const noz = cylX(nozR * 0.85, nozR, 0.55, 20, M.metal());
    noz.position.x = tailX - 0.2;
    model.add(noz);
    const ring = cylX(nozR + 0.03, nozR + 0.03, 0.08, 20, M.dark());
    ring.position.x = tailX - 0.46;
    model.add(ring);
    const glow = mesh(new THREE.CircleGeometry(nozR * 0.8, 20), M.glowOrange(), tailX - 0.48, 0, 0);
    glow.rotation.y = -Math.PI / 2;
    model.add(glow);
    rearX = tailX - 0.5;
    const nozzles = [new THREE.Vector3(rearX, 0, 0)];
    // pointy nose cone instead of propeller
    if (tb >= 2) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(bodyR * 0.75, 0.6, 20), M.metal());
      cone.geometry.rotateZ(-Math.PI / 2);
      cone.position.x = noseX - 0.05;
      model.add(cone);
    }
    // side intakes
    for (const side of [1, -1]) {
      const intake = cylX(0.12, 0.14, 0.5, 12, M.dark());
      intake.position.set(0.1, 0.05, side * (bodyR + 0.06));
      model.add(intake);
    }
    if (big) {
      for (const side of [1, -1]) {
        const pod = cylX(0.17, 0.2, 1.1, 16, M.metal());
        pod.position.set(tailX + 0.35, 0.1, side * (bodyR + 0.22));
        model.add(pod);
        const pg = mesh(new THREE.CircleGeometry(0.15, 16), M.glowOrange(), tailX - 0.21, 0.1, side * (bodyR + 0.22));
        pg.rotation.y = -Math.PI / 2;
        model.add(pg);
        nozzles.push(new THREE.Vector3(tailX - 0.22, 0.1, side * (bodyR + 0.22)));
      }
    }
    for (const n of nozzles) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(n.x === rearX ? nozR * 0.8 : 0.14, 1, 16, 1, true), M.flame());
      fl.geometry.rotateZ(Math.PI / 2);
      fl.geometry.translate(-0.5, 0, 0);
      fl.position.copy(n);
      fl.scale.set(0.01, 1, 1);
      model.add(fl);
      fx.flames.push(fl);
      fx.smokePoints.push(n.clone().add(new THREE.Vector3(-0.3, 0, 0)));
    }
    fx.exhausts = nozzles;
  }

  // ---------------- TURBO ----------------
  if (L.turbo > 0) {
    // afterburner ring
    const ar = cylX(0.36, 0.36, 0.06, 20, M.gold());
    ar.position.x = tailX - 0.36;
    model.add(ar);
    if (L.turbo >= 4) {
      const zs = L.wings > 0 ? [wingSpan * 0.45, -wingSpan * 0.45] : [bodyR + 0.25, -(bodyR + 0.25)];
      for (const z of zs) {
        const b = cylX(0.13, 0.13, 0.9, 14, L.turbo >= 8 ? M.gold() : M.white());
        b.position.set(wingX - 0.05, wingY - 0.22, z);
        model.add(b);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 14), M.red());
        cone.geometry.rotateZ(-Math.PI / 2);
        cone.position.set(wingX + 0.55, wingY - 0.22, z);
        model.add(cone);
        const n = new THREE.Vector3(wingX - 0.5, wingY - 0.22, z);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1, 12, 1, true), M.flameBlue());
        fl.geometry.rotateZ(Math.PI / 2);
        fl.geometry.translate(-0.5, 0, 0);
        fl.position.copy(n);
        fl.scale.set(0.01, 1, 1);
        model.add(fl);
        fx.turboFlames.push(fl);
      }
    }
    // turbo flame from the main nozzle
    const n = new THREE.Vector3(rearX - 0.02, 0, 0);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1, 16, 1, true), M.flameBlue());
    fl.geometry.rotateZ(Math.PI / 2);
    fl.geometry.translate(-0.5, 0, 0);
    fl.position.copy(n);
    fl.scale.set(0.01, 1, 1);
    model.add(fl);
    fx.turboFlames.push(fl);
  }

  // ---------------- FUEL TANKS ----------------
  if (L.fuel > 0) {
    if (tf <= 2) {
      const can = mesh(new THREE.BoxGeometry(0.32, 0.36, 0.22), M.red(), tailX + 0.45, topY + 0.18, 0);
      model.add(can);
      model.add(mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), M.dark(), tailX + 0.52, topY + 0.4, 0));
      if (tf === 2) {
        const can2 = mesh(new THREE.BoxGeometry(0.32, 0.36, 0.22), M.red(), tailX + 0.45, topY + 0.18, 0.26);
        model.add(can2);
      }
    } else {
      const len = tf >= 5 ? 1.0 : 0.8;
      const zs = L.wings > 0 && wingSpan > 1.0 ? [wingSpan * 0.7, -wingSpan * 0.7] : [0];
      for (const z of zs) {
        const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, len, 6, 12), tf >= 5 ? M.yellow() : M.white());
        t.rotation.z = Math.PI / 2;
        t.position.set(wingX - 0.1, (zs.length > 1 ? wingY : bottomY) - 0.18, z);
        model.add(t);
      }
      if (zs.length === 1) bottomY = Math.min(bottomY, bottomY - 0.3);
    }
  }

  model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return { root, model, fx, bottomY, length: noseX - rearX, span: wingSpan * 2 };
}

export function disposePlane(p) {
  p.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
}
