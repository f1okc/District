/* The top toolbar.
   1. Buttons for browser extensions (pinned ones sit next to the address bar, like in Chrome) and the puzzle button with the extensions menu.
   2. Buttons you choose: switch the built-in ones on or off, add handy extras, or make your own (open a site, open a District page, or run a script).
   Settings -> Toolbar edits all of it. Right-click the toolbar for a shortcut to that page. */

luSym('puzzle');
const TB_KEY = 'district.toolbar', TB_MAX = 12;
let tb = (() => { const v = store.get(TB_KEY, null); return { hide: [], on: [], custom: [], order: [], ...(v && typeof v === 'object' && !Array.isArray(v) ? v : {}) }; })();
['hide', 'on', 'custom', 'order'].forEach(k => { if (!Array.isArray(tb[k])) tb[k] = []; });
tb.custom = tb.custom.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && ['url', 'page', 'js'].includes(c.kind)).slice(0, TB_MAX);

/* Built-in buttons that are already there and can be hidden */
const TB_BUILT = [
  { id: 'fwd', name: 'Forward', icon: 's-right', node: () => el.fwd },
  { id: 'reload', name: 'Reload', icon: 's-reload', node: () => el.reload },
  { id: 'home', name: 'Start page', icon: 's-home', node: () => el.homeBtn },
  { id: 'ext', name: 'Extensions', icon: 'i-puzzle', node: () => el.extBtn },
  { id: 'media', name: 'Music mini player', icon: 's-music', node: () => el.mediaBar },
  { id: 'pin', name: 'Bookmark this page', icon: 's-star', node: () => el.pin },
  { id: 'cloak', name: 'Cloak', icon: 's-ext', node: () => el.cloak },
  { id: 'fs', name: 'Full screen', icon: 's-max', node: () => el.fs }
];
const tbPage = (u, label) => () => openInternal(u);
/* Extra buttons that start switched off */
const TB_PAGES = [['district:games', 'Games', 's-games'], ['district:music', 'Music', 's-music'], ['district:youtube', 'YouTube', 's-youtube'], ['district:ai', 'AI', 's-ai'], ['district:extensions', 'Extensions', 'i-puzzle'], ['district:docs', 'Docs', 'i-book-open'], ['district:contact', 'Contact', 'i-mail'], ['district:settings', 'Settings', 's-gear'], ['district:about', 'About', 's-info']];
const TB_EXTRA = [
  { id: 'newtab', name: 'New tab', desc: 'Open a fresh tab.', icon: 'i-plus', run: () => prefs.tabsBar ? newTab() : goHome() },
  { id: 'dup', name: 'Duplicate tab', desc: 'Open a copy of this tab.', icon: 'i-copy', run: () => dupTab() },
  { id: 'reopen', name: 'Reopen closed tab', desc: 'Bring back the tab you closed last.', icon: 'i-undo-2', run: () => reopenTab() },
  { id: 'link', name: 'Copy link', desc: 'Copy this page’s address.', icon: 'i-link', run: () => copyLink() },
  { id: 'zoom', name: 'Page zoom', desc: 'Click to make the page bigger, again to go on, and again to start over.', icon: 'i-zoom-in', run: () => tbZoom(), label: () => (cur && cur.zoom && cur.zoom !== 1 ? Math.round(cur.zoom * 100) + '%' : '') },
  { id: 'dark', name: 'Dark page', desc: 'Turn the colors of a website dark. Click again to switch it off.', icon: 'i-moon', run: () => tbDark(), pressed: () => !!(cur && cur.dark) },
  { id: 'panic', name: 'Panic button', desc: 'Jump to your safe page at once (set it in Privacy).', icon: 'i-siren', run: () => goAway(prefs.panicUrl || SAFE_URL) },
  ...TB_PAGES.map(([u, n, ic]) => ({ id: 'go-' + u.slice(9), name: n, desc: 'Open the ' + n + ' page.', icon: ic, run: tbPage(u) }))
];
const tbExtra = id => TB_EXTRA.find(x => x.id === id);
const tbSave = () => { store.set(TB_KEY, tb); tbRender(); };
const tbShown = id => !tb.hide.includes(id);

