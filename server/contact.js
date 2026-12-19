/*
  The Contact form: it sends what a visitor writes to you as an email. There are no accounts and nothing is stored on the server.

    POST /api/contact   -> { category, subject, message, reply?, details?, website? }

  You choose where the email comes from and where it goes in the .env file:

    SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS   a mail account that is allowed to send (see GUIDE.md, Part 6)
    SMTP_SECURE                                  "true" or "false". Default: true for port 465, otherwise false
    CONTACT_TO                                   where the messages arrive. Default: SMTP_USER
    CONTACT_FROM                                 the "from" address. Default: SMTP_USER
    CONTACT_MAX_PER_DAY                          the most messages the whole site sends per day. Default: 100

  When those are not set, the form says so and gives the visitor a button that opens their own email app instead.

  Spam: a hidden field that people never see (robots fill it in), a short limit per visitor, a limit for the whole site, short
  messages only, and a same-site check. The message itself is never written to a file or to the log.
*/

const KINDS = { question: 'Question', bug: 'Bug report', idea: 'Idea', other: 'Something else' };

/* small helpers (the same limiter idea the rest of District uses) */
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
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, ' ').trim();
const EMAIL = /^[^\s@<>"',;:()[\]\\]{1,64}@[^\s@<>"',;:()[\]\\]{1,190}\.[A-Za-z]{2,}$/;

/* Reads the settings and builds a sender. Used by the website and by "npm run contact-test". */
export function makeMailer(env) {
  const host = env('SMTP_HOST'), user = env('SMTP_USER');
  /* Google shows an app password as four groups with spaces. The spaces are not part of it. */
  const pass = /(^|\.)(gmail|googlemail)\.com$/i.test(host) ? env('SMTP_PASS').replace(/\s+/g, '') : env('SMTP_PASS');
  const port = Number(env('SMTP_PORT')) || 465;
  const secure = env('SMTP_SECURE') ? /^(1|true|yes|on)$/i.test(env('SMTP_SECURE')) : port === 465;
  const to = env('CONTACT_TO') || user, from = env('CONTACT_FROM') || user;
  const missing = [!host && 'SMTP_HOST', !user && 'SMTP_USER', !pass && 'SMTP_PASS'].filter(Boolean);
  const problem = missing.length ? (missing.length === 3 ? '' : 'Email is half set up. Missing: ' + missing.join(', ') + '.') : !EMAIL.test(to) ? 'CONTACT_TO is not a valid email address.' : !EMAIL.test(from) ? 'CONTACT_FROM is not a valid email address.' : '';
  const configured = !missing.length && !problem;
  let transport = null;
  /* loaded only when the first message is sent, so a missing package can never stop the whole site from starting */
  const get = async () => transport || (transport = (await import('nodemailer')).default.createTransport({
    host, port, secure, auth: { user, pass },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    tls: { minVersion: 'TLSv1.2' }
  }));
  return {
    configured, problem, host, port, secure, to, from,
    status: () => ({ email: configured, reason: configured ? '' : problem || 'Email isn’t set up on this server.' }),
    verify: async () => (await get()).verify(),
    send: async (m) => (await get()).sendMail({ from: { name: 'District contact form', address: from }, to, ...m })
  };
}

export function registerContact(app, { env }) {
  const mailer = makeMailer(env);
  const perHour = limiter(3600_000, 3), perDay = limiter(24 * 3600_000, 10), all = limiter(24 * 3600_000, Math.max(5, Number(env('CONTACT_MAX_PER_DAY')) || 100), 10);
  let lastLog = 0;
  const out = (reply, code, body) => reply.code(code).header('cache-control', 'no-store').send(body);
  const fail = (reply, code, error, message, extra = {}) => out(reply, code, { ok: false, error, message, ...extra });
  if (mailer.problem) console.log('\n  [District contact] ' + mailer.problem + ' The Contact page will offer "open your email app" until this is fixed.\n');

  app.post('/api/contact', { bodyLimit: 16 * 1024 }, async (req, reply) => {
    /* only District's own page may send (not another website) */
    const o = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
    if (req.headers['sec-fetch-site'] === 'cross-site') return fail(reply, 403, 'cross_site', 'That request came from another site.');
    if (o) { let h = ''; try { h = new URL(o).host; } catch { /* bad origin */ } if (h !== host) return fail(reply, 403, 'cross_site', 'That request came from another site.'); }
    const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    if (!b) return fail(reply, 400, 'bad_request', 'That request wasn’t understood.');

    /* the hidden "website" box: people never see it, robots fill it in. They get a fake "sent" and nothing happens. */
    if (typeof b.website === 'string' && b.website.trim()) return out(reply, 200, { ok: true });

    if (!mailer.configured) return fail(reply, 503, 'email_off', 'This District server can’t send email yet.');

    const category = Object.hasOwn(KINDS, b.category) ? b.category : 'question';
    const subject = oneLine(b.subject, 100), message = clean(b.message, 4000), details = clean(b.details, 1500);
    const replyTo = oneLine(b.reply, 120);
    if (subject.length < 3) return fail(reply, 400, 'bad_subject', 'Add a short subject (at least 3 characters).');
    if (message.length < 10) return fail(reply, 400, 'bad_message', 'Write a little more (at least 10 characters).');
    if (replyTo && !EMAIL.test(replyTo)) return fail(reply, 400, 'bad_reply', 'That email address doesn’t look right. Check it, or leave it empty.');

    /* the limits only count messages that look real, so a typo doesn't use up a try */
    const ip = req.ip || 'unknown';
    const wait = perHour(ip) || perDay(ip);
    if (wait) return fail(reply, 429, 'slow_down', 'You sent a few messages already. Please wait a while before sending another.', { retryAfter: wait });
    if (all('all')) return fail(reply, 429, 'busy', 'The inbox is full for today. Please try again tomorrow, or use one of the other ways to reach us.');

    const text = [
      'Type:     ' + KINDS[category],
      'Subject:  ' + subject,
      'Reply to: ' + (replyTo || 'not given (you can\'t answer this one by email)'),
      '', message,
      ...(details ? ['', '--- Technical details the sender chose to include ---', details] : []),
      '', '--',
      'Sent from the District contact form.'
    ].join('\n');
    try {
      await mailer.send({ subject: `[District] ${KINDS[category]}: ${subject}`, text, ...(replyTo ? { replyTo } : {}) });
    } catch (e) {
      /* tell whoever runs the server why (never the message), at most once a minute */
      if (Date.now() - lastLog > 60_000) { lastLog = Date.now(); console.log('\n  [District contact] The email could not be sent: ' + String(e && e.message || e).slice(0, 300) + '\n  Check the SMTP_ lines in your .env file. "npm run contact-test" tries it and says what is wrong.' + (/Cannot find (package|module)/i.test(String(e && e.message)) ? '\n  (The mail package is missing. Run:  npm install )' : '') + '\n'); }
      return fail(reply, 502, 'send_failed', 'The message couldn’t be sent right now. Please try again later, or use one of the other ways to reach us.');
    }
    return out(reply, 200, { ok: true });
  });

  return { status: () => mailer.status() };
}
