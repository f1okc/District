/*
  Roblox page support: serves /blox/ (Roblox's own browser client, running inside the visitor's browser).

  What is where:
    data/roblox/app/webblox/                 the small host page (index.html, host.js, host.css, sw.js) from x8rr/webblox-built
    data/roblox/app/vendor/webblox/engine/   Roblox's engine (about 255 MB), downloaded from Roblox's own servers
    node_modules/@mercuryworkshop/epoxy-transport/dist/index.mjs   the browser-side tunnel client, served as /blox/epoxy.mjs

  None of those files are stored in District's repository. `npm run roblox:install` (scripts/roblox-install.mjs) fetches them.

  This is a Node port of server/blox.ts from x8rr/webblox-built. The rule that matters: EVERY answer under /blox/ is cross-origin
  isolated (COOP + COEP), because the engine runs on threads over shared memory. The page must be opened in its own tab, never in a frame.
*/
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

export const BLOX_PREFIX = '/blox/';
const HOST_FILES = new Set(['index.html', 'host.js', 'host.css', 'sw.js']);
const MIME = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.otf': 'font/otf', '.png': 'image/png', '.ttf': 'font/ttf', '.wasm': 'application/wasm'
};
// Engine content paths as Roblox's own file list writes them. Anything else is not something the engine asks for.
const ENGINE_PATH = /^[A-Za-z0-9_@ .()+-]+(?:\/[A-Za-z0-9_@ .()+-]+)*$/;

const isolated = (headers = {}) => ({
  ...headers,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff'
});

const statOf = p => { try { const s = fs.statSync(p); return s.isFile() ? s : null; } catch { return null; } };
const inside = (root, rel) => { const p = path.resolve(root, rel); return p.startsWith(root + path.sep) ? p : null; };

export function createRoblox({ root, epoxy }) {
  const appDir = path.join(root, 'data', 'roblox', 'app');
  const hostDir = path.join(appDir, 'webblox');
  const engineDir = path.join(appDir, 'vendor', 'webblox', 'engine');

  function readVersion() {
    try { return JSON.parse(fs.readFileSync(path.join(engineDir, 'version.json'), 'utf8')); } catch { return null; }
  }
  /** What the Roblox page shows: is everything here, and which engine version is it. */
  function status() {
    const v = readVersion();
    const host = [...HOST_FILES].every(f => statOf(path.join(hostDir, f)));
    const engine = !!(v && v.complete) && !!statOf(path.join(engineDir, 'WebClient.wasm')) && !!statOf(path.join(engineDir, 'PinnedFlags.json'));
    const tunnel = !!statOf(epoxy);
    return { host, engine, tunnel, installed: host && engine && tunnel, version: engine && v ? (v.version || v.clientVersionUpload || '') : '', fetchedAt: engine && v ? v.fetchedAt || '' : '' };
  }

  const end = (res, code, headers, body) => { if (res.headersSent) return res.destroy(); res.writeHead(code, headers); res.end(body); };
  const notFound = res => end(res, 404, isolated({ 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }), 'Not found');

  // Revalidated on every load (no-cache + last-modified): the engine keeps the same paths across versions, so a cached
  // WebClient.js must never outlive the WebClient.wasm it was built with.
  function serveFile(req, res, file) {
    const st = statOf(file); if (!st) return false;
    const headers = { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache', 'last-modified': st.mtime.toUTCString() };
    const since = Date.parse(req.headers['if-modified-since'] || '');
    if (Number.isFinite(since) && Math.floor(st.mtimeMs / 1000) <= Math.floor(since / 1000)) { res.writeHead(304, isolated(headers)); res.end(); return true; }
    let source = file, size = st.size;
    // roblox-install leaves a gzip copy of the 100 MB engine file beside it.
    const gz = statOf(file + '.gz');
    if (gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) { source = file + '.gz'; size = gz.size; headers['content-encoding'] = 'gzip'; headers.vary = 'Accept-Encoding'; }
    headers['content-length'] = size;
    res.writeHead(200, isolated(headers));
    if (req.method === 'HEAD') { res.end(); return true; }
    const s = fs.createReadStream(source); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
    return true;
  }

  // The file list is the engine's own prefetch list, not a promise that it never asks for anything else, so a file missing
  // from disk comes from the folder on Roblox's servers that the engine was downloaded from.
  async function fromCdn(req, res, rel) {
    const v = readVersion();
    const source = v && v.source;
    if (typeof source !== 'string' || !source.startsWith('https://setup.rbxcdn.com/webclient/')) return notFound(res);
    const ctl = new AbortController(); res.on('close', () => ctl.abort());
    let up;
    try { up = await fetch(`${source}/${encodeURI(rel)}`, { method: req.method, signal: ctl.signal }); } catch { return notFound(res); }
    if (!up.ok) return notFound(res);
    res.writeHead(200, isolated({ 'content-type': MIME[path.extname(rel).toLowerCase()] || up.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-cache' }));
    if (req.method === 'HEAD' || !up.body) { res.end(); return; }
    const r = Readable.fromWeb(up.body); r.on('error', () => res.destroy()); r.pipe(res);
  }

  /** Answers a request under /blox/. Returns false when it is not a /blox/ address at all. */
  function handle(req, res) {
    const url = req.url || '';
    const qi = url.indexOf('?'), pathname = qi < 0 ? url : url.slice(0, qi), query = qi < 0 ? '' : url.slice(qi);
    if (pathname === '/blox') { res.writeHead(308, { location: BLOX_PREFIX + query }); res.end(); return true; }
    if (!pathname.startsWith(BLOX_PREFIX)) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') { end(res, 405, isolated({ allow: 'GET, HEAD' }), 'Method not allowed'); return true; }
    if (!status().installed) {
      // Not installed: say what to run. (District's own Roblox page says the same thing.)
      end(res, 503, isolated({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }),
        '<!doctype html><meta charset="utf-8"><title>Roblox is not installed yet</title><body style="font:16px system-ui;max-width:34rem;margin:12vh auto;padding:0 20px;background:#111;color:#eee">'
        + '<h1>Roblox is not installed yet</h1><p>Stop District in the Terminal (Ctrl + C), then run this once:</p>'
        + '<pre style="background:#222;padding:12px;border-radius:8px">npm run roblox:install</pre><p>When it finishes, start District again with <code>npm start</code>.</p></body>');
      return true;
    }
    let rel;
    try { rel = decodeURIComponent(pathname.slice(BLOX_PREFIX.length)); } catch { notFound(res); return true; }
    if (rel === '') rel = 'index.html';
    if (rel === 'epoxy.mjs') { if (!serveFile(req, res, epoxy)) notFound(res); return true; }
    if (HOST_FILES.has(rel)) { if (!serveFile(req, res, path.join(hostDir, rel))) notFound(res); return true; }
    if (!rel.startsWith('engine/')) { notFound(res); return true; }
    const enginePath = rel.slice('engine/'.length);
    if (!ENGINE_PATH.test(enginePath) || enginePath.split('/').some(p => p === '.' || p === '..')) { notFound(res); return true; }
    const file = inside(engineDir, path.normalize(enginePath));
    if (!file) { notFound(res); return true; }
    if (!serveFile(req, res, file)) fromCdn(req, res, enginePath).catch(() => notFound(res));
    return true;
  }

  return { handle, status, appDir };
}
