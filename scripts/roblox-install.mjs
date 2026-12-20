/*
  npm run roblox:install

  Sets up the Roblox page. It does two things, both into the data/roblox folder (which is never uploaded to GitHub):
    1. Downloads the small host page from github.com/x8rr/webblox-built. We use ONE exact version of it (a fixed commit, below),
       so the code that runs in your browser can't change under you. Update the commit here after you have looked at a new one.
    2. Runs that project's own download script, which fetches Roblox's browser engine (about 255 MB) from Roblox's servers
       (clientsettings.roblox.com and setup.rbxcdn.com). The engine belongs to Roblox. District never stores or ships it.

  Run it again any time to get a newer engine. Files that are already complete are skipped.
*/
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ADVICE, probe } from './roblox-net.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const APP = path.join(ROOT, 'data', 'roblox', 'app');
const REPO = 'https://github.com/x8rr/webblox-built.git';
const COMMIT = '2a6ce05ed603c354f0dc6684b082c00ad69ebd6b';     // the version this was checked against
const NEED = ['webblox/index.html', 'webblox/host.js', 'webblox/host.css', 'webblox/sw.js', 'scripts/fetch-webblox.mjs'];

/* Start again once with network settings that work on more connections:
   IPv4 first (some Chromebook Linux setups can't use IPv6, which makes Node time out), and the computer's proxy if it has one. */
if (process.env.ROBLOX_INSTALL_CHILD !== '1') {
  const env = { ...process.env, ROBLOX_INSTALL_CHILD: '1', ROBLOX_NET_SHIM: '1', NODE_NO_WARNINGS: '1' };
  env.NODE_OPTIONS = [process.env.NODE_OPTIONS, '--dns-result-order=ipv4first', '--network-family-autoselection-attempt-timeout=3000'].filter(Boolean).join(' ');
  if (['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy'].some(k => process.env[k])) env.NODE_USE_ENV_PROXY = '1';
  const again = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit', env });
  process.exit(again.status ?? 1);
}

const say = m => console.log('  ' + m);
const die = m => { console.error('\n  ' + m + '\n'); process.exit(1); };
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', ...opts });
const git = (...args) => run('git', args, { cwd: APP, quiet: true });
const head = () => { const r = git('rev-parse', 'HEAD'); return r.status === 0 ? r.stdout.trim() : ''; };

console.log('\n  District: Roblox setup\n');
if (Number(process.versions.node.split('.')[0]) < 18) die('This needs Node 18 or newer. You have ' + process.versions.node + '.');
if (run('git', ['--version'], { quiet: true }).status !== 0) die('Git is not installed. Install it first (the District guide shows how), then run this again.');

/* ---- step 1: the host page ---- */
if (head() !== COMMIT || !NEED.every(f => fs.existsSync(path.join(APP, f)))) {
  say('1 of 3: getting the Roblox host page from GitHub...');
  fs.rmSync(APP, { recursive: true, force: true });
  fs.mkdirSync(APP, { recursive: true });
  let ok = git('init', '-q').status === 0 && git('remote', 'add', 'origin', REPO).status === 0;
  ok = ok && git('fetch', '-q', '--depth', '1', 'origin', COMMIT).status === 0 && git('checkout', '-q', 'FETCH_HEAD').status === 0;
  if (!ok) {   // some git servers refuse to hand out a single commit; take the whole history instead
    fs.rmSync(APP, { recursive: true, force: true });
    const c = run('git', ['clone', '-q', REPO, APP]);
    if (c.status !== 0 || git('checkout', '-q', COMMIT).status !== 0) die('Could not download the host page from GitHub. Check your internet connection and try again.');
  }
  if (head() !== COMMIT) die('The downloaded host page is not the version this was checked against, so it was not used.');
  const missing = NEED.filter(f => !fs.existsSync(path.join(APP, f)));
  if (missing.length) die('The host page is missing files (' + missing.join(', ') + '). Not using it.');
  say('Host page ready.');
} else {
  say('1 of 3: the host page is already here.');
}

/* ---- step 2: can this computer reach Roblox? (the real reason shows here, instead of a vague "fetch failed") ---- */
say('2 of 3: checking that this computer can reach Roblox...');
const HOSTS = [
  ['clientsettings.roblox.com', 'https://clientsettings.roblox.com/v2/client-version/WebClientApp'],
  ['clientsettingscdn.roblox.com', 'https://clientsettingscdn.roblox.com/v2/settings/application/WebClientApp'],
  ['setup.rbxcdn.com', 'https://setup.rbxcdn.com/webclient/']
];
const results = [];
for (const [name, url] of HOSTS) {
  const r = await probe(url);
  results.push(r);
  say((r.ok ? '  OK    ' : '  FAIL  ') + name + (r.ok ? '' : '  ->  ' + r.why + ' (' + r.code + ')'));
}
const failed = results.filter(r => !r.ok);
if (failed.length) {
  const kind = failed[0].fix;
  die(['This computer cannot reach Roblox right now, so there is nothing to download yet.', '', ...(ADVICE[kind] || ADVICE.other), '', 'When it can, run  npm run roblox:install  again.'].join('\n  '));
}

/* ---- step 3: Roblox's engine ---- */
say('3 of 3: downloading Roblox\'s browser engine from Roblox (about 255 MB, a few minutes)...');
say('You can stop with Ctrl + C and run this again later. It carries on where it stopped.\n');
const dl = run(process.execPath, ['--import', pathToFileURL(path.join(ROOT, 'scripts', 'roblox-net.mjs')).href, path.join(APP, 'scripts', 'fetch-webblox.mjs')], { cwd: APP });
if (dl.status !== 0) die('The engine download stopped. The line starting with [webblox] above says why. Run  npm run roblox:install  again and it picks up where it stopped. If it keeps failing, copy that line and send it to whoever is helping you.');

console.log('\n  Done. Roblox is installed.');
console.log('  Start District again (npm start), then click the Roblox button in the left bar.\n');
