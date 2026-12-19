/*
  Accounts and the contact inbox.

  Visitors make an account (a username and a password), and only signed-in visitors can send a contact message.
  The site owner reads and answers the messages inside District, on the Inbox tab of the Contact page.

    GET  /api/account/me            -> who is signed in (or null), plus unread counts
    POST /api/account/signup        -> { username, password, code? }
    POST /api/account/login         -> { username, password }
    POST /api/account/logout
    POST /api/account/password      -> { current, next }
    POST /api/account/delete        -> { password }          (also removes that person's messages)

    POST /api/contact               -> { category, subject, message }   (needs an account)
    GET  /api/contact/mine          -> your messages and the replies
    POST /api/contact/:id/reply     -> { message }
    POST /api/contact/:id/read

    GET  /api/inbox                 -> (owner only) every message
    GET  /api/inbox/:id             -> (owner only) one conversation
    POST /api/inbox/:id/reply       -> (owner only) { message }
    POST /api/inbox/:id/status      -> (owner only) { status: 'open' | 'closed' }
    POST /api/inbox/:id/delete      -> (owner only)
    GET  /api/inbox/users           -> (owner only) accounts
    POST /api/inbox/users/:name/delete -> (owner only)

  Where things are kept: two small JSON files in the data folder (accounts.json and inbox.json). No database, no email.
  Passwords are never stored. Only a salted scrypt hash is. A session is a random token in an HttpOnly cookie, and the
  server keeps only a hash of that token.

  Who is the owner: the usernames in ADMIN_USERS (in .env). To create an owner account the sign-up form needs
  ADMIN_SETUP_CODE (also in .env), so nobody else can claim the name first. Without the right code the form just says
  the name is taken, so it can't be used to find out which name is the owner's.
*/
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const rid = (n = 5) => crypto.randomBytes(n).toString('hex');

export const NAME_RE = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'admin', 'administrator', 'district', 'staff', 'support', 'mod', 'moderator', 'system', 'root', 'owner', 'team', 'help', 'security', 'official']);
const WEAK = new Set(['password', 'password1', 'passw0rd', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'iloveyou', '11111111', '00000000', 'abcd1234', 'letmein1', 'district1', 'district123']);
const CATEGORIES = ['question', 'bug', 'idea', 'account', 'other'];
const LIM = { subject: 100, message: 4000, password: 128, tickets: 30, thread: 100, sessions: 10, users: Number(process.env.MAX_ACCOUNTS || 5000), allTickets: 20000 };
const SESSION_MS = 30 * 24 * 3600 * 1000;
const COOKIE = 'district_session';
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/* ---------- a tiny JSON file store: atomic writes, picks up edits made by the owner's command-line tool ---------- */
function fileStore(file, empty) {
  let data = empty(), mt = -1, broken = '', queue = Promise.resolve();
  const sync = () => {
    try {
      const st = fs.statSync(file);
      if (st.mtimeMs !== mt) { data = { ...empty(), ...JSON.parse(fs.readFileSync(file, 'utf8')) }; mt = st.mtimeMs; broken = ''; }
    } catch (e) {
      if (e.code === 'ENOENT') { if (mt !== -1) { data = empty(); mt = -1; } broken = ''; }
      else broken = e.message;                         // damaged file: keep what we had and refuse to overwrite it
    }
    return data;
  };
  const save = () => {
    if (broken) return Promise.reject(new Error('data file is damaged: ' + broken));
    const text = JSON.stringify(data);
    queue = queue.catch(() => {}).then(() => {
      const tmp = file + '.' + process.pid + '.tmp';
      fs.writeFileSync(tmp, text, { mode: 0o600 });
      fs.renameSync(tmp, file);
      mt = fs.statSync(file).mtimeMs;
    });
    return queue;
  };
  return { sync, save, get broken() { return broken; } };
}

