/* ================= Music (district://music) ================= */
const MU_IV = ['https://invidious.nerdvpn.de', 'https://inv.nadeko.net', 'https://invidious.drgns.space', 'https://vid.puffyan.us', 'https://invidious.privacyredirect.com'];
const MU_PIPED = ['https://pipedapi.kavin.rocks', 'https://api.piped.privacydev.net', 'https://pipedapi.adminforge.de'];
const MU_ENGINES = [['ytdlp', 'yt-dlp'], ['sc', 'SoundCloud'], ['piped', 'Piped'], ['ytm', 'YT Music (direct)']];
const MU_STARTERS = ['Taylor Swift', 'Drake', 'Billie Eilish', 'The Weeknd', 'Dua Lipa', 'Kendrick Lamar', 'Ed Sheeran', 'Olivia Rodrigo', 'Bruno Mars', 'Ariana Grande'];
const MU_MOODS = ['Pop hits', 'Hip-hop', 'Rock classics', 'Lo-fi beats', 'Study focus', 'Workout', 'Chill', 'Throwbacks'];
const mp = { q: [], i: -1, playing: false, loading: false, pos: 0, dur: 0, run: 0, vol: +store.get('district.music.vol', .8), shuffle: !!store.get('district.music.shuffle', false), repeat: +store.get('district.music.repeat', 0), engine: (e => (e === 'ytm' || e === 'sc' || e === 'ytdlp') ? e : 'piped')(store.get('district.music.engineV3', false) ? store.get('district.music.engine', 'piped') : 'piped'), pref: '' };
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
  box.dataset.i = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?'; box.style.setProperty('--h', hueOf(name.toLowerCase()));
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
/* x8rr's rule for "which result is the song": the ARTIST, the SONG, the VERSION and the LENGTH must all agree, or there is no match at all.
   The rule lives in one file the server also uses (server/music-rules.js); the browser loads it from the server. */
const muRules = () => muRules.p || (muRules.p = import('/api/music/rules.js').catch(e => { muRules.p = null; throw e; }));
async function muFind(t) {
  const key = tkey(t); if (muVid[key]) return muVid[key];
  const R = await muRules(), want = { artist: t.artist || '', title: t.title, dur: t.dur || 0 }, qs = (t.artist + ' ' + t.title).trim();
  let hit = null;
  /* Invidious searches YouTube itself (uploads: " audio" in the search puts the official audio first), Piped can search YouTube Music's own song list */
  for (const base of await muNodes()) {
    try {
      const list = await fjson(base + '/api/v1/search?type=video&fields=videoId,title,author,lengthSeconds&q=' + enc(qs + ' audio'), 7000);
      hit = R.pickMatch(R.songsFromUploads(list.filter(x => x.videoId).map(x => ({ id: x.videoId, title: x.title, artist: x.author, dur: x.lengthSeconds })), qs), want, 'upload'); if (hit) break;
    } catch { /* next node */ }
  }
  if (!hit) for (const base of MU_PIPED) {
    try {
      const j = await fjson(base + '/search?filter=music_songs&q=' + enc(qs), 7000);
      hit = R.pickMatch(R.tidy((j.items || []).map(x => ({ id: String(x.url || '').split('v=')[1] || '', title: x.title || '', artist: x.uploaderName || '', dur: x.duration || 0 })).filter(x => /^[\w-]{11}$/.test(x.id)), qs, R.CATALOG_MAX_S), want, 'catalog'); if (hit) break;
    } catch { /* next node */ }
  }
  if (!hit) throw Object.assign(new Error('nothing found'), { code: 'none' });
  muVid[key] = [hit.id]; const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return muVid[key];
}
/* yt-dlp: the District server asks yt-dlp (a free program) to find a song on YouTube Music and hands the sound to the browser.
   It only works when yt-dlp is installed on the server (npm run music:install). Nothing here goes through the proxy tunnel, because it is District's own server. */
