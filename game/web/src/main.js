import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Flight, RAMP } from './physics.js';
import { World } from './world.js';
import { buildPlane, disposePlane } from './plane.js';
import { PARTS, PART, cost, lockReason, stats, tier, evolution, stageName } from './upgrades.js';
import { loadSave, writeSave, vibrate, fmt } from './save.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const S = loadSave();
audio.setEnabled(S.sound);

// ---------------- renderer / scene ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const world = new World(scene);
world.setRecord(S.best);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------- plane ----------------
let plane = null;
let planeScale = 1;
function rebuildPlane() {
  if (plane) { scene.remove(plane.root); disposePlane(plane); }
  plane = buildPlane(S.levels);
  plane.root.rotation.order = 'ZXY';
  scene.add(plane.root);
  placeOnRamp(RAMP_START_OFFSET);
}

const rampDir = new THREE.Vector2(Math.cos(RAMP.angle), Math.sin(RAMP.angle));
const RAMP_START_OFFSET = -5.5; // negative = on the flat launch pad before the ramp
function rampPoint(s) {
  // s = distance along the track from the bottom of the ramp (negative: flat pad)
  const sx = RAMP.endX - rampDir.x * RAMP.len, sy = RAMP.endY - rampDir.y * RAMP.len;
  if (s < 0) return new THREE.Vector2(sx + s, sy);
  return new THREE.Vector2(sx + rampDir.x * s, sy + rampDir.y * s);
}
function placeOnRamp(s) {
  // smooth transition from flat pad to the ramp over 1.5 m
  const k = Math.min(1, Math.max(0, (s + 0.75) / 1.5));
  const ang = RAMP.angle * k * k * (3 - 2 * k);
  const p = rampPoint(s);
  const lift = -plane.bottomY;
  plane.root.position.set(p.x - Math.sin(ang) * lift, p.y + Math.cos(ang) * lift, 0);
  plane.root.rotation.set(0, 0, ang);
}

// ---------------- game state ----------------
let state = 'menu'; // menu | launch | fly | end | results
let flight = null;
let hold = false;
let launchT = 0, launchDur = 1;
let endT = 0;
let run = null; // per-flight stats
let menuTime = 0;
let upgradePop = 0;

const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3();

function menuCamera(out, look) {
  const p = plane.root.position;
  const k = Math.max(1, (plane.span + 1.2) / 4.4, plane.length / 2.8);
  const a = 0.95 + Math.sin(menuTime * 0.35) * 0.12; // orbit angle around the plane
  const r = 8.4 * k;
  out.set(p.x + Math.cos(a) * r * 0.75, p.y + 1.9 * k, p.z + Math.sin(a) * r);
  look.set(p.x + 0.15 * k, p.y - 1.0 * k, p.z);
}

function flightCamera(out, look) {
  const p = plane.root.position;
  const v = flight ? flight.v : 20;
  const d = 5.5 + Math.min(v, 260) * 0.03 + plane.length * 0.7 + plane.span * 0.3;
  out.set(p.x - d, p.y + d * 0.22 + 0.6, p.z + d * 0.2);
  if (out.y < 1.2) out.y = 1.2;
  look.set(p.x + d * 0.8, p.y + d * 0.08, p.z);
}

// ---------------- input ----------------
function isUi(e) {
  return e.target.closest && e.target.closest('button, .cards, .modal, input, .topbar, .pill');
}
window.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (isUi(e)) return;
  if (state === 'menu') { startLaunch(); hold = true; return; }
  if (state === 'launch' || state === 'fly') hold = true;
});
const release = () => { hold = false; };
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('blur', release);
window.addEventListener('contextmenu', (e) => e.preventDefault());

$('btnTurbo').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (state === 'fly' && flight.turbo()) {
    audio.sfx.turbo();
    vibrate(60);
    popup('ТУРБО!', '#ff9a3c');
    hold = true;
  }
});

