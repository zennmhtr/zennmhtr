import crypto from 'node:crypto';
import { fmt, clamp, ramp, rng } from './util.mjs';
import { pixelText } from './font5x7.mjs';
import { iconSvg } from './icons.mjs';
import { N } from './portrait.mjs';
import { fmtDate, fmtInt, compact, weekday, resolveProject } from './data.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FADE = { from: 'opacity:0', ease: 'ease-out', dur: 0.35 };
const RISE = { from: 'opacity:0;transform:translateY(10px)', ease: 'ease-out', dur: 0.4 };
const SLIDE = { from: 'opacity:0;transform:translateX(-14px)', ease: 'ease-out', dur: 0.4 };
const FLIP = { from: 'opacity:0;transform:scaleX(0)', ease: 'cubic-bezier(.3,1.3,.5,1)', dur: 0.45 };
const DROP = { from: 'opacity:0;transform:translateY(-80px)', ease: 'cubic-bezier(.3,1.3,.5,1)', dur: 0.45 };

function heading(c, title, sub) {
  c.add(c.text(40, 46, title, { size: 26, weight: 700, cls: c.anim(0.1, FADE) }));
  if (sub) c.add(c.text(40, 70, sub, { size: 15, fill: c.th.text2, cls: c.anim(0.2, FADE) }));
}
const trunc = (s, max) => (s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s);
function wrap(str, max, lines) {
  const out = []; let cur = '';
  for (const w of str.split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = trunc(out[lines - 1] + '…', max); }
  return out;
}

/* shared panel heading: red square, bold title, grey command (like the reference) */
function panelHead(c, title, cmd, extra) {
  const th = c.th, cw = 10.2;
  c.add(c.rect(40, 32, 12, 12, 'q3', 2));
  c.add(c.text(62, 43, title, { size: 17, weight: 700, cls: c.anim(0.1, FADE) }));
  const x = 62 + title.length * cw + 14;
  c.add(c.text(x, 43, cmd, { size: 14, fill: th.text2, cls: c.anim(0.2, FADE) }));
  if (extra !== undefined) c.add(c.text(x + cmd.length * 8.4 + 14, 43, String(extra), { size: 14, fill: th.text2, cls: c.anim(0.3, FADE) }));
}

/* 1. HEADER ------------------------------------------------------------------------------ */
export function header(c, { cfg, portrait }) {
  const th = c.th, S = th.sq;
  // left: the photo as a 40x40 grid of rounded squares in 7 shades
  const FX = 70, FY = 20, P = 9.5, SZ = 8;
  c.emptyGrid('pf', FX, FY, N * P, N * P, P, SZ, 2);
  const lv = portrait.levels(c.mode);
  for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
    const v = lv[r * N + q];
    if (!v) continue;
    const d = Math.hypot(q - 19.5, r - 19.5) / 27.6;
    c.add(c.rect(FX + q * P, FY + r * P, SZ, SZ, `s${v} ${c.anim(0.3 + d * 2.4)}`, 2));
  }
  // right: 9 rows of squares. A random contribution graph builds, clears, then the name lights up on empty squares.
  const name = pixelText(cfg.name), need = name.width;
  const AX = 500, AW = 740, GY = 32, ROWS = 9;
  const cols = need + 4, p = Math.min(32, +(AW / cols).toFixed(2)), sz = +(p * 0.82).toFixed(1), offC = 2, offR = 1;
  c.emptyGrid('pg', AX, GY, cols * p, ROWS * p, p, sz, 4);
  const rand = rng(cfg.username + '-header');
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < cols; q++) {
    const v = rand();
    const lvl = v < 0.35 ? 0 : v < 0.6 ? 1 : v < 0.8 ? 2 : v < 0.93 ? 3 : 4;
    if (lvl) c.add(c.rect(AX + q * p, GY + r * p, sz, sz, `q${lvl} tmp ${c.anim(0.3 + (q / cols) * 1.6, { until: 3.2 })}`, 4));
  }
  const cell = ([r, q]) => [AX + (q + offC) * p, GY + (r + offR) * p];
  name.cells.forEach(([r, q]) => {
    const [x, y] = cell([r, q]);
    c.add(c.rect(x, y, sz, sz, `q3 ${c.anim(3.3 + (q / need) * 2.0)}`, 4));
  });
  // soft light sweeping across the name's squares (twice per loop)
  c.defs.push(
    `<clipPath id="nc">${name.cells.map((k) => { const [x, y] = cell(k); return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${sz}" height="${sz}" rx="4"/>`; }).join('')}</clipPath>`,
    `<linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${c.mode === 'dark' ? 0.7 : 0.8}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  c.add(`<g clip-path="url(#nc)"><rect class="sweep" x="${fmt(AX - 140)}" y="${GY}" width="140" height="${fmt(ROWS * p)}" fill="url(#gl)"/></g>`);
  const pc = (s) => ((s / c.D) * 100).toFixed(2), travel = Math.round(cols * p + 140);
  const pass = (s) => `${pc(s)}%{transform:translateX(0);opacity:0}${pc(s + 0.15)}%{opacity:1}${pc(s + 2.05)}%{opacity:1}${pc(s + 2.2)}%{transform:translateX(${travel}px);opacity:0}${pc(s + 2.25)}%{transform:translateX(0);opacity:0}`;
  c.css.push(`@keyframes sw{0%{transform:translateX(0);opacity:0}${pass(5.6)}${pass(8.1)}100%{transform:translateX(0);opacity:0}}.sweep{animation:sw ${c.D}s linear infinite both}`);
  // tagline (all roles) and location, like the reference
  const ty = Math.round(GY + ROWS * p) + 44;
  c.add(c.text(AX, ty, cfg.roles.join(' / '), { size: 19, weight: 700, cls: c.anim(5.0, RISE) }));
  c.add(`<g class="${c.anim(5.3, RISE)}">${c.rect(AX, ty + 21, 12, 12, 'q3', 2)}${c.text(AX + 22, ty + 32, cfg.location, { size: 15, fill: th.text2 })}</g>`);
}

