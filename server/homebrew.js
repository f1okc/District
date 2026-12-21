/* ================= Homebrew console games =================
  What it is for:
    The Games page can play games for old consoles and computers (NES, SNES, Game Boy, Game Boy Advance, Genesis,
    Master System, Game Gear, Atari 2600, Commodore 64, ZX Spectrum) and Freedoom (a free Doom-style game) inside the browser. The emulator is EmulatorJS (GPL-3.0, downloaded by scripts/get-emulator.mjs).
    The games are HOMEBREW: new games that fans and small studios made for these old consoles and share for free,
    collected by the retrobrews project on GitHub, plus Freedoom's two free games. District never ships, lists or links
    commercial games or console BIOS files.
    People can also play a console game file of their own, which stays in their browser (see public/js/18-custom.js).

  What this file does:
    1. Serves the emulator's files and the console "cores" it installed from npm, under /emulatorjs/.
    2. Reads the retrobrews game lists (gamelist.xml) from GitHub and hands the browser one tidy list.
    3. Relays one game file or cover picture at a time, only the ones that are in that list, with a size limit.

  Routes:
    GET /emulatorjs/...                                static emulator files, and /emulatorjs/cores/<core>-wasm.data
    GET /api/homebrew/catalog                          -> { ok, systems: [...], games: [[system, file, name, image, developer, year], ...] }
    GET /api/homebrew/rom/:system/:file                the game file (only a file named in the list; at most HOMEBREW_MAX_MB)
    GET /api/homebrew/img/:system/:file                a cover picture (only one named in the list)

  If the emulator or its cores are not installed (npm install was not run, or the download failed) this file does nothing and the
  Games page simply does not show the shelf. Switch the whole thing off with HOMEBREW=0 in the .env file. */

import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import fastifyStatic from '@fastify/static';
import { createBreakers } from './breaker.js';

/* One row per console. `ejs` is the name EmulatorJS knows it by, `pkg` is the npm core that plays it,
   `repo` is the retrobrews collection (none for Game Gear: nobody has made a collection yet). ColecoVision is left out on purpose: its emulator needs the console's own BIOS file, which can't be shared, `ext` are the file endings that clearly say which console a file is for. */
export const SYSTEMS = {
  nes:    { name: 'NES',              ejs: 'nes',       pkg: 'fceumm',          repo: 'nes-games',          ext: ['nes', 'fds'] },
  snes:   { name: 'SNES',             ejs: 'snes',      pkg: 'snes9x',          repo: 'snes-games',         ext: ['smc', 'sfc'] },
  gb:     { name: 'Game Boy',         ejs: 'gb',        pkg: 'gambatte',        repo: 'gbc-games',          ext: ['gb', 'gbc'] },
  gba:    { name: 'Game Boy Advance', ejs: 'gba',       pkg: 'mgba',            repo: 'gba-games',          ext: ['gba'] },
  genesis:{ name: 'Genesis',          ejs: 'segaMD',    pkg: 'genesis_plus_gx', repo: 'md-games',           ext: ['md', 'gen', 'smd'] },
  sms:    { name: 'Master System',    ejs: 'segaMS',    pkg: 'smsplus',         repo: 'sms-games',          ext: ['sms'] },
  gg:     { name: 'Game Gear',        ejs: 'segaGG',    pkg: 'genesis_plus_gx', repo: '',                   ext: ['gg'] },
  atari:  { name: 'Atari 2600',       ejs: 'atari2600', pkg: 'stella2014',      repo: 'atari2600-games',    ext: ['a26'] },
  c64:    { name: 'Commodore 64',     ejs: 'c64',       pkg: 'vice_x64sc',      repo: 'c64-games',          ext: ['d64', 'prg', 't64', 'crt'] },
  zx:     { name: 'ZX Spectrum',      ejs: 'fuse',      pkg: 'fuse',            repo: 'zxspectrum-games',   ext: ['tap', 'tzx', 'z80', 'sna'] },
  doom:   { name: 'Doom (Freedoom)',  ejs: 'prboom',    pkg: 'prboom',          repo: '',                   ext: ['wad'], local: true }   // Freedoom's two free games, installed to emulatorjs/games/ by scripts/get-emulator.mjs
};
/* the games that are files on this server instead of on GitHub */
const LOCAL_GAMES = { doom: [['freedoom1.wad', 'Freedoom: Phase 1', 'Freedoom project', '2024'], ['freedoom2.wad', 'Freedoom: Phase 2', 'Freedoom project', '2024']] };

