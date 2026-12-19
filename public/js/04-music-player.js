/* ================= Music (district://music) ================= */
const MU_IV = ['https://invidious.nerdvpn.de', 'https://inv.nadeko.net', 'https://invidious.drgns.space', 'https://vid.puffyan.us', 'https://invidious.privacyredirect.com'];
const MU_PIPED = ['https://pipedapi.kavin.rocks', 'https://api.piped.privacydev.net', 'https://pipedapi.adminforge.de'];
const MU_ENGINES = [['ytdlp', 'yt-dlp'], ['piped', 'Piped'], ['ytm', 'YT Music (direct)'], ['audius', 'Audius']];
let AUDIUS = 'https://api.audius.co/v1'; const AUD_APP = 'app_name=District';
const MU_STARTERS = ['Taylor Swift', 'Drake', 'Billie Eilish', 'The Weeknd', 'Dua Lipa', 'Kendrick Lamar', 'Ed Sheeran', 'Olivia Rodrigo', 'Bruno Mars', 'Ariana Grande'];
const MU_MOODS = ['Pop hits', 'Hip-hop', 'Rock classics', 'Lo-fi beats', 'Study focus', 'Workout', 'Chill', 'Throwbacks'];
const mp = { q: [], i: -1, playing: false, loading: false, pos: 0, dur: 0, run: 0, vol: +store.get('district.music.vol', .8), shuffle: !!store.get('district.music.shuffle', false), repeat: +store.get('district.music.repeat', 0), engine: (e => (e === 'ytm' || e === 'audius' || e === 'ytdlp') ? e : 'piped')(store.get('district.music.engineV2', false) ? store.get('district.music.engine', 'piped') : 'piped'), pref: '' };
mp.pref = mp.engine;
let muLiked = store.get('district.music.liked', []), muRecent = store.get('district.music.recent', []), muPl = store.get('district.music.lists', []);
const muArt = store.get('district.music.artists', {}), muVid = store.get('district.music.vids', {});
let muBuilt = false, muStack = [], muCur = { v: 'home' }, muPanel = '', ytP = null, ytLoading = null, ytWait = null, ivLive = null, muLyr = null, muLyrKey = '';
const mfmt = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const tkey = t => (t.title + '|' + t.artist).toLowerCase();
const art600 = u => u ? u.replace(/\/\d+x\d+(bb)?(-\d+)?\./, '/600x600bb.') : '';
const muSave = (k, v) => store.set('district.music.' + k, v);
async function fjson(url, ms = 9000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try { const r = await DP.fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(tm); }
}
/* The tunnel has no CORS rules, so the old script-tag (JSONP) trick isn't needed. This just asks for plain JSON. */
const fjsonp = (url, ms) => fjson(url.replace(/&?output=jsonp/, '').replace(/[?&]callback=$/, ''), ms);
const fitunes = url => fjson(url);
const fromItunes = x => ({ title: x.trackName, artist: x.artistName, album: x.collectionName || '', art: art600(x.artworkUrl100), dur: (x.trackTimeMillis || 0) / 1000, aid: x.artistId, cid: x.collectionId });

/* artist pictures: Deezer first, then Wikipedia, so searches always get a face */
async function artistImg(name) {
  const k = name.toLowerCase(); if (muArt[k] !== undefined) return muArt[k];
  let u = '';
  try { const d = await fjsonp('https://api.deezer.com/search/artist?limit=1&output=jsonp&q=' + enc(name) + '&callback='); const a = d.data && d.data[0]; u = a ? (a.picture_xl || a.picture_big || '') : ''; if (/\/artist\/\/|\/images\/artist\/[^/]*$/.test(u) && !/\/artist\/[0-9a-f]{8,}/.test(u)) u = ''; } catch { /* try Wikipedia */ }
  if (!u) { try { const d = await fjson('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1&prop=pageimages&pithumbsize=600&gsrsearch=' + enc(name + ' musician singer band')); const pg = d.query && Object.values(d.query.pages)[0]; u = pg && pg.thumbnail ? pg.thumbnail.source : ''; } catch { /* no picture */ } }
  muArt[k] = u; const ks = Object.keys(muArt); if (ks.length > 400) delete muArt[ks[0]]; muSave('artists', muArt); return u;
}
function artImg(box, name, fallback) {
  box.dataset.i = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?'; box.style.setProperty('--h', gmHue(name.toLowerCase()));
  const put = u => { const im = mk('img'); im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { im.remove(); box.classList.add('nothumb'); }; DP.src(im, u); box.classList.remove('nothumb'); box.append(im); };
  box.classList.add('nothumb');
  artistImg(name).then(u => { if (u) put(u); else if (fallback) put(fallback); });
}