// ---------------- flight lifecycle ----------------
function startLaunch() {
  state = 'launch';
  flight = new Flight(S.levels, { infFuel: S.infFuel });
  run = { coins: 0, coinValue: 0, rings: 0, skips: 0 };
  launchT = 0;
  const remaining = RAMP.len - RAMP_START_OFFSET;
  launchDur = Math.max(0.35, (2 * remaining) / flight.v);
  world.resetPath((Date.now() & 0xffff) + S.flights);
  world.updatePath(0, RAMP.endY + 4);
  showScreen('hud');
  updateHudStatic();
  audio.sfx.launch();
  vibrate(25);
}

function endFlight() {
  state = 'end';
  endT = 0;
  audio.sfx.splash();
  world.splash(plane.root.position.x, true);
  vibrate(80);
}

function showResults() {
  state = 'results';
  const dist = Math.floor(flight.x);
  const s = flight.s;
  const pick = run.coinValue;
  const skipMult = 1 + run.skips * 0.05;
  const total = Math.round((dist + pick) * skipMult * s.income);
  const record = dist > S.best;
  run.total = total;
  run.dist = dist;
  S.flights++;
  S.totalDist += dist;
  if (record) S.best = dist;
  writeSave(S);
  $('resDist').textContent = dist;
  $('resRecord').classList.toggle('hidden', !record);
  $('rDist').textContent = '+' + fmt(dist);
  $('rPick').textContent = `${run.coins} шт → +${fmt(pick)}`;
  $('rSkips').textContent = run.skips ? `${run.skips} → +${run.skips * 5}%` : '0';
  $('rMult').textContent = 'x' + fmtMult(s.income);
  $('resTotal').textContent = '0';
  $('results').classList.remove('hidden');
  if (record) setTimeout(() => audio.sfx.record(), 200);
  // count-up animation
  const t0 = performance.now();
  const anim = () => {
    const k = Math.min(1, (performance.now() - t0) / 900);
    $('resTotal').textContent = fmt(total * (1 - Math.pow(1 - k, 3)));
    if (k < 1) { requestAnimationFrame(anim); if (Math.random() < 0.3) audio.sfx.cash(); }
  };
  requestAnimationFrame(anim);
}

$('btnCollect').addEventListener('click', () => {
  S.coins += run.total;
  writeSave(S);
  audio.sfx.upgrade();
  $('results').classList.add('hidden');
  world.setRecord(S.best);
  toMenu();
});

function toMenu() {
  state = 'menu';
  flight = null;
  hold = false;
  world.resetPath(1);
  placeOnRamp(RAMP_START_OFFSET);
  resetFx();
  showScreen('menu');
  renderMenu();
  audio.setFlight(false);
}

function resetFx() {
  for (const f of plane.fx.flames) f.scale.x = 0.01;
  for (const f of plane.fx.turboFlames) f.scale.x = 0.01;
}

// ---------------- per-frame update ----------------
const smokeTmp = new THREE.Vector3();
let smokeAcc = 0;

function updateFlight(dt) {
  const STEP = 1 / 120;
  let acc = dt;
  while (acc > 0 && !flight.done) {
    const h = Math.min(STEP, acc);
    acc -= h;
    const ev = flight.step(h, hold);
    if (ev === 'skip') {
      run.skips++;
      world.splash(flight.x, false);
      audio.sfx.skip();
      vibrate(30);
      popup('ВІДСКОК!', '#bfefff');
    } else if (ev === 'splash') {
      endFlight();
    }
    collect();
  }
  if (S.flights < 3 && hold) $('hint').classList.add('hidden');
}

// coins further away are worth more
function coinWorth(x) { return 5 + Math.floor(Math.max(0, x) / 150); }

