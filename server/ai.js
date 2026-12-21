/*
  AI chat through official, free-tier APIs: Groq, Google Gemini and OpenRouter.

  You put your own API key in the .env file (see .env.example). The key stays on the server and is never sent to the browser.

    GET  /api/ai/models   -> { models: [{ provider, id, name, owner }] }   (only providers that have a key)
    POST /api/ai/chat     -> streams the answer back ({ provider, model, messages })

  All three services speak the same "OpenAI-style" chat format, so one code path handles them.
  Note: anyone who can open your site can use your key's free quota, so there is a small per-visitor limit below.
*/
import { Readable } from 'node:stream';
import { createBreakers, UNREACHABLE } from './breaker.js';

const PROVIDERS = {
  groq: { label: 'Groq', keyEnv: 'GROQ_API_KEY', urlEnv: 'GROQ_API_URL', base: 'https://api.groq.com/openai/v1' },
  gemini: { label: 'Gemini', keyEnv: 'GEMINI_API_KEY', urlEnv: 'GEMINI_API_URL', base: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  openrouter: { label: 'OpenRouter', keyEnv: 'OPENROUTER_API_KEY', urlEnv: 'OPENROUTER_API_URL', base: 'https://openrouter.ai/api/v1' }
};

const NOT_CHAT = /whisper|tts|orpheus|playai|guard|safeguard|embed|moderation|rerank|stable-diffusion|flux|imagen|aqa|learnlm|veo|lyria/i;
const MAX_MESSAGES = 60;
const MAX_CHARS = 40_000;
const LIMIT = { per: 10 * 60_000, max: Number(process.env.AI_RATE_LIMIT || 40) }; // chats per visitor per 10 minutes

const baseOf = (p, env) => (env(p.urlEnv) || p.base).replace(/\/+$/, '');
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < LIMIT.per);
  if (list.length >= LIMIT.max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return false;
}

