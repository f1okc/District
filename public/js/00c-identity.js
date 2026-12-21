/*
  Browser identity.

  By default a site sees your own browser: its name, version and system. This lets you pick another one, so a
  site that serves a phone layout to phones, or a TV layout to a TV, serves that one. It also has a switch that
  keeps WebRTC from telling a site your real network address.

  Two halves have to agree, or a site notices:
    on the wire    the User-Agent and the "client hints" (sec-ch-ua ...) headers the server receives. Changed in
                   the tunnel's transport, just before a request leaves for the District server (wrap()).
    in the page    what the page's own scripts read: navigator.userAgent, platform, vendor, userAgentData ...
                   Changed inside every proxied page before its own scripts run (apply()).

  Works with Scramjet only. Ultraviolet and Dynamo have no hook at the right moment, so they keep showing your own
  browser (and a half-changed identity would be worse than none). Web workers keep your own browser's values too.
  This is a presentation switch for layouts and compatibility. It does not make you anonymous: the District server
  still sees your network address, and a site can tell more than the user-agent says.
*/
const Identity = (() => {
  /* The Chromium version of the real browser, so the pretend Chrome is a version this browser could really be. */
  const major = () => {
    try { const b = ((navigator.userAgentData && navigator.userAgentData.brands) || []).find(x => /^(Chromium|Google Chrome)$/.test(x.brand)); if (b) return b.version; } catch { /* ignore */ }
    const m = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent); return m ? m[1] : '140';
  };
  /* Chrome's "not a brand" entry changes between versions; reuse the real one when there is one. */
  const grease = () => {
    try { const b = ((navigator.userAgentData && navigator.userAgentData.brands) || []).find(x => !/^(Chromium|Google Chrome|Microsoft Edge|Opera|Brave)$/.test(x.brand)); if (b) return b; } catch { /* ignore */ }
    return { brand: 'Not;A=Brand', version: '99' };
  };
  const chromeHints = (v, platform, mobile, ver, arch) => ({
    brands: [grease(), { brand: 'Chromium', version: v }, { brand: 'Google Chrome', version: v }], mobile, platform, platformVersion: ver, architecture: arch, bitness: arch ? '64' : '', model: '', fullVersion: v + '.0.0.0'
  });

  const PRESETS = {
    real: { name: 'Your own browser', note: 'Sites see the browser you are really using. Nothing is changed.' },
    windows: {
      name: 'Chrome on Windows',
      make: v => ({ ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`, platform: 'Win32', vendor: 'Google Inc.', touch: 0, mobile: false, hints: chromeHints(v, 'Windows', false, '15.0.0', 'x86') })
    },
    mac: {
      name: 'Safari on a Mac',
      make: () => ({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', platform: 'MacIntel', vendor: 'Apple Computer, Inc.', touch: 0, mobile: false, hints: null })
    },
    iphone: {
      name: 'Safari on an iPhone',
      make: () => ({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', platform: 'iPhone', vendor: 'Apple Computer, Inc.', touch: 5, mobile: true, hints: null })
    },
    android: {
      name: 'Chrome on an Android phone',
      make: v => ({ ua: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Mobile Safari/537.36`, platform: 'Linux armv81', vendor: 'Google Inc.', touch: 5, mobile: true, hints: chromeHints(v, 'Android', true, '10.0.0', '') })
    },
    tv: {
      name: 'A smart TV (big-screen layout)',
      make: () => ({ ua: 'Mozilla/5.0 (Linux armv7l) Cobalt/25.lts.30.1034943-gold (unlike Gecko) v8/8.8.278.8-jit gles Starboard/15, Unknown_TV_Unknown_0/Unknown (Unknown, Unknown) Unknown', platform: 'Linux armv7l', vendor: 'Google Inc.', touch: 0, mobile: false, hints: null })
    }
  };

  const key = () => { try { const k = typeof prefs !== 'undefined' && prefs.identity; return PRESETS[k] && k !== 'real' ? k : 'real'; } catch { return 'real'; } };
  const current = () => { const k = key(); return k === 'real' ? null : { key: k, ...PRESETS[k].make(major()) }; };
  const options = () => Object.entries(PRESETS).map(([k, p]) => [k, p.name]);

  /* ---- on the wire ---- */
  const HINTS = /^(user-agent|sec-ch-ua(-.*)?)$/i;
  const quote = b => '"' + b.brand + '";v="' + b.version + '"';
  const wire = headers => {
    const id = current(); if (!id || !Array.isArray(headers)) return headers;
    const out = headers.filter(h => !(h && HINTS.test(String(h[0]))));
    out.push(['User-Agent', id.ua]);
    if (id.hints) {
      const h = id.hints;
      out.push(['sec-ch-ua', h.brands.map(quote).join(', ')], ['sec-ch-ua-mobile', h.mobile ? '?1' : '?0'], ['sec-ch-ua-platform', '"' + h.platform + '"']);
    }
    if (!out.some(h => /^accept-language$/i.test(String(h[0])))) { const l = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en-US']).slice(0, 4); out.push(['Accept-Language', l.map((x, i) => i ? x + ';q=' + (1 - i * 0.1).toFixed(1) : x).join(',')]); }
    return out;
  };
  /* Wraps a tunnel transport so every request and WebSocket it opens carries the chosen identity. The identity is read on every
     request, so changing the setting applies to the next request without restarting anything. */
  const wrap = t => new Proxy(t, {
    get(target, prop) {
      const v = Reflect.get(target, prop, target);
      if (typeof v !== 'function') return v;
      if (prop === 'request') return (remote, method, body, headers, signal) => v.call(target, remote, method, body, wire(headers), signal);
      if (prop === 'connect') return (url, protocols, headers, ...rest) => v.call(target, url, protocols, wire(headers), ...rest);
      return v.bind(target);
    }
  });

  /* ---- in the page ---- */
  const getter = (name, value) => ({ ['get ' + name]() { return value; } })['get ' + name];
  const define = (proto, name, value) => { try { Object.defineProperty(proto, name, { get: getter(name, value), set: undefined, enumerable: true, configurable: true }); } catch { /* a locked property: leave it */ } };
  const uaData = (w, id) => {
    const h = id.hints, brands = Object.freeze(h.brands.map(b => Object.freeze({ ...b })));
    const high = { architecture: h.architecture, bitness: h.bitness, brands, fullVersionList: brands.map(b => ({ brand: b.brand, version: h.fullVersion })), mobile: h.mobile, model: h.model, platform: h.platform, platformVersion: h.platformVersion, uaFullVersion: h.fullVersion, wow64: false };
    const o = {
      get brands() { return brands; }, get mobile() { return h.mobile; }, get platform() { return h.platform; },
      getHighEntropyValues(want) { const r = { brands, mobile: h.mobile, platform: h.platform }; for (const k of want || []) if (k in high) r[k] = high[k]; return Promise.resolve(r); },
      toJSON() { return { brands, mobile: h.mobile, platform: h.platform }; }
    };
    return o;
  };
  const rtcGuard = w => {
    const Native = w.RTCPeerConnection; if (!Native) return;
    const Guarded = function RTCPeerConnection(config, ...rest) { return new Native({ ...(config || {}), iceTransportPolicy: 'relay' }, ...rest); };
    Guarded.prototype = Native.prototype; Object.setPrototypeOf(Guarded, Native);
    try { w.RTCPeerConnection = Guarded; if (w.webkitRTCPeerConnection) w.webkitRTCPeerConnection = Guarded; } catch { /* locked */ }
  };
  /* Runs inside every proxied page (and the frames in it) before the page's own scripts. */
  const apply = w => {
    if (!w) return;
    try { if (typeof prefs !== 'undefined' && prefs.rtcGuard) rtcGuard(w); } catch { /* never break a page over this */ }
    const id = current(); if (!id) return;
    const proto = w.Navigator && w.Navigator.prototype; if (!proto) return;
    const ver = id.ua.replace(/^Mozilla\//, '');
    define(proto, 'userAgent', id.ua); define(proto, 'appVersion', ver); define(proto, 'platform', id.platform); define(proto, 'vendor', id.vendor); define(proto, 'maxTouchPoints', id.touch);
    if (id.hints) define(proto, 'userAgentData', uaData(w, id));
    else { try { delete proto.userAgentData; } catch { /* locked */ } }
  };

  return { current, options, wrap, wire, apply, rtcGuard, presets: PRESETS };
})();