function collect() {
  const x = flight.x, y = flight.y;
  const R = 3.2 + plane.span * 0.3;
  for (const c of world.coins) {
    if (c.taken || Math.abs(c.x - x) > R) continue;
    if (Math.abs(c.y - y) < R) {
      c.taken = true;
      c.m.visible = false;
      run.coins++;
      run.coinValue += coinWorth(c.x);
      world.sparkle(c.x, c.y, 0);
      audio.sfx.coin();
    }
  }
  for (const r of world.rings) {
    if (r.taken || Math.abs(r.x - x) > 1.8) continue;
    if (Math.abs(r.y - y) < 3.8) {
      r.taken = true;
      r.m.material = r.m.material.clone();
      r.m.material.color.set('#36d15b');
      r.m.material.emissive.set('#1f9b3d');
      flight.boost(14);
      run.rings++;
      audio.sfx.ring();
      vibrate(30);
      popup('ПРИСКОРЕННЯ!', '#ffb35c');
    }
  }
}

function updatePlaneVisual(dt) {
  const fx = plane.fx;
  const engineOn = state === 'fly' && flight && flight.engineOn;
  const turbo = state === 'fly' && flight && flight.turboT > 0;
  const v = flight ? flight.v : 0;
  for (const p of fx.props) {
    const spin = state === 'menu' ? 2 : engineOn ? 45 : 4 + v * 0.3;
    p.rotation.x += spin * dt;
    const disk = p.getObjectByName('blurDisk');
    if (disk) disk.material.opacity = spin > 20 ? 0.22 : 0;
  }
  for (const f of fx.flames) {
    const target = engineOn ? 0.9 + Math.random() * 0.5 : turbo ? 1.2 : 0.01;
    f.scale.x += (target - f.scale.x) * Math.min(1, dt * 12);
  }
  for (const f of fx.turboFlames) {
    const target = turbo ? 2.2 + Math.random() * 1.2 : 0.01;
    f.scale.x += (target - f.scale.x) * Math.min(1, dt * 14);
  }
  // smoke / exhaust trail
  if (state === 'fly' && (engineOn || turbo)) {
    smokeAcc += dt;
    const every = turbo ? 0.012 : 0.03;
    while (smokeAcc > every) {
      smokeAcc -= every;
      for (const sp of fx.smokePoints) {
        smokeTmp.copy(sp);
        plane.model.localToWorld(smokeTmp);
        const jet = fx.flames.length > 0;
        world.emit(smokeTmp.x, smokeTmp.y, smokeTmp.z, {
          color: turbo ? '#bfe9ff' : jet ? '#ffd9a0' : '#e8eef5', vx: -v * 0.15, vy: 0.5, spread: 0.6,
          life: turbo ? 0.45 : 0.8, s0: jet || turbo ? 0.22 : 0.16, s1: turbo ? 0.8 : 0.7, opacity: turbo ? 0.8 : 0.5,
        });
      }
    }
  }
  // wing-tip trails at high speed
  if (state === 'fly' && v > 70 && plane.span > 2) {
    for (const side of [1, -1]) {
      smokeTmp.set(0, 0, side * plane.span * 0.5);
      plane.model.localToWorld(smokeTmp);
      world.emit(smokeTmp.x, smokeTmp.y, smokeTmp.z, { color: '#ffffff', spread: 0.05, life: 0.35, s0: 0.08, s1: 0.02, opacity: 0.6 });
    }
  }
}

function popup(text, color = '#ffe14d') {
  const d = document.createElement('div');
  d.className = 'popup';
  d.textContent = text;
  d.style.color = color;
  $('popups').appendChild(d);
  setTimeout(() => d.remove(), 1100);
}

