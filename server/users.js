/*
  How many people use District, counted across every site that uses the front door (front.js).

    GET  /api/users        -> { enabled, users }
    POST /api/users/hello  -> counts one browser (the page asks once, the first time); same answer plus { counted }

  Nothing about the visitor is passed on: the front door only adds one to a number. The visitor's address is used here,
  in memory, so one visitor can't add thousands.
*/
import { frontDoor } from './front.js';

const PER_VISITOR = 200;   // new browsers one network address may add in a day (a whole school can share one)

export function registerUsers(app, { env, guard }) {
  const front = frontDoor(env);
  let kept = { at: 0, users: null };
  let day = '', hellos = new Map();

  const ask = async (init = {}) => {
    const r = await fetch(`${front.url}/users`, { ...init, headers: front.headers(), signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    if (!r.ok || !Number.isFinite(j.users)) throw new Error('no count');
    return j;
  };
  const answer = (extra = {}) => (kept.users === null ? { enabled: false } : { enabled: true, users: kept.users, ...extra });

  app.get('/api/users', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    if (!front.url) return { enabled: false };
    if (Date.now() - kept.at > 60_000) {
      try { kept = { at: Date.now(), users: (await ask()).users }; } catch { kept = { at: Date.now(), users: kept.users }; }
    }
    return answer();
  });

  app.post('/api/users/hello', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    if (guard && !guard.sameSite(req)) return reply.code(403).send({ enabled: false });
    if (!front.url) return { enabled: false };
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) { day = today; hellos = new Map(); }
    const ip = guard ? guard.ipOf(req) : req.ip, n = hellos.get(ip) || 0;
    if (n >= PER_VISITOR) return answer({ counted: false });
    hellos.set(ip, n + 1);
    if (hellos.size > 20_000) hellos.delete(hellos.keys().next().value);
    try {
      const j = await ask({ method: 'POST', body: '{}' });
      kept = { at: Date.now(), users: j.users };
      return answer({ counted: j.counted !== false });
    } catch { return { enabled: false }; }
  });
}
