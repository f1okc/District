/*
  District's front door: one small Cloudflare Worker that copies of District talk to for the hosted AI.

  It passes each chat on to the three AI Workers over private "service bindings", so a copy never learns where those
  are. It also means they can be switched off the public internet: only this Worker can still reach them.
  It keeps the shared daily count, and the number of people who use District on all sites together.
  Nothing in this file is secret, and it holds no addresses.

  Against abuse: there is a daily total that can never be passed, and each outside site or program only gets a part of
  it. Your own site can be let through that smaller limit with a secret key (MY_SITE_KEY here, AI_FRONT_KEY in .env).

  Set it up in the Cloudflare dashboard (GUIDE.md has the steps):
    Service bindings   GROQ, CLOUDFLARE, NVIDIA       your three AI Workers
    D1 database        DB                             a new, empty database, for the counts
    Variables          DAILY_LIMIT (optional)         chats a day for everyone together; 5000 if not set, 0 = no limit
                       SITE_LIMIT (optional)          chats a day for one outside site; 750 if not set, 0 = no limit
                       MY_SITE_KEY (optional, Secret)  a long made-up password that only your own site knows
                       WORKER_KEY (optional, Secret)  sent to the AI Workers as "Authorization: Bearer ..."

  Open the front door's address in a browser to see which of these are in place.
*/
const AI = {
  groq: { label: 'Groq', binding: 'GROQ', path: '/chat' },
  cloudflare: { label: 'Cloudflare', binding: 'CLOUDFLARE', path: '/' },
  nvidia: { label: 'NVIDIA', binding: 'NVIDIA', path: '/chat/completions', stream: true }
};
const MAX_MESSAGES = 60, MAX_CHARS = 40_000, MAX_BODY = 6 * 1024 * 1024;

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const fail = (status, message, code, headers) => json({ error: code ? { message, code } : { message } }, status, headers);
/* never pass on anything that looks like a Worker's address */
const scrub = (text) => String(text || '').replace(/https?:\/\/[^\s"'<>]*workers\.dev[^\s"'<>]*/gi, '').replace(/[\w.-]+\.workers\.dev/gi, '').trim().slice(0, 300);
const headersFor = (env) => ({
  'content-type': 'application/json', 'user-agent': 'District', accept: 'application/json, text/event-stream',
  ...(env.WORKER_KEY ? { authorization: 'Bearer ' + env.WORKER_KEY } : {})
});
/* the host name is never used: a service binding goes straight to its Worker, and only the path matters */
const ask = (env, p, path, init) => env[p.binding].fetch('https://ai' + path, { headers: headersFor(env), ...init });

/* ---------- the daily counts (a day is a UTC day) ---------- */
const number = (v, otherwise) => { const n = String(v ?? '').trim() === '' ? NaN : Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : otherwise; };
const dailyLimit = (env) => number(env.DAILY_LIMIT, 5000), siteLimit = (env) => number(env.SITE_LIMIT, 750);
const isOwner = (request, env) => !!env.MY_SITE_KEY && request.headers.get('x-district-key') === env.MY_SITE_KEY;
const today = () => new Date().toISOString().slice(0, 10);
const nextReset = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
let table = null;
/* one row per day for everyone (who = ''), and one per day for each outside caller */
const ready = (env) => table || (table = env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_use (day TEXT, who TEXT, used INTEGER NOT NULL, PRIMARY KEY (day, who))').run()
  .catch((e) => { table = null; throw e; }));
/* counts one chat in a single step, so two at once can't both take the last place; null when that count is full */
const bump = (env, day, who, limit) => env.DB.prepare('INSERT INTO ai_use (day, who, used) VALUES (?1, ?2, 1) ON CONFLICT (day, who) DO UPDATE SET used = used + 1 WHERE ?3 = 0 OR used < ?3 RETURNING used')
  .bind(day, who, limit).first();
const lower = (env, day, who) => env.DB.prepare('UPDATE ai_use SET used = used - 1 WHERE day = ?1 AND who = ?2 AND used > 0').bind(day, who).run();

/* Who is calling: Cloudflare sets this header itself, so a caller can't fake it. Only a scrambled form is stored.
   One home or server often has a whole block of IPv6 addresses, so those count as one caller. */
async function callerOf(request, day) {
  let ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (ip.includes(':')) {
    const [head, tail = ''] = ip.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
    ip = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':');
  }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day + ' ' + ip));
  return [...new Uint8Array(hash).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function usage(env) {
  await ready(env);
  const row = await env.DB.prepare("SELECT used FROM ai_use WHERE day = ?1 AND who = ''").bind(today()).first();
  return { used: row ? row.used : 0, limit: dailyLimit(env), resetsAt: new Date(nextReset()).toISOString() };
}

function usedUp(code, what) {
  const seconds = Math.ceil((nextReset() - Date.now()) / 1000), hours = Math.ceil(seconds / 3600);
  return fail(429, `${what} It resets in ${hours > 1 ? 'about ' + hours + ' hours' : 'under an hour'}. On-device models and your own AI sources still work.`, code, { 'retry-after': String(seconds) });
}

/* ---------- how many people use District, on every site together ----------
   A browser says hello once, the first time. Nothing about the person is sent or kept: a number goes up. */
const NEW_PER_CALLER = 1000, NEW_PER_DAY = 10_000;   // new people counted in one day: from one outside site, and in all
let counts = null;
const readyCounts = (env) => counts || (counts = env.DB.prepare('CREATE TABLE IF NOT EXISTS district_count (name TEXT PRIMARY KEY, n INTEGER NOT NULL)').run()
  .catch((e) => { counts = null; throw e; }));
const add = (env, name, limit) => env.DB.prepare('INSERT INTO district_count (name, n) VALUES (?1, 1) ON CONFLICT (name) DO UPDATE SET n = n + 1 WHERE ?2 = 0 OR n < ?2 RETURNING n')
  .bind(name, limit).first();
async function users(env) {
  await readyCounts(env);
  const row = await env.DB.prepare("SELECT n FROM district_count WHERE name = 'users'").first();
  return row ? row.n : 0;
}
async function hello(request, env) {
  if (!/^application\/json/i.test(request.headers.get('content-type') || '')) return fail(415, 'Send JSON.');
  await readyCounts(env);
  const day = today();
  if (!isOwner(request, env) && !(await add(env, `new:${day}:${await callerOf(request, day)}`, NEW_PER_CALLER))) return json({ users: await users(env), counted: false });
  const fresh = await add(env, `new:${day}`, NEW_PER_DAY);
  if (!fresh) return json({ users: await users(env), counted: false });
  if (fresh.n === 1) await env.DB.prepare("DELETE FROM district_count WHERE name >= 'new:' AND name < 'new:' || ?1").bind(day).run();   // old days are not kept
  const total = await add(env, 'users', 0);
  return json({ users: total.n, counted: true });
}

/* ---------- the routes ---------- */
const lists = new Map();
async function setupCheck(env) {
  const out = {};
  for (const [name, p] of Object.entries(AI)) {
    if (!env[p.binding]) { out[name] = 'not connected: add a service binding named ' + p.binding; continue; }
    try { const r = await ask(env, p, '/models'); out[name] = r.ok ? 'ok' : 'connected, but it answered ' + r.status; }
    catch { out[name] = 'connected, but it did not answer'; }
  }
  try { await usage(env); out.database = 'ok'; } catch { out.database = 'not connected: add a D1 database binding named DB'; }
  out.limits = `${siteLimit(env)} a day for each outside site or person, ${dailyLimit(env)} a day in total`;
  return json({ district: 'front door', ...out });
}

async function chat(request, env, p) {
  /* asking for JSON also means a web page on another site cannot call this from a visitor's browser */
  if (!/^application\/json/i.test(request.headers.get('content-type') || '')) return fail(415, 'Send JSON.');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fail(413, 'That chat is too long. Start a new one.');
  let input; try { input = await request.json(); } catch { return fail(400, 'Bad request.'); }
  const { model, messages } = input || {};
  if (typeof model !== 'string' || !/^[\w./:@+-]{1,120}$/.test(model)) return fail(400, 'Bad model name.');
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return fail(400, 'Bad message list.');
  let chars = 0, images = 0;
  const clean = [];
  for (const m of messages) {
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) return fail(400, 'Bad message.');
    if (typeof m.content === 'string') { chars += m.content.length; clean.push({ role: m.role, content: m.content }); continue; }
    if (m.role !== 'user' || !Array.isArray(m.content) || !m.content.length || m.content.length > 8) return fail(400, 'Bad message.');
    const parts = [];
    for (const c of m.content) {
      if (c && c.type === 'text' && typeof c.text === 'string') { chars += c.text.length; parts.push({ type: 'text', text: c.text }); }
      else if (c && c.type === 'image_url' && c.image_url && typeof c.image_url.url === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(c.image_url.url) && c.image_url.url.length <= 1_500_000) {
        if (++images > 4) return fail(400, 'You can send up to 4 pictures at a time.');
        parts.push({ type: 'image_url', image_url: { url: c.image_url.url } });
      } else return fail(400, 'Bad message.');
    }
    clean.push({ role: m.role, content: parts });
  }
  if (chars > MAX_CHARS) return fail(413, 'That chat is too long. Start a new one.');

  const day = today();
  await ready(env);
  const who = isOwner(request, env) ? '' : await callerOf(request, day);
  if (who && !(await bump(env, day, who, siteLimit(env)))) return usedUp('site_limit', 'This site has used its share of District’s shared AI for today.');
  const total = await bump(env, day, '', dailyLimit(env));
  if (!total) {
    if (who) await lower(env, day, who);
    return usedUp('daily_limit', 'District’s shared AI is used up for today.');
  }
  if (total.used === 1) await env.DB.prepare('DELETE FROM ai_use WHERE day < ?1').bind(day).run();   // old days are not kept
  const giveBack = async () => { await lower(env, day, ''); if (who) await lower(env, day, who); };
  const body = p.stream ? { model, messages: clean, stream: true, temperature: 0.7, max_tokens: 2048 } : { model, messages: clean };
  let answer, text = '', data = null;
  try {
    answer = await ask(env, p, p.path, { method: 'POST', body: JSON.stringify(body) });
    if (answer.ok && answer.body && /event-stream/i.test(answer.headers.get('content-type') || '')) {
      return new Response(answer.body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform' } });
    }
    text = await answer.text();
    data = JSON.parse(text);
  } catch { /* handled below */ }
  if (answer && answer.ok && data) return json(data);
  await giveBack();   // no answer, so it doesn't count
  if (!answer) return fail(502, `${p.label} did not answer. Try again in a moment.`);
  if (answer.ok) return fail(502, `${p.label} sent a broken answer.`);
  const said = data && (typeof data.error === 'string' ? data.error : data.error && data.error.message || data.message);
  return fail(answer.status === 429 ? 429 : answer.status === 404 ? 404 : 502, scrub(said) || `${p.label} said no (${answer.status}).`);
}

export default {
  async fetch(request, env) {
    const [, first = '', second = ''] = new URL(request.url).pathname.split('/');
    try {
      if (request.method === 'GET' && !first) return await setupCheck(env);
      if (request.method === 'GET' && first === 'usage') return json(await usage(env));
      if (first === 'users' && request.method === 'GET') return json({ users: await users(env) });
      if (first === 'users' && request.method === 'POST') return await hello(request, env);
      const p = Object.hasOwn(AI, first) ? AI[first] : null;
      if (!p) return fail(404, 'Not found.');
      if (!env[p.binding]) return fail(404, 'That AI service is not set up.');
      if (request.method === 'GET' && second === 'models') {
        /* kept for ten minutes, so asking for the list over and over does not reach the AI Worker each time */
        const kept = lists.get(first);
        if (kept && Date.now() - kept.at < 10 * 60_000) return json(kept.list);
        const r = await ask(env, p, '/models');
        if (!r.ok) return fail(502, `${p.label} could not list its models.`);
        const list = await r.json();
        lists.set(first, { at: Date.now(), list });
        return json(list);
      }
      if (request.method === 'POST' && second === 'chat') return await chat(request, env, p);
      return fail(404, 'Not found.');
    } catch {
      return fail(500, 'The front door ran into a problem. Open its address in a browser to check the setup.');
    }
  }
};