let hudAcc = 0;
function updateHud(dt) {
  hudAcc += dt;
  if (hudAcc < 0.05) return;
  hudAcc = 0;
  $('hudDist').textContent = Math.floor(Math.max(0, flight.x)) + ' м';
  $('hudCoins').textContent = run.coins;
  $('hudSpeed').textContent = Math.round(flight.v * 3.6) + ' км/год';
  $('hudAlt').textContent = '↑ ' + Math.floor(flight.y) + ' м';
  if (flight.s.fuel > 0) $('fuelFill').style.transform = `scaleX(${S.infFuel ? 1 : flight.fuel / flight.s.fuel})`;
  const tb = $('btnTurbo');
  $('turboCount').textContent = 'x' + flight.turboLeft;
  tb.classList.toggle('off', flight.turboLeft <= 0 && flight.turboT <= 0);
  tb.classList.toggle('active', flight.turboT > 0);
  if (S.best > 0) {
    const left = S.best - flight.x;
    $('hudBest').textContent = left > 0 ? `до рекорду ${Math.ceil(left)} м` : 'НОВИЙ РЕКОРД!';
  }
}

function updateHudStatic() {
  const s = stats(S.levels);
  $('fuelWrap').classList.toggle('hidden', s.fuel <= 0);
  $('btnTurbo').classList.toggle('hidden', s.turboCharges <= 0);
  const canControl = S.levels.wings > 0 || S.levels.engine > 0;
  $('hint').classList.toggle('hidden', !(canControl && S.flights < 6));
  $('hudBest').textContent = S.best > 0 ? `рекорд ${S.best} м` : '';
  $('popups').innerHTML = '';
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt <= 0) return;

  if (state === 'menu') {
    menuTime += dt;
    menuCamera(tmpV, tmpL);
    camPos.lerp(tmpV, 1 - Math.exp(-dt * 3));
    camLook.lerp(tmpL, 1 - Math.exp(-dt * 3));
    // idle wobble + upgrade pop
    upgradePop = Math.max(0, upgradePop - dt * 2.5);
    const s = 1 + Math.sin(upgradePop * Math.PI) * 0.18;
    plane.model.scale.setScalar(s);
    plane.model.position.y = Math.sin(menuTime * 2) * 0.03;
  } else if (state === 'launch') {
    launchT += dt;
    const k = Math.min(1, launchT / launchDur);
    const remaining = RAMP.len - RAMP_START_OFFSET;
    placeOnRamp(RAMP_START_OFFSET + remaining * k * k);
    if (Math.random() < 0.5) world.emit(plane.root.position.x - 1, plane.root.position.y - 0.4, (Math.random() - 0.5) * 2, { color: '#ddd', spread: 0.5, life: 0.4, s0: 0.2, s1: 0.6, opacity: 0.5 });
    if (k >= 1) state = 'fly';
    flightCamera(tmpV, tmpL);
    camPos.lerp(tmpV, 1 - Math.exp(-dt * 2.5));
    camLook.lerp(tmpL, 1 - Math.exp(-dt * 3));
  } else if (state === 'fly') {
    updateFlight(dt);
    const aoa = (flight.cl - 0.32) * 0.18;
    plane.root.position.set(flight.x, flight.y - plane.bottomY * 0.3, 0);
    plane.root.rotation.z = flight.g + aoa;
    plane.root.rotation.x = Math.sin(flight.time * 1.4) * 0.06;
    world.updatePath(flight.x, flight.y, Math.tan(flight.g) * 0.6);
    flightCamera(tmpV, tmpL);
    camPos.lerp(tmpV, 1 - Math.exp(-dt * 5));
    camLook.lerp(tmpL, 1 - Math.exp(-dt * 6));
    updateHud(dt);
    audio.setFlight(true, flight.v, flight.engineOn, flight.turboT > 0, tier(S.levels.engine) >= 4);
  } else if (state === 'end' || state === 'results') {
    endT += dt;
    const p = plane.root.position;
    p.x += Math.max(0, (flight.v * 0.3) * (1 - endT * 2)) * dt;
    p.y = Math.max(-1.2, -endT * 1.2) + Math.sin(endT * 3) * 0.1;
    plane.root.rotation.z += (-0.15 - plane.root.rotation.z) * Math.min(1, dt * 3);
    plane.root.rotation.x = Math.sin(endT * 2) * 0.1;
    camLook.lerp(tmpL.set(p.x, 0, 0), 1 - Math.exp(-dt * 3));
    audio.setFlight(false);
    if (state === 'end' && endT > 1.5) showResults();
  }

  updatePlaneVisual(dt);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  world.update(dt, camera);
  world.updateChunks(camera.position.x);
  const sh = world.shadow;
  const py = plane.root.position.y;
  sh.position.x = plane.root.position.x;
  const sz = (plane.length + 1) * (1 + py * 0.02);
  sh.scale.set(sz, Math.max(1.5, plane.span + 0.6) * (1 + py * 0.02), 1);
  sh.material.opacity = Math.max(0, 1 - py / 60);
  sh.visible = py > 2 && state !== 'menu';
  renderer.render(scene, camera);
}

