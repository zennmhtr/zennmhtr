import * as si from 'simple-icons';

const BY = new Map();
for (const [k, v] of Object.entries(si)) if (k.startsWith('si') && v && v.path) BY.set(k.slice(2).toLowerCase(), v);

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIAS = { reactjs: 'react', nodejs: 'nodedotjs', node: 'nodedotjs', html: 'html5', js: 'javascript', ts: 'typescript', mongo: 'mongodb', vuejs: 'vuedotjs', vue: 'vuedotjs', nextjs: 'nextdotjs', tailwindcss: 'tailwindcss', postgres: 'postgresql' };

// simple line icons (24x24, stroke) used when simple-icons has no logo
const LINE = {
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  email: 'M3 6h18v12H3zM3 7l9 7 9-7',
  linkedin: 'M4 4h16v16H4zM8 10v6M8 7.5v.01M12 16v-6M12 12.5c0-1.6 1-2.5 2.5-2.5S17 10.9 17 12.5V16',
};
const FORCE_LINE = new Set(['email', 'mail']);

export function findIcon(name) {
  const n = norm(name);
  if (FORCE_LINE.has(n)) return { line: LINE.email };
  for (const k of [n, ALIAS[n], n.replace(/js$/, ''), n.replace(/js$/, 'dotjs')]) {
    if (k && BY.has(k)) return { path: BY.get(k).path, hex: BY.get(k).hex };
  }
  return { line: LINE[n] || LINE.code };
}

// brand: use the logo's own colour; fall back to `color` if it would vanish on the tile
function brandColor(hex, mode, fallback) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if ((mode === 'dark' && lum < 0.12) || (mode === 'light' && lum > 0.85)) return fallback;
  return '#' + hex;
}

export function iconSvg(name, { x, y, size, color, brand = false, mode = 'light', fallback = color }) {
  const ic = findIcon(name);
  if (brand && ic.hex) color = brandColor(ic.hex, mode, fallback);
  const k = size / 24;
  const inner = ic.path
    ? `<path d="${ic.path}" fill="${color}"/>`
    : `<path d="${ic.line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${Math.round(k * 1000) / 1000})">${inner}</g>`;
}
