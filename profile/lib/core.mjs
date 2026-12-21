import fs from 'node:fs';
import path from 'node:path';
import subsetFont from 'subset-font';
import { ROOT, esc, fmt, ramp } from './util.mjs';

const FONT_DIR = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files');
const fontBuf = new Map();
const subsetCache = new Map();
async function subset(weight, chars) {
  const text = [...chars].sort().join('');
  const key = weight + ':' + text;
  if (!subsetCache.has(key)) {
    if (!fontBuf.has(weight)) fontBuf.set(weight, fs.readFileSync(path.join(FONT_DIR, `jetbrains-mono-latin-${weight}-normal.woff2`)));
    const out = await subsetFont(fontBuf.get(weight), text, { targetFormat: 'woff2' });
    subsetCache.set(key, Buffer.from(out).toString('base64'));
  }
  return subsetCache.get(key);
}

export function theme(cfg, mode) {
  const c = cfg.colors;
  return { mode, bg: c.card[mode], border: c.border[mode], text: c.text[mode], text2: c.text2[mode], sq: c.squares[mode] };
}

// One SVG card. Every animation is a CSS keyframe loop inside the SVG: build, hold, clear, repeat.
export class Card {
  constructor(id, { w, h, D, mode, cfg, title }) {
    Object.assign(this, { id, w, h, D, mode, cfg, title });
    this.th = theme(cfg, mode);
    this.out = []; this.defs = []; this.css = [];
    this.kf = new Map();
    this.chars = { 400: new Set(), 700: new Set() };
    this.clearAt = D - 1.6; // everything is built and readable from the end of the build until here
  }
  add(...s) { this.out.push(...s); }

  // Register a keyframe loop where the element appears at time t (seconds) and clears together with the card.
  anim(t, o = {}) {
    const { from = 'opacity:0;transform:scale(.2)', to = 'opacity:1;transform:none', dur = 0.3, ease = 'cubic-bezier(.3,1.5,.5,1)', origin, until } = o;
    const last = this.clearAt - dur - 0.3;
    t = Math.round(Math.min(Math.max(t, 0), last) / 0.06) * 0.06;
    const hold = until ?? this.clearAt; // `until`: clear earlier than the rest of the card (used for the random graph)
    const key = [t.toFixed(2), from, to, dur, ease, origin || '', hold].join('|');
    let name = this.kf.get(key);
    if (!name) {
      name = 'a' + this.kf.size;
      this.kf.set(key, name);
      const p = (s) => ((s / this.D) * 100).toFixed(2);
      this.css.push(`@keyframes ${name}{0%,${p(t)}%{${from};animation-timing-function:${ease}}${p(t + dur)}%,${p(hold)}%{${to}}${p(hold + 0.3)}%,100%{${from}}}`);
      this.css.push(`.${name}{animation:${name} ${this.D}s infinite both${origin ? ';transform-origin:' + origin : ''}}`);
    }
    return 'an ' + name;
  }

  text(x, y, str, { size = 18, weight = 400, fill = this.th.text, anchor = 'start', cls = '' } = {}) {
    for (const ch of str) this.chars[weight].add(ch);
    return `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ''} fill="${fill}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}>${esc(str)}</text>`;
  }
  rect(x, y, w, h, cls, rx = 2, extra = '') {
    return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${rx}" class="${cls}"${extra ? ' ' + extra : ''}/>`;
  }
  // tiled rounded squares used for the "empty" squares of a grid
  emptyGrid(id, x, y, w, h, pitch, size, rx = 3) {
    this.defs.push(`<pattern id="${id}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(pitch)}" height="${fmt(pitch)}" patternUnits="userSpaceOnUse"><rect width="${fmt(size)}" height="${fmt(size)}" rx="${rx}" fill="${this.th.sq[0]}"/></pattern>`);
    this.add(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="url(#${id})"/>`);
  }
  sampleBadge(rightX = this.w - 24, y = 16) {
    const label = 'Sample data', w = label.length * 7.2 + 16;
    this.add(`<rect x="${fmt(rightX - w)}" y="${y}" width="${fmt(w)}" height="22" rx="4" fill="none" stroke="${this.th.text2}" stroke-dasharray="3 3"/>`,
      this.text(rightX - w / 2, y + 15, label, { size: 12, fill: this.th.text2, anchor: 'middle' }));
  }

  async finish() {
    const th = this.th, sq = th.sq, s7 = ramp(sq.slice(this.mode === 'light' ? 2 : 1), 7); // light mode skips the palest shade so no square looks empty
    const faces = [];
    for (const w of [400, 700]) {
      if (!this.chars[w].size) continue;
      faces.push(`@font-face{font-family:'JBM';font-weight:${w};src:url(data:font/woff2;base64,${await subset(w, this.chars[w])}) format('woff2')}`);
    }
    const css = [
      ...faces,
      `text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}`,
      ...sq.map((c, i) => `.q${i}{fill:${c}}`),
      `.hi{fill:${sq[4]}}`,
      ...s7.map((c, i) => `.s${i + 1}{fill:${c}}`),
      `.an{transform-box:fill-box;transform-origin:center}`,
      `.tmp{opacity:0}`,
      ...this.css,
      `@media (prefers-reduced-motion:reduce){.an{animation:none!important}.sweep,.tmp{display:none}}`,
    ].join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.title)}">
<title>${esc(this.title)}</title>
<style>
${css}
</style>
<defs>${this.defs.join('')}</defs>
<rect x=".5" y=".5" width="${this.w - 1}" height="${this.h - 1}" rx="14" fill="${th.bg}" stroke="${th.border}"/>
${this.out.join('\n')}
</svg>
`;
  }
}
