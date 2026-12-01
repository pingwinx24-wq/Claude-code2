// Balance simulation: a decent player buying the cheapest available upgrade.
import { Flight } from './src/physics.js';
import { PARTS, cost, emptyLevels, lockReason, stats, stageName } from './src/upgrades.js';

function fly(L) {
  const f = new Flight(L);
  let coins = 0;
  while (!f.done && f.time < 600) {
    const hold = (f.fuel > 0 && f.g < 0.5) || (f.fuel <= 0 && f.g < -0.15 && f.v > 25);
    if (f.turboLeft > 0 && f.turboT <= 0 && f.time > 1) f.turbo();
    f.step(1 / 60, hold);
  }
  const dist = Math.floor(f.x);
  const s = stats(L);
  // assume ~1 coin pickup per 40m worth 5
  coins = Math.round((dist + Math.floor(dist / 100) * (5 + dist / 300)) * s.income);
  return { dist, coins, maxY: f.maxY, maxV: f.maxV * 3.6, t: f.time, skips: f.skips };
}

const L = emptyLevels();
let bank = 0, flights = 0, spent = 0;
const log = [];
let time = 0;
while (flights < 400) {
  const r = fly(L);
  flights++; time += r.t + 12;
  bank += r.coins;
  // buy as much as possible
  for (;;) {
    let best = null;
    for (const p of PARTS) {
      if (L[p.id] >= p.max || lockReason(p.id, L)) continue;
      const c = cost(p.id, L[p.id]);
      if (!best || c < best.c) best = { id: p.id, c };
    }
    if (!best || best.c > bank) break;
    bank -= best.c; spent += best.c; L[best.id]++;
  }
  if (flights <= 10 || flights % 10 === 0) log.push(`#${flights} dist=${r.dist}m coins=${r.coins} maxY=${r.maxY.toFixed(0)} vmax=${r.maxV.toFixed(0)}km/h t=${r.t.toFixed(1)}s skips=${r.skips} | ${JSON.stringify(L)} ${stageName(L)}`);
  if (PARTS.every((p) => L[p.id] >= p.max)) { log.push(`ALL MAX after ${flights} flights, ~${(time/60).toFixed(0)} min; final: ${JSON.stringify(fly(L))}`); break; }
}
console.log(log.join('\n'));
