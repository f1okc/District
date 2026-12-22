/*
  AI chat through District's hosted models (Cloudflare Workers), relayed by the server.

  The browser only ever talks to District itself. The addresses of the Workers live in the server's private .env file,
  so they are never sent to a browser, never shown in the page's code and never stored in the repository:

    GET  /api/ai/w/:provider/models   -> the model list of that provider
    POST /api/ai/w/:provider/chat     -> the answer ({ model, messages }), streamed when the provider streams

    GET  /api/ai/usage                -> today's shared count ({ enabled, used, limit, resetsAt, now })

  Providers: groq, cloudflare, nvidia. Each one is switched on by its address in .env (AI_WORKER_GROQ, ...).
  AI_WORKER_KEY (optional) is sent to the Workers as "Authorization: Bearer ..." so a Worker can refuse everyone else.
  A copy with no Worker addresses of its own uses the front door instead (front-door/worker.js): a public Worker that
  reaches the three privately and keeps one daily count for every copy.

  Who may use it: only pages on this site (the guard's Sec-Fetch-Site / Origin check), at most AI_RATE_LIMIT chats per
  visitor per 10 minutes and AI_PERSON_LIMIT a day, at most AI_DAILY_LIMIT chats a day for everyone together
  (usage.js), with a size limit on every chat. A Worker that keeps failing is paused for a minute (breaker.js).
  Nothing the Worker says is passed on unchecked: its address is scrubbed from every message.
*/
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createBreakers } from './breaker.js';
import { createUsage, dailyLimit } from './usage.js';
import { frontDoor, webAddress } from './front.js';

const HOSTED = {
  groq: { label: 'Groq', env: 'AI_WORKER_GROQ', path: '/chat' },
  cloudflare: { label: 'Cloudflare', env: 'AI_WORKER_CLOUDFLARE', path: '/' },
  nvidia: { label: 'NVIDIA', env: 'AI_WORKER_NVIDIA', path: '/chat/completions', stream: true }
};

const MAX_MESSAGES = 60;
const MAX_CHARS = 40_000;
const MAX_REPLY = 4 * 1024 * 1024;     // a non-streamed answer or model list is never bigger than this
const LIMIT = { per: 10 * 60_000, max: Number(process.env.AI_RATE_LIMIT || 40) }; // chats per visitor per 10 minutes

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < LIMIT.per);
  if (list.length >= LIMIT.max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return false;
}

