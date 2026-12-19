/*
  Music from YouTube Music, played through yt-dlp.

  yt-dlp is a free program (public domain, "Unlicense") that knows how to find a song on YouTube / YouTube Music
  or on SoundCloud and work out where its audio lives. District asks it on the server, then hands the sound to your
  browser, so the Music page does not depend on free public "Piped" or "Invidious" servers that come and go.
  YouTube and SoundCloud are two separate things inside yt-dlp: separate search, separate checks, so one can be
  blocked while the other keeps working.
  The idea (and the yt-dlp approach) follows x8rr's music API: https://github.com/x8rr/music. The code here is District's own.

    GET /api/music/search?q=...&limit=10&source=yt|sc  -> { items: [{ id, title, artist, dur, art }] }
         source=yt (default) is YouTube Music songs, then any YouTube video. source=sc is SoundCloud; its ids look like  sc:123456
    GET /api/music/stream?id=<video id or sc:number>   -> the audio itself. It understands "Range" requests, so seeking works.

  Setting it up (see GUIDE.md, Part 6):   npm run music:install      (downloads yt-dlp into the "bin" folder)
  Everything else is optional and lives in .env (see .env.example):
    YT_DLP_PATH            where yt-dlp is, if it is somewhere unusual
    YT_DLP_COOKIES         a cookies.txt file, for when YouTube says "confirm you're not a bot"
    YT_DLP_ARGS            extra yt-dlp options, separated by spaces (for example:  --proxy http://127.0.0.1:8080)
    YT_DLP_CLIENTS         YouTube "player" clients to try, in order (default: default,web_safari,mweb,tv)
    YT_DLP_MAX_JOBS        how many yt-dlp runs at once (default 2; each one uses about 75 MB of memory)
    YT_DLP_PARK_MS         pause after repeated bot checks (default 300000 = 5 minutes)
    YTM_BASE               the YouTube Music address (default https://music.youtube.com)
    MUSIC_RATE_LIMIT       songs/searches per visitor per 10 minutes (default 150)

  Only a plain 11-character YouTube video id ever reaches yt-dlp, and the audio address it returns is used only by the server.
*/
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerYtMusic } from './ytmusic.js';

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const SC_ID = /^sc:(\d{3,14})$/;                 // a SoundCloud track: "sc:" and its number
const NEEDS_JS = '2025.11.12';                 // from this yt-dlp version on, YouTube needs a JavaScript runtime (we lend it Node)
const CHUNK = 10 * 1024 * 1024;                // YouTube slows big un-ranged downloads, so the audio is fetched in 10 MB pieces
const THUMB = /^https:\/\/[a-z0-9.-]+\.(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com)\//i;
const FORMAT = {
  yt: 'bestaudio[ext=m4a][protocol=https]/bestaudio[protocol=https]/bestaudio',
  // SoundCloud: a plain file (not a streaming playlist), and never the 30-second sample of a paid-only track
  sc: 'bestaudio[protocol=http][format_id!*=preview]/bestaudio[protocol=https][format_id!*=preview]'
};
const ID_OK = (id) => YT_ID.test(id) || SC_ID.test(id);
const kindOf = (id) => (id.startsWith('sc:') ? 'sc' : 'yt');

const fail = (code, message, http = 502) => Object.assign(new Error(message), { code, http });
const MSG = {
  missing: 'yt-dlp isn’t installed on this server yet. In the District folder run “npm run music:install”, then restart the site.',
  blocked: '{site} is asking this server to slow down or prove it isn’t a robot. This usually passes after a while. If it keeps happening, see Docs → Music.',
  parked: '{site} blocked this server a few times in a row, so it is paused for a few minutes.',
  unavailable: '{site} says this one can’t be played.',
  preview: 'SoundCloud only has a 30-second sample of this one.',
  outdated: 'yt-dlp can’t get past YouTube’s latest checks. Update it with “npm run music:install”.',
  failed: 'yt-dlp couldn’t get this song.',
  busy: 'The music engine is busy. Try again in a moment.',
  limit: 'That is a lot of songs very quickly. Wait a minute and try again.'
};
const HTTP = { missing: 503, blocked: 503, parked: 503, unavailable: 404, preview: 404, outdated: 502, failed: 502, busy: 503, limit: 429 };
const SITE = { yt: 'YouTube', sc: 'SoundCloud' };
const oops = (code, kind = 'yt') => fail(code, MSG[code].replace('{site}', SITE[kind] || 'YouTube'), HTTP[code]);

