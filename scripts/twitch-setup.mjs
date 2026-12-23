// "npm run twitch:setup": puts your Twitch key into the .env file, so the Twitch page can list and search streams.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');

console.log(`
  Twitch setup
  ------------
  You need a Client ID and a Client Secret from Twitch. Both are free.

    1. Turn on two-factor authentication on your Twitch account (Settings, then Security and Privacy).
    2. Open https://dev.twitch.tv/console/apps and press "Register Your Application".
         Name:                anything no one else has used, for example district-yourname
         OAuth Redirect URL:  http://localhost    (then press Add)
         Category:            Website Integration
         Client Type:         Confidential
    3. Press Manage on your new app. Copy the Client ID. Then press New Secret and copy that too.

  To paste into this window, press Ctrl+Shift+V. The secret stays hidden when you paste it.
`);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
let hidden = false;
const write = rl._writeToOutput?.bind(rl);
if (write) rl._writeToOutput = (s) => { if (!hidden) write(s); };
const lines = rl[Symbol.asyncIterator]();
async function ask(label, secret) {
  process.stdout.write(label);
  hidden = secret;
  const { value } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  return String(value || '').trim();
}
const stop = (message) => { console.log('\n  ' + message + '\n'); rl.close(); process.exit(1); };
const looksRight = (s) => /^[a-z0-9]{20,60}$/i.test(s);

const id = await ask('  Client ID:     ', false);
if (!looksRight(id)) stop('That does not look like a Client ID. Nothing was changed. Run  npm run twitch:setup  to try again.');
const secret = await ask('  Client Secret: ', true);
if (!looksRight(secret)) stop('That does not look like a Client Secret. Nothing was changed. Run  npm run twitch:setup  to try again.');
rl.close();

console.log('\n  Checking with Twitch...');
try {
  const r = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }).toString(),
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) stop('Twitch did not accept that key. Nothing was changed. Copy both again, then run  npm run twitch:setup');
  console.log('  Twitch accepted it.');
} catch {
  console.log('  Could not reach Twitch to check it. Saving it anyway.');
}

const example = path.join(root, '.env.example');
let text = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : fs.existsSync(example) ? fs.readFileSync(example, 'utf8') : '';
for (const [name, value] of [['TWITCH_CLIENT_ID', id], ['TWITCH_CLIENT_SECRET', secret]]) {
  const line = new RegExp(`^[ \\t]*#?[ \\t]*${name}[ \\t]*=.*$`, 'm');
  if (line.test(text)) text = text.replace(line, () => `${name}=${value}`);
  else text = text.replace(/\n*$/, '\n') + `${name}=${value}\n`;
}
fs.writeFileSync(envFile, text, { mode: 0o600 });
try { fs.chmodSync(envFile, 0o600); } catch { /* not every system has file permissions */ }
console.log('  Saved in the .env file, which never goes to GitHub.\n\n  Now start District:  npm start\n');
