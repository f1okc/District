/* ================= Homebrew console games =================
  What it is for:
    The Games page can play Game Boy, Game Boy Advance and NES games and Freedoom (two free Doom-style games) inside the browser, and the console
    game files people add themselves. The emulator is EmulatorJS (GPL-3.0, downloaded by scripts/get-emulator.mjs).
    The only games District offers here are free software or Creative Commons (see homebrew-games.js), plus Freedoom.
    District never ships, lists or links commercial games or console BIOS files.
    A person's own console game file stays in their browser (see public/js/18-custom.js).

  What this file does:
    1. Serves the emulator's files and the console "cores" it installed from npm, under /emulatorjs/.
    2. Hands the browser the list of games.
    3. Relays one game file or picture at a time, only the ones that are in that list, with a size limit.

  Routes:
    GET /emulatorjs/...                                static emulator files, and /emulatorjs/cores/<core>-wasm.data
    GET /api/homebrew/catalog                          -> { ok, systems: [...], games: [[system, file, name, image, developer, kind, license, page], ...] }
    GET /api/homebrew/rom/:system/:file                the game file (only a file named in the list; at most HOMEBREW_MAX_MB)
    GET /api/homebrew/img/:system/:file                a cover picture (only one named in the list)

  If the emulator or its cores are not installed (npm install was not run, or the download failed) this file does nothing and the
  Games page simply does not show the shelf. Switch the whole thing off with HOMEBREW=0 in the .env file. */

import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import fastifyStatic from '@fastify/static';
import { createBreakers } from './breaker.js';
import { HB_DBS, HB_GAMES } from './homebrew-games.js';

/* One row per console. `ejs` is the name EmulatorJS knows it by and `pkg` is the npm core that plays it. All of them are
   here so that people can play their own game files. ColecoVision is left out on purpose: its emulator needs the console's
   own BIOS file, which can't be shared. `ext` are the file endings that belong to each console. */
export const SYSTEMS = {
  nes:    { name: 'NES',              ejs: 'nes',       pkg: 'fceumm',          ext: ['nes', 'fds'] },
  snes:   { name: 'SNES',             ejs: 'snes',      pkg: 'snes9x',          ext: ['smc', 'sfc'] },
  gb:     { name: 'Game Boy',         ejs: 'gb',        pkg: 'gambatte',        ext: ['gb', 'gbc'] },
  gba:    { name: 'Game Boy Advance', ejs: 'gba',       pkg: 'mgba',            ext: ['gba'] },
  genesis:{ name: 'Genesis',          ejs: 'segaMD',    pkg: 'genesis_plus_gx', ext: ['md', 'gen', 'smd'] },
  sms:    { name: 'Master System',    ejs: 'segaMS',    pkg: 'smsplus',         ext: ['sms'] },
  gg:     { name: 'Game Gear',        ejs: 'segaGG',    pkg: 'genesis_plus_gx', ext: ['gg'] },
  atari:  { name: 'Atari 2600',       ejs: 'atari2600', pkg: 'stella2014',      ext: ['a26'] },
  c64:    { name: 'Commodore 64',     ejs: 'c64',       pkg: 'vice_x64sc',      ext: ['d64', 'prg', 't64', 'crt'] },
  zx:     { name: 'ZX Spectrum',      ejs: 'fuse',      pkg: 'fuse',            ext: ['tap', 'tzx', 'z80', 'sna'] },
  doom:   { name: 'Doom (Freedoom)',  ejs: 'prboom',    pkg: 'prboom',          ext: ['wad'], local: true }   // Freedoom's two free games, installed to emulatorjs/games/ by scripts/get-emulator.mjs
};
/* the games that are files on this server instead of on GitHub */
const LOCAL_GAMES = { doom: [['freedoom1.wad', 'Freedoom: Phase 1', 'Freedoom project', '2024'], ['freedoom2.wad', 'Freedoom: Phase 2', 'Freedoom project', '2024']] };

