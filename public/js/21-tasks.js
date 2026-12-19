/* Task Manager: every open tab, what is running in the background, and a few totals.
   A web page can't see how much memory each tab uses, so each tab shows what it can measure instead:
   the elements on the page and the data it has loaded. */
const TM_ENGINES = { scramjet: 'Scramjet', ultraviolet: 'Ultraviolet', rammerhead: 'Rammerhead' };
const tmBorn = Date.now();
function tmDur(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + 's'; const m = Math.floor(s / 60); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h + ' h ' + (m % 60) + ' min';
}
function tmBytes(n) {
  if (!(n >= 0)) return '—'; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'; return (n / 1073741824).toFixed(1) + ' GB';
}
function tmKind(t) {
  const e = t.entries[t.i];
  if (!e.url) return { k: 'New tab', ic: 's-home', eng: '' };
  if (isInternal(e.url)) return { k: 'District page', ic: tabIcon(e), eng: '' };
  const m = t.frame && /^px:([a-z]+):/.exec(t.frame.dataset.u || '');
  return { k: 'Website', ic: tabIcon(e), eng: m ? TM_ENGINES[m[1]] || m[1] : (t.frame ? 'Direct' : '') };
}
function tmProbe(t) {
  if (!t.frame) return null;
  try {
    const w = t.frame.contentWindow, d = w && w.document; if (!d || !d.documentElement || d.URL === 'about:blank') return null;
    let bytes = 0, reqs = 0;
    try { const es = w.performance.getEntriesByType('resource'); reqs = es.length; es.forEach(x => { bytes += x.encodedBodySize || x.transferSize || 0; }); } catch { /* not readable */ }
    return { nodes: d.getElementsByTagName('*').length, bytes, reqs };
  } catch { return null; }
}
function tmSleep(t) {
  if (t === cur || (split && split.includes(t))) { toast('That tab is on screen. Switch to another tab first.'); return; }
  if (!t.frame) return;
  t.frame.remove(); t.frame = null; t.loading = false; t.asleep = true; Ach.track('tabSleep');
}
function tmEnd(t) { closeTab(t); Ach.track('tabEnd'); }

