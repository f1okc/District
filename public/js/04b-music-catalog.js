/* ================= Music catalogs =================
   All the music sources share one set of lists: yt-dlp's, which is YouTube Music's own search, songs, albums, artists and covers (the District
   server asks YouTube Music, see server/ytmusic.js). The source you pick only decides where the audio comes from:
     yt-dlp ......... plays from YouTube Music
     SoundCloud ..... looks the song up on SoundCloud (and falls back to YouTube Music, then Piped)
     Piped .......... plays the same YouTube video through Piped
     YT Music (direct) plays the same YouTube video in YouTube's own player
   Apple Music (iTunes) and Deezer are only the backup: they are used when YouTube Music's lists are not installed on the server, or have nothing
   for a search, or do not answer.
   Every catalog gives the Music page the same shapes:
     search -> { songs, albums, artists }      album -> { title, artist, year, art, kind, tracks }
     artist -> { name, art, songs, albums, singles, related }
   A song from YouTube Music's lists carries its YouTube id (yt), so Piped and the YouTube player can play it straight away. aid, cid and cat say
   which artist, which album and which catalog the ids belong to. Nothing here talks to a music site directly: it all goes through District's
   server or the proxy tunnel. */
const MU_CAT = {};
const muClean = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const muPickArtist = (list, name) => { const w = muClean(name), a = (list || []).find(x => muClean(x.name) === w) || (list || [])[0]; return a ? a.id : ''; };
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
/* which catalog is used: YouTube Music's for every source, as long as the server can read it */
function muSrc() { return muYt.ytm ? 'yt' : 'apple'; }
/* where the songs play from, in words */
const muPlays = () => mp.pref === 'sc' ? 'from SoundCloud' : mp.pref === 'piped' ? 'through Piped' : mp.pref === 'ytm' ? 'in YouTube’s own player' : 'from YouTube Music';
/* why Apple Music was chosen without trying anything else */
const muAppleWhy = () => 'The YouTube Music lists need one more install on this server (run “npm install” in the District folder), so this is from Apple Music.';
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
    try { const d = await MU_CALL[kind](MU_CAT[s], v, s === want); if (!muCatEmpty(kind, d)) return { d, src: s, want, why, lent: s === 'yt' && mp.pref !== 'ytdlp' }; if (!why) why = 'empty'; }
    catch (e) { if (!why || why === 'empty') why = e; }
  }
  throw why instanceof Error ? why : Object.assign(new Error('nothing'), { code: 'none' });
}
/* the small line under a page's title that says where it came from */
function muCaption(r) {
  const n = MU_CAT[r.want].name;
  if (r.src === r.want) return r.src === 'apple' ? muAppleWhy() : r.lent ? 'The lists are YouTube Music’s, the same for every source. The songs play ' + muPlays() + '.' : 'From ' + n + '.';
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
