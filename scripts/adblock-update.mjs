/*
  Refreshes District's ad list.

    npm run adblock:update

  It downloads the "unified hosts" list from StevenBlack/hosts (MIT license, https://github.com/StevenBlack/hosts),
  keeps only the website names, and saves them in server/adblock-hosts.txt.gz.
  District already ships with a list, so you only need this now and then, to pick up new ad servers.
  The site reads the list when it starts, so restart it afterwards.

  You can also point it at a hosts file you downloaded yourself:  node scripts/adblock-update.mjs my-hosts.txt
*/
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'adblock-hosts.txt.gz');
const URL_HOSTS = 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts';

let text;
try {
  if (process.argv[2]) text = fs.readFileSync(process.argv[2], 'utf8');
  else {
    console.log('Downloading the list from GitHub…');
    const r = await fetch(URL_HOSTS, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error('GitHub answered with HTTP ' + r.status);
    text = await r.text();
  }
} catch (e) {
  console.error('\nCould not get the list: ' + (e.cause?.code || e.message) + '\nCheck your internet connection and try again. District keeps using the list it already has.');
  process.exit(1);
}

const LABEL = /^(?!-)[a-z0-9_-]{1,63}(?<!-)$/;
const hosts = new Set();
for (const line of text.split(/\r?\n/)) {
  const m = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+([^\s#]+)/.exec(line.trim());
  if (!m) continue;
  const h = m[1].toLowerCase().replace(/\.$/, '');
  if (h.length > 253 || !h.includes('.') || /^[\d.]+$/.test(h) || h === 'localhost.localdomain') continue;   // skip the file's own "localhost" lines and IP addresses
  if (h.split('.').every(l => LABEL.test(l))) hosts.add(h);
}
if (hosts.size < 5000) { console.error('\nThat file has only ' + hosts.size + ' names, which is too few. Nothing was changed.'); process.exit(1); }

fs.writeFileSync(out, zlib.gzipSync([...hosts].sort().join('\n') + '\n', { level: 9 }));
console.log('Saved ' + hosts.size.toLocaleString() + ' ad and tracker names to server/adblock-hosts.txt.gz. Restart District to use them.');
