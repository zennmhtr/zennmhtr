import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PATHS = {
  config: path.join(ROOT, 'profile/config.json'),
  dataDir: path.join(ROOT, 'profile/data'),
  data: path.join(ROOT, 'profile/data/github.json'),
  layout: path.join(ROOT, 'profile/data/layout.json'),
  cards: path.join(ROOT, 'profile/cards'),
  readme: path.join(ROOT, 'README.md'),
};

export const readConfig = () => JSON.parse(fs.readFileSync(PATHS.config, 'utf8'));
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fmt = (n) => String(Math.round(n * 100) / 100);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function hashStr(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// small seeded PRNG so every render is identical (no churn in daily commits)
export function rng(seed) {
  let a = typeof seed === 'string' ? hashStr(seed) : seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
// interpolate colour stops (weak -> strong) into n colours
export function ramp(stops, n) {
  if (n <= 1) return [stops[stops.length - 1]];
  const rgb = stops.map(hex2rgb);
  return Array.from({ length: n }, (_, i) => {
    const p = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(Math.floor(p), stops.length - 2);
    const f = p - k;
    return rgb2hex(rgb[k].map((v, j) => v + (rgb[k + 1][j] - v) * f));
  });
}
