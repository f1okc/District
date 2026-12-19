/* ---- the Music page ---- */
let muSeeking = false, muFilter = 'all', muTok = 0, muMuted = 0;
const muGreeting = () => { const h = new Date().getHours(), nm = (prefs.userName || '').trim(); return (h < 5 ? 'Late night listening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (nm ? ', ' + nm : ''); };
function muBuild() {
  muBuilt = true; ['heart', 'repeat', 'repeat-1', 'mic-vocal', 'list-music', 'volume-2', 'volume-1', 'volume-x', 'loader-circle', 'skip-forward', 'shuffle', 'list-plus', 'ellipsis', 'user', 'disc-3', 'pencil', 'trash-2'].forEach(luSym);
  el.muNav.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (b.dataset.v === 'search') { muGo({ v: 'search', q: el.muQ.value.trim() }); el.muQ.focus(); } else muGo({ v: b.dataset.v }); }));
  let qt = 0;
  el.muQ.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(muSearchGo, 320); });
  el.muQ.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(qt); muSearchGo(); } });
  el.muBack.addEventListener('click', () => { const p = muStack.pop(); if (p) { muCur = p; muRender(); } });
  el.muEng.replaceChildren(...MU_ENGINES.map(([k, n]) => { const b = mk('button', 'mu-seg'); b.type = 'button'; b.textContent = n; b.dataset.k = k; b.title = k === 'ytdlp' ? 'Plays songs from YouTube Music through yt-dlp on this District server' : k === 'ytm' ? 'Plays through the YouTube player' : k === 'audius' ? 'Independent artists from Audius (songs it does not have play through Piped)' : 'Plays audio streams directly'; b.addEventListener('click', () => { mpSwitch(k); muPaintBar(); }); return b; }));
  el.muNewlist.addEventListener('click', async () => { const n = await muAskName('New playlist', '', 'Create'); if (n) { const L = { id: 'p' + Date.now().toString(36), name: n, tracks: [] }; muPl.push(L); muSave('lists', muPl); muPaintLists(); muGo({ v: 'list', id: L.id }); } });
  el.muPlay.addEventListener('click', mpToggle); el.muPrev.addEventListener('click', mpPrev); el.muNext.addEventListener('click', () => mpNext(false));
  el.muShuf.addEventListener('click', () => { mp.shuffle = !mp.shuffle; muSave('shuffle', mp.shuffle); muPaintBar(); });
  el.muRep.addEventListener('click', () => { mp.repeat = (mp.repeat + 1) % 3; muSave('repeat', mp.repeat); muPaintBar(); });
  el.muLike.addEventListener('click', () => { const t = mp.q[mp.i]; if (t) muToggleLike(t); });
  el.muRange.addEventListener('input', () => { muSeeking = true; el.muRange.style.setProperty('--p', el.muRange.value / 10 + '%'); el.muPos.textContent = mfmt(el.muRange.value / 1000 * mp.dur); });
  el.muRange.addEventListener('change', () => { muSeeking = false; if (mp.dur) engSeek(el.muRange.value / 1000 * mp.dur); });
  el.muVol.addEventListener('input', () => { muMuted = 0; engVol(el.muVol.value / 100); el.muVol.style.setProperty('--p', el.muVol.value + '%'); muPaintBar(); });
  el.muMute.addEventListener('click', () => { if (mp.vol > 0) { muMuted = mp.vol; engVol(0); } else engVol(muMuted || .8); muPaintBar(); });
  el.muQue.addEventListener('click', () => muPanelSet('queue')); el.muLyr.addEventListener('click', () => muPanelSet('lyrics')); el.muPclose.addEventListener('click', () => muPanelSet(''));
  el.muPtabs.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => { muPanel = ''; muPanelSet(b.dataset.p); }));
  el.muTitle.addEventListener('click', () => { const t = mp.q[mp.i]; if (t && t.cid) muGo({ v: 'album', id: t.cid }); });
  el.muArtist.addEventListener('click', () => { const t = mp.q[mp.i]; if (t) muOpenArtist(t.aid, t.artist); });
  muPaintLists(); muRender(); muPaintBar();
}
/* The search box searches iTunes */
function muSearchGo() {
  const q = el.muQ.value.trim();
  muGo({ v: 'search', q }, muCur.v === 'search');
}
function muGo(v, replace) { if (!replace) muStack.push(muCur); muCur = v; muRender(); }
const muTintCache = new Map();
function muTintOf(url) {
  if (!url) return Promise.resolve(null);
  if (muTintCache.has(url)) return muTintCache.get(url);
  const p = new Promise(res => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 12, 12); const d = x.getImageData(0, 0, 12, 12).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const w = 1 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 40; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; } res([r / n | 0, g / n | 0, b / n | 0]); } catch { res(null); } };
    im.onerror = () => res(null); DP.src(im, url);
  });
  muTintCache.set(url, p); return p;
}
let muTintKey = '';
async function muTintNow() {
  const t = mp.q[mp.i], root = el.musicPage;
  if (!(prefs.exp && prefs.exp.musicTint) || !t || !t.art) { muTintKey = ''; root.style.removeProperty('--mu-tint'); return; }
  if (muTintKey === t.art) return; muTintKey = t.art;
  const c = await muTintOf(t.art); if (muTintKey !== t.art) return;
  if (c) root.style.setProperty('--mu-tint', 'rgb(' + c.join(',') + ')'); else root.style.removeProperty('--mu-tint');
}
function muFeature(list) {
  const t = list[0], d = mk('div', 'mu-feat'), cv = mk('div', 'mu-fcv'), tx = mk('div', 'mu-ftx'), k = mk('small'), h = mk('h2'), a = mk('p'), r = mk('div', 'mu-hact');
  if (t.art) { const x = mk('img'); x.alt = ''; DP.src(x, t.art); x.referrerPolicy = 'no-referrer'; cv.append(x); }
  k.textContent = '#1 right now'; h.textContent = t.title; a.textContent = t.artist;
  const pb = mk('button', 'cta'); pb.type = 'button'; pb.append(svg('s-play'), 'Play'); pb.addEventListener('click', () => mpPlay(list, 0));
  const all = mk('button', 'btn'); all.type = 'button'; all.append(svg('i-list-music'), 'Play the top ' + list.length); all.addEventListener('click', () => { mp.shuffle = false; muSave('shuffle', false); mpPlay(list, 0); });
  r.append(pb, all); tx.append(k, h, a, r); d.append(cv, tx);
  muTintOf(t.art).then(c => { if (c) d.style.setProperty('--ft', 'rgb(' + c.join(',') + ')'); });
  return d;
}
function muQuick(list) {
  const g = mk('div', 'mu-quick');
  list.forEach((t, i) => { const b = mk('button', 'mu-qp'), n = mk('span'); b.type = 'button'; if (t.art) { const x = mk('img'); x.alt = ''; DP.src(x, t.art); x.referrerPolicy = 'no-referrer'; b.append(x); } else b.append(mk('i', 'mu-qph')); n.textContent = t.title; b.append(n); b.addEventListener('click', () => mpPlay(list, i)); g.append(b); });
  return g;
}
const MU_MOOD_ICONS = ['i-flame', 'i-mic-vocal', 'i-guitar', 'i-coffee', 'i-brain', 'i-dumbbell', 'i-moon', 'i-radio'];
function muMoods() {
  const g = mk('div', 'mu-moods');
  MU_MOODS.forEach((m, i) => { const b = mk('button', 'mu-tile'), n = mk('b'); b.type = 'button'; b.style.setProperty('--h', (i * 47 + 205) % 360); n.textContent = m; b.append(n, svg(MU_MOOD_ICONS[i % MU_MOOD_ICONS.length])); b.addEventListener('click', () => { el.muQ.value = m; muGo({ v: 'search', q: m }); }); g.append(b); });
  return g;
}
function muHead(title, sub) { const h = mk('div', 'mu-head'), t = mk('h1'); t.textContent = title; h.append(t); if (sub) { const s = mk('p'); s.textContent = sub; h.append(s); } return h; }
function muSec(title, body) { const s = mk('section', 'mu-sec'), h = mk('h2'); h.textContent = title; s.append(h, body); return s; }
function muCard(o) {
  const c = mk('button', 'mu-card' + (o.round ? ' round' : '')), im = mk('div', 'mu-cimg'), t = mk('b'), s = mk('small');
  c.type = 'button'; t.textContent = o.title; s.textContent = o.sub || ''; c.append(im, t, s);
  if (!o.round) { const pl = mk('span', 'mu-cplay'); pl.append(svg('s-play')); im.append(pl); }
  if (o.name) artImg(im, o.name, o.img); else if (o.img) { im.dataset.i = (o.title || '?').slice(0, 2).toUpperCase(); im.style.setProperty('--h', gmHue(o.title.toLowerCase())); const x = mk('img'); x.alt = ''; x.loading = 'lazy'; x.referrerPolicy = 'no-referrer'; x.onerror = () => { x.remove(); im.classList.add('nothumb'); }; DP.src(x, o.img); im.append(x); }
  c.addEventListener('click', o.go); return c;
}
const muShelf = items => { const d = mk('div', 'mu-shelf'); d.append(...items); return d; };
function muRowMenu(e, t, ctx) {
  const items = [ctxItem('i-list-plus', 'Add to queue', () => { if (!mp.q.length) mpPlay([t], 0); else { mp.q.push(t); muPanelPaint(); toast('Added to the queue.'); } }),
    ctxItem('i-skip-forward', 'Play next', () => { if (!mp.q.length) mpPlay([t], 0); else { mp.q.splice(mp.i + 1, 0, t); muPanelPaint(); toast('Playing next.'); } }), ctxSep()];
  muPl.slice(0, 6).forEach(L => items.push(ctxItem('i-list-music', 'Add to ' + L.name, () => muAddTo(t, L.id))));
  items.push(ctxItem('s-plus', 'New playlist…', async () => { const n = await muAskName('New playlist', '', 'Create'); if (n) { const L = { id: 'p' + Date.now().toString(36), name: n, tracks: [] }; muPl.push(L); muSave('lists', muPl); muAddTo(t, L.id); } }), ctxSep());
  if (t.aid || t.artist) items.push(ctxItem('i-user', 'Go to artist', () => muOpenArtist(t.aid, t.artist)));
  if (t.cid) items.push(ctxItem('i-disc-3', 'Go to album', () => muGo({ v: 'album', id: t.cid })));
  if (ctx && ctx.plId) items.push(ctxSep(), ctxItem('i-trash-2', 'Remove from this playlist', () => { const L = muPl.find(x => x.id === ctx.plId); if (L) { L.tracks = L.tracks.filter(x => tkey(x) !== tkey(t)); muSave('lists', muPl); muRender(); } }));
  const r = (e.currentTarget || e.target).getBoundingClientRect(); openCtx(e.clientX || r.left, e.clientY || r.bottom, items);
}
function muAddTo(t, id) {
  const L = muPl.find(x => x.id === id); if (!L) return;
  if (L.tracks.some(x => tkey(x) === tkey(t))) { toast('That song is already in ' + L.name + '.'); return; }
  L.tracks.push(t); muSave('lists', muPl); toast('Added to ' + L.name + '.'); muPaintLists();
}
function muRows(list, ctx, limit) {
  const box = mk('div', 'mu-tracks');
  if (list.length > 4) { const h = mk('div', 'mu-thead'); h.innerHTML = '<span>#</span><span></span><span>Title</span><span class="al">Album</span><span class="du">Time</span>'; box.append(h); }
  list.forEach((t, i) => {
    const r = mk('div', 'mu-row'), m = mk('button', 'mu-rmain'), n = mk('span', 'mu-n'), im = mk('span', 'mu-rimg'), tx = mk('span', 'mu-rtx'), b = mk('b'), sm = mk('small'), al = mk('span', 'mu-ral'), du = mk('span', 'mu-rdu'), lk = mk('button', 'mu-rbtn lk'), mo = mk('button', 'mu-rbtn');
    r.dataset.k = tkey(t); m.type = 'button'; n.append(Object.assign(mk('em'), { textContent: i + 1 }), svg('s-play'), Object.assign(mk('i', 'eq'), { innerHTML: '<u></u><u></u><u></u>' }));
    if (t.art) { const x = mk('img'); x.alt = ''; x.loading = 'lazy'; x.referrerPolicy = 'no-referrer'; DP.src(x, t.art); im.append(x); }
    b.textContent = t.title; sm.textContent = t.artist; tx.append(b, sm); al.textContent = t.album || ''; du.textContent = t.dur ? mfmt(t.dur) : '';
    m.append(n, im, tx, al, du); m.addEventListener('click', () => mpPlay(list, i));
    lk.type = 'button'; lk.setAttribute('aria-label', 'Like'); lk.setAttribute('aria-pressed', muIsLiked(t)); lk.append(svg('i-heart')); lk.addEventListener('click', () => { muToggleLike(t); lk.setAttribute('aria-pressed', muIsLiked(t)); });
    mo.type = 'button'; mo.setAttribute('aria-label', 'More options'); mo.append(svg('i-ellipsis')); mo.addEventListener('click', e => { e.stopPropagation(); muRowMenu(e, t, ctx); });
    r.addEventListener('contextmenu', e => { e.preventDefault(); muRowMenu(e, t, ctx); });
    r.append(m, lk, mo); if (limit && i >= limit) r.classList.add('x'); box.append(r);
  });
  if (limit && list.length > limit) {
    const more = mk('button', 'mu-showmore'), n = list.length - limit; more.type = 'button'; more.textContent = 'Show ' + n + ' more';
    more.addEventListener('click', () => { const on = box.classList.toggle('all'); more.textContent = on ? 'Show less' : 'Show ' + n + ' more'; }); box.append(more);
  }
  return box;
}
function muPaintRows() {
  const k = mp.q[mp.i] ? tkey(mp.q[mp.i]) : '';
  $$('.mu-row').forEach(r => { r.classList.toggle('cur', !!k && r.dataset.k === k); r.classList.toggle('on', !!k && r.dataset.k === k && mp.playing); const lk = r.querySelector('.lk'); if (lk && r.dataset.k === k) lk.setAttribute('aria-pressed', muIsLiked(mp.q[mp.i])); });
}
function muPlayHero(title, sub, list, o = {}) {
  const h = mk('div', 'mu-hero'), im = mk('div', 'mu-himg' + (o.round ? ' round' : '')), tx = mk('div', 'mu-htx'), k = mk('small'), t = mk('h1'), s = mk('p'), a = mk('div', 'mu-hact');
  k.textContent = o.kind || ''; t.textContent = title; s.textContent = sub || '';
  if (o.name) artImg(im, o.name, o.img); else if (o.img) { const x = mk('img'); x.alt = ''; DP.src(x, o.img); x.referrerPolicy = 'no-referrer'; im.append(x); } else if (o.icon) { im.classList.add('ico'); im.append(svg(o.icon)); }
  const pb = mk('button', 'mu-bigplay'); pb.type = 'button'; pb.setAttribute('aria-label', 'Play'); pb.append(svg('s-play')); pb.addEventListener('click', () => list.length && mpPlay(list, 0));
  const sb = mk('button', 'btn'); sb.type = 'button'; sb.append(svg('i-shuffle'), 'Shuffle'); sb.addEventListener('click', () => { if (!list.length) return; mp.shuffle = true; muSave('shuffle', true); mpPlay(list, Math.random() * list.length | 0); });
  a.append(pb, sb); (o.extra || []).forEach(x => a.append(x)); tx.append(k, t, s, a); h.append(im, tx); return h;
}
const muEmpty = (t, s) => { const d = mk('div', 'mu-empty'), b = mk('b'), p = mk('p'); b.textContent = t; p.textContent = s || ''; d.append(b, p); return d; };
const muSkel = n => muShelf(Array.from({ length: n }, () => Object.assign(mk('div', 'mu-card sk'), { innerHTML: '<div class="mu-cimg"></div><b></b><small></small>' })));
async function muOpenArtist(id, name) {
  if (!id) { try { const d = await fitunes('https://itunes.apple.com/search?media=music&entity=musicArtist&limit=1&term=' + enc(name)); id = d.results[0] && d.results[0].artistId; } catch { /* use the search */ } }
  if (id) muGo({ v: 'artist', id, name }); else muGo({ v: 'search', q: name });
}
function muRender() {
  const tok = ++muTok, v = muCur, box = el.muView;
  el.muNav.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v.v || (v.v === 'search' && b.dataset.v === 'search') ? 'page' : 'false'));
  el.muBack.disabled = !muStack.length; muPaintLists();
  el.muQ.placeholder = 'What do you want to listen to?';
  const fill = (...nodes) => { if (tok !== muTok) return; box.replaceChildren(...nodes); box.scrollTop = 0; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); muPaintRows(); };
  if (v.v === 'home') {
    const parts = [muHead(muGreeting(), 'Search for any song, artist or album and play it right here.')], hero = mk('div', 'mu-feat sk'), chart = muSec('Top songs right now', muSkel(8));
    parts.push(hero);
    const picks = [...muRecent, ...muLiked.filter(l => !muRecent.some(r => tkey(r) === tkey(l)))].slice(0, 6);
    if (picks.length) parts.push(muSec('Quick picks', muQuick(picks)));
    if (muRecent.length) parts.push(muSec('Jump back in', muShelf(muRecent.slice(0, 10).map(t => muCard({ title: t.title, sub: t.artist, img: t.art, go: () => mpPlay(muRecent, muRecent.indexOf(t)) })))));
    const aud = mp.pref === 'audius' ? muSec('Trending on Audius', muSkel(8)) : null; if (aud) parts.push(aud);
    parts.push(chart, muSec('Popular artists', muShelf(MU_STARTERS.map(n => muCard({ title: n, sub: 'Artist', round: true, name: n, go: () => muOpenArtist(0, n) })))), muSec('Start with a mood', muMoods()));
    fill(...parts);
    if (aud) fjson(AUDIUS + '/tracks/trending?' + AUD_APP + '&limit=20').then(d => {
      if (tok !== muTok) return; const list = (d.data || []).filter(x => x.id && x.title).map(audTrack); if (!list.length) throw new Error('empty');
      aud.replaceWith(muSec('Trending on Audius', muShelf(list.slice(0, 14).map((t, i) => muCard({ title: t.title, sub: t.artist, img: t.art, go: () => mpPlay(list, i) })))));
    }).catch(() => { if (tok === muTok) aud.remove(); });
    fjson('https://rss.applemarketingtools.com/api/v2/us/music/most-played/20/songs.json').then(d => {
      if (tok !== muTok) return; const list = (d.feed.results || []).map(x => ({ title: x.name, artist: x.artistName, album: '', art: art600(x.artworkUrl100), dur: 0 }));
      if (!list.length) throw new Error('empty');
      hero.replaceWith(muFeature(list));
      chart.replaceWith(muSec('Top songs right now', muShelf(list.slice(0, 12).map((t, i) => muCard({ title: t.title, sub: t.artist, img: t.art, go: () => mpPlay(list, i) })))));
    }).catch(() => { if (tok === muTok) { hero.remove(); chart.remove(); } });
  } else if (v.v === 'search') {
    if (!v.q) { fill(muHead('Search', 'Find songs, artists and albums, or start from a mood.'), muSec('Browse all', muMoods())); return; }
    fill(muHead('Results for “' + v.q + '”'), muSkel(6));
    const base = 'https://itunes.apple.com/search?media=music&term=' + enc(v.q) + '&limit=';
    Promise.all([fitunes(base + '60&entity=song'), fitunes(base + '8&entity=musicArtist'), fitunes(base + '12&entity=album')].map(p => p.catch(() => ({ results: [] })))).then(([s, a, l]) => {
      const seenT = new Set(), songs = s.results.filter(x => x.trackName).map(fromItunes).filter(t => { const k = tkey(t); return !seenT.has(k) && seenT.add(k); }), artists = a.results.filter(x => x.artistName), albums = l.results.filter(x => x.collectionName);
      const parts = [muHead('Results for “' + v.q + '”')], chips = mk('div', 'mu-chips');
      [['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['albums', 'Albums']].forEach(([k, n]) => { const c = mk('button', 'mu-chip'); c.type = 'button'; c.textContent = n; c.setAttribute('aria-pressed', muFilter === k); c.addEventListener('click', () => { muFilter = k; muRender(); }); chips.append(c); }); parts.push(chips);
      if ((muFilter === 'all' || muFilter === 'songs') && songs.length) parts.push(muSec('Songs', muRows(muFilter === 'all' ? songs.slice(0, 20) : songs)));
      if ((muFilter === 'all' || muFilter === 'artists') && artists.length) parts.push(muSec('Artists', muShelf(artists.map(x => muCard({ title: x.artistName, sub: x.primaryGenreName || 'Artist', round: true, name: x.artistName, img: (albums.find(y => y.artistName === x.artistName) || {}).artworkUrl100 ? art600(albums.find(y => y.artistName === x.artistName).artworkUrl100) : '', go: () => muGo({ v: 'artist', id: x.artistId, name: x.artistName }) })))));
      if ((muFilter === 'all' || muFilter === 'albums') && albums.length) parts.push(muSec('Albums', muShelf(albums.map(x => muCard({ title: x.collectionName, sub: x.artistName + (x.releaseDate ? ' · ' + x.releaseDate.slice(0, 4) : ''), img: art600(x.artworkUrl100), go: () => muGo({ v: 'album', id: x.collectionId }) })))));
      const more = mp.pref === 'audius' || (mp.pref === 'ytdlp' && muYt.ok), nada = () => { if (tok === muTok && parts.length < 3) box.append(muEmpty('No results', 'Check the spelling or try another search.')); };
      if (parts.length < 3 && !more) parts.push(muEmpty('No results', 'Check the spelling or try another search.'));
      fill(...parts);
      if (mp.pref === 'ytdlp' && muYt.ok && (muFilter === 'all' || muFilter === 'songs')) ytdApi('/api/music/search?limit=12&q=' + enc(v.q)).then(d => {
        if (tok !== muTok) return; const list = (d.items || []).map(ytTrack);
        if (list.length) { box.append(muSec('On YouTube Music', muRows(list))); muPaintRows(); } else nada();
      }).catch(e => { if (tok !== muTok) return; if (parts.length < 3) nada(); else toast(e.code && e.code !== 'failed' ? e.message : 'YouTube Music didn’t answer, so only iTunes results are shown.'); });
      if (mp.pref === 'audius' && (muFilter === 'all' || muFilter === 'songs')) fjson(AUDIUS + '/tracks/search?' + AUD_APP + '&limit=12&query=' + enc(v.q)).then(d => {
        if (tok !== muTok) return; const list = (d.data || []).filter(x => x.id && x.title && x.is_streamable !== false).map(audTrack);
        if (list.length) { box.append(muSec('On Audius', muRows(list))); muPaintRows(); }
        else if (parts.length < 3) box.append(muEmpty('No results', 'Check the spelling or try another search.'));
      }).catch(() => { if (tok === muTok && parts.length < 3) box.append(muEmpty('No results', 'Check the spelling or try another search.')); });
    });
  } else if (v.v === 'artist') {
    fill(muHead(v.name || 'Artist'), muSkel(6));
    Promise.all([fitunes('https://itunes.apple.com/lookup?id=' + v.id + '&entity=song&limit=200'), fitunes('https://itunes.apple.com/lookup?id=' + v.id + '&entity=album&limit=200')].map(p => p.catch(() => ({ results: [] })))).then(([s, l]) => {
      const seenS = new Set(), songs = s.results.filter(x => x.kind === 'song').map(fromItunes).filter(t => { const k = tkey(t); return !seenS.has(k) && seenS.add(k); });
      const seenA = new Set(), all = l.results.filter(x => x.wrapperType === 'collection' && x.collectionName).sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '')).filter(x => { const k = x.collectionName.toLowerCase(); return !seenA.has(k) && seenA.add(k); });
      const small = x => / - (single|ep)$/i.test(x.collectionName), albums = all.filter(x => !small(x)), singles = all.filter(small);
      const name = (s.results[0] && s.results[0].artistName) || (l.results[0] && l.results[0].artistName) || v.name || 'Artist', genre = (s.results[0] && s.results[0].primaryGenreName) || (l.results[0] && l.results[0].primaryGenreName) || '';
      const play = songs.slice(0, 25), pop = mk('div'), paintPop = () => { pop.replaceChildren(...(play.length ? [muSec('Popular', muRows(play, null, 10))] : [])); muPaintRows(); };
      const sub = [genre, songs.length ? songs.length + (songs.length === 1 ? ' song' : ' songs') : '', all.length ? all.length + (all.length === 1 ? ' release' : ' releases') : ''].filter(Boolean).join(' · ');
      const card = x => muCard({ title: x.collectionName.replace(/ - (single|ep)$/i, ''), sub: (x.releaseDate || '').slice(0, 4) + (small(x) ? (/ - ep$/i.test(x.collectionName) ? ' · EP' : ' · Single') : ' · Album'), img: art600(x.artworkUrl100), go: () => muGo({ v: 'album', id: x.collectionId }) });
      const grid = items => { const g = muShelf(items); g.classList.add('wrap'); return g; };
      const parts = [muPlayHero(name, sub, play, { kind: 'Artist', round: true, name, img: songs[0] && songs[0].art }), pop];
      if (albums.length) parts.push(muSec('Albums', grid(albums.map(card))));
      if (singles.length) parts.push(muSec('Singles and EPs', grid(singles.map(card))));
      if (songs.length > 10) parts.push(muSec('All songs', muRows(songs, null, 20)));
      if (!songs.length && !all.length) parts.push(muEmpty('Nothing here yet', 'Try searching for this artist by name.'));
      paintPop(); fill(...parts);
      muTopSongs(name, songs).then(top => { if (tok !== muTok || !top.length) return; const have = new Set(top.map(tkey)), full = top.length < 10 ? [...top, ...songs.filter(t => !have.has(tkey(t)))].slice(0, 25) : top; play.splice(0, play.length, ...full); paintPop(); }).catch(() => { /* keep the store order */ });
    });
  } else if (v.v === 'album') {
    fill(muHead('Album'), muSkel(4));
    fitunes('https://itunes.apple.com/lookup?id=' + v.id + '&entity=song').then(d => {
      const al = d.results[0] || {}, songs = d.results.filter(x => x.kind === 'song').map(fromItunes);
      fill(muPlayHero(al.collectionName || 'Album', [al.artistName, (al.releaseDate || '').slice(0, 4), songs.length + ' songs'].filter(Boolean).join(' · '), songs, { kind: 'Album', img: art600(al.artworkUrl100) }), muRows(songs));
    }).catch(() => fill(muEmpty('Couldn’t load that album', 'Check your connection and try again.')));
  } else {
    const pl = v.v === 'list' ? muPl.find(x => x.id === v.id) : null;
    const list = v.v === 'liked' ? muLiked : v.v === 'recent' ? muRecent : pl ? pl.tracks : [];
    const title = v.v === 'liked' ? 'Liked songs' : v.v === 'recent' ? 'Recently played' : pl ? pl.name : 'Playlist', extra = [];
    if (pl) { const rn = mk('button', 'btn'); rn.type = 'button'; rn.append(svg('i-pencil'), 'Rename'); rn.addEventListener('click', async () => { const n = await muAskName('Rename playlist', pl.name, 'Save'); if (n) { pl.name = n; muSave('lists', muPl); muRender(); } });
      const dl = mk('button', 'btn'); dl.type = 'button'; dl.append(svg('i-trash-2'), 'Delete'); dl.addEventListener('click', async () => { if (await ask('Delete “' + pl.name + '”?', 'This only removes the playlist, not the songs.', 'Delete')) { muPl = muPl.filter(x => x !== pl); muSave('lists', muPl); muStack = []; muCur = { v: 'home' }; muRender(); } }); extra.push(rn, dl); }
    fill(muPlayHero(title, list.length + (list.length === 1 ? ' song' : ' songs'), list, { kind: v.v === 'list' ? 'Playlist' : 'Library', icon: v.v === 'liked' ? 'i-heart' : v.v === 'recent' ? 's-history' : 'i-list-music', extra }), list.length ? muRows(list, pl ? { plId: pl.id } : null) : muEmpty(v.v === 'liked' ? 'No liked songs yet' : v.v === 'recent' ? 'Nothing played yet' : 'This playlist is empty', v.v === 'list' ? 'Use the ••• menu on any song to add it here.' : 'Tap the heart on a song to keep it here.'));
  }
}
const muTopCache = {};
async function muTopSongs(name, known) {
  const k = name.toLowerCase(); let list = muTopCache[k];
  if (!list) {
    const sd = await fjsonp('https://api.deezer.com/search/artist?limit=5&output=jsonp&q=' + enc(name) + '&callback='), a = (sd.data || []).find(x => (x.name || '').toLowerCase() === k); if (!a) return [];
    const td = await fjsonp('https://api.deezer.com/artist/' + a.id + '/top?limit=50&output=jsonp&callback=');
    list = muTopCache[k] = (td.data || []).filter(x => x.title).map(x => ({ title: x.title, artist: (x.artist && x.artist.name) || name, album: (x.album && x.album.title) || '', art: (x.album && (x.album.cover_xl || x.album.cover_big)) || '', dur: x.duration || 0 }));
  }
  const norm = t => t.toLowerCase().replace(/\s*[(\[].*?[)\]]\s*/g, ' ').replace(/\s+-\s+.*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), byT = new Map(), seen = new Set();
  (known || []).forEach(t => { const n = norm(t.title); if (!byT.has(n)) byT.set(n, t); });
  return list.map(t => byT.get(norm(t.title)) || t).filter(t => { const n = norm(t.title); return n && !seen.has(n) && seen.add(n); }).slice(0, 25);
}
function muPaintLists() {
  if (!muBuilt) return;
  el.muPlist.replaceChildren(...muPl.map(L => {
    const b = mk('button', 'mu-pl'), s = mk('small'); b.type = 'button'; b.append(svg('i-list-music'), Object.assign(mk('span'), { textContent: L.name }), s); s.textContent = L.tracks.length;
    b.setAttribute('aria-current', muCur.v === 'list' && muCur.id === L.id ? 'page' : 'false'); b.addEventListener('click', () => muGo({ v: 'list', id: L.id }));
    b.addEventListener('contextmenu', e => { e.preventDefault(); openCtx(e.clientX, e.clientY, [ctxItem('i-pencil', 'Rename', async () => { const n = await muAskName('Rename playlist', L.name, 'Save'); if (n) { L.name = n; muSave('lists', muPl); muPaintLists(); if (muCur.id === L.id) muRender(); } }), ctxItem('i-trash-2', 'Delete', async () => { if (await ask('Delete “' + L.name + '”?', 'This only removes the playlist, not the songs.', 'Delete')) { muPl = muPl.filter(x => x !== L); muSave('lists', muPl); muPaintLists(); if (muCur.id === L.id) { muCur = { v: 'home' }; muRender(); } } })]); });
    return b;
  }));
}
function muAskName(title, initial, ok) {
  return new Promise(res => {
    el.muDtitle.textContent = title; el.muDname.value = initial || ''; el.muDok.textContent = ok; let done = false;
    const fin = v => { if (done) return; done = true; if (el.muDialog.open) el.muDialog.close(); res(v); };
    el.muDform.onsubmit = e => { e.preventDefault(); fin(el.muDname.value.trim() || null); }; el.muDcancel.onclick = () => fin(null); el.muDialog.onclose = () => fin(null);
    el.muDialog.showModal(); el.muDname.focus(); el.muDname.select();
  });
}
function muPaintBar() {
  const t = mp.q[mp.i];
  el.muTitle.textContent = t ? t.title : 'Nothing playing'; el.muArtist.textContent = t ? t.artist : 'Search for a song to start';
  el.muCover.hidden = !(t && t.art); if (t && t.art) DP.src(el.muCover, t.art);
  const use = el.muPlay.querySelector('use'); use.setAttribute('href', mp.loading && !mp.playing ? '#i-loader-circle' : mp.playing ? '#s-pause' : '#s-play'); el.muPlay.classList.toggle('spin', mp.loading && !mp.playing); el.muPlay.setAttribute('aria-label', mp.playing ? 'Pause' : 'Play');
  el.muLike.setAttribute('aria-pressed', !!t && muIsLiked(t)); el.muLike.disabled = !t;
  el.muShuf.setAttribute('aria-pressed', mp.shuffle); el.muRep.setAttribute('aria-pressed', mp.repeat > 0); el.muRep.querySelector('use').setAttribute('href', mp.repeat === 2 ? '#i-repeat-1' : '#i-repeat'); luSym('repeat-1');
  el.muVol.value = Math.round(mp.vol * 100); el.muVol.style.setProperty('--p', el.muVol.value + '%'); el.muMute.querySelector('use').setAttribute('href', mp.vol === 0 ? '#i-volume-x' : mp.vol < .5 ? '#i-volume-1' : '#i-volume-2'); luSym('volume-x'); luSym('volume-1');
  el.muEng.querySelectorAll('.mu-seg').forEach(b => { b.setAttribute('aria-pressed', b.dataset.k === mp.pref); b.classList.toggle('off', b.dataset.k === 'ytdlp' && muYt.known && !muYt.ok); });
  el.muBar.classList.toggle('playing', mp.playing); muTintNow();
  muPaintRows(); mpTick(); if (muPanel === 'queue') paintQueue();
}
function muPanelSet(p) {
  muPanel = p === muPanel ? '' : p; el.muPanel.hidden = !muPanel; el.muShell.classList.toggle('pan', !!muPanel);
  el.muPtabs.querySelectorAll('button[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === muPanel)); el.muQue.setAttribute('aria-pressed', muPanel === 'queue'); el.muLyr.setAttribute('aria-pressed', muPanel === 'lyrics'); muPanelPaint();
}
function muPanelPaint() { if (muPanel === 'queue') paintQueue(); else if (muPanel === 'lyrics') muLoadLyrics(); }
function paintQueue() {
  if (muPanel !== 'queue') return;
  if (!mp.q.length) { el.muPbody.replaceChildren(muEmpty('Your queue is empty', 'Play something and the next songs will show up here.')); return; }
  const list = mk('div', 'mu-qlist'), np = mp.q[mp.i];
  if (np) { const c = mk('div', 'mu-np'), im = mk('div', 'mu-npi'), tx = mk('div'), k = mk('small'), b = mk('b'), a = mk('span'); if (np.art) { const g = mk('img'); g.alt = ''; DP.src(g, np.art); g.referrerPolicy = 'no-referrer'; im.append(g); } k.textContent = 'Now playing'; b.textContent = np.title; a.textContent = np.artist; tx.append(k, b, a); c.append(im, tx); list.append(c); const up = mk('small', 'mu-upl'); up.textContent = 'Queue · ' + mp.q.length + (mp.q.length === 1 ? ' song' : ' songs'); list.append(up); }
  mp.q.forEach((t, i) => {
    const r = mk('div', 'mu-qrow' + (i === mp.i ? ' cur' : '')), m = mk('button', 'mu-qmain'), im = mk('span', 'mu-rimg'), tx = mk('span', 'mu-rtx'), b = mk('b'), sm = mk('small'), x = mk('button', 'mu-rbtn');
    if (t.art) { const g = mk('img'); g.alt = ''; DP.src(g, t.art); g.referrerPolicy = 'no-referrer'; im.append(g); } b.textContent = t.title; sm.textContent = t.artist; tx.append(b, sm); m.type = 'button'; m.append(im, tx); m.addEventListener('click', () => { mp.i = i; mpLoad(); });
    x.type = 'button'; x.setAttribute('aria-label', 'Remove from queue'); x.append(svg('s-x')); x.addEventListener('click', () => { if (i === mp.i) return; mp.q.splice(i, 1); if (i < mp.i) mp.i--; paintQueue(); });
    r.append(m); if (i !== mp.i) r.append(x); list.append(r);
  });
  el.muPbody.replaceChildren(list);
}
async function muLoadLyrics() {
  const t = mp.q[mp.i]; if (muPanel !== 'lyrics') return;
  if (!t) { el.muPbody.replaceChildren(muEmpty('No song playing', 'Lyrics show up here for the song that is playing.')); return; }
  const key = tkey(t); if (muLyrKey === key && muLyr) { paintLyrics(); return; }
  muLyrKey = key; muLyr = null; el.muPbody.replaceChildren(muEmpty('Looking for lyrics…'));
  try {
    let d = await fjson('https://lrclib.net/api/get?artist_name=' + enc(t.artist) + '&track_name=' + enc(t.title) + (t.album ? '&album_name=' + enc(t.album) : '') + (t.dur ? '&duration=' + Math.round(t.dur) : ''), 8000).catch(() => null);
    if (!d || !(d.syncedLyrics || d.plainLyrics)) d = (await fjson('https://lrclib.net/api/search?q=' + enc(t.artist + ' ' + t.title), 8000)).find(x => x.syncedLyrics || x.plainLyrics);
    if (key !== muLyrKey) return;
    if (!d) throw new Error('none');
    muLyr = d.syncedLyrics ? { lines: d.syncedLyrics.split('\n').map(l => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/); return m ? { t: +m[1] * 60 + +m[2], s: m[3] } : null; }).filter(Boolean) } : { plain: d.plainLyrics };
  } catch { if (key === muLyrKey) muLyr = { none: true }; }
  paintLyrics();
}
function paintLyrics() {
  if (muPanel !== 'lyrics' || !muLyr) return;
  if (muLyr.none) { el.muPbody.replaceChildren(muEmpty('No lyrics found', 'We couldn’t find lyrics for this song.')); return; }
  const box = mk('div', 'mu-lyr');
  if (muLyr.lines) muLyr.lines.forEach(l => { const p = mk('p'); p.textContent = l.s || '♪'; p.addEventListener('click', () => engSeek(l.t)); box.append(p); }); else muLyr.plain.split('\n').forEach(l => { const p = mk('p', 'plain'); p.textContent = l || ' '; box.append(p); });
  el.muPbody.replaceChildren(box);
}
function muLyrTick() {
  if (muPanel !== 'lyrics' || !muLyr || !muLyr.lines) return;
  let k = -1; muLyr.lines.forEach((l, i) => { if (l.t <= mp.pos + .3) k = i; });
  if (k === muLyr.at) return; muLyr.at = k;
  const ps = el.muPbody.querySelectorAll('.mu-lyr p'); ps.forEach((p, i) => p.classList.toggle('on', i === k));
  if (ps[k]) ps[k].scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function musicShow() { if (!muBuilt) muBuild(); }