/* finding something playable for a track */
async function muNodes() {
  if (ivLive) return ivLive;
  ivLive = MU_IV.slice();
  fjson('https://api.invidious.io/instances.json?sort_by=type,health', 6000).then(d => { const h = d.filter(x => x[1] && x[1].type === 'https' && x[1].api).map(x => x[1].uri); if (h.length) ivLive = h; }).catch(() => {});
  return ivLive;
}
function muRank(list, t) {
  const bad = /\b(cover|karaoke|instrumental|reaction|tutorial|slowed|sped up|8d|nightcore)\b/i, want = t.title.toLowerCase(), first = t.artist.toLowerCase().split(' ')[0];
  return list.filter(x => x.videoId && x.lengthSeconds > 30 && x.lengthSeconds < 900).map(x => {
    let sc = 0; const ti = (x.title || '').toLowerCase();
    if (ti.includes(want)) sc += 4; if ((x.author || '').toLowerCase().includes(first)) sc += 3; if (/official audio|topic|provided to youtube/i.test(x.title + ' ' + x.author)) sc += 2;
    if (bad.test(x.title) && !bad.test(t.title)) sc -= 5; if (t.dur && Math.abs(x.lengthSeconds - t.dur) < 6) sc += 3; else if (t.dur && Math.abs(x.lengthSeconds - t.dur) > 40) sc -= 2;
    return { ...x, sc };
  }).sort((a, b) => b.sc - a.sc);
}
async function muFind(t) {
  const key = tkey(t); if (muVid[key]) return muVid[key];
  const qs = t.artist + ' ' + t.title + ' audio'; let out = [];
  for (const base of await muNodes()) { try { out = muRank(await fjson(base + '/api/v1/search?type=video&fields=videoId,title,author,lengthSeconds&q=' + enc(qs), 7000), t); if (out.length) break; } catch { /* next node */ } }
  if (!out.length) for (const base of MU_PIPED) { try { const j = await fjson(base + '/search?filter=music_songs&q=' + enc(qs), 7000); out = muRank((j.items || []).map(x => ({ videoId: String(x.url || '').split('v=')[1], title: x.title, author: x.uploaderName, lengthSeconds: x.duration })), t); if (out.length) break; } catch { /* next node */ } }
  if (!out.length) throw new Error('nothing found');
  muVid[key] = out.slice(0, 4).map(x => x.videoId); const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return muVid[key];
}
/* yt-dlp: the District server asks yt-dlp (a free program) to find a song on YouTube Music and hands the sound to the browser.
   It only works when yt-dlp is installed on the server (npm run music:install). Nothing here goes through the proxy tunnel, because it is District's own server. */