/* ---------- small helpers ---------- */
function limiter(windowMs, max, cap = 5000) {
  const hits = new Map();
  return (key) => {
    const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) { hits.set(key, list); return Math.ceil((windowMs - (now - list[0])) / 1000); }
    list.push(now); hits.set(key, list);
    if (hits.size > cap) hits.delete(hits.keys().next().value);
    return 0;
  };
}
const clean = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim().slice(0, max) : '');
const cookies = (h) => Object.fromEntries(String(h || '').split(';').map((p) => { const i = p.indexOf('='); return i < 0 ? ['', ''] : [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
const same = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return crypto.timingSafeEqual(x, y); };

export async function hashPw(pw, salt = crypto.randomBytes(16)) {
  const key = await scrypt(pw, salt, 64, SCRYPT);
  return { salt: salt.toString('hex'), hash: key.toString('hex') };
}
async function checkPw(pw, u) {
  const key = await scrypt(pw, Buffer.from(u.salt, 'hex'), 64, SCRYPT), want = Buffer.from(u.hash, 'hex');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}
const own = (obj, key) => (Object.hasOwn(obj, key) ? obj[key] : undefined);   // never read inherited properties such as __proto__ or constructor
const DUMMY = { salt: crypto.randomBytes(16).toString('hex'), hash: crypto.randomBytes(64).toString('hex') };   // so a wrong username takes as long as a wrong password

export function registerAccounts(app, { env, dataDir }) {
  let writable = true, why = '';
  try { fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 }); const probe = path.join(dataDir, '.write-test'); fs.writeFileSync(probe, 'ok'); fs.rmSync(probe); }
  catch (e) { writable = false; why = 'The data folder can’t be written to (' + (e.code || e.message) + ').'; }
  const accFile = path.join(dataDir, 'accounts.json'), inboxFile = path.join(dataDir, 'inbox.json');
  const A = fileStore(accFile, () => ({ users: {}, sessions: {} })), I = fileStore(inboxFile, () => ({ tickets: [] }));
  const ready = () => writable && !A.broken && !I.broken;
  const adminNames = () => new Set(env('ADMIN_USERS').split(',').map((s) => s.trim().toLowerCase()).filter((n) => NAME_RE.test(n)));
  const setupCode = () => env('ADMIN_SETUP_CODE');
  const isAdmin = (u) => !!u && u.admin === true && adminNames().has(u.name);

  const limSignup = limiter(3600_000, 8), limSignupAll = limiter(3600_000, 60, 10), limLogin = limiter(10 * 60_000, 12), limLoginName = limiter(15 * 60_000, 25), limPost = limiter(3600_000, 6), limDay = limiter(24 * 3600_000, 20), limWrite = limiter(60_000, 40);

  const status = () => ({ ready: ready(), reason: !writable ? why : A.broken || I.broken ? 'A data file is damaged: ' + (A.broken || I.broken) : '', admin: adminNames().size > 0 && setupCode().length >= 12 });

  /* ---------- sessions ---------- */
  function secure(req) { return req.protocol === 'https'; }
  function setCookie(req, reply, token, maxAge) {
    reply.header('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`);
  }
  async function startSession(req, reply, name) {
    const tok = crypto.randomBytes(32).toString('base64url'), d = A.sync(), now = Date.now();
    for (const [k, s] of Object.entries(d.sessions)) if (s.exp < now) delete d.sessions[k];
    const mine = Object.entries(d.sessions).filter(([, s]) => s.u === name).sort((a, b) => a[1].at - b[1].at);
    while (mine.length >= LIM.sessions) delete d.sessions[mine.shift()[0]];
    d.sessions[sha(tok)] = { u: name, at: now, exp: now + SESSION_MS };
    await A.save(); setCookie(req, reply, tok, SESSION_MS / 1000);
  }
  function whoami(req) {
    const tok = cookies(req.headers.cookie)[COOKIE]; if (!tok || tok.length > 100) return null;
    const d = A.sync(), s = d.sessions[sha(tok)]; if (!s || s.exp < Date.now()) return null;
    const u = own(d.users, s.u); return u ? { u, key: sha(tok) } : null;
  }

  /* ---------- request guards ---------- */
  const out = (reply, code, body) => reply.code(code).header('cache-control', 'no-store').send(body);
  const fail = (reply, code, error, message, extra = {}) => out(reply, code, { ok: false, error, message, ...extra });
  function guard(req, reply, { post = false, user = false, admin = false } = {}) {
    if (!ready()) { fail(reply, 503, 'accounts_unavailable', 'Accounts aren’t available on this server right now. ' + (status().reason || '')); return null; }
    if (post) {
      const o = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
      if (req.headers['sec-fetch-site'] === 'cross-site') { fail(reply, 403, 'cross_site', 'That request came from another site.'); return null; }
      if (o) { let h = ''; try { h = new URL(o).host; } catch { /* bad origin */ } if (h !== host) { fail(reply, 403, 'cross_site', 'That request came from another site.'); return null; } }
      if (req.body !== undefined && (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body))) { fail(reply, 400, 'bad_request', 'That request wasn’t understood.'); return null; }
    }
    const w = whoami(req);
    if ((user || admin) && !w) { fail(reply, 401, 'signed_out', 'Sign in first.'); return null; }
    if (admin && !isAdmin(w.u)) { fail(reply, 403, 'not_owner', 'Only the site owner can do that.'); return null; }
    if (post && w && (limWrite(w.u.name))) { fail(reply, 429, 'slow_down', 'Slow down a little.'); return null; }
    return w || {};
  }
  const body = (req) => (req.body && typeof req.body === 'object' ? req.body : {});
  const ip = (req) => req.ip || 'unknown';
  const mePublic = (u) => ({ name: u.name, owner: isAdmin(u), created: u.created });
  const O = { bodyLimit: 24 * 1024 };

  /* ---------- accounts ---------- */
  app.get('/api/account/me', async (req, reply) => {
    if (!ready()) return out(reply, 200, { ok: true, ready: false, reason: status().reason, user: null });
    const w = whoami(req);
    if (!w) return out(reply, 200, { ok: true, ready: true, user: null });
    const t = I.sync().tickets, u = w.u;
    const unread = t.filter((x) => x.user === u.name && x.unreadUser).length, inboxUnread = isAdmin(u) ? t.filter((x) => x.unreadAdmin && x.status !== 'closed').length : 0;
    return out(reply, 200, { ok: true, ready: true, user: mePublic(u), unread, inboxUnread });
  });

  app.post('/api/account/signup', O, async (req, reply) => {
    if (!guard(req, reply, { post: true })) return;
    const b = body(req), name = clean(b.username, 40).toLowerCase(), pw = typeof b.password === 'string' ? b.password : '';
    if (!NAME_RE.test(name)) return fail(reply, 400, 'bad_name', 'Pick a username with 3 to 20 letters, numbers or underscores.');
    if (pw.length < 8) return fail(reply, 400, 'weak_password', 'Use a password with at least 8 characters.');
    if (pw.length > LIM.password) return fail(reply, 400, 'bad_password', 'That password is too long.');
    if (WEAK.has(pw.toLowerCase()) || pw.toLowerCase() === name) return fail(reply, 400, 'weak_password', 'That password is too easy to guess. Pick another.');
    const wantsOwner = adminNames().has(name);
    if (!wantsOwner && RESERVED.has(name)) return fail(reply, 400, 'name_reserved', 'That name is reserved. Pick another.');
    /* only sign-ups that look valid count towards the limit, so a typo doesn't use up a try */
    const wait = limSignup(ip(req)) || limSignupAll('all'); if (wait) return fail(reply, 429, 'slow_down', 'Too many sign-ups from here. Try again later.', { retryAfter: wait });
    if (wantsOwner) {
      /* An owner name needs the setup code from .env. Every failure looks like "taken", so nobody can use this form to find out which name is the owner's. */
      const need = setupCode(), code = typeof b.code === 'string' ? b.code.trim() : '';
      if (need.length < 12 || !code || !same(code, need)) return fail(reply, 409, 'name_taken', 'That username is taken.');
    }
    const hp = await hashPw(pw);
    const d = A.sync();
    if (own(d.users, name)) return fail(reply, 409, 'name_taken', 'That username is taken.');
    if (Object.keys(d.users).length >= LIM.users) return fail(reply, 503, 'full', 'This site isn’t taking new accounts right now.');
    d.users[name] = { name, ...hp, created: Date.now(), ...(wantsOwner ? { admin: true } : {}) };
    try { await A.save(); await startSession(req, reply, name); } catch { return fail(reply, 500, 'save_failed', 'The account couldn’t be saved on the server.'); }
    return out(reply, 200, { ok: true, user: mePublic(d.users[name]) });
  });

  app.post('/api/account/login', O, async (req, reply) => {
    if (!guard(req, reply, { post: true })) return;
    const b = body(req), name = clean(b.username, 40).toLowerCase(), pw = typeof b.password === 'string' ? b.password.slice(0, 300) : '';
    const wait = limLogin(ip(req)) || limLoginName(name); if (wait) return fail(reply, 429, 'slow_down', 'Too many tries. Wait a few minutes and try again.', { retryAfter: wait });
    const u = own(A.sync().users, name), good = await checkPw(pw, u || DUMMY);
    if (!u || !good) return fail(reply, 401, 'bad_login', 'Wrong username or password.');
    try { await startSession(req, reply, name); } catch { return fail(reply, 500, 'save_failed', 'Signing in failed on the server.'); }
    return out(reply, 200, { ok: true, user: mePublic(u) });
  });

  app.post('/api/account/logout', O, async (req, reply) => {
    const w = guard(req, reply, { post: true }); if (!w) return;
    if (w.key) { delete A.sync().sessions[w.key]; try { await A.save(); } catch { /* the cookie is cleared anyway */ } }
    setCookie(req, reply, '', 0); return out(reply, 200, { ok: true });
  });

  app.post('/api/account/password', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const b = body(req), cur = typeof b.current === 'string' ? b.current.slice(0, 300) : '', next = typeof b.next === 'string' ? b.next : '';
    const wait = limLoginName(w.u.name); if (wait) return fail(reply, 429, 'slow_down', 'Too many tries. Wait a few minutes.', { retryAfter: wait });
    if (!(await checkPw(cur, w.u))) return fail(reply, 401, 'bad_login', 'Your current password isn’t right.');
    if (next.length < 8 || next.length > LIM.password || WEAK.has(next.toLowerCase()) || next.toLowerCase() === w.u.name) return fail(reply, 400, 'weak_password', 'Use a new password with at least 8 characters that isn’t easy to guess.');
    const hp = await hashPw(next), d = A.sync(), u = own(d.users, w.u.name); if (!u) return fail(reply, 401, 'signed_out', 'Sign in first.');
    Object.assign(u, hp);
    for (const [k, s] of Object.entries(d.sessions)) if (s.u === u.name && k !== w.key) delete d.sessions[k];   // sign out everywhere else
    try { await A.save(); } catch { return fail(reply, 500, 'save_failed', 'The new password couldn’t be saved.'); }
    return out(reply, 200, { ok: true });
  });

  async function removeUser(name) {
    const d = A.sync(); delete d.users[name];
    for (const [k, s] of Object.entries(d.sessions)) if (s.u === name) delete d.sessions[k];
    const inbox = I.sync(); inbox.tickets = inbox.tickets.filter((t) => t.user !== name);
    await A.save(); await I.save();
  }
  app.post('/api/account/delete', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const wait = limLoginName(w.u.name); if (wait) return fail(reply, 429, 'slow_down', 'Too many tries. Wait a few minutes.', { retryAfter: wait });
    const pw = typeof body(req).password === 'string' ? body(req).password.slice(0, 300) : '';
    if (!(await checkPw(pw, w.u))) return fail(reply, 401, 'bad_login', 'That password isn’t right.');
    if (isAdmin(w.u)) return fail(reply, 403, 'owner', 'An owner account can’t be deleted here. Remove it with the accounts tool on the server.');
    try { await removeUser(w.u.name); } catch { return fail(reply, 500, 'save_failed', 'The account couldn’t be removed.'); }
    setCookie(req, reply, '', 0); return out(reply, 200, { ok: true });
  });

  /* ---------- contact messages ---------- */
  const view = (t, forOwner) => ({
    id: t.id, category: t.category, subject: t.subject, status: t.status, created: t.created, updated: t.updated,
    ...(forOwner ? { user: t.user, unread: !!t.unreadAdmin } : { unread: !!t.unreadUser }),
    messages: t.messages.map((m) => ({ from: m.from, by: m.by, text: m.text, at: m.at }))
  });
  const brief = (t) => { const { messages, ...rest } = view(t, true); const last = t.messages[t.messages.length - 1]; return { ...rest, count: messages.length, preview: last ? last.text.slice(0, 140) : '', lastFrom: last ? last.from : '' }; };

  app.post('/api/contact', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const b = body(req), category = CATEGORIES.includes(b.category) ? b.category : 'question', subject = clean(b.subject, LIM.subject), text = clean(b.message, LIM.message);
    if (subject.length < 3) return fail(reply, 400, 'bad_subject', 'Add a short subject (at least 3 characters).');
    if (text.length < 10) return fail(reply, 400, 'bad_message', 'Write a little more (at least 10 characters).');
    const wait = limPost(w.u.name) || limDay(w.u.name); if (wait) return fail(reply, 429, 'slow_down', 'You’ve sent a lot of messages. Try again later.', { retryAfter: wait });
    const inbox = I.sync();
    if (inbox.tickets.length >= LIM.allTickets) return fail(reply, 503, 'full', 'The inbox is full right now.');
    if (inbox.tickets.filter((t) => t.user === w.u.name).length >= LIM.tickets) return fail(reply, 400, 'too_many', 'You have a lot of open conversations. Delete some from Your messages first.');
    const now = Date.now(), t = { id: rid(), user: w.u.name, category, subject, status: 'open', created: now, updated: now, unreadAdmin: true, unreadUser: false, messages: [{ from: 'user', by: w.u.name, text, at: now }] };
    inbox.tickets.push(t);
    try { await I.save(); } catch { inbox.tickets.pop(); return fail(reply, 500, 'save_failed', 'Your message couldn’t be saved on the server.'); }
    return out(reply, 200, { ok: true, ticket: view(t, false) });
  });

  app.get('/api/contact/mine', async (req, reply) => {
    const w = guard(req, reply, { user: true }); if (!w) return;
    const list = I.sync().tickets.filter((t) => t.user === w.u.name).sort((a, b) => b.updated - a.updated).slice(0, 100).map((t) => view(t, false));
    return out(reply, 200, { ok: true, tickets: list });
  });
  const mine = (req, w) => I.sync().tickets.find((t) => t.id === String(req.params.id) && t.user === w.u.name);
  app.post('/api/contact/:id/reply', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const t = mine(req, w); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    const text = clean(body(req).message, LIM.message); if (text.length < 2) return fail(reply, 400, 'bad_message', 'Write something first.');
    if (t.messages.length >= LIM.thread) return fail(reply, 400, 'thread_full', 'This conversation is full. Start a new message.');
    const wait = limPost(w.u.name) || limDay(w.u.name); if (wait) return fail(reply, 429, 'slow_down', 'You’ve sent a lot of messages. Try again later.', { retryAfter: wait });
    const now = Date.now(); t.messages.push({ from: 'user', by: w.u.name, text, at: now }); t.updated = now; t.status = 'open'; t.unreadAdmin = true; t.unreadUser = false;
    try { await I.save(); } catch { t.messages.pop(); return fail(reply, 500, 'save_failed', 'Your reply couldn’t be saved.'); }
    return out(reply, 200, { ok: true, ticket: view(t, false) });
  });
  app.post('/api/contact/:id/read', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const t = mine(req, w); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    if (t.unreadUser) { t.unreadUser = false; try { await I.save(); } catch { /* not important */ } }
    return out(reply, 200, { ok: true });
  });
  app.post('/api/contact/:id/delete', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, user: true }); if (!w) return;
    const t = mine(req, w); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    const inbox = I.sync(); inbox.tickets = inbox.tickets.filter((x) => x !== t);
    try { await I.save(); } catch { return fail(reply, 500, 'save_failed', 'It couldn’t be removed.'); }
    return out(reply, 200, { ok: true });
  });

  /* ---------- the owner's inbox ---------- */
  app.get('/api/inbox', async (req, reply) => {
    if (!guard(req, reply, { admin: true })) return;
    const st = String(req.query.status || 'all'), list = I.sync().tickets.filter((t) => st === 'all' || t.status === st).sort((a, b) => b.updated - a.updated).slice(0, 500).map(brief);
    return out(reply, 200, { ok: true, tickets: list, unread: I.sync().tickets.filter((t) => t.unreadAdmin && t.status !== 'closed').length });
  });
  app.get('/api/inbox/users', async (req, reply) => {
    if (!guard(req, reply, { admin: true })) return;
    const t = I.sync().tickets, users = Object.values(A.sync().users).sort((a, b) => b.created - a.created).slice(0, 1000).map((u) => ({ name: u.name, created: u.created, owner: isAdmin(u), messages: t.filter((x) => x.user === u.name).length }));
    return out(reply, 200, { ok: true, users });
  });
  const any = (req) => I.sync().tickets.find((t) => t.id === String(req.params.id));
  app.get('/api/inbox/:id', async (req, reply) => {
    if (!guard(req, reply, { admin: true })) return;
    const t = any(req); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    return out(reply, 200, { ok: true, ticket: view(t, true) });
  });
  app.post('/api/inbox/:id/reply', O, async (req, reply) => {
    const w = guard(req, reply, { post: true, admin: true }); if (!w) return;
    const t = any(req); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    const text = clean(body(req).message, LIM.message); if (text.length < 1) return fail(reply, 400, 'bad_message', 'Write something first.');
    if (t.messages.length >= LIM.thread) return fail(reply, 400, 'thread_full', 'This conversation is full. Close it.');
    const now = Date.now(); t.messages.push({ from: 'owner', by: w.u.name, text, at: now }); t.updated = now; t.unreadAdmin = false; t.unreadUser = true;
    try { await I.save(); } catch { t.messages.pop(); return fail(reply, 500, 'save_failed', 'The reply couldn’t be saved.'); }
    return out(reply, 200, { ok: true, ticket: view(t, true) });
  });
  app.post('/api/inbox/:id/status', O, async (req, reply) => {
    if (!guard(req, reply, { post: true, admin: true })) return;
    const t = any(req); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    const s = body(req).status; if (s !== 'open' && s !== 'closed') return fail(reply, 400, 'bad_request', 'Status must be open or closed.');
    t.status = s; if (body(req).read) t.unreadAdmin = false; if (s === 'closed') t.unreadAdmin = false;
    try { await I.save(); } catch { return fail(reply, 500, 'save_failed', 'That couldn’t be saved.'); }
    return out(reply, 200, { ok: true, ticket: view(t, true) });
  });
  app.post('/api/inbox/:id/read', O, async (req, reply) => {
    if (!guard(req, reply, { post: true, admin: true })) return;
    const t = any(req); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    if (t.unreadAdmin) { t.unreadAdmin = false; try { await I.save(); } catch { /* not important */ } }
    return out(reply, 200, { ok: true });
  });
  app.post('/api/inbox/:id/delete', O, async (req, reply) => {
    if (!guard(req, reply, { post: true, admin: true })) return;
    const t = any(req); if (!t) return fail(reply, 404, 'not_found', 'That conversation wasn’t found.');
    const inbox = I.sync(); inbox.tickets = inbox.tickets.filter((x) => x !== t);
    try { await I.save(); } catch { return fail(reply, 500, 'save_failed', 'It couldn’t be removed.'); }
    return out(reply, 200, { ok: true });
  });
  app.post('/api/inbox/users/:name/delete', O, async (req, reply) => {
    if (!guard(req, reply, { post: true, admin: true })) return;
    const name = String(req.params.name || '').toLowerCase(), u = own(A.sync().users, name);
    if (!u) return fail(reply, 404, 'not_found', 'That account wasn’t found.');
    if (isAdmin(u) || u.admin) return fail(reply, 403, 'owner', 'Owner accounts can only be removed with the accounts tool on the server.');
    try { await removeUser(name); } catch { return fail(reply, 500, 'save_failed', 'The account couldn’t be removed.'); }
    return out(reply, 200, { ok: true });
  });

  return { status };
}