/* zoom and dark page work on the page frame, one tab at a time */
const ZOOMS = [1, 1.25, 1.5, 2, 0.75];
function tbApplyFrame(t) {
  if (!t || !t.frame) return;
  t.frame.style.zoom = t.zoom && t.zoom !== 1 ? String(t.zoom) : '';
  t.frame.style.filter = t.dark ? 'invert(1) hue-rotate(180deg)' : '';
}
function tbZoom() { if (!cur || !cur.frame) { toast('Open a website first.'); return; } cur.zoom = ZOOMS[(ZOOMS.indexOf(cur.zoom || 1) + 1) % ZOOMS.length]; tbApplyFrame(cur); tbRender(); }
function tbDark() { if (!cur || !cur.frame) { toast('Open a website first.'); return; } cur.dark = !cur.dark; tbApplyFrame(cur); tbRender(); }

/* running a button you made */
function tbRun(c) {
  if (c.kind === 'url') { const u = normUrl(c.value); if (!u) { toast('That button’s address doesn’t work.'); return; } if (c.where === 'here') goTo({ url: u, label: hostOf(u) }); else openLinkInTab(u); }
  else if (c.kind === 'page') { if (INTERNALS[c.value]) openInternal(c.value); else toast('That page doesn’t exist any more.'); }
  else {
    const w = cur && cur.frame ? (() => { try { return cur.frame.contentWindow; } catch { return null; } })() : null;
    if (!w) { toast('Scripts run on the website you are looking at. Open one first.'); return; }
    try { w.eval(c.value); } catch (e) { toast('The script stopped: ' + (e && e.message ? e.message : 'error')); }
  }
}

/* ---- a small menu (used by extension buttons and the toolbar) ---- */
let tbMenuEl = null;
function tbMenu(items, x, y) {
  tbMenuEl = tbMenuEl || (() => { const m = mk('div', 'bx-ctx tb-menu'); m.setAttribute('role', 'menu'); m.hidden = true; document.body.append(m); return m; })();
  tbMenuEl.replaceChildren(...items.map(it => {
    if (it === '-') return mk('hr');
    const b = mk('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = it.label; b.disabled = !!it.off; if (it.bad) b.classList.add('bad');
    b.addEventListener('click', () => { tbMenuEl.hidden = true; it.run(); }); return b;
  }));
  tbMenuEl.hidden = false; tbMenuEl.style.left = Math.max(8, Math.min(x, innerWidth - tbMenuEl.offsetWidth - 8)) + 'px'; tbMenuEl.style.top = Math.min(y, innerHeight - tbMenuEl.offsetHeight - 8) + 'px';
  const first = tbMenuEl.querySelector('button:not(:disabled)'); if (first) first.focus({ preventScroll: true });
}
document.addEventListener('pointerdown', e => { if (tbMenuEl && !tbMenuEl.hidden && !e.target.closest('.tb-menu')) tbMenuEl.hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && tbMenuEl && !tbMenuEl.hidden) { tbMenuEl.hidden = true; } });

/* ---- extension buttons ---- */
function xbButton(x) {
  const b = mk('button', 'xb' + (x.actionEnabled === false ? ' dim' : '')); b.type = 'button'; b.dataset.bx = x.id;
  const label = x.title || x.name; b.title = label; b.setAttribute('aria-label', label);
  const icon = BX.iconOf(x.iconUrl), letter = () => { const l = mk('span', 'xb-l'); l.textContent = (x.name || '?')[0].toUpperCase(); return l; };
  if (icon) { const im = mk('img'); im.alt = ''; im.draggable = false; im.onerror = () => { im.replaceWith(letter()); }; im.src = icon; b.append(im); } else b.append(letter());
  if (x.badgeText) { const bd = mk('span', 'xb-badge'); bd.textContent = String(x.badgeText).slice(0, 4); if (x.badgeColor) bd.style.background = x.badgeColor; if (x.badgeTextColor) bd.style.color = x.badgeTextColor; b.append(bd); }
  b.addEventListener('click', () => BX.click(x, b));
  b.addEventListener('contextmenu', e => {
    e.preventDefault();
    tbMenu([
      { label: x.name, off: true },
      '-',
      { label: 'Options', off: !x.optionsUrl, run: () => BX.options(x) },
      { label: 'Unpin from toolbar', run: () => BX.setPinned(x.id, false) },
      { label: 'Reload extension', run: () => BX.reload(x.id).then(() => toast(x.name + ' reloaded.')).catch(() => toast('That didn’t work.')) },
      { label: 'Turn off', run: () => BX.setEnabled(x.id, false).catch(() => toast('That didn’t work.')) },
      '-',
      { label: 'Remove from District', bad: true, run: () => { if (confirm('Remove ' + x.name + '?')) BX.remove(x.id).catch(() => toast('That didn’t work.')); } }
    ], e.clientX, e.clientY);
  });
  return b;
}
function xbPaint() {
  const list = BX.list().filter(x => BX.pinned(x));
  el.xbtns.replaceChildren(...list.map(xbButton));
  el.extBtn.classList.toggle('has', BX.list().some(x => x.enabled));
}
BX.onChange(() => { xbPaint(); if (!el.xpanel.hidden && typeof paintExtPanel === 'function') paintExtPanel(); if (typeof extPageRefresh === 'function') extPageRefresh(); });
el.extBtn.addEventListener('click', () => { if (el.xpanel.hidden) openExtPanel(); else closeExtPanel(); });

