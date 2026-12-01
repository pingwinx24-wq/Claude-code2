// Persistent progress: localStorage + native Android storage (SharedPreferences bridge).
import { emptyLevels } from './upgrades.js';

const KEY = 'planeflight_save_v1';

export function defaultSave() {
  return { coins: 0, levels: emptyLevels(), best: 0, flights: 0, totalDist: 0, sound: true, vibro: true, infFuel: false };
}

export function loadSave() {
  let raw = null;
  try { if (window.AndroidBridge && window.AndroidBridge.loadData) raw = window.AndroidBridge.loadData(); } catch (e) {}
  if (!raw) { try { raw = localStorage.getItem(KEY); } catch (e) {} }
  const d = defaultSave();
  if (!raw) return d;
  try {
    const o = JSON.parse(raw);
    return { ...d, ...o, levels: { ...d.levels, ...(o.levels || {}) } };
  } catch (e) {
    return d;
  }
}

export function writeSave(s) {
  const raw = JSON.stringify(s);
  try { localStorage.setItem(KEY, raw); } catch (e) {}
  try { if (window.AndroidBridge && window.AndroidBridge.saveData) window.AndroidBridge.saveData(raw); } catch (e) {}
}

export function vibrate(ms) {
  if (window.__vibrateAllowed && !window.__vibrateAllowed()) return;
  try {
    if (window.AndroidBridge && window.AndroidBridge.vibrate) return window.AndroidBridge.vibrate(ms);
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
}

export function fmt(n) {
  n = Math.floor(n);
  const sfx = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [v, s] of sfx) {
    if (n >= v) {
      const x = n / v;
      const str = x >= 100 ? Math.floor(x).toString() : (Math.floor(x * 10) / 10).toString();
      return str.replace('.', ',') + s;
    }
  }
  return String(n);
}
