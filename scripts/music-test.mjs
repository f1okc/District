/* npm run music:test
   Checks the music sources on THIS computer, one step at a time, and says in plain words what worked and what did not.
   It runs the very same check as the "Check music" button in Settings → Music, and the same code the site uses when you press play.
   Nothing is saved except yt-dlp's own cache, and nothing is sent anywhere except to YouTube and SoundCloud. */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerMusic } from '../server/music.js';

dotenv.config({ quiet: true });
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = (k) => (process.env[k] || '').trim();
const quiet = { get() {}, post() {}, put() {}, delete() {}, head() {}, route() {} };   // the check does not need the web server, only its music code

console.log('\nDistrict music check (this takes up to a minute)\n');
const music = registerMusic(quiet, { env, root });
const r = await music.check();
let group = '';
for (const s of r.steps) {
  if (s.group !== group) { group = s.group; console.log((group === 'yt-dlp' ? '' : '\n') + group); }
  console.log(`  ${s.ok ? (s.warn ? 'NOTE   ' : 'OK     ') : 'PROBLEM'} ${s.title}`);
  if (s.more) console.log('          ' + s.more);
  if (s.fix && !s.ok) console.log('          What to do: ' + s.fix);
  else if (s.fix && s.warn) console.log('          What to do: ' + s.fix);
}
console.log(r.ok
  ? '\nEverything worked. If a song still does not play in the site, restart it (Ctrl+C, then npm start) and try again.\n'
  : `\n${r.bad} step${r.bad === 1 ? '' : 's'} had a problem. Copy everything above and send it to me, and I will know exactly what to fix.\n`);
process.exit(r.ok ? 0 : 1);