/* Turns yt-dlp's complaint into one of the plain messages above. */
function explain(text, kind = 'yt') {
  const t = String(text || '');
  if (kind === 'sc') {
    if (/Requested format is not available/i.test(t)) return oops('preview', kind);
    if (/HTTP Error 404|not found|DRM|geo|not available in your country|blocked it/i.test(t)) return oops('unavailable', kind);
    if (/HTTP Error 40[13]|HTTP Error 429|Too Many Requests|client_id/i.test(t)) return oops('blocked', kind);
    return oops('failed');
  }
  if (/age[- ]restricted|confirm your age|inappropriate for some users/i.test(t)) return oops('unavailable', kind);
  if (/video unavailable|private video|has been removed|no longer available|not available in your country|blocked it in your country|this video is not available|copyright|members-only|premiere/i.test(t)) return oops('unavailable', kind);
  if (/not a bot|sign in to confirm|HTTP Error 429|Too Many Requests|captcha/i.test(t)) return oops('blocked', kind);
  if (/JavaScript runtime|n challenge|signature solving|requested format is not available|No video formats|unable to extract|\bnsig\b/i.test(t)) return oops('outdated');
  return oops('failed');
}
const firstError = (text) => { const l = String(text || '').split('\n').find((x) => /ERROR/i.test(x)) || String(text || '').trim().split('\n')[0] || ''; return l.replace(/\s+/g, ' ').slice(0, 220); };

/* Runs a program and gives back what it printed. Never goes through a shell. */
function run(bin, args, { timeout = 30000, max = 12_000_000 } = {}) {
  return new Promise((resolve) => {
    let out = '', err = '', done = false, size = 0, child;
    const end = (code, extra = {}) => { if (done) return; done = true; clearTimeout(tm); resolve({ code, out, err, ...extra }); };
    const stop = () => { try { child.kill('SIGTERM'); } catch { /* already gone */ } setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* already gone */ } }, 2000).unref(); };   // the stand-alone yt-dlp passes SIGTERM on to its inner program
    const tm = setTimeout(() => { stop(); end(-1, { timedOut: true }); }, timeout);
    try { child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); } catch (e) { end(-1, { spawnError: e.message }); return; }
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { size += d.length; if (size > max) { stop(); end(-1, { tooBig: true }); return; } out += d; });
    child.stderr.on('data', (d) => { if (err.length < 30000) err += d; });
    child.on('error', (e) => end(-1, { spawnError: e.message }));
    child.on('close', (code) => end(code));
  });
}

/* A small waiting line, so a burst of songs can't start dozens of yt-dlp programs at once. */
function gate(max, maxQueue) {
  let active = 0; const queue = [];
  const next = () => { while (active < max && queue.length) { active++; const { fn, res, rej } = queue.shift(); fn().then(res, rej).finally(() => { active--; next(); }); } };
  return { run: (fn) => new Promise((res, rej) => { if (queue.length >= maxQueue) { rej(oops('busy')); return; } queue.push({ fn, res, rej }); next(); }) };
}

const versionAtLeast = (v, min) => {
  const a = String(v).split('.').map((x) => parseInt(x, 10) || 0), b = min.split('.').map(Number);
  for (let i = 0; i < b.length; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; }
  return true;
};

