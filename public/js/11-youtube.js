/* ================= YouTube (district://youtube) ================= */
const YT_CATS = [
  { n: 'Trending', t: '', i: 'i-flame', h: 8 }, { n: 'Music', t: 'Music', f: 'official music video', i: 'i-music', h: 330 }, { n: 'Gaming', t: 'Gaming', f: 'gameplay highlights', i: 'i-gamepad-2', h: 150 }, { n: 'News', t: 'News', f: 'news report', i: 'i-newspaper', h: 210 }, { n: 'Movies', t: 'Movies', f: 'official movie trailer', i: 'i-clapperboard', h: 20 },
  { n: 'Learning', q: 'educational explained simply', i: 'i-graduation-cap', h: 45 }, { n: 'Science', q: 'science experiments', i: 'i-flask-conical', h: 190 }, { n: 'Tech', q: 'tech reviews', i: 'i-cpu', h: 260 }, { n: 'Sports', q: 'sports highlights', i: 'i-trophy', h: 100 },
  { n: 'Comedy', q: 'funny videos', i: 'i-laugh', h: 55 }, { n: 'Cooking', q: 'easy recipes', i: 'i-chef-hat', h: 15 }, { n: 'Study music', q: 'lofi study music', max: 21600, i: 'i-headphones', h: 280 }
];
const YT_HOME_CATS = [1, 2, 3, 4, 5, 9];
const YT_REGIONS = [['US', 'United States'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['IN', 'India'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['BR', 'Brazil'], ['MX', 'Mexico'], ['JP', 'Japan'], ['KR', 'South Korea'], ['NL', 'Netherlands'], ['SE', 'Sweden'], ['PL', 'Poland'], ['NZ', 'New Zealand'], ['IE', 'Ireland'], ['ZA', 'South Africa'], ['PH', 'Philippines']];
const yv = { built: false, mode: 'home', chip: 0, q: '', page: 0, items: [], busy: false, end: false, tok: 0, cur: null, det: null, player: null, ready: false, via: 'yt', rel: [], trend: null, hist: store.get('district.yt.history', []), saved: store.get('district.yt.saved', []), auto: store.get('district.yt.auto', true) !== false, pt: 0 };
const ytSave = () => { store.set('district.yt.history', yv.hist); store.set('district.yt.saved', yv.saved); };
const ytRegion = () => { const r = String(prefs.ytRegion || '').toUpperCase(); if (r && r !== 'AUTO') return r; const m = (navigator.language || 'en-US').match(/-([A-Za-z]{2})$/); return m && YT_REGIONS.some(x => x[0] === m[1].toUpperCase()) ? m[1].toUpperCase() : 'US'; };
const ytRegionName = () => (YT_REGIONS.find(x => x[0] === ytRegion()) || [0, 'your region'])[1];
const ytAvatar = u => !u ? '' : u.startsWith('//') ? 'https:' + u : u;
const ytNum = n => { n = +n || 0; return n >= 1e9 ? (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n); };
const ytDur = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const ytAgo = ts => {
  ts = +ts; if (!ts || ts < 0) return ''; if (ts > 1e12) ts /= 1000; const d = Date.now() / 1000 - ts; if (d < 0) return '';
  for (const [s, n] of [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']]) if (d >= s) { const v = Math.floor(d / s); return v + ' ' + n + (v > 1 ? 's' : '') + ' ago'; }
  return 'just now';
};
const ytViewsOf = x => { let v = x.viewCount ?? x.views; if (typeof v === 'string') v = parseInt(v.replace(/[^\d]/g, ''), 10); return Number.isFinite(v) && v >= 0 ? v : null; };
const normInv = x => ({ id: x.videoId, title: x.title, channel: x.author, chId: x.authorId, avatar: ytAvatar(((x.authorThumbnails || []).slice(-1)[0] || {}).url), views: ytViewsOf(x), viewsText: x.viewCountText || '', when: x.publishedText || ytAgo(x.published), dur: x.lengthSeconds || 0, live: !!x.liveNow, upcoming: !!x.isUpcoming, short: x.type === 'shortVideo' });
const normPiped = x => ({ id: String(x.url || '').split('v=')[1] || x.id, title: x.title, channel: x.uploaderName || x.uploader, avatar: x.uploaderAvatar || '', views: ytViewsOf(x), when: x.uploadedDate || ytAgo(x.uploaded), dur: x.duration > 0 ? x.duration : 0, live: x.duration === -1, short: !!x.isShort });
/* Real uploads only: no live streams, upcoming premieres, stream replays, Shorts or marathon-length videos */
const YT_LIVE_RX = /🔴|\blive ?stream|\blivestream|\blive now\b|\bnow live\b|\bgoing live\b|\bstreaming live\b|\bvod\b|\b24\/7\b|\bstream (?:replay|archive|vod)\b|\bfull stream\b|\bstreamed\b|\blive:|\|\s*live\b|\blive\s*\|/i, YT_LIVE_UP = /^\W*LIVE\b|\[LIVE\]/;
function ytOk(v, o = {}) {
  if (!v || !v.id || !v.title || v.live || v.upcoming || v.short) return false;
  if (YT_LIVE_RX.test(v.title) || YT_LIVE_UP.test(v.title)) return false;
  if (o.loose) return true;
  return v.dur >= 45 && v.dur <= (o.max || 7200);
}
function ytPick(l, last, max) {
  const timed = l.some(v => v.dur > 0), out = l.filter(v => ytOk(v, { loose: !timed, max }));
  return out.length >= (last ? 1 : 4) ? out : null;
}
const ytMeta = v => [v.views != null ? ytNum(v.views) + ' views' : v.viewsText || '', v.when || ''].filter(Boolean).join(' · ');
function ytRace(urls) {
  return new Promise((res, rej) => {
    let left = urls.length, done = false;
    urls.forEach(u => fjson(u, 8000).then(d => { if (!done && d && (!Array.isArray(d) || d.length)) { done = true; res(d); } }).catch(() => {}).finally(() => { if (--left === 0 && !done) rej(new Error('failed')); }));
  });
}
async function ytFetch(inv, piped) {
  const nodes = (await muNodes()).slice(0, 4);
  try { return { d: await ytRace(nodes.map(b => b + inv)), via: 'inv' }; } catch { /* try Piped */ }
  if (piped) { try { return { d: await ytRace(MU_PIPED.map(b => b + piped)), via: 'piped' }; } catch { /* offline */ } }
  throw new Error('offline');
}
/* the real Trending page: Piped reads YouTube's own chart; Invidious and a views-sorted search are backups */
async function ytTrending(type, fq) {
  const region = ytRegion(), clean = l => { const seen = new Set(); return l.filter(x => x.id && x.title && !seen.has(x.id) && seen.add(x.id)); };
  if (!type) { try { const d = await ytRace(MU_PIPED.map(b => b + '/trending?region=' + region)), l = ytPick(clean((Array.isArray(d) ? d : d.items || []).filter(x => x && x.url).map(normPiped))); if (l) return l; } catch { /* next */ } }
  const nodes = (await muNodes()).slice(0, 5);
  try { const d = await ytRace(nodes.map(b => b + '/api/v1/trending?region=' + region + (type ? '&type=' + type : ''))), l = ytPick(clean(d.filter(x => x.videoId).map(normInv))); if (l) return l; } catch { /* next */ }
  if (!type) { try { const d = await ytRace(nodes.map(b => b + '/api/v1/popular')), l = ytPick(clean(d.filter(x => x.videoId).map(normInv))); if (l) return l; } catch { /* next */ } }
  const r = await ytSearchList(fq || (type ? type + ' videos' : 'trending now'), 1, { sort: 'view_count', date: 'week', dur: 'medium' }), l = ytPick(clean(r.items), true);
  if (!l) throw new Error('none'); return l;
}
async function ytSearchList(q, page, o = {}) {
  const r = await ytFetch('/api/v1/search?type=video&page=' + page + '&q=' + enc(q) + (o.sort ? '&sort_by=' + o.sort : '') + (o.date ? '&date=' + o.date : '') + (o.dur ? '&duration=' + o.dur : ''), '/search?filter=videos&q=' + enc(q));
  return { items: r.via === 'inv' ? r.d.filter(x => x.type === 'video').map(normInv) : (r.d.items || []).filter(x => x.type !== 'channel' && x.type !== 'playlist').map(normPiped), more: r.via === 'inv' };
}
const ytCatOpts = cat => cat.max ? {} : { dur: 'medium' };
const ytCatItems = cat => cat.q ? ytSearchList(cat.q, 1, ytCatOpts(cat)).then(r => ytPick(r.items, true, cat.max) || []) : ytTrending(cat.t, cat.f);
/* fills in views and age when a list leaves them out */
async function ytEnrich(list) {
  const need = list.filter(v => ((v.views == null && !v.viewsText) || !v.when) && !v.tried).slice(0, 36); if (!need.length) return;
  const nodes = (await muNodes()).slice(0, 3); let i = 0;
  const one = async v => {
    v.tried = true;
    try { const d = await ytRace(nodes.map(b => b + '/api/v1/videos/' + v.id + '?fields=viewCount,publishedText,published,lengthSeconds,author')), n = ytViewsOf(d); if (n != null) v.views = n; v.when = d.publishedText || ytAgo(d.published) || v.when; if (!v.dur && d.lengthSeconds) v.dur = d.lengthSeconds; if (!v.channel && d.author) v.channel = d.author; }
    catch { try { const d = await ytRace(MU_PIPED.map(b => b + '/streams/' + v.id)), n = ytViewsOf(d); if (n != null) v.views = n; v.when = (d.uploadDate && ytAgo(Date.parse(d.uploadDate) / 1000)) || v.when; if (!v.dur && d.duration > 0) v.dur = d.duration; } catch { /* leave blank */ } }
    ytRefresh(v);
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < need.length) await one(need[i++]); }));
}
function ytRefresh(v) {
  document.querySelectorAll('.yt-ftx p[data-id="' + v.id + '"]').forEach(p => { p.textContent = [v.channel, ytMeta(v)].filter(Boolean).join(' · '); });
  document.querySelectorAll('.yt-card[data-id="' + v.id + '"]').forEach(c => {
    const mi = c.querySelector('.yt-mi'); if (mi) mi.textContent = ytMeta(v);
    if (v.dur && !c.querySelector('.yt-du')) { const du = mk('span', 'yt-du'); du.textContent = ytDur(v.dur); c.querySelector('.yt-th').append(du); }
  });
}
const ytIsSaved = id => yv.saved.some(x => x.id === id);
function ytToggleSave(v) {
  const o = { id: v.id, title: v.title, channel: v.channel, avatar: v.avatar || '', dur: v.dur || 0, views: v.views, viewsText: v.viewsText || '', when: v.when || '' };
  yv.saved = ytIsSaved(v.id) ? yv.saved.filter(x => x.id !== v.id) : [o, ...yv.saved].slice(0, 200); ytSave(); toast(ytIsSaved(v.id) ? 'Saved for later.' : 'Removed from Saved.');
  if (yv.built) { ytPaintTabs(); if (yv.mode === 'saved') ytRender(); ytPaintWatchSave(); document.querySelectorAll('.yt-card[data-id="' + v.id + '"] .yt-x:not(.rm)').forEach(b => b.setAttribute('aria-pressed', ytIsSaved(v.id))); }
}
const ytCard = (v, opts = {}) => {
  const c = mk('article', 'yt-card' + (opts.cls ? ' ' + opts.cls : '')), wrap = mk('div', 'yt-thw'), th = mk('button', 'yt-th'), im = mk('img'), tx = mk('div', 'yt-ct'), av = mk('span', 'yt-av'), b = mk('b'), ch = mk('small', 'yt-chn2'), mi = mk('small', 'yt-mi');
  c.dataset.id = v.id; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; DP.src(im, 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg'); im.onerror = () => { im.style.opacity = 0; };
  th.type = 'button'; th.setAttribute('aria-label', 'Watch ' + v.title); th.append(im);
  if (!v.live && v.dur) { const du = mk('span', 'yt-du'); du.textContent = ytDur(v.dur); th.append(du); }
  th.addEventListener('click', () => ytOpen(v));
  av.dataset.i = (v.channel || '?').slice(0, 1).toUpperCase(); if (v.avatar) { const x = mk('img'); x.alt = ''; x.loading = 'lazy'; x.referrerPolicy = 'no-referrer'; DP.src(x, v.avatar); x.onerror = () => x.remove(); av.append(x); }
  wrap.append(th, av);
  b.textContent = v.title; ch.textContent = v.channel || ''; mi.textContent = ytMeta(v); tx.append(b, ch, mi);
  if (v.live) { const lv = mk('span', 'yt-live'); lv.textContent = 'LIVE NOW'; tx.append(lv); }
  const more = mk('button', 'yt-x' + (opts.remove ? ' rm' : '')); more.type = 'button'; more.setAttribute('aria-label', opts.remove ? 'Remove' : 'Save for later');
  if (opts.remove) { more.append(svg('s-x')); more.addEventListener('click', () => opts.remove(v)); } else { more.append(svg('i-bookmark')); more.setAttribute('aria-pressed', ytIsSaved(v.id)); more.addEventListener('click', () => ytToggleSave(v)); }
  wrap.append(more); c.append(wrap, tx); return c;
};
function ytSection(title, items, o = {}) {
  const sec = mk('section', 'yt-sec'), h = mk('div', 'yt-sh'), t = mk('h2'), g = mk('div', 'yt-grid ' + (o.rows === 2 ? 'r2' : 'r1'));
  t.textContent = title; h.append(t);
  if (o.onMore) { const m = mk('button', 'yt-seeall'); m.type = 'button'; m.textContent = 'See all'; m.addEventListener('click', o.onMore); h.append(m); }
  items.forEach(v => g.append(ytCard(v))); sec.append(h, g); return sec;
}
const ytSkelCard = () => Object.assign(mk('article', 'yt-card sk'), { innerHTML: '<div class="yt-thw"><div class="yt-th"></div></div><div class="yt-ct"><b></b><small></small></div>' });
function ytSkelSection(title, rows = 1) { const s = mk('section', 'yt-sec'), h = mk('div', 'yt-sh'), t = mk('h2'), g = mk('div', 'yt-grid ' + (rows === 2 ? 'r2' : 'r1')); t.textContent = title; h.append(t); for (let i = 0; i < 8; i++) g.append(ytSkelCard()); s.append(h, g); return s; }
const ytSkel = n => { const g = mk('div', 'yt-grid'); for (let i = 0; i < n; i++) g.append(ytSkelCard()); return g; };
function ytError(retry) {
  const d = mk('div', 'mu-empty'), b = mk('b'), p = mk('p'), r = mk('button', 'cta'); b.textContent = 'Couldn’t load videos'; p.textContent = 'The public servers that find videos are busy or offline. Check your connection, then try again.';
  r.type = 'button'; r.textContent = 'Try again'; r.style.marginTop = '14px'; r.addEventListener('click', retry); d.append(b, p, r); return d;
}
function ytFeature(v) {
  const d = mk('section', 'yt-feat'), th = mk('button', 'yt-fth'), im = mk('img'), tx = mk('div', 'yt-ftx'), k = mk('small'), h = mk('h1'), m = mk('p'), a = mk('div', 'yt-fact');
  im.alt = ''; im.referrerPolicy = 'no-referrer'; DP.src(im, 'https://i.ytimg.com/vi/' + v.id + '/maxresdefault.jpg'); im.onerror = () => { im.onerror = null; DP.src(im, 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg'); };
  th.type = 'button'; th.setAttribute('aria-label', 'Watch ' + v.title); th.append(im); if (v.dur) { const du = mk('span', 'yt-du'); du.textContent = ytDur(v.dur); th.append(du); } th.addEventListener('click', () => ytOpen(v));
  k.textContent = 'Trending in ' + ytRegionName(); h.textContent = v.title; m.dataset.id = v.id; m.textContent = [v.channel, ytMeta(v)].filter(Boolean).join(' · ');
  const pb = mk('button', 'cta'); pb.type = 'button'; pb.append(svg('s-play'), 'Watch'); pb.addEventListener('click', () => ytOpen(v));
  const sb = mk('button', 'btn'); sb.type = 'button'; sb.append(svg('i-bookmark'), ytIsSaved(v.id) ? 'Saved' : 'Save'); sb.addEventListener('click', () => { ytToggleSave(v); sb.lastChild.textContent = ytIsSaved(v.id) ? 'Saved' : 'Save'; });
  a.append(pb, sb); tx.append(k, h, m, a); d.append(th, tx); return d;
}
function ytGoCat(k) { yv.mode = 'home'; yv.chip = k + 1; ytNav('home'); }
async function ytHome() {
  const tok = ++yv.tok, box = el.ytGrid; el.ytMore.hidden = true;
  box.replaceChildren(mk('div', 'yt-feat sk'), ytSkelSection('Trending in ' + ytRegionName(), 2));
  let trend;
  try { trend = await ytTrending(''); } catch { if (tok === yv.tok) box.replaceChildren(ytError(ytHome)); return; }
  if (tok !== yv.tok) return;
  yv.trend = trend; ytEnrich(trend);
  const feat = trend.find(v => v.dur > 90 && !v.live) || trend[0], parts = [ytFeature(feat), ytSection('Trending in ' + ytRegionName(), trend.filter(v => v !== feat).slice(0, 12), { rows: 2, onMore: () => ytGoCat(0) })];
  if (yv.hist.length) parts.push(ytSection('Continue watching', yv.hist.slice(0, 8)));
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const k = e.target._k, cat = YT_CATS[k]; ytCatItems(cat).then(list => { if (tok !== yv.tok) return; if (!list.length) { e.target.remove(); return; } ytEnrich(list); e.target.replaceWith(ytSection(cat.n, list.slice(0, 8), { onMore: () => ytGoCat(k) })); }).catch(() => e.target.remove()); }), { root: el.ytBody, rootMargin: '600px' });
  const hold = [];
  YT_HOME_CATS.forEach(k => { const sk = ytSkelSection(YT_CATS[k].n); sk._k = k; hold.push(sk); parts.push(sk); });
  box.replaceChildren(...parts); box.scrollTop = 0; hold.forEach(x => io.observe(x));
}
function ytBuild() {
  yv.built = true; ['bookmark', 'share-2', 'flame', 'newspaper', 'clapperboard', 'graduation-cap', 'flask-conical', 'cpu', 'trophy', 'laugh', 'chef-hat', 'headphones', 'gamepad-2', 'music'].forEach(luSym);
  el.ytForm.addEventListener('submit', e => { e.preventDefault(); ytSearch(el.ytQ.value); });
  el.ytNav.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { const m = b.dataset.m; if (m === 'cat') { yv.chip = +b.dataset.c; yv.mode = 'home'; } else if (m === 'home') { yv.chip = 0; yv.mode = 'home'; } else yv.mode = m; ytNav(yv.mode); }));
  el.ytBack.addEventListener('click', ytBackNav);
  el.ytBody.addEventListener('scroll', () => { if (yv.mode !== 'history' && yv.mode !== 'saved' && yv.mode !== 'watch' && (yv.mode === 'search' || yv.chip > 0) && !yv.busy && !yv.end && el.ytBody.scrollTop + el.ytBody.clientHeight > el.ytBody.scrollHeight - 700) ytLoadItems(false); });
  el.ytWClose.addEventListener('click', ytBackNav);
  el.ytSave.addEventListener('click', () => yv.cur && ytToggleSave(yv.cur));
  el.ytShare.addEventListener('click', () => { if (yv.cur) copyText('https://youtu.be/' + yv.cur.id, () => toast('Link copied.')); });
  el.ytAuto.addEventListener('click', () => { yv.auto = !yv.auto; store.set('district.yt.auto', yv.auto); ytPaintWatchSave(); });
  el.ytTheater.addEventListener('click', () => { el.ytWatch.classList.toggle('theater'); el.ytTheater.setAttribute('aria-pressed', el.ytWatch.classList.contains('theater')); });
  el.ytDescMore.addEventListener('click', () => { const o = el.ytDesc.classList.toggle('open'); el.ytDescMore.textContent = o ? 'Show less' : 'Show more'; });
  el.ytVia.querySelectorAll('button').forEach(b => b.addEventListener('click', () => ytSetVia(b.dataset.v)));
  el.ytDesc.addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) ytSeek(+t.dataset.t); });
  document.addEventListener('keydown', e => { if (!visUrlNow(YOUTUBE_URL)) return; if (e.key === '/' && !e.target.matches('input,textarea,select')) { e.preventDefault(); el.ytQ.focus(); } });
  el.ytChips.replaceChildren(...['All', ...YT_CATS.map(c => c.n)].map((n, i) => { const b = mk('button', 'mu-chip'); b.type = 'button'; b.textContent = n; b.addEventListener('click', () => { yv.chip = i; yv.mode = 'home'; ytNav('home'); }); return b; }));
  ytPaintTabs(); ytRender(true);
}
const visUrlNow = u => (split || [cur]).some(t => t.entries[t.i].url === u);
function ytPaintTabs() {
  el.ytNav.querySelectorAll('button').forEach(b => {
    const m = b.dataset.m, on = m === 'history' || m === 'saved' ? yv.mode === m : yv.mode === 'home' && (m === 'home' ? yv.chip === 0 : +b.dataset.c === yv.chip);
    b.setAttribute('aria-current', on ? 'page' : 'false'); const n = b.querySelector('em'); if (n) n.textContent = m === 'saved' ? yv.saved.length || '' : m === 'history' ? yv.hist.length || '' : '';
  });
  el.ytChips.hidden = !(yv.mode === 'home' || yv.mode === 'search'); el.ytChips.querySelectorAll('.mu-chip').forEach((b, i) => b.setAttribute('aria-pressed', yv.mode === 'home' && i === yv.chip));
}
function ytNav(mode) { ytCloseWatch(true); yv.mode = mode; ytPaintTabs(); ytRender(true); el.ytBody.scrollTop = 0; }
function ytBackNav() {
  if (!el.ytWatch.hidden) { ytCloseWatch(); return; }
  if (yv.mode === 'search') { yv.mode = 'home'; el.ytQ.value = ''; ytPaintTabs(); ytRender(true); }
}
function ytSearch(raw) {
  const q = String(raw || '').trim(); if (!q) return;
  const m = q.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(q) ? [0, q] : null);
  if (m) { ytOpen({ id: m[1], title: 'Loading…', channel: '', dur: 0 }); return; }
  yv.mode = 'search'; yv.q = q; ytCloseWatch(true); ytPaintTabs(); ytRender(true);
}
function ytRender() {
  if (yv.mode === 'history' || yv.mode === 'saved') {
    const list = yv.mode === 'history' ? yv.hist : yv.saved, head = mk('div', 'yt-head'), h = mk('h2'), grid = mk('div', 'yt-grid');
    h.textContent = yv.mode === 'history' ? 'Watch history' : 'Saved for later'; head.append(h);
    if (list.length) { const cl = mk('button', 'btn'); cl.type = 'button'; cl.textContent = 'Clear all'; cl.addEventListener('click', async () => { if (await ask('Clear ' + (yv.mode === 'history' ? 'watch history' : 'saved videos') + '?', 'This can’t be undone.', 'Clear')) { if (yv.mode === 'history') yv.hist = []; else yv.saved = []; ytSave(); ytPaintTabs(); ytRender(); } }); head.append(cl); }
    list.forEach(v => grid.append(ytCard(v, { remove: x => { if (yv.mode === 'history') yv.hist = yv.hist.filter(y => y.id !== x.id); else yv.saved = yv.saved.filter(y => y.id !== x.id); ytSave(); ytPaintTabs(); ytRender(); } })));
    el.ytGrid.replaceChildren(...(list.length ? [head, grid] : [head, Object.assign(mk('div', 'mu-empty'), { innerHTML: '<b>' + (yv.mode === 'history' ? 'Nothing watched yet' : 'No saved videos') + '</b><p>' + (yv.mode === 'history' ? 'Videos you watch show up here.' : 'Tap the bookmark on any video to keep it here.') + '</p>' })]));
    el.ytMore.hidden = true; return;
  }
  if (yv.mode === 'search' || yv.chip > 0) ytLoadItems(true); else ytHome();
}
async function ytLoadItems(reset) {
  if (yv.busy && !reset) return;
  const tok = reset ? ++yv.tok : yv.tok;
  if (reset) { yv.items = []; yv.page = 0; yv.end = false; el.ytGrid.replaceChildren(ytHead(), ytSkel(12)); el.ytMore.hidden = true; }
  yv.busy = true;
  try {
    const cat = yv.chip > 0 ? YT_CATS[yv.chip - 1] : null; let list;
    if (yv.mode === 'search') { const r = await ytSearchList(yv.q, yv.page + 1); list = r.items; if (!r.more) yv.end = true; }
    else if (cat.q) {
      let n = 0; list = [];
      while (!list.length && !yv.end && n < 3) { const r = await ytSearchList(cat.q, yv.page + 1 + n, ytCatOpts(cat)); n++; list = ytPick(r.items, true, cat.max) || []; if (!r.more) yv.end = true; }
      yv.page += n - 1;
    }
    else { list = await ytTrending(cat.t, cat.f); yv.end = true; }
    if (tok !== yv.tok) return;
    const seen = new Set(yv.items.map(x => x.id)); list = list.filter(x => x.id && !seen.has(x.id)); yv.items.push(...list); yv.page++;
    if (!list.length) yv.end = true;
    ytPaintItems(reset); ytEnrich(list);
  } catch { if (tok === yv.tok) { yv.end = true; el.ytGrid.replaceChildren(ytHead(), ytError(() => ytLoadItems(true))); } }
  if (tok === yv.tok) { yv.busy = false; el.ytMore.hidden = yv.end; }
}
function ytHead() {
  const h = mk('div', 'yt-head'), t = mk('h2'), cat = yv.chip > 0 ? YT_CATS[yv.chip - 1] : null;
  t.textContent = yv.mode === 'search' ? 'Results for “' + yv.q + '”' : cat && !cat.t && !cat.q ? cat.n : cat && cat.n === 'Trending' ? 'Trending in ' + ytRegionName() : cat ? cat.n : ''; h.append(t); return h;
}
function ytPaintItems(reset) {
  let grid = el.ytGrid.querySelector('.yt-grid');
  if (reset || !grid || grid.querySelector('.sk')) { grid = mk('div', 'yt-grid'); el.ytGrid.replaceChildren(ytHead(), grid); yv.items.forEach(v => grid.append(ytCard(v))); }
  else yv.items.slice(grid.children.length).forEach(v => grid.append(ytCard(v)));
  if (!yv.items.length) el.ytGrid.append(Object.assign(mk('div', 'mu-empty'), { innerHTML: '<b>No videos found</b><p>Try a different search.</p>' }));
}
/* watching */
function ytApi() {
  return ytApiP || (ytApiP = new Promise((res, rej) => {
    if (window.YT && YT.Player) { res(); return; }
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => { ytApiP = null; rej(new Error('blocked')); }; document.head.append(sc);
  }));
}
let ytApiP = null;
async function ytOpen(v, fromBack) {
  yv.cur = v; yv.det = null; el.ytWatch.hidden = false; el.ytBody.hidden = true; el.ytTop.classList.add('w');
  el.ytWTitle.textContent = v.title; el.ytChan.textContent = v.channel || ''; el.ytSubs.textContent = ''; el.ytStats.textContent = ''; el.ytLikes.textContent = '';
  el.ytDescText.textContent = ''; el.ytDesc.classList.remove('open'); el.ytDescMore.textContent = 'Show more'; el.ytDescMore.hidden = true; el.ytComments.replaceChildren(); el.ytCHead.textContent = 'Comments'; el.ytUp.replaceChildren(ytSkelSide());
  ytPaintAvatar(v.avatar, v.channel); ytPaintWatchSave(); el.ytWScroll.scrollTop = 0;
  if (prefs.ytHistory !== false) { yv.hist = [{ id: v.id, title: v.title, channel: v.channel, avatar: v.avatar || '', dur: v.dur || 0, views: v.views, when: v.when || '' }, ...yv.hist.filter(x => x.id !== v.id)].slice(0, 80); ytSave(); ytPaintTabs(); }
  ytSetVia(prefs.ytPlayer === 'direct' ? 'direct' : 'yt', true);
  ytDetails(v);
}
function ytPaintAvatar(u, name) {
  el.ytAv.replaceChildren(); el.ytAv.dataset.i = (name || '?').slice(0, 1).toUpperCase();
  if (u) { const x = mk('img'); x.alt = ''; x.referrerPolicy = 'no-referrer'; DP.src(x, u); x.onerror = () => x.remove(); el.ytAv.append(x); }
}
function ytPaintWatchSave() {
  if (!yv.cur) return; const s = ytIsSaved(yv.cur.id);
  el.ytSave.setAttribute('aria-pressed', s); el.ytSave.lastChild.textContent = s ? 'Saved' : 'Save'; el.ytAuto.setAttribute('aria-pressed', yv.auto);
  el.ytVia.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === yv.via));
}
async function ytSetVia(via, fresh) {
  yv.via = via; ytPaintWatchSave(); const v = yv.cur; if (!v) return;
  el.ytVideo.pause(); el.ytVideo.removeAttribute('src'); el.ytVideo.load();
  el.ytPlayerWrap.classList.toggle('direct', via === 'direct'); el.ytErr.hidden = true; clearTimeout(yv.pt);
  if (via === 'direct') { if (yv.player && yv.player.pauseVideo) yv.player.pauseVideo(); const url = await ytStreamUrl(v.id); if (url && yv.cur === v) { DP.src(el.ytVideo, url); el.ytVideo.play().catch(() => {}); if (mp.playing) engPause(); } else if (yv.cur === v) ytShowError(); return; }
  try {
    await ytApi(); if (yv.cur !== v) return;
    if (!yv.player) {
      el.ytFrame.replaceChildren(Object.assign(mk('div'), { id: 'yt-player' }));
      yv.player = new YT.Player('yt-player', { videoId: v.id, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 }, events: { onReady: () => { yv.ready = true; clearTimeout(yv.pt); }, onStateChange: e => { if (e.data === 1 && mp.playing) engPause(); if (e.data === 0 && yv.auto && yv.rel && yv.rel[0]) ytOpen(yv.rel[0]); }, onError: () => ytFallback() } });
      yv.pt = setTimeout(() => { if (!yv.ready && yv.cur === v) ytEmbedPlain(v.id); }, 7000);
    } else if (yv.ready) { yv.player.loadVideoById(v.id); if (mp.playing) engPause(); }
  } catch { ytEmbedPlain(v.id); }
}
function ytEmbedPlain(id) { yv.player = null; yv.ready = false; el.ytFrame.replaceChildren(Object.assign(mk('iframe'), { src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0', title: 'Video', allow: 'autoplay; fullscreen; picture-in-picture', allowFullscreen: true })); }
async function ytFallback() { if (yv.via !== 'yt') return; const v = yv.cur; const url = await ytStreamUrl(v.id); if (yv.cur !== v) return; if (url) { toast('Playing through a direct stream instead.'); ytSetVia('direct'); } else ytShowError(); }
function ytShowError() { el.ytErr.hidden = false; el.ytErrLink.href = 'https://www.youtube.com/watch?v=' + (yv.cur ? yv.cur.id : ''); }
async function ytStreamUrl(id) {
  try {
    const nodes = (await muNodes()).slice(0, 4), r = await ytRace(nodes.map(b => b + '/api/v1/videos/' + id + '?local=true')), f = (r.formatStreams || []).filter(x => /mp4/.test(x.type || x.container || '')).sort((a, b) => (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0));
    const pick = f.find(x => parseInt(x.qualityLabel) <= 720) || f[0]; if (pick) return pick.url;
  } catch { /* try Piped */ }
  try { const r = await ytRace(MU_PIPED.map(b => b + '/streams/' + id)), s = (r.videoStreams || []).filter(x => !x.videoOnly && /mp4/.test(x.mimeType || x.format || '')).sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0)); const pick = s.find(x => parseInt(x.quality) <= 720) || s[0]; if (pick) return pick.url; } catch { /* none */ }
  return '';
}
function ytSeek(t) { if (yv.via === 'direct') el.ytVideo.currentTime = t; else if (yv.player && yv.player.seekTo) yv.player.seekTo(t, true); }
const ytText = t => escH(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>').replace(/(^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})(?=\s|$)/g, (m, a, ts) => { const p = ts.split(':').map(Number), s = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; return a + '<button type="button" class="yt-ts" data-t="' + s + '">' + ts + '</button>'; }).replace(/\n/g, '<br>');
async function ytDetails(v) {
  try {
    const r = await ytFetch('/api/v1/videos/' + v.id, '/streams/' + v.id); if (yv.cur !== v) return; const d = r.d;
    let info;
    if (r.via === 'inv') info = { title: d.title, channel: d.author, avatar: ytAvatar(((d.authorThumbnails || []).slice(-1)[0] || {}).url), subs: d.subCountText || '', views: d.viewCount, likes: d.likeCount, when: d.publishedText || '', desc: d.description || '', rel: (d.recommendedVideos || []).filter(x => x.videoId).map(x => ({ id: x.videoId, title: x.title, channel: x.author, views: x.viewCountText ? undefined : x.viewCount, when: '', dur: x.lengthSeconds || 0, viewsText: x.viewCountText })) };
    else info = { title: d.title, channel: d.uploader, avatar: d.uploaderAvatar || '', subs: d.uploaderSubscriberCount > 0 ? ytNum(d.uploaderSubscriberCount) + ' subscribers' : '', views: d.views, likes: d.likes, when: d.uploadDate || '', desc: d.description || '', rel: (d.relatedStreams || []).filter(x => x.type === 'stream').map(normPiped) };
    yv.det = info; yv.rel = info.rel; Object.assign(v, { title: info.title || v.title, channel: info.channel || v.channel, avatar: info.avatar || v.avatar, dur: v.dur || 0 });
    el.ytWTitle.textContent = v.title; el.ytChan.textContent = v.channel; el.ytSubs.textContent = info.subs || ''; ytPaintAvatar(info.avatar, info.channel);
    el.ytStats.textContent = [info.views != null ? Number(info.views).toLocaleString() + ' views' : '', info.when].filter(Boolean).join(' · '); el.ytLikes.textContent = info.likes ? ytNum(info.likes) : '';
    el.ytDescText.innerHTML = ytText(String(info.desc).replace(/<[^>]+>/g, '')) || 'No description.'; el.ytDescMore.hidden = String(info.desc).length < 220;
    el.ytUp.replaceChildren(...info.rel.slice(0, 18).map(x => { const c = ytCard(x, {}); c.classList.add('sd'); const mi = c.querySelector('.yt-mi'); if (mi && x.viewsText) mi.textContent = x.viewsText; return c; }));
    if (!info.rel.length) el.ytUp.replaceChildren(Object.assign(mk('p', 'yt-none'), { textContent: 'No suggestions right now.' }));
    ytComments(v);
  } catch { if (yv.cur === v) { el.ytUp.replaceChildren(Object.assign(mk('p', 'yt-none'), { textContent: 'Details are unavailable right now. The video can still play.' })); el.ytCHead.textContent = 'Comments'; } }
}
const ytSkelSide = () => { const d = mk('div'); for (let i = 0; i < 5; i++) d.append(Object.assign(mk('article', 'yt-card sd sk'), { innerHTML: '<div class="yt-th"></div><div class="yt-ct"><div class="yt-mt"><b></b><small></small></div></div>' })); return d; };
async function ytComments(v) {
  el.ytCHead.textContent = 'Comments';
  try {
    const nodes = (await muNodes()).slice(0, 4), d = await ytRace(nodes.map(b => b + '/api/v1/comments/' + v.id)); if (yv.cur !== v) return;
    const list = (d.comments || []).slice(0, 30); el.ytCHead.textContent = (d.commentCount ? Number(d.commentCount).toLocaleString() + ' comments' : 'Comments');
    el.ytComments.replaceChildren(...list.map(c => {
      const r = mk('div', 'yt-cm'), av = mk('span', 'yt-av'), bd = mk('div'), h = mk('b'), t = mk('p'), f = mk('small'); av.dataset.i = (c.author || '?').slice(0, 1).toUpperCase();
      const u = ytAvatar(((c.authorThumbnails || []).slice(-1)[0] || {}).url); if (u) { const x = mk('img'); x.alt = ''; x.loading = 'lazy'; x.referrerPolicy = 'no-referrer'; DP.src(x, u); x.onerror = () => x.remove(); av.append(x); }
      h.textContent = c.author || ''; t.innerHTML = ytText(String(c.content || '').replace(/<[^>]+>/g, '')); f.textContent = [c.publishedText, c.likeCount ? ytNum(c.likeCount) + ' likes' : '', c.replies && c.replies.replyCount ? c.replies.replyCount + ' replies' : ''].filter(Boolean).join(' · ');
      bd.append(h, t, f); r.append(av, bd); return r;
    }));
    if (!list.length) el.ytComments.replaceChildren(Object.assign(mk('p', 'yt-none'), { textContent: 'No comments to show.' }));
  } catch { if (yv.cur === v) el.ytComments.replaceChildren(Object.assign(mk('p', 'yt-none'), { textContent: 'Comments aren’t available right now.' })); }
}
function ytCloseWatch(quiet) {
  if (el.ytWatch.hidden) return;
  clearTimeout(yv.pt); el.ytVideo.pause(); el.ytVideo.removeAttribute('src'); if (yv.player && yv.player.stopVideo) { try { yv.player.stopVideo(); } catch { /* not ready */ } }
  yv.cur = null; el.ytWatch.hidden = true; el.ytBody.hidden = false; el.ytTop.classList.remove('w');
}
function ytStop() { if (yv.built && !el.ytWatch.hidden) ytCloseWatch(true); }
function youtubeShow() { if (!yv.built) ytBuild(); }
function gamesShow() { if (!gmReady) gmInit(); else if (!gmSeen) { gmSeen = true; if (gmSort === 'rnd') { gmShuffle(); gmApply(); } } gmSeen = true; if (typeof Play !== 'undefined' && Play.showed) Play.showed(); }
const paintFav = () => { const on = gmCur && gmFav.has(gmCur.k); el.gmPfav.classList.toggle('on', !!on); el.gmPfav.setAttribute('aria-pressed', !!on); };
const paintSave = () => el.gmPsave.setAttribute('aria-pressed', !!prefs.gamesSaves);
function gmVers() {
  const vs = gmVs(gmCur);
  if (vs.length < 2) { el.gmVers.replaceChildren(); return; }
  const o = vs.map((v, i) => [String(i), v.mirror ? 'Mirror · ' + hostOf(v.url) : GSRC[v.src] || v.src]);
  const w = dropdown({ k: 'gmver', t: 'Source', cls: 'dd-src', label: 'Source', icon: 'i-layers', avatar: true, head: ['Play from', vs.length + ' sources'], o, onPick: val => {
    const i = +val; gmVer = i; gmProx = false; gmLoad();
    const e = entry(), u = gmLink(gmCur, i);
    if (isGameUrl(e.url) && e.url !== u) { e.url = u; gmWant = u; render(); }
  } });
  w.paint(String(gmVer)); el.gmVers.replaceChildren(w);
}
function gmPlay(G, ver) {
  const mv = gmVs(G)[ver || 0] || gmVs(G)[0];
  gmCur = G; gmVer = ver || 0; gmProx = false;
  if (prefs.gamesRecent) { gmRecent = [G.k, ...gmRecent.filter(k => k !== G.k)].slice(0, 12); store.set('district.games.recent', gmRecent); }
  el.gmPtitle.textContent = G.name; paintFav(); paintSave(); gmVers();
  el.gmPlay.hidden = false; gmLoad();
}
function gmClose(reset) {
  gmRun++; clearTimeout(gmTimer); el.gmPlay.hidden = true; el.gmFrame.src = 'about:blank';
  if (gmBlob) { URL.revokeObjectURL(gmBlob); gmBlob = ''; }
  if (reset && gmReady) { el.gmQ.value = ''; gmGenre = 'all'; gmSrcSel = 'all'; gmBuildSrc(); gmBuildChips(); gmApply(); } else gmRows();
}
function gmLoadUi(show, text, pct) { el.gmLoad.hidden = !show; if (text) el.gmLt.textContent = text; if (pct) el.gmLbi.style.width = pct + '%'; }
function injectBase(html, url, force) {
  if (/<base\s/i.test(html)) return html;
  if (!force && !/<(?:script|link|img|source|audio|video)\b[^>]*\b(?:src|href)=["'](?!https?:|data:|\/\/|#|javascript:|blob:|mailto:)[^"']+["']/i.test(html)) return html;
  const base = '<base href="' + escH(url.replace(/[?#].*$/, '').replace(/[^/]*$/, '')) + '"><script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest(\'a[href^="#"]\');if(a)e.preventDefault()},true)<\/script>';
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + base) : base + html;
}
/* jsDelivr serves .html files as plain text, so a game page that opens another .html file in a frame would show that file's code.
   gmUnwrap() skips a wrapper page whose only job is to hold the real game in a frame (CKV works like this), and gmInline() fetches any other
   inner .html pages itself and puts them in their frames as srcdoc, so every page runs as a page. */
const gmHtmlHref = (x, url) => { try { const a = new URL(String(x).replace(/&amp;/g, '&'), url); return /\.html?$/i.test(a.pathname) && a.origin === new URL(url).origin ? a.href : ''; } catch { return ''; } };
async function gmUnwrap(html, url, my) {
  const m = /<iframe\b[^>]*\bid=["']gameFrame["'][^>]*>/i.exec(html), sm = m && /\bsrc=(["'])(.*?)\1/i.exec(m[0]), href = sm ? gmHtmlHref(sm[2], url) : '';
  if (!href) return { html, url };
  try { const inner = await (await jget(href, 1)).text(); if (my !== gmRun) return { html, url }; return { html: inner, url: href }; } catch { return { html, url }; }
}
/* A game page that runs in a locked frame can't touch localStorage, sessionStorage or cookies, and a game that tries just stops.
   This tiny script goes at the top of every such page and gives it temporary stand-ins (they last until the game is closed). */
const GM_SHIM = '<script>(function(){function mem(){var d={},a={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null}};return new Proxy(a,{get:function(t,p){if(p===\'length\')return Object.keys(d).length;if(p in a)return a[p];return Object.prototype.hasOwnProperty.call(d,p)?d[p]:undefined},set:function(t,p,v){d[p]=String(v);return true},deleteProperty:function(t,p){delete d[p];return true},has:function(t,p){return p in d||p in a},ownKeys:function(){return Object.keys(d)},getOwnPropertyDescriptor:function(t,p){return p in d?{value:d[p],enumerable:true,configurable:true,writable:true}:undefined}})}[\'localStorage\',\'sessionStorage\'].forEach(function(n){try{window[n].length}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true})}catch(x){}}});try{document.cookie}catch(e){try{Object.defineProperty(document,\'cookie\',{get:function(){return\'\'},set:function(){},configurable:true})}catch(x){}}})()<\/script>';
const gmShim = html => /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + GM_SHIM) : /<html[^>]*>/i.test(html) ? html.replace(/<html[^>]*>/i, m => m + GM_SHIM) : GM_SHIM + html;
const gmBaseOf = (html, url) => { const m = /<base\s[^>]*\bhref=["']([^"']+)["']/i.exec(html); try { return m ? new URL(m[1], url).href : url; } catch { return url; } };
/* a page whose whole body is one frame onto an outside site (and maybe a logo): returns that site's address, so it can be opened on its own */
function gmOnlyFrame(html) {
  const body = (/<body[^>]*>([\s\S]*)<\/body>/i.exec(html) || [0, html.replace(/<head[\s\S]*?<\/head>/i, '')])[1].replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  const fr = [...body.matchAll(/<iframe\b[^>]*>/gi)]; if (fr.length !== 1 || /<(canvas|video|embed|object)\b/i.test(body)) return '';
  const sm = /\bsrc=(["'])(https?:\/\/.*?)\1/i.exec(fr[0][0]); if (!sm) return '';
  return body.replace(/<iframe\b[\s\S]*?<\/iframe>/i, '').replace(/<[^>]+>/g, '').trim().length < 40 ? sm[2].replace(/&amp;/g, '&') : '';
}
async function gmInline(html, url, depth, my) {
  if (depth > 3 || !/<iframe\b/i.test(html)) return html;
  let out = html; const root = gmBaseOf(html, url);
  for (const m of [...html.matchAll(/<iframe\b[^>]*>/gi)]) {
    const tag = m[0], sm = /\bsrc=(["'])(.*?)\1/i.exec(tag), href = sm ? gmHtmlHref(sm[2], root) : ''; if (!href) continue;
    let inner; try { inner = await (await jget(href, 1)).text(); } catch { continue; }
    if (my !== gmRun) return out;
    inner = gmShim(await gmInline(injectBase(inner, href, true), href, depth + 1, my));
    const nt = tag.replace(sm[0], '').replace(/<iframe\b/i, () => '<iframe srcdoc="' + inner.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"');
    out = out.replace(tag, () => nt);
  }
  return out;
}
/* a frame that a proxy engine has taken over is thrown away and replaced, so the next game starts from a clean frame */
function gmFreshFrame() {
  const old = el.gmFrame; if (!old._sjP && !old._uvTame && !old.dataset.px) return old;
  const n = document.createElement('iframe'); n.id = 'gm-frame'; n.title = 'Game'; old.replaceWith(n); el.gmFrame = n; return n;
}
let gmProx = false, gmRealUrl = '';
async function gmLoad() {
  const G = gmCur, vs = gmVs(G), v = vs[gmVer] || vs[0], my = ++gmRun, viaProxy = !!(v.mirror || gmProx); let fr = el.gmFrame;
  if (el.gmFrame._sjP || el.gmFrame._uvTame || el.gmFrame.dataset.px) { el.gmFrame.src = 'about:blank'; fr = gmFreshFrame(); }
  clearTimeout(gmTimer); gmLoadUi(true, 'Fetching game…', 20);
  el.gmPprox.hidden = !(v.direct && !v.mirror && !v.emu && prefs.proxyOn); el.gmPprox.setAttribute('aria-pressed', gmProx);
  if (gmBlob) { URL.revokeObjectURL(gmBlob); gmBlob = ''; } gmHtml = ''; gmRealUrl = '';
  let src = v.url, loose = !!v.swf, emu = !!v.emu;   // emu: a console game, played by the emulator page on this site (see 30-homebrew.js)
  try {
    if (v.url.startsWith('mine:')) {
      const o = await cgOpen(v.url.slice(5).split('/')[0], G.name); if (my !== gmRun) return;
      if (o.rom) { emu = true; gmBlob = URL.createObjectURL(o.rom); src = HB.playUrl(o.sys, gmBlob, G.name, o.file); gmLoadUi(true, 'Starting the emulator…', 60); }   // a console file from this browser
      else if (o.html) { loose = /ruffle-player/.test(o.html); gmHtml = o.html; gmBlob = URL.createObjectURL(new Blob([o.html], { type: 'text/html' })); src = gmBlob; gmLoadUi(true, 'Starting game…', 70); }
      else { src = o.url; try { const r = await DP.fetch(o.url); if (!r.ok) throw new Error('HTTP ' + r.status); const html = injectBase(await r.text(), o.url, false); if (my !== gmRun) return; gmHtml = html; gmBlob = URL.createObjectURL(new Blob([html], { type: 'text/html' })); src = gmBlob; gmLoadUi(true, 'Starting game…', 70); } catch { if (my !== gmRun) return; gmLoadUi(true, 'Opening the game directly…', 60); } }
    }
    else if (v.swf) { gmHtml = swfDoc(v.url, G.name); gmBlob = URL.createObjectURL(new Blob([gmHtml], { type: 'text/html' })); src = gmBlob; gmLoadUi(true, 'Starting Flash player…', 60); }
    else if (v.px) {
      const mb = n => (n / 1048576).toFixed(1) + ' MB';
      let blob; try { blob = await scratchGet(v, (got, total) => { if (my === gmRun) gmLoadUi(true, 'Downloading the game… ' + mb(got) + (total ? ' of ' + mb(total) : ''), total ? 20 + Math.round(got / total * 50) : 40); }); }
      catch (e) { if (my !== gmRun) return; gmLoadUi(true, 'The game couldn’t be downloaded through the tunnel' + (e && e.message ? ' (' + e.message + ')' : '') + '. Check that District is running with its server, then try again.'); return; }
      if (my !== gmRun) return;
      gmHtml = await blob.text(); if (my !== gmRun) return;
      gmBlob = URL.createObjectURL(blob); src = gmBlob; gmLoadUi(true, 'Starting game…', 75);
    }
    else if (viaProxy && (v.mirror || v.direct) && /^https?:/.test(v.url)) { gmLoadUi(true, prefs.proxyOn ? 'Opening the game through the proxy…' : 'Opening the game…', 45); }
    else if (v.direct) { gmLoadUi(true, 'Starting game…', 60); }
    else if (v.url.startsWith('lumin:')) { await luminInit(); const r = await Lumin.getGameUrl(v.url.slice(6)); src = (r && r.url) || r; if (my !== gmRun) return; gmLoadUi(true, 'Starting game…', 70); }
    else {
      try {
        const r = await jget(v.url, 1); let page = { html: await r.text(), url: v.url }; if (my !== gmRun) return;
        if (v.base) page = await gmUnwrap(page.html, page.url, my); if (my !== gmRun) return;
        const alone = v.base ? gmOnlyFrame(page.html) : '';
        if (alone) { gmRealUrl = alone; src = alone; el.gmPprox.hidden = !prefs.proxyOn; gmLoadUi(true, viaProxy ? 'Opening the game through the proxy…' : 'Starting game…', 70); }
        else {
          let html = injectBase(page.html, page.url, v.base); if (v.base) html = await gmInline(html, page.url, 0, my); if (my !== gmRun) return;
          html = gmShim(html); gmHtml = html; gmBlob = URL.createObjectURL(new Blob([html], { type: 'text/html' })); src = gmBlob; gmLoadUi(true, 'Starting game…', 70);
        }
      } catch { if (my !== gmRun) return; gmLoadUi(true, 'Opening the game directly…', 60); }
    }
  } catch { if (my !== gmRun) return; gmLoadUi(true, 'That game couldn’t be started. Try another source, or open it in a cloaked window.'); return; }
  fr.setAttribute('allow', 'fullscreen; gamepad; autoplay; clipboard-write; encrypted-media; accelerometer; gyroscope; picture-in-picture; web-share');
  /* A page that lives on another address can safely have its own storage (it is still walled off from District), and many games need it.
     A page made from District's own files (a blob or srcdoc) must not, or it would share District's storage. */
  const remote = /^https?:/i.test(src) && (() => { try { return new URL(src).origin !== location.origin; } catch { return false; } })();
  if (prefs.gamesSaves || loose) fr.removeAttribute('sandbox');
  else fr.setAttribute('sandbox', 'allow-scripts ' + (v.px || emu || remote ? 'allow-same-origin ' : '') + 'allow-pointer-lock allow-popups allow-forms allow-modals allow-downloads allow-orientation-lock allow-presentation');
  fr.onload = () => { if (my === gmRun && fr.src !== 'about:blank') { clearTimeout(gmTimer); gmLoadUi(false, '', 100); } };
  const proxUrl = gmRealUrl || v.url;
  if (viaProxy && /^https?:/.test(proxUrl) && prefs.proxyOn) {
    fr.dataset.px = '1'; gmTimer = setTimeout(() => { if (my === gmRun) gmLoadUi(true, 'Still loading… some games take a while. You can also open it in a cloaked window.'); }, 15000);
    try { await DP.load(fr, prefs.proxyEngine, proxUrl); }
    catch (e) { if (my === gmRun) gmLoadUi(true, 'The proxy couldn’t open this game' + (e && e.message ? ' (' + e.message + ')' : '') + '. Check that District is running with its server, or pick another proxy in Settings.'); }
    return;
  }
  fr.src = src;
  gmTimer = setTimeout(() => { if (my === gmRun) gmLoadUi(true, 'Still loading… some games take a while. You can also open it in a cloaked window.'); }, 15000);
}
function gmOpenCloaked() {
  if (!gmCur) return;
  if (!gmHtml) { const u = gmRealUrl || (gmVs(gmCur)[gmVer] || gmVs(gmCur)[0]).url; if (!u.startsWith('lumin:')) window.open(u, '_blank', 'noopener'); else toast('Open Lumin games from the player.'); return; }
  if (prefs.cloakMethod === 'blob') { window.open(URL.createObjectURL(new Blob([gmHtml], { type: 'text/html' })), '_blank'); return; }
  const w = window.open('about:blank', '_blank'); if (!w) { toast('Pop-ups are blocked. Allow pop-ups for this page, then try again.'); return; }
  w.document.open(); w.document.write(gmHtml); w.document.close();
}

/* about page */
let abObs = null, abKey = '';
function aboutShow() {
  luSym('puzzle'); luSym('palette');
  el.abV.textContent = 'Version ' + APP_VERSION; el.abGamesP.textContent = 'Thousands of games and Flash classics from ' + Object.keys(GSRC).length + ' libraries.';
  el.abG.textContent = Math.max(gmList.length, GM_TOTAL).toLocaleString() + '+ games'; el.abM.textContent = (aiModels.length || '10+') + ' AI models';
  const nums = [['abNGames', Math.max(gmList.length, GM_TOTAL)], ['abNSrc', Object.keys(GSRC).length], ['abNAi', aiModels.length || 10], ['abNIcons', Object.keys(LUCIDE).length]], key = nums.map(x => x[1]).join(',');
  if (abKey !== key) { abKey = key; nums.forEach(([id, n]) => { const e = el[id], t0 = performance.now(); const tick = t => { const k = Math.min(1, (t - t0) / 900); e.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }
  if (abObs) return;
  abObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); abObs.unobserve(e.target); } }), { root: el.abMain, threshold: .1 });
  $$('#about-page .rev').forEach((n, i) => { n.style.setProperty('--d', (i % 3) * 70 + 'ms'); abObs.observe(n); });
  el.abAi.addEventListener('click', () => openInternal(AI_URL)); el.abGames.addEventListener('click', () => openInternal(GAMES_URL)); el.abMusic.addEventListener('click', () => openInternal(MUSIC_URL)); el.abYoutube.addEventListener('click', () => openInternal(YOUTUBE_URL));
  $$('#about-page .ab-tile[data-go]').forEach(b => b.addEventListener('click', () => { const g = b.dataset.go; if (g === 'ai') openInternal(AI_URL); else if (g === 'games') openInternal(GAMES_URL); else if (g === 'music') openInternal(MUSIC_URL); else if (g === 'youtube') openInternal(YOUTUBE_URL); else openSettings(); }));
  el.abCredits.addEventListener('click', () => { openSettings('credits'); });
}

/* load watching and the error screen */
const SPLASH = ["Smarter Tools. Better Learning.", "This tagline was written by a very confident goldfish.", "Fun fact: a group of flamingos is called a flamboyance.", "Loading personality… 97% complete.", "No cats were harmed in the making of this tab.", "Your tab count says a lot about you. Mostly “one more.”", "Plot twist: the cheese was inside the mouse the whole time.", "Today’s mood: a raccoon that found a pizza.", "Breaking news: you opened a browser. Experts are stunned.", "If a tab closes in the forest, does anyone read it?", "This page is powered by snacks and optimism.", "Penguins propose with pebbles. Romance is alive.", "Cows have best friends. Be someone’s best cow.", "Beep boop. That’s all I know. Beep.", "Bananas are berries. Strawberries are not. Nature is chaos.", "Somewhere, a duck is judging your search history.", "A wild search bar appeared!", "Octopuses have three hearts. Show-offs.", "The crown is purely decorative. District is a democracy.", "Warning: contents may include dad jokes.", "Wombats make cube-shaped poop. You’re welcome.", "May your Wi‑Fi be strong and your tabs be few.", "Have a nice day, or don’t. I’m a tagline, not your mom.", "Sharks are older than trees. Think about that.", "Press F to pay respects to your 19 open tabs.", "This sentence is false. Anyway, search something!", "Hello, {name}. You look great today.", "Welcome back, {name}. We saved you a seat.", "{name}, the internet missed you. A little.", "Honey never spoils. Neither does a good meme.", "Snails can sleep for years. Goals.", "I’m not saying it’s aliens, but it’s aliens. Search it.", "Sloths are fast when nobody’s watching.", "Eat a snack. Pet a dog. Open fewer tabs.", "Your future self called. They want a glass of water.", "If you can read this, you’re doing great.", "Hot take: pineapple belongs on pizza and in search results.", "Otters hold hands while they sleep. Be like otters.", "Why did the tab cross the road? To get to the other site.", "Knock knock. Who’s there? A search bar. A search bar who? Exactly.", "Do not feed the algorithm after midnight.", "This tab is 40% water, 60% vibes.", "Fun fact: you’re blinking right now. Now you’re thinking about it.", "Cats rule, dogs drool, tabs multiply.", "District: now with 12% more nonsense.", "Dolphins have names for each other. Yours is probably “Search Bar Enjoyer.”", "In case no one told you today: nice.", "There’s a squirrel behind you. Just kidding. Maybe.", "Rubber ducks are great listeners. Underrated.", "Chickens can recognize about a hundred faces. Smile at one.", "Ctrl + Z can’t undo everything. But it tries.", "Spaghetti is just long pasta. Let that sink in.", "Yes, you can still call it “surfing the web.” We won’t tell.", "An elephant can’t jump. A tab can’t either. Relatable.", "Moon update: still up there.", "It’s not a bug, it’s a surprise feature.", "Squeak squeak. That was a computer mouse.", "Welcome to the internet. Please mind the memes.", "Drumroll please… nothing happened. You’re welcome.", "The cloud is just someone else’s computer. Hi, computer!", "Local goose seen honking at a keyboard. More at 11.", "A hot dog is a sandwich. Fight me in the comments.", "Tiny reminder: you can pet the dog. Any dog. Ask first.", "Eight legs, eight eyes, zero rent. Spiders are winning.", "If it works, don’t touch it. If it doesn’t, turn it off and on.", "Imagine a world where every tab is the one you wanted.", "Jellyfish have no brain and still show up daily. Respect.", "Not all who wander are lost. Some are just on the wrong tab."];
const splashPool = () => { const nm = (prefs.userName || '').trim(); return SPLASH.filter(l => nm || !l.includes('{name}')).map(l => l.replace(/\{name\}/g, nm)); };
let splashI = 0, splashWas = false, splashKey = '', splashSid = 0;
function splashNext() {
  const t = el.splash;
  if (!prefs.splashOn) { t.textContent = SPLASH[0]; return; }
  const pool = splashPool(); let n; do n = Math.random() * pool.length | 0; while (n === splashI && pool.length > 1);
  splashI = n; if (t.textContent === pool[n]) return;
  if (document.hidden) { t.textContent = pool[n]; return; }
  t.classList.add('swap'); setTimeout(() => { t.textContent = pool[n]; t.classList.remove('swap'); }, 340);
}
setInterval(() => { if (!document.hidden && splashWas && prefs.splashOn && !Perf.on()) splashNext(); }, 60000);
let watchId = 0;
function watchLoad(t, e, url) {
  const id = t.wid = ++watchId; clearTimeout(t.wt); t.err = null;
  t.wt = setTimeout(() => { if (t.wid === id && t.loading) failLoad(t, e, 'timeout', 'The page took too long to respond.', url); }, 25000);
}
function failLoad(t, e, kind, msg, url) {
  clearTimeout(t.wt); t.loading = false;
  const pm = /^px:([a-z]+):/.exec(url || '');
  const er = t.err = { url: e.url, kind, msg, proxied: url !== e.url, engine: pm ? (pm[1] === 'auto' ? 'scramjet' : pm[1]) : '', fault: Faults.classify(kind, msg) };
  paintErr(t, e); render();
  /* Some messages could mean several things (a timeout, a dropped tunnel). Ask the server and the tunnel, then update the card. */
  if (Faults.needsCheck(er.fault)) Faults.diagnose(er.fault).then(f => { if (t.err === er && (f.code !== er.fault.code || f.checked !== er.fault.checked)) { er.fault = f; paintErr(t, e); } });
}
function paintErr(t, e) {
  if (!t.errNode) { t.errNode = mk('div', 'pane errpage'); el.panes.append(t.errNode); }
  const er = t.err, f = er.fault || Faults.classify(er.kind, er.msg);
  const card = mk('div', 'err-card'), ic = mk('div', 'err-ico'), h = mk('h2'), code = mk('div', 'err-code'), p = mk('p'), u = mk('div', 'err-url'), acts = mk('div', 'err-acts');
  ic.append(svg(f.code === 'DS01' || f.code === 'DS06' ? 'i-wifi-off' : 'i-triangle-alert')); h.textContent = er.kind === 'bad' ? 'That address can’t be opened' : f.title;
  code.append(mk('b')); code.firstChild.textContent = f.code; code.append(' · ' + f.stage);
  p.textContent = f.hint; u.textContent = er.url; u.title = er.url;
  const b = (label, icon, fn, primary) => { const x = mk('button', primary ? 'cta' : 'btn'); x.type = 'button'; x.append(svg(icon), label); x.addEventListener('click', fn); return x; };
  const retry = () => { t.err = null; if (t.frame) delete t.frame.dataset.u; render(); };
  const other = er.engine === 'scramjet' ? 'ultraviolet' : 'scramjet', otherName = other === 'scramjet' ? 'Scramjet' : 'Ultraviolet';
  if (f.action === 'reload') acts.append(b('Reload District', 'i-refresh-cw', () => location.reload(), true), b('Try again', 'i-rotate-cw', retry));
  else acts.append(b('Try again', 'i-refresh-cw', retry, f.action !== 'engine'));
  if (er.proxied && er.engine && f.action !== 'reload') acts.append(b('Try ' + otherName, 'i-zap', () => { e.px = other; retry(); }, f.action === 'engine'));
  if (er.proxied) acts.append(b('Open without proxy', 'i-unplug', () => { e.direct = true; retry(); }));
  const a = mk('a', 'btn'); a.href = er.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.dataset.direct = '1'; a.append(svg('i-external-link'), 'Open in a new tab'); acts.append(a);
  acts.append(b('Home', 'i-house', () => { t.err = null; if (t === cur) goHome(); else render(); }));
  card.append(ic, h, code, p);
  if (f.checked) { const ck = mk('p', 'err-checked'); ck.textContent = f.checked; card.append(ck); }
  const more = mk('details', 'err-more'), sum = mk('summary'), pre = mk('pre'), cp = b('Copy report', 'i-copy', () => copyText(Faults.report(f, er), () => toast('Copied. It has the error code and the site’s name, not the full address.')));
  sum.textContent = 'Technical details'; pre.textContent = er.msg || '(no message)'; more.append(sum, pre, cp);
  card.append(u, acts, more);
  if (er.proxied) { const sm = mk('small'); sm.append('Sites load through the proxy. '); const l = mk('button', 'linkbtn'); l.type = 'button'; l.textContent = 'Turn the proxy off'; l.addEventListener('click', () => { setv('proxyOn', false); syncSettings(); toast('Proxy turned off. Sites now load directly.'); retry(); }); sm.append(l); card.append(sm); }
  t.errNode.replaceChildren(card);
}

/* custom context menu and find bar */
function ctxItem(icon, label, fn, hint, disabled) {
  const b = mk('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.append(svg(icon), label);
  if (hint) { const sm = mk('small'); sm.textContent = hint; b.append(sm); }
  b.disabled = !!disabled; b.addEventListener('click', () => { closeCtx(); fn(); }); return b;
}
const ctxSep = () => { const h = mk('hr'); h.setAttribute('role', 'separator'); return h; };
function openCtx(x, y, items) {
  el.ctx.replaceChildren(...items); el.ctx.hidden = false;
  const w = el.ctx.offsetWidth, h = el.ctx.offsetHeight;
  el.ctx.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; el.ctx.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  const f = el.ctx.querySelector('button:not(:disabled)'); if (f) f.focus();
}
const closeCtx = () => { el.ctx.hidden = true; };
function searchText(t) { if (entry().url && prefs.tabsBar) newTab(true); search(t); }
document.addEventListener('contextmenu', e => {
  if (e.defaultPrevented || e.target.closest('input,textarea,select,[contenteditable],dialog,.findbar')) return;
  e.preventDefault();
  const items = [], sel = getSelection().toString().trim(), tabNode = e.target.closest('.tab'), tb = tabNode && tabs.find(x => x.node === tabNode);
  if (sel && sel.length < 200) items.push(ctxItem('s-copy', 'Copy', () => copyText(sel, () => toast('Copied.')), 'Ctrl+C'), ctxItem('s-search', 'Search “' + (sel.length > 24 ? sel.slice(0, 24) + '…' : sel) + '”', () => searchText(sel)), ctxSep());
  if (tb) {
    items.push(ctxItem('s-reload', 'Reload tab', () => { select(tb); el.reload.click(); }), ctxItem('s-copy', 'Duplicate tab', () => { select(tb); dupTab(); }), ctxItem('s-x', 'Close tab', () => closeTab(tb)),
      ctxItem('s-trash', 'Close other tabs', () => tabs.slice().forEach(x => { if (x !== tb) closeTab(x); }), '', tabs.length < 2));
  } else {
    const en = entry();
    items.push(ctxItem('s-left', 'Back', () => step(-1), 'Alt+←', cur.i === 0), ctxItem('s-right', 'Forward', () => step(1), 'Alt+→', cur.i >= cur.entries.length - 1), ctxItem('s-reload', 'Reload', () => el.reload.click(), '', !en.url || isInternal(en.url)), ctxSep(),
      ctxItem('s-plus', 'New tab', () => prefs.tabsBar ? newTab() : goHome(), 'Alt+T'), ctxItem('s-link', 'Copy page link', copyLink), ctxItem('s-bookmark', 'Bookmark this page', () => el.pin.click(), '', !en.url || isInternal(en.url)), ctxSep(),
      ctxItem('s-search', 'Find in page', openFind, 'Ctrl+F'), ctxItem('s-split', 'Split view', openSplit), ctxItem('s-max', 'Full screen', () => el.fs.click()), ctxSep(), ctxItem('s-gear', 'Settings', openSettings));
  }
  openCtx(e.clientX, e.clientY, items);
});
document.addEventListener('pointerdown', e => { if (!el.ctx.hidden && !e.target.closest('#ctx')) closeCtx(); });
document.addEventListener('scroll', () => closeCtx(), true);
addEventListener('resize', closeCtx);
let fbRanges = [], fbI = -1;
const fbRoots = () => (split || [cur]).map(paneOf).filter(p => p && p.tagName !== 'IFRAME');
function fbRun() {
  const q = el.fbQ.value.trim().toLowerCase(); fbRanges = [];
  if (q) fbRoots().forEach(root => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.data.trim() && n.parentElement && !n.parentElement.closest('script,style,svg,[hidden]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    let n; while ((n = tw.nextNode())) { const t = n.data.toLowerCase(); let i = t.indexOf(q); while (i >= 0) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + q.length); fbRanges.push(r); i = t.indexOf(q, i + q.length); } }
  });
  fbI = fbRanges.length ? 0 : -1; fbPaint();
}
function fbPaint() {
  const c = fbRanges[fbI];
  if (window.CSS && CSS.highlights && typeof Highlight !== 'undefined') { CSS.highlights.set('find', new Highlight(...fbRanges)); if (c) CSS.highlights.set('find-cur', new Highlight(c)); else CSS.highlights.delete('find-cur'); }
  else if (c) { const sl = getSelection(); sl.removeAllRanges(); sl.addRange(c); }
  el.fbN.textContent = fbRanges.length ? (fbI + 1) + '/' + fbRanges.length : el.fbQ.value ? '0/0' : '';
  if (c && c.startContainer.parentElement) c.startContainer.parentElement.scrollIntoView({ block: 'center' });
}
function fbStep(d) { if (!fbRanges.length) return; fbI = (fbI + d + fbRanges.length) % fbRanges.length; fbPaint(); }
function openFind() { el.findbar.hidden = false; el.fbQ.focus(); el.fbQ.select(); fbRun(); }
function closeFind() { if (el.findbar.hidden) return; el.findbar.hidden = true; fbRanges = []; if (window.CSS && CSS.highlights) { CSS.highlights.delete('find'); CSS.highlights.delete('find-cur'); } }
el.fbQ.addEventListener('input', fbRun);
el.fbQ.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fbStep(e.shiftKey ? -1 : 1); } });
el.fbPrev.addEventListener('click', () => fbStep(-1)); el.fbNext.addEventListener('click', () => fbStep(1)); el.fbX.addEventListener('click', closeFind);

