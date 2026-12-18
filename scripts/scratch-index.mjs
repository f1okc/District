// Builds public/data/scratch-games.js, the game list for the "Scratch Views" source.
//
//   npm run games:scratch                 reads the file list from GitHub (needs internet)
//   npm run games:scratch -- list.txt     reads a plain list of paths, one per line
//                                         (for example: git ls-tree -r --name-only HEAD > list.txt)
//
// The repo keeps one file per game:   gfiles/<title> - (<project id>).html
// and one picture per game:           covers/Cover <title> - (<project id>).png
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const REPO = 'nineloavesstudios-hash/Scratch-Views-CDN', BRANCH = 'main';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'scratch-games.js');

async function names() {
  const file = process.argv[2];
  if (file) return readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  const headers = { 'User-Agent': 'district-scratch-index', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const r = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`, { headers });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}. Try again later, or give this script a list of paths instead.`);
  const j = await r.json();
  if (j.truncated) throw new Error('GitHub cut the file list short. Give this script a list of paths instead.');
  return j.tree.filter(x => x.type === 'blob').map(x => x.path);
}

const all = await names();
const covers = new Set(all.filter(n => n.startsWith('covers/')));
const rx = /^gfiles\/(.*) - \((\d+)\)\.html$/;
const rows = [];
for (const n of all) {
  const m = rx.exec(n); if (!m) continue;
  const stem = n.slice('gfiles/'.length, -'.html'.length);
  rows.push([m[1], m[2], covers.has('covers/Cover ' + stem + '.png') ? 1 : 0]);
}
if (rows.length < 50) throw new Error('Found only ' + rows.length + ' games. Something is wrong with the list.');
rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
const text = '/* Made by scripts/scratch-index.mjs from ' + REPO + '. Each row is [title, project id, has a cover picture]. */\n'
  + 'const SCRATCH_GAMES = ' + JSON.stringify(rows) + ';\n';
writeFileSync(OUT, text);
console.log('Wrote ' + rows.length + ' games to public/data/scratch-games.js (' + Math.round(text.length / 1024) + ' KB).');
