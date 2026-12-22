/* ================= YouTube Music's own catalog: songs, albums, artists, covers =================
  What it is for:
    yt-dlp (the music source) only gets a song's audio. It can search YouTube Music, but it only brings back song titles, with no artist,
    album, length or cover. This file uses a free, open-source library (youtubei.js, MIT) to ask YouTube Music itself for the full picture,
    the same way the YouTube Music website does. The Music page uses it when the yt-dlp source is chosen.

  Routes (all answer with plain JSON, nothing is stored on disk):
    GET /api/music/catalog/yt/search?q=...&type=songs|albums|artists|all   -> { songs: [...], albums: [...], artists: [...] }
    GET /api/music/catalog/yt/album?id=MPREb_...                           -> { title, artist, artistId, year, art, tracks: [...] }
    GET /api/music/catalog/yt/artist?id=UC...                              -> { name, art, about, songs, albums, singles, related }
  A song looks like { id, title, artist, artistId, album, albumId, art, dur }, where id is the YouTube video id that yt-dlp plays.

  The library is loaded the first time it is needed. If it is not installed (npm install was not run) these routes answer
  "missing" and the Music page quietly uses its backup catalog (iTunes and Deezer) instead. */

import { tidy as oneOfEach } from './music-rules.js';
import { createBreakers, UNREACHABLE } from './breaker.js';

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const ALBUM_ID = /^MPREb_[A-Za-z0-9_-]{4,40}$/;
const ARTIST_ID = /^UC[A-Za-z0-9_-]{16,40}$/;
const PICTURE = /^https:\/\/[a-z0-9.-]+\.(ytimg\.com|googleusercontent\.com|ggpht\.com)\//i;

const MSG = {
  missing: 'The YouTube Music search add-on isn’t installed on this server. Running “npm install” there and restarting adds it.',
  blocked: 'YouTube Music is asking this server to slow down or prove it isn’t a robot. This usually passes after a while.',
  parked: 'YouTube Music blocked this server a few times in a row, so its search is paused for a few minutes.',
  none: 'YouTube Music has nothing for that.',
  failed: 'YouTube Music didn’t answer just now.',
  limit: 'That is a lot of searches very quickly. Wait a minute and try again.',
  busy: 'YouTube Music search is busy. Try again in a moment.'
};
const HTTP = { missing: 503, blocked: 503, parked: 503, none: 404, failed: 502, limit: 429, busy: 503 };
const oops = (code) => Object.assign(new Error(MSG[code]), { code, http: HTTP[code] });

const clean = (x, n = 160) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
const text = (t) => { try { return clean(t && (t.text != null ? t.text : t.toString())); } catch { return ''; } };

/* the biggest picture in a list, asked for at cover size (YouTube's picture addresses end in a size, such as =w60-h60) */
function pictureOf(list) {
  const arr = Array.isArray(list) ? list : (list && Array.isArray(list.contents) ? list.contents : []);
  const best = arr.filter((t) => t && typeof t.url === 'string' && PICTURE.test(t.url)).sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  if (!best) return '';
  let u = best.url;
  if (/googleusercontent\.com|ggpht\.com/i.test(u)) u = u.replace(/=w\d+-h\d+([-a-z0-9]*)$/i, '=w544-h544-l90-rj').replace(/=s\d+([-a-z0-9]*)$/i, '=s544');
  return u;
}
const namesOf = (list) => (Array.isArray(list) ? list : []).map((a) => clean(a && a.name, 80)).filter(Boolean);
const firstId = (list, re) => { for (const a of Array.isArray(list) ? list : []) { const id = a && (a.channel_id || (a.endpoint && a.endpoint.payload && a.endpoint.payload.browseId)); if (id && re.test(id)) return id; } return ''; };

