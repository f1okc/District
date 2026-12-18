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
say(fs.existsSync(path.join(root, 'node_modules', 'rammerhead')), 'Rammerhead is installed', 'Optional. If it failed to install, the other two proxies still work.');

{
  let staff = 0; try { staff = (JSON.parse(fs.readFileSync(path.join(process.env.DISTRICT_DATA_DIR || path.join(root, 'data'), 'staff.json'), 'utf8')).users || []).length; } catch { /* none yet */ }
  console.log(`  INFO   ${staff ? staff + ' Web Store staff account(s)' : 'No Web Store staff accounts yet. To let someone upload to the Web Store, run:  npm run staff -- add <name>'}`);
}

const free = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
  s.listen(port, '127.0.0.1');
});
for (const [port, what, fix] of [[3000, 'the website', 'Close whatever uses it, or start with  PORT=3001 npm start'], [8080, 'Rammerhead', 'Close whatever uses it, or put  RAMMERHEAD_PORT=8090  in your .env file']]) {
  say(await free(port), `Port ${port} is free for ${what}`, `Something is already using ${port}. ${fix}`);
}
console.log(bad ? `\n${bad} thing(s) to fix.\n` : '\nAll good. Start the site with:  npm start\n');
process.exit(bad ? 1 : 0);
