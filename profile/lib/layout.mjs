// The order and widths of the cards. Used for README.md and for the preview page.
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export function layout(cfg, alts) {
  const it = (id, w, href) => ({ id, w, alt: alts[id], ...(href ? { href } : {}) });
  const lw = cfg.links.length === 4 ? '23%' : Math.floor(92 / cfg.links.length) + '%';
  return [
    [it('header', '100%')],
    [it('about', '100%')],
    [it('stack', '100%')],
    [it('stats', '49%'), it('languages', '49%')],
    [it('streak', '100%')],
    [it('projects-heading', '100%')],
    ...chunk(cfg.projects.map((p, i) => it(`project-${i + 1}`, '49%', p.url)), 2),
    cfg.links.map((l, i) => it(`link-${i + 1}`, lw, l.url)),
    [it('footer', '100%')],
  ];
}