/* ---- turning the library's objects into plain ones ---- */
/* YouTube Music marks explicit songs with a small "E" badge. A song with a clean copy is listed twice: the original (badge) and the clean one (no badge). */
const isExplicit = (i) => {
  try { return !!(i && (i.is_explicit === true || Array.from(i.badges || []).some((b) => b && (/EXPLICIT/i.test(String(b.icon_type || '')) || /explicit/i.test(String(b.label || '')))))); } catch { return false; }
};
export function trackOf(i, fb = {}) {
  if (!i) return null;
  const id = String(i.id || '');
  if (!YT_ID.test(id) || (i.item_type && i.item_type !== 'song' && i.item_type !== 'video')) return null;
  const who = i.artists && i.artists.length ? i.artists : i.authors;
  const title = clean(i.title);
  if (!title) return null;
  return {
    id, title,
    artist: namesOf(who).join(', ') || fb.artist || '',
    artistId: firstId(who, ARTIST_ID) || fb.artistId || '',
    album: clean(i.album && i.album.name, 120) || fb.album || '',
    albumId: (i.album && ALBUM_ID.test(String(i.album.id || '')) ? i.album.id : '') || fb.albumId || '',
    art: pictureOf(i.thumbnails || i.thumbnail) || fb.art || '',
    dur: Math.round(Number(i.duration && i.duration.seconds) || 0),
    explicit: isExplicit(i)
  };
}
export function albumOf(i) {
  if (!i) return null;
  const id = String(i.id || '');
  if (!ALBUM_ID.test(id)) return null;
  const title = text(i.title || i.name); if (!title) return null;
  const by = i.author ? clean(i.author.name, 80) : namesOf(i.artists).join(', ');
  const kind = /\b(single|ep)\b/i.exec(text(i.subtitle)) || [];
  return { id, title, artist: by, artistId: firstId(i.author ? [i.author] : i.artists, ARTIST_ID), year: clean(i.year, 4), kind: (kind[1] || '').toLowerCase(), art: pictureOf(i.thumbnails || i.thumbnail) };
}
export function artistOf(i) {
  if (!i) return null;
  const id = String(i.id || '');
  if (!ARTIST_ID.test(id)) return null;
  const name = text(i.name || i.title); if (!name) return null;
  return { id, name, sub: clean(i.subscribers, 40), art: pictureOf(i.thumbnails || i.thumbnail) };
}

const shelves = (contents, MusicShelf) => (contents && typeof contents.filterType === 'function' ? contents.filterType(MusicShelf) : []);
const uniq = (list, key) => { const seen = new Set(); return list.filter((x) => x && !seen.has(x[key]) && seen.add(x[key])); };