// ---------------- UI: menu ----------------
const TIER_NAMES = {
  body: ['Ящик', 'Фарбований ящик', 'Фюзеляж', 'Кабіна пілота', 'Хвіст', 'Обтічний корпус'],
  wings: ['Немає', 'Дошки', 'Крила', 'Профіль', 'Вінглети', 'Стрілоподібні'],
  engine: ['Немає', 'Пропелер', 'Мотор', 'Чотирилопатевий', 'Реактивний', 'Два реактивні'],
  fuel: ['Немає', 'Каністра', 'Дві каністри', 'Бак', 'Бак+', 'Великі баки'],
};

function fmtMult(x) {
  return (Math.round(x * 10) / 10).toString().replace('.', ',');
}

function cardStat(id, L) {
  const s = stats(L);
  switch (id) {
    case 'launch': return `${Math.round(s.launchSpeed * 3.6)} км/г`;
    case 'fuel': return s.fuel > 0 ? `${fmtMult(s.fuel)} с` : '';
    case 'turbo': return s.turboCharges > 0 ? `x${s.turboCharges}` : '';
    case 'income': return `x${fmtMult(s.income)}`;
    case 'engine': return s.thrust > 0 ? `${Math.round(s.thrust * 10)} к.с.` : '';
    case 'wings': return L.wings > 0 ? `+${Math.round(((s.liftK - 0.0004) / 0.0056) * 100)}%` : '';
    case 'body': return `-${Math.round(((0.0032 - s.cd0) / 0.0032) * 100)}%`;
  }
  return '';
}

function buildCards() {
  const wrap = $('cards');
  wrap.innerHTML = '';
  for (const p of PARTS) {
    const c = document.createElement('div');
    c.className = 'card';
    c.dataset.id = p.id;
    c.innerHTML = `
      <div class="card-head">${p.name}</div>
      <div class="lvl-badge">0</div>
      <div class="card-img" style="background:${p.bg}"><span class="card-icon">${p.icon}</span><span class="card-stat"></span><span class="card-tier"></span></div>
      <div class="segs" style="--seg:${p.bar}"><i></i><i></i><i></i><i></i><i></i></div>
      <button class="buy"><span class="coin-ico"></span><span class="price">0</span></button>`;
    c.querySelector('.buy').addEventListener('click', () => buy(p.id, c));
    wrap.appendChild(c);
  }
}