async function listModels(key, p, env) {
  const r = await fetch(`${baseOf(p, env)}/models`, { headers: { authorization: `Bearer ${env(p.keyEnv)}` }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`${p.label} answered ${r.status}`);
  const j = await r.json();
  const rows = Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : [];
  let out = rows.map((m) => ({ id: String(m.id || m.name || '').replace(/^models\//, ''), owner: m.owned_by || '', raw: m }))
    .filter((m) => m.id && !NOT_CHAT.test(m.id));
  if (key === 'groq') out = out.filter((m) => m.raw.active !== false);
  if (key === 'gemini') out = out.filter((m) => /^gemini-[\d.]+-(flash|pro)/.test(m.id) && !/preview|exp|thinking|8b|live/.test(m.id));
  if (key === 'openrouter') out = out.filter((m) => m.id.endsWith(':free') && (!m.raw.architecture || (m.raw.architecture.output_modalities || ['text']).includes('text'))).slice(0, 24);
  return out.map((m) => ({ provider: key, id: m.id, name: (m.raw.name && key === 'openrouter' ? String(m.raw.name).replace(/\s*\(free\)\s*$/i, '') : ''), owner: key === 'gemini' ? 'Google' : m.owner }));
}

export function registerAI(app, { env, breakers }) {
  let modelCache = { at: 0, list: null };
  /* An AI service that keeps failing is paused for a minute (five when it can't be reached or turns the key down), see breaker.js. */
  const br = breakers || createBreakers();
  const BR = (k) => 'ai:' + k;
  for (const [k, p] of Object.entries(PROVIDERS)) br.config(BR(k), { label: p.label });
  const pausedMessage = (p, retryIn) => `${p.label} has been failing, so District is giving it a rest. Try again in about ${Math.max(5, Math.ceil(retryIn / 5000) * 5)} seconds.`;

  app.get('/api/ai/models', async () => {
    if (modelCache.list && Date.now() - modelCache.at < 10 * 60_000) return { models: modelCache.list };
    const on = Object.entries(PROVIDERS).filter(([, p]) => env(p.keyEnv));
    const results = await Promise.allSettled(on.map(async ([k, p]) => {
      if (!br.allow(BR(k)).ok) throw new Error(`${p.label} is paused`);
      try { const out = await listModels(k, p, env); br.ok(BR(k)); return out; }
      catch (e) { const m = String((e && e.message) || e); const status = /answered (\d+)/.exec(m); br.bad(BR(k), m, { long: !status || status[1] === '401' || status[1] === '403' || UNREACHABLE.test(m) }); throw e; }
    }));
    const list = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    if (list.length || !on.length) modelCache = { at: Date.now(), list };
    return { models: list, providers: on.map(([k]) => k) };
  });

  app.post('/api/ai/chat', { bodyLimit: 6 * 1024 * 1024 }, async (req, reply) => {
    const { provider, model, messages } = req.body || {};
    const p = PROVIDERS[provider];
    if (!p || !env(p.keyEnv)) return reply.code(400).send({ error: { message: 'That AI service is not set up on this server.' } });
    if (typeof model !== 'string' || !/^[\w./:@-]{1,120}$/.test(model)) return reply.code(400).send({ error: { message: 'Bad model name.' } });
    if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return reply.code(400).send({ error: { message: 'Bad message list.' } });
    let chars = 0, images = 0;
    const clean = [];
    for (const m of messages) {
      if (!m || !['system', 'user', 'assistant'].includes(m.role)) return reply.code(400).send({ error: { message: 'Bad message.' } });
      if (typeof m.content === 'string') { chars += m.content.length; clean.push({ role: m.role, content: m.content }); continue; }
      /* a user message may carry pictures: a list of text parts and small image parts sent as data: addresses */
      if (m.role !== 'user' || !Array.isArray(m.content) || !m.content.length || m.content.length > 8) return reply.code(400).send({ error: { message: 'Bad message.' } });
      const parts = [];
      for (const c of m.content) {
        if (c && c.type === 'text' && typeof c.text === 'string') { chars += c.text.length; parts.push({ type: 'text', text: c.text }); }
        else if (c && c.type === 'image_url' && c.image_url && typeof c.image_url.url === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(c.image_url.url) && c.image_url.url.length <= 1_500_000) {
          if (++images > 4) return reply.code(400).send({ error: { message: 'You can send up to 4 pictures at a time.' } });
          parts.push({ type: 'image_url', image_url: { url: c.image_url.url } });
        } else return reply.code(400).send({ error: { message: 'Bad message.' } });
      }
      clean.push({ role: m.role, content: parts });
    }
    if (chars > MAX_CHARS) return reply.code(413).send({ error: { message: 'That chat is too long. Start a new one.' } });
    if (limited(req.ip)) return reply.code(429).send({ error: { message: 'You are sending messages very quickly. Wait a few minutes.' } });

    const gate = br.allow(BR(provider));
    if (!gate.ok) return reply.code(503).header('retry-after', String(Math.ceil(gate.retryIn / 1000))).send({ error: { message: pausedMessage(p, gate.retryIn) } });

    const ac = new AbortController();
    // Stop asking the AI service if the visitor closes the page or presses Stop. (Watch the response, not the request:
    // the request "closes" as soon as its body has been read.)
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) ac.abort(); });
    let upstream;
    try {
      upstream = await fetch(`${baseOf(p, env)}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env(p.keyEnv)}`, 'content-type': 'application/json', 'x-title': 'District' },
        body: JSON.stringify({ model, messages: clean, stream: true, temperature: 0.7, max_tokens: 2048 }),
        signal: AbortSignal.any([ac.signal, AbortSignal.timeout(120_000)])
      });
    } catch {
      if (ac.signal.aborted) return reply.hijack();
      br.bad(BR(provider), 'no answer', { long: true });
      return reply.code(502).send({ error: { message: `${p.label} did not answer. Try again in a moment.` } });
    }
    if (!upstream.ok || !upstream.body) {
      let message = '';
      try { const j = await upstream.json(); message = (j.error && j.error.message) || (Array.isArray(j) && j[0] && j[0].error && j[0].error.message) || ''; } catch { /* no body */ }
      const status = upstream.status === 429 ? 429 : upstream.status === 404 ? 404 : 502;
      /* a bad model name or message is the visitor's doing; busy servers, rate limits and a refused key are the service's */
      if (upstream.status >= 500 || upstream.status === 429) br.bad(BR(provider), `${upstream.status} ${message}`);
      else if (upstream.status === 401 || upstream.status === 403) br.bad(BR(provider), `${upstream.status} ${message}`, { long: true });
      else br.neutral(BR(provider));
      return reply.code(status).send({ error: { message: message || `${p.label} said no (${upstream.status}).` } });
    }
    br.ok(BR(provider));
    reply.hijack();
    reply.raw.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    const body = Readable.fromWeb(upstream.body);
    body.on('error', () => reply.raw.end());
    body.pipe(reply.raw);
  });
}
