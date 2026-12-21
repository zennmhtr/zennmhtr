import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, clamp } from './util.mjs';

export const N = 40;

// Photo -> 40x40 RGB. The crop follows the most "interesting" region (faces, skin tones) unless
// photo.crop = { x, y, size } (fractions of the image) is set in config.json.
async function fromPhoto(file, crop) {
  const { data, info } = await sharp(file).rotate().flatten({ background: '#ffffff' }).toBuffer({ resolveWithObject: true });
  let base = sharp(data), opts = { fit: 'cover', position: sharp.strategy.attention };
  if (crop) {
    const size = Math.round(crop.size * Math.min(info.width, info.height));
    const left = clamp(Math.round(crop.x * info.width), 0, info.width - size);
    const top = clamp(Math.round(crop.y * info.height), 0, info.height - size);
    base = base.extract({ left, top, width: size, height: size });
    opts = {};
  }
  const plain = await base.clone().resize(N, N, opts).removeAlpha().raw().toBuffer();
  // local contrast boost so a dim photo still shows its features in 7 shades
  const enh = await base.clone().resize(200, 200, opts).clahe({ width: 25, height: 25, maxSlope: 6 }).resize(N, N).removeAlpha().raw().toBuffer();
  return { plain, enh };
}

// Stand-in head and shoulders, used until a photo is added at profile/photo.jpg
function placeholder() {
  const px = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let c = [236, 236, 236];
    const head = ((x - 19.5) / 9.5) ** 2 + ((y - 15) / 11.5) ** 2 < 1;
    const neck = x > 16 && x < 23 && y >= 22 && y < 29;
    const body = ((x - 19.5) / 17) ** 2 + ((y - 41) / 14) ** 2 < 1;
    if (head || neck || body) {
      const shade = 150 + Math.round((x - 19.5) * 2.2);
      c = [shade, shade - 25, shade - 40];
      if (body && !head && !neck) c = [70, 70, 80];
      if (Math.hypot(x - 16, y - 14) < 1.6 || Math.hypot(x - 23, y - 14) < 1.6) c = [30, 30, 30];
      if (y === 20 && x > 16 && x < 23) c = [90, 50, 50];
      if (y < 7 && head) c = [60, 45, 40];
    }
    px.set(c, (y * N + x) * 3);
  }
  return px;
}

function build(px, pxE = px, tol = 60, step = 28) {
  const n = N * N;
  const col = (i) => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const perim = [];
  for (let i = 0; i < N; i++) perim.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
  const med = (k) => { const v = perim.map((i) => px[i * 3 + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bgc = [med(0), med(1), med(2)];
  // plain background = connected to the border and close to the border colour
  const bg = new Uint8Array(n), stack = [];
  for (const i of perim) if (!bg[i] && dist(col(i), bgc) < tol) { bg[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (!bg[j] && dist(col(j), bgc) < tol && dist(col(j), col(i)) < step) { bg[j] = 1; stack.push(j); }
    }
  }
  // close thin leaks: a background cell with 3+ subject neighbours is really part of the subject
  for (let pass = 0; pass < 3; pass++) {
    const fix = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (bg[i] && (!bg[i - 1] + !bg[i + 1] + !bg[i - N] + !bg[i + N]) >= 3) fix.push(i);
    }
    fix.forEach((i) => { bg[i] = 0; });
  }
  // trim the corners so leftover wall never shows around the face
  for (let i = 0; i < n; i++) if (Math.hypot((i % N) - 19.5, ((i / N) | 0) - 20) > 21) bg[i] = 1;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = pxE[i * 3], g = pxE[i * 3 + 1], b = pxE[i * 3 + 2]; lum[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
  // spread the tones evenly across the 7 shades (rank based) so a dark hood does not swallow the face
  const idx = [...lum.keys()].filter((i) => !bg[i]).sort((a, b) => lum[a] - lum[b]);
  const lo = idx.length ? lum[idx[Math.floor(idx.length * 0.03)]] : 0;
  const hi = idx.length ? lum[idx[Math.floor(idx.length * 0.97)]] : 1;
  const norm = new Float32Array(n);
  idx.forEach((i, r) => {
    const rank = idx.length > 1 ? r / (idx.length - 1) : 0.5;
    const lin = clamp((lum[i] - lo) / Math.max(0.05, hi - lo), 0, 1);
    norm[i] = 0.35 * rank + 0.65 * lin;
  });
  return {
    // 0 = empty square, 1..7 = shade. Shades flip between modes so the face always reads as a face:
    // light mode draws shadows strongest, dark mode draws highlights strongest.
    levels(mode) {
      return Uint8Array.from({ length: n }, (_, i) => {
        if (bg[i]) return 0;
        const s = mode === 'dark' ? norm[i] : 1 - norm[i];
        return 1 + Math.min(6, Math.floor(s * 7));
      });
    },
  };
}

export async function loadPortrait(cfg) {
  const file = path.resolve(ROOT, cfg.photo?.path || 'profile/photo.jpg');
  if (fs.existsSync(file)) {
    const { plain, enh } = await fromPhoto(file, cfg.photo?.crop);
    return { ...build(plain, enh, cfg.photo?.bgTolerance ?? 60, cfg.photo?.bgStep ?? 28), placeholder: false };
  }
  console.warn(`No photo at ${path.relative(ROOT, file)}: drawing a placeholder head and shoulders instead.`);
  return { ...build(placeholder()), placeholder: true };
}
