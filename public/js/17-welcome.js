/* The start-up and tutorial screen.
   Shown the first time District opens, and any time from Settings, Advanced, Welcome Tour.
   You choose how District looks and which features are on, then take a short tour.
   Every choice is applied straight away, so you can see it behind the screen as you go. */
const WL_KEY = 'district.onboarded';
let wlEl = null;

function openWelcome(fromStart) {
  if (wlEl) return;
  ['sparkles', 'palette', 'toggle-right', 'panel-top', 'shield', 'map', 'rocket', 'check', 'arrow-right', 'arrow-left', 'x', 'keyboard', 'puzzle', 'gamepad-2', 'music', 'layout-grid', 'search', 'bookmark'].forEach(luSym);
  const root = mk('div', 'wl'), card = mk('div', 'wl-card'), top = mk('div', 'wl-top'), dots = mk('div', 'wl-dots'), skip = mk('button', 'wl-skip'), body = mk('div', 'wl-body'), foot = mk('div', 'wl-foot'), back = mk('button', 'btn'), next = mk('button', 'cta');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Welcome to District');
  skip.type = back.type = next.type = 'button'; skip.textContent = fromStart ? 'Skip for now' : 'Close';
  const rowsOf = keys => keys.map(k => SCHEMA_ALL().find(r => r.k === k)).filter(Boolean).map(r => row(r.t, r.d, ctl(r)));
  const head = (ic, t, d) => { const h = mk('div', 'wl-h'), i = mk('span', 'wl-hi'), x = mk('div'), a = mk('h2'), b = mk('p'); i.append(svg(ic)); a.textContent = t; b.textContent = d; x.append(a, b); h.append(i, x); return h; };
  const tbRow = x => { const r = mk('div', 'tbs-r'), ic = mk('span', 'tbs-ic'), tx = mk('div', 'tbs-t'), b = mk('b'), s = mk('small'); ic.append(svg(x.icon)); b.textContent = x.name; s.textContent = x.desc; tx.append(b, s); r.append(ic, tx, toggleNode(tb.on.includes(x.id), v => { tb.on = v ? [...new Set([...tb.on, x.id])] : tb.on.filter(i => i !== x.id); tbSave(); }, x.name)); return r; };
  const tour = (ic, t, d) => { const c = mk('div', 'wl-tour'), i = mk('span', 'wl-ti'), x = mk('div'), a = mk('b'), b = mk('p'); i.append(svg(ic)); a.textContent = t; b.textContent = d; x.append(a, b); c.append(i, x); return c; };
  const steps = [
    { name: 'Welcome', build: () => {
      const h = mk('div', 'wl-hero'), g = mk('div', 'wl-logo'), t = mk('h1'), p = mk('p'), pts = mk('ul', 'wl-pts');
      g.append(svg('s-crown')); t.textContent = 'Welcome to ' + CONFIG.name; p.textContent = 'A start page that works like a small browser. Take a minute to make it yours. You can change every choice later in Settings.';
      [['i-palette', 'Pick how it looks'], ['i-toggle-right', 'Choose the features you want'], ['i-map', 'Take a short tour']].forEach(([ic, tx]) => { const li = mk('li'); li.append(svg(ic), tx); pts.append(li); });
      h.append(g, t, p, pts); return [h];
    } },
    { name: 'Look', build: () => [head('i-palette', 'How should it look?', 'Changes show up behind this window right away.'), ...rowsOf(['theme', 'bg', 'font', 'corner', 'textSize', 'wmStyle'])] },
    { name: 'Features', build: () => [head('i-toggle-right', 'Which features do you want?', 'Switch off what you won’t use. You can turn anything back on in Settings.'), ...rowsOf(['engine', 'tabsBar', 'shortcuts', 'quickBar', 'aiModeBtn', 'splashOn', 'userName', 'noBm'])] },
    { name: 'Toolbar', build: () => {
      const g = mk('div', 'tbs-c'); TB_EXTRA.filter(x => !x.id.startsWith('go-')).forEach(x => g.append(tbRow(x)));
      const n = mk('p', 'wl-note'); n.textContent = 'You can also make your own buttons, and hide the ones that are already there, in Settings under Toolbar.';
      return [head('i-panel-top', 'Add buttons to the toolbar', 'These sit to the right of the address bar.'), g, n];
    } },
    { name: 'Privacy', build: () => [head('i-shield', 'Privacy and safety', 'Websites open through a private tunnel. These choices are about who sees what on your screen.'), ...rowsOf(['proxyEngine', 'incognito', 'siteTitle', 'panic', 'closePrev', 'serverChecks'])] },
    { name: 'Tour', build: () => [head('i-map', 'A quick tour', 'Here’s where things are.'),
      tour('i-search', 'The address bar', 'Type a search or a web address. Press / or Ctrl+K from anywhere to jump to it. The button on its left picks the search engine.'),
      tour('i-layout-grid', 'Tabs and the side bar', 'Open up to 20 tabs. The side bar on the left opens Home, Games, Music, YouTube and AI.'),
      tour('i-gamepad-2', 'Games, Music and YouTube', 'Play thousands of games, listen to anything, and watch videos, all inside District.'),
      tour('i-puzzle', 'Extensions', 'The puzzle button on the toolbar opens your extensions. Add real Chrome extensions from the Extensions page.'),
      tour('i-keyboard', 'Shortcuts', 'Alt+T opens a tab, Alt+W closes one, and Alt+Shift+T brings it back. The Docs page lists them all.')] },
    { name: 'Done', build: () => {
      const h = mk('div', 'wl-hero'), g = mk('div', 'wl-logo ok'), t = mk('h1'), p = mk('p'), acts = mk('div', 'wl-acts'), docs = mk('button', 'btn'), st = mk('button', 'btn');
      g.append(svg('i-check')); t.textContent = 'You’re all set'; p.textContent = 'District is ready. Everything you picked is saved on this device, and you can run this tour again from Settings, under Advanced.';
      docs.type = st.type = 'button'; docs.append(svg('i-bookmark'), 'Read the docs'); st.append(svg('i-sparkles'), 'Open Settings');
      docs.addEventListener('click', () => { finish(); openInternal(DOCS_URL); }); st.addEventListener('click', () => { finish(); openInternal(INTERNAL); });
      acts.append(docs, st); h.append(g, t, p, acts); return [h];
    } }
  ];
  let i = 0;
  const finish = () => { store.set(WL_KEY, { at: Date.now(), v: 1 }); root.classList.add('out'); setTimeout(() => { root.remove(); wlEl = null; }, 180); document.removeEventListener('keydown', onKey, true); };
  const paint = () => {
    const s = steps[i]; body.replaceChildren(...s.build()); syncSettings(); body.scrollTop = 0; body.classList.toggle('wl-center', i === 0 || i === steps.length - 1);
    dots.replaceChildren(...steps.map((x, j) => { const d = mk('i'); if (j === i) d.className = 'on'; else if (j < i) d.className = 'done'; d.title = x.name; return d; }));
    back.hidden = i === 0; back.replaceChildren(svg('i-arrow-left'), 'Back');
    next.replaceChildren(...(i === 0 ? ['Let’s go', svg('i-arrow-right')] : i === steps.length - 1 ? ['Start browsing', svg('i-rocket')] : ['Next', svg('i-arrow-right')]));
    skip.hidden = i === steps.length - 1; root.dataset.step = s.name;
  };
  back.addEventListener('click', () => { if (i > 0) { i--; paint(); } });
  next.addEventListener('click', () => { if (i < steps.length - 1) { i++; paint(); } else finish(); });
  skip.addEventListener('click', finish);
  const onKey = e => { if (e.target.closest && e.target.closest('.dd')) return; if (e.key === 'Escape') { e.stopPropagation(); finish(); } else if (e.key === 'ArrowRight' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) next.click(); else if (e.key === 'ArrowLeft' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) back.click(); };
  document.addEventListener('keydown', onKey, true);
  top.append(dots, skip); foot.append(back, next); card.append(top, body, foot); root.append(card); document.body.append(root); wlEl = root;
  paint(); next.focus({ preventScroll: true });
}
/* every setting row District knows about, so the screen can pick the ones it wants by name */
const SCHEMA_ALL = () => Object.values(SCHEMA).flat();
const wlBoot = () => { if (!store.get(WL_KEY, null) && !IN_CLOAK) setTimeout(() => openWelcome(true), 350); };
