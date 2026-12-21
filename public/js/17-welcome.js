/* The start-up and tutorial screen.
   Shown the first time District opens, and any time from Settings, Advanced, Welcome Tour.
   You choose how District looks and which features are on, then take a short tour.
   Every choice is applied straight away, and the preview on the Look step shows it as you go. */
const WL_KEY = 'district.onboarded';
let wlEl = null;

function openWelcome(fromStart) {
  if (wlEl) return;
  ['sparkles', 'palette', 'toggle-right', 'panel-top', 'shield', 'map', 'rocket', 'check', 'arrow-right', 'arrow-left', 'x', 'keyboard', 'puzzle', 'gamepad-2', 'music', 'layout-grid', 'search', 'bookmark', 'clock', 'wand-sparkles', 'settings', 'book-open', 'play'].forEach(luSym);
  const all = SCHEMA_ALL(), def = k => all.find(r => r.k === k), labelOf = k => ((def(k) && def(k).o.find(x => x[0] === String(getv(k)))) || [0, ''])[1].replace(/ \(default\)$/, '');
  const root = mk('div', 'wl'), shell = mk('div', 'wl-shell'), side = mk('aside', 'wl-side'), main = mk('section', 'wl-main'), body = mk('div', 'wl-body'), foot = mk('footer', 'wl-foot');
  const back = mk('button', 'btn'), next = mk('button', 'cta'), skip = mk('button', 'wl-skip'), count = mk('span', 'wl-count'), prog = mk('div', 'wl-prog'), fill = mk('i');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Welcome to District');
  back.type = next.type = skip.type = 'button'; skip.textContent = fromStart ? 'Skip for now' : 'Close';

  /* pieces the steps are made from */
  const head = (ic, t, d) => { const h = mk('div', 'wl-h'), i = mk('span', 'wl-hi'), x = mk('div'), a = mk('h2'), b = mk('p'); i.append(svg(ic)); a.textContent = t; b.textContent = d; x.append(a, b); h.append(i, x); return h; };
  const group = (label, node, hint) => { const g = mk('div', 'wl-g'), l = mk('div', 'wl-gl'); l.textContent = label; g.append(l, node); if (hint) { const p = mk('p', 'wl-gh'); p.textContent = hint; g.append(p); } return g; };
  const chips = key => { /* one button per choice, for short lists */
    const r = def(key), w = mk('div', 'wl-chips'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', r.t);
    r.o.forEach(([v, l]) => { const b = mk('button', 'wl-chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; b.textContent = l.replace(/ \(default\)$/, ''); b.setAttribute('aria-checked', String(getv(key)) === v); b.addEventListener('click', () => { setv(key, v); w.querySelectorAll('.wl-chip').forEach(x => x.setAttribute('aria-checked', x === b)); pvPaint(); }); w.append(b); });
    return w;
  };
  const swatches = () => {
    const r = def('theme'), w = mk('div', 'wl-sw'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', 'Color');
    r.o.forEach(([v, l]) => {
      const b = mk('button', 'wl-swb'), dot = mk('span', 'wl-dot'), nm = mk('span'), c = THEMES[v] || THEMES.gray; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(getv('theme')) === v);
      dot.style.background = 'linear-gradient(135deg,' + c[1] + ',' + c[2] + ')'; dot.style.setProperty('--ring', c[0]); dot.append(svg('i-check')); nm.textContent = l.replace(/ \(default\)$/, ''); b.append(dot, nm);
      b.addEventListener('click', () => { setv('theme', v); w.querySelectorAll('.wl-swb').forEach(x => x.setAttribute('aria-checked', x === b)); pvPaint(); }); w.append(b);
    });
    return w;
  };
  const dd = key => { const r = def(key), w = dropdown({ k: key, t: r.t, o: r.o, cls: 'dd-full', onPick: v => { setv(key, v); pvPaint(); } }); w.paint(String(getv(key))); return w; };
  /* a settings option as a card: a switch you can also click the card to flip, or a menu */
  const opt = key => {
    const r = def(key), c = mk('div', 'wl-opt'), t = mk('div', 'wl-ot'), a = mk('b'), b = mk('span'), ctrl = ctl(r);
    c.dataset.k = key; a.textContent = r.t; b.textContent = r.d; t.append(a, b); c.append(t, mk('div', 'wl-oc'));
    c.lastChild.append(ctrl);
    if (r.type === 'toggle') { c.classList.add('tap'); c.addEventListener('click', e => { if (e.target.closest('.tg')) return; const i = c.querySelector('input'); if (i) i.click(); }); }
    if (r.type === 'select' || r.type === 'name' || r.type === 'text') c.classList.add('wide');
    return c;
  };
  const optGrid = keys => { const g = mk('div', 'wl-opts'); keys.map(opt).forEach(n => g.append(n)); return g; };
  const tbCard = x => { const c = mk('div', 'wl-opt tap'), ic = mk('span', 'wl-oi'), t = mk('div', 'wl-ot'), a = mk('b'), b = mk('span'), sw = toggleNode(tb.on.includes(x.id), v => { tb.on = v ? [...new Set([...tb.on, x.id])] : tb.on.filter(i => i !== x.id); tbSave(); }, x.name); luSym(x.icon.replace(/^i-/, '')); ic.append(svg(x.icon)); a.textContent = x.name; b.textContent = x.desc; t.append(a, b); const oc = mk('div', 'wl-oc'); oc.append(sw); c.append(ic, t, oc); c.addEventListener('click', e => { if (e.target.closest('.tg')) return; const i = c.querySelector('input'); if (i) i.click(); }); return c; };
  const tour = (ic, t, d) => { const c = mk('div', 'wl-tour'), i = mk('span', 'wl-ti'), x = mk('div'), a = mk('b'), b = mk('p'); i.append(svg(ic)); a.textContent = t; b.textContent = d; x.append(a, b); c.append(i, x); return c; };

  /* the live preview on the Look step */
  let pv = null;
  const pvPaint = () => {
    if (!pv) return; const r = { sharp: '6px', default: '14px', soft: '26px' };
    pv.dataset.bg = prefs.bg; pv.dataset.wm = prefs.wmStyle || 'gradient'; pv.style.setProperty('--pvr', r[prefs.corner] || r.default); pv.classList.toggle('nocrown', prefs.crown === false);
  };
  const preview = () => {
    pv = mk('div', 'wl-pv'); pv.setAttribute('aria-hidden', 'true'); luSym('crown');
    const bar = mk('div', 'wl-pvb'), cr = svg('s-crown'), nm = mk('div', 'wl-pvn'), q = mk('div', 'wl-pvq'), tl = mk('div', 'wl-pvt');
    [0, 1, 2].forEach(() => bar.append(mk('i'))); cr.setAttribute('class', 'i s wl-pvc'); nm.textContent = CONFIG.name;
    q.append(svg('i-search'), Object.assign(mk('span'), { textContent: 'Search or type a web address' }));
    ['gamepad-2', 'music', 'puzzle', 'bookmark'].forEach(n => { luSym(n); const t = mk('span', 'wl-pvi'); t.append(svg('i-' + n)); tl.append(t); });
    pv.append(bar, cr, nm, q, tl); pvPaint(); const wrap = mk('div', 'wl-pvw'); wrap.append(pv); return wrap;
  };

  const steps = [
    { name: 'Welcome', sub: 'A minute to set up', icon: 'i-sparkles', build: () => {
      const h = mk('div', 'wl-hero'), g = mk('div', 'wl-logo'), t = mk('h1'), p = mk('p'), ft = mk('div', 'wl-feats');
      g.append(svg('s-crown')); t.textContent = 'Welcome to ' + CONFIG.name; p.textContent = 'One tab for search, games, music, video and AI. Take a minute to make it yours. You can change every choice later in Settings.';
      [['i-palette', 'Make it yours', 'Pick a color, a background and how round things are.'], ['i-toggle-right', 'Choose features', 'Keep what you use. Hide what you don’t.'], ['i-map', 'See where things are', 'A short tour of the toolbar, tabs and shortcuts.']].forEach(([ic, a, b]) => {
        const c = mk('div', 'wl-f'), i = mk('span', 'wl-fi'), x = mk('div'), s = mk('b'), d = mk('span'); i.append(svg(ic)); s.textContent = a; d.textContent = b; x.append(s, d); c.append(i, x); ft.append(c);
      });
      const tm = mk('p', 'wl-time'); tm.append(svg('i-clock'), 'Takes about a minute'); h.append(g, t, p, ft, tm); return [h];
    } },
    { name: 'Look', sub: 'Colors and style', icon: 'i-palette', build: () => [
      head('i-palette', 'How should it look?', 'The preview changes as you pick.'), preview(),
      group('Color', swatches()), group('Background', chips('bg')),
      group('Corners', chips('corner')), group('Name style', chips('wmStyle')),
      group('Font', dd('font')), group('Text size', chips('textSize'))
    ] },
    { name: 'Features', sub: 'What to show', icon: 'i-toggle-right', build: () => [
      head('i-toggle-right', 'Which features do you want?', 'Switch off what you won’t use. You can turn anything back on in Settings.'),
      optGrid(['engine', 'tabsBar', 'shortcuts', 'quickBar', 'aiModeBtn', 'splashOn', 'voiceBtn', 'noBm', 'userName'])
    ] },
    { name: 'Toolbar', sub: 'Extra buttons', icon: 'i-panel-top', build: () => {
      const g = mk('div', 'wl-opts'); TB_EXTRA.filter(x => !x.id.startsWith('go-')).forEach(x => g.append(tbCard(x)));
      const n = mk('p', 'wl-note'); n.textContent = 'You can also make your own buttons, and hide the ones that are already there, in Settings under Toolbar.';
      return [head('i-panel-top', 'Add buttons to the toolbar', 'These sit near the menu button, on the right.'), g, n];
    } },
    { name: 'Privacy', sub: 'Safety and disguise', icon: 'i-shield', build: () => [
      head('i-shield', 'Privacy and safety', 'Websites open through a private tunnel. These choices are about who sees what on your screen.'),
      optGrid(['incognito', 'panic', 'closePrev', 'serverChecks', 'proxyEngine', 'siteTitle'])
    ] },
    { name: 'Tour', sub: 'Where things are', icon: 'i-map', build: () => {
      const g = mk('div', 'wl-tours');
      g.append(
        tour('i-search', 'The address bar', 'Type a search or a web address. Press / from anywhere to jump to it, or Ctrl+K to open the command palette and find any tab, page, setting or game. The button on its left picks the search engine, and the microphone on its right lets you search by voice.'),
        tour('i-layout-grid', 'Tabs and the side bar', 'Open up to 20 tabs. The side bar on the left opens Home, Games, Music, YouTube and AI.'),
        tour('i-gamepad-2', 'Games, Music and YouTube', 'Play thousands of games, listen to anything, and watch videos, all inside District.'),
        tour('i-puzzle', 'Extensions', 'The puzzle button next to the menu opens your extensions. Add real Chrome extensions from the Extensions page.'),
        tour('i-keyboard', 'Shortcuts', 'Alt+T opens a tab, Alt+W closes one, and Alt+Shift+T brings it back. The Docs page lists them all.'),
        tour('i-music', 'Soundboard', 'Tap a pad to play a sound, or add clips of your own. It is under the search bar on the home page.')
      );
      return [head('i-map', 'A quick tour', 'Here’s where things are.'), g];
    } },
    { name: 'Ready', sub: 'All set', icon: 'i-check', build: () => {
      const h = mk('div', 'wl-hero'), g = mk('div', 'wl-logo ok'), t = mk('h1'), p = mk('p'), sm = mk('div', 'wl-sum'), acts = mk('div', 'wl-acts'), docs = mk('button', 'btn'), st = mk('button', 'btn');
      g.append(svg('i-check')); t.textContent = 'You’re all set'; p.textContent = 'District is ready. Everything you picked is saved on this device, and you can run this tour again from Settings, under Advanced.';
      [['Color', labelOf('theme')], ['Background', labelOf('bg')], ['Corners', labelOf('corner')], ['Search engine', labelOf('engine')], ['Tabs bar', prefs.tabsBar ? 'On' : 'Off'], ['Toolbar buttons added', String(tb.on.length)]].forEach(([k, v]) => {
        const c = mk('div', 'wl-sc'), a = mk('span'), b = mk('b'); a.textContent = k; b.textContent = v || '—'; c.append(a, b); sm.append(c);
      });
      docs.type = st.type = 'button'; docs.append(svg('i-book-open'), 'Read the docs'); st.append(svg('i-settings'), 'Open Settings');
      docs.addEventListener('click', () => { finish(); openInternal(DOCS_URL); }); st.addEventListener('click', () => { finish(); openInternal(INTERNAL); });
      acts.append(docs, st); h.append(g, t, p, sm, acts); return [h];
    } }
  ];
  let i = 0, dir = 1;
  const finish = () => { store.set(WL_KEY, { at: Date.now(), v: 1 }); root.classList.add('out'); setTimeout(() => { root.remove(); wlEl = null; }, 220); document.removeEventListener('keydown', onKey, true); };

  /* the step list on the left */
  const brand = mk('div', 'wl-brand'), bl = mk('span', 'wl-bl'), bn = mk('b'), list = mk('ol', 'wl-steps');
  bl.append(svg('s-crown')); bn.textContent = CONFIG.name; brand.append(bl, bn);
  const items = steps.map((s, j) => {
    const li = mk('li'), b = mk('button', 'wl-st'), n = mk('span', 'wl-sn'), t = mk('span', 'wl-stx'), a = mk('b'), c = mk('small');
    b.type = 'button'; a.textContent = s.name; c.textContent = s.sub; t.append(a, c); b.append(n, t); li.append(b); list.append(li);
    b.addEventListener('click', () => { if (j !== i) { dir = j > i ? 1 : -1; i = j; paint(); } }); return { li, b, n };
  });
  const sideFoot = mk('div', 'wl-sf'); sideFoot.append(skip);
  side.append(brand, list, sideFoot);

  const paint = () => {
    const s = steps[i]; pv = null; body.replaceChildren(...s.build()); syncSettings(); body.scrollTop = 0;
    body.className = 'wl-body' + (i === 0 || i === steps.length - 1 ? ' wl-center' : ''); body.dataset.dir = dir > 0 ? 'f' : 'b'; void body.offsetWidth; body.classList.add('in');
    items.forEach((x, j) => { x.li.className = j === i ? 'on' : j < i ? 'done' : ''; x.b.setAttribute('aria-current', j === i ? 'step' : 'false'); x.n.replaceChildren(...(j < i ? [svg('i-check')] : [document.createTextNode(String(j + 1))])); });
    fill.style.width = (i / (steps.length - 1) * 100) + '%'; count.textContent = 'Step ' + (i + 1) + ' of ' + steps.length;
    back.hidden = i === 0; back.replaceChildren(svg('i-arrow-left'), 'Back');
    next.replaceChildren(...(i === 0 ? ['Let’s go', svg('i-arrow-right')] : i === steps.length - 1 ? ['Start browsing', svg('i-rocket')] : ['Next', svg('i-arrow-right')]));
    skip.hidden = i === steps.length - 1; root.dataset.step = s.name;
  };
  back.addEventListener('click', () => { if (i > 0) { dir = -1; i--; paint(); } });
  next.addEventListener('click', () => { if (i < steps.length - 1) { dir = 1; i++; paint(); } else finish(); });
  skip.addEventListener('click', finish);
  const onKey = e => {
    if (e.target.closest && e.target.closest('.dd')) return;
    if (document.querySelector('.dlg')) return;
    if (e.key === 'Escape') { e.stopPropagation(); finish(); }
    else if (e.key === 'ArrowRight' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) next.click();
    else if (e.key === 'ArrowLeft' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && i > 0) back.click();
    else if (e.key === 'Tab') { const f = [...root.querySelectorAll('button:not([hidden]):not([disabled]),input:not([type=hidden]),a[href]')].filter(n => n.offsetParent); if (!f.length) return; const a = f.indexOf(document.activeElement); if (e.shiftKey && a <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  };
  document.addEventListener('keydown', onKey, true);
  const top = mk('div', 'wl-bar'); prog.append(fill); top.append(count, prog);
  foot.append(back, next); main.append(top, body, foot); shell.append(side, main);
  root.append(shell); document.body.append(root); wlEl = root;
  paint(); next.focus({ preventScroll: true });
}
/* every setting row District knows about, so the screen can pick the ones it wants by name */
const SCHEMA_ALL = () => Object.values(SCHEMA).flat();
const wlBoot = () => { if (!store.get(WL_KEY, null) && !IN_CLOAK) setTimeout(() => openWelcome(true), 350); };
