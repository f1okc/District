/*
  The rules District uses to decide which search result is "the song".

  They follow x8rr's music API (https://github.com/x8rr/music, AGPL-3.0, the same licence as District): what counts as the song, what is only a copy of it
  (sped up, slowed, karaoke, live, remix ...), how long a song can be, and the rule that matters most: a result is only taken when the ARTIST, the SONG,
  the VERSION and the LENGTH all agree. "No match" is a better answer than the wrong song playing.
  The code below is District's own. It has no outside imports so it can be tested on its own.
*/

/* ---------- small helpers ---------- */
export const norm = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const compact = (s) => norm(s).replace(/ /g, '');
const artistsOf = (s) => String(s || '').split(ARTIST_SPLIT).map((x) => x.trim()).filter(Boolean);

/* "A, B & C", "A x B", "A feat. B", "A ft B", "A with B" are several artists */
export const ARTIST_SPLIT = /\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i;

/* ---------- sizes ---------- */
export const SONG_MIN_S = 45;            // anything shorter is a clip or an intro
export const SONG_MAX_S = 10 * 60;       // ... and a video or SoundCloud upload longer than this is a mix or a live set
export const CATALOG_MAX_S = 20 * 60;    // catalog songs run long more often (prog, DJ edits, 10-minute album tracks), but not for an hour
export const RUNTIME_WINDOW_S = 8;       // a recording is "the same one" when its length is this close

/* ---------- things that are not songs ---------- */
export const NOT_A_SONG = /\b(mix|mixtape|playlist|compilation|full album|non-?stop|hours?|hrs?|megamix)\b/i;
const MUSIC_VIDEO = /\b(official (music )?video|music video|video oficial|video clip|official mv|m\/v)\b/i;

/* Copies of a song that are not the song. The second list only counts inside brackets, since "Live Forever" and "Clean" are real titles. */
const ALTERED = /\b(\d{1,2}d|sped[\s-]?up|speed[\s-]?up|slowed|reverb|nightcore|\d+\s?hz|karaoke|bass[\s-]?boost(ed)?|dance practice|mirrored|isolated vocals|reaction|mashup|clean (?:version|edit|radio|lyrics)|radio (?:edit|version)|edited version|censored|tv (?:edit|version)|school (?:version|friendly)|family friendly|kid friendly|bleeped|squeaky clean)\b/gi;
/* "Song - Clean", "Song | Edited": a clean copy named by an ending instead of a bracket */
const CLEAN_TAIL = /\s[-–—|/]\s*(clean|edited|censored|radio edit)\s*$/i;
const ALTERED_IN_BRACKETS = /\b(live|cover|clean|edit|remix|extended|instrumental|loop)\b/gi;
export function isAlteredCopy(title, query = '') {
  const q = String(query).toLowerCase(), brackets = (String(title).match(/[([][^)\]]*[)\]]/g) || []).join(' ');
  const hits = [...(String(title).match(ALTERED) || []), ...(brackets.match(ALTERED_IN_BRACKETS) || [])];
  const tail = String(title).match(CLEAN_TAIL);
  if (tail) hits.push(tail[1]);
  return hits.some((w) => !q.includes(w.toLowerCase()));
}

/* ---------- clean (radio) versions ----------
   Streaming sites carry two copies of many songs: the original and a "clean" one with the swearing taken out. They share a title and a length,
   so a plain "first match" gives the clean one about half the time. District wants the original, so everything below ranks the original first. */
const CLEAN_COPY = /\b(clean (?:version|edit|radio|lyrics)|radio (?:edit|version)|edited version|censored|tv (?:edit|version)|school (?:version|friendly)|family friendly|kid friendly|bleeped|squeaky clean)\b|[([][^)\]]*\b(clean|edited|edit)\b[^)\]]*[)\]]|\s[-–—|/]\s*(clean|edited|censored|radio edit)\s*$/i;
const EXPLICIT_TAG = /\b(explicit|uncensored|dirty)\b|[([]\s*e\s*[)\]]|\u{1F174}/iu;
export const looksClean = (title) => CLEAN_COPY.test(String(title || ''));
/* true = marked explicit, false = marked clean, undefined = nothing says. A flag from the site (explicit: true/false) beats the words in the title. */
export function explicitOf(t) {
  if (!t) return undefined;
  if (t.explicit === true || t.explicit === false) return t.explicit;
  const title = String(t.title || '');
  if (looksClean(title)) return false;
  if (EXPLICIT_TAG.test(title)) return true;
  return undefined;
}
const originalFirst = (t, wantClean) => { const e = explicitOf(t); return wantClean ? (e === false ? 0 : e === undefined ? 1 : 2) : (e === true ? 0 : e === undefined ? 1 : 2); };

