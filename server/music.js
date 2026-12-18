/*
  Free music sources: Audius, Jamendo and the Internet Archive.

  These are services that let people stream music legally, so there is nothing to rip or download.
  The server only looks tracks up. The audio itself plays straight from the source into the visitor's browser.

    GET /api/music/search?src=audius|jamendo|archive&q=...   -> { tracks: [...] }
    GET /api/music/featured?src=...                          -> { tracks: [...] }   (a few popular tracks)
    GET /api/music/resolve?src=...&id=...                    -> { url }             (the address of the audio)

  A track looks like { title, artist, album, art, dur, free: { s: 'audius', id: '123' } }.
  The page asks /resolve right before playing, so saved playlists keep working if a source changes servers.
*/

const SOURCES = ['audius', 'jamendo', 'archive'];
const APP_NAME = 'District';
const UA = 'District/1.0 (+https://github.com)';

const AUDIUS_DISCOVERY = process.env.AUDIUS_DISCOVERY_URL || 'https://api.audius.co';
const JAMENDO_API = (process.env.JAMENDO_API_URL || 'https://api.jamendo.com/v3.0').replace(/\/+$/, '');
const ARCHIVE = (process.env.ARCHIVE_URL || 'https://archive.org').replace(/\/+$/, '');

/* A tiny cache so repeat searches don't hit the sources again. */
const cache = new Map();
function remember(key, ms, make) {
  const hit = cache.get(key);
  if (hit && hit.at > Date.now()) return hit.p;
  const p = make();
  cache.set(key, { at: Date.now() + ms, p });
  p.catch(() => cache.delete(key));
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return p;
}

async function getJSON(url, ms = 8000) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(ms), redirect: 'follow' });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return r.json();
}

const clip = (s, n) => String(s || '').slice(0, n);
const num = (n) => (Number.isFinite(+n) ? +n : 0);

