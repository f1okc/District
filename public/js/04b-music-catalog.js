/* ================= Music catalogs =================
   Every music source brings its own search, albums, artists and covers, and the Music page uses the one that is selected:
     yt-dlp ........ YouTube Music's own lists (the District server asks YouTube Music, see server/ytmusic.js)
     SoundCloud .... SoundCloud's own search, profiles and albums (through yt-dlp on the server)
     Piped ......... YouTube Music's lists through Piped (the music_songs / music_albums / music_artists searches)
     YT Music (direct) has no lists of its own, so it uses Apple Music's.
   Apple Music (iTunes) and Deezer are the backup: they are used only when the selected source has nothing for a search, or does not answer.
   Every catalog gives the Music page the same shapes:
     search -> { songs, albums, artists }      album -> { title, artist, year, art, kind, tracks }
     artist -> { name, art, songs, albums, singles, related }
   Songs are normal tracks. The ones that come from a source carry its own id (yt, sc or pv), so they play from there. aid, cid and cat say which
   artist, which album and which catalog the ids belong to. Nothing here talks to a music site directly: it all goes through District's server or the proxy tunnel. */
const MU_CAT = {};
const muClean = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const muPickArtist = (list, name, strict) => { const w = muClean(name), a = (list || []).find(x => muClean(x.name) === w) || (strict ? null : (list || [])[0]); return a ? a.id : ''; };
const muKindName = k => k === 'ep' ? 'EP' : k === 'single' ? 'Single' : 'Album';

/* ---- YouTube Music (yt-dlp source) ---- */
const ytmTrack = x => ({ title: x.title, artist: x.artist || '', album: x.album || '', art: x.art || '', dur: x.dur || 0, yt: x.id, aid: x.artistId || '', cid: x.albumId || '', cat: 'yt' });
const ytmAlbum = x => ({ id: x.id, title: x.title, artist: x.artist || '', year: x.year || '', kind: x.kind || 'album', art: x.art || '' });
const ytmArtist = x => ({ id: x.id, name: x.name, sub: x.sub || 'Artist', art: x.art || '' });
MU_CAT.yt = {
  name: 'YouTube Music',
  async search(q) { const d = await ytdApi('/api/music/catalog/yt/search?type=all&limit=20&q=' + enc(q), 40000); return { songs: (d.songs || []).map(ytmTrack), albums: (d.albums || []).map(ytmAlbum), artists: (d.artists || []).map(ytmArtist) }; },
  async find(name) { const d = await ytdApi('/api/music/catalog/yt/search?type=artists&limit=5&q=' + enc(name), 40000); return muPickArtist(d.artists, name); },
  async artist(id) {
    const d = await ytdApi('/api/music/catalog/yt/artist?id=' + enc(id), 45000);
    return { name: d.name || '', art: d.art || '', about: d.about || '', songs: (d.songs || []).map(ytmTrack), albums: (d.albums || []).map(ytmAlbum), singles: (d.singles || []).map(ytmAlbum), related: (d.related || []).map(ytmArtist) };
  },
  async album(id) {
    const d = await ytdApi('/api/music/catalog/yt/album?id=' + enc(id), 45000);
    return { title: d.title || '', artist: d.artist || '', year: d.year || '', art: d.art || '', kind: d.kind || 'album', tracks: (d.tracks || []).map(ytmTrack) };
  }
};