/* 2. ABOUT (git log --graph) ------------------------------------------------------------- */
const A_Y0 = 100, A_PITCH = 46;
export const aboutHeight = (cfg) => A_Y0 + (cfg.about.length - 1) * A_PITCH + 40;
export function about(c, { cfg }) {
  const th = c.th, S = th.sq, items = cfg.about, cw = 10.2, NX = 56, n = items.length;
  panelHead(c, 'about', 'git log --graph');
  const tEnd = 0.6 + (n - 1) * 0.95;
  if (n > 1) c.add(`<rect x="${NX - 1.5}" y="${A_Y0}" width="3" height="${(n - 1) * A_PITCH}" fill="${S[3]}" class="${c.anim(0.6, { from: 'transform:scaleY(0)', to: 'transform:none', ease: 'linear', dur: tEnd - 0.6, origin: 'center top' })}"/>`);
  items.forEach((it, i) => {
    const cy = A_Y0 + i * A_PITCH, t = 0.6 + i * 0.95, head = i === 0;
    const hash = crypto.createHash('sha1').update(it.message).digest('hex').slice(0, 7);
    const parts = [];
    let x = 90;
    parts.push(c.text(x, cy + 6, hash, { size: 17, fill: th.text2 }));
    x += 7 * cw + 14;
    if (head) {
      const label = '(HEAD -> main)';
      parts.push(c.text(x, cy + 6, label, { size: 17, weight: 700, fill: S[3] }));
      x += label.length * cw + 12;
    }
    const maxChars = Math.floor((c.w - 40 - x - (it.when.length * 8.4 + 24)) / cw);
    parts.push(c.text(x, cy + 6, trunc(it.message, maxChars), { size: 17 }), c.text(c.w - 40, cy + 6, it.when, { size: 14, fill: th.text2, anchor: 'end' }));
    c.add(`<g class="${c.anim(t, SLIDE)}">${parts.join('')}</g>`);
    c.add(head
      ? c.rect(NX - 7, cy - 7, 14, 14, c.anim(t), 3, `fill="${th.bg}" stroke="${S[3]}" stroke-width="2.5"`)
      : c.rect(NX - 7, cy - 7, 14, 14, `q3 ${c.anim(t)}`, 3));
  });
}