function renderMenu() {
  $('coins').textContent = fmt(S.coins);
  $('best').textContent = `${fmt(S.best)} м`;
  $('stageName').textContent = stageName(S.levels);
  const evo = Math.round(evolution(S.levels) * 100);
  $('evoPct').textContent = evo + '%';
  $('evoRing').style.setProperty('--p', evo + '%');
  for (const c of $('cards').children) {
    const id = c.dataset.id, p = PART[id], lvl = S.levels[id];
    c.querySelector('.lvl-badge').textContent = lvl;
    c.querySelector('.card-stat').textContent = cardStat(id, S.levels);
    c.querySelector('.card-tier').textContent = TIER_NAMES[id] ? TIER_NAMES[id][tier(lvl)] : '';
    const segOn = lvl === 0 ? 0 : ((lvl - 1) % 5) + 1;
    c.querySelectorAll('.segs i').forEach((el, i) => el.classList.toggle('on', i < segOn));
    const btn = c.querySelector('.buy');
    const lock = lockReason(id, S.levels);
    btn.className = 'buy';
    c.classList.toggle('locked', !!lock);
    if (lock) {
      btn.classList.add('locked');
      btn.innerHTML = `🔒 ${lock}`;
    } else if (lvl >= p.max) {
      btn.classList.add('max');
      btn.innerHTML = 'МАКС';
    } else {
      const price = cost(id, lvl);
      if (S.coins >= price) btn.classList.add('can');
      btn.innerHTML = `<span class="coin-ico"></span><span>${fmt(price)}</span>`;
    }
  }
}

function buy(id, card) {
  audio.unlock();
  const p = PART[id], lvl = S.levels[id];
  if (lockReason(id, S.levels)) { audio.sfx.deny(); toast(`Спочатку прокачай: ${lockReason(id, S.levels)}`); return; }
  if (lvl >= p.max) { audio.sfx.deny(); toast('Максимальний рівень!'); return; }
  const price = cost(id, lvl);
  if (S.coins < price) { audio.sfx.deny(); toast('Недостатньо монет'); vibrate(20); return; }
  S.coins -= price;
  const oldTier = tier(lvl);
  S.levels[id]++;
  writeSave(S);
  audio.sfx.upgrade();
  vibrate(25);
  rebuildPlane();
  upgradePop = 1;
  const pos = plane.root.position;
  for (let i = 0; i < 3; i++) world.sparkle(pos.x + (Math.random() - 0.5) * 2, pos.y + Math.random(), (Math.random() - 0.5) * 2);
  card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
  if (TIER_NAMES[id] && tier(S.levels[id]) !== oldTier) toast(`✨ Нове: ${TIER_NAMES[id][tier(S.levels[id])]}!`);
  if (id === 'turbo' && S.levels.turbo === 1) toast('🔥 Турбо відкрито! Кнопка в польоті');
  if (evolution(S.levels) >= 0.999 && lvl + 1 === p.max) toast('🏆 ТУРБО-ЛІТАК ЗІБРАНО!');
  renderMenu();
}

let toastTimer = 0;
function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function showScreen(name) {
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('hud').classList.toggle('hidden', name !== 'hud');
}

// ---------------- settings / admin ----------------
function openModal(id) { audio.sfx.click(); $(id).classList.remove('hidden'); }
function closeModal(id) { $(id).classList.add('hidden'); }
document.querySelectorAll('.js-close').forEach((b) => b.addEventListener('click', () => { audio.sfx.click(); closeModal(b.closest('.modal').id); renderMenu(); }));

function renderSettings() {
  $('tSound').querySelector('b').textContent = S.sound ? 'Увімк' : 'Вимк';
  $('tVibro').querySelector('b').textContent = S.vibro ? 'Увімк' : 'Вимк';
}
$('btnSettings').addEventListener('click', () => { renderSettings(); openModal('settings'); });
$('tSound').addEventListener('click', () => { S.sound = !S.sound; audio.setEnabled(S.sound); writeSave(S); renderSettings(); audio.sfx.click(); });
$('tVibro').addEventListener('click', () => { S.vibro = !S.vibro; writeSave(S); renderSettings(); audio.sfx.click(); });
$('btnAdminOpen').addEventListener('click', () => { closeModal('settings'); renderAdmin(); openModal('admin'); });
$('btnReset').addEventListener('click', () => {
  ask('Скинути ВЕСЬ прогрес?', () => {
    const keep = { sound: S.sound, vibro: S.vibro };
    Object.assign(S, loadDefaults(), keep);
    writeSave(S);
    world.setRecord(0);
    rebuildPlane();
    closeModal('settings');
    renderMenu();
    toast('Прогрес скинуто');
  });
});
function loadDefaults() {
  return { coins: 0, levels: Object.fromEntries(PARTS.map((p) => [p.id, 0])), best: 0, flights: 0, totalDist: 0, infFuel: false };
}

