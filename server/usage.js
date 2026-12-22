/*
  The shared daily count of hosted AI requests: every visitor adds to the same number.

  A day here is a UTC day, so the count goes back to zero at 00:00 UTC. The number is kept in data/ai-usage.json,
  so restarting District keeps it. (A host that wipes its disk on restart starts the count again.)

  limit: the most requests allowed in one day, for everyone together. 0 means no limit, only counting.
*/
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_DAILY_LIMIT = 5000;
export const dailyLimit = (value, otherwise = DEFAULT_DAILY_LIMIT) => {
  const n = String(value ?? '').trim() === '' ? NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : otherwise;
};

export function createUsage({ file, limit = DEFAULT_DAILY_LIMIT, now = Date.now }) {
  const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
  let day = dayOf(now()), used = 0;
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.day === day && Number.isFinite(saved.used)) used = Math.max(0, Math.floor(saved.used));
  } catch { /* nothing saved yet */ }

  const roll = () => { const d = dayOf(now()); if (d !== day) { day = d; used = 0; } };
  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify({ day, used }));
      fs.renameSync(file + '.tmp', file);
    } catch { /* a disk that can't be written only means the count is not kept across restarts */ }
  };
  const resetsAt = () => { const d = new Date(now()); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

  return {
    limit,
    /* Counts one request. Returns a function that takes it back (for a request that got no answer), or null when today is full. */
    take() {
      roll();
      if (limit && used >= limit) return null;
      used++; save();
      const mine = day;
      let done = false;
      return () => { if (done) return; done = true; roll(); if (mine === day && used > 0) { used--; save(); } };
    },
    full() { roll(); return limit > 0 && used >= limit; },
    resetsIn() { return resetsAt() - now(); },
    view() { roll(); return { used, limit, resetsAt: new Date(resetsAt()).toISOString(), now: new Date(now()).toISOString() }; }
  };
}
