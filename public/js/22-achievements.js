/* Achievements page: every goal, how close you are, and when you got it. */
function buildAchievements(root) {
  const app = mk('div', 'ach'), head = mk('header', 'ach-head'), hd = mk('div'), h1 = mk('h1'), lead = mk('p'), ring = mk('div', 'ach-ring'), chips = mk('div', 'ach-chips'), grid = mk('div', 'ach-grid');
  h1.textContent = 'Achievements'; lead.textContent = 'Small goals you earn by using District and by playing the mini-games. They are counted on this device only.'; hd.append(h1, lead);
  head.append(hd, ring); app.append(head, chips, grid); root.append(app);
  let cat = 'All', mode = 'all';
  const cats = () => ['All', ...new Set(Ach.all().map(d => d.cat))];
  const date = ts => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  function paint() {
    const c = Ach.count(), pct = c.total ? Math.round(c.done / c.total * 100) : 0;
    ring.replaceChildren();
    const r = 30, len = 2 * Math.PI * r, s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 72 72'); s.setAttribute('class', 'ar-svg'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<circle cx="36" cy="36" r="' + r + '" class="ar-bg"/><circle cx="36" cy="36" r="' + r + '" class="ar-fg" stroke-dasharray="' + (len * pct / 100).toFixed(1) + ' ' + len.toFixed(1) + '" transform="rotate(-90 36 36)"/>';
    const t = mk('div', 'ar-t'), b = mk('b'), sm = mk('small');
    b.textContent = c.done + ' of ' + c.total; sm.textContent = c.pts + ' points · ' + pct + '%'; t.append(b, sm); ring.append(s, t);
    chips.replaceChildren(...cats().map(k => { const b = mk('button', 'gchip'); b.type = 'button'; b.setAttribute('aria-pressed', k === cat); b.textContent = k; b.addEventListener('click', () => { cat = k; paint(); }); return b; }),
      mk('span', 'ach-sep'), ...[['all', 'Everything'], ['got', 'Unlocked'], ['todo', 'Still to get']].map(([k, l]) => { const b = mk('button', 'gchip alt'); b.type = 'button'; b.setAttribute('aria-pressed', k === mode); b.textContent = l; b.addEventListener('click', () => { mode = k; paint(); }); return b; }));
    const list = Ach.all().filter(d => (cat === 'All' || d.cat === cat) && (mode === 'all' || (mode === 'got') === !!Ach.got(d.id)));
    list.sort((a, b) => (!!Ach.got(b.id) - !!Ach.got(a.id)) || (Ach.got(b.id) - Ach.got(a.id)));
    grid.replaceChildren(...list.map(d => {
      const got = Ach.got(d.id), card = mk('div', 'ach-card' + (got ? ' got' : '')), ic = mk('span', 'ach-ic'), tx = mk('div'), n = mk('b'), ds = mk('p'), ft = mk('small');
      ic.append(svg(got ? d.icon : 'i-lock')); n.textContent = d.name; ds.textContent = d.desc;
      if (got) ft.textContent = 'Unlocked ' + date(got) + ' · ' + (d.pts || 0) + ' pts';
      else if (d.goal > 1 && d.ev !== 'all') { const bar = mk('span', 'ach-bar'), i = mk('i'), v = Ach.progress(d); i.style.width = Math.round(v / d.goal * 100) + '%'; bar.append(i); ft.append(bar, document.createTextNode(v + ' of ' + d.goal)); }
      else ft.textContent = (d.pts || 0) + ' pts';
      tx.append(n, ds, ft); card.append(ic, tx); return card;
    }));
    if (!list.length) { const p = mk('p', 'tm-none'); p.textContent = 'Nothing here yet.'; grid.append(p); }
  }
  Ach.on(() => { if (root.isConnected) paint(); });
  achRefresh = paint; paint();
}
let achRefresh = null;
APP_PAGES.achievements = {
  build: buildAchievements,
  async show() {
    /* the mini-game goals live with the games, so load them before the list is drawn */
    if (typeof Play !== 'undefined' && Play.load) { try { await Play.load(); } catch { /* the list still shows the other goals */ } }
    if (achRefresh) achRefresh();
  }
};
(function () {
  const m = el.appMenu, before = m.querySelector('[data-act=settings]'); if (!m || !before) return;
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.act = 'ach'; b.append(svg('i-trophy'), 'Achievements');
  before.before(b);
})();