const muYt = { ok: false, known: false, at: 0, p: null, said: false };
function muYtLoad(force) {
  if (muYt.p) return muYt.p;
  if (!force && muYt.known && (muYt.ok || Date.now() - muYt.at < 15000)) return Promise.resolve(muYt);
  return muYt.p = fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(j => {
    muYt.known = true; muYt.at = Date.now(); muYt.ok = !!(j.music && j.music.ytdlp);
    /* nobody has picked a source yet, and the server has yt-dlp: use it. */
    if (muYt.ok && !store.get('district.music.engineV2', false) && mp.pref !== 'ytdlp' && !mp.q.length) mp.pref = mp.engine = 'ytdlp';
    if (muBuilt) muPaintBar();
    return muYt;
  }).catch(() => { muYt.at = Date.now(); return muYt; }).finally(() => { muYt.p = null; });
}
muYtLoad();
async function ytdApi(path, ms = 45000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(path, { signal: ac.signal });
    if (!r.ok) { let b = {}; try { b = await r.json(); } catch { /* no details */ } throw Object.assign(new Error(b.error || 'HTTP ' + r.status), { code: b.code || 'failed' }); }
    return await r.json();
  } finally { clearTimeout(tm); }
}
const ytTrack = x => ({ title: x.title, artist: x.artist || '', album: '', art: x.art || '', dur: x.dur || 0, yt: x.id });
async function ytdlpFind(t) {
  if (t.yt) return [t.yt];
  const key = 'yt|' + tkey(t); if (muVid[key]) return muVid[key];
  const j = await ytdApi('/api/music/search?limit=10&q=' + enc(t.artist + ' ' + t.title));
  const out = muRank((j.items || []).map(x => ({ videoId: x.id, title: x.title, author: x.artist, lengthSeconds: x.dur || 200 })), t);
  if (!out.length) throw Object.assign(new Error('Nothing like it was found on YouTube Music.'), { code: 'none' });
  muVid[key] = out.slice(0, 3).map(x => x.videoId); const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return muVid[key];
}
/* asks the server for the first byte, so a problem (yt-dlp missing, YouTube saying no) comes back as words instead of a silent error */
async function ytdlpUrl(id) {
  const url = '/api/music/stream?id=' + enc(id), r = await fetch(url, { headers: { Range: 'bytes=0-0' } });
  if (!r.ok) { let b = {}; try { b = await r.json(); } catch { /* no details */ } throw Object.assign(new Error(b.error || 'HTTP ' + r.status), { code: b.code || 'failed' }); }
  try { await r.arrayBuffer(); } catch { /* only the first byte */ }
  return url;
}
const YT_STOP = /^(missing|blocked|parked|outdated|limit|busy)$/;   /* trying the song's other versions would not help */
/* Audius: a free streaming site for independent artists. Look a song up there and play its stream (it plays through the proxy tunnel). */
const audStream = id => AUDIUS + '/tracks/' + enc(id) + '/stream?' + AUD_APP;
const audTrack = x => ({ title: x.title, artist: (x.user && x.user.name) || '', album: '', art: x.artwork && (x.artwork['480x480'] || x.artwork['1000x1000'] || x.artwork['150x150']) || '', dur: x.duration || 0, aud: x.id });
async function audFind(t) {
  if (t.aud) return t.aud;
  const key = 'aud|' + tkey(t); if (muVid[key]) return muVid[key][0];
  const j = await fjson(AUDIUS + '/tracks/search?' + AUD_APP + '&limit=12&query=' + enc(t.artist + ' ' + t.title), 8000), want = t.title.toLowerCase().replace(/\s*[([].*$/, '').trim(), first = t.artist.toLowerCase().split(' ')[0];
  const best = (j.data || []).filter(x => x.id && x.is_streamable !== false && x.title).map(x => {
    const ti = x.title.toLowerCase(); let sc = 0;
    if (ti === want || ti.includes(want) || (ti.length > 3 && want.includes(ti))) sc += 5;
    if (((x.user && x.user.name) || '').toLowerCase().includes(first)) sc += 4;
    if (t.dur && x.duration && Math.abs(x.duration - t.dur) < 6) sc += 2;
    return { id: x.id, sc };
  }).sort((a, b) => b.sc - a.sc)[0];
  if (!best || best.sc < 9) throw new Error('not on Audius');
  muVid[key] = [best.id]; const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return best.id;
}
async function pipedStream(id) {
  const pick = a => a.filter(x => x.url).sort((x, y) => Math.abs((x.bitrate || 0) - 130000) - Math.abs((y.bitrate || 0) - 130000))[0];
  for (const base of MU_PIPED) { try { const j = await fjson(base + '/streams/' + id, 8000), m4 = (j.audioStreams || []).filter(x => /mp4|m4a/i.test(x.mimeType || x.format || '')), s = pick(m4.length ? m4 : j.audioStreams || []); if (s) return s.url; } catch { /* next */ } }
  for (const base of await muNodes()) { try { const j = await fjson(base + '/api/v1/videos/' + id + '?fields=adaptiveFormats', 8000), a = (j.adaptiveFormats || []).filter(f => /^audio\//.test(f.type || '')), m4 = a.filter(f => /mp4/.test(f.type)), s = pick(m4.length ? m4 : a); if (s) return s.url; } catch { /* next */ } }
  throw new Error('no stream');
}

/* the engines: YT Music (YouTube player) and Piped (plain audio) */
const muAudio = new Audio(); muAudio.preload = 'auto';
const muPlain = () => mp.engine !== 'ytm';   /* Piped and Audius both play plain audio through one audio tag */
muAudio.addEventListener('ended', () => { if (muPlain()) mpNext(true); });
muAudio.addEventListener('error', () => { if (muPlain() && muAudio.src) { mp.playing = false; mpEmit(); } });
function ytEnsure() {
  if (ytP) return Promise.resolve(ytP);
  return ytLoading || (ytLoading = new Promise((res, rej) => {
    const make = () => { ytP = new YT.Player('mp-yt', { height: '1', width: '1', playerVars: { playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0 }, events: { onReady: () => { ytP.setVolume(mp.vol * 100); res(ytP); }, onStateChange: e => ytState(e.data), onError: e => { if (ytWait) { const w = ytWait; ytWait = null; w.rej(new Error('yt ' + e.data)); } } } }); };
    if (window.YT && YT.Player) { make(); return; }
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (prev) prev(); make(); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => { ytLoading = null; rej(new Error('YouTube failed to load')); }; document.head.append(sc);
  }));
}
function ytState(s) {
  if (s === 1) { if (ytWait) { const w = ytWait; ytWait = null; clearTimeout(w.tm); w.res(); } mp.playing = true; mp.loading = false; }
  else if (s === 2) mp.playing = false; else if (s === 3) mp.loading = true;
  else if (s === 0 && mp.engine === 'ytm') { mpNext(true); return; }
  mpEmit();
}
async function engPlay(id, my) {
  if (mp.engine === 'ytm') {
    const p = await ytEnsure(); muAudio.pause();
    await new Promise((res, rej) => { ytWait = { res, rej, tm: setTimeout(() => { ytWait = null; rej(new Error('timeout')); }, 9000) }; p.loadVideoById(id); });
  } else {
    if (ytP && ytP.pauseVideo) ytP.pauseVideo();
    const src = mp.engine === 'audius' ? audStream(id) : mp.engine === 'ytdlp' ? await ytdlpUrl(id) : await pipedStream(id);
    if (my !== undefined && my !== mp.run) return;   /* the listener already picked something else */
    DP.src(muAudio, src); muAudio.volume = mp.vol; await muAudio.play(); mp.playing = true; mp.loading = false;
  }
}
const engPause = () => { if (mp.engine === 'ytm') { if (ytP && ytP.pauseVideo) ytP.pauseVideo(); } else muAudio.pause(); mp.playing = false; mpEmit(); };
const engResume = () => { if (mp.engine === 'ytm') { if (ytP && ytP.playVideo) ytP.playVideo(); } else muAudio.play().catch(() => {}); mp.playing = true; mpEmit(); };
const engSeek = s => { if (mp.engine === 'ytm') { if (ytP && ytP.seekTo) ytP.seekTo(s, true); } else muAudio.currentTime = s; mp.pos = s; mpEmit(); };
function engVol(v) { mp.vol = v; muSave('vol', v); if (ytP && ytP.setVolume) ytP.setVolume(v * 100); muAudio.volume = v; }
setInterval(() => {
  if (!mp.q.length) return;
  if (mp.engine === 'ytm' && ytP && ytP.getCurrentTime && mp.playing) { mp.pos = ytP.getCurrentTime() || 0; mp.dur = ytP.getDuration() || mp.q[mp.i].dur || 0; }
  else if (muPlain() && muAudio.src) { mp.pos = muAudio.currentTime || 0; mp.dur = muAudio.duration || mp.q[mp.i].dur || 0; }
  else return;
  mpTick();
}, 400);

/* the queue */
async function mpLoad(startAt) {
  const t = mp.q[mp.i]; if (!t) return;
  mp.engine = mp.pref; const my = ++mp.run; mp.loading = true; mp.playing = false; mp.pos = 0; mp.dur = t.dur || 0; mpEmit(); muLyr = null; muLyrKey = '';
  if (prefs.musicRecent !== false) { muRecent = [t, ...muRecent.filter(x => tkey(x) !== tkey(t))].slice(0, 40); muSave('recent', muRecent); }
  try {
    let vids;
    if (t.aud && mp.engine !== 'audius') mp.engine = 'audius';   /* a song picked from Audius always plays from Audius */
    if (t.yt && mp.engine !== 'ytdlp') mp.engine = 'ytdlp';      /* so does one picked from YouTube Music */
    if (mp.engine === 'ytdlp') {
      await muYtLoad(); if (my !== mp.run) return;
      if (!muYt.ok) {
        mp.engine = 'piped';
        if (!muYt.said) { muYt.said = true; toast('yt-dlp isn’t set up on this server yet, so songs play through Piped. Docs → Music shows the one-line setup.'); }
      } else {
        try { vids = await ytdlpFind(t); if (my !== mp.run) return; }
        catch (e) { if (my !== mp.run) return; mp.engine = 'piped'; toast((e.code && e.code !== 'failed' ? e.message + ' ' : 'yt-dlp couldn’t search just now. ') + '“' + t.title + '” plays through Piped.'); }   /* only for this song */
      }
    }
    if (mp.engine === 'audius') {
      try { vids = [await audFind(t)]; if (my !== mp.run) return; }
      catch { if (my !== mp.run) return; mp.engine = 'piped'; toast('“' + t.title + '” isn’t on Audius, so it plays through Piped.'); }   /* only for this song */
    }
    if (!vids) vids = await muFind(t);
    if (my !== mp.run) return;
    let ok = false, why = null;
    for (const id of vids) { try { await engPlay(id, my); ok = true; break; } catch (e) { if (my !== mp.run) return; why = e; if (mp.engine === 'ytdlp' && YT_STOP.test((e && e.code) || '')) break; } }
    if (my !== mp.run) return;
    if (!ok && mp.engine === 'ytdlp') delete muVid['yt|' + tkey(t)];
    if (!ok && (mp.engine === 'audius' || mp.engine === 'ytdlp') && !t.aud && !t.yt) {
      const from = mp.engine; mp.engine = 'piped';
      toast(from === 'ytdlp' ? (why && why.code ? why.message + ' ' : 'yt-dlp couldn’t play “' + t.title + '”. ') + 'Trying Piped.' : 'Audius couldn’t play “' + t.title + '”, trying Piped.');
      for (const id of await muFind(t)) { try { await engPlay(id, my); ok = true; break; } catch { if (my !== mp.run) return; } }
    }
    if (my !== mp.run) return;
    if (!ok) throw new Error('unplayable');
    if (startAt) engSeek(startAt);
  } catch { if (my === mp.run) { mp.loading = false; toast('Couldn’t play “' + t.title + '”. Skipping.'); mpNext(true); } }
  mpEmit();
}
function mpPlay(list, i) { mp.q = list.slice(); mp.i = i; mpLoad(); }
function mpNext(auto) {
  if (!mp.q.length) return;
  if (auto && mp.repeat === 2) { mpLoad(); return; }
  let n = mp.i + 1;
  if (mp.shuffle && mp.q.length > 1) { do n = Math.random() * mp.q.length | 0; while (n === mp.i); }
  if (n >= mp.q.length) { if (mp.repeat === 1 || !auto) n = 0; else { mp.playing = false; mp.loading = false; mpEmit(); return; } }
  mp.i = n; mpLoad();
}
function mpPrev() { if (!mp.q.length) return; if (mp.pos > 4) { engSeek(0); return; } mp.i = (mp.i - 1 + mp.q.length) % mp.q.length; mpLoad(); }
function mpToggle() { if (!mp.q.length) { openInternal(MUSIC_URL); return; } if (mp.loading && !mp.playing) return; mp.playing ? engPause() : engResume(); }
async function mpSwitch(e) {
  if (e === mp.pref) return;
  if (e === 'ytdlp') { await muYtLoad(true); if (!muYt.ok) { toast('yt-dlp isn’t installed on this server yet. In the District folder run “npm run music:install”, then restart. Docs → Music has the details.'); return; } }
  const t = mp.q[mp.i], pos = mp.pos, was = mp.playing || mp.loading;
  engPause(); mp.engine = mp.pref = e; muSave('engine', e); muSave('engineV2', true);
  if (t && was) mpLoad(pos);
}
const muIsLiked = t => muLiked.some(x => tkey(x) === tkey(t));
function muToggleLike(t) {
  muLiked = muIsLiked(t) ? muLiked.filter(x => tkey(x) !== tkey(t)) : [t, ...muLiked]; muSave('liked', muLiked); mpEmit();
  if (muBuilt && (muCur.v === 'liked')) muRender();
}

/* syncing the toolbar, the media keys and the page */
function mpEmit() {
  const t = mp.q[mp.i];
  el.nowPlaying.textContent = t ? t.title + ' · ' + t.artist : 'Nothing playing'; el.nowPlaying.title = t ? 'Open Music' : '';
  el.npArt.hidden = !(t && t.art); if (t && t.art) DP.src(el.npArt, t.art);
  el.mPlay.querySelector('use').setAttribute('href', mp.loading && !mp.playing ? '#i-loader-circle' : mp.playing ? '#s-pause' : '#s-play'); luSym('loader-circle');
  el.mPlay.setAttribute('aria-label', mp.playing ? 'Pause' : 'Play'); el.mPlay.classList.toggle('spin', mp.loading && !mp.playing);
  if ('mediaSession' in navigator && t) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: (au => au && !DP.external(au) ? [{ src: au, sizes: '600x600' }] : [])(t.art ? DP.url(t.art) : '') });
    navigator.mediaSession.playbackState = mp.playing ? 'playing' : 'paused';
  }
  if (muBuilt) muPaintBar();
}
function mpTick() {
  if (!muBuilt) return;
  el.muPos.textContent = mfmt(mp.pos); el.muDur.textContent = mfmt(mp.dur);
  if (!muSeeking) { const v = mp.dur ? Math.min(1000, mp.pos / mp.dur * 1000) : 0; el.muRange.value = v; el.muRange.style.setProperty('--p', v / 10 + '%'); }
  muLyrTick();
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  [['play', mpToggle], ['pause', mpToggle], ['previoustrack', mpPrev], ['nexttrack', () => mpNext(false)]].forEach(([a, f]) => { try { ms.setActionHandler(a, f); } catch { /* unsupported */ } });
  try { ms.setActionHandler('seekto', d => engSeek(d.seekTime)); } catch { /* unsupported */ }
}
el.mPlay.addEventListener('click', mpToggle); el.mPrev.addEventListener('click', mpPrev); el.mNext.addEventListener('click', () => { if (!mp.q.length) openInternal(MUSIC_URL); else mpNext(false); });
el.nowPlaying.addEventListener('click', () => openInternal(MUSIC_URL));


