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
  const r = process.env.ROBLOX_SKIP_NET_CHECK === '1' ? { ok: true } : await probe(url);
  results.push(r);
  say((r.ok ? '  OK    ' : '  FAIL  ') + name + (r.ok ? '' : '  ->  ' + r.why + ' (' + r.code + ')'));
}
const failed = process.env.ROBLOX_SKIP_NET_CHECK === '1' ? [] : results.filter(r => !r.ok);   // the skip is for testing only
if (failed.length) {
  const kind = failed[0].fix;
  die(['This computer cannot reach Roblox right now, so there is nothing to download yet.', '', ...(ADVICE[kind] || ADVICE.other), '', 'When it can, run  npm run roblox:install  again.'].join('\n  '));
}

/* ---- step 3: Roblox's engine ---- */
const NET = pathToFileURL(path.join(ROOT, 'scripts', 'roblox-net.mjs')).href;
const ENGINE = path.join(APP, 'vendor', 'webblox', 'engine');
// The engine version named as the example in the host page's own README. Used only if Roblox's newest one can't be installed.
const FALLBACK = 'version-f807b21caba84809';

/* Runs the host project's download script (optionally for one exact engine version). Its error lines are kept so we can react to them. */
function fetchEngine(version) {
  const r = spawnSync(process.execPath, ['--import', NET, path.join(APP, 'scripts', 'fetch-webblox.mjs'), ...(version ? [version] : [])],
    { cwd: APP, stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 26 });
  const err = r.stderr || '';
  const lines = err.split('\n').filter(Boolean);
  for (const l of lines.slice(0, 12)) console.error(l);
  if (lines.length > 12) console.error(`[webblox] ...and ${lines.length - 12} more lines`);
  return { ok: r.status === 0, err };
}

/* What does Roblox's current player actually ask for, and which of those files exist? Printed so it can be copied into a message. */
async function describeLayout() {
  let base = '';
  try { base = JSON.parse(fs.readFileSync(path.join(ENGINE, 'version.json'), 'utf8')).source || ''; } catch { /* none */ }
  say('Report for whoever is helping you (copy everything between the lines):');
  say('-----');
  say('engine folder: ' + (base || '(unknown)'));
  let js = '';
  try { js = fs.readFileSync(path.join(ENGINE, 'WasmPlayer.js'), 'utf8').slice(0, 6e6); } catch { /* not downloaded */ }
  if (!base || !js) { say('WasmPlayer.js was not downloaded, nothing more to report.'); say('-----'); return; }
  for (const m of [...js.matchAll(/.{0,70}metadata.{0,70}/gi)].slice(0, 4)) say('player says: ' + m[0].replace(/\s+/g, ' ').trim());
  const named = [...new Set([...js.matchAll(/["'`]([A-Za-z0-9_\-./]{2,60}\.(?:json|data|wasm|js|mjs|mem|bin|pck|zip|txt))["'`]/g)].map(m => m[1]))]
    .filter(n => !/^https?:|\.\./.test(n)).slice(0, 24);
  const names = [...new Set(['WasmPlayer.js', 'WebClient.js', 'WebClient.wasm', 'WebClient.data', 'WebClient.metadata.json', 'audio-processor-fast.js', ...named].map(n => n.replace(/^\//, '')))];
  for (const n of names) {
    const r = await probe(`${base}/${n}`, 20000);
    say(`${r.ok ? String(r.status).padEnd(5) : 'ERR  '} ${n}`);
  }
  say('-----');
}

/* Does Roblox's newest engine come with the file list the host page needs? If not, go straight to the older one,
   so we never start a download that would delete a half-finished older install first. */
async function liveHasFileList() {
  try {
    const r = await fetch(HOSTS[0][1]);
    if (!r.ok) return null;
    const upload = (await r.json()).clientVersionUpload;
    if (!/^version-[0-9a-f]{16}$/.test(upload || '')) return null;
    const m = await fetch(`https://setup.rbxcdn.com/webclient/${upload}-RobloxWebClient/WebClient.metadata.json`);
    try { await m.body?.cancel(); } catch { /* ignore */ }
    return { upload, has: m.ok };
  } catch { return null; }
}
const FILE_LIST_MISSING = /WebClient\.metadata\.json: HTTP (403|404)/;

say('3 of 3: downloading Roblox\'s browser engine from Roblox (about 255 MB, a few minutes)...');
say('You can stop with Ctrl + C and run this again later. It carries on where it stopped.\n');
const live = await liveHasFileList();
let older = !!(live && !live.has);
if (older) say(`Roblox's newest engine (${live.upload}) has no file list the host page can use, so the older engine ${FALLBACK} is used.\n`);
let dl = fetchEngine(older ? FALLBACK : undefined);
if (!dl.ok && !older && FILE_LIST_MISSING.test(dl.err)) {
  say('\nRoblox\'s newest engine has no file list the host page can use. Using the older engine ' + FALLBACK + '...\n');
  older = true;
  dl = fetchEngine(FALLBACK);
}
if (!dl.ok) {
  if (FILE_LIST_MISSING.test(dl.err)) {
    console.log('');
    await describeLayout();
    die('Roblox has probably changed how its web player is built, so it can\'t be installed. Nothing is wrong with your computer.\n  Copy the report above and send it to whoever is helping you.');
  }
  if (/could not reach|UND_ERR|ETIMEDOUT|ECONN|ENOTFOUND|EAI_AGAIN|fetch failed/i.test(dl.err)) {
    die('The connection dropped before the download finished. This is not a problem with the files. Run  npm run roblox:install  again. Everything already downloaded is kept, so it only fetches what is left.');
  }
  die('The engine download stopped. The line starting with [webblox] above says why. Run  npm run roblox:install  again and it picks up where it stopped. If it keeps failing, copy that line and send it to whoever is helping you.');
}
if (older) say('\nInstalled the older engine version (' + FALLBACK + '). If the game does not start, Roblox has probably stopped accepting it.');

console.log('\n  Done. Roblox is installed.');
console.log('  Start District again (npm start), then click the Roblox button in the left bar.\n');
