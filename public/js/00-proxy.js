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

  /* Keeping pages inside District.
     A link with target="_blank" (search results use these) would open a new browser window, outside District's tab bar.
     tame() runs inside a proxied page and changes that:
       - a link or form that wants a new window opens in the same tab instead
       - Ctrl/Cmd/middle-click, and window.open() from the page's own scripts, open a new District tab
     The Scramjet and Ultraviolet pages live on District's own address, so District can reach into them.
     Rammerhead pages are on another port, so they send a message instead (see server/rammerhead.cjs). */
  let openHandler = null;   // set by District: (url) => open it in a new District tab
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
        try { const abs = new URL(String(u == null ? '' : u), win.location.href).href; if (openHandler && /^https?:/i.test(abs)) openHandler(abs); } catch { /* not a web address */ }
        return null;   // the page sees "popup blocked", which every site already handles
      };
    } catch { /* read-only window */ }
  }
  /* Rammerhead pages tell District to open a tab (the message comes from the Rammerhead origin only). */
  addEventListener('message', ev => {
    const d = ev.data; if (!d || d.district !== 'open' || typeof d.url !== 'string' || !openHandler) return;
    const rh = status && status.engines && status.engines.rammerhead; if (!rh) return;
    let o; try { o = new URL(ev.origin); } catch { return; }
    if (o.hostname !== location.hostname || ![rh.port, rh.cross].includes(Number(o.port))) return;
    if (/^https?:\/\//i.test(d.url)) openHandler(d.url);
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
  /* Runs inside every Scramjet page (and the frames inside it) before the page's own scripts. */
  let linkPlugin = null;
  const sjDecode = prefix => h => { const i = h.indexOf(prefix); return i < 0 ? h : decodeURIComponent(h.slice(i + prefix.length).replace(/^[^/]*\//, '')); };
  const makeLinkPlugin = frameRef => {
    const MP = $scramjetController.ManagedPlugin;
    return new (class extends MP {
      constructor() { super('district-links', []); }
      install(frame) {
        super.install(frame);
        this.tap(frame.hooks.init.post, ctx => { try { if (ctx && ctx.window) tame(ctx.window, frameRef && frameRef.prefix ? sjDecode(frameRef.prefix) : null); } catch { /* never break a page over this */ } });
      }
    })();
  };
  async function scramjetLoad(f, url) {
    const c = await scramjetInit(); f.removeAttribute('sandbox');
    f._sjP = f._sjP || (async () => c.createFrame(f, { plugins: [makeLinkPlugin(c), ...(await Promise.all(sjPlugins.map(fn => fn(f)))).flat()].filter(Boolean) }))();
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
    await uvInit(); f.removeAttribute('sandbox');
    if (!f._uvTame) {
      f._uvTame = true;
      const decode = h => { try { const i = h.indexOf(__uv$config.prefix); return i < 0 ? h : __uv$config.decodeUrl(h.slice(i + __uv$config.prefix.length)); } catch { return h; } };
      f.addEventListener('load', () => { try { tame(f.contentWindow, decode); } catch { /* cross-origin or gone */ } });
    }
    f.src = __uv$config.prefix + __uv$config.encodeUrl(url);
  }

  /* Rammerhead keeps one session per browser, so logins stay put */
  async function rammerheadLoad(f, url) {
    let saved = ''; try { saved = localStorage.getItem('district.rh') || ''; } catch { /* storage blocked */ }
    const r = await fetch('/api/rammerhead/session' + (saved ? '?id=' + encodeURIComponent(saved) : ''), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Rammerhead is not available on this server. Pick another proxy in Settings.');
    try { localStorage.setItem('district.rh', j.id); } catch { /* storage blocked */ }
    /* Rammerhead lives on two extra ports. If this browser cannot reach them (a firewall, or a host that only opens one port), say so plainly. */
    const origin = j.base.replace(/\/+$/, ''), cross = new URL(origin); cross.port = String((status.engines.rammerhead && status.engines.rammerhead.cross) || (Number(j.port) + 1));
    for (const o of [origin, cross.origin]) {
      try { await within(fetch(o + '/needpassword', { mode: 'no-cors', cache: 'no-store' }), 6000, 'timeout'); }
      catch { throw new Error('Your browser cannot reach Rammerhead at ' + o + '. Rammerhead needs ports ' + j.port + ' and ' + (Number(j.port) + 1) + ' to be open on this address. Use Scramjet instead.'); }
    }
    /* Rammerhead pages live on another port, so District cannot reach into them. A frame that is not allowed to open pop-ups
       keeps every page inside this tab; links and Ctrl-click are handled by the script Rammerhead loads (server/rammerhead.cjs). */
    f.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-forms allow-modals allow-downloads allow-pointer-lock allow-presentation allow-orientation-lock allow-top-navigation-by-user-activation');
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
      if (!status.engines.rammerhead) throw new Error((status.rammerheadWhy || 'Rammerhead is not running on this server.') + ' Pick another proxy in Settings.');
      await rammerheadLoad(f, url);
    } else throw new Error('Unknown proxy: ' + eng);
    return eng;
  }

  /* Gets an engine ready in the background so the first page opens faster. Never throws. */
  const warm = pref => detect().then(() => { if (!status.ok) return; const e = pick(pref); if (e === 'scramjet') return scramjetInit(); if (e === 'ultraviolet') return uvInit(); }).catch(() => {});

  return { detect, load, pick, warm, onOpen: fn => { openHandler = fn; }, fetch: pfetch, url: purl, src: psrc, ready: svcInit, external, sjPlugins, scramjet: scramjetInit, script: addScript, get status() { return status; }, get controller() { return controller; }, wispUrl };
})();
