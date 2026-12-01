// Upgrade definitions, prices and derived flight stats.

export const PARTS = [
  { id: 'launch', name: 'Запуск', icon: '🏹', bg: 'linear-gradient(160deg,#ffe066,#ffb020)', bar: '#ff8a1f', max: 30, base: 20, growth: 1.26, desc: 'Сила катапульти' },
  { id: 'body', name: 'Корпус', icon: '🛩️', bg: 'linear-gradient(160deg,#9be7ff,#3fa9f5)', bar: '#2fb8ff', max: 25, base: 35, growth: 1.29, desc: 'Аеродинаміка' },
  { id: 'wings', name: 'Крила', icon: '🦅', bg: 'linear-gradient(160deg,#c6f7c0,#53c96b)', bar: '#2ed15a', max: 25, base: 40, growth: 1.29, desc: 'Підйомна сила' },
  { id: 'engine', name: 'Двигун', icon: '⚙️', bg: 'linear-gradient(160deg,#e3d5ff,#9b7bff)', bar: '#8a5cff', max: 25, base: 70, growth: 1.29, desc: 'Тяга' },
  { id: 'fuel', name: 'Паливо', icon: '⛽', bg: 'linear-gradient(160deg,#ffd1d1,#ff6b6b)', bar: '#ff4d4d', max: 25, base: 50, growth: 1.27, desc: 'Час роботи двигуна', req: { engine: 1 } },
  { id: 'turbo', name: 'Турбо', icon: '🔥', bg: 'linear-gradient(160deg,#ffcfa0,#ff5e1a)', bar: '#ff6a00', max: 10, base: 15000, growth: 1.42, desc: 'Реактивний ривок', req: { engine: 16 } },
  { id: 'income', name: 'Дохід', icon: '💰', bg: 'linear-gradient(160deg,#fff1c4,#e8c25a)', bar: '#25c95a', max: 40, base: 60, growth: 1.21, desc: 'Множник монет' },
];

export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));

export function emptyLevels() {
  return Object.fromEntries(PARTS.map((p) => [p.id, 0]));
}

function niceRound(n) {
  if (n < 100) return Math.round(n);
  const mag = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / mag) * mag;
}

export function cost(id, lvl) {
  const p = PART[id];
  return niceRound(p.base * Math.pow(p.growth, lvl));
}

// Returns null when unlocked, otherwise text describing the requirement.
export function lockReason(id, levels) {
  const p = PART[id];
  if (!p.req) return null;
  for (const [k, v] of Object.entries(p.req)) {
    if ((levels[k] || 0) < v) return `${PART[k].name} ${v}`;
  }
  return null;
}

// Visual tier 0..5 for parts with 25 levels (every 5 levels = new look).
export function tier(lvl) {
  return lvl <= 0 ? 0 : Math.min(5, Math.ceil(lvl / 5));
}

export function stats(L) {
  const f = (id) => Math.min(1, (L[id] || 0) / PART[id].max);
  const hasEngine = L.engine > 0;
  return {
    launchSpeed: 17 + L.launch * 1.8,
    cd0: 0.0032 - 0.0026 * Math.pow(f('body'), 0.8),
    liftK: 0.0004 + 0.0056 * Math.pow(f('wings'), 0.8),
    kInd: 0.12,
    thrust: hasEngine ? 3 + L.engine * 0.95 : 0,
    fuel: hasEngine ? 2 + L.fuel * 0.5 : 0,
    turboCharges: L.turbo > 0 ? 1 + Math.floor(L.turbo / 4) : 0,
    turboPower: 30 + L.turbo * 4,
    turboTime: 1.5 + L.turbo * 0.15,
    income: 1 + L.income * 0.25,
  };
}

// Overall plane evolution (0..1) — used for the stage name and progress ring.
export function evolution(L) {
  const keys = ['body', 'wings', 'engine', 'fuel', 'turbo'];
  let have = 0, total = 0;
  for (const k of keys) { have += L[k]; total += PART[k].max; }
  return have / total;
}

const STAGES = [
  [0.0, 'Дерев\'яний ящик'],
  [0.08, 'Літаючий ящик'],
  [0.22, 'Саморобний планер'],
  [0.4, 'Гвинтовий літачок'],
  [0.6, 'Спортивний літак'],
  [0.8, 'Реактивний літак'],
  [0.999, 'ТУРБО-ЛІТАК'],
];

export function stageName(L) {
  const e = evolution(L);
  let name = STAGES[0][1];
  for (const [t, n] of STAGES) if (e >= t) name = n;
  return name;
}
