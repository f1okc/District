/*
  Proxy engines for District.
    scramjet     the newest engine, best on modern sites (needs the District server)
    ultraviolet  the older, widely used engine (needs the District server)
    rammerhead   a different design that works on some sites the others don't (needs the District server)
    worker       the old Cloudflare Worker proxy from the single-file version (works without a server)

  Everything here loads on first use, so a visitor who never opens a proxied site downloads none of it.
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

  const pick = pref => {
    const s = status && status.ok ? status : null;
    if (pref && pref !== 'auto') return pref;
    return s ? 'scramjet' : 'worker';
  };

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
  const sjPlugins = [];   // extension support adds functions here: iframe => [plugin, ...]
  async function scramjetLoad(f, url) {
    const c = await scramjetInit();
    if (!f._sj) f._sj = c.createFrame(f, { plugins: sjPlugins.flatMap(fn => fn(f) || []) });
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

  const workerUrl = href => { const q = new URL('/proxy', CONFIG.proxyUrl); q.searchParams.set('url', href); return q.href; };

  /* Opens `url` in iframe `f` using the engine named by `pref` ('auto', 'scramjet', 'ultraviolet', 'rammerhead' or 'worker'). */
  async function load(f, pref, url) {
    await detect();
    const eng = pick(pref);
    if (eng === 'worker') { f.src = workerUrl(url); return eng; }
    if (!status.ok) throw new Error('This engine needs the District server. You are on a plain web page, so pick the Cloudflare worker proxy in Settings.');
    if (eng === 'scramjet') await scramjetLoad(f, url);
    else if (eng === 'ultraviolet') await uvLoad(f, url);
    else if (eng === 'rammerhead') {
      if (!status.engines.rammerhead) throw new Error('Rammerhead is not running on this server. Pick another proxy in Settings.');
      await rammerheadLoad(f, url);
    } else throw new Error('Unknown proxy: ' + eng);
    return eng;
  }

  return { detect, load, pick, workerUrl, sjPlugins, get status() { return status; }, get controller() { return controller; }, wispUrl };
})();
