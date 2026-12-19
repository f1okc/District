/*
  "npm run contact-test": checks the email settings in .env and sends one test email to CONTACT_TO.
  It is the quickest way to find out if the Contact form will work, and it says what is wrong if it won't.
*/
import path from 'node:path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { makeMailer } from '../server/contact.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const env = (k) => (process.env[k] || '').trim();
const m = makeMailer(env);

if (!m.configured) {
  console.log(m.problem || 'Email is not set up yet. Add these lines to your .env file (see GUIDE.md, Part 6):\n\n  SMTP_HOST=smtp.gmail.com\n  SMTP_PORT=465\n  SMTP_USER=your-address@gmail.com\n  SMTP_PASS=your-app-password');
  process.exit(1);
}
console.log(`Trying ${m.host}:${m.port} (${m.secure ? 'secure' : 'plain, then upgrade'}) as ${m.from}, sending to ${m.to} ...`);
try {
  await m.verify();
  await m.send({ subject: '[District] Test email', text: 'This is a test from "npm run contact-test". If you can read it, the Contact form on your District site can reach you.' });
  console.log('\nDone. A test email was sent. Look in the inbox of ' + m.to + ' (and its spam folder).');
} catch (e) {
  const msg = String(e && e.message || e);
  console.log('\nThat did not work: ' + msg + '\n');
  if (/Cannot find (package|module)/i.test(msg)) console.log('The mail package isn’t installed yet. Run:  npm install');
  else if (/Invalid login|535|534|Username and Password not accepted|AUTH/i.test(msg)) console.log('The mail server refused the login. With Gmail you need an "app password" (not your normal password), and 2-Step Verification has to be on.');
  else if (/ENOTFOUND|EAI_AGAIN/i.test(msg)) console.log('The SMTP_HOST name wasn’t found. Check the spelling, and that this computer is online.');
  else if (/ECONNREFUSED|ETIMEDOUT|ESOCKET|timeout|wrong version number/i.test(msg)) console.log('Couldn’t connect. Check SMTP_PORT (465 usually goes with SMTP_SECURE=true, 587 with SMTP_SECURE=false) and that your network allows it.');
  process.exit(1);
}