/* 3. STACK -------------------------------------------------------------------------------- */
const T_SIZE = 136, T_GAP = 12, T_PITCH = T_SIZE + T_GAP, T_Y0 = 76;
export const stackHeight = (cfg) => T_Y0 + Math.ceil(cfg.stack.length / 8) * T_PITCH - T_GAP + 30;
export function stack(c, { cfg }) {
  const th = c.th, S = th.sq, items = cfg.stack, X0 = (c.w - (8 * T_PITCH - T_GAP)) / 2;
  panelHead(c, 'stack', 'ls ~/stack | wc -l', items.length);
  items.forEach((it, i) => {
    const x = X0 + (i % 8) * T_PITCH, y = T_Y0 + Math.floor(i / 8) * T_PITCH;
    const parts = [
      c.rect(x, y, T_SIZE, T_SIZE, 'q0', 10, `stroke="${th.border}"`),
      iconSvg(it, { x: x + T_SIZE / 2 - 22, y: y + 30, size: 44, color: S[3], brand: true, mode: c.mode, fallback: th.text }),
      c.text(x + T_SIZE / 2, y + T_SIZE - 24, it, { size: 15, anchor: 'middle' }),
    ];
    c.add(`<g class="${c.anim(0.5 + i * 0.18, FLIP)}">${parts.join('')}</g>`);
  });
}

/* 4. STATS (towers, log scale) ------------------------------------------------------------ */
export function stats(c, { data, sample }) {
  const th = c.th, t = data.totals;
  heading(c, 'Stats', 'blocks use a log scale');
  if (sample) c.sampleBadge();
  const items = [['commits', t.commits], ['PRs', t.prs], ['issues', t.issues], ['stars', t.stars], ['repos', t.repos]];
  const maxN = Math.max(1, ...items.map((i) => i[1])), MAXB = 8, s = 26, g = 3, base = 330;
  const blocks = (n) => (n <= 0 ? 0 : clamp(Math.round((Math.log1p(n) / Math.log1p(maxN)) * MAXB), 1, MAXB));
  items.forEach(([label, n], i) => {
    const cx = 95 + i * 110, x = cx - s / 2, k = blocks(n), t0 = 0.5 + i * 0.3;
    if (k === 0) c.add(c.rect(x, base - s, s, s, 'q0', 4, `stroke="${th.border}"`));
    for (let j = 0; j < k; j++) {
      const lvl = 1 + Math.round((j / (MAXB - 1)) * 3);
      c.add(c.rect(x, base - (j + 1) * s - j * g, s, s, `q${lvl} ${c.anim(t0 + j * 0.09, DROP)}`, 4));
    }
    const top = base - (k ? k * (s + g) - g : s);
    c.add(c.text(cx, top - 12, compact(n), { size: 22, weight: 700, anchor: 'middle', cls: c.anim(t0 + k * 0.09 + 0.25, RISE) }));
    c.add(c.text(cx, base + 26, label, { size: 15, fill: th.text2, anchor: 'middle' }));
  });
}

/* 5. LANGUAGES (10x10, 1% per square) ----------------------------------------------------- */
function percents(list, total) {
  if (!total) return list.map(() => 0);
  const raw = list.map((l) => (l.size / total) * 100), base = raw.map(Math.floor);
  let rem = 100 - base.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rem > 0) { base[i]++; rem--; } });
  return base;
}
export function languages(c, { data, sample }) {
  const th = c.th, S = th.sq;
  heading(c, 'Languages', 'share of code in public repos');
  if (sample) c.sampleBadge();
  const total = data.languages.reduce((a, l) => a + l.size, 0);
  const list = data.languages.slice(0, 6);
  const other = data.languages.slice(6).reduce((a, l) => a + l.size, 0);
  if (other > 0) list.push({ name: 'Other', size: other });
  const pct = percents(list, total);
  const colors = ramp(S.slice(1), Math.max(2, list.length)).reverse(); // biggest = strongest shade
  const GX = 40, GY = 90, P = 28, SZ = 24;
  c.emptyGrid('pl', GX, GY, 10 * P, 10 * P, P, SZ, 4);
  let i = 0;
  list.forEach((l, k) => {
    for (let n = 0; n < pct[k]; n++, i++) c.add(c.rect(GX + (i % 10) * P, GY + Math.floor(i / 10) * P, SZ, SZ, c.anim(0.5 + i * 0.035), 4, `fill="${colors[k]}"`));
  });
  list.forEach((l, k) => {
    const y = 112 + k * 34, t = 0.8 + k * 0.3;
    c.add(`<g class="${c.anim(t, SLIDE)}">${c.rect(352, y - 14, 16, 16, 'sw', 3, `fill="${colors[k]}"`)}${c.text(378, y, trunc(l.name, 14), { size: 17 })}${c.text(c.w - 40, y, pct[k] ? pct[k] + '%' : '<1%', { size: 17, fill: th.text2, anchor: 'end' })}</g>`);
  });
}

