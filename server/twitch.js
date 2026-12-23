/*
  Twitch: the stream lists, search and channel details behind District's Twitch page, from Twitch's own API (Helix).

    GET /api/twitch/status                        -> { ready, reason }     reason: nokey | badkey | offline
    GET /api/twitch/streams?game=&lang=&after=    -> { streams, after }    most watched first
    GET /api/twitch/categories?after=             -> { categories, after }
    GET /api/twitch/search?q=                     -> { channels, categories }
    GET /api/twitch/channel?login=                -> { channel, stream, last, videos }
    GET /api/twitch/live?logins=a,b,c             -> { streams, users }    for the Following list

  The key. Whoever runs District registers a free app with Twitch and puts TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET
  in .env ("npm run twitch:setup" does that). Both stay on this server: the browser gets the lists, never the secret
  or the token. The video itself does not pass through here: the browser plays it in Twitch's own embedded player.
*/
const AUTH = 'https://id.twitch.tv/oauth2/token';
const API = 'https://api.twitch.tv/helix';

const LOGIN = /^[a-z0-9_]{1,25}$/i;
const DIGITS = /^\d{1,12}$/;
const CURSOR = /^[\w+/=-]{1,600}$/;
const LANG = /^(?:[a-z]{2}|other)$/;

const fail = (code, message) => Object.assign(new Error(message || code), { code });
/* a value from the address bar: nothing, or something that looks right */
const opt = (value, rx) => {
  const s = typeof value === 'string' ? value : '';
  if (s && !rx.test(s)) throw fail('input');
  return s;
};

const asStream = (s) => ({
  userId: s.user_id, login: s.user_login, name: s.user_name, title: s.title || '', game: s.game_name || '',
  gameId: s.game_id || '', viewers: s.viewer_count || 0, started: s.started_at || '', thumb: s.thumbnail_url || ''
});
// search results come with a tiny picture size written into the address; put the size blanks back so the page can ask for a sharp one
const asCategory = (c) => ({ id: c.id, name: c.name, art: String(c.box_art_url || '').replace(/-\d+x\d+(\.\w+)$/, '-{width}x{height}$1') });
const asVideo = (v) => ({ id: v.id, title: v.title || '', thumb: v.thumbnail_url || '', views: v.view_count || 0, when: v.created_at || '', duration: v.duration || '' });

