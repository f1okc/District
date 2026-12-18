/*
  Proxy engines for District.
    scramjet     the newest engine, best on modern sites (needs the District server)
    ultraviolet  the older, widely used engine (needs the District server)
    rammerhead   a different design that works on some sites the others don't (needs the District server)

  Everything here loads on first use, so a visitor who never opens a proxied site downloads none of it.

  District's own requests (songs, videos, search hints, AI) use the same tunnel through DP.fetch() and DP.url(),
  so nothing leaves the browser except through the District server.
*/
const DP = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const within = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
  const once = fn => { let p = null; return () => p || (p = fn().catch(e => { p = null; throw e; })); };
  const addScript = src => new Promise((ok, no) => {
    if ([...document.scripts].some(s => s.src === location.origin + src)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src));
    document.head.append(s);
  });
  const wispUrl = () => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/wisp/';
  const needSW = () => { if (!('serviceWorker' in navigator)) throw new Error('This page can’t use service workers. Open District at http://localhost or over https.'); };
  const activated = reg => new Promise((ok, no) => {
    const w = reg.installing || reg.waiting || reg.active;
    if (!w) return no(new Error('The service worker did not start.'));
    if (w.state === 'activated') return ok();
    w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); else if (w.state === 'redundant') no(new Error('The service worker failed to install.')); });
  });

  /* What this server can do. Without a District server (plain static hosting) this says { ok:false }. */
  let status = null, statusP = null;
  const detect = () => statusP || (statusP = fetch('/api/status', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null)).then(j => (status = j && j.ok ? j : { ok: false })).catch(() => (status = { ok: false })));

  const needServer = () => new Error('This needs the District server. Start it with npm start and open the address it prints (see GUIDE.md).');
  const pick = pref => (pref && pref !== 'auto' ? pref : 'scramjet');

  /* The tunnel both Scramjet and Ultraviolet use. */
  const tunnel = once(async () => {
    const mod = await import('/libcurl/index.mjs');
    const t = new mod.default({ wisp: wispUrl() });
    await t.init();
    return t;
  });

  /* Scramjet */
  let controller = null;
  const scramjetInit = once(async () => {
    needSW();
    await addScript('/scramjet/scramjet.js');
    await addScript('/controller/controller.api.js');
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await within(navigator.serviceWorker.ready, 15000, 'The Scramjet service worker did not start.');
    if (!navigator.serviceWorker.controller) await Promise.race([new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), sleep(3000)]);
    const transport = await tunnel();
    controller = new $scramjetController.Controller({ serviceworker: navigator.serviceWorker.controller || reg.active, transport });
    await within(controller.wait(), 15000, 'Scramjet did not finish starting.');
    return controller;
  });
  const sjPlugins = [];   // browser extensions add functions here: iframe => [plugin, ...] (they may be async)
  async function scramjetLoad(f, url) {
    const c = await scramjetInit();
    f._sjP = f._sjP || (async () => c.createFrame(f, { plugins: (await Promise.all(sjPlugins.map(fn => fn(f)))).flat().filter(Boolean) }))();
    f._sj = await f._sjP;
    f._sj.go(url);
  }

  /* Ultraviolet */
  const uvInit = once(async () => {
    needSW();
    await addScript('/uv/uv.bundle.js');
    await addScript('/uv/uv.config.js');
    const { BareMuxConnection } = await import('/baremux/index.mjs');
    const conn = new BareMuxConnection('/baremux/worker.js');
    await conn.setTransport('/libcurl-bare/index.mjs', [{ wisp: wispUrl() }]);   // bare-mux needs the 1.x transport
    const reg = await navigator.serviceWorker.register('/uv/sw.js', { scope: '/uv/service/' });
    await within(activated(reg), 15000, 'The Ultraviolet service worker did not start.');
  });
  async function uvLoad(f, url) {
    await uvInit();
    f.src = __uv$config.prefix + __uv$config.encodeUrl(url);
  }

  /* Rammerhead keeps one session per browser, so logins stay put */
  async function rammerheadLoad(f, url) {
    let saved = ''; try { saved = localStorage.getItem('district.rh') || ''; } catch { /* storage blocked */ }
    const r = await fetch('/api/rammerhead/session' + (saved ? '?id=' + encodeURIComponent(saved) : ''), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Rammerhead is not available on this server. Pick another proxy in Settings.');
    try { localStorage.setItem('district.rh', j.id); } catch { /* storage blocked */ }
    f.src = j.base.replace(/\/+$/, '') + '/' + j.id + '/' + url;
  }

  /* District's own traffic. A hidden Scramjet frame gives every address a proxied twin that anything on the page can use:
     fetch(), <img>, <audio> and <video> (range requests work, so seeking does too). */
  let svc = null;
  const svcInit = once(async () => {
    await detect(); if (!status.ok) throw needServer();
    svc = (await scramjetInit()).createFrame(undefined, { plugins: [] });
    return svc;
  });
  const external = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) && x.origin !== location.origin; } catch { return false; } };
  const twin = u => svc.prefix + encodeURIComponent(new URL(u, location.href).href);
  /* Same as fetch(), but the request leaves through the District server. Same-origin addresses are passed straight on. */
  async function pfetch(input, init) {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!external(u)) return fetch(input, init);
    await svcInit();
    return fetch(twin(u), init);
  }
  /* A proxied address for <img>, <audio> and <video>. Until the tunnel is ready it returns the address unchanged (call ready() first). */
  const purl = u => (svc && external(u) ? twin(u) : u);

  /* Sets node.src (img, audio, video) to a proxied address. If the tunnel is not up yet, the node waits for it and never loads directly. */
  let srcN = 0;
  function psrc(node, u) {
    if (!external(u)) { node.src = u; return; }
    if (svc) { node.src = twin(u); return; }
    const tok = node._dpTok = ++srcN;
    svcInit().then(() => { if (node._dpTok === tok) node.src = twin(u); }).catch(() => { if (node._dpTok === tok) node.dispatchEvent(new Event('error')); });
  }

  /* Opens `url` in iframe `f` using the engine named by `pref` ('auto', 'scramjet', 'ultraviolet' or 'rammerhead'). */
  async function load(f, pref, url) {
    await detect();
    const eng = /\.sapphire-extension\.invalid(\/|$)/.test(url.split('/')[2] || '') ? 'scramjet' : pick(pref);   // extension pages only work on Scramjet
    if (!status.ok) throw needServer();
    if (eng === 'scramjet') await scramjetLoad(f, url);
    else if (eng === 'ultraviolet') await uvLoad(f, url);
    else if (eng === 'rammerhead') {
      if (!status.engines.rammerhead) throw new Error('Rammerhead is not running on this server. Pick another proxy in Settings.');
      await rammerheadLoad(f, url);
    } else throw new Error('Unknown proxy: ' + eng);
    return eng;
  }

  return { detect, load, pick, fetch: pfetch, url: purl, src: psrc, ready: svcInit, external, sjPlugins, scramjet: scramjetInit, script: addScript, get status() { return status; }, get controller() { return controller; }, wispUrl };
})();
