/*
  District: the web server.

  It does five jobs:
    1. Serves the website (the files in /public).
    2. Serves the Scramjet, Ultraviolet and bare-mux files straight from node_modules.
    3. Runs the Wisp tunnel at /wisp/. Scramjet and Ultraviolet send all page traffic through it.
    4. Starts Rammerhead (the third proxy) on its own port.
    5. Answers /api/* (status, AI chat).

  License: AGPL-3.0-only (Scramjet and its transports are AGPL, so this site is too).
*/
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCompress from '@fastify/compress';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';

// Hosting services set PORT themselves. We note that before reading .env, so a PORT line in .env doesn't count as "hosted".
const HOSTED = Boolean(process.env.PORT);
dotenv.config({ quiet: true });

const require = createRequire(import.meta.url);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DISTRICT_DATA_DIR || path.join(ROOT, 'data');
const NM = (...p) => path.join(ROOT, 'node_modules', ...p);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || (HOSTED ? '0.0.0.0' : '127.0.0.1'); // on your own computer, only you can reach it
const flag = (v, d) => (v === undefined || v === '' ? d : !/^(0|false|off|no)$/i.test(String(v)));

/* ---------- Wisp tunnel settings ---------- */
logging.set_level(logging[String(process.env.WISP_LOG || 'NONE').toUpperCase()] ?? logging.NONE);
// By default the tunnel refuses to connect to private addresses (your router, other computers on the network, localhost).
// Only turn this on for testing on your own machine.
if (flag(process.env.WISP_ALLOW_PRIVATE, false)) {
  wisp.options.allow_loopback_ips = true;
  wisp.options.allow_private_ips = true;
}

/* ---------- Where the proxy files live ---------- */
const pathOf = (pkg, key) => require(pkg)[key];
const SCRAMJET_DIR = pathOf('@mercuryworkshop/scramjet/path', 'scramjetPath');
const CONTROLLER_DIR = pathOf('@mercuryworkshop/scramjet-controller/path', 'controllerPath');
const UV_DIR = pathOf('@titaniumnetwork-dev/ultraviolet', 'uvPath');
const BAREMUX_DIR = NM('@mercuryworkshop', 'bare-mux', 'dist');
const LIBCURL_DIR = NM('@mercuryworkshop', 'libcurl-transport', 'dist');
// Ultraviolet talks to its tunnel through bare-mux, which needs the older 1.x edition of the same library.
const LIBCURL_BARE_DIR = NM('libcurl-transport-bare', 'dist');

// The browser-extension engine (Sapphire) is built from its npm package. `npm install` does this; this covers a missing build.
if (!fs.existsSync(path.join(PUBLIC, 'vendor', 'sapphire.js'))) {
  try { await (await import('./scripts/build-sapphire.mjs')).buildSapphire(); } catch (e) { console.warn('  Browser extensions are off: ' + e.message); }
}

const app = Fastify({ logger: flag(process.env.LOG_REQUESTS, false) ? { level: 'info' } : false, trustProxy: true });

await app.register(fastifyCompress, { global: true, encodings: ['br', 'gzip'] });

const serve = (root, prefix, extra = {}) =>
  app.register(fastifyStatic, { root, prefix, decorateReply: false, maxAge: 0, ...extra });

/* More specific folders first. The site itself is last. */
await serve(SCRAMJET_DIR, '/scramjet/');
await serve(CONTROLLER_DIR, '/controller/');
await serve([path.join(PUBLIC, 'uv'), UV_DIR], '/uv/'); // our uv.config.js wins over the stock one
await serve(BAREMUX_DIR, '/baremux/');
await serve(LIBCURL_DIR, '/libcurl/');
await serve(LIBCURL_BARE_DIR, '/libcurl-bare/');
await app.register(fastifyStatic, { root: PUBLIC, prefix: '/', maxAge: 0 });

/* ---------- Rammerhead (own port) ---------- */
let RH_WHY = '';   // shown to the person when Rammerhead is not available
const RH_WANTED = flag(process.env.RAMMERHEAD, true);
const RH_HERE = fs.existsSync(NM('rammerhead', 'src', 'server', 'index.js'));
// Rammerhead needs two open ports on the SAME address (8080 and 8081). Hosts that give each port its own web address cannot do that.
const SINGLE_ADDRESS_HOST = process.env.CODESPACES === 'true' || !!process.env.GITPOD_WORKSPACE_ID || !!process.env.REPL_ID || !!process.env.RENDER || !!process.env.RAILWAY_ENVIRONMENT || !!process.env.FLY_APP_NAME;
const RH_ON = RH_WANTED && RH_HERE && (flag(process.env.RAMMERHEAD_FORCE, false) || !SINGLE_ADDRESS_HOST);
if (!RH_WANTED) RH_WHY = 'Rammerhead is switched off (RAMMERHEAD=off).';
else if (!RH_HERE) RH_WHY = 'Rammerhead is not installed. Run npm install again.';
else if (!RH_ON) RH_WHY = 'This host gives every port its own web address, and Rammerhead needs two ports on one address. Use Scramjet here.';
const RH_PORT = Number(process.env.RAMMERHEAD_PORT || 8080);
const RH_CROSS = Number(process.env.RAMMERHEAD_CROSS_PORT || RH_PORT + 1);
const RH_PASSWORD = process.env.RAMMERHEAD_PASSWORD || crypto.randomBytes(18).toString('hex');
let rhChild = null;
let rhUp = false;
let rhTail = [];   // the last few lines Rammerhead printed, for the error message

