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

  Setting it up (see GUIDE.md, "Music with yt-dlp"):   npm run music:install      (downloads yt-dlp into the "bin" folder)
  Everything else is optional and lives in .env (see .env.example):
    YT_DLP_PATH            where yt-dlp is, if it is somewhere unusual
    YT_DLP_COOKIES         a cookies.txt file, for when YouTube says "confirm you're not a bot"
    YT_DLP_ARGS            extra yt-dlp options, separated by spaces (for example:  --proxy http://127.0.0.1:8080)
    YT_DLP_CLIENTS         YouTube "player" clients to try, ONE AT A TIME like x8rr's music API does (default: default,web_embedded,tv,android_vr,web_safari,mweb,ios)
    YT_DLP_MAX_JOBS        how many yt-dlp runs at once (default 2; each one uses about 75 MB of memory)
    YT_DLP_PARK_MS         pause after repeated bot checks (default 300000 = 5 minutes)
    YTM_BASE               the YouTube Music address (default https://music.youtube.com)
    MUSIC_RATE_LIMIT       songs/searches per visitor per 10 minutes (default 150)

  Only a plain 11-character YouTube video id ever reaches yt-dlp, and the audio address it returns is used only by the server.
*/
import { spawn } from 'node:child_process';
import { createBreakers, UNREACHABLE } from './breaker.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerYtMusic } from './ytmusic.js';
import { tidy, songsFromUploads, pickMatch, CATALOG_MAX_S } from './music-rules.js';

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const SC_ID = /^sc:(\d{3,14})$/;                 // a SoundCloud track: "sc:" and its number
const NEEDS_JS = '2025.11.12';                 // from this yt-dlp version on, YouTube needs a JavaScript runtime (we lend it Node)
const CHUNK = 10 * 1024 * 1024;                // YouTube slows big un-ranged downloads, so the audio is fetched in 10 MB pieces
const THUMB = /^https:\/\/[a-z0-9.-]+\.(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com)\//i;
const FORMAT = {
  yt: 'bestaudio[ext=m4a][protocol=https]/bestaudio[protocol=https]/bestaudio'
  // SoundCloud has no single format filter: its songs are classified from yt-dlp's whole list of formats (see scOffer)
};
export const MUSIC_FORMAT = FORMAT;
const ID_OK = (id) => YT_ID.test(id) || SC_ID.test(id);
const kindOf = (id) => (id.startsWith('sc:') ? 'sc' : 'yt');

const fail = (code, message, http = 502, detail = '') => Object.assign(new Error(message), { code, http, detail });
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
const oops = (code, kind = 'yt', detail = '') => fail(code, MSG[code].replace('{site}', SITE[kind] || 'YouTube'), HTTP[code], detail);
const sendErr = (reply, e) => reply.code(e.http || 502).send({ error: e.message || MSG.failed, code: e.code || 'failed', detail: e.detail || '' });

/* Turns yt-dlp's complaint into one of the plain messages above. */
function explain(text, kind = 'yt') {
  const e = explain1(text, kind); e.detail = firstError(text); return e;
}
function explain1(text, kind) {
  const t = String(text || '');
  if (kind === 'sc') {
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

export function registerMusic(app, { env, root, breakers }) {
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const state = { bin: '', version: '', at: 0, p: null };
  const ytBase = () => { const b = env('YTM_BASE').replace(/\/+$/, ''); return /^https?:\/\//i.test(b) ? b : 'https://music.youtube.com'; };
  const clients = (env('YT_DLP_CLIENTS') || 'default,web_embedded,tv,android_vr,web_safari,mweb,ios').split(',').map((s) => s.trim()).filter((s) => /^[a-z_]+$/.test(s));
  const PARK_MS = Number(env('YT_DLP_PARK_MS')) || 300000;
  const jobs = gate(Math.max(1, Math.min(8, Number(env('YT_DLP_MAX_JOBS')) || 2)), 24);
  /* Each site is paused on its own when it keeps blocking or can't be reached (see breaker.js). */
  const br = breakers || createBreakers();
  const BR = { yt: 'music:yt', sc: 'music:sc' };
  br.config(BR.yt, { openAfter: 4, openMs: PARK_MS, longMs: PARK_MS, label: 'YouTube' }).config(BR.sc, { openAfter: 4, openMs: PARK_MS, longMs: PARK_MS, label: 'SoundCloud' });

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
    return { id, title, artist: String(who).replace(/\s*-\s*Topic$/i, '').replace(/\s+/g, ' ').trim().slice(0, 100), dur: Math.round(Number(e.duration) || 0), art: thumbOf(e, id, kind) };
  }
  /* One search through yt-dlp. YouTube: YouTube Music's own "Songs" list first, then plain YouTube if that had nothing. SoundCloud: its own search.
     Every list is cleaned with x8rr's rules (server/music-rules.js): no sped-up / karaoke / live copies unless asked for, no mixes or hour-long uploads, one entry per song. */
  async function search(q, limit, kind, copies = false) {   // copies: keep every upload of the same song (looking a song up may need to skip a sample)
    const key = kind + '|' + limit + '|' + q.toLowerCase() + (copies ? '|copies' : ''), hit = searches.get(key);
    if (hit && hit.until > Date.now()) return hit.items;
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    if (br.paused(BR[kind])) throw oops('parked', kind);
    const more = kind === 'sc' ? Math.min(12, limit + 4) : Math.min(40, limit * 2 + 4);   // ask for a few extra: copies and mixes are thrown away afterwards (SoundCloud is slow per result, so only a few)
    const tries = kind === 'sc'
      ? [['scsearch' + more + ':' + q, [], 'upload']]
      : [
        [ytBase() + '/search?q=' + encodeURIComponent(q) + '#songs', ['--playlist-end', String(more)], 'catalog'],   // YouTube Music's "Songs" results
        ['ytsearch' + more + ':' + q + ' audio', [], 'upload']                                                       // plain YouTube search, if that found nothing
      ];
    let last = null;
    for (const [target, extra, how] of tries) {
      const r = await jobs.run(() => run(state.bin, [...baseArgs(), '--flat-playlist', '-J', ...extra, '--', target], { timeout: kind === 'sc' ? 40000 : 35000 }));
      if (r.code === 0) {
        let j = null; try { j = JSON.parse(r.out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { /* no JSON */ }
        const seen = new Set(), all = ((j && j.entries) || []).map((e) => toItem(e, kind)).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
        const items = (how === 'catalog' ? tidy(all, q, CATALOG_MAX_S) : songsFromUploads(all, q, copies)).slice(0, limit);
        if (items.length) { searches.set(key, { items, until: Date.now() + 600_000 }); if (searches.size > 200) searches.delete(searches.keys().next().value); return items; }
      } else { last = explain(r.err || r.spawnError || (r.timedOut ? 'timed out' : ''), kind); console.warn('  [music] ' + kind + ' search: ' + firstError(r.err || r.spawnError || 'timed out')); }
    }
    if (last) throw last;
    return [];
  }

  /* The audio for a song we only know by name: the first result that agrees on ARTIST, SONG, VERSION and LENGTH (x8rr's rule), or nothing at all.
     YouTube Music's own song list is asked first; when it has nothing, YouTube uploads are searched with the exact title in quotes, one artist at a time. */
  const finds = new Map();
  async function find(kind, artist, title, dur) {
    const key = [kind, artist, title, dur].join('|').toLowerCase(), hit = finds.get(key);
    if (hit && hit.until > Date.now()) return hit.item;
    const q = (artist + ' ' + title).trim();
    let item = null, err = null;
    const attempt = async (fn) => { try { return await fn(); } catch (e) { err = err || e; return null; } };
    if (kind === 'sc') {
      /* Paid-only SoundCloud songs have a 30-second sample instead of the song, and an upload can be gone. So up to three matching uploads are OPENED here (the same step playing does,
         and its answer is kept), and the first one that really has the song is the match. */
      const list = await attempt(() => search(q, 8, 'sc', true)) || [], skip = new Set();
      let sample = false;
      for (let n = 0; n < 3 && !item; n++) {
        const cand = pickMatch(list.filter((x) => !skip.has(x.id)), { artist, title, dur }, 'upload');
        if (!cand) break;
        skip.add(cand.id);
        try { await resolve(cand.id); item = cand; }
        catch (e) {
          if (e.code === 'preview') sample = true;
          else if (!['unavailable', 'failed'].includes(e.code)) { err = err || e; break; }     // blocked, paused, yt-dlp missing...: the site is the problem, not this upload
        }
      }
      if (!item && sample && !err) err = oops('preview', 'sc');
    }
    else {
      // YouTube Music's own list (it marks which copy is explicit) first, then yt-dlp's search of the same site
      item = pickMatch(await ytm.copies(q, 12).catch(() => null) || [], { artist, title, dur }, 'catalog');     // (a problem here is not the answer: yt-dlp is asked next)
      if (!item) item = pickMatch(await attempt(() => search(q, 12, 'yt')) || [], { artist, title, dur }, 'catalog');
      if (!item) {
        const exact = String(title).replace(/[([][^)\]]*[)\]]/g, ' ').split(/\s[-–—]\s/)[0].replace(/"/g, '').trim() || title;
        const who = String(artist).split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i).map((x) => x.trim().replace(/"/g, '')).filter(Boolean).slice(0, 2);
        for (const n of who) {
          const list = await attempt(() => search('"' + exact + '" "' + n + '"', 8, 'yt')); item = pickMatch(list || [], { artist, title, dur }, 'upload'); if (item) break;
        }
      }
    }
    if (!item && err && !['none', 'failed'].includes(err.code)) throw err;     // the site itself was the problem (blocked, not installed ...), not the song
    finds.set(key, { item, until: Date.now() + (item ? 1_800_000 : 120_000) }); if (finds.size > 300) finds.delete(finds.keys().next().value);
    return item;
  }

  /* ---- finding where a song's audio is ---- */
  const urls = new Map(), pending = new Map(), failed = new Map();
  const pick = (h) => { const o = {}; for (const k of ['User-Agent', 'Accept', 'Accept-Language', 'Origin', 'Referer', 'Sec-Fetch-Mode']) { const v = h && (h[k] || h[k.toLowerCase()]); if (typeof v === 'string' && v.length < 400) o[k] = v; } return o; };
  function infoFrom(f, kind) {
    if (!f || typeof f.url !== 'string' || !/^https?:\/\//i.test(f.url)) return null;
    if (f.protocol && !/^https?$/i.test(f.protocol)) return null;   // streaming playlists (m3u8) can't be handed over as one file
    if (kind === 'sc' && /preview/i.test(String(f.format_id || ''))) return null;
    const exp = Number((/[?&]expire=(\d+)/.exec(f.url) || [])[1]) * 1000;
    const until = Math.min(Date.now() + (kind === 'sc' ? 20 : 30) * 60_000, exp ? exp - 120_000 : Infinity);
    return { url: f.url, headers: pick(f.http_headers), ext: f.ext || '', size: Number(f.filesize || f.filesize_approx) || 0, until };
  }
  function readInfo(out, kind) {
    let j; try { j = JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { return null; }
    return infoFrom(j && (j.url ? j : (j.requested_formats || []).find((x) => x && x.url)), kind);
  }
  /* What a SoundCloud song really offers, from yt-dlp's full list of formats. There are three different answers, and each needs its own handling:
       whole  - a plain audio file: played straight from SoundCloud
       pieces - only "streaming playlist" (HLS) copies: yt-dlp downloads the song itself and District plays that file
       sample - only the 30-second preview of a paid-only song: this upload can't be used, so another one is tried */
  function scOffer(out) {
    let j; try { j = JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('{')).pop() || ''); } catch { return {}; }
    const all = (j && Array.isArray(j.formats) ? j.formats : []).filter((f) => f && typeof f.url === 'string' && /^https?:\/\//i.test(f.url));
    const full = all.filter((f) => !/preview/i.test(String(f.format_id || '')));      // yt-dlp lists the worst format first, so the last one is the best
    const whole = full.filter((f) => !f.protocol || /^https?$/i.test(f.protocol));
    return { whole: whole.length ? infoFrom(whole[whole.length - 1], 'sc') : null, pieces: full.length > 0, sample: all.length > 0 && full.length === 0 };
  }
  function giveUp(kind, e) {
    const name = SITE[kind];
    if (e.code === 'blocked' || (e.code === 'failed' && UNREACHABLE.test(e.detail || ''))) {
      const unreachable = e.code === 'failed';
      if (br.bad(BR[kind], e.detail || e.message, { long: unreachable })) console.warn('  [music] ' + name + (unreachable ? ' can’t be reached from this server.' : ' keeps blocking this server.') + ' Pausing it for ' + Math.round(PARK_MS / 60000) + ' minutes.');
    } else if (e.code === 'unavailable' || e.code === 'preview') br.ok(BR[kind]);    // the site answered; this one song just can't be played
    else br.neutral(BR[kind]);
  }
  async function doResolve(id) {
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    const kind = kindOf(id), errs = [], said = [];
    if (kind === 'sc') {
      const r = await run(state.bin, [...baseArgs(), '-J', '--', 'https://api.soundcloud.com/tracks/' + id.slice(3)], { timeout: 45000 });
      if (r.code === 0) {
        const o = scOffer(r.out);
        if (o.whole) { br.ok(BR.sc); urls.set(id, o.whole); if (urls.size > 300) urls.delete(urls.keys().next().value); return o.whole; }
        if (o.pieces) { br.ok(BR.sc); const info = { saved: true, ext: 'mp3', size: 0, headers: {}, url: '', until: Date.now() + 20 * 60_000 }; urls.set(id, info); if (urls.size > 300) urls.delete(urls.keys().next().value); return info; }
        errs.push(o.sample ? oops('preview', 'sc') : oops('failed', 'sc'));
        if (!o.sample) said.push('yt-dlp found no audio formats for this song');
      }
      else { const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : ''); console.warn('  [music] ' + id + ': ' + firstError(why)); errs.push(explain(why, 'sc')); said.push(firstError(why)); }
    } else {
      const deadline = Date.now() + 75_000;
      for (const client of clients) {
        if (Date.now() > deadline) break;
        const args = [...baseArgs(), '-j', '-f', FORMAT.yt, ...(client === 'default' ? [] : ['--extractor-args', 'youtube:player_client=' + client]), '--', ytBase() + '/watch?v=' + id];
        const r = await run(state.bin, args, { timeout: 45000 });
        if (r.code === 0) { const info = readInfo(r.out, 'yt'); if (info) { br.ok(BR.yt); urls.set(id, info); if (urls.size > 300) urls.delete(urls.keys().next().value); return info; } errs.push(oops('failed')); continue; }
        const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : '');
        console.warn('  [music] ' + id + ' (' + client + '): ' + firstError(why));
        const e = explain(why, 'yt'); errs.push(e); said.push(client + ': ' + firstError(why));
        if (e.code === 'unavailable') break;                           // no other client will fix a removed video
      }
    }
    const e = errs.find((x) => x.code === 'unavailable' || x.code === 'preview') || errs.find((x) => x.code === 'blocked') || errs.find((x) => x.code === 'outdated') || errs[0] || oops('failed');
    e.detail = said.join(' | ').slice(0, 600) || e.detail || '';
    giveUp(kind, e);
    failed.set(id, { at: Date.now(), err: e }); if (failed.size > 300) failed.delete(failed.keys().next().value);
    throw e;
  }
  function resolve(id) {
    const hit = urls.get(id); if (hit && hit.until > Date.now()) return Promise.resolve(hit);
    const bad = failed.get(id); if (bad && Date.now() - bad.at < 60_000) return Promise.reject(bad.err);
    if (pending.has(id)) return pending.get(id);
    const kind = kindOf(id);
    if (!br.allow(BR[kind], { single: true }).ok) return Promise.reject(oops('parked', kind));    // paused; after the pause one song is let through as a test
    const p = jobs.run(() => doResolve(id)).catch((e) => { br.neutral(BR[kind]); throw e; }).finally(() => pending.delete(id));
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

  /* ---- the safety net: yt-dlp downloads the song itself, and we play that file ----
     Some songs cannot be streamed straight from the address yt-dlp finds (the address is refused, or it is a "playlist" stream like many SoundCloud tracks).
     yt-dlp can still download them, so the whole song is saved in a temporary folder, played from there, and thrown away after a while. (x8rr's music API works this way too.) */
  const TMP = path.join(root, 'data', 'music-tmp');
  const FILE_FORMAT = { yt: 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best', sc: 'bestaudio[protocol=http][format_id!*=preview]/bestaudio[ext=mp3][format_id!*=preview]/bestaudio[format_id!*=preview]' };
  const AUDIO_TYPE = { m4a: 'audio/mp4', mp4: 'audio/mp4', webm: 'audio/webm', opus: 'audio/ogg', ogg: 'audio/ogg', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac' };
  const files = new Map(), filing = new Map();
  const nameOf = (id) => id.replace(/[^A-Za-z0-9_-]/g, '_');
  const dropFiles = (base) => { try { for (const x of fs.readdirSync(TMP)) if (x.startsWith(base + '.')) fs.rmSync(path.join(TMP, x), { force: true }); } catch { /* nothing there */ } };
  function sweep() {
    const now = Date.now();
    for (const [id, f] of files) if (f.until < now || !fs.existsSync(f.file)) { files.delete(id); dropFiles(nameOf(id)); }
    while (files.size > 25) { const id = files.keys().next().value; dropFiles(nameOf(id)); files.delete(id); }
  }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* fine */ }   // whatever an earlier run left behind
  setInterval(sweep, 120_000).unref();
  async function makeFile(id) {
    const st = await status(); if (!st.ytdlp) throw oops('missing');
    const kind = kindOf(id), base = nameOf(id), errs = [], said = [];
    fs.mkdirSync(TMP, { recursive: true });
    const target = kind === 'sc' ? 'https://api.soundcloud.com/tracks/' + id.slice(3) : ytBase() + '/watch?v=' + id;
    const sets = kind === 'sc' ? [[]] : clients.map((c) => (c === 'default' ? [] : ['--extractor-args', 'youtube:player_client=' + c]));
    const deadline = Date.now() + 150_000;
    for (const extra of sets) {
      if (Date.now() > deadline) break;
      dropFiles(base);
      const r = await run(state.bin, [...baseArgs(), '--no-progress', '--no-part', '--no-mtime', '--max-filesize', '80M', ...(kind === 'sc' ? ['-N', '4'] : []), '-f', FILE_FORMAT[kind], '-o', path.join(TMP, base + '.%(ext)s'), ...extra, '--', target], { timeout: 110000 });
      const name = (() => { try { return fs.readdirSync(TMP).find((x) => x.startsWith(base + '.') && !/\.(part|ytdl|temp)$/.test(x)); } catch { return ''; } })();
      const size = name ? fs.statSync(path.join(TMP, name)).size : 0;
      if (r.code === 0 && size > 0) {
        const rec = { file: path.join(TMP, name), ext: path.extname(name).slice(1).toLowerCase(), size, until: Date.now() + 20 * 60_000 };
        files.set(id, rec); sweep(); br.ok(BR[kind]); return rec;
      }
      const why = r.err || r.spawnError || (r.timedOut ? 'timed out' : size ? '' : 'it finished but saved nothing');
      console.warn('  [music] download ' + id + ': ' + firstError(why));
      const e = explain(why, kind); errs.push(e); said.push(firstError(why));
      if (['unavailable', 'preview', 'outdated'].includes(e.code)) break;
    }
    dropFiles(base);
    const e = errs.find((x) => x.code === 'unavailable' || x.code === 'preview') || errs.find((x) => x.code === 'blocked') || errs.find((x) => x.code === 'outdated') || errs[0] || oops('failed');
    e.detail = said.join(' | ').slice(0, 600) || e.detail || '';
    throw e;
  }
  function fileFor(id) {
    const hit = files.get(id); if (hit && hit.until > Date.now() && fs.existsSync(hit.file)) return Promise.resolve(hit);
    if (filing.has(id)) return filing.get(id);
    const p = jobs.run(() => makeFile(id)).finally(() => filing.delete(id));
    filing.set(id, p); return p;
  }
  /* sends a saved file, honouring "Range" so seeking works */
  function sendFile(rec, range, req, reply) {
    const size = rec.size; let start = 0, end = size - 1;
    if (range) {
      if (range.suffix !== undefined) start = Math.max(0, size - range.suffix);
      else { start = range.start || 0; if (range.end !== undefined && range.end !== Infinity) end = Math.min(end, range.end); }
    }
    if (start >= size || start > end) { reply.header('Content-Range', 'bytes */' + size); return reply.code(416).send({ error: 'Out of range', code: 'bad_range' }); }
    const head = { 'Content-Type': AUDIO_TYPE[rec.ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(end - start + 1) };
    if (range) head['Content-Range'] = `bytes ${start}-${end}/${size}`;
    const res = reply.raw; reply.hijack(); res.writeHead(range ? 206 : 200, head);
    if (req.method === 'HEAD') { res.end(); return reply; }
    const rs = fs.createReadStream(rec.file, { start, end });
    res.on('close', () => rs.destroy()); rs.on('error', () => res.destroy()); rs.pipe(res);
    return reply;
  }

  /* Plays the song straight from the address yt-dlp found. Gives back "fallback" when that did not work and the saved-file way should be tried. */
  async function viaAddress(id, info, range, req, reply) {
    const res = reply.raw, ac = new AbortController();
    res.on('close', () => ac.abort());
    let start = range ? range.start || 0 : 0, end = range && range.end !== undefined ? range.end : Infinity, first = null, upFrom = 0, total = 0;
    try {
      if (range && range.suffix !== undefined) {                       // "the last N bytes": learn the size first
        const probe = await fetchPart(info, 0, 0, ac.signal); total = totalOf(probe).total; await probe.body?.cancel();
        if (!total) return 'fallback';
        start = Math.max(0, total - range.suffix); end = total - 1;
      }
      for (let attempt = 0; attempt < 2; attempt++) {
        first = await fetchPart(info, start, Math.min(end, start + CHUNK - 1), ac.signal);
        if (first.ok) break;
        await first.body?.cancel();
        if (first.status === 416) { const cr = first.headers.get('content-range'); if (cr) reply.header('Content-Range', cr); return reply.code(416).send({ error: 'Out of range', code: 'bad_range' }); }
        if (attempt === 0 && [403, 404, 410].includes(first.status)) { urls.delete(id); info = await resolve(id); if (info.saved) return 'fallback'; continue; }   // the address went stale: ask for a fresh one
        console.warn('  [music] ' + id + ': the audio address answered ' + first.status + ' - trying a saved copy instead');
        return 'fallback';
      }
      if (!first || !first.ok) return 'fallback';
      ({ from: upFrom, total } = totalOf(first));
      if (total && start >= total) { await first.body?.cancel(); reply.hijack(); res.writeHead(416, { 'Content-Range': 'bytes */' + total }); res.end(); return reply; }
    } catch (e) {
      if (ac.signal.aborted) return reply;
      console.warn('  [music] ' + id + ': could not fetch the audio address (' + String((e && (e.cause && e.cause.code || e.message)) || e).slice(0, 80) + ') - trying a saved copy instead');
      return 'fallback';
    }

    const last = total ? Math.min(end, total - 1) : Infinity;
    const head = { 'Content-Type': mime(info, first), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' };
    if (total) { head['Content-Length'] = String(last - start + 1); if (range) head['Content-Range'] = `bytes ${start}-${last}/${total}`; }
    reply.hijack();
    res.writeHead(range && total ? 206 : 200, head);
    if (req.method === 'HEAD') { await first.body?.cancel(); res.end(); return reply; }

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
  }

  app.get('/api/music/stream', async (req, reply) => {
    const id = String((req.query && req.query.id) || '');
    if (!ID_OK(id)) return reply.code(400).send({ error: 'That is not a song id.', code: 'bad_id' });
    const range = readRange(req.headers.range);
    if (range === 'bad') return reply.code(416).send({ error: 'Bad range', code: 'bad_range' });
    const saved = files.get(id);
    if (saved && saved.until > Date.now() && fs.existsSync(saved.file)) return sendFile(saved, range, req, reply);       // a saved copy is already here
    const cached = urls.get(id);
    if (!(cached && cached.until > Date.now()) && limited(req.ip)) return sendErr(reply, oops('limit'));
    let info = null, why = null;
    try { info = await resolve(id); } catch (e) { why = e; }
    if (info && !info.saved) { const out = await viaAddress(id, info, range, req, reply); if (out !== 'fallback') return out; why = why || oops('failed'); }
    if (why && ['unavailable', 'preview', 'blocked', 'parked', 'missing', 'busy', 'limit', 'outdated'].includes(why.code)) return sendErr(reply, why);   // a saved copy would hit the same wall (or, for a sample, be nothing but the sample)
    try { return sendFile(await fileFor(id), range, req, reply); }
    catch (e) { return sendErr(reply, e.detail ? e : (why || e)); }
  });

  /* the same rules file, for the browser (Piped and the YouTube player look songs up with it too) */
  const RULES = fs.readFileSync(new URL('./music-rules.js', import.meta.url), 'utf8');
  app.get('/api/music/rules.js', async (req, reply) => reply.type('text/javascript; charset=utf-8').header('Cache-Control', 'public, max-age=3600').send(RULES));

  /* ---- finding a song by name: the first result that agrees on artist, song, version and length (see music-rules.js) ---- */
  app.get('/api/music/find', async (req, reply) => {
    const one = (k, n) => String((req.query && req.query[k]) || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
    const artist = one('artist', 100), title = one('title', 160), dur = Math.max(0, Math.min(3600, Math.round(Number(req.query && req.query.dur) || 0)));
    const kind = req.query && req.query.source === 'sc' ? 'sc' : 'yt';
    if (!title) return reply.code(400).send({ error: 'Which song?', code: 'bad_query' });
    if (limited(req.ip)) return sendErr(reply, oops('limit'));
    try {
      const item = await find(kind, artist, title, dur);
      if (!item) return reply.code(404).send({ error: kind === 'sc' ? 'That song isn’t on SoundCloud.' : 'That song wasn’t found on YouTube Music.', code: 'none' });
      reply.header('Cache-Control', 'private, max-age=300'); return { item };
    } catch (e) { return sendErr(reply, e); }
  });

  /* ---- the "Check music" report: does every step a song needs actually work on THIS computer? ----
     It uses the very same code as pressing play, so a step that fails here is the step that fails in the site. */
  const sniff = (b) => {
    if (b.length > 11 && b.subarray(4, 8).toString('latin1') === 'ftyp') return 'MP4/M4A audio';
    if (b.length > 3 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'WebM audio';
    if (b.subarray(0, 4).toString('latin1') === 'OggS') return 'Ogg audio';
    if (b.subarray(0, 3).toString('latin1') === 'ID3' || (b.length > 1 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'MP3 audio';
    if (b.subarray(0, 4).toString('latin1') === 'fLaC') return 'FLAC audio';
    if (b.subarray(0, 4).toString('latin1') === 'RIFF') return 'WAV audio';
    if (b.length && b[0] === 0x47) return 'a video-stream container (not plain audio)';
    if (/^\s*(<|#EXTM3U)/.test(b.subarray(0, 20).toString('latin1'))) return 'a web page or playlist, not audio';
    return '';
  };
  const isAudio = (what) => /^(MP4\/M4A|WebM|Ogg|MP3|FLAC|WAV) audio$/.test(String(what || ''));
  let checking = null, lastCheck = null;
  async function runCheck() {
    const steps = [], T = () => Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1) + ' s';
    const add = (group, ok, title, more = '', fix = '', warn = false) => steps.push({ group, ok, warn, title, more, fix });
    const why = (e) => [e && e.message, e && e.detail && 'Details: ' + e.detail].filter(Boolean).join('  ');
    const st = await status();
    if (!st.ytdlp) { add('yt-dlp', false, 'yt-dlp is not installed (or will not start) on this computer', '', 'Stop the site (Ctrl+C), run  npm run music:install  , then start the site again with  npm start.'); }
    else {
      add('yt-dlp', true, 'yt-dlp ' + st.version + ' is installed');
      const m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})/.exec(st.version), days = m ? (Date.now() - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000 : 0;
      if (days > 120) add('yt-dlp', true, 'This yt-dlp is about ' + Math.round(days / 30) + ' months old', 'YouTube changes often and old copies stop working.', 'Update it:  npm run music:install', true);
      add('yt-dlp', !!(versionAtLeast(st.version, NEEDS_JS) ? process.versions.node : true), 'Node ' + process.version + ' is lent to yt-dlp (it needs a JavaScript engine for YouTube)');
    }
    /* YouTube Music's own lists (the song, album and artist pages every source shares) */
    let t = T();
    try { const songs = await ytm.songs('daft punk one more time', 3); add('Lists', songs.length > 0, 'YouTube Music lists work (' + secs(t) + ')', songs.length ? 'first: ' + songs[0].title + ' — ' + songs[0].artist : 'It answered, but with no songs.'); }
    catch (e) { add('Lists', false, 'YouTube Music lists do not work', why(e), e.code === 'missing' ? 'Run  npm install  in the District folder, then start the site again.' : 'Songs still play, but the Music page falls back to Apple Music lists.'); }
    if (st.ytdlp) {
      for (const [kind, label, q] of [['sc', 'SoundCloud', 'daft punk one more time'], ['yt', 'YouTube', 'daft punk one more time']]) {
        let results = []; t = T();
        searches.delete(kind + '|5|' + q + (kind === 'sc' ? '|copies' : ''));   // SoundCloud: every upload of the song is listed, so a sample can be skipped the way playing does
        try { results = await search(q, 5, kind, kind === 'sc'); const first = results[0]; add(label, !!first, label + ' search finds songs (' + secs(t) + ')', first ? 'first: ' + first.title + (first.artist ? ' — ' + first.artist : '') : 'It answered, but with no songs.'); }
        catch (e) { add(label, false, label + ' search does not work', why(e)); continue; }
        if (!results.length) continue;
        /* A SoundCloud result can be a 30-second sample (paid-only songs) or gone, so up to four are tried one after another, the same way playing a song does. */
        const pool = results.slice(0, kind === 'sc' ? 4 : 1);
        let item = null, info = null;
        for (let k = 0; k < pool.length; k++) {
          const cand = pool[k]; t = T(); urls.delete(cand.id); failed.delete(cand.id);
          try { info = await jobs.run(() => doResolve(cand.id)); item = cand; break; }
          catch (e) {
            if (k < pool.length - 1 && ['preview', 'unavailable', 'failed'].includes(e.code)) { add(label, true, '“' + cand.title + (cand.artist ? ' — ' + cand.artist : '') + '” can’t be played from SoundCloud, so the next result is tried', why(e), '', true); continue; }
            add(label, false, label + ' cannot open a song' + (k ? ' (tried ' + (k + 1) + ' results)' : ''), why(e), e.code === 'outdated' ? 'Update yt-dlp:  npm run music:install' : e.code === 'blocked' || e.code === 'parked' ? 'The site is refusing this computer for now. Wait 10 minutes. If it keeps happening, see Docs → Music.' : '');
            break;
          }
        }
        if (!info) continue;
        add(label, true, label + ' can open a song (' + secs(t) + ')', info.saved ? 'This song only streams in pieces, so District saves a copy and plays that (it starts a few seconds later).' : 'format ' + (info.ext || '?') + (info.size ? ', ' + (info.size / 1048576).toFixed(1) + ' MB' : ''));
        let direct = false;
        if (!info.saved) {
          t = T();
          try {
            const r = await fetchPart(info, 0, 2047, AbortSignal.timeout(25000)), b = Buffer.from(await r.arrayBuffer()), kindOf2 = sniff(b);
            direct = r.ok && isAudio(kindOf2); add(label, direct, label + ' audio can be downloaded straight from the site (' + secs(t) + ')', direct ? 'It is ' + kindOf2 + ' (' + b.length + ' bytes, status ' + r.status + ')' : r.ok ? 'It answered, but not with audio' + (kindOf2 ? ': ' + kindOf2 : '') + '.' : 'The site refused the audio address (status ' + r.status + ').');
          } catch (e) { add(label, false, label + ' audio could not be downloaded straight from the site', String((e && (e.cause && e.cause.code || e.message)) || e).slice(0, 160)); }
        }
        if (!direct) {
          t = T();
          try { const rec = await jobs.run(() => makeFile(item.id)); const head = Buffer.alloc(16); const fd = fs.openSync(rec.file, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd); const what = sniff(head); add(label, isAudio(what), (info.saved ? 'The saved-copy way works' : 'The backup way works') + ': yt-dlp downloaded the song itself (' + secs(t) + ')', (rec.size / 1048576).toFixed(1) + ' MB, ' + (what || 'unknown type') + (isAudio(what) ? ' — songs will play this way' : ' — a browser can’t play this'), isAudio(what) ? '' : 'Install ffmpeg (sudo apt install ffmpeg), then try again.'); }
          catch (e) { add(label, false, 'The backup way (yt-dlp downloading the song itself) does not work either', why(e)); }
        }
      }
    }
    const bad = steps.filter((x) => !x.ok).length;
    return { when: Date.now(), ok: bad === 0, bad, steps };
  }
  /* one check at a time, and a result under 20 seconds old is reused (it makes real requests to YouTube and SoundCloud) */
  function check() {
    if (checking) return checking;
    if (lastCheck && Date.now() - lastCheck.when < 20_000) return Promise.resolve(lastCheck);
    checking = runCheck().then((r) => (lastCheck = r)).finally(() => { checking = null; });
    return checking;
  }
  app.get('/api/music/check', async (req, reply) => {
    if (limited(req.ip)) return sendErr(reply, oops('limit'));
    reply.header('Cache-Control', 'no-store'); return check();
  });

  /* YouTube Music's own catalog (songs, albums, artists, covers) is its own file */
  const ytm = registerYtMusic(app, { env, limited, breakers: br });
  return { status: async () => ({ ...(await status()), ytmusic: await ytm.status() }), check };
}