/* Words that mark a different recording of the same song. A title has to carry the same ones as the request. */
const VERSION_WORDS = /\b(live|remix|rmx|acoustic|instrumental|cover|karaoke|demo|a ?cappella|acapella|sped[\s-]?up|slowed|reverb|nightcore|rework|bootleg|mashup|8d|piano version|stripped|unplugged)\b/gi;
export function sameVersion(candidate, wanted) {
  const words = (t) => [...new Set((String(t).match(VERSION_WORDS) || []).map((w) => w.toLowerCase()))].sort().join(',');
  return words(candidate) === words(wanted);
}

/* The song a title names, without what brackets and a dash suffix add: "(2011 Remaster)", "(from "Silksong")", " - Single Version" */
export const songOf = (title) => norm(String(title).replace(/[([][^)\]]*[)\]]/g, ' ').split(/\s[-–—]\s/)[0]) || norm(title);

export function sameArtist(candidate, wanted) {
  const have = artistsOf(candidate).map(compact);
  return artistsOf(wanted).map(compact).some((a) => a !== '' && have.includes(a));
}

/* "Queen Official", "Official Arctic Monkeys", "TaylorSwiftVEVO" and "Drake - Topic" are all the artist's own channel */
export function channelIsArtist(channel, artist) {
  const c = compact(String(channel).replace(/ - Topic$/, ''));
  return artistsOf(artist).map(compact).some((a) => a !== '' && (c === a || c === a + 'vevo' || c === 'official' + a || c === a + 'official'));
}

/* Tags that describe the upload, not the song: bracketed anywhere, or bare at the end ("Creep HQ", "Numb Lyrics") */
const UPLOAD_TAG = /\s*[([][^)\]]*\b(official|audio|video|lyrics?|letra|visuali[sz]er|hq|hd|4k|explicit|mv)\b[^)\]]*[)\]]/gi;
const TRAILING_TAGS = /(\s*[/|]?\s*\b(hq|hd|flac|mp3|lyrics?|audio|dolby atmos|\d+\s?bit|hi-?res|official (music )?(video|audio|mv)))+\s*$/i;

/* Artist and song from an upload's title. "Band - Song (Official Audio)" names the artist; "Song" alone takes it from the uploader.
   fromChannel: that artist is the uploader. named: the title spelled the artist out. */
export function splitUploadTitle(raw, channel = '') {
  const cleaned = String(raw).split(' | ')[0].replace(UPLOAD_TAG, '').replace(/\s+#\S+/g, '').replace(TRAILING_TAGS, '').trim() || String(raw);
  const dash = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash) {
    let [, artist, title] = dash;
    if (!channelIsArtist(channel, artist) && channelIsArtist(channel, title)) [artist, title] = [title, artist];   // "Numb – Linkin Park" from the Linkin Park channel
    return { artist: artist.trim(), title: title.trim(), fromChannel: channelIsArtist(channel, artist), named: true };
  }
  const artist = String(channel).replace(/ - Topic$/, '').replace(/^Official\s+|\s+Official$|VEVO$/gi, '').trim();
  return { artist, title: cleaned, fromChannel: true, named: false };
}

/* ---------- cleaning a list of results ---------- */
/* Drops altered copies and over-long runtimes, and keeps the first of each artist + title, so a song shows once however many uploads of it there are.
   The key ignores which side is which: re-uploads title it "Song - Artist" as often as the other way round. */
