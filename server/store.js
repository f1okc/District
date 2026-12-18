/*
  The District Web Store: themes, skins, extensions, add-ons and other downloads that District staff publish.

  Anyone can browse and install. Only staff can add, change or remove things.

    Public
      GET    /api/store/items            list (?kind=&q=)
      GET    /api/store/items/:id        one item, with its theme / skin / add-on content
      GET    /api/store/file/:id         the uploaded file (extensions and "other")
      GET    /api/store/icon/:id         the icon picture

    Staff (needs a login cookie and the X-Staff-CSRF header)
      POST   /api/staff/login            { name, password }
      GET    /api/staff/me
      POST   /api/staff/logout
      GET    /api/store/admin/items      everything, including hidden items
      POST   /api/store/items            make an item (JSON)
      PUT    /api/store/items/:id        change an item (JSON)
      PUT    /api/store/items/:id/file   upload the file (raw bytes, Content-Type: application/octet-stream)
      PUT    /api/store/items/:id/icon   upload the icon (raw bytes, Content-Type: application/octet-stream)
      DELETE /api/store/items/:id

  Staff accounts are made on the computer that runs the server:  npm run staff
  Everything lives in the data folder (items.json, files, icons, staff.json). That folder is never committed to git.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KINDS = ['extension', 'theme', 'skin', 'addon', 'other'];
const LIMITS = { extension: 40 * 1024 * 1024, other: 20 * 1024 * 1024, icon: 512 * 1024, css: 100 * 1024, code: 200 * 1024 };
const SESSION_MS = 2 * 60 * 60 * 1000;
const COOKIE = 'district_staff';
const THEME_KEYS = new Set(['--acc', '--grad', '--bg', '--surface', '--chrome', '--strip', '--panel', '--tile', '--text', '--muted', '--on', '--line', '--line-2', '--link']);
const SCRYPT = { N: 32768, r: 8, p: 3 };

const ID = /^[a-f0-9]{12}$/;
const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const bad = (msg) => Object.assign(new Error(msg), { statusCode: 400 });

/* ---------- value checks ---------- */
const COLOR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\(\s*[\d.%\s,/-]{3,60}\))$/i;
const GRADIENT = /^(linear|radial)-gradient\([#0-9a-z%.,()\s/-]{3,200}\)$/i;
function themeVars(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('A theme needs a set of colors.');
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (!THEME_KEYS.has(k)) throw bad('A theme can’t change ' + k + '.');
    const s = typeof v === 'string' ? v.trim() : '';
    const ok = k === '--grad' ? GRADIENT.test(s) && !/url|expression|var\(/i.test(s) : COLOR.test(s);
    if (!ok) throw bad('The value for ' + k + ' isn’t a plain color' + (k === '--grad' ? ' gradient.' : '.'));
    out[k] = s;
  }
  if (!out['--acc']) throw bad('A theme needs an accent color (--acc).');
  if (Object.keys(out).length > 16) throw bad('That theme changes too many things.');
  return out;
}
/* CSS can hide a word with escapes (\75 rl), so the checks run on the text with the escapes resolved as well. */
const cssDecode = (s) => s.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } }).replace(/\\(.)/gs, '$1');
function safeCss(css) {
  if (typeof css !== 'string' || !css.trim()) throw bad('The style is empty.');
  if (Buffer.byteLength(css) > LIMITS.css) throw bad('The style is too big (100 KB max).');
  for (const text of [css, cssDecode(css)]) {
    if (/<\/?\s*(style|script)/i.test(text)) throw bad('Styles can’t contain HTML.');
    if (/@import|@charset|@namespace|expression\s*\(|behavior\s*:|-moz-binding|javascript:|image-set\s*\(|cross-fade\s*\(|element\s*\(|paint\s*\(|\bsrc\s*\(/i.test(text)) throw bad('That style uses something that isn’t allowed (imports, scripts or outside links).');
    for (const m of text.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gis)) {
      if (!/^data:(image\/(png|jpe?g|webp|gif)|font\/(woff2?|ttf|otf));base64,[a-z0-9+/=\s]+$/i.test(m[2].trim())) throw bad('Styles can only use pictures and fonts that are built in (data: links). No outside links.');
    }
  }
  return css;
}
const PATTERN = /^[\w*:/.?&=%#~+@!$,;()[\]-]{1,200}$|^<all_urls>$/;

/* ---------- file checks ---------- */
function sniffImage(b) {
  if (b.length > 12 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}
const isCrx = (b) => b.length > 16 && b.toString('latin1', 0, 4) === 'Cr24';
const isZip = (b) => b.length > 22 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const fileName = (n, fallback) => {
  const s = String(n || '').split(/[\\/]/).pop().normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '').replace(/^\.+/, '').trim().slice(0, 80);
  return s || fallback;
};

/* ---------- passwords and sessions ---------- */
function scryptAsync(password, salt, params) {
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, { N: params.N, r: params.r, p: params.p, maxmem: 256 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k))));
}
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scryptAsync(password.normalize('NFKC'), salt, SCRYPT);
  return { salt: salt.toString('hex'), hash: key.toString('hex'), params: { ...SCRYPT } };
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function registerStore(app, { dataDir }) {
  const root = path.join(dataDir, 'store');
  const filesDir = path.join(root, 'files'), iconsDir = path.join(root, 'icons');
  const itemsFile = path.join(root, 'items.json'), staffFile = path.join(dataDir, 'staff.json');
  fs.mkdirSync(filesDir, { recursive: true }); fs.mkdirSync(iconsDir, { recursive: true });

  /* ---- items on disk, one change at a time ---- */
  let db = { items: [] };
  try { const j = JSON.parse(fs.readFileSync(itemsFile, 'utf8')); if (j && Array.isArray(j.items)) db = j; } catch { /* first run */ }
  let chain = Promise.resolve();
  const write = (fn) => { const run = chain.then(async () => { const r = await fn(); await save(); return r; }); chain = run.catch(() => {}); return run; };
  async function save() {
    const tmp = itemsFile + '.' + process.pid + '.tmp';
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
    await fs.promises.rename(tmp, itemsFile);
  }
  async function atomic(file, buf) {
    const tmp = file + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
    await fs.promises.writeFile(tmp, buf, { mode: 0o600 }); await fs.promises.rename(tmp, file);
  }
  const find = (id) => db.items.find((x) => x.id === id);
  const ready = (x) => (x.kind === 'extension' || x.kind === 'other' ? !!x.file : x.kind === 'theme' ? !!x.theme : x.kind === 'skin' ? !!x.css : x.kind === 'addon' ? !!x.code : false);
  const summary = (x) => {
    const o = { id: x.id, kind: x.kind, name: x.name, summary: x.summary, version: x.version, author: x.author, tags: x.tags, featured: !!x.featured, hidden: !!x.hidden, ready: ready(x), updatedAt: x.updatedAt, createdAt: x.createdAt, hasIcon: !!x.icon, size: x.file ? x.file.size : 0 };
    if (x.kind === 'theme' && x.theme) o.preview = { acc: x.theme['--acc'], grad: x.theme['--grad'] || '', bg: x.theme['--bg'] || '', surface: x.theme['--surface'] || '', text: x.theme['--text'] || '' };
    if (x.kind === 'addon') o.addonKind = x.addonKind;
    return o;
  };
  const full = (x) => ({ ...summary(x), description: x.description, theme: x.theme || null, css: x.css || '', code: x.code || '', addonKind: x.addonKind || '', match: x.match || [], file: x.file ? { name: x.file.name, size: x.file.size } : null });

  /* ---- staff accounts and sessions ---- */
  const sessions = new Map();            // token hash -> { name, csrf, exp }
  const fails = new Map();               // "ip|name" -> [times]
  const loadStaff = () => { try { const j = JSON.parse(fs.readFileSync(staffFile, 'utf8')); return Array.isArray(j.users) ? j.users : []; } catch { return []; } };
  const dummy = { salt: crypto.randomBytes(16), hash: Buffer.alloc(64) };
  const cookieOf = (req) => { const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})(?:;|$)').exec(req.headers.cookie || ''); return m ? m[1] : ''; };
  const originOk = (req) => {
    const o = req.headers.origin; if (!o) return true;
    try { return new URL(o).host === String(req.headers.host || '').toLowerCase(); } catch { return false; }
  };
  function sessionOf(req) {
    const tok = cookieOf(req); if (!tok) return null;
    const s = sessions.get(sha(tok)); if (!s) return null;
    if (s.exp < Date.now()) { sessions.delete(sha(tok)); return null; }
    return s;
  }
  setInterval(() => { const n = Date.now(); for (const [k, s] of sessions) if (s.exp < n) sessions.delete(k); for (const [k, l] of fails) if (!l.some((t) => n - t < 15 * 60_000)) fails.delete(k); }, 5 * 60_000).unref();
  const needStaff = async (req, reply) => {
    const s = sessionOf(req);
    if (!s) return reply.code(401).send({ error: 'Staff sign-in needed.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (!originOk(req) || req.headers['x-staff-csrf'] !== s.csrf) return reply.code(403).send({ error: 'That request didn’t come from the Staff page.' });
    }
    req.staff = s;
  };

  app.register(async (api) => {
    api.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: LIMITS.extension + 1024 * 1024 }, (req, body, done) => done(null, body));
    api.addHook('onSend', async (req, reply) => { reply.header('X-Content-Type-Options', 'nosniff'); });

    /* ---- staff sign-in ---- */
    api.post('/api/staff/login', { bodyLimit: 4096 }, async (req, reply) => {
      const name = str(req.body && req.body.name, 40).toLowerCase(), password = typeof (req.body && req.body.password) === 'string' ? req.body.password.slice(0, 200) : '';
      const key = req.ip + '|' + name, now = Date.now();
      const recent = (fails.get(key) || []).filter((t) => now - t < 15 * 60_000), ipRecent = [...fails.entries()].filter(([k]) => k.startsWith(req.ip + '|')).reduce((n, [, l]) => n + l.filter((t) => now - t < 15 * 60_000).length, 0);
      const nameRecent = [...fails.entries()].filter(([k]) => k.endsWith('|' + name)).reduce((n, [, l]) => n + l.filter((t) => now - t < 15 * 60_000).length, 0);
      if (recent.length >= 5 || ipRecent >= 20 || nameRecent >= 20) return reply.code(429).send({ error: 'Too many tries. Wait 15 minutes and try again.' });
      if (!originOk(req)) return reply.code(403).send({ error: 'That request didn’t come from the Staff page.' });
      const user = loadStaff().find((u) => u.name === name);
      const salt = user ? Buffer.from(user.salt, 'hex') : dummy.salt, params = user && user.params ? user.params : SCRYPT;
      let key2; try { key2 = await scryptAsync(password.normalize('NFKC'), salt, params); } catch { key2 = Buffer.alloc(64); }
      const want = user ? Buffer.from(user.hash, 'hex') : dummy.hash;
      const good = want.length === key2.length && crypto.timingSafeEqual(want, key2) && !!user && password.length > 0;
      if (!good) { fails.set(key, [...recent, now]); return reply.code(401).send({ error: 'That name or password isn’t right.' }); }
      fails.delete(key);
      const token = crypto.randomBytes(32).toString('hex'), csrf = crypto.randomBytes(24).toString('hex');
      sessions.set(sha(token), { name, csrf, exp: now + SESSION_MS });
      reply.header('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_MS / 1000}${req.protocol === 'https' ? '; Secure' : ''}`);
      reply.header('Cache-Control', 'no-store');
      return { name, csrf, expiresIn: SESSION_MS / 1000 };
    });
    api.get('/api/staff/me', async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      const s = sessionOf(req); if (!s) return reply.code(401).send({ error: 'Not signed in.' });
      return { name: s.name, csrf: s.csrf, expiresIn: Math.max(0, Math.round((s.exp - Date.now()) / 1000)) };
    });
    api.post('/api/staff/logout', async (req, reply) => {
      const tok = cookieOf(req); if (tok) sessions.delete(sha(tok));
      reply.header('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0`);
      return { ok: true };
    });

    /* ---- reading ---- */
    api.get('/api/store/items', async (req, reply) => {
      reply.header('Cache-Control', 'no-cache');
      const kind = String((req.query && req.query.kind) || ''), q = String((req.query && req.query.q) || '').toLowerCase().slice(0, 80);
      let list = db.items.filter((x) => !x.hidden && ready(x));
      if (KINDS.includes(kind)) list = list.filter((x) => x.kind === kind);
      if (q) list = list.filter((x) => (x.name + ' ' + x.summary + ' ' + x.tags.join(' ')).toLowerCase().includes(q));
      list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.updatedAt - a.updatedAt);
      const counts = {}; for (const x of db.items) if (!x.hidden && ready(x)) counts[x.kind] = (counts[x.kind] || 0) + 1;
      return { items: list.map(summary), counts };
    });
    api.get('/api/store/items/:id', async (req, reply) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null;
      const s = sessionOf(req);
      if (!x || ((x.hidden || !ready(x)) && !s)) return reply.code(404).send({ error: 'Not found' });
      reply.header('Cache-Control', 'no-cache'); return full(x);
    });
    api.get('/api/store/file/:id', async (req, reply) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null;
      if (!x || !x.file || (x.hidden && !sessionOf(req))) return reply.code(404).send({ error: 'Not found' });
      const buf = await fs.promises.readFile(path.join(filesDir, x.id + '.bin')).catch(() => null);
      if (!buf) return reply.code(404).send({ error: 'Not found' });
      const n = x.file.name;
      reply.header('Content-Type', 'application/octet-stream').header('Content-Disposition', `attachment; filename="${n.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(n)}`)
        .header('Content-Security-Policy', "sandbox; default-src 'none'").header('Cache-Control', 'public, max-age=60');
      return reply.send(buf);
    });
    api.get('/api/store/icon/:id', async (req, reply) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null;
      if (!x || !x.icon || (x.hidden && !sessionOf(req))) return reply.code(404).send({ error: 'Not found' });
      const buf = await fs.promises.readFile(path.join(iconsDir, x.id)).catch(() => null);
      if (!buf) return reply.code(404).send({ error: 'Not found' });
      reply.header('Content-Type', x.icon.type).header('Content-Security-Policy', "default-src 'none'; sandbox").header('Cache-Control', 'public, max-age=300');
      return reply.send(buf);
    });

    /* ---- staff only ---- */
    api.get('/api/store/admin/items', { preHandler: needStaff }, async (req, reply) => { reply.header('Cache-Control', 'no-store'); return { items: db.items.slice().sort((a, b) => b.updatedAt - a.updatedAt).map(summary) }; });

    function applyFields(x, b, creating) {
      if (creating || 'name' in b) { const n = str(b.name, 60); if (n.length < 2) throw bad('Give it a name (at least 2 letters).'); x.name = n; }
      if (creating || 'summary' in b) x.summary = str(b.summary, 140);
      if (creating || 'description' in b) x.description = str(b.description, 4000);
      if (creating || 'version' in b) { const v = str(b.version, 20) || '1.0'; if (!/^[\w.+-]+$/.test(v)) throw bad('The version can only have letters, numbers and . + - _'); x.version = v; }
      if (creating || 'author' in b) x.author = str(b.author, 60);
      if (creating || 'tags' in b) x.tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(',')).map((t) => str(String(t), 20).toLowerCase()).filter(Boolean).slice(0, 5);
      if ('hidden' in b) x.hidden = !!b.hidden;
      if ('featured' in b) x.featured = !!b.featured;
      if (x.kind === 'theme' && (creating || 'theme' in b)) x.theme = themeVars(b.theme);
      if (x.kind === 'skin' && (creating || 'css' in b)) x.css = safeCss(b.css);
      if (x.kind === 'addon' && (creating || 'code' in b || 'addonKind' in b || 'match' in b)) {
        const ak = b.addonKind === 'css' ? 'css' : b.addonKind === 'js' ? 'js' : x.addonKind;
        if (ak !== 'css' && ak !== 'js') throw bad('Say whether the add-on is a script (js) or a style (css).');
        const code = 'code' in b ? b.code : x.code;
        if (typeof code !== 'string' || !code.trim()) throw bad('The add-on is empty.');
        if (Buffer.byteLength(code) > LIMITS.code) throw bad('The add-on is too big (200 KB max).');
        if (ak === 'css') safeCss(code);
        const match = Array.isArray(b.match) ? b.match : 'match' in b ? String(b.match || '').split(/\s+/) : x.match;
        const m = (match || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 10);
        if (m.some((p) => !PATTERN.test(p))) throw bad('One of the “run on” patterns doesn’t look right. Use things like *://*.example.com/*');
        x.addonKind = ak; x.code = code; x.match = m.length ? m : ['*://*/*'];
      }
    }

    api.post('/api/store/items', { preHandler: needStaff, bodyLimit: 400 * 1024 }, async (req, reply) => {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      if (!KINDS.includes(b.kind)) throw bad('Pick what kind of thing this is.');
      if (db.items.length >= 2000) throw bad('The store is full (2000 items).');
      const now = Date.now();
      const x = { id: crypto.randomBytes(6).toString('hex'), kind: b.kind, name: '', summary: '', description: '', version: '1.0', author: '', tags: [], hidden: false, featured: false, createdAt: now, updatedAt: now, by: req.staff.name, file: null, icon: null };
      applyFields(x, b, true);
      await write(() => { db.items.push(x); });
      reply.code(201); return full(x);
    });
    api.put('/api/store/items/:id', { preHandler: needStaff, bodyLimit: 400 * 1024 }, async (req) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null; if (!x) throw Object.assign(new Error('Not found'), { statusCode: 404 });
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const copy = { ...x }; applyFields(copy, b, false); copy.updatedAt = Date.now();
      await write(() => { Object.assign(x, copy); });
      return full(x);
    });
    api.put('/api/store/items/:id/file', { preHandler: needStaff, bodyLimit: LIMITS.extension + 1024 * 1024 }, async (req) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null; if (!x) throw Object.assign(new Error('Not found'), { statusCode: 404 });
      if (x.kind !== 'extension' && x.kind !== 'other') throw bad('Only extensions and downloads have a file.');
      const buf = req.body; if (!Buffer.isBuffer(buf) || !buf.length) throw bad('Send the file as raw bytes (Content-Type: application/octet-stream).');
      if (buf.length > LIMITS[x.kind]) throw bad('That file is too big (' + Math.round(LIMITS[x.kind] / 1048576) + ' MB max).');
      if (x.kind === 'extension' && !isCrx(buf) && !isZip(buf)) throw bad('An extension must be a .crx or .zip file.');
      const name = fileName(req.query && req.query.name, x.kind === 'extension' ? 'extension.crx' : 'download');
      await atomic(path.join(filesDir, x.id + '.bin'), buf);
      await write(() => { x.file = { name, size: buf.length, sha256: sha(buf) }; x.updatedAt = Date.now(); });
      return full(x);
    });
    api.put('/api/store/items/:id/icon', { preHandler: needStaff, bodyLimit: LIMITS.icon + 1024 }, async (req) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null; if (!x) throw Object.assign(new Error('Not found'), { statusCode: 404 });
      const buf = req.body; if (!Buffer.isBuffer(buf) || !buf.length) throw bad('Send the picture as raw bytes (Content-Type: application/octet-stream).');
      if (buf.length > LIMITS.icon) throw bad('That picture is too big (512 KB max).');
      const type = sniffImage(buf); if (!type) throw bad('The icon must be a PNG, JPEG or WebP picture.');
      await atomic(path.join(iconsDir, x.id), buf);
      await write(() => { x.icon = { type, size: buf.length }; x.updatedAt = Date.now(); });
      return full(x);
    });
    api.delete('/api/store/items/:id', { preHandler: needStaff }, async (req) => {
      const x = ID.test(req.params.id) ? find(req.params.id) : null; if (!x) throw Object.assign(new Error('Not found'), { statusCode: 404 });
      await write(() => { db.items = db.items.filter((o) => o !== x); });
      await fs.promises.rm(path.join(filesDir, x.id + '.bin'), { force: true }); await fs.promises.rm(path.join(iconsDir, x.id), { force: true });
      return { ok: true };
    });

    api.setErrorHandler((err, req, reply) => {
      const code = err.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
      if (code === 500) console.warn('[district] store error:', err && err.message);
      reply.code(code).send({ error: code === 500 ? 'Something went wrong on the server.' : code === 413 ? 'That upload is too big.' : (err.message || 'Bad request') });
    });
  });
}
