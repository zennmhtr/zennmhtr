import fs from 'node:fs';
import { PATHS, rng } from './util.mjs';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MON[m - 1]} ${d}, ${y}`; };
export const fmtInt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const compact = (n) => (n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : fmtInt(n));
export const weekday = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();

// Sample data, used only when nothing was fetched. Cards that show it carry a "Sample data" label.
function sampleData(cfg) {
  const r = rng(cfg.username + '-sample');
  const start = Date.UTC(2025, 11, 14); // a Sunday
  const weeks = [];
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = new Date(start + (w * 7 + d) * 86400000).toISOString().slice(0, 10);
      const v = r();
      days.push({ date: iso, count: v < 0.32 ? 0 : 1 + Math.floor(Math.pow(r(), 2) * 12) });
    }
    weeks.push(days);
  }
  return {
    sample: true,
    totals: { commits: 1280, prs: 64, issues: 23, stars: 31, repos: 18, followers: 12 },
    calendar: { weeks },
    languages: [
      { name: 'JavaScript', size: 380 }, { name: 'PHP', size: 240 }, { name: 'TypeScript', size: 140 },
      { name: 'CSS', size: 120 }, { name: 'HTML', size: 80 }, { name: 'Blade', size: 40 },
    ],
  };
}

export function loadData(cfg) {
  if (fs.existsSync(PATHS.data)) {
    try { return { ...JSON.parse(fs.readFileSync(PATHS.data, 'utf8')), sample: false }; }
    catch (e) { console.warn('Could not read profile/data/github.json, using sample data:', e.message); }
  }
  return sampleData(cfg);
}

export function analyze(weeks) {
  const days = weeks.flat();
  let total = 0, best = { len: 0, start: -1, end: -1 }, run = -1;
  days.forEach((d, i) => {
    total += d.count;
    if (d.count > 0) {
      if (run < 0) run = i;
      if (i - run + 1 > best.len) best = { len: i - run + 1, start: run, end: i };
    } else run = -1;
  });
  let e = days.length - 1;
  if (e >= 0 && days[e].count === 0) e--; // today may not have happened yet
  let s = e;
  while (s >= 0 && days[s].count > 0) s--;
  const cur = e >= 0 && e > s ? { len: e - s, start: s + 1, end: e } : { len: 0, start: -1, end: -1 };
  return { days, total, best, cur, first: days[0]?.date, last: days.at(-1)?.date };
}

// config.json wins; otherwise use what the API returned; otherwise leave it empty (nothing is made up)
export function resolveProject(cfg, data, i) {
  const p = cfg.projects[i], f = data.projects?.[p.name] || {};
  return {
    ...p,
    description: p.description || f.description || 'No description yet.',
    language: p.language || f.language || '',
    tags: (p.tags?.length ? p.tags : f.topics || []).slice(0, 3),
  };
}