const muYt = { ok: false, ytm: false, known: false, at: 0, p: null, said: false };
function muYtLoad(force) {
  if (muYt.p) return muYt.p;
  if (!force && muYt.known && (muYt.ok || Date.now() - muYt.at < 15000)) return Promise.resolve(muYt);
  return muYt.p = fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(j => {
    muYt.known = true; muYt.at = Date.now(); muYt.ok = !!(j.music && j.music.ytdlp); muYt.ytm = !!(j.music && j.music.ytmusic);   /* ytm: the server can read YouTube Music's own lists */
    /* yt-dlp is the automatic source: it is used unless the listener has picked another one by hand. (engineV3 is only written when they do.) */
    if (muYt.ok && !store.get('district.music.engineV3', false) && mp.pref !== 'ytdlp' && !mp.q.length) mp.pref = mp.engine = 'ytdlp';
    if (muBuilt) muPaintBar();
    return muYt;
  }).catch(() => { muYt.at = Date.now(); return muYt; }).finally(() => { muYt.p = null; });
}
muYtLoad();
async function ytdApi(path, ms = 45000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(path, { signal: ac.signal });
    if (!r.ok) { let b = {}; try { b = await r.json(); } catch { /* no details */ } throw Object.assign(new Error(b.error || 'HTTP ' + r.status), { code: b.code || 'failed', detail: b.detail || '' }); }
    return await r.json();
  } finally { clearTimeout(tm); }
}
/* Settings → Music → "Check Music Sources": the server tries every step a song needs and this shows each one in plain words, with a Copy button for the report. */
function muCheckUi() {
  const mkx = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const box = mkx('div', 'mu-check'); box.hidden = true;
  let busy = false;
  const run = async (b) => {
    if (busy) return; busy = true; if (b) b.disabled = true;
    box.hidden = false; box.replaceChildren(mkx('p', 'mu-chk-wait', 'Checking… this takes up to a minute. Each step is a real request to YouTube or SoundCloud.'));
    try {
      const r = await ytdApi('/api/music/check', 170000), out = [], lines = ['District music check'];
      let g = '';
      for (const s of r.steps) {
        if (s.group !== g) { g = s.group; out.push(mkx('h4', '', g)); lines.push('', g); }
        const d = mkx('div', 'mu-st ' + (s.ok ? (s.warn ? 'warn' : 'ok') : 'bad')); d.append(mkx('b', '', (s.ok ? (s.warn ? '! ' : '✓ ') : '✕ ') + s.title));
        if (s.more) d.append(mkx('span', '', s.more));
        if (s.fix && (!s.ok || s.warn)) d.append(mkx('span', 'fix', 'What to do: ' + s.fix));
        out.push(d); lines.push((s.ok ? (s.warn ? 'NOTE   ' : 'OK     ') : 'PROBLEM') + ' ' + s.title + (s.more ? ' | ' + s.more : '') + (s.fix && !s.ok ? ' | What to do: ' + s.fix : ''));
      }
      const sum = mkx('p', 'mu-chk-sum ' + (r.ok ? 'ok' : 'bad'), r.ok ? 'Everything worked. If a song still won’t play, restart the site and try again.' : r.bad + ' step' + (r.bad === 1 ? '' : 's') + ' had a problem. Press “Copy report” and send it to whoever is helping you.');
      const cp = mkx('button', 'btn', 'Copy report'); cp.type = 'button';
      cp.addEventListener('click', () => { const text = lines.join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Report copied.'), () => { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast('Report copied.'); } catch { toast('Couldn’t copy. Select the text above and copy it by hand.'); } ta.remove(); }); });
      box.replaceChildren(...out, sum, cp);
    } catch (e) { box.replaceChildren(mkx('p', 'mu-chk-sum bad', 'The check could not run: ' + (e && e.message ? e.message : 'the District server did not answer') + '. Is the site still running?')); }
    finally { busy = false; if (b) b.disabled = false; }
  };
  return { box, run };
}
const ytTrack = x => ({ title: x.title, artist: x.artist || '', album: '', art: x.art || '', dur: x.dur || 0, yt: x.id });
const scTrack = x => ({ title: x.title, artist: x.artist || '', album: '', art: x.art || '', dur: x.dur || 0, sc: x.id });
/* A song we only know by name is looked up by the SERVER with x8rr's rule: the artist, the song, the version and the length must all agree, or there is no match
   (a wrong song is worse than a song that is not found). Songs from YouTube Music's lists already carry their YouTube id and skip this. */
async function ytdlpFind(t) {
  if (t.yt) return [t.yt];
  const key = 'yt|' + tkey(t); if (muVid[key]) return muVid[key];
  const j = await ytdApi('/api/music/find?source=yt&dur=' + (t.dur || 0) + '&artist=' + enc(t.artist || '') + '&title=' + enc(t.title), 60000);
  muVid[key] = [j.item.id]; const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return muVid[key];
}
/* asks the server for the first byte, so a problem (yt-dlp missing, YouTube saying no) comes back as words instead of a silent error */
async function ytdlpUrl(id) {
  const url = '/api/music/stream?id=' + enc(id), r = await fetch(url, { headers: { Range: 'bytes=0-0' } });
  if (!r.ok) { let b = {}; try { b = await r.json(); } catch { /* no details */ } throw Object.assign(new Error(b.error || 'HTTP ' + r.status), { code: b.code || 'failed', detail: b.detail || '' }); }
  try { await r.arrayBuffer(); } catch { /* only the first byte */ }
  return url;
}
const YT_STOP = /^(missing|blocked|parked|outdated|limit|busy)$/;   /* trying the song's other versions would not help */
/* SoundCloud: also through yt-dlp on the District server, but it is a different website with its own search, so it keeps working when YouTube is being difficult.
   The server takes a SoundCloud upload only when it names the song AND the artist, is the same version and has the same length, and it opens it first: a paid-only song that is just a
   30-second sample is skipped for the next matching upload. */
async function scFind(t) {
  if (t.sc) return [t.sc];
  const key = 'sc|' + tkey(t); if (muVid[key]) return muVid[key];
  const j = await ytdApi('/api/music/find?source=sc&dur=' + (t.dur || 0) + '&artist=' + enc(t.artist || '') + '&title=' + enc(t.title), 110000);
  muVid[key] = [j.item.id]; const ks = Object.keys(muVid); if (ks.length > 600) delete muVid[ks[0]]; muSave('vids', muVid); return muVid[key];
}
async function pipedStream(id) {
  const pick = a => a.filter(x => x.url).sort((x, y) => Math.abs((x.bitrate || 0) - 130000) - Math.abs((y.bitrate || 0) - 130000))[0];
  for (const base of MU_PIPED) { try { const j = await fjson(base + '/streams/' + id, 8000), m4 = (j.audioStreams || []).filter(x => /mp4|m4a/i.test(x.mimeType || x.format || '')), s = pick(m4.length ? m4 : j.audioStreams || []); if (s) return s.url; } catch { /* next */ } }
  for (const base of await muNodes()) { try { const j = await fjson(base + '/api/v1/videos/' + id + '?fields=adaptiveFormats', 8000), a = (j.adaptiveFormats || []).filter(f => /^audio\//.test(f.type || '')), m4 = a.filter(f => /mp4/.test(f.type)), s = pick(m4.length ? m4 : a); if (s) return s.url; } catch { /* next */ } }
  throw new Error('no stream');
}

/* the engines: YT Music (YouTube player) and Piped (plain audio) */
const muAudio = new Audio(); muAudio.preload = 'auto';
const muPlain = () => mp.engine !== 'ytm';   /* every source except the YouTube player plays plain audio through one audio tag */
const muSrv = () => mp.engine === 'ytdlp' || mp.engine === 'sc';   /* the two that go through the District server (yt-dlp) */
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
  if (s === 1) { if (ytWait) { const w = ytWait; ytWait = null; clearTimeout(w.tm); w.res(); } mp.playing = true; mp.loading = false; if (typeof twPause === 'function') twPause(); }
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
    const src = muSrv() ? await ytdlpUrl(id) : await pipedStream(id);
    if (my !== undefined && my !== mp.run) return;   /* the listener already picked something else */
    DP.src(muAudio, src); muAudio.volume = mp.vol; await muAudio.play(); mp.playing = true; mp.loading = false;
  }
}
const engPause = () => { if (mp.engine === 'ytm') { if (ytP && ytP.pauseVideo) ytP.pauseVideo(); } else muAudio.pause(); mp.playing = false; mpEmit(); };
const engResume = () => { if (mp.engine === 'ytm') { if (ytP && ytP.playVideo) ytP.playVideo(); } else muAudio.play().catch(() => {}); mp.playing = true; mpEmit(); };
const engSeek = s => { if (mp.engine === 'ytm') { if (ytP && ytP.seekTo) ytP.seekTo(s, true); } else muAudio.currentTime = s; mp.pos = s; mpEmit(); };
function engVol(v) { mp.vol = v; muSave('vol', v); if (ytP && ytP.setVolume) ytP.setVolume(v * 100); muAudio.volume = v; }
let mpBeat = 0;
setInterval(() => {
  if (!mp.q.length) return;
  if (Perf.on() && (mpBeat = (mpBeat + 1) % 3)) return;   // Performance mode: update the progress bar about once a second instead of 2.5 times
  if (mp.engine === 'ytm' && ytP && ytP.getCurrentTime && mp.playing) { mp.pos = ytP.getCurrentTime() || 0; mp.dur = ytP.getDuration() || mp.q[mp.i].dur || 0; }
  else if (muPlain() && muAudio.src) { mp.pos = muAudio.currentTime || 0; mp.dur = muAudio.duration || mp.q[mp.i].dur || 0; }
  else return;
  mpTick();
}, 400);

/* the queue */
async function mpLoad(startAt) {
  const t = mp.q[mp.i]; if (!t) return;
  mp.engine = mp.pref; const my = ++mp.run; mp.loading = true; mp.playing = false; mp.pos = 0; mp.dur = t.dur || 0; mpEmit(); muLyr = null; muLyrKey = '';
  let firstWhy = null;   /* the first real reason a source gave (shown if nothing plays) */
  if (prefs.musicRecent !== false) { muRecent = [t, ...muRecent.filter(x => tkey(x) !== tkey(t))].slice(0, 40); muSave('recent', muRecent); }
  try {
    /* The sources to try, in order. The chosen source goes first, and yt-dlp's two sites back each other up before Piped is used. Piped and "YT Music (direct)" have no backup, as before.
       A song saved from SoundCloud earlier stays on SoundCloud. A song from YouTube Music's lists already knows its YouTube video (t.yt), so Piped and the YouTube player play it straight away. */
    const pref = mp.pref, plan = t.sc ? ['sc'] : pref === 'ytdlp' ? ['ytdlp', 'sc', 'piped'] : pref === 'sc' ? ['sc', 'ytdlp', 'piped'] : [pref];
    let ok = false;
    for (const eng of plan) {
      mp.engine = eng; let vids;
      try {
        if (eng === 'ytdlp' || eng === 'sc') {
          await muYtLoad(); if (my !== mp.run) return;
          if (!muYt.ok) {
            if (!muYt.said) { muYt.said = true; toast('yt-dlp isn’t set up on this server yet, so songs play through Piped. Settings → Music → Check Music Sources says what to do.'); }
            if (!plan.includes('piped')) plan.push('piped');   /* a saved song from YouTube or SoundCloud is looked up by name instead */
            continue;
          }
          vids = eng === 'sc' ? await scFind(t) : await ytdlpFind(t);
        } else vids = t.yt ? [t.yt] : await muFind(t);
        if (my !== mp.run) return;
      } catch (e) { if (my !== mp.run) return; if (!firstWhy && muSrv()) firstWhy = e; if (plan.length === 1) throw e; continue; }
      for (const id of vids) { try { await engPlay(id, my); ok = true; break; } catch (e) { if (my !== mp.run) return; if (!firstWhy && muSrv()) firstWhy = e; if (muSrv() && YT_STOP.test((e && e.code) || '')) break; } }
      if (my !== mp.run) return;
      if (!ok && t.yt && !muSrv()) { try { for (const id of await muFind(t)) { if (id === t.yt) continue; try { await engPlay(id, my); ok = true; break; } catch (e) { if (my !== mp.run) return; } } } catch { /* nothing else found */ } if (my !== mp.run) return; }   /* its own video would not play: look it up by name */
      if (ok) break;
      if (eng === 'ytdlp') delete muVid['yt|' + tkey(t)]; else if (eng === 'sc') delete muVid['sc|' + tkey(t)];
    }
    if (my !== mp.run) return;
    if (!ok) throw new Error('unplayable');
    /* said once per song, and only when the first choice did not work */
    if (muYt.ok && plan.length > 1 && mp.engine !== plan[0]) {
      const name = { ytdlp: 'YouTube Music', sc: 'SoundCloud', piped: 'Piped' };
      const det = firstWhy && /^(failed|outdated)$/.test(firstWhy.code || 'failed') && firstWhy.detail ? ' (' + String(firstWhy.detail).split(' | ')[0].slice(0, 110) + ')' : '';
      if (firstWhy) console.warn('[music] ' + name[plan[0]] + ' could not play “' + t.title + '”: ' + (firstWhy.code || '') + ' ' + (firstWhy.message || '') + ' ' + (firstWhy.detail || ''));
      toast((firstWhy && firstWhy.code && firstWhy.code !== 'failed' ? firstWhy.message : 'Couldn’t get “' + t.title + '” from ' + name[plan[0]] + '.') + det + ' Playing it from ' + name[mp.engine] + '.' + (muYt.hinted || !firstWhy || firstWhy.code === 'none' ? '' : (muYt.hinted = true, ' Settings → Music → Check Music Sources shows why.')));
    }
    if (startAt) engSeek(startAt);
  } catch (e) {
    if (my === mp.run) {
      mp.loading = false;
      const w = firstWhy || e, why = w && w.message && w.code && !/^(unplayable|nothing found)$/.test(w.message) ? ' ' + w.message + (/^(failed|outdated)$/.test(w.code) && w.detail ? ' (' + String(w.detail).split(' | ')[0].slice(0, 110) + ')' : '') : '';
      if (w && w.code) console.warn('[music] could not play “' + t.title + '”: ' + w.code + ' ' + (w.message || '') + ' ' + (w.detail || ''));
      toast('Couldn’t play “' + t.title + '”.' + why + ' Skipping.'); mpNext(true);
    }
  }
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
  if (e === 'ytdlp' || e === 'sc') { await muYtLoad(true); if (!muYt.ok) { toast('yt-dlp isn’t installed on this server yet, so that source can’t be used. Docs → Music says how it gets installed.'); return; } }
  const t = mp.q[mp.i], pos = mp.pos, was = mp.playing || mp.loading;
  engPause(); mp.engine = mp.pref = e; muSave('engine', e); muSave('engineV3', true);   /* a hand-picked source is remembered and wins over the automatic one */
  if (t && was) mpLoad(pos);
  if (muBuilt && muCur.v === 'search' && muCur.q) muRender();   /* the new source has its own search, so the results are asked for again */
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


