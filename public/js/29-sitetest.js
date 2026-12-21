/* Site test. Contact page, Status tab, "Test websites".
   Opens a list of real websites one at a time, in a hidden frame, through each proxy engine, and says which ones worked.
   It only runs when you press the button, only talks to the sites on the list (or the one address you type), and sends
   nothing anywhere else. Nothing it finds is kept after you leave District, except what you copy yourself. */
const SiteTest = (() => {
  const PX = [['scramjet', 'Scramjet'], ['ultraviolet', 'Ultraviolet'], ['dynamo', 'Dynamo']];
  /* a spread of kinds of site, because each kind breaks in a different way: plain pages, search, heavy script apps,
     video and music, games, sign-in pages. Replace with SiteTest.set([...]) to test your own list. */
  const DEFAULT_SITES = [
    ['Simple pages', [['Example', 'https://example.com/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Main_Page'], ['Hacker News', 'https://news.ycombinator.com/']]],
    ['Search', [['DuckDuckGo', 'https://duckduckgo.com/?q=district'], ['Bing', 'https://www.bing.com/search?q=district'], ['Google', 'https://www.google.com/search?q=district']]],
    ['Busy apps', [['Reddit', 'https://www.reddit.com/'], ['GitHub', 'https://github.com/'], ['Twitch', 'https://www.twitch.tv/']]],
    ['Video and music', [['YouTube', 'https://www.youtube.com/'], ['SoundCloud', 'https://soundcloud.com/'], ['Vimeo', 'https://vimeo.com/']]],
    ['Games', [['Poki', 'https://poki.com/'], ['CrazyGames', 'https://www.crazygames.com/'], ['itch.io', 'https://itch.io/games']]],
    ['Sign-in pages', [['GitHub sign in', 'https://github.com/login'], ['Discord', 'https://discord.com/login']]]
  ];
  let sites = DEFAULT_SITES;
  const tm = { load: 25000, settle: 2500, content: 5000 };   // milliseconds; tests make these short
  const BLOCK = /just a moment|checking your browser|verify you are (a )?human|are you a robot|captcha|access denied|attention required|unusual traffic|request blocked|enable javascript and cookies/i;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let running = false, stopFlag = false, last = null;   // last = { at, engines, rows: [{ tier, name, url, res: { engine: {v, note, code, ms} } }] }
  const ui = {};

  /* what is on the page inside the hidden frame */
  const probe = f => {
    try {
      const d = f.contentDocument, w = f.contentWindow; if (!d || !d.body) return { err: true };
      const text = (d.body.innerText || '').trim(), els = d.body.getElementsByTagName('*').length;
      const done = [...d.images].filter(i => i.complete), broken = done.filter(i => !i.naturalWidth).length;
      return { text, els, title: (d.title || '').trim(), imgs: done.length, broken, href: w.location.href, ready: d.readyState, enough: text.length >= 120 || els >= 60 };
    } catch { return { err: true }; }
  };

  /* one site through one engine -> { v: 'ok' | 'part' | 'blocked' | 'fail' | 'skip', note, code, ms } */
  async function testOne(url, engine) {
    const t0 = performance.now(), f = document.createElement('iframe');
    f.title = 'Site test'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:800px;border:0;opacity:0;pointer-events:none';
    document.body.append(f);
    const fin = r => { try { f.remove(); } catch { /* already gone */ } r.ms = Math.round(performance.now() - t0); return r; };
    const fault = (kind, msg) => { const x = Faults.classify(kind, msg); return fin({ v: 'fail', code: x.code, note: x.title }); };
    let loads = 0; f.addEventListener('load', () => { loads++; });
    try {
      try { await DP.load(f, engine, url); }
      catch (e) { const msg = (e && e.message) || 'The proxy could not start.'; return /not installed/i.test(msg) ? fin({ v: 'skip', note: 'Not installed on this server' }) : fault('proxy', msg); }
      const quit = t0 + tm.load;
      const opened = () => { const p = probe(f); return loads > 0 && !p.err && p.ready === 'complete' && p.href !== 'about:blank'; };
      while (!stopFlag && performance.now() < quit && !opened()) await sleep(200);
      if (stopFlag) return fin({ v: 'skip', note: 'Stopped' });
      if (!opened()) return fault('timeout', '');
      await sleep(tm.settle);                                   // let the page's own scripts draw it
      let p = probe(f);
      for (let w = 0; w < tm.content && !stopFlag && !p.err && !p.enough; w += 500) { await sleep(500); p = probe(f); }
      if (stopFlag) return fin({ v: 'skip', note: 'Stopped' });
      if (p.err) return fin({ v: 'part', note: 'Opened, but District can’t look inside the page' });
      const msg = Faults.fromFrame(p.text, p.href); if (msg) return fault('frame', msg);
      if (p.text.length < 1500 && BLOCK.test(p.title + ' ' + p.text.slice(0, 700))) return fin({ v: 'blocked', note: 'The site asked for a human check or turned the request away' });
      if (!p.enough) return fin({ v: 'part', note: 'Opened, but the page is nearly empty' });
      if (p.broken >= 3 && p.broken / Math.max(1, p.imgs) >= 0.5) return fin({ v: 'part', note: 'Opened, but its pictures didn’t load' });
      return fin({ v: 'ok', note: p.els + ' elements, ' + p.imgs + ' pictures' + (p.title ? ', “' + p.title.slice(0, 40) + '”' : '') });
    } catch (e) { return fault('proxy', (e && e.message) || ''); }
  }

  const WORD = { ok: 'Works', part: 'Partly', blocked: 'Blocked', fail: 'Failed', skip: 'Skipped', wait: '–', run: 'Testing…' };
  const ICON = { ok: 'i-circle-check', part: 'i-triangle-alert', blocked: 'i-shield-alert', fail: 'i-circle-x', skip: 'i-minus', run: 'i-refresh-cw' };
  const paintCell = (c, r) => {
    const v = r ? r.v : 'wait'; c.className = 'stx-c ' + v; c.replaceChildren();
    if (ICON[v]) c.append(svg(ICON[v]));
    const s = mk('span'); s.textContent = v === 'fail' && r.code ? r.code : WORD[v]; c.append(s);
    c.title = r && r.note ? r.note + (r.ms ? ' · ' + (r.ms / 1000).toFixed(1) + ' s' : '') : '';
  };

  function engineList(mode) {
    if (mode === 'all') return PX.map(x => x[0]);
    return [DP.pick(prefs.proxyEngine)];
  }
  const nameOf = id => (PX.find(x => x[0] === id) || [id, id])[1];

  async function run(opts) {
    if (running) return last;
    opts = opts || {}; const list = opts.sites || sites, engines = opts.engines || engineList(ui.mode ? ui.mode.value : 'cur');
    running = true; stopFlag = false;
    const rows = []; list.forEach(([tier, items]) => items.forEach(([name, url]) => rows.push({ tier, name, url, res: {} })));
    last = { at: Date.now(), engines, rows, done: false };
    if (ui.root) buildTable(); setBusy(true);
    const total = rows.length * engines.length; let n = 0;
    try { await DP.detect(); } catch { /* each test reports its own error */ }
    outer: for (const row of rows) for (const e of engines) {
      if (stopFlag) break outer;
      n++; progress('Testing ' + n + ' of ' + total + ': ' + row.name + ' on ' + nameOf(e) + '…');
      if (row.cells && row.cells[e]) paintCell(row.cells[e], { v: 'run' });
      const r = await testOne(row.url, e);
      row.res[e] = r; if (row.cells && row.cells[e]) paintCell(row.cells[e], r);
      if (opts.onResult) opts.onResult(row, e, r);
    }
    last.done = !stopFlag; running = false;
    if (ui.root) { setBusy(false); summary(); }
    return last;
  }

  /* which engine opened the most sites, in words */
  function tally() {
    if (!last) return [];
    return last.engines.map(e => {
      const rs = last.rows.map(r => r.res[e]).filter(r => r && r.v !== 'skip');
      return { engine: e, ok: rs.filter(r => r.v === 'ok').length, part: rs.filter(r => r.v === 'part').length, blocked: rs.filter(r => r.v === 'blocked').length, fail: rs.filter(r => r.v === 'fail').length, total: rs.length };
    });
  }
  function report() {
    if (!last) return '';
    const L = ['District site test, ' + new Date(last.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      'Engines: ' + last.engines.join(', ') + ' · Identity: ' + (prefs.identity || 'real') + ' · Ad blocker: ' + (adOn() ? 'on' : 'off') + ' · Performance mode: ' + (Perf.on() ? 'on' : 'off'), ''];
    let tier = '';
    last.rows.forEach(r => {
      if (r.tier !== tier) { tier = r.tier; L.push(tier); }
      L.push('  ' + r.name + ': ' + last.engines.map(e => { const x = r.res[e]; return e + ' ' + (x ? (x.v === 'fail' ? 'FAIL ' + (x.code || '') : x.v.toUpperCase()) + (x.note && x.v !== 'ok' ? ' (' + x.note + ')' : '') : '-'); }).join(' | '));
    });
    L.push(''); tally().forEach(t => L.push(nameOf(t.engine) + ': ' + t.ok + ' of ' + t.total + ' work' + (t.part ? ', ' + t.part + ' partly' : '') + (t.blocked ? ', ' + t.blocked + ' blocked' : '') + (t.fail ? ', ' + t.fail + ' failed' : '')));
    return L.join('\n');
  }

  /* ---------- the panel ---------- */
  function progress(t) { if (ui.prog) ui.prog.textContent = t; }
  function setBusy(b) {
    ui.go.disabled = b; ui.one.disabled = b; ui.addr.disabled = b; ui.stop.hidden = !b; ui.copy.hidden = b || !last || !last.rows.length;
    if (b) ui.sum.hidden = true;
  }
  function buildTable() {
    const t = mk('table', 'stx-table'), th = mk('thead'), tb = mk('tbody'), hr = mk('tr'), first = mk('th'); first.textContent = 'Site'; hr.append(first);
    last.engines.forEach(e => { const h = mk('th'); h.textContent = nameOf(e); hr.append(h); }); th.append(hr);
    let tier = '';
    last.rows.forEach(r => {
      if (r.tier !== tier) { tier = r.tier; const g = mk('tr', 'stx-tier'), c = mk('th'); c.colSpan = last.engines.length + 1; c.textContent = tier; g.append(c); tb.append(g); }
      const tr = mk('tr'), n = mk('th'), a = mk('span', 'stx-name'), h = mk('small'); n.scope = 'row'; a.textContent = r.name; h.textContent = hostOf(r.url); n.append(a); if (h.textContent !== r.name) n.append(h); tr.append(n);
      r.cells = {}; last.engines.forEach(e => { const td = mk('td'), c = mk('span'); paintCell(c, null); td.append(c); tr.append(td); r.cells[e] = c; });
      tb.append(tr);
    });
    t.append(th, tb); t.setAttribute('aria-label', 'Site test results'); ui.table.replaceChildren(t);
  }
  function summary() {
    const ts = tally(); if (!ts.length || !ts[0].total) { ui.sum.hidden = true; return; }
    ui.sum.replaceChildren();
    const h = mk('b'); const bestN = Math.max(...ts.map(t => t.ok)); const best = ts.filter(t => t.ok === bestN);
    h.textContent = ts.length === 1 ? nameOf(ts[0].engine) + ' opened ' + ts[0].ok + ' of ' + ts[0].total + (ts[0].total === 1 ? ' site' : ' sites') + ' properly.' : (best.length === ts.length ? 'All engines did about the same.' : best.map(t => nameOf(t.engine)).join(' and ') + ' did best.');
    ui.sum.append(h);
    ts.forEach(t => { const p = mk('p'); p.textContent = nameOf(t.engine) + ': ' + t.ok + ' of ' + t.total + ' work' + (t.part ? ', ' + t.part + ' partly' : '') + (t.blocked ? ', ' + t.blocked + ' blocked by the site' : '') + (t.fail ? ', ' + t.fail + ' failed' : '') + '.'; ui.sum.append(p); });
    const fails = last.rows.some(r => Object.values(r.res).some(x => x.v === 'fail'));
    if (fails) { const p = mk('p', 'stx-tip'); p.textContent = 'Hover a result for the reason, or look the code up in the Docs under Troubleshooting. “Blocked” means the site itself turned the request away, which District can’t fix.'; ui.sum.append(p); }
    ui.sum.hidden = false; progress(last.done ? 'Done.' : 'Stopped. These are the results so far.');
  }
  function build() {
    if (ui.root) return ui.root;
    ['circle-check', 'triangle-alert', 'shield-alert', 'circle-x', 'minus', 'refresh-cw', 'copy', 'play', 'square'].forEach(luSym);
    const root = mk('section', 'stx'), h = mk('h3'), lead = mk('p', 'stx-lead'), bar = mk('div', 'stx-bar'), one = mk('form', 'stx-one');
    h.textContent = 'Test websites';
    lead.textContent = 'Opens a list of real websites one by one, out of sight, through the proxy and tells you which ones worked. It takes about a minute for one engine. Nothing runs until you press the button.';
    ui.mode = seg([['cur', 'My engine'], ['all', 'All three engines']], 'cur', () => {}, 'Which proxy engines to test');
    ui.go = mk('button', 'cta'); ui.go.type = 'button'; ui.go.append(svg('i-play'), 'Test all sites');
    ui.stop = mk('button', 'btn'); ui.stop.type = 'button'; ui.stop.hidden = true; ui.stop.append(svg('i-square'), 'Stop');
    ui.copy = mk('button', 'btn'); ui.copy.type = 'button'; ui.copy.hidden = true; ui.copy.append(svg('i-copy'), 'Copy results');
    bar.append(ui.mode, ui.go, ui.stop, ui.copy);
    ui.addr = mk('input', 'txt'); ui.addr.type = 'text'; ui.addr.placeholder = 'Or test one address, like example.com'; ui.addr.autocomplete = 'off'; ui.addr.setAttribute('aria-label', 'A website to test');
    ui.one = mk('button', 'btn'); ui.one.type = 'submit'; ui.one.textContent = 'Test this one'; one.append(ui.addr, ui.one);
    ui.prog = mk('p', 'stx-prog'); ui.prog.setAttribute('role', 'status'); ui.prog.setAttribute('aria-live', 'polite');
    ui.sum = mk('div', 'stx-sum'); ui.sum.hidden = true; ui.table = mk('div', 'stx-wrap');
    ui.go.addEventListener('click', () => { run(); });
    ui.stop.addEventListener('click', () => { stopFlag = true; progress('Stopping after this one…'); });
    ui.copy.addEventListener('click', () => copyText(report(), () => toast('Results copied.')));
    one.addEventListener('submit', e => {
      e.preventDefault(); const v = ui.addr.value.trim(); if (!v) { ui.addr.focus(); return; }
      const u = toUrl(v); if (!u) { toast('Type a website address, like example.com.'); ui.addr.focus(); return; }
      run({ sites: [['Your address', [[hostOf(u), u]]]] });
    });
    root.append(h, lead, bar, one, ui.prog, ui.sum, ui.table); ui.root = root; return root;
  }
  return { build, run, report, tally, set: l => { sites = l || DEFAULT_SITES; }, timing: tm, sites: () => sites, last: () => last, running: () => running, stop: () => { stopFlag = true; }, probe };
})();
