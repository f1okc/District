// "npm run check": a quick health check you can run before starting the site.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
const say = (ok, text, fix) => { console.log(`${ok ? '  OK   ' : '  FIX  '} ${text}`); if (!ok) { bad++; if (fix) console.log(`         -> ${fix}`); } };

const major = Number(process.versions.node.split('.')[0]);
say(major >= 22, `Node.js ${process.versions.node}`, 'Install Node.js 22 or newer (see GUIDE.md).');
say(fs.existsSync(path.join(root, 'node_modules', 'fastify')), 'Packages are installed', 'Run:  npm install');
say(fs.existsSync(path.join(root, 'public', 'index.html')), 'The website files are here', 'Run this from inside the district folder.');
console.log(`  ${fs.existsSync(path.join(root, '.env')) ? 'OK  ' : 'INFO'}   ${fs.existsSync(path.join(root, '.env')) ? '.env found' : 'No .env file yet. That is fine. Copy .env.example to .env to set up the hosted AI models or change a setting.'}`);
{
  // yt-dlp is optional: it is what plays songs from YouTube Music and SoundCloud. Look where the server looks.
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const spots = [process.env.YT_DLP_PATH, path.join(root, 'bin', exe), ...(process.env.PATH || '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, exe)), '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp'].filter(Boolean);
  const found = spots.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  console.log(`  ${found ? 'OK  ' : 'INFO'}   ${found ? 'yt-dlp found (YouTube Music and SoundCloud sources are on)' : 'yt-dlp is not installed, so the YouTube Music and SoundCloud sources are off. To turn it on run:  npm run music:install'}`);
  // youtubei.js is what reads YouTube Music's own songs, albums and artists for the yt-dlp source
  const yl = fs.existsSync(path.join(root, 'node_modules', 'youtubei.js'));
  console.log(`  ${yl ? 'OK  ' : 'INFO'}   ${yl ? 'youtubei.js found (YouTube Music search, albums and artists are on)' : 'youtubei.js is missing, so the yt-dlp source falls back to Apple Music for search, albums and artists. Run:  npm install'}`);
}
say(fs.existsSync(path.join(root, 'node_modules', 'dynamo-proxy', 'package.json')), 'The Dynamo proxy engine is installed', 'Run:  npm install');
say(fs.existsSync(path.join(root, 'server', 'adblock-hosts.txt.gz')), 'The ad blocker list is here', 'Run:  npm run adblock:update   (or:  git checkout server/adblock-hosts.txt.gz)');
{
  // the emulator for console games and Doom is optional too: without it only the Console Games source is missing
  const emu = fs.existsSync(path.join(root, 'emulatorjs', 'data', 'loader.js')) && fs.existsSync(path.join(root, 'emulatorjs', 'installed.json'));
  console.log(`  ${emu ? 'OK  ' : 'INFO'}   ${emu ? 'The emulator for console games and Doom is installed (Console Games is on)' : 'The emulator for console games and Doom is not installed, so the Console Games source is off. To turn it on run:  npm run emulator:install'}`);
}
say(fs.existsSync(path.join(root, 'public', 'vendor', 'sapphire.js')), 'The browser-extension engine is built', 'Run:  npm install   (or: node scripts/build-sapphire.mjs)');
if (fs.existsSync(path.join(root, 'public', 'vendor', 'sapphire.js'))) {
  // District adds fixes to the engine while building it (see scripts/build-sapphire.mjs); a newer engine may not take them
  const engine = fs.readFileSync(path.join(root, 'public', 'vendor', 'sapphire.js'), 'utf8');
  say(engine.includes('__districtTaps') && engine.includes('extension extras failed'), 'The extension engine has District\'s fixes (dark-mode extensions and volume boosters)', 'Run:  node scripts/build-sapphire.mjs   (if it prints a Note, the engine was updated and the fix needs a look)');
}

const free = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
  s.listen(port, '127.0.0.1');
});
const wanted = Number(process.env.PORT) || 3000;
for (const [port, what, fix] of [[wanted, 'the website', `Close whatever uses it (District may already be running), or start with  PORT=${wanted + 1} npm start`]]) {
  say(await free(port), `Port ${port} is free for ${what}`, `Something is already using ${port}. ${fix}`);
}
console.log(bad ? `\n${bad} thing(s) to fix.\n` : '\nAll good. Start the site with:  npm start\n');
process.exit(bad ? 1 : 0);