function buildTasks(root) {
  luSym('activity'); luSym('moon'); luSym('x'); luSym('music'); luSym('cpu'); luSym('puzzle'); luSym('server'); luSym('hard-drive'); luSym('clock'); luSym('layers'); luSym('volume-2');
  const app = mk('div', 'tm'), head = mk('header', 'tm-head'), hd = mk('div'), h1 = mk('h1'), lead = mk('p'), tools = mk('div', 'tm-tools'), tiles = mk('div', 'tm-tiles');
  h1.textContent = 'Task Manager'; lead.textContent = 'See what is open and what is running. End a tab, or put one to sleep to free what it was using.'; hd.append(h1, lead);
  const auto = chk('Update live', true, v => { live = v; }), now = btn('Refresh', () => refresh());
  tools.append(auto, now); head.append(hd, tools);
  const secTabs = mk('section', 'tm-sec'), tabsH = mk('h2'), tbl = mk('table', 'tm-tbl'), thead = mk('thead'), tbody = mk('tbody');
  tabsH.textContent = 'Tabs';
  const cols = [['name', 'Tab'], ['type', 'Type'], ['weight', 'Page weight'], ['data', 'Data loaded'], ['open', 'Open for'], ['idle', 'Last used'], ['', '']];
  let sortK = '', sortD = 1, live = true;
  const tr = mk('tr'); cols.forEach(([k, l]) => { const th = mk('th'); if (k) { const b = mk('button'); b.type = 'button'; b.textContent = l; b.addEventListener('click', () => { if (sortK === k) sortD = -sortD; else { sortK = k; sortD = k === 'name' || k === 'type' ? 1 : -1; } refresh(); }); th.append(b); th.dataset.k = k; } tr.append(th); });
  thead.append(tr); tbl.append(thead, tbody);
  const wrap = mk('div', 'tm-wrap'); wrap.append(tbl); secTabs.append(tabsH, wrap);
  const secBg = mk('section', 'tm-sec'), bgH = mk('h2'), bg = mk('div', 'tm-list'); bgH.textContent = 'Running in the background'; secBg.append(bgH, bg);
  const note = mk('p', 'tm-note');
  note.textContent = 'Your browser doesn’t let a web page see how much memory each tab uses. Page weight (the elements on the page) and data loaded (what it has downloaded) are what District can measure, so treat them as a guide. Pages from other sites can only be measured while they are open.';
  app.append(head, tiles, secTabs, secBg, note); root.append(app);

  const tile = (ic, label, value, sub) => { const t = mk('div', 'tm-tile'), i = mk('span', 'tm-ti'), b = mk('div'), l = mk('small'), v = mk('b'), s = mk('span'); i.append(svg(ic)); l.textContent = label; v.textContent = value; s.textContent = sub || ''; b.append(l, v, s); t.append(i, b); return t; };
  let storage = null;
  const readStorage = () => { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { const first = !storage; storage = e; if (first && root.isConnected) refresh(); }).catch(() => {}); };
  const row = (ic, title, sub, ...acts) => { const r = mk('div', 'tm-item'), i = mk('span', 'tm-ri'), t = mk('div'), b = mk('b'), s = mk('small'), a = mk('div', 'tm-ra'); i.append(svg(ic)); b.textContent = title; s.textContent = sub || ''; t.append(b, s); a.append(...acts); r.append(i, t, a); return r; };

  function refresh() {
    const n = Date.now(), mem = performance && performance.memory;
    const sleeping = tabs.filter(t => t.asleep && !t.frame).length;
    const st = DP.status, srv = !st ? 'Checking…' : st.ok ? 'Online' : 'Not running';
    const engines = st && st.ok ? Object.entries(st.engines || {}).filter(([, v]) => v).map(([k]) => TM_ENGINES[k] || k).join(', ') : '';
    tiles.replaceChildren(
      tile('i-layers', 'Open tabs', tabs.length + ' of ' + CONFIG.maxTabs, sleeping ? sleeping + ' asleep' : 'None asleep'),
      tile('i-cpu', 'District memory', mem ? tmBytes(mem.usedJSHeapSize) : 'Not shown', mem ? 'of ' + tmBytes(mem.jsHeapSizeLimit) + ' allowed (this tab’s scripts)' : 'This browser doesn’t share it'),
      tile('i-hard-drive', 'Stored here', storage ? tmBytes(storage.usage) : '…', storage && storage.quota ? 'of ' + tmBytes(storage.quota) + ' available' : 'Saved sounds, models, settings'),
      tile('i-server', 'District server', srv, engines || (st && st.ok === false ? 'Proxy pages need it' : '')),
      tile('i-clock', 'Open for', tmDur(n - tmBorn), 'since this page loaded')
    );
    readStorage();
    /* tab rows */
    const info = tabs.map((t, i) => { const e = t.entries[t.i], kd = tmKind(t), pr = tmProbe(t); return { t, i, name: !e.url ? 'New Tab' : e.label || hostOf(e.url), kd, pr, open: n - (t.born || tmBorn), idle: t === cur || (split && split.includes(t)) ? 0 : n - (t.seen || t.born || tmBorn) }; });
    const val = { name: x => x.name.toLowerCase(), type: x => x.kd.k + x.kd.eng, weight: x => x.pr ? x.pr.nodes : -1, data: x => x.pr ? x.pr.bytes : -1, open: x => x.open, idle: x => x.idle };
    if (sortK) info.sort((a, b) => { const x = val[sortK](a), y = val[sortK](b); return (x > y ? 1 : x < y ? -1 : 0) * sortD; });
    thead.querySelectorAll('th').forEach(th => { const on = th.dataset.k === sortK; th.setAttribute('aria-sort', on ? (sortD > 0 ? 'ascending' : 'descending') : 'none'); });
    tbody.replaceChildren(...info.map(({ t, name, kd, pr, open, idle }) => {
      const r = mk('tr'), c = [mk('td', 'tm-name'), mk('td'), mk('td'), mk('td'), mk('td'), mk('td'), mk('td', 'tm-act')];
      const here = t === cur;
      const nm = mk('button', 'tm-go'); nm.type = 'button'; nm.append(svg(kd.ic)); const sp = mk('span'); sp.textContent = name; nm.append(sp); nm.addEventListener('click', () => { select(t); });
      nm.setAttribute('aria-label', 'Switch to ' + name);
      if (here) { const b = mk('em'); b.textContent = 'Viewing'; nm.append(b); }
      c[0].append(nm);
      c[1].textContent = kd.k + (kd.eng ? ' · ' + kd.eng : '');
      const asleep = t.asleep && !t.frame;
      c[2].textContent = asleep ? 'Asleep' : pr ? pr.nodes.toLocaleString() + ' elements' : kd.k === 'Website' ? '…' : '—';
      c[3].textContent = asleep ? '—' : pr && pr.reqs ? tmBytes(pr.bytes) + ' · ' + pr.reqs + ' files' : '—';
      c[4].textContent = tmDur(open); c[5].textContent = here || (split && split.includes(t)) ? 'Now' : tmDur(idle) + ' ago';
      const sl = btn('Sleep', () => { tmSleep(t); refresh(); }); sl.disabled = !t.frame; sl.title = 'Close the page to free what it uses. It reloads when you open the tab again.';
      const en = btn('End', () => { tmEnd(t); setTimeout(refresh, 260); }); en.title = 'Close this tab. Reopen Closed Tab in the menu brings it back.';
      c[6].append(sl, en); r.append(...c); if (here) r.classList.add('here'); if (asleep) r.classList.add('zz'); return r;
    }));
    /* background items */
    const items = [];
    if (mp.q.length && mp.i >= 0 && mp.q[mp.i]) { const tk = mp.q[mp.i]; items.push(row('i-music', 'Music player', (mp.playing ? 'Playing: ' : 'Paused: ') + (tk.title || 'a song') + (tk.artist ? ' · ' + tk.artist : ''), btn(mp.playing ? 'Pause' : 'Play', () => { mpToggle(); setTimeout(refresh, 150); }))); }
    if (typeof sb !== 'undefined' && sb.voices && sb.voices.size) items.push(row('i-volume-2', 'Soundboard', sb.voices.size + ' sound' + (sb.voices.size === 1 ? '' : 's') + ' playing', btn('Stop', () => { sbStop(); setTimeout(refresh, 150); })));
    if (typeof localPipe !== 'undefined' && localPipe) { const M = aiModels.find(m => m.hf === localKey); items.push(row('i-cpu', 'On-device AI model', (M ? M.name : localKey) + ' is loaded in memory', btn('Unload', () => { try { if (localPipe.dispose) localPipe.dispose(); } catch { /* already gone */ } localPipe = null; localKey = ''; Ach.track('tabEnd'); toast('Model unloaded. It loads again the next time you use it.'); refresh(); }))); }
    if (typeof aiBusy !== 'undefined' && aiBusy) items.push(row('i-sparkles', 'AI reply', 'An answer is being written', btn('Stop', () => { try { aiAbort.abort(); } catch { /* nothing to stop */ } setTimeout(refresh, 150); })));
    const ex = BX.list();
    ex.forEach(x => items.push(row('i-puzzle', x.name || x.id, 'Extension · ' + (x.enabled ? 'On' : 'Off'), btn(x.enabled ? 'Turn off' : 'Turn on', async () => { try { await BX.setEnabled(x.id, !x.enabled); } catch { toast('That didn’t change. Try again.'); } setTimeout(refresh, 250); }))));
    if ('serviceWorker' in navigator) items.push(row('i-server', 'Proxy helper', navigator.serviceWorker.controller ? 'The service worker that opens sites through the proxy is running' : 'Not started yet. It starts the first time you open a website'));
    if (!items.length) { const p = mk('p', 'tm-none'); p.textContent = 'Nothing is running in the background.'; bg.replaceChildren(p); } else bg.replaceChildren(...items);
  }
  const timer = setInterval(() => { if (!root.isConnected) { clearInterval(timer); return; } if (live && root.closest('.pane.show') && !document.hidden) refresh(); }, 2000);
  tasksRefresh = refresh; refresh();
}
let tasksRefresh = null;
APP_PAGES.tasks = { build: buildTasks, show() { if (tasksRefresh) tasksRefresh(); Ach.track('openTasks'); } };

/* menu entry and shortcut (Shift+Esc) */
(function () {
  const m = el.appMenu, before = m.querySelector('[data-act=settings]'); if (!m || !before) return;
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.act = 'tasks'; b.append(svg('i-activity'), 'Task Manager');
  before.before(b);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openInternal('district:tasks'); } });
})();
