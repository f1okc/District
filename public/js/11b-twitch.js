/* ================= Twitch (district://twitch) =================
   The lists, search and channel details come from District's server (server/twitch.js), which asks Twitch's own API
   with the host's key. The video plays in Twitch's own embedded player, with District's controls around it.
   Following and history are kept in this browser only: District never signs in to a Twitch account. */
const TW_LANGS = [['', 'Any language'], ['en', 'English'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ru', 'Russian'], ['pl', 'Polish'], ['tr', 'Turkish'], ['ar', 'Arabic'], ['zh', 'Chinese']];
const TW_SDK = 'https://player.twitch.tv/js/embed/v1.js';
const TW_LOGIN = /^[a-z0-9_]{1,25}$/i;
const twClean = l => (Array.isArray(l) ? l : []).filter(x => x && TW_LOGIN.test(x.login || ''));
const tw = {
  built: false, view: 'home', q: '', game: null, after: '', more: false, busy: false, tok: 0, ready: false, why: '', checked: 0, at: 0,
  cur: null, player: null, playing: false, wait: 0, liveNow: [],
  follows: twClean(store.get('district.tw.follows', [])), hist: twClean(store.get('district.tw.history', [])),
  vol: Math.min(1, Math.max(0, +store.get('district.tw.vol', 0.6) || 0)), muted: store.get('district.tw.muted', false) === true
};
const twSave = () => { store.set('district.tw.follows', tw.follows); store.set('district.tw.history', tw.hist); };
const twLang = () => TW_LANGS.some(l => l[0] === prefs.twLang) ? prefs.twLang : '';
const twImg = (u, w, h) => String(u || '').replace(/%?\{width\}/, w).replace(/%?\{height\}/, h);
function twPic(url) { const im = mk('img'); im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { im.style.opacity = 0; }; if (url) DP.src(im, url); return im; }
function twFace(name, url) { const av = mk('span', 'yt-av'); av.dataset.i = (name || '?').slice(0, 1).toUpperCase(); if (url) { const x = twPic(url); x.onerror = () => x.remove(); av.append(x); } return av; }
const twUptime = started => { const s = (Date.now() - Date.parse(started)) / 1000; if (!(s > 0)) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + 'h ' : '') + m + 'm'; };
const twSecs = d => { const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
async function twApi(path) {
  const r = await fetch('/api/twitch/' + path, { cache: 'no-store' }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'offline'), { code: j.error || 'offline' });
  return j;
}

/* ---------- cards and sections ---------- */
function twStreamCard(s) {
  const c = mk('article', 'yt-card'), wrap = mk('div', 'yt-thw'), th = mk('button', 'yt-th'), live = mk('span', 'tw-badge'), v = mk('span', 'yt-du'), tx = mk('div', 'yt-ct'), b = mk('b'), n = mk('small', 'yt-chn2'), g = mk('small', 'yt-mi');
  c.dataset.key = s.login; th.type = 'button'; th.setAttribute('aria-label', 'Watch ' + s.name + ': ' + s.title);
  live.textContent = 'LIVE'; v.textContent = ytNum(s.viewers) + ' watching'; th.append(twPic(twImg(s.thumb, 440, 248)), live, v); th.addEventListener('click', () => twOpen(s));
  wrap.append(th, twFace(s.name, s.avatar)); b.textContent = s.title || s.name; n.textContent = s.name; g.textContent = s.game;
  tx.append(b, n, g); c.append(wrap, tx); return c;
}
function twCatCard(c) {
  const b = mk('button', 'tw-cat'), a = mk('span', 'tw-art'), t = mk('b'); b.type = 'button'; b.dataset.key = c.id; b.title = c.name;
  a.append(twPic(twImg(c.art, 285, 380))); t.textContent = c.name; b.append(a, t); b.addEventListener('click', () => twGo('category', c)); return b;
}
function twChanCard(c) {
  const b = mk('button', 'tw-chan'), tx = mk('span'), n = mk('b'), s = mk('small'); b.type = 'button';
  n.textContent = c.name || c.login; s.textContent = c.note != null ? c.note : c.live ? 'Live' + (c.game ? ' · ' + c.game : '') : 'Offline'; if (c.live) s.classList.add('on');
  tx.append(n, s); b.append(twFace(c.name || c.login, c.avatar), tx); b.addEventListener('click', () => twOpen(c)); return b;
}
function twVodCard(v, ch) {
  const c = mk('article', 'yt-card'), wrap = mk('div', 'yt-thw tw-vod'), th = mk('button', 'yt-th'), tx = mk('div', 'yt-ct'), b = mk('b'), m = mk('small', 'yt-mi'), secs = twSecs(v.duration);
  const open = () => twOpen({ kind: 'video', id: v.id, login: ch.login, name: ch.name, avatar: ch.avatar, title: v.title });
  th.type = 'button'; th.setAttribute('aria-label', 'Watch ' + v.title); th.append(twPic(twImg(v.thumb, 440, 248)));
  if (secs) { const du = mk('span', 'yt-du'); du.textContent = ytDur(secs); th.append(du); } th.addEventListener('click', open); wrap.append(th);
  b.textContent = v.title || 'Past broadcast'; m.textContent = [ytNum(v.views) + ' views', ytAgo(Date.parse(v.when))].filter(Boolean).join(' · ');
  tx.append(b, m); c.append(wrap, tx); return c;
}
const twGrid = (items, make, cls = 'yt-grid') => { const g = mk('div', cls); items.forEach(x => g.append(make(x))); return g; };
function twSection(title, node, onMore) {
  const s = mk('section', 'yt-sec'), h = mk('div', 'yt-sh'), t = mk('h2'); t.textContent = title; h.append(t);
  if (onMore) { const m = mk('button', 'yt-seeall'); m.type = 'button'; m.textContent = 'See all'; m.addEventListener('click', onMore); h.append(m); }
  s.append(h, node); return s;
}
function twNote(title, text, retry) {
  const d = mk('div', 'mu-empty'), b = mk('b'), p = mk('p'); b.textContent = title; p.textContent = text; d.append(b, p);
  if (retry) { const r = mk('button', 'cta'); r.type = 'button'; r.textContent = 'Try again'; r.style.marginTop = '14px'; r.addEventListener('click', retry); d.append(r); }
  return d;
}
/* shown when this District has no working Twitch key yet */
function twSetup() {
  if (tw.why === 'offline') return twNote('Couldn’t reach Twitch', 'Check your connection, then try again.', () => twCheck().then(twRender));
  const d = mk('section', 'tw-setup'), h = mk('h2'), p = mk('p'), row = mk('div', 'tw-cmd'), code = mk('code'), cp = mk('button', 'btn'), o = mk('p');
  h.textContent = tw.why === 'badkey' ? 'Twitch didn’t accept the key' : 'One quick setup to browse Twitch';
  p.textContent = 'Browsing and search need a free Twitch key on the computer that runs District. Stop District with Ctrl+C, run this command, then start it again with npm start. The Guide has every step.';
  code.textContent = 'npm run twitch:setup'; cp.type = 'button'; cp.textContent = 'Copy'; cp.addEventListener('click', () => copyText(code.textContent, () => toast('Command copied.')));
  row.append(code, cp); o.textContent = 'You can already watch any channel: type its name in the search bar and press Enter.';
  d.append(h, p, row, o); return d;
}
function twProblem(e, retry) {
  if (e && (e.code === 'nokey' || e.code === 'badkey')) { tw.ready = false; tw.why = e.code; el.twGrid.replaceChildren(twSetup()); }
  else if (e && e.code === 'slow') el.twGrid.replaceChildren(twNote('Slow down a little', 'Too many requests. Wait a minute, then try again.', retry));
  else el.twGrid.replaceChildren(twNote('Couldn’t reach Twitch', 'Check your connection, then try again.', retry));
  el.twMore.hidden = true;
}

/* ---------- following ---------- */
const twFollowing = login => tw.follows.some(f => f.login === login);
async function twLiveFollows() {
  if (!tw.ready || !tw.follows.length) { tw.liveNow = []; twPaintSide(); return []; }
  try {
    const d = await twApi('live?logins=' + tw.follows.map(f => f.login).join(','));
    tw.follows.forEach(f => { const u = d.users.find(x => x.login === f.login); if (u) { f.name = u.name; f.avatar = u.avatar; } });
    twSave(); tw.liveNow = d.streams; twPaintSide(); return d.streams;
  } catch { return null; }
}
function twPaintSide() {
  const live = tw.liveNow.filter(s => twFollowing(s.login));
  const lab = mk('div', 'yt-lab'); lab.textContent = 'Live now';
  el.twLive.hidden = !live.length;
  el.twLive.replaceChildren(lab, ...live.slice(0, 8).map(s => {
    const b = mk('button', 'tw-liverow'), n = mk('span'), v = mk('em'); b.type = 'button'; b.title = s.title; n.textContent = s.name; v.textContent = ytNum(s.viewers);
    b.append(twFace(s.name, s.avatar), n, v); b.addEventListener('click', () => twOpen(s)); return b;
  }));
}
function twFollow(c) {
  if (!c || !c.login) return;
  const on = twFollowing(c.login);
  tw.follows = on ? tw.follows.filter(f => f.login !== c.login) : [{ login: c.login, name: c.name || c.login, avatar: c.avatar || '' }, ...tw.follows].slice(0, 100);
  twSave(); toast(on ? 'Removed from Following.' : 'Added to Following.'); twPaintNav(); twPaintInfo(); twPaintSide();
  if (!on) twLiveFollows();
  if (tw.view === 'following' && el.twWatch.hidden) twRender();
}

/* ---------- views ---------- */
function twPaintTop() { el.twTop.classList.toggle('w', !el.twWatch.hidden || ['popular', 'category', 'search'].includes(tw.view)); }
function twPaintNav() {
  el.twNav.querySelectorAll('button[data-m]').forEach(b => {
    const m = b.dataset.m, on = tw.view === m || (m === 'home' && (tw.view === 'popular' || tw.view === 'search')) || (m === 'browse' && tw.view === 'category');
    b.setAttribute('aria-current', on ? 'page' : 'false');
    const n = b.querySelector('em'); if (n) n.textContent = (m === 'following' ? tw.follows.length : tw.hist.length) || '';
  });
  twPaintTop();
}
function twGo(view, game) { twCloseWatch(); tw.view = view; if (game) tw.game = game; twPaintNav(); twRender(); el.twBody.scrollTop = 0; }
function twRender() {
  const tok = ++tw.tok, v = tw.view; tw.busy = false; tw.more = false; el.twMore.hidden = true; tw.at = Date.now(); twPaintNav();
  const guard = p => p.catch(e => { if (tok === tw.tok) twProblem(e, twRender); });
  if (v === 'following') guard(twViewFollowing(tok));
  else if (v === 'history') twViewHistory();
  else if (!tw.ready) el.twGrid.replaceChildren(...(v === 'home' && tw.follows.length ? [twSetup(), twSection('Channels you follow', twGrid(tw.follows.map(f => ({ ...f, note: 'Tap to watch' })), twChanCard, 'tw-chans'))] : [twSetup()]));
  else if (v === 'home') guard(twViewHome(tok));
  else if (v === 'search') guard(twViewSearch(tok));
  else twList(true);
}
function twLangPick() {
  const s = mk('select', 'tw-sel'); s.setAttribute('aria-label', 'Stream language'); TW_LANGS.forEach(([v, n]) => s.append(new Option(n, v))); s.value = twLang();
  s.addEventListener('change', () => { setv('twLang', s.value); twRender(); }); return s;
}
function twHead(title, extra, art) {
  const h = mk('div', 'yt-head'), l = mk('div', 'tw-hl'), t = mk('h2'); t.textContent = title; if (art) { const a = mk('span', 'tw-hart'); a.append(twPic(art)); l.append(a); }
  l.append(t); h.append(l); if (extra) h.append(extra); return h;
}
async function twViewHome(tok) {
  const box = el.twGrid;
  box.replaceChildren(mk('div', 'yt-feat sk'), twSection('Popular right now', ytSkel(8)));
  const [top, cats, mine] = await Promise.all([twApi('streams?lang=' + twLang()), twApi('categories'), twLiveFollows()]);
  if (tok !== tw.tok) return;
  const feat = top.streams[0], parts = [twHead('Live on Twitch', twLangPick())];
  if (feat) {
    const d = mk('section', 'yt-feat'), th = mk('button', 'yt-fth'), live = mk('span', 'tw-badge'), tx = mk('div', 'yt-ftx'), k = mk('small'), h = mk('h1'), m = mk('p'), a = mk('div', 'yt-fact'), pb = mk('button', 'cta'), fb = mk('button', 'btn');
    th.type = pb.type = fb.type = 'button'; th.setAttribute('aria-label', 'Watch ' + feat.name); live.textContent = 'LIVE'; th.append(twPic(twImg(feat.thumb, 960, 540)), live); th.addEventListener('click', () => twOpen(feat));
    k.textContent = 'Most watched right now'; h.textContent = feat.title || feat.name; m.textContent = [feat.name, feat.game, ytNum(feat.viewers) + ' watching'].filter(Boolean).join(' · ');
    pb.append(svg('s-play'), 'Watch'); pb.addEventListener('click', () => twOpen(feat));
    fb.append(svg('i-heart'), twFollowing(feat.login) ? 'Following' : 'Follow'); fb.addEventListener('click', () => { twFollow(feat); fb.lastChild.textContent = twFollowing(feat.login) ? 'Following' : 'Follow'; });
    a.append(pb, fb); tx.append(k, h, m, a); d.append(th, tx); parts.push(d);
  }
  if (mine && mine.length) parts.push(twSection('Channels you follow, live now', twGrid(mine.slice(0, 8), twStreamCard, 'yt-grid r1'), () => twGo('following')));
  if (top.streams.length > 1) parts.push(twSection('Popular right now', twGrid(top.streams.slice(1, 9), twStreamCard, 'yt-grid r2'), () => twGo('popular')));
  if (cats.categories.length) parts.push(twSection('Top categories', twGrid(cats.categories.slice(0, 12), twCatCard, 'tw-cats r1'), () => twGo('browse')));
  if (!feat) parts.push(twNote('Nothing live in this language', 'Try another language.'));
  box.replaceChildren(...parts);
}
/* the three long lists (popular, one category, all categories) load more as you scroll */
async function twList(reset) {
  if (tw.busy && !reset) return;
  const tok = reset ? ++tw.tok : tw.tok, browse = tw.view === 'browse';
  const head = () => browse ? twHead('Categories') : tw.view === 'category' ? twHead(tw.game.name, twLangPick(), twImg(tw.game.art, 144, 192)) : twHead('Popular right now', twLangPick());
  if (reset) { tw.after = ''; el.twGrid.replaceChildren(head(), ytSkel(12)); el.twMore.hidden = true; }
  tw.busy = true;
  try {
    const d = await twApi(browse ? 'categories?after=' + enc(tw.after) : 'streams?lang=' + twLang() + '&game=' + (tw.view === 'category' ? tw.game.id : '') + '&after=' + enc(tw.after));
    if (tok !== tw.tok) return;
    let grid = el.twGrid.querySelector('[data-list]');
    if (reset || !grid) { grid = mk('div', browse ? 'tw-cats' : 'yt-grid'); grid.dataset.list = '1'; el.twGrid.replaceChildren(head(), grid); }
    const seen = new Set([...grid.children].map(n => n.dataset.key));
    (browse ? d.categories : d.streams).forEach(x => { if (!seen.has(browse ? x.id : x.login)) grid.append(browse ? twCatCard(x) : twStreamCard(x)); });
    tw.after = d.after; tw.more = !!d.after;
    if (!grid.children.length) el.twGrid.append(twNote('Nothing live here right now', 'Try another category or language.'));
  } catch (e) { if (tok === tw.tok) { tw.more = false; twProblem(e, () => twList(true)); } }
  if (tok === tw.tok) { tw.busy = false; el.twMore.hidden = !tw.more; }
}
async function twViewSearch(tok) {
  const head = () => twHead('Results for “' + tw.q + '”');
  el.twGrid.replaceChildren(head(), ytSkel(8));
  const d = await twApi('search?q=' + enc(tw.q));
  if (tok !== tw.tok) return;
  const parts = [head()];
  if (d.channels.length) parts.push(twSection('Channels', twGrid([...d.channels].sort((a, b) => b.live - a.live), twChanCard, 'tw-chans')));
  if (d.categories.length) parts.push(twSection('Categories', twGrid(d.categories, twCatCard, 'tw-cats')));
  if (parts.length === 1) parts.push(twNote('Nothing found', 'Try a different search.'));
  el.twGrid.replaceChildren(...parts);
}
async function twViewFollowing(tok) {
  const note = mk('small', 'tw-hint'); note.textContent = 'Saved in this browser, not on your Twitch account.';
  const head = () => twHead('Following', note);
  if (!tw.follows.length) { el.twGrid.replaceChildren(head(), twNote('You’re not following anyone yet', 'Open a channel and press Follow to keep it here.')); return; }
  if (tw.ready) el.twGrid.replaceChildren(head(), ytSkel(4));
  const live = await twLiveFollows();
  if (tok !== tw.tok) return;
  const known = tw.ready && live, on = live || [], off = tw.follows.filter(f => !on.some(s => s.login === f.login));
  const parts = [head()];
  if (on.length) parts.push(twSection('Live now', twGrid(on, twStreamCard)));
  if (off.length) parts.push(twSection(known ? 'Offline' : 'Your channels', twGrid(off.map(f => ({ ...f, note: known ? 'Offline' : 'Tap to watch' })), twChanCard, 'tw-chans')));
  el.twGrid.replaceChildren(...parts);
}
function twViewHistory() {
  let clear = null;
  if (tw.hist.length) { clear = mk('button', 'btn'); clear.type = 'button'; clear.textContent = 'Clear all'; clear.addEventListener('click', async () => { if (await ask('Clear watch history?', 'This can’t be undone.', 'Clear')) { tw.hist = []; twSave(); twRender(); } }); }
  const items = tw.hist.map(h => ({ ...h, note: (h.kind === 'video' ? 'Past broadcast' : 'Channel') + (h.title ? ' · ' + h.title : '') }));
  el.twGrid.replaceChildren(twHead('Watch history', clear), items.length ? twGrid(items, twChanCard, 'tw-chans') : twNote('Nothing watched yet', 'Channels you watch show up here.'));
}

/* ---------- watching ---------- */
let twSdkP = null;
function twSdk() {
  return twSdkP || (twSdkP = new Promise((res, rej) => {
    if (window.Twitch && Twitch.Player) { res(); return; }
    const sc = document.createElement('script'), no = () => { twSdkP = null; sc.remove(); rej(new Error('blocked')); };
    sc.src = TW_SDK; sc.onload = () => (window.Twitch && Twitch.Player ? res() : no()); sc.onerror = no; document.head.append(sc);
  }));
}
/* Twitch only allows its player on an https page, or on localhost while you run District yourself */
const twCanEmbed = () => location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
function twRemember(c) {
  if (prefs.twHistory === false || !c.login) return;
  const id = c.kind === 'video' ? c.id : '';
  tw.hist = [{ kind: c.kind, id, login: c.login, name: c.name, avatar: c.avatar, title: c.title, at: Date.now() }, ...tw.hist.filter(x => !(x.login === c.login && x.kind === c.kind && x.id === id))].slice(0, 60);
  twSave(); twPaintNav();
}
function twOpen(t) {
  const c = { kind: t.kind === 'video' ? 'video' : 'live', id: t.kind === 'video' ? String(t.id || '').replace(/\D/g, '') : '', login: String(t.login || '').toLowerCase(), name: t.name || t.login || '', avatar: t.avatar || '', title: t.title || '', game: t.game || '', gameId: t.gameId || '', viewers: t.viewers, started: t.started || '' };
  tw.cur = c; el.twWatch.hidden = false; el.twBody.hidden = true; twPaintTop();
  twPaintInfo(); el.twAbout.hidden = true; el.twVodsHead.hidden = true; el.twVods.replaceChildren(); el.twUp.replaceChildren(); el.twWScroll.scrollTop = 0;
  twRemember(c); twPlay(); if (tw.ready && c.login) twDetails(c);
}
function twPaintInfo() {
  const c = tw.cur; if (!c) return;
  el.twWTitle.textContent = c.title || c.name || 'Past broadcast'; el.twChan.textContent = c.name;
  el.twSubs.textContent = c.kind === 'video' ? 'Past broadcast' : c.offline ? 'Offline right now' : [c.viewers != null ? ytNum(c.viewers) + ' watching' : '', c.started ? 'live for ' + twUptime(c.started) : ''].filter(Boolean).join(' · ');
  el.twGame.hidden = !c.game; el.twGame.textContent = c.game;
  const f = twFace(c.name, c.avatar); el.twAv.dataset.i = f.dataset.i; el.twAv.replaceChildren(...f.childNodes);
  const on = twFollowing(c.login); el.twFollow.hidden = !c.login; el.twFollow.setAttribute('aria-pressed', on); el.twFollow.lastChild.textContent = on ? 'Following' : 'Follow';
}
async function twDetails(c) {
  const none = text => Object.assign(mk('p', 'yt-none'), { textContent: text });
  try {
    const d = await twApi('channel?login=' + enc(c.login)); if (tw.cur !== c) return;
    c.name = d.channel.name; c.avatar = d.channel.avatar;
    if (c.kind === 'live') {
      if (d.stream) Object.assign(c, { title: d.stream.title, game: d.stream.game, gameId: d.stream.gameId, viewers: d.stream.viewers, started: d.stream.started, offline: false });
      else Object.assign(c, { title: (d.last && d.last.title) || c.name, game: (d.last && d.last.game) || '', gameId: (d.last && d.last.gameId) || '', viewers: null, started: '', offline: true });
    }
    twPaintInfo(); el.twAbout.textContent = d.channel.about || ''; el.twAbout.hidden = !d.channel.about;
    el.twVodsHead.hidden = false; el.twVods.replaceChildren(...(d.videos.length ? d.videos.map(v => twVodCard(v, c)) : [none('No past broadcasts to show.')]));
    const f = tw.follows.find(x => x.login === c.login); if (f) { f.name = c.name; f.avatar = c.avatar; }
    twRemember(c);
    const more = await twApi('streams?game=' + enc(c.gameId || '') + '&lang=' + twLang()); if (tw.cur !== c) return;
    const others = more.streams.filter(s => s.login !== c.login).slice(0, 14);
    el.twUp.replaceChildren(...(others.length ? others.map(s => { const card = twStreamCard(s); card.classList.add('sd'); return card; }) : [none('No other streams right now.')]));
  } catch (e) {
    if (tw.cur !== c) return;
    if (e.code === 'missing') twShowError('There’s no Twitch channel called “' + c.login + '”.');
    else el.twUp.replaceChildren(none('Details aren’t available right now. The stream can still play.'));
  }
}
async function twPlay() {
  const c = tw.cur; clearTimeout(tw.wait); tw.player = null; tw.playing = false; el.twFrame.replaceChildren(); el.twErr.hidden = true; el.twQual.hidden = true; twPaintBar();
  if (!twCanEmbed()) { twShowError('Twitch only plays when District is opened at http://localhost:3000, or on an https website.'); return; }
  try { await twSdk(); } catch { if (tw.cur === c) twShowError(); return; }
  if (tw.cur !== c) return;
  el.twFrame.replaceChildren(Object.assign(mk('div'), { id: 'tw-player' }));
  let p, ready = false;
  try { p = new Twitch.Player('tw-player', { width: '100%', height: '100%', parent: [location.hostname], autoplay: true, ...(c.kind === 'video' ? { video: c.id } : { channel: c.login }) }); }
  catch { twShowError(); return; }
  tw.player = p;
  const on = (name, fn) => p.addEventListener(Twitch.Player[name], () => { if (tw.player === p) fn(); });
  tw.wait = setTimeout(() => { if (tw.player === p && !ready) twShowError(); }, 12000);
  on('READY', () => { ready = true; clearTimeout(tw.wait); p.setVolume(tw.vol); p.setMuted(tw.muted); twPaintBar(); });
  on('PLAYING', () => { tw.playing = true; twPauseOthers(); twPaintBar(); twPaintQualities(); });
  ['PAUSE', 'ENDED', 'OFFLINE', 'PLAYBACK_BLOCKED'].forEach(n => on(n, () => { tw.playing = false; twPaintBar(); }));
  twPaintBar();
}
function twShowError(message) {
  clearTimeout(tw.wait); tw.player = null; tw.playing = false; el.twFrame.replaceChildren(); el.twQual.hidden = true;
  el.twErrText.textContent = message || 'Your network may be blocking Twitch’s player. You can open the channel on Twitch through District instead.';
  el.twErr.hidden = false; twPaintBar();
}
/* the fallback: Twitch's own website, loaded through District's proxy */
function twViaProxy() {
  const c = tw.cur; if (!c) return;
  const url = c.kind === 'video' ? 'https://www.twitch.tv/videos/' + c.id : 'https://www.twitch.tv/' + c.login;
  twCloseWatch(); if (prefs.tabsBar) newTab(true); goTo({ url, label: c.name || 'Twitch' });
}
function twPaintBar() {
  const p = tw.player, silent = tw.muted || !tw.vol;
  el.twPp.replaceChildren(svg(tw.playing ? 'i-pause' : 'i-play')); el.twPp.setAttribute('aria-label', tw.playing ? 'Pause' : 'Play');
  el.twMute.replaceChildren(svg(silent ? 'i-volume-x' : 'i-volume-2')); el.twMute.setAttribute('aria-label', silent ? 'Unmute' : 'Mute');
  el.twVol.value = tw.muted ? 0 : Math.round(tw.vol * 100);
  el.twPp.disabled = el.twMute.disabled = el.twVol.disabled = !p;
}
function twPaintQualities() {
  let list = [], now = '';
  try { list = tw.player.getQualities() || []; now = tw.player.getQuality ? tw.player.getQuality() : ''; } catch { /* not ready */ }
  el.twQual.hidden = list.length < 2; if (el.twQual.hidden) return;
  el.twQual.replaceChildren(...list.map(q => typeof q === 'string' ? new Option(q, q) : new Option(q.name || q.group, q.group || q.name)));
  if (now && [...el.twQual.options].some(o => o.value === now)) el.twQual.value = now;
}
function twSound(vol, muted) {
  tw.vol = vol; tw.muted = muted; store.set('district.tw.vol', vol); store.set('district.tw.muted', muted);
  try { if (tw.player) { tw.player.setMuted(muted); tw.player.setVolume(vol); } } catch { /* not ready */ }
  twPaintBar();
}
/* only one thing makes noise at a time */
function twPauseOthers() { if (mp.playing) engPause(); try { if (yv.player && yv.player.pauseVideo) yv.player.pauseVideo(); } catch { /* not ready */ } el.ytVideo.pause(); }
function twPause() { if (tw.player && tw.playing) { try { tw.player.pause(); } catch { /* not ready */ } } }
function twCloseWatch() {
  if (el.twWatch.hidden) return;
  clearTimeout(tw.wait); tw.player = null; tw.playing = false; tw.cur = null; el.twFrame.replaceChildren(); el.twErr.hidden = true;
  el.twWatch.hidden = true; el.twBody.hidden = false; twPaintTop();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function twStop() { if (tw.built) twCloseWatch(); }

/* ---------- page ---------- */
async function twCheck() {
  tw.checked = Date.now(); const was = tw.ready + tw.why;
  try { const s = await twApi('status'); tw.ready = !!s.ready; tw.why = s.reason || ''; } catch { tw.ready = false; tw.why = 'offline'; }
  return was !== tw.ready + tw.why;
}
function twSearch(raw) {
  const q = String(raw || '').trim(); if (!q) return;
  let m;
  if ((m = q.match(/twitch\.tv\/videos\/(\d+)/i))) { twOpen({ kind: 'video', id: m[1] }); return; }
  if ((m = q.match(/twitch\.tv\/([a-z0-9_]{1,25})\/?(?:[?#]|$)/i))) { twOpen({ login: m[1], name: m[1] }); return; }
  if (!tw.ready) { const name = q.replace(/^@/, ''); if (TW_LOGIN.test(name)) twOpen({ login: name, name }); else toast('Type the channel’s name exactly, with no spaces.'); return; }
  tw.q = q; twGo('search');
}
function twBack() {
  if (!el.twWatch.hidden) { twCloseWatch(); if (tw.view === 'history' || tw.view === 'following') twRender(); return; }
  if (tw.view === 'category') twGo('browse'); else if (tw.view === 'search' || tw.view === 'popular') { el.twQ.value = ''; twGo('home'); }
}
function twBuild() {
  tw.built = true; ['layout-grid', 'heart', 'share-2', 'external-link', 'maximize', 'play', 'pause', 'volume-2', 'volume-x'].forEach(luSym);
  el.twForm.addEventListener('submit', e => { e.preventDefault(); twSearch(el.twQ.value); });
  el.twNav.querySelectorAll('button[data-m]').forEach(b => b.addEventListener('click', () => twGo(b.dataset.m)));
  el.twBack.addEventListener('click', twBack);
  el.twBody.addEventListener('scroll', () => { if (tw.more && !tw.busy && ['popular', 'category', 'browse'].includes(tw.view) && el.twBody.scrollTop + el.twBody.clientHeight > el.twBody.scrollHeight - 700) twList(false); });
  el.twPp.addEventListener('click', () => { try { if (tw.playing) tw.player.pause(); else tw.player.play(); } catch { /* not ready */ } });
  el.twMute.addEventListener('click', () => twSound(tw.vol || 0.6, !(tw.muted || !tw.vol)));
  el.twVol.addEventListener('input', () => twSound(el.twVol.value / 100, false));
  el.twQual.addEventListener('change', () => { try { tw.player.setQuality(el.twQual.value); } catch { /* not ready */ } });
  el.twTheater.addEventListener('click', () => { el.twWatch.classList.toggle('theater'); el.twTheater.setAttribute('aria-pressed', el.twWatch.classList.contains('theater')); });
  el.twFull.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (el.twPwrap.requestFullscreen) el.twPwrap.requestFullscreen().catch(() => {}); });
  el.twFollow.addEventListener('click', () => twFollow(tw.cur));
  el.twShare.addEventListener('click', () => { const c = tw.cur; if (c) copyText(c.kind === 'video' ? 'https://www.twitch.tv/videos/' + c.id : 'https://www.twitch.tv/' + c.login, () => toast('Link copied.')); });
  el.twGame.addEventListener('click', () => { const c = tw.cur; if (c && c.gameId && tw.ready) twGo('category', { id: c.gameId, name: c.game, art: '' }); });
  el.twOpen.addEventListener('click', twViaProxy); el.twErrOpen.addEventListener('click', twViaProxy);
  muAudio.addEventListener('play', twPause); el.ytVideo.addEventListener('play', twPause);
  document.addEventListener('keydown', e => { if (!visUrlNow(TWITCH_URL)) return; if (e.key === '/' && !e.target.matches('input,textarea,select')) { e.preventDefault(); el.twQ.focus(); } });
  setInterval(() => { if (!document.hidden && visUrlNow(TWITCH_URL)) twLiveFollows(); }, 120000);
  el.twGrid.replaceChildren(ytSkel(8)); twPaintNav(); twPaintBar();
  twCheck().then(() => { if (el.twWatch.hidden) twRender(); if (tw.view !== 'home' && tw.view !== 'following') twLiveFollows(); });
}
function twitchShow() {
  if (!tw.built) { twBuild(); return; }
  if (!tw.ready && Date.now() - tw.checked > 5000) twCheck().then(changed => { if (changed && el.twWatch.hidden) twRender(); });
  else if (tw.ready && el.twWatch.hidden && Date.now() - tw.at > 180000 && (tw.view === 'home' || tw.view === 'following')) twRender();
}
