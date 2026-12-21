/*
  Pauses an outside service that keeps failing, so District stops hammering it.

  When YouTube, SoundCloud or an AI service fails again and again, asking it more only makes things worse: the
  site sees more requests from this server, and every visitor waits for an answer that is not coming. So each
  service has a small breaker:

    closed  -> everything goes through. Failures are counted in a row; one success starts the count again.
    open    -> after enough failures in a row the service is paused for a minute (five minutes when the
               trouble is that it can't be reached at all). Nothing is sent to it, and visitors get a plain
               "paused" message at once instead of waiting.
    probing -> when the pause ends, one request is let through to see if the service is back. If it works the
               breaker closes. If not, the pause starts again. A probe that never reports is forgotten after
               a minute so a lost request can't keep a service paused for good.

  The idea (a count of failures in a row, a timed pause, one test request) comes from circuit breakers in
  general. There is nothing here to configure per visitor: it is shared by everyone who uses the server.
*/

/* What yt-dlp, fetch and Node say when a site can't be reached at all (as opposed to saying no). */
export const UNREACHABLE = /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|Network is unreachable|Temporary failure in name resolution|Name or service not known|getaddrinfo|timed out|fetch failed|socket hang up/i;

export function createBreakers({ now = Date.now, probeStaleMs = 60_000 } = {}) {
  const all = new Map();
  const get = (name) => {
    let b = all.get(name);
    if (!b) { b = { name, openAfter: 5, openMs: 60_000, longMs: 300_000, label: name, fails: 0, openUntil: 0, probing: 0, why: '', at: 0, trips: 0, long: false }; all.set(name, b); }
    return b;
  };
  const open = (b, long) => { b.long = !!long; b.openUntil = now() + (long ? b.longMs : b.openMs); b.probing = 0; b.fails = 0; b.trips++; };

  return {
    /* Say how a service should behave. Optional: the defaults are five failures in a row, a one-minute pause, five minutes when unreachable. */
    config(name, o = {}) { const b = get(name); Object.assign(b, o); return this; },

    /* Is the service paused right now? Only looks, never uses up the test request. */
    paused(name) { const b = all.get(name); return !!b && b.openUntil > now(); },

    /* May a request go out? { ok: true } or { ok: false, retryIn: ms }. With single, only one test request goes out after a pause. */
    allow(name, { single = false } = {}) {
      const b = get(name), t = now();
      if (b.openUntil > t) return { ok: false, retryIn: b.openUntil - t };
      if (b.openUntil && single) {
        if (b.probing && t - b.probing < probeStaleMs) return { ok: false, retryIn: b.probing + probeStaleMs - t };
        b.probing = t;
      }
      return { ok: true, probe: !!b.openUntil };
    },

    /* The service answered properly (even "no, that song is gone" means the service is fine). */
    ok(name) { const b = get(name); b.fails = 0; b.openUntil = 0; b.probing = 0; },

    /* A request finished but says nothing about the service (a test request that only showed a local problem). */
    neutral(name) { const b = all.get(name); if (b) b.probing = 0; },

    /* The service failed. long = it could not be reached at all. */
    bad(name, why = '', { long = false } = {}) {
      const b = get(name), t = now();
      b.why = String(why || '').replace(/\s+/g, ' ').slice(0, 100); b.at = t;
      if (b.openUntil && b.openUntil <= t) { open(b, long); return true; }                    // the test request failed: pause again
      if (b.openUntil > t) { if (long) b.long = true; return false; }                          // already paused; a late failure changes nothing
      b.fails++;
      if (b.fails >= b.openAfter) { open(b, long); return true; }
      return false;
    },

    /* What to show: only services that have had trouble. */
    view() {
      const t = now(), out = {};
      for (const b of all.values()) {
        if (!b.trips && !b.fails) continue;
        const paused = b.openUntil > t;
        out[b.name] = { label: b.label, state: paused ? 'paused' : b.openUntil ? 'testing' : b.fails ? 'shaky' : 'ok', retryIn: paused ? Math.ceil((b.openUntil - t) / 1000) : 0, failures: b.fails, times: b.trips, why: b.why };
      }
      return out;
    }
  };
}
