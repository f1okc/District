/*
  Proxy error codes.

  When a page can't open through the proxy, District works out what went wrong and shows three things instead of
  a raw message: a short code (DS01, DS02 ...), one plain sentence about what it means, and the button most likely
  to fix it. The same list is in Docs, so a code someone sends you can be looked up.

  A code is chosen in two steps:
    1. classify()  reads the engine's message and matches it against the rules below, first match wins.
    2. diagnose()  for the messages that could mean several things (a timeout, a dropped tunnel), asks the server
                   and the tunnel directly, so "it timed out" becomes "the server isn't answering" or "the tunnel
                   was refused" when that is what happened.

  The wording avoids the technical names of filters and tools on purpose: it says what to do, not what to bypass.
*/
const Faults = (() => {
  /* action says which button leads: retry, reload (reload District), engine (try the other proxy engine) */
  const RULES = [
    { code: 'DS04', stage: 'Files', title: 'Some of the proxy’s files didn’t load', action: 'reload',
      re: /could not load \/|module script|dynamically imported module|importing a module/i,
      hint: 'A file the proxy engine needs didn’t download, usually because the connection dropped for a moment or the install is missing something. Reload. If it keeps happening, whoever runs District can stop it, run npm install and start it again.' },
    { code: 'DS01', stage: 'Server', title: 'The District server isn’t answering', action: 'reload',
      re: /needs the District server|failed to fetch|networkerror|load failed/i,
      hint: 'District is open, but the server behind it didn’t answer. Check that it is still running (whoever runs District can start it again with npm start), then reload.' },
    { code: 'DS02', stage: 'Browser', title: 'This address can’t run the proxy', action: 'reload',
      re: /service workers/i,
      hint: 'Browsers only let the proxy helper run on http://localhost or on https. Open District at one of those addresses. Some private or guest windows block it too.' },
    { code: 'DS03', stage: 'Browser', title: 'The proxy helper didn’t start', action: 'reload',
      re: /service worker (did not start|failed to install)/i,
      hint: 'The small helper that runs proxied pages in your browser didn’t start. Reload District. If it keeps happening, clear this site’s data in your browser’s settings and open District again.' },
    { code: 'DS07', stage: 'Engine', title: 'This engine isn’t installed on the server', action: 'engine',
      re: /dynamo is not installed/i,
      hint: 'The server doesn’t have this proxy engine. Pick another engine below. Whoever runs District can add it by running npm install and restarting.' },
    { code: 'DS09', stage: 'District', title: 'District asked for a proxy engine it doesn’t know', action: 'reload',
      re: /unknown proxy/i,
      hint: 'This is a bug in District’s settings, not your connection. Reload, and pick an engine again in Settings → Privacy.' },
    { code: 'DS13', stage: 'Server', title: 'The server wouldn’t open this address', action: 'retry',
      re: /(^|\n)\s*(refused|refusing private address|bad url|bad scheme)\s*$/i,
      hint: 'The server turned this address down on purpose. Ad and tracker servers are refused by the ad blocker (Settings → Privacy), and addresses on a private network, like 192.168.…, are refused because opening them from a public server is unsafe. The server owner can allow private addresses with WISP_ALLOW_PRIVATE=1.' },
    { code: 'DS11', stage: 'Site', title: 'The secure connection to the site failed', action: 'engine',
      re: /error code (35|51|58|59|60|77|83)\b|\bssl\b|certificate|\btls\b|CERT_/i,
      hint: 'The site’s security certificate didn’t check out, or the secure handshake failed. The site may be misconfigured or its certificate expired. Check the address, or try the other proxy engine.' },
    { code: 'DS08', stage: 'Site', title: 'The site didn’t answer in time', action: 'engine', kind: 'timeout',
      re: /took too long|timed out|timeout|error code 28\b/i,
      hint: 'The site took too long. It may be slow, very heavy, or may not accept visits through a proxy. Try again, or try the other proxy engine.' },
    { code: 'DS10', stage: 'Site', title: 'The site couldn’t be reached', action: 'engine',
      re: /error code (6|7|52|56)\b|could(n.t| not) (resolve|connect)|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|failed to load http|returned nothing/i,
      hint: 'The server couldn’t get an answer from this site. It may be down, the address may be mistyped, or it may refuse connections from servers. Check the address, then try again or try the other proxy engine.' },
    { code: 'DS05', stage: 'Tunnel', title: 'The tunnel dropped', action: 'retry',
      re: /wisp|websocket|transport|tunnel|connection (was )?(refused|closed|reset|lost)|libcurl|epoxy/i,
      hint: 'The private connection that carries the page to the internet closed. This is often a one-off. Try again.' },
    { code: 'DS99', stage: 'District', title: 'Something unexpected went wrong', action: 'retry',
      re: /[\s\S]*/,
      hint: 'District didn’t recognise this one. Try again, or try the other proxy engine. The technical details below are what to send if you ask for help.' }
  ];
  /* These two only come from diagnose(), never from a message. */
  const EXTRA = [
    { code: 'DS06', stage: 'Tunnel', title: 'The server refused the tunnel', action: 'retry',
      hint: 'The server is up, but it wouldn’t open the tunnel for this page. If you reach District through a different address than the one it prints (a tunnel service, a reverse proxy, a custom domain), the server owner must add that address to ALLOWED_ORIGINS in the .env file. Otherwise too many connections are open from your network: wait a minute and try again.' }
  ];
  const ALL = [...RULES.filter(r => r.code !== 'DS99'), ...EXTRA, RULES.find(r => r.code === 'DS99')].sort((a, b) => a.code < b.code ? -1 : 1);
  const byCode = c => ALL.find(r => r.code === c);

  /* Step 1: which rule matches. A timeout from the watchdog is DS08 whatever its words. */
  const classify = (kind, msg) => {
    const m = String(msg || '');
    const r = kind === 'timeout' ? byCode('DS08') : RULES.find(x => x.kind !== 'timeout' && x.re.test(m));
    return { code: r.code, stage: r.stage, title: r.title, hint: r.hint, action: r.action, checked: '' };
  };
  const from = (code, checked) => { const r = byCode(code); return { code: r.code, stage: r.stage, title: r.title, hint: r.hint, action: r.action, checked: checked || '' }; };

  /* Step 2: ask the server and the tunnel directly. */
  const get = (url, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(t)); };
  const probe = async () => {
    const server = await get('/api/status', 6000).then(r => r.ok).catch(() => false);
    if (!server) return 'server';
    const tunnel = await new Promise(ok => {
      let ws; const t = setTimeout(() => { try { ws.close(); } catch { /* gone */ } ok(false); }, 6000);
      try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/wisp/'); } catch { clearTimeout(t); return ok(false); }
      ws.onopen = () => { clearTimeout(t); try { ws.close(); } catch { /* gone */ } ok(true); };
      ws.onerror = () => { clearTimeout(t); ok(false); };
    });
    return tunnel ? 'ok' : 'tunnel';
  };
  const AMBIGUOUS = new Set(['DS04', 'DS05', 'DS08', 'DS10', 'DS99']);
  const needsCheck = f => AMBIGUOUS.has(f.code);
  const diagnose = async f => {
    let r; try { r = await api.probe(); } catch { return f; }
    if (r === 'server') return from('DS01', 'The server didn’t answer a test request.');
    if (r === 'tunnel') return from('DS06', 'The server answers, but it refused a test tunnel connection.');
    return { ...f, checked: 'The server and the tunnel both work, so the problem is with this page or the site itself.' };
  };

  /* Each engine shows its own error page inside the frame when a request fails (the engine loads fine, the page behind it doesn't).
     This reads that page and gives back the engine's own message, or null when the page is an ordinary one. */
  const fromFrame = (text, url) => {
    const t = String(text || '').trim().slice(0, 600), u = String(url || '');
    if (u.includes('/~/sj/') && /^Internal Service Worker Error:/i.test(t)) return t.replace(/^Internal Service Worker Error:\s*/i, '').split('\n')[0];
    if (u.includes('/uv/service/') && /^Error processing your request/i.test(t)) { const m = /Failed to load ([^\n]+)\n+\s*([^\n]+)/.exec(t); return m ? 'Failed to load ' + m[1] + ' (' + m[2] + ')' : 'Failed to load the page'; }
    if (u.includes('/dynamo/~/') && /^Can.t reach this page/i.test(t)) return t.split('\n').filter(Boolean).pop();
    return null;
  };

  /* What to copy into a message when asking for help. Only the site's name is included, never its full address. */
  const report = (f, er, extra) => {
    const host = (() => { try { return new URL(er.url).hostname; } catch { return ''; } })();
    return ['District error ' + f.code + ' · ' + f.title,
      'Stage: ' + f.stage + (er.engine ? ' · Engine: ' + er.engine : ''),
      'Site: ' + (host || '(none)') + ' · District address: ' + location.host,
      'When: ' + new Date().toISOString(),
      'Message: ' + String(er.msg || '').slice(0, 300),
      f.checked ? 'Checked: ' + f.checked : '', extra || ''].filter(Boolean).join('\n');
  };

  /* A rule table for the Docs page. */
  const rows = () => ALL.map(r => ({ code: r.code, stage: r.stage, title: r.title, hint: r.hint }));

  const api = { classify, diagnose, needsCheck, report, rows, probe, fromFrame };
  return api;
})();