/* 6. STREAK ------------------------------------------------------------------------------- */
export function streak(c, { data, sample, cal }) {
  const th = c.th, S = th.sq, weeks = data.calendar.weeks, GX = 40, GY = 104, P = 15, SZ = 12;
  heading(c, 'Contributions', 'last 12 months, longest streak lit up');
  if (sample) c.sampleBadge(GX + weeks.length * P - 3);
  c.emptyGrid('pc', GX, GY, weeks.length * P, 7 * P, P, SZ, 2);
  const max = Math.max(1, ...cal.days.map((d) => d.count)), pos = new Map();
  let lastM = -1, lastX = -99;
  weeks.forEach((w, wi) => {
    const m = +w[0].date.slice(5, 7);
    if (m !== lastM && wi - lastX >= 3) { c.add(c.text(GX + wi * P, 94, MONTHS[m - 1], { size: 13, fill: th.text2, cls: c.anim(0.2, FADE) })); lastX = wi; }
    lastM = m;
    w.forEach((d) => {
      const x = GX + wi * P, y = GY + weekday(d.date) * P;
      pos.set(d.date, [x, y]);
      if (d.count > 0) {
        const ratio = d.count / max, l = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
        c.add(c.rect(x, y, SZ, SZ, `q${l} ${c.anim(0.3 + wi * 0.035)}`, 2));
      }
    });
  });
  const { best, cur } = cal;
  for (let k = 0; k < best.len; k++) {
    const [x, y] = pos.get(cal.days[best.start + k].date), step = Math.min(0.09, 5.5 / best.len);
    c.add(c.rect(x - 1.5, y - 1.5, SZ + 3, SZ + 3, `hi ${c.anim(2.8 + k * step, { dur: 0.25 })}`, 3, `stroke="${th.text}" stroke-width="1.5"`));
  }
  // legend under the graph
  const LY = 236, endX = GX + weeks.length * P - 3;
  c.add(c.rect(GX, LY - 11, 15, 15, 'hi', 3, `stroke="${th.text}" stroke-width="1.5"`), c.text(GX + 24, LY + 1, 'longest streak', { size: 13, fill: th.text2 }));
  const lx = endX - (31 + 6 + 5 * 15 + 6 + 31);
  c.add(c.text(lx, LY + 1, 'Less', { size: 13, fill: th.text2 }));
  for (let i = 0; i < 5; i++) c.add(c.rect(lx + 37 + i * 15, LY - 10, 12, 12, `q${i}`, 2));
  c.add(c.text(endX, LY + 1, 'More', { size: 13, fill: th.text2, anchor: 'end' }));
  // numbers
  const range = (a, b) => `${fmtDate(cal.days[a].date)} - ${fmtDate(cal.days[b].date)}`;
  const unit = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const blocks = [
    [fmtInt(cal.total), 'Total contributions', `${fmtDate(cal.first)} - ${fmtDate(cal.last)}`],
    [unit(cur.len), 'Current streak', cur.len ? range(cur.start, cur.end) : 'No active streak'],
    [unit(best.len), 'Longest streak', best.len ? range(best.start, best.end) : 'No streak yet'],
  ];
  blocks.forEach(([big, label, dates], i) => {
    const y = 36 + i * 92;
    c.add(`<g class="${c.anim(0.8 + i * 0.25, RISE)}">${c.text(900, y + 40, big, { size: 38, weight: 700, fill: i === 2 ? S[3] : th.text })}${c.text(900, y + 64, label, { size: 16 })}${c.text(900, y + 84, dates, { size: 14, fill: th.text2 })}</g>`);
  });
}