const ROM_EXT = /\.(nes|fds|smc|sfc|gb|gbc|gba|md|smd|gen|bin|rom|sms|gg|a26|col|d64|prg|t64|crt|tap|tzx|z80|sna)$/i;
const IMG_EXT = /\.(png|jpe?g|gif|webp)$/i;
const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9 ._,'()+&!\-[\]]{0,150}\.[A-Za-z0-9]{1,5}$/;   // one file name, never a path
const IMG_TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const CORE_FILE = /^[a-z0-9_]+(-thread)?(-legacy)?-wasm\.data$/;
const REPORT_FILE = /^[a-z0-9_]+\.json$/;
const BR = 'homebrew';

const unxml = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k === 'amp') return '&'; if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return '\'';
  const c = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : '';
});

/* a gamelist.xml -> [{ file, name, image, dev, year }] with every file name checked */
export function parseList(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<game>([\s\S]*?)<\/game>/g)) {
    const tag = t => { const x = new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>').exec(m[1]); return x ? unxml(x[1].trim()) : ''; };
    const file = tag('path').replace(/^\.\//, ''), name = tag('name').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name || !SAFE_FILE.test(file) || file.includes('..') || !ROM_EXT.test(file)) continue;
    let image = tag('image').replace(/^\.\//, ''); if (!SAFE_FILE.test(image) || image.includes('..') || !IMG_EXT.test(image)) image = '';
    out.push({ file, name, image, dev: tag('developer').replace(/\s+/g, ' ').slice(0, 60), year: (/^(\d{4})/.exec(tag('releasedate')) || [])[1] || '' });
  }
  return out;
}

export async function registerHomebrew(app, { env, root, breakers, fetch: doFetch } = {}) {
  const off = /^(0|false|off|no)$/i.test(String(env('HOMEBREW') || '1'));
  const view = { ok: false, systems: [] };
  app.get('/api/homebrew/status', async () => view);
  if (off) return { status: () => view, off: true };

  const base = path.join(root, 'emulatorjs'), dataDir = path.join(base, 'data'), coreDir = path.join(base, 'cores');   // put there by scripts/get-emulator.mjs
  if (!fs.existsSync(path.join(dataDir, 'loader.js'))) return { status: () => view, missing: true };

  /* which consoles can play: those whose core was installed */
  const coreFiles = new Map(), reports = new Map();
  try { for (const f of fs.readdirSync(coreDir)) if (CORE_FILE.test(f)) coreFiles.set(f, path.join(coreDir, f)); } catch { /* none */ }
  try { for (const f of fs.readdirSync(path.join(coreDir, 'reports'))) if (REPORT_FILE.test(f)) reports.set(f, path.join(coreDir, 'reports', f)); } catch { /* none */ }
  /* games that are files on this server (Freedoom): only the ones that really are there */
  const gameDir = path.join(base, 'games'), localRows = new Map();
  for (const [id, list] of Object.entries(LOCAL_GAMES)) {
    const rows = list.filter(([file]) => { try { return fs.statSync(path.join(gameDir, file)).isFile(); } catch { return false; } });
    if (rows.length) localRows.set(id, rows);
  }
  for (const [id, s] of Object.entries(SYSTEMS)) {
    if (s.local && !localRows.has(id)) continue;
    if (coreFiles.has(s.pkg + '-wasm.data') || coreFiles.has(s.pkg + '-legacy-wasm.data')) view.systems.push({ id, name: s.name, ejs: s.ejs, ext: s.ext });
  }
  if (!view.systems.length) return { status: () => view, missing: true };
  view.ok = true;
  const playable = new Set(view.systems.map(s => s.id));

  /* the emulator itself and its cores */
  await app.register(fastifyStatic, { root: dataDir, prefix: '/emulatorjs/', decorateReply: false, maxAge: '1d', immutable: false });
  const sendFile = (reply, p, type) => {
    let st; try { st = fs.statSync(p); } catch { return reply.code(404).send('Not found'); }
    return reply.header('cache-control', 'public, max-age=86400').header('content-length', st.size).type(type).send(fs.createReadStream(p));
  };
  app.get('/emulatorjs/cores/:file', (req, reply) => {
    const p = CORE_FILE.test(req.params.file) && coreFiles.get(req.params.file);
    return p ? sendFile(reply, p, 'application/octet-stream') : reply.code(404).send('Not found');
  });
  app.get('/emulatorjs/cores/reports/:file', (req, reply) => {
    const p = REPORT_FILE.test(req.params.file) && reports.get(req.params.file);
    return p ? sendFile(reply, p, 'application/json') : reply.code(404).send('Not found');
  });

  /* the game lists */
  const RAW = (env('HOMEBREW_RAW') || 'https://raw.githubusercontent.com/retrobrews/').replace(/\/?$/, '/'), BRANCH = 'master';
  const MAX_ROM = Math.max(1, +env('HOMEBREW_MAX_MB') || 64) * 1048576, MAX_IMG = 3 * 1048576, TTL = 6 * 3600 * 1000;
  const get = doFetch || globalThis.fetch;
  const br = breakers || createBreakers();
  br.config(BR, { openAfter: 4, openMs: 60000, longMs: 300000, label: 'Homebrew game lists' });
  let cache = null, pending = null;
  const allowed = new Map();   // system id -> { roms: Set, imgs: Set }: the only file names that may be relayed

  async function fetchText(url, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || 20000);
    try { const r = await get(url, { signal: ac.signal, redirect: 'error' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } finally { clearTimeout(t); }
  }
  async function build() {
    const paused = !br.allow(BR).ok;
    if (paused && !localRows.size) throw new Error('paused');
    const list = paused ? [] : Object.entries(SYSTEMS).filter(([id, s]) => s.repo && playable.has(id));
    const got = await Promise.all(list.map(async ([id, s]) => {
      try { return [id, parseList(await fetchText(RAW + s.repo + '/' + BRANCH + '/gamelist.xml'))]; } catch (e) { return [id, null, e]; }
    }));
    const games = [], systems = [];
    for (const [id, rows] of localRows) if (playable.has(id)) {   // these are here already, so they are listed even when GitHub can't be reached
      allowed.set(id, { roms: new Set(rows.map(r => r[0])), imgs: new Set() });
      rows.forEach(([file, name, dev, year]) => games.push([id, file, name, '', dev, year]));
      systems.push({ id, name: SYSTEMS[id].name, count: rows.length });
    }
    for (const [id, rows] of got) {
      if (!rows) continue;
      allowed.set(id, { roms: new Set(rows.map(r => r.file)), imgs: new Set(rows.filter(r => r.image).map(r => r.image)) });
      rows.forEach(r => games.push([id, r.file, r.name, r.image, r.dev, r.year]));
      systems.push({ id, name: SYSTEMS[id].name, count: rows.length });
    }
    const remoteOk = got.some(x => x[1]);
    if (!remoteOk && list.length) br.bad(BR, (got.find(x => x[2]) || [])[2] ? String(got.find(x => x[2])[2].message) : 'no games listed', { long: false });
    if (!games.length) throw new Error('none');
    if (remoteOk) br.ok(BR);
    const failed = list.some(([id]) => !systems.some(x => x.id === id));   // a list that did not answer is asked for again after two minutes, not six hours
    return { ok: true, systems, games, at: failed ? Date.now() - TTL + 120000 : Date.now() };
  }
  const catalog = async () => {
    if (cache && Date.now() - cache.at < TTL) return cache;
    if (!pending) pending = build().then(c => { cache = c; return c; }).finally(() => { pending = null; });
    try { return await pending; } catch (e) { if (cache) return cache; throw e; }   // an old list beats no list
  };
  app.get('/api/homebrew/catalog', async (req, reply) => {
    try { const c = await catalog(); reply.header('cache-control', 'public, max-age=900'); return c; }
    catch { return reply.code(503).send({ ok: false, error: 'The homebrew game lists can’t be reached from this server right now.' }); }
  });

  /* relay one file, never more than `cap` bytes */
  async function relay(req, reply, sys, file, kind) {
    if (!SYSTEMS[sys] || !playable.has(sys)) return reply.code(404).send({ error: 'Not found' });
    try { await catalog(); } catch { return reply.code(503).send({ error: 'The homebrew game lists can’t be reached from this server right now.' }); }
    const ok = allowed.get(sys); if (!ok || !(kind === 'rom' ? ok.roms : ok.imgs).has(file)) return reply.code(404).send({ error: 'Not found' });
    if (SYSTEMS[sys].local) {   // a file on this server
      if (kind !== 'rom') return reply.code(404).send({ error: 'Not found' });
      const p = path.join(gameDir, file); let st; try { st = fs.statSync(p); } catch { return reply.code(404).send({ error: 'Not found' }); }
      reply.header('cache-control', 'public, max-age=86400').header('x-content-type-options', 'nosniff').header('content-length', st.size).type('application/octet-stream');
      return reply.send(fs.createReadStream(p));
    }
    if (req.method === 'HEAD') return reply.header('cache-control', 'public, max-age=86400').type(kind === 'rom' ? 'application/octet-stream' : (IMG_TYPE[file.split('.').pop().toLowerCase()] || 'application/octet-stream')).send();   // the emulator asks first; no need to bother GitHub for that
    if (!br.allow(BR).ok) return reply.code(503).send({ error: 'Homebrew downloads are paused for a minute because GitHub kept failing. Try again soon.' });
    const cap = kind === 'rom' ? MAX_ROM : MAX_IMG, ac = new AbortController(), timer = setTimeout(() => ac.abort(), 90000);
    let r;
    try { r = await get(RAW + SYSTEMS[sys].repo + '/' + BRANCH + '/' + encodeURIComponent(file), { signal: ac.signal, redirect: 'error' }); }
    catch (e) { clearTimeout(timer); br.bad(BR, String(e && e.message || e)); return reply.code(502).send({ error: 'GitHub didn’t answer.' }); }
    if (!r.ok || !r.body) { clearTimeout(timer); if (r.status >= 500 || r.status === 429) br.bad(BR, 'HTTP ' + r.status); else br.neutral(BR); return reply.code(r.status === 404 ? 404 : 502).send({ error: 'GitHub doesn’t have that file.' }); }
    const len = +r.headers.get('content-length') || 0;
    if (len > cap) { clearTimeout(timer); ac.abort(); return reply.code(413).send({ error: 'That file is bigger than this server allows (' + Math.round(cap / 1048576) + ' MB).' }); }
    br.ok(BR);
    let n = 0;
    const limit = new Transform({ transform(chunk, _e, cb) { n += chunk.length; if (n > cap) { ac.abort(); cb(new Error('too big')); } else cb(null, chunk); } });
    const out = Readable.fromWeb(r.body).on('error', e => limit.destroy(e)).pipe(limit);
    limit.on('close', () => clearTimeout(timer));
    const type = kind === 'rom' ? 'application/octet-stream' : (IMG_TYPE[file.split('.').pop().toLowerCase()] || 'application/octet-stream');
    reply.header('cache-control', 'public, max-age=86400').header('x-content-type-options', 'nosniff').type(type);
    if (len) reply.header('content-length', len);
    return reply.send(out);
  }
  const per = new Map();   // ip -> downloads in flight
  const slot = (req, reply) => {
    const n = per.get(req.ip) || 0; if (n >= 4) { reply.code(429).send({ error: 'Too many downloads at once. Wait a moment.' }); return null; }
    per.set(req.ip, n + 1); let done = false;
    const free = () => { if (done) return; done = true; const m = (per.get(req.ip) || 1) - 1; if (m <= 0) per.delete(req.ip); else per.set(req.ip, m); };
    reply.raw.on('close', free); return free;
  };
  app.get('/api/homebrew/rom/:sys/:file', (req, reply) => { const f = slot(req, reply); if (!f) return reply; return relay(req, reply, req.params.sys, req.params.file, 'rom').catch(() => { f(); if (!reply.sent) reply.code(500).send({ error: 'That didn’t work.' }); }); });
  app.get('/api/homebrew/img/:sys/:file', (req, reply) => { const f = slot(req, reply); if (!f) return reply; return relay(req, reply, req.params.sys, req.params.file, 'img').catch(() => { f(); if (!reply.sent) reply.code(500).send({ error: 'That didn’t work.' }); }); });

  return { status: () => view, catalog, systems: view.systems };
}
