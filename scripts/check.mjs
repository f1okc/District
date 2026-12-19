// "npm run check": a quick health check you can run before starting the site.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
const say = (ok, text, fix) => { console.log(`${ok ? '  OK   ' : '  FIX  '} ${text}`); if (!ok) { bad++; if (fix) console.log(`         -> ${fix}`); } };

const major = Number(process.versions.node.split('.')[0]);
say(major >= 20, `Node.js ${process.versions.node}`, 'Install Node.js 20 or newer (see GUIDE.md, step 3).');
say(fs.existsSync(path.join(root, 'node_modules', 'fastify')), 'Packages are installed', 'Run:  npm install');
say(fs.existsSync(path.join(root, 'public', 'index.html')), 'The website files are here', 'Run this from inside the district folder.');
console.log(`  ${fs.existsSync(path.join(root, '.env')) ? 'OK  ' : 'INFO'}   ${fs.existsSync(path.join(root, '.env')) ? '.env found' : 'No .env file yet. That is fine. Copy .env.example to .env when you want AI keys.'}`);
say(fs.existsSync(path.join(root, 'public', 'vendor', 'sapphire.js')), 'The browser-extension engine is built', 'Run:  npm install   (or: node scripts/build-sapphire.mjs)');

/* Contact accounts: the data folder has to be writable, and an owner has to be set up to read the messages */
const dataDir = process.env.DISTRICT_DATA_DIR || path.join(root, 'data');
let writable = true;
try { fs.mkdirSync(dataDir, { recursive: true }); const probe = path.join(dataDir, '.write-test'); fs.writeFileSync(probe, 'ok'); fs.rmSync(probe); } catch { writable = false; }
say(writable, 'The data folder can be written to (accounts and contact messages)', `District can't write to ${dataDir}. Pick a folder you can write to with DISTRICT_DATA_DIR in .env.`);
{
  let envText = ''; try { envText = fs.readFileSync(path.join(root, '.env'), 'utf8'); } catch { /* no .env */ }
  const set = (k) => new RegExp('^\\s*' + k + '\\s*=\\s*\\S', 'm').test(envText) || !!process.env[k];
  console.log(`  ${set('ADMIN_USERS') && set('ADMIN_SETUP_CODE') ? 'OK  ' : 'INFO'}   ${set('ADMIN_USERS') && set('ADMIN_SETUP_CODE') ? 'Owner account is set up in .env (ADMIN_USERS and ADMIN_SETUP_CODE)' : 'No owner set for the Contact inbox yet. See GUIDE.md, Part 6, to read the messages people send.'}`);
}

const free = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
  s.listen(port, '127.0.0.1');
});
for (const [port, what, fix] of [[3000, 'the website', 'Close whatever uses it, or start with  PORT=3001 npm start']]) {
  say(await free(port), `Port ${port} is free for ${what}`, `Something is already using ${port}. ${fix}`);
}
console.log(bad ? `\n${bad} thing(s) to fix.\n` : '\nAll good. Start the site with:  npm start\n');
process.exit(bad ? 1 : 0);
