/*
  Builds the Sapphire extension engine (the @x8r/sapphire npm package) into two plain files:
    public/vendor/sapphire.js              loaded by the page
    public/vendor/sapphire-sw-router.js    loaded by the service worker (serves extension files)
  The output is made fresh on every install, and is not stored in git.
*/
import { build } from 'esbuild';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/vendor');
mkdirSync(out, { recursive: true });

const common = { bundle: true, format: 'iife', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'error', absWorkingDir: root };

export async function buildSapphire() {
  if (!existsSync(join(root, 'node_modules/@x8r/sapphire/package.json'))) {
    console.warn('  Sapphire is not installed, so browser extensions will be off. Run: npm install');
    return false;
  }
  await build({ ...common, entryPoints: ['scripts/sapphire-entry.js'], outfile: 'public/vendor/sapphire.js' });
  await build({ ...common, entryPoints: ['node_modules/@x8r/sapphire/src/router/swEntry.ts'], outfile: 'public/vendor/sapphire-sw-router.js' });
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildSapphire().then(ok => { if (ok) console.log('Built the extension engine (Sapphire).'); })
    .catch(e => { console.warn('Could not build the extension engine: ' + e.message + '\nThe rest of District still works.'); });
}