export function registerYtMusic(app, { env, limited, fetch: customFetch, breakers } = {}) {
  const PARK_MS = Number(env && env('YT_DLP_PARK_MS')) || 300000;
  let lib = null, libTried = false, session = null, sessionAt = 0, sessionBad = 0, busy = 0;
  const br = breakers || createBreakers(), BRN = 'music:ytm';
  br.config(BRN, { openAfter: 4, openMs: PARK_MS, longMs: PARK_MS, label: 'YouTube Music lists' });
  const cache = new Map(), pending = new Map();

  async function load() {
    if (lib) return lib;
    if (libTried) throw oops('missing');
    try { lib = await import('youtubei.js'); } catch { libTried = true; throw oops('missing'); }
    return lib;
  }
  async function music() {
    const { Innertube } = await load();
    if (session && Date.now() - sessionAt > 6 * 3600_000) session = null;                  /* a fresh one every few hours */
    if (!session) {
      if (Date.now() < sessionBad) throw oops('failed');
      session = Innertube.create({ retrieve_player: false, enable_session_cache: false, lang: 'en', location: 'US', ...(customFetch ? { fetch: customFetch } : {}) })
        .then((yt) => { sessionAt = Date.now(); return yt; })
        .catch((e) => { session = null; sessionBad = Date.now() + 15_000; throw e; });
    }
    return (await session).music;
  }
  /* what went wrong, in the words above */
  function explain(e) {
    if (e && e.code && MSG[e.code]) return e;
    const t = String((e && (e.message || e.info && JSON.stringify(e.info))) || e || '');
    const x = /\b(429|403)\b|Too Many Requests|not a bot|sign in to confirm|captcha/i.test(t) ? oops('blocked') : /status code (400|404)\b/i.test(t) ? oops('none') : oops('failed');
    x.detail = clean(t, 200);
    return x;
  }
  /* one request at a time per key, a short memory, a few at once, and a pause if YouTube keeps saying no */
  async function run(key, ttl, fn) {
    const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;
    if (!br.allow(BRN).ok) throw oops('parked');
    if (pending.has(key)) return pending.get(key);
    if (busy >= 4) throw oops('busy');
    busy++;
    const p = (async () => {
      try {
        const v = await fn(await music());
        br.ok(BRN); cache.set(key, { v, until: Date.now() + ttl }); if (cache.size > 300) cache.delete(cache.keys().next().value);
        return v;
      } catch (e) {
        const x = explain(e);
        const unreachable = x.code === 'failed' && UNREACHABLE.test(x.detail || '');
        if (x.code === 'blocked' || unreachable) { if (br.bad(BRN, x.detail, { long: unreachable })) console.warn('  [music] YouTube Music search ' + (unreachable ? 'can’t be reached from this server' : 'keeps getting blocked') + '. Pausing it for ' + Math.round(PARK_MS / 60000) + ' minutes.'); }
        else if (x.code === 'none') br.ok(BRN);
        else br.neutral(BRN);
        if (x.code === 'failed') console.warn('  [music] YouTube Music search: ' + clean(e && e.message, 200));
        throw x;
      } finally { busy--; pending.delete(key); }
    })();
    pending.set(key, p); return p;
  }

  /* ---- search ---- */
  const KINDS = { songs: 'song', albums: 'album', artists: 'artist' };
  async function searchOne(mc, q, kind, limit, keepCopies = false) {
    const { YTNodes } = await load();
    let s;
    try { s = await mc.search(q, { type: KINDS[kind] }); }
    catch (e) { if (/got Message|did not contain any contents|Could not find target tab|did not have any content/i.test(String(e && e.message))) return []; throw e; }   /* "no results" is an answer, not an error */
    const items = shelves(s.contents, YTNodes.MusicShelf).flatMap((sh) => Array.from(sh.contents || []));
    const conv = kind === 'songs' ? trackOf : kind === 'albums' ? albumOf : artistOf;
    const out = uniq(items.filter((x) => x.item_type === KINDS[kind]).map((x) => conv(x)).filter(Boolean), 'id');
    return (kind === 'songs' && !keepCopies ? oneOfEach(out, '', 3600) : out).slice(0, limit);     // a song and its clean copy are one entry: the original
  }

  function check(req, reply) {
    if (limited && limited(req.ip)) { const e = oops('limit'); reply.code(e.http).send({ error: e.message, code: e.code }); return false; }
    return true;
  }
  const fail = (reply, e) => { const x = explain(e); return reply.code(x.http || 502).send({ error: x.message, code: x.code, detail: x.detail || '' }); };

  app.get('/api/music/catalog/yt/search', async (req, reply) => {
    const q = clean(String((req.query && req.query.q) || '').replace(/[\u0000-\u001f]+/g, ' '), 120);
    const type = String((req.query && req.query.type) || 'all');
    const limit = Math.max(1, Math.min(30, Number(req.query && req.query.limit) || 20));
    if (!q) return reply.code(400).send({ error: 'Type something to search for.', code: 'bad_query' });
    if (!check(req, reply)) return;
    const kinds = type === 'all' ? ['songs', 'albums', 'artists'] : KINDS[type] ? [type] : null;
    if (!kinds) return reply.code(400).send({ error: 'Unknown type.', code: 'bad_type' });
    const out = { songs: [], albums: [], artists: [] }; let firstErr = null, any = false;
    const results = await Promise.allSettled(kinds.map((k) => run('s|' + k + '|' + limit + '|' + q.toLowerCase(), 600_000, (mc) => searchOne(mc, q, k, limit))));
    results.forEach((r, i) => { if (r.status === 'fulfilled') { out[kinds[i]] = r.value; any = true; } else if (!firstErr) firstErr = r.reason; });
    if (!any && firstErr) return fail(reply, firstErr);
    reply.header('Cache-Control', 'private, max-age=300'); return out;
  });

  /* ---- an album ---- */
  app.get('/api/music/catalog/yt/album', async (req, reply) => {
    const id = String((req.query && req.query.id) || '');
    if (!ALBUM_ID.test(id)) return reply.code(400).send({ error: 'That is not an album id.', code: 'bad_id' });
    if (!check(req, reply)) return;
    try {
      const v = await run('a|' + id, 1_800_000, async (mc) => {
        const al = await mc.getAlbum(id);
        let h = al.header; try { if (!h && al.page && al.page.header) h = al.page.header.item(); } catch { /* no header */ }
        h = h || {};
        const title = text(h.title), subtitle = text(h.subtitle), strap = text(h.strapline_text_one);
        const sruns = (h.strapline_text_one && h.strapline_text_one.runs) || [];
        const artist = clean((h.author && h.author.name) || strap, 80);
        const artistId = firstId(h.author ? [h.author] : [], ARTIST_ID) || firstId(sruns.map((r) => ({ channel_id: r.endpoint && r.endpoint.payload && r.endpoint.payload.browseId })), ARTIST_ID);
        const year = clean(h.year || (/\b(19|20)\d{2}\b/.exec(subtitle) || [])[0], 4);
        const art = pictureOf(h.thumbnails || h.thumbnail);
        const fb = { artist, artistId, album: title, albumId: id, art };
        const tracks = uniq(Array.from(al.contents || []).map((x) => trackOf(x, fb)).filter(Boolean), 'id');
        if (!title && !tracks.length) throw oops('none');
        return { id, title, artist, artistId, year, art, kind: /\b(single|ep)\b/i.test(subtitle) ? (/\bep\b/i.test(subtitle) ? 'ep' : 'single') : 'album', tracks };
      });
      reply.header('Cache-Control', 'private, max-age=600'); return v;
    } catch (e) { return fail(reply, e); }
  });

  /* ---- an artist ---- */
  app.get('/api/music/catalog/yt/artist', async (req, reply) => {
    const id = String((req.query && req.query.id) || '');
    if (!ARTIST_ID.test(id)) return reply.code(400).send({ error: 'That is not an artist id.', code: 'bad_id' });
    if (!check(req, reply)) return;
    try {
      const v = await run('r|' + id, 1_800_000, async (mc) => {
        const { YTNodes } = await load();
        const ar = await mc.getArtist(id), h = ar.header || {};
        const name = text(h.title || (h.header && h.header.title)), about = clean(text(h.description), 600);
        const art = pictureOf(h.thumbnail || h.foreground_thumbnail);
        const fb = { artist: name, artistId: id };
        let songs = []; const albums = [], singles = [], related = [];
        for (const sec of Array.from(ar.sections || [])) {
          if (sec instanceof YTNodes.MusicShelf) {
            if (!songs.length) songs = Array.from(sec.contents || []).map((x) => trackOf(x, fb)).filter(Boolean);
          } else if (sec instanceof YTNodes.MusicCarouselShelf) {
            const head = text(sec.header && sec.header.title).toLowerCase(), items = Array.from(sec.contents || []);
            if (/^albums?$/.test(head)) albums.push(...items.map(albumOf).filter(Boolean));
            else if (/singles|\bep\b/.test(head)) singles.push(...items.map(albumOf).filter(Boolean));
            else if (/fans might also like|similar artists|related/.test(head)) related.push(...items.map(artistOf).filter(Boolean));
          }
        }
        try {                                                    /* the whole list of top songs, when YouTube Music offers it */
          const all = await ar.getAllSongs();
          const more = Array.from((all && all.contents) || []).map((x) => trackOf(x, fb)).filter(Boolean);
          if (more.length > songs.length) songs = more;
        } catch { /* the five on the page are fine */ }
        if (!name && !songs.length && !albums.length) throw oops('none');
        return { id, name, art, about, songs: oneOfEach(uniq(songs, 'id'), '', 3600).slice(0, 50), albums: uniq(albums, 'id'), singles: uniq(singles, 'id'), related: uniq(related, 'id').slice(0, 12) };
      });
      reply.header('Cache-Control', 'private, max-age=600'); return v;
    } catch (e) { return fail(reply, e); }
  });

  return {
    async status() { try { await load(); return true; } catch { return false; } },
    /* for the "Check music" button: one real song search, with the reason when it fails */
    async songs(q, limit = 3) { return run('check|' + q + '|' + Date.now(), 1000, (mc) => searchOne(mc, q, 'songs', limit)); },
    /* every copy of the songs a search finds (the original AND any clean copy, each with its explicit flag), for picking the right one by name */
    async copies(q, limit = 12) { return run('c|' + limit + '|' + q.toLowerCase(), 600_000, (mc) => searchOne(mc, q, 'songs', limit, true)); }
  };
}
