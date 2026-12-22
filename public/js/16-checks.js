/* Server checks.
   Each time District opens, it quietly checks in the background that everything it needs has loaded.
   If something is wrong, a small pop-up says what isn't working.
   The same results show on the Contact page, under Status. Switch it off in Settings, Privacy. */
const Checks = (() => {
  const SKIP_KEY = 'district.checks.skip';
  const get = async (url, ms, opt) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 8000);
    try { return await fetch(url, { cache: 'no-store', signal: c.signal, ...(opt || {}) }); } finally { clearTimeout(t); }
  };
  const files = async list => { for (const f of list) { const r = await get(f, 8000, { method: 'HEAD' }); if (!r.ok) throw new Error(f.split('/').pop() + ' answered with error ' + r.status); } };
  const wisp = () => new Promise((ok, no) => {
    let ws; const t = setTimeout(() => { try { ws.close(); } catch { /* closed */ } no(new Error('It did not answer in time.')); }, 8000);
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/wisp/'); } catch (e) { clearTimeout(t); no(e); return; }
    ws.binaryType = 'arraybuffer'; ws.onopen = () => { clearTimeout(t); try { ws.close(); } catch { /* closed */ } ok(); };
    ws.onerror = () => { clearTimeout(t); no(new Error('The connection was refused.')); };
  });
  let status = null;
  /* level 'bad' shows the pop-up. 'warn' only shows on the Contact page, because the thing is optional. */
  const LIST = [
    { id: 'server', label: 'District server', effect: 'Search, games, music and the proxies need it.', run: async () => { const r = await get('/api/status'); if (!r.ok) throw new Error('It answered with error ' + r.status + '.'); status = await r.json(); if (!status || !status.ok) throw new Error('It sent something unexpected.'); return 'Running'; } },
    { id: 'pages', label: 'Page files', effect: 'Parts of the page could look wrong or be missing.', run: async () => { await files(['/css/style.css', '/css/app.css', '/data/lucide.js', '/js/12-init.js']); return 'Loaded'; } },
    { id: 'games', label: 'Game library', effect: 'The Games page could be empty.', run: async () => { await files(['/data/official-games.js', '/data/open-games.js', '/data/jam-games.js']); return 'Loaded'; } },
    { id: 'engines', label: 'Proxy engines', effect: 'Websites may not open through the proxy.', run: async () => { await files(['/scramjet/scramjet.js', '/controller/controller.api.js', '/uv/uv.bundle.js', '/baremux/index.mjs', '/libcurl/index.mjs']); const st = DP.status; if (st && st.engines && st.engines.dynamo) { await files(['/dynamo/host.js', '/dynamo/sw.js']); return 'Scramjet, Ultraviolet and Dynamo are ready'; } return 'Scramjet and Ultraviolet are ready'; } },
    { id: 'tunnel', label: 'Private tunnel', effect: 'Search, music, YouTube and websites all travel through it.', run: async () => { await wisp(); return 'Connected'; } },
    { id: 'web', label: 'Internet through the tunnel', effect: 'Pages, search results and covers may not arrive.', level: 'bad', run: async () => {
      let why = '';
      for (const u of ['https://www.google.com/generate_204', 'https://www.cloudflare.com/cdn-cgi/trace', 'https://duckduckgo.com/']) {
        try { const r = await DP.fetch(u); if (r.ok || r.status === 204) return 'Working'; why = 'A test request came back with error ' + r.status + '.'; } catch (e) { why = (e && e.message) || 'A test request failed.'; }
      }
      throw new Error(why);
    } },
    { id: 'ext', label: 'Chrome extensions engine', effect: 'Chrome extensions won’t run.', level: 'warn', run: async () => { await files(['/vendor/sapphire.js', '/vendor/sapphire-sw-router.js']); return 'Ready'; } },
    { id: 'ai', label: 'AI servers', effect: 'The hosted AI models won’t answer. On-device models still work.', level: 'warn', run: async () => { if (!status) throw new Error('Not checked yet.'); const a = status.ai || {}; if (!Object.values(a).some(Boolean)) throw new Error('The hosted AI models aren’t set up on this server.'); return 'At least one is set up'; } },
    { id: 'music', label: 'Music engine (yt-dlp)', effect: 'Music still plays through Piped, which is slower and less reliable.', level: 'warn', run: async () => { if (!status) throw new Error('Not checked yet.'); const m = status.music || {}; if (!m.ytdlp) throw new Error('yt-dlp isn’t installed on the server. Whoever runs District can add it with  npm run music:install  and a restart.'); return 'yt-dlp ' + m.version + ' is ready'; } },
    { id: 'paused', label: 'Outside services', effect: 'A service that keeps failing is paused for a minute or more, so its songs, lists or answers won’t load until the pause ends.', level: 'warn', run: async () => {
      if (!status) throw new Error('Not checked yet.');
      const down = Object.values(status.paused || {}).filter(x => x.state === 'paused');
      if (down.length) throw new Error(down.map(x => x.label + ' is paused for about ' + (x.retryIn >= 90 ? Math.round(x.retryIn / 60) + ' minutes' : x.retryIn + ' seconds')).join('. ') + '. District tries it again by itself when the pause ends.');
      return 'All answering';
    } },
    { id: 'store', label: 'Saved settings', effect: 'Your settings, bookmarks and history can’t be saved.', run: async () => { localStorage.setItem('district.check', '1'); localStorage.removeItem('district.check'); return 'Working'; } }
  ];
  let last = null, running = null, popup = null;
  const run = () => running || (running = (async () => {
    const out = [];
    status = null;
    for (const c of LIST) {
      const t0 = performance.now(); let ok = true, detail = '';
      try { detail = await c.run(); } catch (e) { ok = false; detail = (e && e.name === 'AbortError') ? 'It did not answer in time.' : (e && e.message) || 'It did not work.'; }
      out.push({ id: c.id, label: c.label, effect: c.effect, level: c.level || 'bad', ok, detail, ms: Math.round(performance.now() - t0) });
      /* With no server, the checks after it would all fail for the same reason. Say that once. */
      if (c.id === 'server' && !ok) { LIST.slice(1).forEach(x => out.push({ id: x.id, label: x.label, effect: x.effect, level: 'warn', ok: false, skipped: true, detail: 'Not checked, because the server isn’t answering.' })); break; }
    }
    last = { at: Date.now(), items: out }; running = null; paint(); return last;
  })().catch(e => { running = null; throw e; }));
  const failing = () => (last ? last.items.filter(i => !i.ok && i.level === 'bad' && !i.skipped) : []);
  const summary = () => !last ? '' : failing().length ? 'problems: ' + failing().map(i => i.id).join(', ') : last.items.some(i => !i.ok) ? 'ok (optional parts off)' : 'all ok';

  /* the pop-up */
  function close() { if (popup) { popup.remove(); popup = null; } }
  function show(bad) {
    close();
    const sig = bad.map(i => i.id).join(',');
    try { const s = JSON.parse(localStorage.getItem(SKIP_KEY) || 'null'); if (s && s.sig === sig && Date.now() - s.at < 3600 * 1000) return; } catch { /* ignore */ }
    const box = mk('div', 'ck-pop'), head = mk('div', 'ck-ph'), ic = mk('span', 'ck-pi'), t = mk('b'), p = mk('p', 'ck-pp'), ul = mk('ul'), acts = mk('div', 'ck-pa'), again = mk('button', 'btn sm'), hide = mk('button', 'btn sm'), more = mk('button', 'lnk');
    box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', 'Something isn’t working');
    ic.append(svg('i-triangle-alert')); t.textContent = bad.length === 1 ? 'One part of District isn’t working' : bad.length + ' parts of District aren’t working';
    p.textContent = 'You can keep using the rest of District. If this keeps happening, tell the team on the Contact page.';
    bad.forEach(i => { const li = mk('li'), b = mk('b'), s = mk('span'); b.textContent = i.label; s.textContent = i.effect + ' ' + i.detail; li.append(b, s); ul.append(li); });
    again.type = hide.type = more.type = 'button'; again.append(svg('i-refresh-cw'), 'Check again'); hide.textContent = 'Close'; more.textContent = 'See all checks';
    again.addEventListener('click', async () => { again.disabled = true; again.classList.add('ck-spin'); await run().catch(() => {}); const b = failing(); if (b.length) show(b); else { close(); toast('Everything is working again.'); } });
    hide.addEventListener('click', () => { try { localStorage.setItem(SKIP_KEY, JSON.stringify({ sig, at: Date.now() })); } catch { /* ignore */ } close(); });
    more.addEventListener('click', () => { close(); openInternal(CONTACT_URL); setTimeout(() => { const b = document.querySelector('#ct-app .exa-nav:nth-of-type(4)'); if (b) b.click(); }, 50); });
    head.append(ic, t); acts.append(again, hide, more); box.append(head, p, ul, acts); document.body.append(box); popup = box; hide.focus({ preventScroll: true });
  }

  /* the Status tab on the Contact page */
  function paint() { if (typeof checksRender === 'function') checksRender(); }
  const render = host => {
    if (!last && !running) run().catch(() => {});
    const head = mk('div', 'ck-head'), b = mk('b'), btnRun = mk('button', 'btn'); b.textContent = last ? (failing().length ? 'Some things aren’t working' : 'Everything District needs is working') : 'Checking…';
    btnRun.type = 'button'; btnRun.append(svg('i-refresh-cw'), 'Check again'); btnRun.disabled = !!running; if (running) btnRun.classList.add('ck-spin');
    btnRun.addEventListener('click', () => { run().catch(() => {}); paint(); }); head.append(b, btnRun);
    const rows = (last ? last.items : []).map(i => {
      const r = mk('div', 'ck-row ' + (i.ok ? 'ok' : i.level === 'bad' && !i.skipped ? 'bad' : 'warn')), d = mk('span', 'ck-dot'), tx = mk('div'), t = mk('b'), s = mk('span'), m = mk('em');
      d.append(svg(i.ok ? 'i-circle-check' : i.level === 'bad' && !i.skipped ? 'i-circle-x' : 'i-triangle-alert')); t.textContent = i.label; s.textContent = i.ok ? i.detail : i.effect + ' ' + i.detail; m.textContent = i.skipped ? '' : i.ms + ' ms';
      tx.append(t, s); r.append(d, tx, m); return r;
    });
    host.replaceChildren(head, ...rows);
  };
  window.checksRender = () => { const host = document.getElementById('ct-status'); if (host && host.isConnected) render(host); };
  window.checksSummary = summary;

  /* run once when the page opens, a moment after everything else has started */
  const boot = () => {
    ['triangle-alert', 'refresh-cw', 'circle-check', 'circle-x'].forEach(luSym);
    if (prefs.serverChecks === false) return;
    setTimeout(async () => { try { const r = await run(); const bad = r.items.filter(i => !i.ok && i.level === 'bad' && !i.skipped); if (bad.length) show(bad); } catch { /* the checks themselves failed to run; nothing to show */ } }, 2500);
    addEventListener('online', () => { if (prefs.serverChecks !== false && failing().length) run().then(() => { const b = failing(); if (!b.length) close(); }).catch(() => {}); });
  };
  return { run, boot, show, last: () => last, failing, summary, list: LIST };
})();