/* ---- SoundCloud ---- */
const scT = x => ({ title: x.title, artist: x.artist || '', album: '', art: x.art || '', dur: x.dur || 0, sc: x.id, aid: x.artistId || '', cat: 'sc' });
MU_CAT.sc = {
  name: 'SoundCloud',
  /* SoundCloud's search only finds songs. The profiles that those songs belong to are listed as artists, and each profile has its own albums. */
  async search(q) {
    const d = await ytdApi('/api/music/search?source=sc&limit=30&q=' + enc(q)), items = d.items || [], who = new Map();
    items.forEach(x => { if (x.artistId && !who.has(x.artistId)) who.set(x.artistId, { id: x.artistId, name: x.artist || x.artistId, sub: 'SoundCloud profile', art: x.art || '' }); });
    return { songs: items.map(scT), albums: [], artists: [...who.values()].slice(0, 8) };
  },
  async find(name) { const d = await MU_CAT.sc.search(name); return muPickArtist(d.artists, name, true); },
  async artist(id) {
    const d = await ytdApi('/api/music/catalog/sc/user?name=' + enc(id), 90000), songs = (d.tracks || []).map(scT);
    return { name: d.display || id, art: (songs.find(t => t.art) || {}).art || '', about: '', songsTitle: 'Tracks', songs, albums: (d.albums || []).map(x => ({ id: x.id, title: x.title, artist: x.artist || '', year: '', kind: 'album', art: x.art || '' })), singles: [], related: [] };
  },
  async album(id) {
    const d = await ytdApi('/api/music/catalog/sc/set?id=' + enc(id), 120000);
    return { title: d.title || '', artist: d.artist || '', year: d.year || '', art: d.art || '', kind: d.kind || 'album', tracks: (d.tracks || []).map(scT) };
  }
};

/* ---- Piped ---- */
async function pvGet(path) {
  let last = null;
  for (const b of MU_PIPED) { try { return await fjson(b + path, 9000); } catch (e) { last = e; } }
  throw last || new Error('Piped didn’t answer');
}
const pvName = s => String(s || '').replace(/\s*-\s*Topic$/i, '').replace(/\s+/g, ' ').trim();
const pvId = u => (/[?&]v=([\w-]{11})/.exec(u || '') || [])[1] || '';
const pvList = u => (/[?&]list=([\w-]+)/.exec(u || '') || [])[1] || '';
const pvChan = u => (/\/channel\/(UC[\w-]{22})/.exec(u || '') || [])[1] || '';
const pvSong = x => { const id = pvId(x && x.url), title = x && String(x.title || '').trim(); return id && title ? { title, artist: pvName(x.uploaderName), album: '', art: x.thumbnail || '', dur: x.duration > 0 ? x.duration : 0, pv: id, aid: pvChan(x.uploaderUrl), cid: '', cat: 'pv' } : null; };
const pvAlbum = x => { const id = pvList(x && x.url), title = x && String(x.name || x.title || '').trim(); return id && title ? { id, title, artist: pvName(x.uploaderName), year: '', kind: 'album', art: x.thumbnail || '' } : null; };
const pvArtist = x => { const id = pvChan(x && x.url), name = x && pvName(x.name || x.title); return id && name ? { id, name, sub: 'Artist', art: x.thumbnail || '' } : null; };
const pvItems = r => r.status === 'fulfilled' && Array.isArray(r.value && r.value.items) ? r.value.items : [];
const pvFilter = (f, q) => '/search?filter=' + f + '&q=' + enc(q);
MU_CAT.pv = {
  name: 'Piped',
  async search(q) {
    const r = await Promise.allSettled([pvGet(pvFilter('music_songs', q)), pvGet(pvFilter('music_albums', q)), pvGet(pvFilter('music_artists', q))]);
    if (r.every(x => x.status === 'rejected')) throw r[0].reason;
    return { songs: pvItems(r[0]).map(pvSong).filter(Boolean), albums: pvItems(r[1]).map(pvAlbum).filter(Boolean), artists: pvItems(r[2]).map(pvArtist).filter(Boolean) };
  },
  async find(name) { const d = await pvGet(pvFilter('music_artists', name)); return muPickArtist((d.items || []).map(pvArtist).filter(Boolean), name); },
  /* an artist's page: Piped has no single "artist" answer for music, so it is put together from the artist's channel and the song and album searches */
  async artist(id, name) {
    const r = await Promise.allSettled([pvGet('/channel/' + enc(id)), pvGet(pvFilter('music_songs', name)), pvGet(pvFilter('music_albums', name))]);
    const ch = r[0].status === 'fulfilled' ? r[0].value || {} : {}, nm = pvName(ch.name) || name, low = muClean(nm), his = x => muClean(x.artist).includes(low);
    const songs = pvItems(r[1]).map(pvSong).filter(t => t && his(t)), albums = pvItems(r[2]).map(pvAlbum).filter(x => x && his(x));
    if (!songs.length && !albums.length) throw Object.assign(new Error('nothing'), { code: 'none' });
    return { name: nm, art: ch.avatarUrl || '', about: '', songs, albums, singles: [], related: [] };
  },
  async album(id) {
    const d = await pvGet('/playlists/' + enc(id)), art = d.thumbnailUrl || '';
    return { title: String(d.name || '').trim(), artist: pvName(d.uploader), year: '', art, kind: 'album', tracks: (d.relatedStreams || []).map(pvSong).filter(Boolean).map(t => ({ ...t, album: String(d.name || '') })) };
  }
};

