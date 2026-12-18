// Makes and manages the staff accounts that can upload to the District Web Store.
//
//   npm run staff -- add <name>        make a staff account (asks for a password)
//   npm run staff -- passwd <name>     change a password
//   npm run staff -- remove <name>     delete an account
//   npm run staff -- list              show the names
//
// Accounts are stored (with the password scrambled, never as plain text) in data/staff.json.
// That file is never committed to git. Passwords must be at least 12 characters.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../server/store.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DISTRICT_DATA_DIR || path.join(ROOT, 'data');
const FILE = path.join(DATA, 'staff.json');
const [cmd, rawName] = process.argv.slice(2);
const name = String(rawName || '').trim().toLowerCase();

const load = () => { try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return Array.isArray(j.users) ? j.users : []; } catch { return []; } };
function save(users) {
  fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ users }, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}
const die = (m) => { console.error('\n  ' + m + '\n'); process.exit(1); };

let lines = null;   // used when the password is piped in instead of typed
function ask(question) {
  if (process.stdin.isTTY) {
    return new Promise((resolve) => {
      process.stdout.write(question);
      const stdin = process.stdin; let text = '';
      stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
      const onData = (ch) => {
        for (const c of ch) {
          if (c === '\u0003') { stdin.setRawMode(false); process.stdout.write('\n'); process.exit(130); }
          if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); process.stdout.write('\n'); return resolve(text); }
          if (c === '\u007f' || c === '\b') text = text.slice(0, -1); else if (c >= ' ') text += c;
        }
      };
      stdin.on('data', onData);
    });
  }
  lines ||= readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  return lines.next().then((r) => r.value || '');
}
async function newPassword() {
  const a = await ask('  New password (12 or more characters): ');
  if (a.length < 12) die('That password is too short. Use at least 12 characters, like a few words in a row.');
  const b = await ask('  Type it again: ');
  if (a !== b) die('The two passwords did not match.');
  return a;
}

if (cmd === 'list') {
  const u = load();
  console.log(u.length ? '\n  Staff accounts:\n' + u.map((x) => '   - ' + x.name).join('\n') + '\n' : '\n  No staff accounts yet. Make one with:  npm run staff -- add <name>\n');
} else if (cmd === 'add' || cmd === 'passwd') {
  if (!/^[a-z0-9_.-]{2,40}$/.test(name)) die('Give a name with 2 to 40 letters, numbers, dots, dashes or underscores. Example:  npm run staff -- add ava');
  const users = load(), have = users.find((u) => u.name === name);
  if (cmd === 'add' && have) die('There is already an account called "' + name + '". To change its password:  npm run staff -- passwd ' + name);
  if (cmd === 'passwd' && !have) die('There is no account called "' + name + '".');
  const h = await hashPassword(await newPassword());
  const rec = { name, ...h, createdAt: have ? have.createdAt : Date.now(), changedAt: Date.now() };
  save(have ? users.map((u) => (u.name === name ? rec : u)) : [...users, rec]);
  console.log('\n  Done. "' + name + '" can now sign in from the Staff button in the Web Store.\n  (Restart is not needed. If someone was already signed in as this name, they stay signed in for up to 2 hours.)\n');
} else if (cmd === 'remove') {
  const users = load(); if (!users.some((u) => u.name === name)) die('There is no account called "' + name + '".');
  save(users.filter((u) => u.name !== name));
  console.log('\n  Removed "' + name + '". If they are signed in right now, restart the server to end that session.\n');
} else {
  console.log('\n  Staff accounts for the District Web Store\n\n    npm run staff -- add <name>\n    npm run staff -- passwd <name>\n    npm run staff -- remove <name>\n    npm run staff -- list\n');
}
process.exit(0);