export function tidy(items, query, maxSeconds, keepCopies = false) {   // keepCopies: lists you read show one entry per song; looking a song up wants every upload of it
  const at = new Map(), out = [];
  for (const t of items) {
    if ((t.dur || 0) > maxSeconds || isAlteredCopy(`${t.artist} ${t.title}`, query)) continue;
    const key = [compact(String(t.artist).split(/,|&/)[0]), compact(t.title)].sort().join('|');
    if (!keepCopies && at.has(key)) {
      const i = at.get(key);
      if (originalFirst(t, false) < originalFirst(out[i], false)) out[i] = t;       // the original takes the place of a clean copy that came first
      continue;
    }
    at.set(key, out.length); out.push(t);
  }
  return out;
}

/* Video and SoundCloud results are mixed with mixes, playlists, intros and reuploads. Keep what looks like one song, the artist's own upload first. */
export function songsFromUploads(items, query, keepCopies = false) {
  const ranked = [];
  for (const t of items) {
    if (!t || !t.id || !t.title) continue;
    const len = t.dur || 0;
    if (len && (len < SONG_MIN_S || len > SONG_MAX_S)) continue;
    if (NOT_A_SONG.test(t.title)) continue;
    const v = splitUploadTitle(t.title, t.artist || '');
    const own = v.fromChannel && (v.named || / - Topic$/.test(t.artist || '') || t.verified);
    ranked.push([(MUSIC_VIDEO.test(t.title) ? 2 : 0) + (own ? 0 : 1) + (originalFirst(t, false) - 1) * 0.4, { ...t, title: v.title, artist: v.artist || t.artist || '', explicit: explicitOf(t) }]);
  }
  ranked.sort((a, b) => a[0] - b[0]);
  return tidy(ranked.map(([, t]) => t), query, SONG_MAX_S, keepCopies);
}

/* ---------- which result is the song we want ---------- */
/* want: { artist, title, dur }.  items: [{ id, title, artist, dur }].
   kind 'catalog' = YouTube Music's own song list (the artist is a field of its own).
   kind 'upload'  = a video or SoundCloud upload (the uploader is NOT the artist; the title has to name both the song and the artist).
   Returns the item, or null. The last "closest result" is deliberately missing: a track that fails to play is a smaller mistake than a wrong one. */
export function pickMatch(items, want, kind = 'catalog') {
  const dur = Number(want.dur) || 0, song = songOf(want.title), exact = norm(want.title);
  const names = artistsOf(want.artist).map(norm).filter(Boolean);
  const inWindow = (t, bound) => !dur || (t.dur > 0 && Math.abs(t.dur - dur) <= bound);
  const agrees = (t) => {
    if (!sameVersion(t.title, want.title)) return false;
    if (kind === 'catalog') return (t.artist ? sameArtist(t.artist, want.artist) : names.some((n) => (' ' + norm(t.title) + ' ').includes(' ' + n + ' '))) && songOf(t.title) === song;
    const said = ' ' + norm(`${t.artist} ${t.title}`) + ' ';
    return said.includes(' ' + song + ' ') && names.some((n) => said.includes(' ' + n + ' '));
  };
  const wantClean = looksClean(want.title);   // only a request that names the clean version gets it
  const byVersion = (a, b) => originalFirst(a, wantClean) - originalFirst(b, wantClean);
  const theirs = items.filter((t) => inWindow(t, RUNTIME_WINDOW_S) && agrees(t)).sort(byVersion);
  const own = theirs.find((t) => norm(t.title) === exact && originalFirst(t, wantClean) === originalFirst(theirs[0], wantClean)) || theirs[0];
  if (own) return own;
  // Same artist, same song, same version, but the saved length is off by more than a re-encode (a different release often differs by ten seconds or so).
  // The length only ranks these, and the bound keeps a loop or an extended cut out.
  if (dur) {
    const bound = Math.max(RUNTIME_WINDOW_S, Math.min(60, dur * 0.2));
    const near = items.filter((t) => t.dur > 0 && Math.abs(t.dur - dur) <= bound && agrees(t)).sort((a, b) => byVersion(a, b) || Math.abs(a.dur - dur) - Math.abs(b.dur - dur));
    if (near[0]) return near[0];
  }
  return null;
}