function renderAdmin() {
  $('adminCoins').textContent = fmt(S.coins) + (S.coins >= 1000 ? ` (${S.coins.toLocaleString('uk-UA')})` : '');
  $('adminFuel').querySelector('b').textContent = S.infFuel ? 'Увімк' : 'Вимк';
}
function giveCoins(n) {
  if (!isFinite(n) || n <= 0) { toast('Введи кількість монет'); audio.sfx.deny(); return; }
  S.coins = Math.min(1e15, S.coins + Math.floor(n));
  writeSave(S);
  audio.sfx.upgrade();
  toast(`+${fmt(n)} монет видано`);
  renderAdmin();
  renderMenu();
}
$('adminGive').addEventListener('click', () => { giveCoins(parseFloat($('adminAmount').value)); $('adminAmount').value = ''; $('adminAmount').blur(); });
document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => giveCoins(+b.dataset.add)));
$('adminMax').addEventListener('click', () => {
  for (const p of PARTS) S.levels[p.id] = p.max;
  writeSave(S); rebuildPlane(); upgradePop = 1; renderAdmin(); renderMenu(); audio.sfx.upgrade(); toast('🏆 Все прокачано на максимум');
});
$('adminNext').addEventListener('click', () => {
  for (const p of PARTS) if (S.levels[p.id] < p.max) S.levels[p.id]++;
  writeSave(S); rebuildPlane(); upgradePop = 1; renderAdmin(); renderMenu(); audio.sfx.upgrade();
});
$('adminFuel').addEventListener('click', () => { S.infFuel = !S.infFuel; writeSave(S); renderAdmin(); audio.sfx.click(); });
$('adminLvlReset').addEventListener('click', () => ask('Скинути всю прокачку?', () => {
  for (const p of PARTS) S.levels[p.id] = 0;
  writeSave(S); rebuildPlane(); renderAdmin(); renderMenu(); toast('Прокачку скинуто');
}));
$('adminZero').addEventListener('click', () => ask('Обнулити монети?', () => { S.coins = 0; writeSave(S); renderAdmin(); renderMenu(); }));

let confirmCb = null;
function ask(text, cb) {
  $('confirmText').textContent = text;
  confirmCb = cb;
  openModal('confirm');
}
$('confirmYes').addEventListener('click', () => { closeModal('confirm'); audio.sfx.click(); if (confirmCb) confirmCb(); confirmCb = null; });
$('confirmNo').addEventListener('click', () => { closeModal('confirm'); audio.sfx.click(); confirmCb = null; });

// Android back button: return true if handled.
window.onAndroidBack = () => {
  for (const id of ['confirm', 'admin', 'settings']) {
    if (!$(id).classList.contains('hidden')) { closeModal(id); renderMenu(); return true; }
  }
  if (state !== 'menu') return true;
  return false;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { writeSave(S); hold = false; } });

// ---------------- boot ----------------
buildCards();
rebuildPlane();
menuCamera(camPos, camLook);
renderMenu();
showScreen('menu');
// respect vibration setting
window.__vibrateAllowed = () => S.vibro;
requestAnimationFrame((t) => { last = t; frame(t); });
const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
fontsReady.then(() => { $('loading').classList.add('hidden'); world.setRecord(S.best); });
setTimeout(() => $('loading').classList.add('hidden'), 3000);

// debug hooks (used by automated tests)
window.__game = { S, get state() { return state; }, get flight() { return flight; }, setHold: (v) => { hold = v; }, world, start: () => startLaunch(), renderMenu, rebuildPlane, toMenu };