const IMG_TYPE = { bmp: 'image/bmp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const CORE_FILE = /^[a-z0-9_]+(-thread)?(-legacy)?-wasm\.data$/;
const REPORT_FILE = /^[a-z0-9_]+\.json$/;
const BR = 'homebrew';

/* what the browser sees is "<id>.<ending>"; this is where each of those really is */
const extOf = f => f.slice(f.lastIndexOf('.') + 1).toLowerCase();
const ROMS = new Map(), IMGS = new Map(), ROWS = [];   // keys are "<console>/<name the browser sees>"
for (const [sys, id, name, by, kind, lic, page, file, shot] of HB_GAMES) {
  const [repo, commit] = HB_DBS[sys], at = f => repo + '/' + commit + '/entries/' + encodeURIComponent(id) + '/' + encodeURIComponent(f);
  const rom = id + '.' + extOf(file), img = shot ? id + '.' + extOf(shot) : '';
  ROMS.set(sys + '/' + rom, at(file));
  if (img) IMGS.set(sys + '/' + img, at(shot));
  ROWS.push([sys, rom, name, img, by, kind, lic, page]);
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

  /* the game list: fixed, so it is there even when GitHub can't be reached */
  const RAW = (env('HOMEBREW_RAW') || 'https://raw.githubusercontent.com/').replace(/\/?$/, '/');
  const MAX_ROM = Math.max(1, +env('HOMEBREW_MAX_MB') || 64) * 1048576, MAX_IMG = 3 * 1048576;
  const get = doFetch || globalThis.fetch;
  const br = breakers || createBreakers();
  br.config(BR, { openAfter: 4, openMs: 60000, longMs: 300000, label: 'Homebrew game downloads' });
  const games = [], systems = [];
  games.push(...ROWS.filter(r => playable.has(r[0])));
  for (const [id, rows] of localRows) if (playable.has(id)) rows.forEach(([file, name, by]) => games.push([id, file, name, '', by, 'shooter', 'BSD', 'https://github.com/freedoom/freedoom']));
  for (const id of playable) { const count = games.filter(g => g[0] === id).length; if (count) systems.push({ id, name: SYSTEMS[id].name, count }); }
  const catalog = async () => ({ ok: true, systems, games });
  app.get('/api/homebrew/catalog', async (req, reply) => { reply.header('cache-control', 'public, max-age=900'); return catalog(); });

  /* relay one file, never more than `cap` bytes */
  async function relay(req, reply, sys, file, kind) {
    if (!SYSTEMS[sys] || !playable.has(sys)) return reply.code(404).send({ error: 'Not found' });
    const local = !!SYSTEMS[sys].local;
    const remote = local ? undefined : (kind === 'rom' ? ROMS : IMGS).get(sys + '/' + file);
    if (local ? !(kind === 'rom' && (localRows.get(sys) || []).some(r => r[0] === file)) : !remote) return reply.code(404).send({ error: 'Not found' });
    if (local) {   // a file on this server
      const p = path.join(gameDir, file); let st; try { st = fs.statSync(p); } catch { return reply.code(404).send({ error: 'Not found' }); }
      reply.header('cache-control', 'public, max-age=86400').header('x-content-type-options', 'nosniff').header('content-length', st.size).type('application/octet-stream');
      return reply.send(fs.createReadStream(p));
    }
    if (req.method === 'HEAD') return reply.header('cache-control', 'public, max-age=86400').type(kind === 'rom' ? 'application/octet-stream' : (IMG_TYPE[file.split('.').pop().toLowerCase()] || 'application/octet-stream')).send();   // the emulator asks first; no need to bother GitHub for that
    if (!br.allow(BR).ok) return reply.code(503).send({ error: 'Game downloads are paused for a minute because GitHub kept failing. Try again soon.' });
    const cap = kind === 'rom' ? MAX_ROM : MAX_IMG, ac = new AbortController(), timer = setTimeout(() => ac.abort(), 90000);
    let r;
    try { r = await get(RAW + remote, { signal: ac.signal, redirect: 'error' }); }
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
  const per = new Map();   // "kind ip" -> downloads in flight. A shelf asks for many small pictures at once, so they get more room than games.
  const slot = (req, reply, kind, most) => {
    const key = kind + ' ' + req.ip, n = per.get(key) || 0; if (n >= most) { reply.code(429).send({ error: 'Too many downloads at once. Wait a moment.' }); return null; }
    per.set(key, n + 1); let done = false;
    const free = () => { if (done) return; done = true; const m = (per.get(key) || 1) - 1; if (m <= 0) per.delete(key); else per.set(key, m); };
    reply.raw.on('close', free); return free;
  };
  app.get('/api/homebrew/rom/:sys/:file', (req, reply) => { const f = slot(req, reply, 'rom', 4); if (!f) return reply; return relay(req, reply, req.params.sys, req.params.file, 'rom').catch(() => { f(); if (!reply.sent) reply.code(500).send({ error: 'That didn’t work.' }); }); });
  app.get('/api/homebrew/img/:sys/:file', (req, reply) => { const f = slot(req, reply, 'img', 96); if (!f) return reply; return relay(req, reply, req.params.sys, req.params.file, 'img').catch(() => { f(); if (!reply.sent) reply.code(500).send({ error: 'That didn’t work.' }); }); });

  return { status: () => view, catalog, systems: view.systems };
}
