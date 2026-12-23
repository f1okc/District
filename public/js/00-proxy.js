/*
  Proxy engines for District.
    scramjet     the newest engine, best on modern sites (needs the District server)
    ultraviolet  the older, widely used engine (needs the District server)
    dynamo       the newest and smallest engine, alpha quality (needs the District server)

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
  const pick = pref => (pref === 'ultraviolet' || pref === 'dynamo' ? pref : 'scramjet');   // anything else (including a saved 'rammerhead') means Scramjet

  /* The tunnel both Scramjet and Ultraviolet use. */
  const tunnel = once(async () => {
    const mod = await import('/libcurl/index.mjs');
    const t = new mod.default({ wisp: wispUrl() });
    await t.init();
    return t;
  });

  /* Keeping pages inside District.
     A link with target="_blank" (search results use these) would open a new browser window, outside District's tab bar.
     tame() runs inside a proxied page and changes that:
       - a link or form that wants a new window opens in the same tab instead
       - Ctrl/Cmd/middle-click, and window.open() from the page's own scripts, open a new District tab (in an app, window.open() stays in the app)
     The Scramjet, Ultraviolet and Dynamo pages live on District's own address, so District can reach into them. */
  let openHandler = null;   // set by District: (url) => open it in a new District tab
  /* A frame on the Apps page keeps its pop-ups to itself: it has frame._dpOpen(url). The search goes from that frame inwards,
     because a proxied page is told it has no frame around it (window.frameElement and window.parent don't lead back out). */
  const holds = (w, target, depth) => {
    if (w === target) return true;
    for (let i = 0; depth < 4 && i < w.length; i++) { try { if (holds(w[i], target, depth + 1)) return true; } catch { /* not readable */ } }
    return false;
  };
  const opener = win => {
    for (const f of document.querySelectorAll('iframe.apx-frame')) { try { if (f._dpOpen && holds(f.contentWindow, win, 0)) return f._dpOpen; } catch { /* not readable */ } }
    return openHandler;
  };
  const wantsNewWindow = (el, doc) => {
    let t = (el.getAttribute('target') || '').toLowerCase();
    if (!t) { const b = doc.querySelector('base[target]'); t = b ? (b.getAttribute('target') || '').toLowerCase() : ''; }
    if (!t || t === '_self' || t === '_parent' || t === '_top') return false;
    return !([...doc.querySelectorAll('iframe[name]')].some(x => x.name.toLowerCase() === t));
  };
  const stayHere = el => {   // the page's own navigation still runs, just into this tab
    const old = el.getAttribute('target'); el.setAttribute('target', '_self');
    setTimeout(() => { try { old === null ? el.removeAttribute('target') : el.setAttribute('target', old); } catch { /* element is gone */ } }, 0);
  };
  const realUrl = (a, decode) => { try { const h = a.href; return decode ? decode(h) : h; } catch { return ''; } };
  function tame(win, decode) {
    let doc; try { doc = win.document; if (!doc || doc.__dpTame) return; doc.__dpTame = true; } catch { return; }
    const onClick = ev => {
      const a = ev.target && ev.target.closest ? ev.target.closest('a[href],area[href]') : null; if (!a || ev.defaultPrevented) return;
      if (ev.ctrlKey || ev.metaKey || ev.button === 1) {
        const u = realUrl(a, decode);
        if (openHandler && /^https?:/i.test(u)) { ev.preventDefault(); ev.stopImmediatePropagation(); openHandler(u); }
        return;
      }
      if (ev.button === 0 && wantsNewWindow(a, doc)) stayHere(a);
    };
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('auxclick', ev => { if (ev.button === 1) onClick(ev); }, true);
    doc.addEventListener('submit', ev => { const f = ev.target; if (f && f.getAttribute && wantsNewWindow(f, doc)) stayHere(f); }, true);
    try {
      win.open = function (u) {
        try {
          /* a short address like "/popup" is relative to the site, not to the proxy address the frame has */
          const here = win.location.href, abs = new URL(String(u == null ? '' : u), (decode && decode(here)) || here).href, open = opener(win);
          if (open && /^https?:/i.test(abs)) open(abs);
        } catch { /* not a web address */ }
        return null;   // the page sees "popup blocked", which every site already handles
      };
    } catch { /* read-only window */ }
  }
  /* Where a page really is. Every engine codes the address of the page it shows into the address of its iframe, and a page
     can move by itself (a link, a redirect, a script), so District reads the frame's address and decodes it again.
     where(frame) returns the real address ('' while nothing is loaded yet). The address bar and the tab follow it. */
  const sjReal = (prefix, h) => {
    const i = h.indexOf(prefix); if (i < 0) return '';
    let rest = h.slice(i + prefix.length), hash = '';
    const k = rest.indexOf('#'); if (k >= 0) { hash = rest.slice(k); rest = rest.slice(0, k); }
    rest = rest.split('?')[0];   // after a bare "?" comes Scramjet's own bookkeeping; the page's own "?" is coded as %3F
    try { return decodeURIComponent(rest) + hash; } catch { return ''; }
  };
  const uvReal = h => { try { const i = h.indexOf(__uv$config.prefix); return i < 0 ? '' : __uv$config.decodeUrl(h.slice(i + __uv$config.prefix.length)); } catch { return ''; } };
  function where(f) {
    try {
      const h = f && f._dpWhere && f.contentWindow ? f.contentWindow.location.href : '';
      const u = h && h !== 'about:blank' ? f._dpWhere(h) : '';
      return /^https?:\/\//i.test(u || '') ? u : '';
    } catch { return ''; }   // not readable (a page outside the proxy) or already gone
  }
  /* Scramjet */
  let controller = null;
  const scramjetInit = once(async () => {
    needSW();
    await addScript('/scramjet/scramjet.js');
    await addScript('/controller/controller.api.js');
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await within(navigator.serviceWorker.ready, 15000, 'The Scramjet service worker did not start.');
    if (!navigator.serviceWorker.controller) await Promise.race([new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), sleep(3000)]);
    const transport = Identity.wrap(await tunnel());   // adds the chosen browser identity to every request (00c-identity.js)
    controller = new $scramjetController.Controller({ serviceworker: navigator.serviceWorker.controller || reg.active, transport });
    await within(controller.wait(), 15000, 'Scramjet did not finish starting.');
    /* Scramjet can also re-introduce the page when the worker wakes up, but 5 seconds after the page started it does so on top of
       District's own re-introduction below. The second one replaces the connection while requests are already using the first, and those
       requests never finish. So Scramjet's version stays off and District's runs once per worker start. */
    try { Object.defineProperty(controller, 'guardServiceWorkerRevive', { get: () => true, set() {}, configurable: true }); } catch { /* an older Scramjet: nothing to turn off */ }
    swWatch();
    return controller;
  });

  /* The browser puts the service worker to sleep when the tab has been quiet for a while. A worker that wakes up has forgotten this page,
     so covers, search results and YouTube would stop loading until a reload. Every start of the worker has its own id: when a new one shows
     up, the page introduces itself again. A small ping every so often also keeps the worker from falling asleep while District is open. */
  let swId = '', swTimer = 0;
  function swKnows(id) {
    if (!id || id === swId || !controller) return;
    const first = !swId; swId = id;
    if (first) return;   // the page started together with this worker: it already knows us
    try {
      const sw = navigator.serviceWorker.controller; if (sw) controller.serviceWorkerController = sw;
      controller.setupMessagePort();
    } catch { /* the next ping tries again */ }
  }
  function swPing() {
    try {
      const sw = navigator.serviceWorker.controller || (controller && controller.serviceWorkerController); if (!sw) return;
      const ch = new MessageChannel();
      ch.port1.onmessage = e => { try { ch.port1.close(); } catch {} swKnows(String(e.data || '')); };
      sw.postMessage({ $district$hello: 1 }, [ch.port2]);
    } catch { /* no worker right now */ }
  }
  function swWatch() {
    if (swTimer) return;
    navigator.serviceWorker.addEventListener('message', e => { const d = e.data; if (d && d.$district$awake) swKnows(String(d.$district$awake)); });
    swTimer = setInterval(swPing, 20000);
    const soon = () => { if (!document.hidden) swPing(); };
    document.addEventListener('visibilitychange', soon); addEventListener('focus', soon); addEventListener('online', soon); addEventListener('pageshow', soon);
    swPing();
  }
  const sjPlugins = [];   // browser extensions add functions here: iframe => [plugin, ...] (they may be async)
  /* Runs inside every Scramjet page (and the frames inside it) before the page's own scripts. */
  let linkPlugin = null;
  const sjDecode = prefix => h => { const i = h.indexOf(prefix); return i < 0 ? h : decodeURIComponent(h.slice(i + prefix.length).replace(/^[^/]*\//, '')); };
  const makeLinkPlugin = frameRef => {
    const MP = $scramjetController.ManagedPlugin;
    return new (class extends MP {
      constructor() { super('district-links', []); }
      install(frame) {
        super.install(frame);
        this.tap(frame.hooks.init.pre, ctx => { try { Identity.apply(ctx && ctx.window); } catch { /* never break a page over this */ } });
        this.tap(frame.hooks.init.post, ctx => { try { if (ctx && ctx.window) tame(ctx.window, frameRef && frameRef.prefix ? sjDecode(frameRef.prefix) : null); } catch { /* never break a page over this */ } });
      }
    })();
  };
  async function scramjetLoad(f, url) {
    const c = await scramjetInit(); f.removeAttribute('sandbox');
    f._sjP = f._sjP || (async () => c.createFrame(f, { plugins: [makeLinkPlugin(c), ...(await Promise.all(sjPlugins.map(fn => fn(f)))).flat()].filter(Boolean) }))();
    f._sj = await f._sjP;
    f._dpWhere = h => sjReal(f._sj.prefix, h);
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
    await uvInit(); f.removeAttribute('sandbox'); f._dpWhere = uvReal;
    if (!f._uvTame) {
      f._uvTame = true;
      const decode = h => uvReal(h) || h;
      f.addEventListener('load', () => { try { tame(f.contentWindow, decode); } catch { /* cross-origin or gone */ } });
    }
    f.src = __uv$config.prefix + __uv$config.encodeUrl(url);
  }

  /* Dynamo. Its service worker only controls /dynamo/~/..., and its server half (hooked into server.js) does the fetching,
     so it needs no Wisp tunnel. Page links keep their real shape: /dynamo/~/https:example.com/path */
  let dyHost = null;
  const dynamoInit = once(async () => {
    needSW();
    await addScript('/dynamo/host.js');
    dyHost = new Dynamo({ base: '/dynamo/', codec: 'plain', transport: 'auto' });   // 'auto': through District's relay, where the ad blocker can see it
    await within(dyHost.ready, 15000, 'The Dynamo service worker did not start.');
    return dyHost;
  });
  async function dynamoLoad(f, url) {
    const dy = await dynamoInit(); f.removeAttribute('sandbox'); f._dy = dy; f._dpWhere = h => { try { return dy.decode(h) || ''; } catch { return ''; } };
    if (!f._dyTame) {
      f._dyTame = true;
      f.addEventListener('load', () => { try { tame(f.contentWindow, h => { try { return dy.decode(h) || h; } catch { return h; } }); } catch { /* cross-origin or gone */ } });
    }
    f.src = dy.encode(url);
  }

  /* District's own traffic. A hidden Scramjet frame gives every address a proxied twin that anything on the page can use:
     fetch(), <img>, <audio> and <video> (range requests work, so seeking does too). */
  let svc = null;
  const svcInit = once(async () => {
    await detect(); if (!status.ok) throw needServer();
    const c = await scramjetInit();
    /* On a very first visit the service worker may still be taking over the page. Addresses used before that point would go straight to the server. */
    if (!navigator.serviceWorker.controller) await Promise.race([new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), sleep(5000)]);
    svc = c.createFrame(undefined, { plugins: [] });
    return svc;
  });
  const external = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) && x.origin !== location.origin; } catch { return false; } };
  const twin = u => svc.prefix + encodeURIComponent(new URL(u, location.href).href);
  /* Same as fetch(), but the request leaves through the District server. Same-origin addresses are passed straight on. */
  async function pfetch(input, init) {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!external(u)) return fetch(input, init);
    await svcInit();
    /* If the worker had just woken up and did not know the page yet, the server answers 503 with a marker. Introduce the page and try again. */
    const body = init && init.body, again = !(init && init.signal && init.signal.aborted) && !(body && typeof body === 'object' && typeof body.getReader === 'function');
    for (let n = 0; ; n++) {
      try {
        const r = await fetch(twin(u), init);
        if (n < 2 && again && r.status === 503 && r.headers.get('x-district-sw') === 'missing') { swPing(); await sleep(400); continue; }
        return r;
      } catch (e) {
        if (n >= 2 || !again || (e && e.name === 'AbortError')) throw e;
        swPing(); await sleep(400);
      }
    }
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

  /* Opens `url` in iframe `f` using the engine named by `pref` ('auto', 'scramjet', 'ultraviolet' or 'dynamo'). */
  async function load(f, pref, url) {
    await detect();
    f._dpWhere = null;   // until the engine has the page, there is nothing to read
    const eng = /\.sapphire-extension\.invalid(\/|$)/.test(url.split('/')[2] || '') ? 'scramjet' : pick(pref);   // extension pages only work on Scramjet
    if (!status.ok) throw needServer();
    if (eng === 'scramjet') await scramjetLoad(f, url);
    else if (eng === 'ultraviolet') await uvLoad(f, url);
    else if (eng === 'dynamo') {
      if (!status.engines || !status.engines.dynamo) throw new Error('Dynamo is not installed on this server. Pick another Proxy Engine, or have whoever runs District run npm install and restart it.');
      await dynamoLoad(f, url);
    } else throw new Error('Unknown proxy: ' + eng);
    return eng;
  }

  /* Gets an engine ready in the background so the first page opens faster. Never throws. */
  const warm = pref => detect().then(() => { if (!status.ok) return; const e = pick(pref); if (e === 'scramjet') return scramjetInit(); if (e === 'ultraviolet') return uvInit(); if (e === 'dynamo' && status.engines && status.engines.dynamo) return dynamoInit(); }).catch(() => {});

  return { detect, load, pick, warm, where, onOpen: fn => { openHandler = fn; }, fetch: pfetch, url: purl, src: psrc, ready: svcInit, external, sjPlugins, scramjet: scramjetInit, script: addScript, get status() { return status; }, get controller() { return controller; }, wispUrl };
})();
