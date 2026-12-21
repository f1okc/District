// "npm run emulator:install": downloads EmulatorJS and the small set of console "cores" that District's homebrew games need,
// into the "emulatorjs" folder. "npm install" runs it for you.
//
// Why not just add EmulatorJS to package.json? Its npm package pulls in every core it knows (about 300 MB, including PlayStation and
// Nintendo 64), plus a pile of build tools. This takes only the files District uses, about 20 MB.
//
// Everything comes from the official npm registry, at one fixed version, and each download is checked against the SHA-512 checksum
// written below before anything is unpacked. A download that doesn't match is thrown away.
//   EMULATOR_REGISTRY   (only for testing) use a different address than https://registry.npmjs.org
//   EMULATOR_SKIP=1     do nothing
// Licenses: EmulatorJS is GPL-3.0. Each core is the open-source emulator it is named after (FCEUmm, Snes9x, Gambatte, mGBA,
// Genesis Plus GX, SMS Plus, Stella). Their license files are copied into emulatorjs/licenses/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const registry = (process.env.EMULATOR_REGISTRY || 'https://registry.npmjs.org').replace(/\/+$/, '');
const out = path.join(root, 'emulatorjs');
const V = '4.2.3';

const PKGS = [
  ['emulatorjs', 'sha512-7z3qaA4LwyurhuGvdMUDF9xJpEbxC3SNy9+E9tSaOsRo8FCS2QXam/0k/lc9kqHWRFIlLKWahNjPAStyL0rFnw=='],
  ['core-fceumm', 'sha512-XX9Vv2N/hzp0TstNMCTSppEs+sg+1lpJpPdSDuRqIO/cwdt7dUcF+WjNX1yQJLRbP5+XwcNHZ6K4BKy8CJpndQ=='],
  ['core-snes9x', 'sha512-JTe9Rv9eOuCkgkG4ILwuCZUqNcVI3m9ju1NHTTjridUlFgJSqL4DUqF/vLKN9olCpsqlJFfcCayAOoikJxefwA=='],
  ['core-gambatte', 'sha512-Oq3AJL9SKnMsNAmtAP2eN934TQts3NHeaAe0z1BO9Lx/L3xDZKLpxL+XwgcSXIrl4Sx1oXxYEUwD7JjPEQ0DGg=='],
  ['core-mgba', 'sha512-daiHzZQKEr+P9fra7j5YoEAXiyYUEtBhFQ8EAV/SeCtrkvqtayU7GQ9LYgoSgzkKSwsbNSskApqGuA9EGARYPA=='],
  ['core-genesis_plus_gx', 'sha512-D1e2XA2CPRAjfr0JurpXJgR9dePxl/xHtaE8v1T9BqD9A3DLfobIFWsWU9jCFS4NfUxCvcLdTYdY/We3QzvcTw=='],
  ['core-smsplus', 'sha512-93G2pY9HJVl5pImoIQbDhtswVkX9aIgrrihdGTFHqurhisYHl74XCpzmCoMzdB5UMx09nFW12S+n+bLTIuiLrA=='],
  ['core-stella2014', 'sha512-bs5az26pMrM6jswhZ5YxBXLpIwclwfdnWVbaEpip7yjJFQHactL7KYH7hVLts0JWDnfEK2lNxh4zlTfI6HAHmQ=='],
];

const say = (t) => console.log('  ' + t);
/* --if-missing  skip when everything is already there      --soft  never fail (used by "npm install", so a bad connection can't break the install) */
const soft = process.argv.includes('--soft'), ifMissing = process.argv.includes('--if-missing');
const die = (t) => { console.error('\n  Could not install the console games: ' + t + (soft ? '\n  (The site still works, it just won\u2019t show the console games. To try again:  npm run emulator:install)' : '') + '\n'); process.exit(soft ? 0 : 1); };
if (process.env.EMULATOR_SKIP || (soft && (process.env.CI || process.env.VERCEL))) process.exit(0);   // build servers don't need it

const have = () => fs.existsSync(path.join(out, 'data', 'loader.js')) && fs.existsSync(path.join(out, 'installed.json')) && (() => { try { return JSON.parse(fs.readFileSync(path.join(out, 'installed.json'), 'utf8')).version === V; } catch { return false; } })();
if (ifMissing && have()) { say('The console games are already installed.'); process.exit(0); }