export function registerMusic(app, { env, root }) {
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const state = { bin: '', version: '', at: 0, p: null };
  const ytBase = () => { const b = env('YTM_BASE').replace(/\/+$/, ''); return /^https?:\/\//i.test(b) ? b : 'https://music.youtube.com'; };
  const clients = (env('YT_DLP_CLIENTS') || 'default,web_safari,mweb,tv').split(',').map((s) => s.trim()).filter((s) => /^[a-z_]+$/.test(s));
  const PARK_MS = Number(env('YT_DLP_PARK_MS')) || 300000;
  const jobs = gate(Math.max(1, Math.min(8, Number(env('YT_DLP_MAX_JOBS')) || 2)), 24);

  /* ---- finding yt-dlp ---- */
  const places = () => {
    const list = [];
    if (env('YT_DLP_PATH')) list.push(env('YT_DLP_PATH'));
    list.push(path.join(root, 'bin', exe));
    for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) list.push(path.join(d, exe));
    list.push('/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp', path.join(os.homedir(), '.local', 'bin', 'yt-dlp'));
    return [...new Set(list)].filter((p) => { try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch { return false; } });
  };
  async function detect() {
    state.bin = ''; state.version = '';
    for (const p of places()) {
      const r = await run(p, ['--version'], { timeout: 30000 });   // the stand-alone build unpacks itself first, which can take a few seconds
      const v = r.out.trim().split(/\s+/)[0] || '';
      if (r.code === 0 && /^\d{4}\.\d{1,2}\.\d{1,2}/.test(v)) { state.bin = p; state.version = v; return; }
    }
  }
  /* Looks again every 10 minutes when it is there, and every 15 seconds when it is not (so installing it later just works). */
  async function status() {
    const age = Date.now() - state.at;
    if (!state.p && (!state.at || age > (state.bin ? 600_000 : 15_000))) state.p = detect().catch(() => {}).finally(() => { state.at = Date.now(); state.p = null; });
    if (state.p) await state.p;
    return { ytdlp: !!state.bin, version: state.version };
  }

  /* ---- what we hand to yt-dlp every time ---- */
  const baseArgs = () => {
    const a = ['--ignore-config', '--no-warnings', '--no-playlist', '--socket-timeout', '20'];
    if (versionAtLeast(state.version, NEEDS_JS)) a.push('--js-runtimes', 'node:' + process.execPath);
    const cache = path.join(root, 'data', 'yt-dlp-cache');
    try { fs.mkdirSync(cache, { recursive: true }); a.push('--cache-dir', cache); } catch { /* use yt-dlp's own folder */ }
    const cookies = env('YT_DLP_COOKIES');
    if (cookies && fs.existsSync(cookies)) a.push('--cookies', cookies);
    const extra = env('YT_DLP_ARGS'); if (extra) a.push(...extra.split(/\s+/).filter(Boolean));
    return a;
  };

  /* ---- a small per-visitor limit ---- */
  const LIMIT = { per: 10 * 60_000, max: Number(env('MUSIC_RATE_LIMIT')) || 150 };
  const hits = new Map();
  function limited(ip) {
    const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < LIMIT.per);
    if (list.length >= LIMIT.max) { hits.set(ip, list); return true; }
    list.push(now); hits.set(ip, list);
    if (hits.size > 5000) hits.delete(hits.keys().next().value);
    return false;
  }

  /* ---- search ---- */
  const searches = new Map();
  const thumbOf = (e, id, kind) => {
    const list = Array.isArray(e.thumbnails) ? e.thumbnails.filter((x) => x && typeof x.url === 'string' && THUMB.test(x.url)) : [];
    if (!list.length && typeof e.thumbnail === 'string' && THUMB.test(e.thumbnail)) list.push({ url: e.thumbnail });
    const best = list.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
    return best ? best.url : kind === 'sc' ? '' : `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  };
  function toItem(e, kind) {
    if (!e || typeof e !== 'object') return null;
    let id = '';
    if (kind === 'sc') {
      const n = String(e.id || '').match(/^\d{3,14}$/) ? String(e.id) : (/tracks\/(\d{3,14})/.exec(String(e.url || '')) || [])[1];
      id = n ? 'sc:' + n : '';
    } else {
      const fromUrl = typeof e.url === 'string' ? (/[?&]v=([A-Za-z0-9_-]{11})/.exec(e.url) || [])[1] : '';
      id = YT_ID.test(String(e.id || '')) ? String(e.id) : fromUrl;
    }
    const title = String(e.track || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!id || !title) return null;
    const names = Array.isArray(e.artists) ? e.artists.map((a) => (typeof a === 'string' ? a : a && a.name)).filter(Boolean) : [];
    const who = names.length ? names.join(', ') : e.artist || e.creator || e.uploader || e.channel || '';
    const out = { id, title, artist: String(who).replace(/\s*-\s*Topic$/i, '').replace(/\s+/g, ' ').trim().slice(0, 100), dur: Math.round(Number(e.duration) || 0), art: thumbOf(e, id, kind) };
    if (kind === 'sc') { const m = /^https?:\/\/(?:www\.)?soundcloud\.com\/([A-Za-z0-9_-]{1,60})\/?$/i.exec(String(e.uploader_url || '')); out.artistId = m ? m[1] : ''; }   // the uploader's profile name
    return out;
  }
  async function search(q, limit, kind) {
    const key = kind + '|' + limit + '|' + q.toLowerCase(), hit = searches.get(key);
    if (hit && hit.until > Date.now()) return hit.items;
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    if (Date.now() < gate_[kind].parked) throw oops('parked', kind);
    const tries = kind === 'sc'
      ? [['scsearch' + limit + ':' + q, []]]
      : [
        [ytBase() + '/search?q=' + encodeURIComponent(q) + '#songs', ['--playlist-end', String(limit)]],   // YouTube Music's "Songs" results
        ['ytsearch' + limit + ':' + q, []]                                                                // plain YouTube search, if that found nothing
      ];
    let last = null;
    for (const [target, extra] of tries) {
      const r = await jobs.run(() => run(state.bin, [...baseArgs(), '--flat-playlist', '-J', ...extra, '--', target], { timeout: 35000 }));
      if (r.code === 0) {
        let j = null; try { j = JSON.parse(r.out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { /* no JSON */ }
        const seen = new Set(), items = ((j && j.entries) || []).map((e) => toItem(e, kind)).filter((x) => x && !seen.has(x.id) && seen.add(x.id)).slice(0, limit);
        if (items.length) { searches.set(key, { items, until: Date.now() + 600_000 }); if (searches.size > 200) searches.delete(searches.keys().next().value); return items; }
      } else { last = explain(r.err || r.spawnError || (r.timedOut ? 'timed out' : ''), kind); console.warn('  [music] ' + kind + ' search: ' + firstError(r.err || r.spawnError || 'timed out')); }
    }
    if (last) throw last;
    return [];
  }

  /* ---- finding where a song's audio is ---- */
  const urls = new Map(), pending = new Map(), failed = new Map();
  const gate_ = { yt: { streak: 0, parked: 0 }, sc: { streak: 0, parked: 0 } };    // each site is paused on its own
  const pick = (h) => { const o = {}; for (const k of ['User-Agent', 'Accept', 'Accept-Language', 'Origin', 'Referer', 'Sec-Fetch-Mode']) { const v = h && (h[k] || h[k.toLowerCase()]); if (typeof v === 'string' && v.length < 400) o[k] = v; } return o; };
  function readInfo(out, kind) {
    let j; try { j = JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { return null; }
    const f = j && (j.url ? j : (j.requested_formats || []).find((x) => x && x.url));
    if (!f || !/^https?:\/\//i.test(f.url)) return null;
    if (f.protocol && !/^https?$/i.test(f.protocol)) return null;   // streaming playlists (m3u8) can't be handed over as one file
    if (kind === 'sc' && /preview/i.test(String(f.format_id || ''))) return null;
    const exp = Number((/[?&]expire=(\d+)/.exec(f.url) || [])[1]) * 1000;
    const until = Math.min(Date.now() + (kind === 'sc' ? 20 : 30) * 60_000, exp ? exp - 120_000 : Infinity);
    return { url: f.url, headers: pick(f.http_headers), ext: f.ext || '', size: Number(f.filesize || f.filesize_approx) || 0, until };
  }
  function giveUp(kind, e) {
    const g = gate_[kind], name = kind === 'sc' ? 'SoundCloud' : 'YouTube';
    if (e.code === 'blocked' && ++g.streak >= 4) { g.parked = Date.now() + PARK_MS; g.streak = 0; console.warn('  [music] ' + name + ' keeps blocking this server. Pausing it for ' + Math.round(PARK_MS / 60000) + ' minutes.'); }
  }
  async function doResolve(id) {
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    const kind = kindOf(id), errs = [];
    if (kind === 'sc') {
      const r = await run(state.bin, [...baseArgs(), '-j', '-f', FORMAT.sc, '--', 'https://api.soundcloud.com/tracks/' + id.slice(3)], { timeout: 45000 });
      if (r.code === 0) { const info = readInfo(r.out, 'sc'); if (info) { gate_.sc.streak = 0; urls.set(id, info); if (urls.size > 300) urls.delete(urls.keys().next().value); return info; } errs.push(oops('failed')); }
      else { const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : ''); console.warn('  [music] ' + id + ': ' + firstError(why)); errs.push(explain(why, 'sc')); }
    } else {
      const deadline = Date.now() + 60_000;
      for (const client of clients) {
        if (Date.now() > deadline) break;
        const args = [...baseArgs(), '-j', '-f', FORMAT.yt, ...(client === 'default' ? [] : ['--extractor-args', 'youtube:player_client=' + client]), '--', ytBase() + '/watch?v=' + id];
        const r = await run(state.bin, args, { timeout: 45000 });
        if (r.code === 0) { const info = readInfo(r.out, 'yt'); if (info) { gate_.yt.streak = 0; urls.set(id, info); if (urls.size > 300) urls.delete(urls.keys().next().value); return info; } errs.push(oops('failed')); continue; }
        const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : '');
        console.warn('  [music] ' + id + ' (' + client + '): ' + firstError(why));
        const e = explain(why, 'yt'); errs.push(e);
        if (e.code === 'unavailable') break;                           // no other client will fix a removed video
      }
    }
    const e = errs.find((x) => x.code === 'unavailable' || x.code === 'preview') || errs.find((x) => x.code === 'blocked') || errs.find((x) => x.code === 'outdated') || errs[0] || oops('failed');
    giveUp(kind, e);
    failed.set(id, { at: Date.now(), err: e }); if (failed.size > 300) failed.delete(failed.keys().next().value);
    throw e;
  }
  function resolve(id) {
    const hit = urls.get(id); if (hit && hit.until > Date.now()) return Promise.resolve(hit);
    const bad = failed.get(id); if (bad && Date.now() - bad.at < 60_000) return Promise.reject(bad.err);
    if (Date.now() < gate_[kindOf(id)].parked) return Promise.reject(oops('parked', kindOf(id)));
    if (pending.has(id)) return pending.get(id);
    const p = jobs.run(() => doResolve(id)).finally(() => pending.delete(id));
    pending.set(id, p); return p;
  }

  /* ---- sending the audio, a piece at a time ---- */
  const fetchPart = (info, start, end, signal) => fetch(info.url, { headers: { ...info.headers, 'Accept-Encoding': 'identity', Range: `bytes=${start}-${end}` }, signal, redirect: 'follow' });
  const drain = (res, signal) => new Promise((ok, no) => { const off = () => { res.off('drain', y); res.off('close', n); signal.removeEventListener('abort', n); }, y = () => { off(); ok(); }, n = () => { off(); no(new Error('closed')); }; res.once('drain', y); res.once('close', n); signal.addEventListener('abort', n); });
  const mime = (info, up) => (info.ext === 'm4a' || info.ext === 'mp4' ? 'audio/mp4' : info.ext === 'mp3' ? 'audio/mpeg' : info.ext === 'webm' ? 'audio/webm' : info.ext === 'opus' || info.ext === 'ogg' ? 'audio/ogg' : (up && up.headers.get('content-type')) || 'audio/mpeg');
  function readRange(h) {
    if (!h) return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(h).trim());
    if (!m || (m[1] === '' && m[2] === '')) return 'bad';
    if (m[1] !== '' && m[2] !== '' && Number(m[2]) < Number(m[1])) return 'bad';
    return m[1] === '' ? { suffix: Number(m[2]) } : { start: Number(m[1]), end: m[2] === '' ? Infinity : Number(m[2]) };
  }
  const totalOf = (r) => {
    if (r.status === 206) { const m = /bytes (\d+)-(\d+)\/(\d+|\*)/.exec(r.headers.get('content-range') || ''); return m ? { from: +m[1], total: m[3] === '*' ? 0 : +m[3] } : { from: 0, total: 0 }; }
    return { from: 0, total: Number(r.headers.get('content-length')) || 0 };
  };

  app.get('/api/music/search', async (req, reply) => {
    const q = String((req.query && req.query.q) || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 120);
    const limit = Math.max(1, Math.min(25, Number(req.query && req.query.limit) || 10));
    if (!q) return reply.code(400).send({ error: 'Type something to search for.', code: 'bad_query' });
    if (limited(req.ip)) { const e = oops('limit'); return reply.code(e.http).send({ error: e.message, code: e.code }); }
    const kind = req.query && req.query.source === 'sc' ? 'sc' : 'yt';
    try { const items = await search(q, limit, kind); reply.header('Cache-Control', 'private, max-age=300'); return { items }; }
    catch (e) { return reply.code(e.http || 502).send({ error: e.message || MSG.failed, code: e.code || 'failed' }); }
  });

  /* ---- SoundCloud profiles and albums (through yt-dlp's own SoundCloud code) ---- */
  const lists = new Map(), listPending = new Map();
  const SC_USER = /^[A-Za-z0-9_-]{1,60}$/, SC_SET = /^([A-Za-z0-9_-]{1,60})\/sets\/([A-Za-z0-9_:-]{1,120})$/;
  const parseJson = (out) => { try { return JSON.parse(String(out).trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { return null; } };
  async function scJson(key, args, ttl, timeout = 60000) {
    const hit = lists.get(key); if (hit && hit.until > Date.now()) return hit.v;
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    if (Date.now() < gate_.sc.parked) throw oops('parked', 'sc');
    if (listPending.has(key)) return listPending.get(key);
    const p = jobs.run(() => run(state.bin, [...baseArgs(), ...args], { timeout })).then((r) => {
      if (r.code !== 0) { const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : ''); console.warn('  [music] sc ' + key + ': ' + firstError(why)); const e = explain(why, 'sc'); giveUp('sc', e); throw e; }
      const j = parseJson(r.out); if (!j) throw oops('failed');
      gate_.sc.streak = 0; lists.set(key, { v: j, until: Date.now() + ttl }); if (lists.size > 150) lists.delete(lists.keys().next().value);
      return j;
    }).finally(() => listPending.delete(key));
    listPending.set(key, p); return p;
  }
  const scUserName = (j, fallback) => String((j && j.title) || fallback).replace(/\s*\((?:All|Tracks|Albums|Sets|Reposts|Likes)\)\s*$/i, '').trim().slice(0, 80) || fallback;
  app.get('/api/music/catalog/sc/user', async (req, reply) => {
    const name = String((req.query && req.query.name) || '');
    if (!SC_USER.test(name)) return reply.code(400).send({ error: 'That is not a SoundCloud profile name.', code: 'bad_id' });
    if (limited(req.ip)) { const e = oops('limit'); return reply.code(e.http).send({ error: e.message, code: e.code }); }
    const base = 'https://soundcloud.com/' + name;
    const [tr, al] = await Promise.allSettled([
      scJson('u|' + name + '|t', ['--flat-playlist', '-J', '--playlist-end', '50', '--', base + '/tracks'], 900_000),
      scJson('u|' + name + '|a', ['--flat-playlist', '-J', '--playlist-end', '30', '--', base + '/albums'], 900_000)
    ]);
    if (tr.status === 'rejected' && al.status === 'rejected') { const e = tr.reason; return reply.code(e.http || 502).send({ error: e.message || MSG.failed, code: e.code || 'failed' }); }
    const who = scUserName(tr.status === 'fulfilled' ? tr.value : al.value, name), seen = new Set();
    const tracks = (tr.status === 'fulfilled' ? tr.value.entries || [] : []).map((e) => toItem(e, 'sc')).filter((x) => x && !seen.has(x.id) && seen.add(x.id)).map((x) => ({ ...x, artist: x.artist || who, artistId: x.artistId || name }));
    const albums = (al.status === 'fulfilled' ? al.value.entries || [] : []).map((e) => {
      const m = /^https?:\/\/(?:www\.)?soundcloud\.com\/(.+)$/i.exec(String((e && (e.url || e.webpage_url)) || '')), id = m ? m[1].replace(/[?#].*$/, '') : '';
      return SC_SET.test(id) && e.title ? { id, title: String(e.title).replace(/\s+/g, ' ').trim().slice(0, 160), artist: who, artistId: name, year: '', art: '' } : null;
    }).filter(Boolean);
    reply.header('Cache-Control', 'private, max-age=300');
    return { name, display: who, tracks, albums };
  });
  app.get('/api/music/catalog/sc/set', async (req, reply) => {
    const id = String((req.query && req.query.id) || ''), m = SC_SET.exec(id);
    if (!m) return reply.code(400).send({ error: 'That is not a SoundCloud album.', code: 'bad_id' });
    if (limited(req.ip)) { const e = oops('limit'); return reply.code(e.http).send({ error: e.message, code: e.code }); }
    try {
      /* every song in the set is read once (only its plain-file version, so it stays quick); songs with no full version are kept in the list but are skipped when played */
      const j = await scJson('s|' + id, ['-J', '--ignore-no-formats-error', '--extractor-args', 'soundcloud:formats=http_*', '--playlist-end', '40', '--', 'https://soundcloud.com/' + id], 1_800_000, 90000);
      const seen = new Set(), by = String(j.uploader || '').trim().slice(0, 80);
      const tracks = (j.entries || []).map((e) => toItem(e, 'sc')).filter((x) => x && !seen.has(x.id) && seen.add(x.id)).map((x) => ({ ...x, artist: x.artist || by, artistId: x.artistId || m[1] }));
      if (!tracks.length) throw oops('unavailable', 'sc');
      const date = String(j.release_date || j.upload_date || '');
      reply.header('Cache-Control', 'private, max-age=600');
      return { id, title: String(j.title || '').slice(0, 160), artist: by || (tracks[0] && tracks[0].artist) || '', artistId: m[1], year: /^\d{4}/.test(date) ? date.slice(0, 4) : '', art: thumbOf(j, '', 'sc') || (tracks[0] && tracks[0].art) || '', kind: String(j.album_type || 'album').toLowerCase(), tracks };
    } catch (e) { return reply.code(e.http || 502).send({ error: e.message || MSG.failed, code: e.code || 'failed' }); }
  });

  app.get('/api/music/stream', async (req, reply) => {
    const id = String((req.query && req.query.id) || '');
    if (!ID_OK(id)) return reply.code(400).send({ error: 'That is not a song id.', code: 'bad_id' });
    const range = readRange(req.headers.range);
    if (range === 'bad') return reply.code(416).send({ error: 'Bad range', code: 'bad_range' });
    const cached = urls.get(id);
    if (!(cached && cached.until > Date.now()) && limited(req.ip)) { const e = oops('limit'); return reply.code(e.http).send({ error: e.message, code: e.code }); }
    let info;
    try { info = await resolve(id); } catch (e) { return reply.code(e.http || 502).send({ error: e.message || MSG.failed, code: e.code || 'failed' }); }

    const res = reply.raw, ac = new AbortController();
    res.on('close', () => ac.abort());
    let start = range ? range.start || 0 : 0, end = range && range.end !== undefined ? range.end : Infinity, first = null, upFrom = 0, total = 0;
    try {
      if (range && range.suffix !== undefined) {                       // "the last N bytes": learn the size first
        const probe = await fetchPart(info, 0, 0, ac.signal); total = totalOf(probe).total; await probe.body?.cancel();
        if (!total) return reply.code(416).send({ error: 'Cannot seek in this file.', code: 'bad_range' });
        start = Math.max(0, total - range.suffix); end = total - 1;
      }
      for (let attempt = 0; attempt < 2; attempt++) {
        first = await fetchPart(info, start, Math.min(end, start + CHUNK - 1), ac.signal);
        if (first.ok) break;
        await first.body?.cancel();
        if (first.status === 416) { const cr = first.headers.get('content-range'); if (cr) reply.header('Content-Range', cr); return reply.code(416).send({ error: 'Out of range', code: 'bad_range' }); }
        if (attempt === 0 && [403, 404, 410].includes(first.status)) { urls.delete(id); info = await resolve(id); continue; }   // the address went stale: ask for a fresh one
        return reply.code(502).send({ error: 'YouTube would not hand over the audio (' + first.status + ').', code: 'failed' });
      }
      ({ from: upFrom, total } = totalOf(first));
      if (total && start >= total) { await first.body?.cancel(); reply.hijack(); res.writeHead(416, { 'Content-Range': 'bytes */' + total }); res.end(); return; }
    } catch (e) {
      if (ac.signal.aborted) return reply;
      const x = oops('failed'); return reply.code(x.http).send({ error: x.message, code: x.code });
    }

    const last = total ? Math.min(end, total - 1) : Infinity;
    const head = { 'Content-Type': mime(info, first), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' };
    if (total) { head['Content-Length'] = String(last - start + 1); if (range) head['Content-Range'] = `bytes ${start}-${last}/${total}`; }
    reply.hijack();
    res.writeHead(range && total ? 206 : 200, head);
    if (req.method === 'HEAD') { await first.body?.cancel(); res.end(); return; }

    let pos = start, cur = first, curFrom = upFrom, stalls = 0;
    try {
      while (pos <= last) {
        const before = pos;
        for await (const piece of cur.body) {
          let buf = Buffer.from(piece); const from = curFrom; curFrom += buf.length;
          if (curFrom <= pos) continue;                                     // the server ignored our range: skip what we already sent
          if (from < pos) buf = buf.subarray(pos - from);
          if (pos + buf.length - 1 > last) buf = buf.subarray(0, last - pos + 1);
          if (!res.write(buf)) await drain(res, ac.signal);
          pos += buf.length;
          if (pos > last) break;
        }
        if (pos > last || !total) break;
        stalls = pos === before ? stalls + 1 : 0; if (stalls > 1) throw new Error('stalled');
        cur = await fetchPart(info, pos, Math.min(last, pos + CHUNK - 1), ac.signal);
        if (!cur.ok) throw new Error('upstream ' + cur.status);
        curFrom = totalOf(cur).from;
      }
      res.end();
    } catch { res.destroy(); }                                              // the browser notices and asks again from where it got to
    return reply;
  });

  /* YouTube Music's own catalog (songs, albums, artists, covers) is its own file */
  const ytm = registerYtMusic(app, { env, limited });
  return { status: async () => ({ ...(await status()), ytmusic: await ytm.status() }) };
}
