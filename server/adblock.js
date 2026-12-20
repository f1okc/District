/*
  District's ad blocker, server half.

  Every proxy engine sends a page's traffic through this server (Scramjet and Ultraviolet through the Wisp tunnel,
  Dynamo through its own relay). Before a connection to a website is opened, both ask this file "is that an ad or
  tracker server?". If it is, the connection is refused and the ad never loads.

  What it knows:
    server/adblock-hosts.txt.gz   about 90,000 ad and tracker names (StevenBlack/hosts, MIT). Refresh: npm run adblock:update
    ROOTS below                   big ad networks, blocked together with every sub-address they use
    KEEP below                    names that are never blocked, even if the list has them

  Each person's settings (on or off, and "let these through") live here too, keyed by a random id in a cookie, so one
  person turning the blocker off does not change it for anyone else. They are kept in memory only.

  The tunnel only sees which server a page wants, never the full address, so this blocks whole ad servers. It can't
  remove an ad that is served from the same server as the page itself (YouTube's own video ads, for example).
*/
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

/* ad networks that only do ads or tracking: these and everything under them is blocked */
const ROOTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'googleadsserving.cn', 'googletagservices.com', '2mdn.net', 'google-analytics.com',
  'adnxs.com', 'adsrvr.org', 'amazon-adsystem.com', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'scorecardresearch.com', 'quantserve.com', 'quantcount.com',
  'rubiconproject.com', 'pubmatic.com', 'openx.net', 'casalemedia.com', 'advertising.com', 'adform.net', 'moatads.com', 'serving-sys.com', 'smartadserver.com',
  'mgid.com', 'revcontent.com', 'zedo.com', 'yieldmo.com', 'sharethrough.com', 'teads.tv', 'lijit.com', 'bidswitch.net', 'contextweb.com', 'indexww.com', 'sovrn.com',
  '33across.com', 'adsafeprotected.com', 'doubleverify.com', 'krxd.net', 'bluekai.com', 'demdex.net', 'everesttech.net', 'tapad.com', 'liadm.com', 'rlcdn.com',
  'adsymptotic.com', 'mathtag.com', 'agkn.com', 'exelator.com', 'eyeota.net', 'crwdcntrl.net', 'rfihub.com', 'simpli.fi', 'spotxchange.com', 'spotx.tv',
  'adcolony.com', 'applovin.com', 'chartboost.com', 'inmobi.com', 'vungle.com', 'popads.net', 'popcash.net', 'propellerads.com', 'exoclick.com', 'juicyads.com',
  'adsterra.com', 'hilltopads.net', 'clickadu.com', 'a-ads.com', 'admaven.com', 'hotjar.com', '2o7.net', 'omtrdc.net', 'ads-twitter.com'
];
/* never blocked: a few sites break without them */
const KEEP = new Set(['googletagmanager.com', 'www.googletagmanager.com']);

const HOST = /^(?=.{1,253}$)(?!-)[a-z0-9_-]{1,63}(?<!-)(\.(?!-)[a-z0-9_-]{1,63}(?<!-))+$/;
const flag = (v, d) => v == null || v === '' ? d : !/^(0|false|no|off)$/i.test(String(v));