if (RH_ON) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  rhChild = spawn(process.execPath, [path.join(ROOT, 'server', 'rammerhead.cjs')], {
    cwd: ROOT,
    stdio: ['ignore', 'inherit', 'pipe'],
    env: { ...process.env, HOST, RAMMERHEAD_PASSWORD: RH_PASSWORD, RAMMERHEAD_PORT: String(RH_PORT), RAMMERHEAD_CROSS_PORT: String(RH_CROSS), DISTRICT_DATA_DIR: DATA_DIR }
  });
  rhChild.stderr.on('data', (d) => { process.stderr.write(d); rhTail = [...rhTail, ...String(d).split('\n').filter(Boolean)].slice(-6); });
  rhChild.on('exit', (code) => {
    rhUp = false;
    if (code) { RH_WHY = 'Rammerhead stopped (exit ' + code + ').' + (rhTail.length ? ' It said: ' + rhTail.slice(-2).join(' ').slice(0, 300) : ''); console.warn(`[district] ${RH_WHY} The other proxies still work.`); }
  });
  // Wait until it answers, so /api/status can tell the page the truth.
  (async () => {
    for (let i = 0; i < 60; i++) {
      try { const r = await fetch(`http://127.0.0.1:${RH_PORT}/needpassword`); if (r.ok) { rhUp = true; return; } } catch { /* not yet */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (!rhUp && !RH_WHY) RH_WHY = 'Rammerhead did not start within 30 seconds.' + (rhTail.length ? ' It said: ' + rhTail.slice(-2).join(' ').slice(0, 300) : '') + ' Is port ' + RH_PORT + ' already in use?';
  })();
}

const stopChild = () => { try { rhChild && rhChild.kill(); } catch { /* already gone */ } };
process.on('exit', stopChild);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopChild(); process.exit(0); });

/* ---------- API ---------- */
const env = (k) => (process.env[k] || '').trim();
app.get('/api/status', async () => ({
  ok: true,
  name: 'District',
  engines: {
    scramjet: true,
    ultraviolet: true,
    rammerhead: RH_ON && rhUp ? { port: RH_PORT, cross: RH_CROSS } : false
  },
  rammerheadWhy: RH_ON && rhUp ? '' : (RH_WHY || 'Rammerhead is still starting. Try again in a few seconds.'),
  ai: { groq: !!env('GROQ_API_KEY'), gemini: !!env('GEMINI_API_KEY'), openrouter: !!env('OPENROUTER_API_KEY') }
}));

// Gives the page a Rammerhead session and tells it where to open it. The Rammerhead password never leaves the server.
// If the page already has a session id (?id=...) and Rammerhead still knows it, that same session is reused.
app.get('/api/rammerhead/session', async (req, reply) => {
  if (!RH_ON || !rhUp) return reply.code(503).send({ error: (RH_WHY || 'Rammerhead is still starting. Try again in a few seconds.') + ' You can pick another proxy in Settings.' });
  try {
    const base = `http://127.0.0.1:${RH_PORT}`;
    const pwd = encodeURIComponent(RH_PASSWORD);
    let id = String((req.query && req.query.id) || '');
    if (!/^[a-z0-9]{32}$/i.test(id) || (await (await fetch(`${base}/sessionexists?id=${id}`)).text()) !== 'exists') {
      id = (await (await fetch(`${base}/newsession?pwd=${pwd}`)).text()).trim();
      if (!/^[a-z0-9]{32}$/i.test(id)) throw new Error('Rammerhead did not make a session.');
      await fetch(`${base}/editsession?pwd=${pwd}&id=${id}&enableShuffling=0`); // plain /session/url addresses
    }
    const host = String(req.hostname || 'localhost').replace(/:\d+$/, '');
    const origin = process.env.RAMMERHEAD_PUBLIC_URL || `${req.protocol}://${host}:${RH_PORT}`;
    return { id, port: RH_PORT, base: origin };
  } catch (e) {
    return reply.code(502).send({ error: 'Could not start a Rammerhead session.' });
  }
});

const { registerAI } = await import('./server/ai.js');
registerAI(app, { env });

const { registerStore } = await import('./server/store.js');
registerStore(app, { dataDir: DATA_DIR });

app.setNotFoundHandler((req, reply) => {
  if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
  return reply.code(404).type('text/plain').send('Not found');
});

/* ---------- The Wisp tunnel ---------- */
app.server.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/wisp/')) wisp.routeRequest(req, socket, head);
  else socket.destroy(); // Rammerhead has its own port, so nothing else upgrades here
});

try {
  await app.listen({ port: PORT, host: HOST });
} catch (e) {
  console.error(`\n[district] Could not start on port ${PORT}: ${e.message}`);
  console.error('Something else may already be using it. Try:  PORT=3001 npm start\n');
  stopChild();
  process.exit(1);
}
console.log(`\n  District is running.\n  Open this in your browser:  http://localhost:${PORT}\n`);
if (RH_ON) console.log(`  Rammerhead is starting on port ${RH_PORT} (it also uses ${RH_CROSS}).`);
else if (RH_WANTED) console.log(`  Rammerhead is off: ${RH_WHY}`);