/* ---- Apple Music (iTunes) and Deezer: the backup ---- */
const apAlbum = x => { const small = / - (single|ep)$/i.test(x.collectionName); return { id: x.collectionId, title: x.collectionName.replace(/ - (single|ep)$/i, ''), artist: x.artistName || '', year: (x.releaseDate || '').slice(0, 4), kind: small ? (/ - ep$/i.test(x.collectionName) ? 'ep' : 'single') : 'album', art: art600(x.artworkUrl100) }; };
const apBy = (name, by) => 'https://itunes.apple.com/search?media=music&entity=album&limit=1&term=' + enc((name || '') + ' ' + (by || ''));
MU_CAT.apple = {
  name: 'Apple Music',
  async search(q) {
    const base = 'https://itunes.apple.com/search?media=music&term=' + enc(q) + '&limit=';
    const [s, a, l] = await Promise.all([fitunes(base + '60&entity=song'), fitunes(base + '8&entity=musicArtist'), fitunes(base + '12&entity=album')].map(p => p.catch(() => ({ results: [] }))));
    const seen = new Set(), songs = s.results.filter(x => x.trackName).map(fromItunes).filter(t => { const k = tkey(t); return !seen.has(k) && seen.add(k); }), albums = l.results.filter(x => x.collectionName);
    return {
      songs, albums: albums.map(apAlbum),
      artists: a.results.filter(x => x.artistName).map(x => { const al = albums.find(y => y.artistName === x.artistName); return { id: x.artistId, name: x.artistName, sub: x.primaryGenreName || 'Artist', art: al ? art600(al.artworkUrl100) : '', lookup: true }; })
    };
  },
  async find(name) { const d = await fitunes('https://itunes.apple.com/search?media=music&entity=musicArtist&limit=1&term=' + enc(name)); return (d.results[0] && d.results[0].artistId) || ''; },
  async artist(id, name) {
    const [s, l] = await Promise.all([fitunes('https://itunes.apple.com/lookup?id=' + id + '&entity=song&limit=200'), fitunes('https://itunes.apple.com/lookup?id=' + id + '&entity=album&limit=200')].map(p => p.catch(() => ({ results: [] }))));
    const seenS = new Set(), songs = s.results.filter(x => x.kind === 'song').map(fromItunes).filter(t => { const k = tkey(t); return !seenS.has(k) && seenS.add(k); });
    const seenA = new Set(), all = l.results.filter(x => x.wrapperType === 'collection' && x.collectionName).sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '')).filter(x => { const k = x.collectionName.toLowerCase(); return !seenA.has(k) && seenA.add(k); }).map(apAlbum);
    const first = s.results[0] || l.results[0] || {};
    return {
      name: first.artistName || name || 'Artist', genre: first.primaryGenreName || '', art: (songs[0] && songs[0].art) || '', lookup: true, about: '', songs,
      albums: all.filter(x => x.kind === 'album'), singles: all.filter(x => x.kind !== 'album'), related: [],
      later: () => muTopSongs(first.artistName || name || '', songs)   /* Deezer's "top songs" list reorders the Popular section once it arrives */
    };
  },
  async album(id) {
    const d = await fitunes('https://itunes.apple.com/lookup?id=' + id + '&entity=song'), al = d.results[0] || {};
    return { title: al.collectionName || '', artist: al.artistName || '', year: (al.releaseDate || '').slice(0, 4), art: art600(al.artworkUrl100), kind: 'album', tracks: d.results.filter(x => x.kind === 'song').map(fromItunes) };
  },
  /* when another source's own album or artist page can't be opened, the same thing is looked up here by name */
  async albumByName(title, by) { const d = await fitunes(apBy(title, by)), a = d.results[0]; if (!a) throw Object.assign(new Error('nothing'), { code: 'none' }); return MU_CAT.apple.album(a.collectionId); },
  async artistByName(name) { const id = await MU_CAT.apple.find(name); if (!id) throw Object.assign(new Error('nothing'), { code: 'none' }); return MU_CAT.apple.artist(id, name); }
};

