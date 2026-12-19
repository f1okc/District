/*
  The owner's accounts tool. Run it on the computer or server where District's data folder is:

    npm run accounts -- list                      show every account
    npm run accounts -- delete <name>             remove an account and its messages
    npm run accounts -- reset-password <name>     give an account a new temporary password (shown once)
    npm run accounts -- make-owner <name>         mark an existing account as an owner (the name must also be in ADMIN_USERS in .env)

  It edits the same files the website uses (data/accounts.json and data/inbox.json). The website notices the change by itself.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { hashPw } from '../server/accounts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const DATA = process.env.DISTRICT_DATA_DIR || path.join(ROOT, 'data');
const accFile = path.join(DATA, 'accounts.json'), inboxFile = path.join(DATA, 'inbox.json');
const read = (f, d) => { try { return { ...d, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { if (e.code === 'ENOENT') return d; console.error('Could not read ' + f + ': ' + e.message); process.exit(1); } };
const write = (f, v) => { fs.mkdirSync(DATA, { recursive: true, mode: 0o700 }); const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 }); fs.renameSync(tmp, f); };

const [cmd, who] = process.argv.slice(2), name = String(who || '').toLowerCase();
const acc = read(accFile, { users: {}, sessions: {} });
const need = () => { if (!name || !Object.hasOwn(acc.users, name)) { console.error(name ? `There is no account called "${name}".` : 'Say which account, for example:  npm run accounts -- ' + cmd + ' alice'); process.exit(1); } };

if (cmd === 'list') {
  const rows = Object.values(acc.users).sort((a, b) => a.created - b.created);
  if (!rows.length) console.log('No accounts yet.');
  rows.forEach((u) => console.log(`${u.name.padEnd(22)} ${new Date(u.created).toISOString().slice(0, 10)}${u.admin ? '   owner' : ''}`));
  console.log(`\n${rows.length} account${rows.length === 1 ? '' : 's'}.  Data folder: ${DATA}`);
} else if (cmd === 'delete') {
  need(); delete acc.users[name];
  for (const [k, s] of Object.entries(acc.sessions)) if (s.u === name) delete acc.sessions[k];
  const inbox = read(inboxFile, { tickets: [] }); const before = inbox.tickets.length; inbox.tickets = inbox.tickets.filter((t) => t.user !== name);
  write(accFile, acc); write(inboxFile, inbox); console.log(`Removed "${name}" and ${before - inbox.tickets.length} of their message conversation(s).`);
} else if (cmd === 'reset-password') {
  need(); const temp = crypto.randomBytes(9).toString('base64url');
  Object.assign(acc.users[name], await hashPw(temp));
  for (const [k, s] of Object.entries(acc.sessions)) if (s.u === name) delete acc.sessions[k];
  write(accFile, acc); console.log(`New temporary password for "${name}":  ${temp}\nGive it to them privately. They can change it on the Contact page after signing in.`);
} else if (cmd === 'make-owner') {
  need(); acc.users[name].admin = true; write(accFile, acc);
  console.log(`"${name}" is marked as an owner.` + (new RegExp('(^|,)\\s*' + name + '\\s*(,|$)', 'i').test(process.env.ADMIN_USERS || '') ? '' : `\nNow add ${name} to ADMIN_USERS in your .env file and restart District.`));
} else {
  console.log('Usage:\n  npm run accounts -- list\n  npm run accounts -- delete <name>\n  npm run accounts -- reset-password <name>\n  npm run accounts -- make-owner <name>');
  process.exit(cmd ? 1 : 0);
}
