function luSym(name) {
  const id = 'i-' + name; if (!LUCIDE[name] || document.getElementById(id)) return;
  const sym = document.createElementNS(NS, 'symbol'); sym.id = id; sym.setAttribute('viewBox', '0 0 24 24'); sym.innerHTML = LUCIDE[name];
  document.getElementById('sprite').append(sym);
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const finePointer = () => matchMedia('(pointer:fine)').matches;
const isIcon = s => typeof s === 'string' && /^(?:[sl]-[a-z]+|i-[a-z0-9-]+)$/.test(s);
function svg(id) {
  const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  if (id.startsWith('i-')) luSym(id.slice(2));
  s.setAttribute('class', 'i' + (/^[si]-/.test(id) ? ' s' : '')); u.setAttribute('href', '#' + id); s.append(u); return s;
}
function setIcon(svgEl, id) { if (id.startsWith('i-')) luSym(id.slice(2)); svgEl.setAttribute('class', 'i' + (/^[si]-/.test(id) ? ' s' : '')); svgEl.firstChild.setAttribute('href', '#' + id); }
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function normUrl(v) {
  v = v.trim(); if (!v) return null;
  const di = parseDistrict(v);
  if (di) return di;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
  try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch { return null; }
}
const toUrl = q => !/\s/.test(q) && (/^(https?:\/\/|www\.)\S+/i.test(q) || /^([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(q)) ? normUrl(q) : null;
/* A frame address is either a plain URL, or px:<engine>:<URL> meaning "open this through a proxy engine" (see 00-proxy.js). */
function loadFrame(f, url, t, e) {
  const m = /^px:([a-z]+):([\s\S]*)$/.exec(url);
  if (!m) { f.src = url; return; }
  DP.load(f, m[1], m[2]).catch(err => { if (t.wid && f.dataset.u === url) failLoad(t, e, 'proxy', err && err.message ? err.message : 'The proxy could not start.', url); });
  /* The engine can start fine and still show its own error page for the site (it can't reach it, or the tunnel was refused). Give that a code too. */
  f._fw = { t, e };   // the tab and history entry this frame is showing now
  if (!f._faultWatch) {
    f._faultWatch = true;
    f.addEventListener('load', () => {
      let msg = null;
      try { msg = Faults.fromFrame(f.contentDocument && f.contentDocument.body ? f.contentDocument.body.innerText : '', f.contentWindow.location.href); } catch { /* not readable */ }
      const w = f._fw; if (msg && w && w.t.wid && /^px:/.test(f.dataset.u || '')) failLoad(w.t, w.e, 'frame', msg, f.dataset.u);
    });
  }
}
function frameUrl(u, direct, px) {
  try {
    const x = new URL(u);
    if (!direct && prefs.proxyOn && /^https?:$/.test(x.protocol)) return 'px:' + (px || prefs.proxyEngine || 'auto') + ':' + x.href; // loadFrame() turns this into the real address
  } catch { /* keep as is */ }
  return u;
}
let enterRef = null;
function leave(node, done) { if (!node) return done(); node.classList.add('leaving'); setTimeout(done, 190); }

/* Tabs: each tab has its own frame and its own history of { url, label, q, engine, icon } entries (url '' = start page) */
let tabs = [], cur = null, uid = 0, defEngine = 'google', chipTimer;
const entry = () => cur.entries[cur.i];
const favUrls = u => { try { const x = new URL(u); return ['https://www.google.com/s2/favicons?sz=64&domain=' + x.hostname, 'https://icons.duckduckgo.com/ip3/' + x.hostname + '.ico', x.origin + '/favicon.ico']; } catch { return []; } };
const favSite = te => te.url && /^https?:/.test(te.url) && !(te.q && te.engine) ? te.url : '';
function tabFavicon(t, te) {
  const u = favSite(te), key = u ? new URL(u).hostname : '';
  if (t.favKey === key) return; t.favKey = key;
  if (!key) { t.fav.hidden = true; t.fav.removeAttribute('src'); t.main.firstChild.style.display = ''; return; }
  t.favList = favUrls(u); t.favI = 0; t.fav.hidden = true; DP.src(t.fav, t.favList[0]);
}
const tabIcon = e => !e.url ? 's-home' : e.q && e.engine && ENGINES[e.engine] ? ENGINES[e.engine].logo : e.icon || 's-ext';

function newTab(activate = true) {
  if (tabs.length >= CONFIG.maxTabs) { toast('Close a tab before opening another.'); return cur; }
  const t = { id: ++uid, engine: defEngine, entries: [{ url: '' }], i: 0, frame: null, loading: false, born: Date.now(), seen: Date.now() };
  const n = document.createElement('div'); n.className = 'tab';
  const m = document.createElement('button'); m.type = 'button'; m.className = 'tab-main'; const fav = document.createElement('img'); fav.className = 'fav'; fav.alt = ''; fav.hidden = true; fav.referrerPolicy = 'no-referrer';
  m.append(svg('s-home'), fav, document.createElement('span'));
  const x = document.createElement('button'); x.type = 'button'; x.className = 'icon-btn'; x.setAttribute('aria-label', 'Close tab'); x.append(svg('s-x'));
  m.addEventListener('click', () => select(t));
  x.addEventListener('click', e => { e.stopPropagation(); closeTab(t); });
  n.addEventListener('auxclick', e => { if (e.button === 1) { e.preventDefault(); closeTab(t); } });
  t.fav = fav; fav.addEventListener('load', () => { fav.hidden = false; m.firstChild.style.display = 'none'; });
  fav.addEventListener('error', () => { const nx = t.favList && t.favList[++t.favI]; if (nx) DP.src(fav, nx); else { fav.hidden = true; m.firstChild.style.display = ''; } });
  n.append(m, x); t.node = n; t.main = m; tabs.push(t); el.tabs.insertBefore(n, el.tabNew);
  if (activate) select(t);
  return t;
}
function select(t) { if (split && !split.includes(t)) split = null; if (cur) cur.seen = Date.now(); cur = t; t.seen = Date.now(); el.q.value = t.draft || ''; el.clear.hidden = !el.q.value; showMsg(''); closePop(); render(); if (!entry().url && finePointer()) el.q.focus({ preventScroll: true }); }
let closedTabs = [];
function closeTab(t) {
  if (t.closing) return; t.closing = true;
  if (t.entries.length > 1 || t.entries[0].url) { closedTabs.unshift({ entries: t.entries.map(x => ({ ...x })), i: t.i, engine: t.engine }); closedTabs.length = Math.min(closedTabs.length, 10); }
  if (split && split.includes(t)) split = null;
  const idx = tabs.indexOf(t), next = tabs.length === 1 ? newTab(false) : tabs[idx + 1] || tabs[idx - 1];
  tabs.splice(tabs.indexOf(t), 1);
  t.node.classList.add('out'); setTimeout(() => t.node.remove(), 210);
  if (t.frame) t.frame.remove();
  if (t === cur) select(next); else render();
}

/* Navigation */
function goTo(e) {
  const t = cur; t.entries = t.entries.slice(0, t.i + 1);
  if (t.entries[t.i].url !== e.url) { t.entries.push(e); t.i++; }
  if (e.url && !isInternal(e.url)) logPage(e);
  render();
}
function search(raw) {
  if (plusImgs.length) { plusSend(raw); return; }
  const q = raw.trim();
  if (!q) { showMsg('Type something to search.'); focusSearch(); return; }
  hideSugg(); showMsg('');
  const di = parseDistrict(q);
  if (di) { el.q.value = ''; el.clear.hidden = true; cur.draft = ''; openInternal(di); return; }
  const u = toUrl(q);
  if (u) goTo({ url: u, label: hostOf(u) });
  else { addRecent(q); goTo({ url: ENGINES[cur.engine].web(q), q, engine: cur.engine, label: q }); }
  el.q.value = ''; el.clear.hidden = true; cur.draft = '';
  el.go.classList.add('ack'); setTimeout(() => el.go.classList.remove('ack'), 160);
  if (!finePointer()) { el.q.blur(); el.omni.blur(); }
}
el.aiMode.addEventListener('click', () => {
  if (plusImgs.length) { plusSend(el.q.value); return; }
  const q = el.q.value.trim(), t = aiTarget(q);
  hideSugg(); showMsg('');
  if (t.internal) openInternal(t.internal); else goTo({ url: t.url, q: t.q, engine: t.engine, label: t.label });
  el.q.value = ''; el.clear.hidden = true; if (cur) cur.draft = '';
});
function goHome() { goTo({ url: '' }); if (finePointer()) el.q.focus({ preventScroll: true }); }
function step(d) { const i = cur.i + d; if (i >= 0 && i < cur.entries.length) { cur.i = i; render(); } }

/* Following the page. A proxied page can move by itself: you click a link, a site redirects you, a script changes the address.
   follow() reads where the frame really is (DP.where) and brings the address bar, tab and history along:
     - the first time an address finishes loading, a different final address (a redirect) replaces it in place
     - after that, a new address is a new history step (so Back works). Small changes replace the step instead of adding one:
       only the #part, only the ?query of the same page, a script that moves the page on without any click or key press since it loaded, and a page that
       rewrites its address again and again (a map being dragged).
   A frame that is still loading something else is not read: until it loads, its old page's address would look like a move. */
const stripHash = u => { try { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); } catch { return u; } };
const sameAddress = (a, b) => stripHash(a) === stripHash(b);
const pathOf = u => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return u; } };
/* When did the visitor last click or press a key in the page? (A page that moves on with none of that is a script redirecting.) */
function watchGestures(f) {
  try {
    const d = f.contentDocument; if (!d || d.__dpGest) return; d.__dpGest = true;
    ['pointerdown', 'keydown', 'click', 'submit'].forEach(n => d.addEventListener(n, () => { f._dpGesture = Date.now(); }, true));
  } catch { /* a page outside the proxy */ }
}
function follow(t, onLoad) {
  const f = t.frame, e = t.entries[t.i];
  if (!f || !e || !e.url || t.err || isInternal(e.url) || !/^px:/.test(f.dataset.u || '')) return;
  const real = DP.where(f); if (!real) return;
  watchGestures(f);
  if (t.fe !== e) { t.fe = e; t.fl = false; t.fu = ''; }        // a different history entry: nothing seen yet
  if (!t.fl && !onLoad) return;                                   // wait for the page to finish loading first
  if (real === t.fu && t.fl) return;
  t.fu = real;
  const now = Date.now();
  const replace = () => {                                         // this history step now stands for another address
    const old = e.url; e.url = real; if (!e.q) e.label = hostOf(real);
    if (!sameAddress(real, old)) { pageLog = pageLog.filter(p => p.url !== old); logPage(e); }
    f.dataset.u = frameUrl(real, e.direct, e.px); render();       // (the frame is already there: render() must not load it again)
  };
  if (!t.fl) {                                                    // first load of this entry
    t.fl = true; t.ft = now;
    if (real !== e.url && !sameAddress(real, e.url)) replace();
    return;
  }
  if (real === e.url) return;
  const script = !(f._dpGesture > t.ft);                          // nobody clicked or typed since this page loaded: it moved by itself
  if (sameAddress(real, e.url) || script || (!onLoad && (now - (t.fp || 0) < 1500 || pathOf(real) === pathOf(e.url)))) { replace(); return; }
  const ne = { url: real, label: hostOf(real) }; if (e.px) ne.px = e.px;
  t.entries = t.entries.slice(0, t.i + 1); t.entries.push(ne); t.i++;
  t.fe = ne; t.fl = true; t.fu = real; t.ft = now; if (!onLoad) t.fp = now;
  f.dataset.u = frameUrl(real, false, ne.px);
  logPage(ne); render();
}
setInterval(() => { if (document.hidden || !cur) return; for (const t of (split || [cur])) { try { follow(t, false); } catch { /* a frame that is closing */ } } }, 500);