/* ---------- Audius ---------- */
async function audiusHost() {
  const override = (process.env.AUDIUS_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const list = override.length ? override : await remember('audius:hosts', 10 * 60_000, async () => (await getJSON(AUDIUS_DISCOVERY)).data || []);
  if (!list.length) throw new Error('Audius gave no servers');
  // Try them in order until one answers a quick health check.
  for (const h of list.slice(0, 5)) {
    try { const r = await fetch(h.replace(/\/+$/, '') + '/health_check', { signal: AbortSignal.timeout(2500) }); if (r.ok) return h.replace(/\/+$/, ''); } catch { /* next */ }
  }
  return list[0].replace(/\/+$/, '');
}
const audiusTrack = (t) => ({
  title: clip(t.title, 200),
  artist: clip(t.user && t.user.name, 120),
  album: '',
  art: (t.artwork && (t.artwork['480x480'] || t.artwork['1000x1000'] || t.artwork['150x150'])) || '',
  dur: num(t.duration),
  free: { s: 'audius', id: String(t.id) }
});
const audiusOk = (t) => t && t.id && t.is_streamable !== false && !(t.access && t.access.stream === false);
async function audiusSearch(q) {
  const host = await audiusHost();
  const j = await getJSON(`${host}/v1/tracks/search?query=${encodeURIComponent(q)}&limit=30&app_name=${APP_NAME}`);
  return (j.data || []).filter(audiusOk).map(audiusTrack);
}
async function audiusFeatured() {
  const host = await audiusHost();
  const j = await getJSON(`${host}/v1/tracks/trending?limit=24&app_name=${APP_NAME}`);
  return (j.data || []).filter(audiusOk).map(audiusTrack);
}
async function audiusResolve(id) {
  const host = await audiusHost();
  return `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${APP_NAME}`;
}

/* ---------- Jamendo (needs a free client id in .env) ---------- */
function jamendoKey(env) {
  const k = env('JAMENDO_CLIENT_ID');
  if (!k) { const e = new Error('Jamendo needs a free key. Add JAMENDO_CLIENT_ID to your .env file (see the guide).'); e.status = 501; throw e; }
  return k;
}
const jamendoTrack = (t) => ({
  title: clip(t.name, 200),
  artist: clip(t.artist_name, 120),
  album: clip(t.album_name, 120),
  art: t.image || t.album_image || '',
  dur: num(t.duration),
  free: { s: 'jamendo', id: String(t.id) }
});
async function jamendoList(env, extra) {
  const key = jamendoKey(env);
  const url = `${JAMENDO_API}/tracks/?client_id=${encodeURIComponent(key)}&format=json&limit=30&audioformat=mp32&imagesize=300&${extra}`;
  const j = await getJSON(url);
  return (j.results || []).filter((t) => t.id).map(jamendoTrack);
}
const jamendoSearch = (env, q) => jamendoList(env, `search=${encodeURIComponent(q)}`);
const jamendoFeatured = (env) => jamendoList(env, 'order=popularity_week');
async function jamendoResolve(env, id) {
  const key = jamendoKey(env);
  const j = await getJSON(`${JAMENDO_API}/tracks/?client_id=${encodeURIComponent(key)}&format=json&id=${encodeURIComponent(id)}&audioformat=mp32`);
  const t = (j.results || [])[0];
  if (!t || !t.audio) throw new Error('Jamendo has no audio for that track');
  return t.audio;
}

/* ---------- Internet Archive ---------- */
const ARCHIVE_SCOPE = 'mediatype:audio AND (collection:opensource_audio OR collection:netlabels OR collection:etree OR collection:audio_music)';
const archiveTrack = (d) => ({
  title: clip(Array.isArray(d.title) ? d.title[0] : d.title, 200) || d.identifier,
  artist: clip(Array.isArray(d.creator) ? d.creator[0] : d.creator, 120) || 'Internet Archive',
  album: '',
  art: `${ARCHIVE}/services/img/${encodeURIComponent(d.identifier)}`,
  dur: 0,
  free: { s: 'archive', id: String(d.identifier) }
});
async function archiveList(query, sort) {
  const url = `${ARCHIVE}/advancedsearch.php?q=${encodeURIComponent(query)}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&sort%5B%5D=${encodeURIComponent(sort)}&rows=30&page=1&output=json`;
  const j = await getJSON(url);
  return ((j.response && j.response.docs) || []).filter((d) => d.identifier).map(archiveTrack);
}
const archiveSearch = (q) => archiveList(`(${q.replace(/[()"\\]/g, ' ')}) AND ${ARCHIVE_SCOPE}`, 'downloads desc');
const archiveFeatured = () => archiveList(ARCHIVE_SCOPE, 'week desc');
async function archiveResolve(id) {
  const j = await getJSON(`${ARCHIVE}/metadata/${encodeURIComponent(id)}`, 10000);
  const files = (j.files || []).filter((f) => /mp3|ogg vorbis|flac|m4a|aac/i.test(f.format || '') || /\.(mp3|ogg|m4a|flac)$/i.test(f.name || ''));
  // Prefer a normal MP3 over lossless files, they start playing faster.
  const rank = (f) => (/mp3/i.test(f.format || f.name) ? 0 : /ogg/i.test(f.format || f.name) ? 1 : 2);
  files.sort((a, b) => rank(a) - rank(b));
  const f = files[0];
  if (!f) throw new Error('That Internet Archive item has no playable audio');
  // The plain download address redirects to whichever server holds the file.
  return `${ARCHIVE}/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`;
}

export function registerMusic(app, { env }) {
  const bad = (reply, code, error) => reply.code(code).send({ error });
  const check = (src, reply) => (SOURCES.includes(src) ? true : (bad(reply, 400, 'Unknown music source.'), false));
  const fail = (reply, e) => bad(reply, e.status || 502, e.status ? e.message : 'That music source did not answer. Try again in a moment.');

  app.get('/api/music/search', async (req, reply) => {
    const { src = '', q = '' } = req.query || {};
    if (!check(src, reply)) return;
    const term = clip(q, 120).trim();
    if (!term) return { tracks: [] };
    try {
      const tracks = await remember(`s:${src}:${term.toLowerCase()}`, 5 * 60_000, () =>
        src === 'audius' ? audiusSearch(term) : src === 'jamendo' ? jamendoSearch(env, term) : archiveSearch(term));
      return { tracks };
    } catch (e) { return fail(reply, e); }
  });

  app.get('/api/music/featured', async (req, reply) => {
    const { src = '' } = req.query || {};
    if (!check(src, reply)) return;
    try {
      const tracks = await remember(`f:${src}`, 15 * 60_000, () =>
        src === 'audius' ? audiusFeatured() : src === 'jamendo' ? jamendoFeatured(env) : archiveFeatured());
      return { tracks };
    } catch (e) { return fail(reply, e); }
  });

  app.get('/api/music/resolve', async (req, reply) => {
    const { src = '', id = '' } = req.query || {};
    if (!check(src, reply)) return;
    if (!/^[A-Za-z0-9._-]{1,200}$/.test(id)) return bad(reply, 400, 'Bad track id.');
    try {
      const url = await remember(`r:${src}:${id}`, src === 'audius' ? 2 * 60_000 : 30 * 60_000, () =>
        src === 'audius' ? audiusResolve(id) : src === 'jamendo' ? jamendoResolve(env, id) : archiveResolve(id));
      return { url };
    } catch (e) { return fail(reply, e); }
  });
}