/* ---- the buttons you chose, and the ones you made ---- */
function tbRender() {
  TB_BUILT.forEach(x => { const n = x.node(); if (n) n.hidden = !tbShown(x.id); });
  const items = [
    ...TB_EXTRA.filter(x => tb.on.includes(x.id)).map(x => ({ id: x.id, name: x.name, icon: x.icon, run: x.run, label: x.label, pressed: x.pressed })),
    ...tb.custom.map(c => ({ id: c.id, name: c.name, icon: c.icon, run: () => tbRun(c), custom: true }))
  ].sort((a, b) => { const ia = tb.order.indexOf(a.id), ib = tb.order.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
  el.tslot.replaceChildren(...items.map(it => {
    const b = mk('button', 'icon-btn tb'); b.type = 'button'; b.title = it.name; b.setAttribute('aria-label', it.name); b.dataset.tb = it.id;
    const nm = (it.icon || 'i-globe').replace(/^i-/, ''); if (/^i-/.test(it.icon || '') || !it.icon) luSym(nm);
    b.append(svg(it.icon && !/^i-/.test(it.icon) ? it.icon : 'i-' + nm));
    const lb = it.label ? it.label() : ''; if (lb) { const sp = mk('span', 'tb-lab'); sp.textContent = lb; b.append(sp); }
    if (it.pressed) b.setAttribute('aria-pressed', !!it.pressed());
    b.addEventListener('click', () => { try { it.run(); } catch (e) { toast('That button didn’t work.'); } }); return b;
  }));
}
/* zoom and dark page follow the tab you are on */
{
  const _render = render; let last = '';
  render = function () {
    _render();
    if (cur) { tbApplyFrame(cur); const k = cur.id + '|' + (cur.entries[cur.i] ? cur.entries[cur.i].url : ''); if (k !== last) { last = k; if (BX.has()) BX.refresh(); tbRender(); } }
  };
}
el.topbar.addEventListener('contextmenu', e => {
  if (e.target.closest('input, .xb, .omni')) return; e.preventDefault();
  tbMenu([{ label: 'Customize toolbar…', run: () => openSettings('toolbar') }, { label: 'Manage extensions…', run: () => openInternal('district:extensions') }], e.clientX, e.clientY);
});

/* ---- Settings -> Toolbar ---- */
function tbIconPicker(cur0, onPick) {
  const w = mk('div', 'tbip'), inp = mk('input', 'txt'), grid = mk('div', 'tbip-g'); inp.type = 'search'; inp.placeholder = 'Search icons (try star, bolt, globe)'; inp.setAttribute('aria-label', 'Search icons');
  const all = Object.keys(LUCIDE), pop = ['star', 'zap', 'globe', 'rocket', 'sparkles', 'gamepad-2', 'music', 'bookmark', 'heart', 'flame', 'bolt', 'camera', 'code', 'terminal', 'mail', 'calendar', 'map-pin', 'shield', 'search', 'link', 'lightbulb', 'bell', 'cloud', 'sun', 'moon', 'download', 'send', 'house', 'wrench', 'palette', 'pencil', 'trophy'];
  let cur1 = cur0 || 'i-star';
  const paint = () => {
    const q = inp.value.trim().toLowerCase().replace(/\s+/g, '-'), list = (q ? all.filter(n => n.includes(q)) : pop.filter(n => LUCIDE[n])).slice(0, 48);
    grid.replaceChildren(...list.map(n => { luSym(n); const b = mk('button', 'tbip-b'); b.type = 'button'; b.title = n; b.setAttribute('aria-pressed', cur1 === 'i-' + n); b.append(svg('i-' + n)); b.addEventListener('click', () => { cur1 = 'i-' + n; onPick(cur1); paint(); }); return b; }));
    if (!list.length) { const p = mk('p', 'tb-none'); p.textContent = 'No icon matches “' + inp.value + '”.'; grid.append(p); }
  };
  inp.addEventListener('input', paint); paint(); w.append(inp, grid); return w;
}
function tbCustomForm(c, done) {
  const f = mk('form', 'tbf'), edit = !!c; c = c ? { ...c } : { id: 'c' + Date.now().toString(36), name: '', icon: 'i-star', kind: 'url', value: '', where: 'tab' };
  const field = (label, node, hint) => { const l = mk('label', 'tbf-r'), s = mk('span'); s.textContent = label; l.append(s, node); if (hint) { const h = mk('small'); h.textContent = hint; l.append(h); } return l; };
  const name = mk('input', 'txt'); name.type = 'text'; name.maxLength = 24; name.value = c.name; name.placeholder = 'Button name'; name.required = true;
  const kind = mk('select', 'txt'); [['url', 'Open a website'], ['page', 'Open a District page'], ['js', 'Run a script on the page']].forEach(([v, t]) => { const o = mk('option'); o.value = v; o.textContent = t; kind.append(o); }); kind.value = c.kind;
  const url = mk('input', 'txt'); url.type = 'text'; url.placeholder = 'https://example.com'; url.value = c.kind === 'url' ? c.value : '';
  const where = mk('select', 'txt'); [['tab', 'A new tab'], ['here', 'This tab']].forEach(([v, t]) => { const o = mk('option'); o.value = v; o.textContent = t; where.append(o); }); where.value = c.where || 'tab';
  const page = mk('select', 'txt'); TB_PAGES.forEach(([v, t]) => { const o = mk('option'); o.value = v; o.textContent = t; page.append(o); }); page.value = c.kind === 'page' ? c.value : 'district:games';
  const js = mk('textarea', 'txt'); js.rows = 5; js.spellcheck = false; js.placeholder = "document.body.style.background = 'black';"; js.value = c.kind === 'js' ? c.value : '';
  const rUrl = field('Address', url), rWhere = field('Open it in', where), rPage = field('Page', page), rJs = field('Script', js, 'It runs on the website in the tab you are looking at, like a bookmarklet. Only paste scripts you trust.');
  const sync = () => { rUrl.hidden = rWhere.hidden = kind.value !== 'url'; rPage.hidden = kind.value !== 'page'; rJs.hidden = kind.value !== 'js'; }; kind.addEventListener('change', sync); sync();
  const msg = mk('p', 'tbf-msg'); msg.setAttribute('role', 'status');
  const ok = mk('button', 'cta sm'), no = mk('button', 'btn sm'), act = mk('div', 'tbf-act'); ok.type = 'submit'; ok.textContent = edit ? 'Save button' : 'Add button'; no.type = 'button'; no.textContent = 'Cancel'; no.addEventListener('click', () => done(false)); act.append(ok, no);
  f.append(field('Name', name), field('Icon', tbIconPicker(c.icon, v => { c.icon = v; })), field('What it does', kind), rUrl, rWhere, rPage, rJs, msg, act);
  f.addEventListener('submit', e => {
    e.preventDefault(); const nm = name.value.trim(); if (!nm) { msg.textContent = 'Give the button a name.'; return; }
    c.name = nm; c.kind = kind.value;
    if (c.kind === 'url') { const u = normUrl(url.value.trim()); if (!u) { msg.textContent = 'That doesn’t look like a web address.'; return; } c.value = u; c.where = where.value; }
    else if (c.kind === 'page') c.value = page.value;
    else { c.value = js.value.trim(); if (!c.value) { msg.textContent = 'Type the script to run.'; return; } if (c.value.length > 20000) { msg.textContent = 'That script is too long (20,000 letters max).'; return; } }
    const i = tb.custom.findIndex(x => x.id === c.id);
    if (i >= 0) tb.custom[i] = c; else { if (tb.custom.length >= TB_MAX) { msg.textContent = 'You can make up to ' + TB_MAX + ' buttons.'; return; } tb.custom.push(c); }
    tbSave(); done(true);
  });
  return f;
}
function toolbarCards() {
  const wrap = mk('div', 'tbs');
  const paint = () => {
    wrap.replaceChildren();
    /* built-in buttons */
    const c1 = mk('div', 'card'), h1 = mk('h3'), p1 = mk('p'); h1.textContent = 'Buttons that are already there'; p1.textContent = 'Switch off the ones you never use. The back button and the menu always stay.'; c1.append(h1, p1);
    const g1 = mk('div', 'tbs-g'); TB_BUILT.forEach(x => {
      luSym(x.icon.replace(/^i-/, '')); const r = mk('div', 'tbs-r'), ic = mk('span', 'tbs-ic'), nm = mk('b'); ic.append(svg(x.icon)); nm.textContent = x.name; r.append(ic, nm, toggleNode(tbShown(x.id), v => { tb.hide = v ? tb.hide.filter(i => i !== x.id) : [...new Set([...tb.hide, x.id])]; tbSave(); }, x.name)); g1.append(r);
    }); c1.append(g1);
    /* extras */
    const c2 = mk('div', 'card'), h2 = mk('h3'), p2 = mk('p'); h2.textContent = 'More buttons you can add'; p2.textContent = 'These start off. Turn on the ones you want. They appear to the right of the address bar.'; c2.append(h2, p2);
    const g2 = mk('div', 'tbs-g'); TB_EXTRA.forEach(x => {
      luSym(x.icon.replace(/^i-/, '')); const r = mk('div', 'tbs-r'), ic = mk('span', 'tbs-ic'), tx = mk('div', 'tbs-t'), nm = mk('b'), ds = mk('small'); ic.append(svg(x.icon)); nm.textContent = x.name; ds.textContent = x.desc; tx.append(nm, ds);
      r.append(ic, tx, toggleNode(tb.on.includes(x.id), v => { tb.on = v ? [...new Set([...tb.on, x.id])] : tb.on.filter(i => i !== x.id); tbSave(); }, x.name)); g2.append(r);
    }); c2.append(g2);
    /* yours */
    const c3 = mk('div', 'card'), h3 = mk('h3'), p3 = mk('p'); h3.textContent = 'Your own buttons'; p3.textContent = 'Make a button that opens a website, opens a District page, or runs a short script on the page you are on.'; c3.append(h3, p3);
    const list = mk('div', 'tbs-c');
    const ids = [...tb.on, ...tb.custom.map(c => c.id)].sort((a, b) => { const ia = tb.order.indexOf(a), ib = tb.order.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
    const move = (id, d) => { const o = ids.slice(), i = o.indexOf(id), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; tb.order = o; tbSave(); paint(); };
    tb.custom.forEach(c => {
      const nm0 = (c.icon || 'i-star').replace(/^i-/, ''); luSym(nm0); const r = mk('div', 'tbs-r'), ic = mk('span', 'tbs-ic'), tx = mk('div', 'tbs-t'), nm = mk('b'), ds = mk('small'), act = mk('div', 'tbs-a');
      ic.append(svg('i-' + nm0)); nm.textContent = c.name; ds.textContent = c.kind === 'url' ? c.value : c.kind === 'page' ? 'Opens ' + ((INTERNALS[c.value] || [c.value])[0]) : 'Runs a script'; tx.append(nm, ds);
      act.append(btn('Edit', () => { c3.replaceChildren(h3, p3, tbCustomForm(c, ok => { if (ok) tbSave(); paint(); })); }), btn('Up', () => move(c.id, -1)), btn('Down', () => move(c.id, 1)), btn('Delete', () => { tb.custom = tb.custom.filter(x => x.id !== c.id); tb.order = tb.order.filter(i => i !== c.id); tbSave(); paint(); }, true));
      r.append(ic, tx, act); list.append(r);
    });
    if (!tb.custom.length) { const e = mk('p', 'tb-none'); e.textContent = 'No buttons of your own yet.'; list.append(e); }
    const add = mk('button', 'cta sm'); add.type = 'button'; add.textContent = 'Add a button'; add.disabled = tb.custom.length >= TB_MAX;
    add.addEventListener('click', () => { c3.replaceChildren(h3, p3, tbCustomForm(null, ok => { paint(); })); });
    c3.append(list, add);
    const rs = mk('div', 'card'), rh = mk('h3'), rp = mk('p'); rh.textContent = 'Start over'; rp.textContent = 'Show every built-in button again, switch the extras off and delete the buttons you made.'; rs.append(rh, rp, btn('Reset toolbar', () => { tb = { hide: [], on: [], custom: [], order: [] }; tbSave(); paint(); toast('Toolbar reset.'); }, true));
    wrap.append(c1, c2, c3, rs);
  };
  paint(); return wrap;
}

tbRender();
