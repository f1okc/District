// "npm run music:install": downloads yt-dlp (the program District uses to get songs from YouTube Music) into the "bin" folder.
// Run it again any time to update it. YouTube changes often, and an old yt-dlp is the usual reason songs stop playing.
//
// It downloads from yt-dlp's own GitHub releases page and checks the file against the checksum list published next to it.
//   YT_DLP_RELEASE_URL   (only for testing) use a different address than https://github.com/yt-dlp/yt-dlp/releases/latest/download
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.env.YT_DLP_RELEASE_URL || 'https://github.com/yt-dlp/yt-dlp/releases/latest/download').replace(/\/+$/, '');

const { platform, arch } = process;
let asset = '';
if (platform === 'linux') asset = arch === 'x64' ? 'yt-dlp_linux' : arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp';   // plain "yt-dlp" needs Python 3
else if (platform === 'darwin') asset = 'yt-dlp_macos';
else if (platform === 'win32') asset = arch === 'arm64' ? 'yt-dlp_arm64.exe' : arch === 'ia32' ? 'yt-dlp_x86.exe' : 'yt-dlp.exe';
else asset = 'yt-dlp';
const target = path.join(root, 'bin', platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');

const say = (t) => console.log('  ' + t);
/* --if-missing  skip when a working copy (less than 45 days old) is already in the "bin" folder      --soft  never fail (used by "npm install", so a bad connection can't break the install) */
const soft = process.argv.includes('--soft'), ifMissing = process.argv.includes('--if-missing');
const die = (t) => { console.error('\n  Could not install yt-dlp: ' + t + (soft ? '\n  (The site still works. Music will use Piped until you run:  npm run music:install)' : '') + '\n'); process.exit(soft ? 0 : 1); };
if (soft && (process.env.CI || process.env.VERCEL || process.env.YT_DLP_SKIP)) process.exit(0);   // build servers don't need it
if (ifMissing) {
  const have = spawnSync(target, ['--version'], { encoding: 'utf8', timeout: 60000 });
  const v = have.status === 0 ? have.stdout.trim() : '', m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})/.exec(v);
  const days = m ? (Date.now() - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000 : 0;
  if (m && days <= 45) { say('yt-dlp ' + v + ' is already installed.'); process.exit(0); }
  if (m) say('yt-dlp ' + v + ' is about ' + Math.round(days) + ' days old. YouTube changes often, so getting a fresh copy ...');   // old copies are the usual reason songs stop playing
}

async function get(url, what) {
  let r;
  try { r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(180000) }); } catch (e) { die(`could not reach ${what} (${(e.cause && (e.cause.code || e.cause.message)) || e.message}). Check your internet connection and try again.`); }
  if (!r.ok) die(`${what} could not be downloaded (the address answered ${r.status}). Try again in a minute.`);
  return r;
}

console.log('');
say(`Getting yt-dlp (${asset}). It is about 40 MB, so this can take a minute ...`);
const sums = await (await get(base + '/SHA2-256SUMS', 'the checksum list')).text();
const want = sums.split('\n').map((l) => l.trim().split(/\s+/)).find((p) => p[1] === asset || p[1] === '*' + asset);
if (!want || !/^[0-9a-f]{64}$/i.test(want[0])) die(`${asset} is not on yt-dlp's release page for this computer (${platform}/${arch}).`);

const res = await get(base + '/' + asset, asset);
const bytes = Buffer.from(await res.arrayBuffer());
const got = crypto.createHash('sha256').update(bytes).digest('hex');
if (got !== want[0].toLowerCase()) die('the downloaded file did not match its checksum, so it was thrown away. Try again in a minute.');
say(`Downloaded ${(bytes.length / 1048576).toFixed(1)} MB and the checksum matches.`);

fs.mkdirSync(path.dirname(target), { recursive: true });
const tmp = target + '.download';
fs.writeFileSync(tmp, bytes, { mode: 0o755 });
fs.renameSync(tmp, target);
try { fs.chmodSync(target, 0o755); } catch { /* Windows has no such thing */ }

const v = spawnSync(target, ['--version'], { encoding: 'utf8', timeout: 60000 });
if (v.status === 0) say(`Installed: yt-dlp ${v.stdout.trim()}  ->  ${path.relative(process.cwd(), target) || target}`);
else {
  say('Saved, but it did not start: ' + ((v.stderr || v.error?.message || '').trim().split('\n')[0] || 'unknown reason'));
  if (asset === 'yt-dlp') say('This computer needs Python 3 for this version of yt-dlp (on Debian / the Chromebook terminal:  sudo apt install python3).');
  process.exit(1);
}
say('Now start (or restart) the site with:  npm start');
console.log('');