/* a name typed by a person ("https://www.Example.com/page", "*.example.com") to a clean "example.com"; '' if it is not one */
export function cleanHost(s) {
  s = String(s || '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\*\./, '').replace(/^www\./, '');
  s = s.split(/[/?#:\s]/)[0].replace(/\.$/, '');
  return HOST.test(s) ? s : '';
}

export function createAdblock({ dir, env = process.env }) {
  const enabled = flag(env.ADBLOCK, true);
  const list = new Set(), roots = new Set(ROOTS);
  let listSize = 0;
  if (enabled) {
    try {
      for (const h of zlib.gunzipSync(fs.readFileSync(path.join(dir, 'adblock-hosts.txt.gz'))).toString('utf8').split('\n')) if (h && !KEEP.has(h)) list.add(h);
      listSize = list.size;
    } catch (e) { console.warn('  The ad list could not be read (' + e.message + '). Only the built-in ad networks are blocked. Fix it with: npm run adblock:update'); }
    String(env.ADBLOCK_EXTRA || '').split(',').map(cleanHost).filter(Boolean).forEach(h => roots.add(h));   // extra names to block, for people who run their own copy
  }

  const isAdHost = host => {
    if (!enabled) return false;
    host = String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host || KEEP.has(host)) return false;
    if (list.has(host)) return true;
    for (let h = host; ; ) {                       // the name itself, then each parent: a.b.example.com, b.example.com, example.com
      if (roots.has(h)) return true;
      const i = h.indexOf('.'); if (i < 0) return false;
      h = h.slice(i + 1);
    }
  };

  /* ---- each person's settings and counters, by the id in their cookie ---- */
  const clients = new Map(), MAX_CLIENTS = 2000, MAX_RECENT = 40;
  let total = 0;
  const fresh = () => ({ on: true, allow: [], blocked: 0, recent: new Map() });
  const cidOf = req => { const m = /(?:^|;\s*)district_cid=([a-f0-9]{32})/.exec((req && req.headers && req.headers.cookie) || ''); return m ? m[1] : ''; };
  /* Dynamo's relay sends no cookies, so for it the person is found by network address: the last person to save a setting from that address.
     (On a shared network, such as a school's, people on Dynamo share one setting. Scramjet and Ultraviolet always use the cookie.) */
  const byIp = new Map();
  const ipOf = req => String((req && req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim() || (req && req.socket && req.socket.remoteAddress) || '';
  const remember = req => { const cid = cidOf(req), ip = ipOf(req); if (!cid || !ip) return; byIp.delete(ip); byIp.set(ip, cid); if (byIp.size > MAX_CLIENTS) byIp.delete(byIp.keys().next().value); };
  const cidFor = req => cidOf(req) || byIp.get(ipOf(req)) || '';
  const touch = cid => { const s = clients.get(cid); if (s) { clients.delete(cid); clients.set(cid, s); } return s; };

  /* true when this person's connection to `host` should be refused */
  const blocks = (cid, host) => {
    const s = cid ? touch(cid) : null;
    if (s && !s.on) return false;
    if (!isAdHost(host)) return false;
    const h = String(host).toLowerCase().replace(/\.$/, '');
    if (s && s.allow.some(a => h === a || h.endsWith('.' + a))) return false;
    total++;
    if (s) {
      s.blocked++; s.recent.set(h, (s.recent.get(h) || 0) + 1);
      if (s.recent.size > MAX_RECENT) s.recent.delete(s.recent.keys().next().value);
    }
    return true;
  };

  const view = cid => {
    const s = (cid && clients.get(cid)) || fresh();
    return { available: enabled, on: s.on, allow: s.allow, blocked: s.blocked, recent: [...s.recent].reverse().slice(0, 25).map(([host, n]) => ({ host, n })), listed: listSize + roots.size };
  };

  /* gives a browser its random id (a cookie), if it has none. Done when the start page loads, so the id is there before the first tunnel connection opens. */
  const issueCookie = (req, reply) => {
    const cid = crypto.randomBytes(16).toString('hex');
    const secure = req.protocol === 'https' || /https/i.test(String(req.headers['x-forwarded-proto'] || ''));
    reply.header('set-cookie', `district_cid=${cid}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
    return cid;
  };
  const ensureCookie = (req, reply) => { if (enabled && !cidOf(req.raw)) issueCookie(req, reply); };

  function register(app) {
    app.get('/api/adblock', async (req, reply) => { reply.header('cache-control', 'no-store'); return view(cidOf(req.raw)); });
    app.post('/api/adblock', async (req, reply) => {
      reply.header('cache-control', 'no-store');
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      let cid = cidOf(req.raw);
      if (!cid) cid = issueCookie(req, reply);
      let s = clients.get(cid);
      if (!s) { s = fresh(); clients.set(cid, s); if (clients.size > MAX_CLIENTS) clients.delete(clients.keys().next().value); }
      if (typeof b.on === 'boolean') s.on = b.on;
      if (Array.isArray(b.allow)) s.allow = [...new Set(b.allow.slice(0, 200).map(cleanHost).filter(Boolean))];
      touch(cid);
      byIp.delete(ipOf(req.raw)); byIp.set(ipOf(req.raw), cid);
      return view(cid);
    });
  }

  return { enabled, isAdHost, blocks, cidOf, cidFor, ensureCookie, register, view };
}