export function registerTwitch(app, { env, guard, breakers, fetcher = fetch, now = Date.now } = {}) {
  const id = env('TWITCH_CLIENT_ID');
  const secret = env('TWITCH_CLIENT_SECRET');
  const configured = Boolean(id && secret);
  const LIMIT = { per: 10 * 60_000, max: Number(env('TWITCH_RATE_LIMIT')) || 600 };   // requests per visitor per 10 minutes

  let token = '', until = 0, pending = null, refused = 0;
  const cache = new Map();    // what was asked -> { at, data }, so many visitors don't mean many calls to Twitch
  const people = new Map();   // 'id:123' or 'login:name' -> { at, user }
  const hits = new Map();     // visitor -> { since, n }

  const limited = (ip) => {
    const t = now();
    let h = hits.get(ip);
    if (!h || t - h.since > LIMIT.per) { h = { since: t, n: 0 }; hits.set(ip, h); }
    if (hits.size > 10_000) hits.delete(hits.keys().next().value);
    return ++h.n > LIMIT.max;
  };

  async function newToken() {
    const r = await fetcher(AUTH, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }).toString(),
      signal: AbortSignal.timeout(8000)
    });
    if (r.status === 400 || r.status === 401 || r.status === 403) { refused = now(); throw fail('badkey'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw fail('offline', 'Twitch gave no token (' + r.status + ')');
    token = j.access_token;
    until = now() + Math.max(120, Number(j.expires_in) || 3600) * 1000 - 60_000;
    refused = 0;
    return token;
  }

  function getToken() {
    if (token && now() < until) return Promise.resolve(token);
    if (refused && now() - refused < 60_000) return Promise.reject(fail('badkey'));
    if (!pending) pending = newToken().finally(() => { pending = null; });
    return pending;
  }

  async function helix(path, params, retry = true) {
    const url = new URL(API + path);
    for (const [k, v] of params) if (v !== undefined && v !== '') url.searchParams.append(k, v);
    const bearer = await getToken();
    const r = await fetcher(url.href, { headers: { authorization: 'Bearer ' + bearer, 'client-id': id }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401) {
      if (retry) { token = ''; return helix(path, params, false); }     // the token was withdrawn early: get another
      throw fail('badkey');
    }
    if (r.status === 429) throw fail('busy', 'Twitch says too many requests');
    if (!r.ok) throw fail('offline', 'Twitch answered ' + r.status);
    return r.json();
  }

  async function cached(key, ttl, make) {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.data;
    const data = await make();
    cache.set(key, { at: now(), data });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return data;
  }

  /* who these accounts are (their picture and name); by = 'id' or 'login' */
  async function users(by, values) {
    const out = new Map(), need = [];
    for (const v of new Set(values)) {
      const hit = people.get(by + ':' + v);
      if (hit && now() - hit.at < 3_600_000) out.set(v, hit.user); else need.push(v);
    }
    for (let i = 0; i < need.length; i += 100) {
      const j = await helix('/users', need.slice(i, i + 100).map((v) => [by, v]));
      for (const u of j.data || []) {
        const user = { id: u.id, login: u.login, name: u.display_name || u.login, avatar: u.profile_image_url || '', about: u.description || '' };
        people.set('id:' + u.id, { at: now(), user });
        people.set('login:' + u.login, { at: now(), user });
        out.set(by === 'id' ? u.id : u.login, user);
      }
    }
    while (people.size > 4000) people.delete(people.keys().next().value);
    return out;
  }

  async function withAvatars(list) {
    try {
      const who = await users('id', list.map((s) => s.userId));
      for (const s of list) s.avatar = who.get(s.userId)?.avatar || '';
    } catch { /* the pictures are extra: the list still shows without them */ }
    return list;
  }

  const route = (name, handler) => app.get('/api/twitch/' + name, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    if (guard && !guard.sameSite(req)) return reply.code(403).send({ error: 'forbidden' });
    if (!configured) return reply.code(503).send({ error: 'nokey' });
    if (limited(guard ? guard.ipOf(req) : req.ip)) return reply.code(429).send({ error: 'slow' });
    if (breakers && !breakers.allow('twitch').ok) return reply.code(503).send({ error: 'offline' });
    try {
      const data = await handler(req.query || {});
      breakers?.ok('twitch');
      return data;
    } catch (e) {
      if (e.code === 'input') return reply.code(400).send({ error: 'input' });
      if (e.code === 'missing') { breakers?.ok('twitch'); return reply.code(404).send({ error: 'missing' }); }
      if (e.code === 'badkey') return reply.code(503).send({ error: 'badkey' });
      breakers?.bad('twitch', e.message, { long: e.code !== 'offline' && e.code !== 'busy' });
      return reply.code(502).send({ error: e.code === 'busy' ? 'slow' : 'offline' });
    }
  });

  app.get('/api/twitch/status', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    if (!configured) return { ready: false, reason: 'nokey' };
    try { await getToken(); return { ready: true, reason: '' }; }
    catch (e) { return { ready: false, reason: e.code === 'badkey' ? 'badkey' : 'offline' }; }
  });

  route('streams', (q) => {
    const game = opt(q.game, DIGITS), lang = opt(q.lang, LANG), after = opt(q.after, CURSOR);
    return cached(`streams:${game}:${lang}:${after}`, 60_000, async () => {
      const j = await helix('/streams', [['first', '24'], ['game_id', game], ['language', lang], ['after', after]]);
      return { streams: await withAvatars((j.data || []).map(asStream)), after: j.pagination?.cursor || '' };
    });
  });

  route('categories', (q) => {
    const after = opt(q.after, CURSOR);
    return cached(`categories:${after}`, 300_000, async () => {
      const j = await helix('/games/top', [['first', '30'], ['after', after]]);
      return { categories: (j.data || []).map(asCategory), after: j.pagination?.cursor || '' };
    });
  });

  route('search', (q) => {
    const text = String(q.q || '').trim().slice(0, 100);
    if (!text) throw fail('input');
    return cached('search:' + text.toLowerCase(), 60_000, async () => {
      const [ch, cat] = await Promise.all([
        helix('/search/channels', [['query', text], ['first', '24']]),
        helix('/search/categories', [['query', text], ['first', '12']])
      ]);
      return {
        channels: (ch.data || []).map((c) => ({ login: c.broadcaster_login, name: c.display_name, avatar: c.thumbnail_url || '', live: !!c.is_live, game: c.game_name || '', title: c.title || '' })),
        categories: (cat.data || []).map(asCategory)
      };
    });
  });

  route('channel', (q) => {
    const login = opt(q.login, LOGIN).toLowerCase();
    if (!login) throw fail('input');
    return cached('channel:' + login, 60_000, async () => {
      const channel = (await users('login', [login])).get(login);
      if (!channel) throw fail('missing');
      const [live, videos] = await Promise.all([
        helix('/streams', [['user_login', login]]),
        helix('/videos', [['user_id', channel.id], ['type', 'archive'], ['first', '12']])
      ]);
      const stream = (live.data || [])[0] ? { ...asStream(live.data[0]), avatar: channel.avatar } : null;
      let last = null;
      if (!stream) {
        const info = ((await helix('/channels', [['broadcaster_id', channel.id]])).data || [])[0];
        if (info) last = { title: info.title || '', game: info.game_name || '', gameId: info.game_id || '' };
      }
      return { channel, stream, last, videos: (videos.data || []).map(asVideo) };
    });
  });

  route('live', (q) => {
    const logins = String(q.logins || '').toLowerCase().split(',').filter((l) => LOGIN.test(l)).slice(0, 100).sort();
    if (!logins.length) return { streams: [], users: [] };
    return cached('live:' + logins.join(','), 60_000, async () => {
      const [live, who] = await Promise.all([
        helix('/streams', [['first', '100'], ...logins.map((l) => ['user_login', l])]),
        users('login', logins)
      ]);
      const streams = (live.data || []).map(asStream);
      for (const s of streams) s.avatar = who.get(s.login)?.avatar || '';
      return { streams, users: [...who.values()].map((u) => ({ login: u.login, name: u.name, avatar: u.avatar })) };
    });
  });

  return { configured };
}