/* ---- choosing the catalog, and falling back ---- */
/* which catalog the selected source uses */
function muSrc() {
  const p = mp.pref;
  return p === 'ytdlp' ? (muYt.ok && muYt.ytm ? 'yt' : 'apple') : p === 'sc' ? (muYt.ok ? 'sc' : 'apple') : p === 'piped' ? 'pv' : 'apple';
}
/* why the selected source is not the one answering (only used when Apple Music was chosen without trying anything else) */
function muAppleWhy() {
  if (mp.pref === 'ytdlp' && muYt.ok) return 'The YouTube Music lists need one more install on this server (run “npm install” in the District folder), so this is from Apple Music.';
  if (mp.pref === 'ytdlp' || mp.pref === 'sc') return 'yt-dlp isn’t set up on this server, so this is from Apple Music.';
  return 'YT Music (direct) plays through the YouTube player and has no lists of its own, so this is from Apple Music.';
}
const muCatEmpty = (kind, d) => kind === 'search' ? !(d.songs.length || d.artists.length || d.albums.length) : kind === 'album' ? !d.tracks.length : !(d.songs.length || d.albums.length || d.singles.length);
const MU_CALL = {
  search: (P, v) => P.search(v.q),
  artist: (P, v, own) => own ? P.artist(v.id, v.name) : P.artistByName(v.name),
  album: (P, v, own) => own ? P.album(v.id) : P.albumByName(v.title, v.by)
};
/* Asks a catalog for a search, an artist or an album. The answer says which catalog it came from, and why that was not the first choice, if it was not. */
async function muCat(kind, v, want) {
  await muYtLoad(); want = want || muSrc();
  let why = null;
  for (const s of want === 'apple' ? ['apple'] : [want, 'apple']) {
    try { const d = await MU_CALL[kind](MU_CAT[s], v, s === want); if (!muCatEmpty(kind, d)) return { d, src: s, want, why }; if (!why) why = 'empty'; }
    catch (e) { if (!why || why === 'empty') why = e; }
  }
  throw why instanceof Error ? why : Object.assign(new Error('nothing'), { code: 'none' });
}
/* the small line under a page's title that says where it came from */
function muCaption(r) {
  const n = MU_CAT[r.want].name;
  if (r.src === r.want) return r.src === 'apple' ? muAppleWhy() : 'From ' + n + '.';
  const w = r.why, said = w && w !== 'empty' && /^(blocked|parked|missing|limit|busy|outdated)$/.test(w.code || '');   /* the server's own words, when it has a good reason */
  return (said ? w.message + ' ' : n + (w === 'empty' || (w && w.code === 'none') ? ' had nothing for this. ' : ' didn’t answer just now. ')) + 'This is from Apple Music instead.';
}
/* opens an artist: by id when the track or card knows it, otherwise by looking the name up in the selected source's catalog (then Apple Music's) */
async function muOpenArtist(id, name, cat) {
  if (id) { muGo({ v: 'artist', id, name, src: cat || 'apple' }); return; }
  await muYtLoad(); const src = muSrc();
  for (const s of src === 'apple' ? ['apple'] : [src, 'apple']) {
    try { const f = await MU_CAT[s].find(name); if (f) { muGo({ v: 'artist', id: f, name, src: s }); return; } } catch { /* try the next one */ }
  }
  muGo({ v: 'search', q: name });
}