/* a tar file, read in memory: [{ name, data }] for the entries `want(name)` says yes to. Handles long names (pax and GNU). */
function untar(buf, want) {
  const files = []; let off = 0, longName = '', pax = '';
  const str = (a, b) => buf.toString('utf8', a, b).replace(/\0.*$/s, '');
  while (off + 512 <= buf.length) {
    if (buf.subarray(off, off + 512).every((b) => b === 0)) break;   // end of archive
    const type = String.fromCharCode(buf[off + 156] || 48), size = parseInt(str(off + 124, off + 136).trim() || '0', 8), body = off + 512;
    let name = str(off, off + 100); const prefix = str(off + 345, off + 500); if (prefix) name = prefix + '/' + name;
    if (type === 'x') { const m = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(buf.toString('utf8', body, body + size)); if (m) pax = m[1]; }
    else if (type === 'L') longName = buf.toString('utf8', body, body + size).replace(/\0.*$/s, '');
    else if (type === '0' || type === '\0') {
      const n = (pax || longName || name).replace(/^\.\//, ''); pax = longName = '';
      if (want(n)) files.push({ name: n, data: buf.subarray(body, body + size) });
    } else { pax = longName = ''; }
    off = body + Math.ceil(size / 512) * 512;
  }
  return files;
}

async function download(name, want) {
  const file = `${name}-${V}.tgz`;
  let r;
  try { r = await fetch(`${registry}/@emulatorjs/${name}/-/${file}`, { redirect: 'follow', signal: AbortSignal.timeout(240000) }); }
  catch (e) { die(`could not reach the npm registry (${(e.cause && (e.cause.code || e.cause.message)) || e.message}). Check the internet connection and try again.`); }
  if (!r.ok) die(`${file} could not be downloaded (the registry answered ${r.status}). Try again in a minute.`);
  return Buffer.from(await r.arrayBuffer());
}

console.log('');
say('Getting the console games engine (EmulatorJS and 7 console cores). About 20 MB to download, so this can take a minute ...');
const tmp = out + '.new';
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(path.join(tmp, 'cores', 'reports'), { recursive: true });
fs.mkdirSync(path.join(tmp, 'licenses'), { recursive: true });

const keep = [];
for (const [name, want] of PKGS) {
  const tgz = await download(name, want);
  const got = 'sha512-' + crypto.createHash('sha512').update(tgz).digest('base64');
  if (got !== want) die(`${name} did not match its checksum, so it was thrown away. Try again in a minute.`);
  let tar; try { tar = zlib.gunzipSync(tgz); } catch { die(`${name} was damaged.`); }
  const core = name.startsWith('core-');
  const ok = n => core
    ? /^package\/[a-z0-9_]+(-legacy)?-wasm\.data$/.test(n) || /^package\/reports\/[a-z0-9_]+\.json$/.test(n) || /^package\/(LICENSE|COPYING)[A-Za-z.]*$/i.test(n)   // the threaded builds need a special server setup, so they are skipped
    : /^package\/data\/(?!cores\/)[^]*[^/]$/.test(n) || /^package\/LICENSE$/.test(n);
  const files = untar(tar, ok);
  if (!files.length) die(`${name} had nothing in it that District needs.`);
  for (const f of files) {
    const rel = f.name.replace(/^package\//, '');
    let dest;
    if (!core && rel === 'LICENSE') dest = path.join('licenses', 'EmulatorJS-LICENSE.txt');
    else if (!core) dest = rel;                                                    // data/...
    else if (/\.data$/.test(rel)) dest = path.join('cores', rel);
    else if (/^reports\//.test(rel)) dest = path.join('cores', rel);
    else dest = path.join('licenses', name + '-' + path.basename(rel) + '.txt');
    const full = path.join(tmp, dest);
    if (!full.startsWith(tmp + path.sep)) continue;                                // never write outside the folder
    fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, f.data);
  }
  keep.push(name); say(`${name} ok`);
}
fs.writeFileSync(path.join(tmp, 'installed.json'), JSON.stringify({ version: V, packages: keep, at: new Date().toISOString() }, null, 2) + '\n');
fs.rmSync(out, { recursive: true, force: true });
fs.renameSync(tmp, out);
say('Console games are installed.\n');
