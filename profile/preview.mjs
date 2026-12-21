// Local preview: node profile/preview.mjs            -> serves http://localhost:4173/profile/data/preview.html
//                node profile/preview.mjs --inline F -> writes one self-contained HTML file F
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { PATHS, ROOT, esc } from './lib/util.mjs';

const rows = JSON.parse(fs.readFileSync(PATHS.layout, 'utf8'));
const inlineIdx = process.argv.indexOf('--inline');
const inline = inlineIdx > 0;
const src = (id, mode) => inline
  ? 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(PATHS.cards, `${id}-${mode}.svg`)).toString('base64')
  : `../cards/${id}-${mode}.svg`;

const frame = (mode) => `<section class="frame ${mode}"><h2>${mode} mode</h2><div class="md">${rows.map((r) =>
  `<p>${r.map((i) => { const img = `<img src="${src(i.id, mode)}" alt="${esc(i.alt)}" style="width:${i.w}">`; return i.href ? `<a href="${esc(i.href)}">${img}</a>` : img; }).join(' ')}</p>`).join('')}</div></section>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Profile README preview</title>
<meta name="claude:search" content="Preview of an animated GitHub profile README made of SVG cards drawn with squares like the contribution graph. Shows every card in light and dark mode at GitHub's README width. Also known as a GitHub profile readme preview.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
:root{--bg:#f6f8fa;--fg:#1f2328;--muted:#59636e;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#010409;--fg:#e6edf3;--muted:#9198a1}}
:root[data-theme="dark"]{--bg:#010409;--fg:#e6edf3;--muted:#9198a1}
html{scroll-padding-top:env(safe-area-inset-top,0px)}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif}
header{text-align:center;padding:24px 16px 8px}header p{color:var(--muted);margin:4px 0 0}
.frames{display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:16px}
.frame{width:min(896px,100%);box-sizing:border-box;border:1px solid #8884;border-radius:8px;padding:0 32px 16px}
.frame.light{background:#fff;color:#1f2328}.frame.dark{background:#0d1117;color:#e6edf3}
.frame h2{font-size:12px;text-transform:uppercase;letter-spacing:.08em;opacity:.6;margin:12px 0}
.md p{text-align:center;margin:0 0 16px}.md img{max-width:100%;vertical-align:middle}
</style></head><body>
<header><h1>Profile README preview</h1><p>Cards at GitHub's README width (about 830 px), light and dark. They loop every 10 to 14 seconds.</p></header>
<div class="frames">${frame('light')}${frame('dark')}</div></body></html>`;

if (inline) { fs.writeFileSync(process.argv[inlineIdx + 1], html); console.log('wrote', process.argv[inlineIdx + 1], (html.length / 1048576).toFixed(1) + ' MB'); process.exit(0); }

fs.writeFileSync(path.join(PATHS.dataDir, 'preview.html'), html);
const types = { '.html': 'text/html', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }).end(fs.readFileSync(f));
}).listen(4173, () => console.log('Preview: http://localhost:4173/profile/data/preview.html'));
