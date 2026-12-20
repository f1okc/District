/*
  Used by `npm run roblox:install`. Two jobs:
    1. Loaded in front of the engine download script (node --import), it makes the download say WHY it failed
       (Node only says "fetch failed"), waits instead of hanging forever, and tries again when the connection hiccups.
    2. Exports explain() and probe(), which the installer uses to check the network before the big download.
  It changes nothing else about how the download works.
*/

const rawFetch = globalThis.fetch;   // the real one, taken before the wrapper below replaces it

/** A plain-words reason for a failed request. Returns { code, why, fix }. */
export function explain(err, url = '') {
  const c = (err && err.cause) || err || {};
  const inner = Array.isArray(c.errors) && c.errors[0] ? c.errors[0] : null;     // "all addresses failed" keeps the real reasons in here
  const code = String(c.code || (inner && inner.code) || c.name || (err && err.name) || '');
  const msg = String(c.message || (err && err.message) || '');
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  if (/cancel|proxy|tunnel/i.test(code + ' ' + msg) && !/^(ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT)$/.test(code)) return { code, why: 'a proxy or filter on the network refused the connection', fix: 'blocked' };
  if (/^(ENOTFOUND|EAI_AGAIN|EAI_FAIL|EAI_NODATA)$/.test(code)) return { code, why: `the name ${host || 'of the site'} could not be looked up`, fix: 'blocked' };
  if (/^(ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|EPIPE)$/.test(code)) return { code, why: 'the connection was refused or cut off', fix: 'blocked' };
  if (/^(ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|AbortError|TimeoutError)$/.test(code)) return { code, why: 'it took too long to answer', fix: 'slow' };
  if (/CERT|SELF_SIGNED|ISSUER|SSL|TLS|certificate/i.test(code + ' ' + msg)) return { code, why: 'the secure connection was checked and failed (something on the network is replacing the certificate)', fix: 'cert' };
  return { code: code || 'error', why: msg || 'unknown error', fix: 'other' };
}

export const ADVICE = {
  blocked: [
    'Something between this computer and Roblox is blocking the connection. That is usually a school or work filter, or a',
    'router/DNS filter. Run this once on a different network (home Wi-Fi, or your phone as a hotspot), then switch back.',
    'The downloaded files stay on this computer.',
    'Note: District\'s tunnel leaves from the computer that runs District, so the game itself needs the same access to Roblox.'
  ],
  slow: [
    'The connection is very slow or half-working. Try again in a minute. If it keeps happening, switch Wi-Fi or use a phone hotspot.'
  ],
  cert: [
    'The network is intercepting secure connections (common on school and work networks), so the download is refused on purpose.',
    'Run this once on a different network (home Wi-Fi, or your phone as a hotspot). The downloaded files stay on this computer.'
  ],
  other: ['Copy the line above into a message to whoever is helping you.']
};

/** Checks that one address answers. Any answer counts (even "not found"), because that proves we can reach the site. */
export async function probe(url, ms = 20000) {
  const t0 = Date.now();
  try {
    const res = await rawFetch(url, { method: 'GET', signal: AbortSignal.timeout(ms), redirect: 'manual' });
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return { ok: true, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, ...explain(e, url), ms: Date.now() - t0 };
  }
}

/* ---- the fetch wrapper (only when this file is loaded with --import) ---- */
if (process.env.ROBLOX_NET_SHIM === '1' && !globalThis.__robloxNetShim) {
  globalThis.__robloxNetShim = true;
  const real = rawFetch;
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const hostOf = (u) => { try { return new URL(u).hostname; } catch { return u; } };
  async function tryOnce(url, input, init, attempts) {
    let last;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 45000);        // only waits for the server to start answering; the body can take as long as it needs
      if (init.signal) { if (init.signal.aborted) ctl.abort(); else init.signal.addEventListener('abort', () => ctl.abort(), { once: true }); }
      try {
        const res = await real(url === input ? input : url, { ...init, signal: ctl.signal });
        clearTimeout(timer);
        return { res };
      } catch (e) {
        clearTimeout(timer);
        last = e;
        if (init.signal && init.signal.aborted) throw e;
        if (attempt < attempts) await wait(attempt * 2000);
      }
    }
    return { err: last };
  }
  globalThis.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    const first = await tryOnce(url, input, init, 6);
    if (first.res) return first.res;
    // Roblox serves its settings from two addresses. If the "cdn" one will not answer, ask the other one for the same thing.
    if (hostOf(url) === 'clientsettingscdn.roblox.com' && typeof input === 'string') {
      const alt = input.replace('//clientsettingscdn.roblox.com', '//clientsettings.roblox.com');
      const second = await tryOnce(alt, alt, init, 3);
      if (second.res) { console.log('[webblox] clientsettingscdn.roblox.com did not answer, used clientsettings.roblox.com instead'); return second.res; }
    }
    const x = explain(first.err, url);
    const err = new Error(`could not reach ${hostOf(url)} (${x.code}): ${x.why}`);
    err.cause = first.err;
    throw err;
  };
}