function frameFor(t) {
  if (t.frame) return t.frame;
  const f = document.createElement('iframe'); f.className = 'pane'; f.title = 'Page';
  f.addEventListener('load', () => {
    t.loading = false; clearTimeout(t.wt);
    if (t.err && t.err.kind === 'timeout') { t.err = null; render(); } else if (t === cur) syncProgress();
    try { follow(t, true); } catch { /* never let this break a page */ }
  });
  t.asleep = false; el.panes.append(f); return t.frame = f;
}
let ldT = 0, ldOn = false, ldSince = 0;
const ldWant = () => !!cur && cur.loading && prefs.loadAnim && !cur.err && !!entry().url && !isInternal(entry().url);
function syncLoader() {
  if (ldWant()) {
    const u = entry().url, h = hostOf(u); el.ldHost.textContent = h;
    if (el.ldFav.dataset.h !== h) { el.ldFav.dataset.h = h; el.ldFav.hidden = true; el.ldFav.onload = () => { el.ldFav.hidden = false; }; el.ldFav.onerror = () => { el.ldFav.hidden = true; }; DP.src(el.ldFav, favUrls(u)[0] || ''); }
    if (!ldOn && !ldT) ldT = setTimeout(() => { ldT = 0; if (ldWant()) { ldOn = true; ldSince = Date.now(); el.loadscreen.classList.add('on'); } }, 180);
  } else {
    clearTimeout(ldT); ldT = 0;
    if (ldOn) setTimeout(() => { if (!ldWant()) { ldOn = false; el.loadscreen.classList.remove('on'); } }, Math.max(0, 400 - (Date.now() - ldSince)));
  }
}
function syncProgress() { el.progress.classList.toggle('on', !!cur && cur.loading); syncLoader(); }
function showChip(on) { clearTimeout(chipTimer); el.chip.classList.toggle('on', on); if (on) chipTimer = setTimeout(() => el.chip.classList.remove('on'), 7000); }