export function registerAI(app, { env, breakers, guard, usageFile }) {
  const door = frontDoor(env), front = door.url;
  /* where a provider's requests go: this District's own Worker when .env has one, else the front door, else nowhere */
  const sourceOf = (k) => {
    const p = HOSTED[k]; if (!p) return null;
    const own = webAddress(env(p.env));
    if (own) return { base: own, chat: own + p.path, stream: p.stream, own: true };
    return front ? { base: `${front}/${k}`, chat: `${front}/${k}/chat`, own: false } : null;
  };
  const headersFor = (src) => {
    if (!src || !src.own) return door.headers();
    const key = env('AI_WORKER_KEY');   // for your own Workers only
    return { 'content-type': 'application/json', 'user-agent': 'District', accept: 'application/json, text/event-stream', ...(key ? { authorization: `Bearer ${key}` } : {}) };
  };
  /* take the Worker's address (and anything that looks like a Worker address) out of a message before it reaches a browser */
  const scrub = (text, base) => {
    let t = String(text || '');
    if (base) t = t.split(base).join('').split(new URL(base).host).join('');
    return t.replace(/https?:\/\/[^\s"'<>]*workers\.dev[^\s"'<>]*/gi, '').replace(/[\w.-]+\.workers\.dev/gi, '').trim().slice(0, 300);
  };
  const send = (reply, status, message, retryIn, code) => {
    if (retryIn) reply.header('retry-after', String(Math.ceil(retryIn / 1000)));
    return reply.code(status).type('application/json; charset=utf-8').send({ error: code ? { message, code } : { message } });
  };

  const usage = createUsage({ file: usageFile || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'ai-usage.json'), limit: dailyLimit(env('AI_DAILY_LIMIT')) });
  const usedUp = (reply, what = 'District’s shared AI is used up for today.', code = 'daily_limit') => {
    const ms = usage.resetsIn(), hours = Math.ceil(ms / 3600_000);
    return send(reply, 429, `${what} It resets in ${hours > 1 ? 'about ' + hours + ' hours' : 'under an hour'}. On-device models and your own AI sources still work.`, ms, code);
  };

  /* what one visitor (one network address) may send in a day; kept in memory */
  const personLimit = dailyLimit(env('AI_PERSON_LIMIT'), 750);
  let peopleDay = '', people = new Map();
  const personTake = (ip) => {
    const day = new Date().toISOString().slice(0, 10);
    if (day !== peopleDay) { peopleDay = day; people = new Map(); }
    const n = people.get(ip) || 0;
    if (personLimit && n >= personLimit) return null;
    people.set(ip, n + 1);
    if (people.size > 20_000) people.delete(people.keys().next().value);
    return () => { if (peopleDay === day && people.get(ip) > 0) people.set(ip, people.get(ip) - 1); };
  };
  /* the count shown on the AI page: the front door's when this District uses it, else its own */
  let shared = { at: 0, view: null };
  app.get('/api/ai/usage', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const sources = Object.keys(HOSTED).map(sourceOf).filter(Boolean);
    if (!sources.some((s) => !s.own)) return reply.send({ enabled: sources.length > 0, ...usage.view() });
    if (Date.now() - shared.at > 10_000) {
      let view = null;
      try {
        const r = await fetch(`${front}/usage`, { headers: headersFor(), signal: AbortSignal.timeout(6000) });
        const j = await r.json();
        if (r.ok && Number.isFinite(j.used) && Number.isFinite(j.limit)) view = { used: j.used, limit: j.limit, resetsAt: String(j.resetsAt) };
      } catch { /* no count to show */ }
      shared = { at: Date.now(), view };
    }
    return reply.send(shared.view ? { enabled: true, ...shared.view, now: new Date().toISOString() } : { enabled: false });
  });

  /* A Worker that keeps failing is paused for a minute (five when it can't be reached or turns District away). */
  const br = breakers || createBreakers();
  const BR = (k) => 'ai:' + k;
  for (const [k, p] of Object.entries(HOSTED)) br.config(BR(k), { label: p.label });
  const pausedMessage = (p, retryIn) => `${p.label} has been failing, so District is giving it a rest. Try again in about ${Math.max(5, Math.ceil(retryIn / 5000) * 5)} seconds.`;

  /* the same checks for every route: a page on this site, a provider that is set up */
  const gate = (req, reply) => {
    if (guard && !guard.sameSite(req)) { if (guard.noteOrigin) guard.noteOrigin(); send(reply, 403, 'The AI only works from District’s own pages.'); return null; }
    const src = sourceOf(req.params.provider);
    if (!src) { send(reply, 404, 'That AI service is not set up on this server.'); return null; }
    return { p: HOSTED[req.params.provider], src };
  };
  const failed = (k, message, long) => br.bad(BR(k), message, { long });

  const modelCache = new Map();
  app.get('/api/ai/w/:provider/models', async (req, reply) => {
    const got = gate(req, reply); if (!got) return reply;
    const { p, src } = got, k = req.params.provider;
    const hit = modelCache.get(k);
    if (hit && Date.now() - hit.at < 10 * 60_000) return reply.header('cache-control', 'no-store').type('application/json').send(hit.body);
    const g = br.allow(BR(k));
    if (!g.ok) return send(reply, 503, pausedMessage(p, g.retryIn), g.retryIn);
    try {
      const r = await fetch(`${src.base}/models`, { headers: headersFor(src), signal: AbortSignal.timeout(9000) });
      if (!r.ok) { failed(k, `${p.label} answered ${r.status}`, r.status === 401 || r.status === 403); return send(reply, 502, `${p.label} could not list its models.`); }
      const text = await r.text();
      if (text.length > MAX_REPLY) throw new Error('too big');
      const body = JSON.stringify(JSON.parse(text));   // must be JSON; sent on exactly as the Worker made it
      br.ok(BR(k));
      modelCache.set(k, { at: Date.now(), body });
      return reply.header('cache-control', 'no-store').type('application/json; charset=utf-8').send(body);
    } catch {
      failed(k, `${p.label} did not answer`, true);
      return send(reply, 502, `${p.label} did not answer. Try again in a moment.`);
    }
  });

  app.post('/api/ai/w/:provider/chat', { bodyLimit: 6 * 1024 * 1024 }, async (req, reply) => {
    const got = gate(req, reply); if (!got) return reply;
    const { p, src } = got, k = req.params.provider;
    const { model, messages } = req.body || {};
    if (typeof model !== 'string' || !/^[\w./:@+-]{1,120}$/.test(model)) return send(reply, 400, 'Bad model name.');
    if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return send(reply, 400, 'Bad message list.');
    let chars = 0, images = 0;
    const clean = [];
    for (const m of messages) {
      if (!m || !['system', 'user', 'assistant'].includes(m.role)) return send(reply, 400, 'Bad message.');
      if (typeof m.content === 'string') { chars += m.content.length; clean.push({ role: m.role, content: m.content }); continue; }
      /* a user message may carry pictures: a list of text parts and small image parts sent as data: addresses */
      if (m.role !== 'user' || !Array.isArray(m.content) || !m.content.length || m.content.length > 8) return send(reply, 400, 'Bad message.');
      const parts = [];
      for (const c of m.content) {
        if (c && c.type === 'text' && typeof c.text === 'string') { chars += c.text.length; parts.push({ type: 'text', text: c.text }); }
        else if (c && c.type === 'image_url' && c.image_url && typeof c.image_url.url === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(c.image_url.url) && c.image_url.url.length <= 1_500_000) {
          if (++images > 4) return send(reply, 400, 'You can send up to 4 pictures at a time.');
          parts.push({ type: 'image_url', image_url: { url: c.image_url.url } });
        } else return send(reply, 400, 'Bad message.');
      }
      clean.push({ role: m.role, content: parts });
    }
    if (chars > MAX_CHARS) return send(reply, 413, 'That chat is too long. Start a new one.');
    if (src.own && usage.full()) return usedUp(reply);
    const ip = guard ? guard.ipOf(req) : req.ip;
    if (limited(ip)) return send(reply, 429, 'You are sending messages very quickly. Wait a few minutes.', 0, 'visitor_limit');
    const g = br.allow(BR(k));
    if (!g.ok) return send(reply, 503, pausedMessage(p, g.retryIn), g.retryIn);
    /* counted now, so two requests at once can't both take the last place; given back if no answer comes.
       (The site's total for a chat sent to the front door is counted there.) */
    const personBack = personTake(ip);
    if (!personBack) { br.neutral(BR(k)); return usedUp(reply, `You’ve used today’s ${personLimit} AI messages.`, 'person_limit'); }
    const siteBack = src.own ? usage.take() : () => {};
    if (!siteBack) { br.neutral(BR(k)); personBack(); return usedUp(reply); }
    const giveBack = () => { siteBack(); personBack(); };
    if (!src.own) shared.at = 0;   // the count is about to change

    const ac = new AbortController();
    // Stop asking the Worker if the visitor closes the page or presses Stop. (Watch the response, not the request:
    // the request "closes" as soon as its body has been read.)
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) ac.abort(); });
    const body = src.stream ? { model, messages: clean, stream: true, temperature: 0.7, max_tokens: 2048 } : { model, messages: clean };
    let upstream;
    try {
      upstream = await fetch(src.chat, { method: 'POST', headers: headersFor(src), body: JSON.stringify(body), signal: AbortSignal.any([ac.signal, AbortSignal.timeout(120_000)]) });
    } catch {
      if (ac.signal.aborted) return reply.hijack();
      giveBack();
      failed(k, `${p.label} did not answer`, true);
      return send(reply, 502, `${p.label} did not answer. Try again in a moment.`);
    }
    const type = String(upstream.headers.get('content-type') || '');
    if (upstream.ok && upstream.body && /event-stream/i.test(type)) {
      br.ok(BR(k));
      reply.hijack();
      reply.raw.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      const stream = Readable.fromWeb(upstream.body);
      stream.on('error', () => reply.raw.end());
      stream.pipe(reply.raw);
      return reply;
    }
    /* an ordinary answer, or an error: read it (never more than MAX_REPLY), then pass on only what is safe */
    let text = '';
    try {
      text = await upstream.text();
      if (text.length > MAX_REPLY) throw new Error('too big');
    } catch { giveBack(); failed(k, `${p.label} sent a broken answer`); return send(reply, 502, `${p.label} sent a broken answer.`); }
    let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    if (!upstream.ok) {
      giveBack();
      const raw = json && (typeof json.error === 'string' ? json.error : json.error && json.error.message) || (json && json.message) || '';
      const message = scrub(raw, src.base) || `${p.label} said no (${upstream.status}).`;
      const full = !src.own && json && json.error && json.error.code;
      if (full === 'daily_limit' || full === 'site_limit') {   // a limit was reached: nothing is wrong with the service
        br.neutral(BR(k));
        return send(reply, 429, message, (Number(upstream.headers.get('retry-after')) || 0) * 1000, full);
      }
      const status = upstream.status === 429 ? 429 : upstream.status === 404 ? 404 : 502;
      /* a bad model name or message is the visitor's doing; busy servers, rate limits and a refused key are the Worker's */
      if (upstream.status >= 500 || upstream.status === 429) failed(k, `${p.label} answered ${upstream.status}`);
      else if (upstream.status === 401 || upstream.status === 403) failed(k, `${p.label} answered ${upstream.status}`, true);
      else br.neutral(BR(k));
      return send(reply, status, message);
    }
    if (!json) { giveBack(); failed(k, `${p.label} sent a broken answer`); return send(reply, 502, `${p.label} sent a broken answer.`); }
    br.ok(BR(k));
    return reply.type('application/json; charset=utf-8').send(JSON.stringify(json));
  });

  return { status: () => Object.fromEntries(Object.keys(HOSTED).map((k) => [k, !!sourceOf(k)])) };
}