/* 7. PROJECTS ----------------------------------------------------------------------------- */
export function projectsHeading(c) {
  const th = c.th, S = th.sq;
  c.add(c.text(40, 44, '$ ls projects/', { size: 18, fill: th.text2, cls: c.anim(0.2, FADE) }), c.text(40, 88, 'Projects', { size: 38, weight: 700, cls: c.anim(0.5, RISE) }));
  const cols = ramp(S.slice(1), 12), x0 = c.w - 40 - (12 * 24 - 6);
  cols.forEach((col, i) => c.add(c.rect(x0 + i * 24, 46, 18, 18, c.anim(0.4 + i * 0.12), 3, `fill="${col}"`)));
}
export function project(c, { cfg, data, i }) {
  const p = resolveProject(cfg, data, i), th = c.th, S = th.sq, L = 36;
  c.add(c.text(L, 58, p.name, { size: Math.min(26, Math.floor(430 / (p.name.length * 0.6))), weight: 700, cls: c.anim(0.4, SLIDE) }));
  wrap(p.description, 54, 3).forEach((ln, k) => c.add(c.text(L, 98 + k * 26, ln, { size: 17, fill: th.text2, cls: c.anim(0.8 + k * 0.15, RISE) })));
  const by = 196, parts = [];
  let x = L;
  if (p.language) { parts.push(c.rect(L, by - 12, 12, 12, 'q3', 2), c.text(L + 20, by, p.language, { size: 15 })); x = L + 20 + p.language.length * 9 + 22; }
  for (const tag of p.tags.slice(0, 3)) {
    const w = tag.length * 8.4 + 20;
    if (x + w > c.w - L) break;
    parts.push(c.rect(x, by - 19, w, 26, 'q0', 5, `stroke="${th.border}"`), c.text(x + 10, by - 1, tag, { size: 14, fill: th.text2 }));
    x += w + 8;
  }
  c.add(`<g class="${c.anim(1.4, RISE)}">${parts.join('')}</g>`);
  const rand = rng(p.name);
  for (let j = 0; j < 7; j++) c.add(c.rect(c.w - L - (7 * 14 - 4) + j * 14, 34, 10, 10, `q${1 + Math.floor(rand() * 4)} ${c.anim(0.4 + j * 0.1)}`, 2));
}

/* 8. LINKS -------------------------------------------------------------------------------- */
export function link(c, { cfg, i }) {
  const l = cfg.links[i], th = c.th, S = th.sq, t0 = 0.3 + i * 0.3;
  c.add(`<g class="${c.anim(t0, { from: 'opacity:0;transform:scale(.3)' })}">${iconSvg(l.label, { x: 28, y: (c.h - 36) / 2, size: 36, color: S[3] })}</g>`);
  c.add(c.text(84, l.handle ? 46 : 58, l.label, { size: 22, weight: 700, cls: c.anim(t0 + 0.15, SLIDE) }));
  if (l.handle) c.add(c.text(84, 72, trunc(l.handle, 21), { size: 14, fill: th.text2, cls: c.anim(t0 + 0.3, SLIDE) }));
  for (let j = 0; j < 3; j++) c.add(c.rect(c.w - 30, 28 + j * 16, 10, 10, `q${1 + j} ${c.anim(t0 + 0.2 + j * 0.12)}`, 2));
}

/* 9. FOOTER ------------------------------------------------------------------------------- */
export function footer(c) {
  const th = c.th, S = th.sq, cmd = '$ git push origin main', cw = 15.6;
  [...cmd].forEach((ch, i) => {
    if (ch === ' ') return;
    c.add(c.text(60 + i * cw, 56, ch, { size: 26, fill: i === 0 ? S[3] : th.text, cls: c.anim(0.4 + i * 0.07, { from: 'opacity:0', dur: 0.01, ease: 'linear' }) }));
  });
  const BN = 40, BS = 16, BP = 21, BX = 60, BY = 82, cols = ramp(S.slice(1), BN);
  c.emptyGrid('pb', BX, BY, BN * BP, BS, BP, BS, 3);
  cols.forEach((col, i) => c.add(c.rect(BX + i * BP, BY, BS, BS, c.anim(2.2 + i * 0.05), 3, `fill="${col}"`)));
  c.add(c.text(BX + BN * BP + 26, BY + 14, 'Everything up-to-date', { size: 20, fill: S[3], cls: c.anim(4.6, RISE) }));
}