const prettyUrl = u => { try { const x = new URL(u); return x.host.replace(/^www\./, '') + (x.pathname === '/' && !x.search && !x.hash ? '' : x.pathname + x.search + x.hash); } catch { return u; } };
function omniShow(e, internal) {
  const full = !e.url ? '' : internal ? 'district://' + e.url.slice(9) : e.url;
  el.omni.dataset.full = full;
  el.omni.value = !full || internal || document.activeElement === el.omni ? full : prettyUrl(full);
}
el.omni.addEventListener('focus', () => { const f = el.omni.dataset.full; if (f && el.omni.value === prettyUrl(f)) { el.omni.value = f; el.omni.select(); } });
el.omni.addEventListener('blur', () => { const f = el.omni.dataset.full; if (f && el.omni.value === f && !f.startsWith('district://')) el.omni.value = prettyUrl(f); });
el.q.addEventListener('input', () => { if (document.activeElement === el.q && !entry().url && document.activeElement !== el.omni) el.omni.value = el.q.value; });
function render() {
  tabs.forEach(t => { if (t.err && t.err.url !== t.entries[t.i].url) t.err = null; });
  if (split && (!split.includes(cur) || !split.every(t => tabs.includes(t)) || paneKey(split[0]) === paneKey(split[1]))) split = null;
  const e = entry(), start = !e.url, internal = isInternal(e.url);
  let fresh = false;
  if (!start && !internal) {
    if (e.engine) cur.engine = e.engine;
    const f = frameFor(cur), url = frameUrl(e.url, e.direct, e.px);
    if (f.dataset.u !== url) { f.dataset.u = url; cur.fe = e; cur.fl = false; cur.fu = ''; loadFrame(f, url, cur, e); cur.loading = true; fresh = true; watchLoad(cur, e, url); }
    el.chipLink.href = e.url;
  }
  tabs.forEach(t => {
    const te = t.entries[t.i], on = t === cur;
    t.node.classList.toggle('on', on || (!!split && split.includes(t)));
    if (on) t.main.setAttribute('aria-current', 'page'); else t.main.removeAttribute('aria-current');
    t.main.lastChild.textContent = te.url ? te.label || hostOf(te.url) : 'New Tab';
    setIcon(t.main.firstChild, tabIcon(te)); tabFavicon(t, te);
  });
  const vis = split || [cur], seen = new Map();
  vis.forEach((t, i) => { const pn = paneOf(t); if (pn) seen.set(pn, split ? (i ? 'r' : 'l') : ''); });
  [el.start, el.settingsPage, el.aboutPage, el.aiPage, el.gamesPage, el.musicPage, el.youtubePage, el.docsPage, el.contactPage, ...Object.values(soonPane), ...Object.values(appPane), ...tabs.map(t => t.frame).filter(Boolean), ...tabs.map(t => t.errNode).filter(Boolean)].forEach(pn => {
    const sd = seen.get(pn); pn.classList.toggle('show', sd !== undefined);
    if (sd) pn.dataset.side = sd; else delete pn.dataset.side;
  });
  const visUrl = u => vis.some(t => t.entries[t.i].url === u);
  const startKey = vis.map(t => t.entries[t.i].url ? '' : (t.sid || (t.sid = ++splashSid)) + ':' + t.i).join('|'), startShown = !!startKey.replace(/\|/g, '');
  if (startShown && startKey !== splashKey) splashNext(); splashKey = startKey; splashWas = startShown;
  el.panes.classList.toggle('is-split', !!split); el.splitbar.hidden = el.splheads.hidden = !split; el.sideSplit.setAttribute('aria-pressed', !!split);
  if (split) [el.splHl, el.splHr].forEach((h, i) => { const t = split[i], te = t.entries[t.i]; h.lastChild.textContent = te.url ? te.label || hostOf(te.url) : 'New Tab'; setIcon(h.firstChild, tabIcon(te)); h.setAttribute('aria-pressed', t === cur); });
  if (visUrl(AI_URL)) aiShow();
  aiWas = visUrl(AI_URL);
  const gUrl = vis.map(t => t.entries[t.i].url).find(isGamesPane);
  if (gUrl) { gamesShow(); gmSync(gUrl); }
  else { gmSeen = false; if (!tabs.some(t => isGamesPane(t.entries[t.i].url))) { if (!el.gmPlay.hidden) gmClose(true); else if (gmReady && (gmGenre !== 'all' || el.gmQ.value)) gmClose(true); } }
  if (visUrl(MUSIC_URL)) musicShow();
  if (visUrl(YOUTUBE_URL)) youtubeShow();
  if (!tabs.some(t => t.entries[t.i].url === YOUTUBE_URL)) ytStop();
  Object.keys(APP).forEach(pg => { if (visUrl('district:' + pg)) appShow(pg); });
  if (visUrl(ABOUT)) aboutShow();
  if (visUrl(CONTACT_URL) && APP_PAGES.contact) APP_PAGES.contact.show();
  if (visUrl(INTERNAL)) { syncSettings(); renderHist(); }
  showChip(fresh); syncProgress();
  omniShow(e, internal);
  el.back.disabled = cur.i === 0; el.fwd.disabled = cur.i >= cur.entries.length - 1;
  el.reload.disabled = start || internal;
  el.sideHome.setAttribute('aria-current', start ? 'page' : 'false'); paintSideCurrent();
  refreshTitle();
  paintEngine(); syncStar();
  if (!el.findbar.hidden) fbRun();
}

