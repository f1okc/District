/*
  The tunnel guard: who may use District's tunnel and relay.

  Without it, anyone who knows the address could point their own program, or another website, at District and use it as
  a free relay. The guard does three small things:

    1. A tunnel connection must come from a page on District itself. Browsers always say which website a connection comes
       from (the Origin header), and a web page cannot fake it, so other websites cannot borrow your tunnel.
    2. The same check for Dynamo's relay, which uses ordinary page requests instead (the Sec-Fetch-Site header).
    3. One network address may only hold so many tunnel connections at once, so a single user cannot use them all up.
       The limit is high on purpose: a whole school can share one address.

  It cannot stop someone who writes their own program and fakes the headers. It stops the easy and the accidental cases,
  which are the ones that actually happen. Turn it off with WISP_ORIGIN_CHECK=0. Add other sites that may use your
  tunnel (for example a second domain) with ALLOWED_ORIGINS=other.example,third.example.
*/

const flag = (v, d) => (v === undefined || v === '' ? d : !/^(0|false|off|no)$/i.test(String(v)));

const hostOf = (value) => {
  try { return new URL(value.includes('://') ? value : 'http://' + value).host.toLowerCase(); } catch { return ''; }
};
const isLocalAddress = (ip) => /^(::1|127\.|::ffff:127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(10|192\.168)\.|fc|fd)/i.test(ip || '');

export function createGuard({ env = process.env } = {}) {
  const originCheck = flag(env.WISP_ORIGIN_CHECK, true);
  const perIp = env.WISP_MAX_PER_IP === undefined || env.WISP_MAX_PER_IP === '' ? 800 : Math.max(0, Number(env.WISP_MAX_PER_IP) || 0);
  const extra = new Set(String(env.ALLOWED_ORIGINS || '').split(',').map((s) => hostOf(s.trim())).filter(Boolean));
  const open = new Map();                     // address -> how many tunnel connections it holds right now
  const stats = { open: 0, refusedOrigin: 0, refusedBusy: 0 };

  /* The address a request really comes from. Behind a hosting service the socket is the service, so the forwarded
     address is believed only when the socket itself is a private or local one. */
  const ipOf = (req) => {
    const remote = (req.socket && req.socket.remoteAddress) || '';
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return (fwd && isLocalAddress(remote) ? fwd : remote) || 'unknown';
  };

  /* The names this site is reached by: the Host the request came to, the Host a hosting service forwards, and ALLOWED_ORIGINS. */
  const ownHosts = (req) => {
    const out = new Set(extra);
    for (const h of [req.headers.host, String(req.headers['x-forwarded-host'] || '').split(',')[0].trim()]) {
      const x = hostOf(h || ''); if (x) out.add(x);
    }
    return out;
  };

  /* A WebSocket upgrade: the page that opened it must be on this site. */
  const originOk = (req) => {
    if (!originCheck) return true;
    const origin = req.headers.origin;
    if (!origin) return false;               // a browser always sends one; a script usually does not
    return ownHosts(req).has(hostOf(origin));
  };

  /* An ordinary request (Dynamo's relay): it must come from a page on this site, or from the person typing the address. */
  const sameSite = (req) => {
    if (!originCheck) return true;
    const sfs = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (sfs) return sfs === 'same-origin' || sfs === 'none';
    const from = req.headers.origin || req.headers.referer;      // browsers too old to send Sec-Fetch headers
    return !!from && ownHosts(req).has(hostOf(from));
  };

  /* Take a tunnel slot for this address. Returns a function that gives it back, or null when the address holds too many. */
  const take = (req) => {
    const ip = ipOf(req);
    const n = open.get(ip) || 0;
    if (perIp && n >= perIp) { stats.refusedBusy++; return null; }
    open.set(ip, n + 1); stats.open++;
    let done = false;
    return () => {
      if (done) return; done = true;
      stats.open--;
      const m = (open.get(ip) || 1) - 1;
      if (m <= 0) open.delete(ip); else open.set(ip, m);
    };
  };

  const refuse = (socket, code = 403, text = 'Forbidden') => {
    try { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { /* the socket is already gone */ }
    try { socket.destroy(); } catch { /* same */ }
  };

  return {
    enabled: originCheck, perIp, originOk, sameSite, take, refuse, ipOf,
    noteOrigin() { stats.refusedOrigin++; },
    view: () => ({ originCheck, perIp, open: stats.open, refusedOrigin: stats.refusedOrigin, refusedBusy: stats.refusedBusy })
  };
}
