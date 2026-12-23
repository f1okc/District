/*
  District: the web server.

  It does five jobs:
    1. Serves the website (the files in /public).
    2. Serves the Scramjet, Ultraviolet and bare-mux files straight from node_modules.
    3. Runs the Wisp tunnel at /wisp/. Scramjet and Ultraviolet send all page traffic through it.
       Dynamo, the third engine, brings its own relay under /dynamo/ (see below).
    4. Answers /api/* (status, AI chat, music through yt-dlp, Twitch lists).

  License: AGPL-3.0-only (Scramjet and its transports are AGPL, so this site is too).
*/
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCompress from '@fastify/compress';
import { server as wisp, logging, packet } from '@mercuryworkshop/wisp-js/server';
import { createAdblock } from './server/adblock.js';
import { createTunnel } from './server/tunnel.js';
import { createGuard } from './server/guard.js';
import { createBreakers } from './server/breaker.js';

// Hosting services set PORT themselves. We note that before reading .env, so a PORT line in .env doesn't count as "hosted".
const HOSTED = Boolean(process.env.PORT);
dotenv.config({ quiet: true });

const require = createRequire(import.meta.url);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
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

/* ---------- Ad blocker (refuses connections to ad and tracker servers; each person's switch is in Settings → Privacy) ---------- */
const adblock = createAdblock({ dir: path.join(ROOT, 'server'), env: process.env });
/* ---------- Tunnel guard (only pages on this site may use the tunnel and Dynamo's relay) ---------- */
const guard = createGuard({ env: process.env });
const tunnel = createTunnel({ wisp, packet, adblock, guard });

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

/* Dynamo, the third proxy engine, has its own small server half under /dynamo/ (its files, its relay and its WebSocket pipe).
   It must be hooked in BEFORE the file servers below, so those never see /dynamo/ addresses.
   If the package is missing, the engine is simply off and the other two keep working. */
let dynamoServer = null;
try {
  const { dynamo } = await import('dynamo-proxy');
  dynamoServer = dynamo({
    base: '/dynamo/', allowPrivate: flag(process.env.WISP_ALLOW_PRIVATE, false),
    filter: (url, req) => !req || (guard.sameSite(req) && !adblock.blocks(adblock.cidFor(req), url.hostname))   // ad servers get "refused" (Dynamo's own raw pipe has no request to read settings from, so it lets everything through)
  });
} catch (e) { console.warn('  The Dynamo proxy engine is off: ' + e.message); }
if (dynamoServer) {
  app.addHook('onRequest', (req, reply, done) => {
    if (!req.raw.url.startsWith('/dynamo/')) return done();
    reply.hijack();                                   // Dynamo writes the answer itself (it does its own compression and caching)
    try { if (!dynamoServer.handle(req.raw, reply.raw)) { reply.raw.writeHead(404, { 'content-type': 'text/plain' }); reply.raw.end('Not found'); } }
    catch { if (!reply.raw.headersSent) reply.raw.writeHead(500); reply.raw.end(); }
    done();
  });
}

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

/* ---------- API ---------- */
const env = (k) => (process.env[k] || '').trim();
const { registerMusic } = await import('./server/music.js');
const breakers = createBreakers();   // one shared memory of which outside services are failing (server/breaker.js)
const music = registerMusic(app, { env, root: ROOT, breakers });
const { registerAI } = await import('./server/ai.js');   // the hosted AI: the Workers' addresses stay in .env, the browser only talks to this server
const ai = registerAI(app, { env, breakers, guard });
const { registerTwitch } = await import('./server/twitch.js');   // the Twitch page's lists; the key stays in .env
const twitch = registerTwitch(app, { env, guard, breakers });
const { registerUsers } = await import('./server/users.js');   // the user count on the home page, kept by the front door
registerUsers(app, { env, guard });
app.get('/api/status', async () => ({
  ok: true,
  name: 'District',
  engines: {
    scramjet: true,
    ultraviolet: true,
    dynamo: !!dynamoServer
  },
  ai: ai.status(),
  twitch: { configured: twitch.configured },
  adblock: { available: adblock.enabled, listed: adblock.view('').listed },
  tunnel: guard.view(),
  paused: breakers.view(),
  music: await music.status()
}));

adblock.register(app);
app.addHook('onRequest', (req, reply, done) => {   // the start page hands out the ad blocker's random id before anything else loads
  const u = req.raw.url;
  if (req.method === 'GET' && (u === '/' || u === '/index.html' || u.startsWith('/?'))) adblock.ensureCookie(req, reply);
  done();
});


app.setNotFoundHandler((req, reply) => {
  if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
  /* A proxied address that reached the server was not picked up by the service worker (it was asleep and has not met the page again yet). The page retries on this marker. */
  if (req.url.startsWith('/~/')) return reply.code(503).header('x-district-sw', 'missing').header('retry-after', '1').header('cache-control', 'no-store').type('text/plain').send('District is reconnecting. Try again in a moment.');
  return reply.code(404).type('text/plain').send('Not found');
});

/* ---------- The Wisp tunnel ---------- */
app.server.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/wisp/')) tunnel.route(req, socket, head);
  else if (dynamoServer && req.url && req.url.startsWith('/dynamo/') && !guard.originOk(req)) { guard.noteOrigin(); guard.refuse(socket); }
  else if (dynamoServer && dynamoServer.upgrade(req, socket, head)) { /* Dynamo took it */ }
  else socket.destroy();
});

try {
  await app.listen({ port: PORT, host: HOST });
} catch (e) {
  console.error(`\n[district] Could not start on port ${PORT}: ${e.message}`);
  console.error('Something else may already be using it. Try:  PORT=3001 npm start\n');
  process.exit(1);
}
console.log(`\n  District is running.\n  Open this in your browser:  http://localhost:${PORT}\n`);
if (!twitch.configured) console.log('  Twitch: no key yet, so browsing and search are off. To turn them on, stop this (Ctrl+C), then run:  npm run twitch:setup\n');
music.status().then((m) => {
  console.log(m.ytdlp ? `  Music: yt-dlp ${m.version} is ready. (Songs not playing? Settings > Music > Check Music Sources says why.)\n` : '  Music: yt-dlp is not installed yet, so the YouTube Music source is off.\n         To turn it on, stop this (Ctrl+C), then run:  npm run music:install\n');
}).catch(() => {});
