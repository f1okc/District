/*
  Builds the Sapphire extension engine (the @x8r/sapphire npm package) into two plain files:
    public/vendor/sapphire.js              loaded by the page
    public/vendor/sapphire-sw-router.js    loaded by the service worker (serves extension files)
  The output is made fresh on every install, and is not stored in git.
*/
import { build } from 'esbuild';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/vendor');
mkdirSync(out, { recursive: true });

const common = { bundle: true, format: 'iife', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'error', absWorkingDir: root };

/*
  Fixes District needs inside Sapphire, applied while the engine is bundled (the package in node_modules is never touched).
  Each fix looks for one exact piece of Sapphire's code. If a newer Sapphire changed that code, the fix is skipped with a note
  (and the extension engine still works, just without that fix) instead of breaking the build.
    content   Extensions whose script adds an inline <script> to the page (Dark Reader does) have the page-side changes of that
              script hidden from the extension itself, as in real Chrome. Without this Dark Reader sees its own dark styling,
              decides the page was already dark, and removes itself.
    api       chrome.tabCapture (Volume Master and other volume boosters, equalizers, recorders) is wired to District's tab-sound capture: see scripts/sapphire-extras.ts.
*/
const EXTRAS = join(root, 'scripts/sapphire-extras.ts').replace(/\\/g, '/');
const FIXES = [
  {
    file: 'src/content.ts', name: 'content',
    steps: [
      ['if (!(holder.stack ?? "").includes("chrome-extension://")) return desc;', 'if (!(holder.stack ?? "").includes("chrome-extension://") && stackExtension() === null) return desc;'],
      ['if (s.registry.contentScripts.some((cs) => cs.world === "MAIN")) hookDefineProperty(world);', 'hookDefineProperty(world);\n  try { districtTapWindow(s, win, info.tabId); } catch { /* the page still works without the sound tap */ }'],
      [/(^|\n)(import \{ buildChromeApi \} from "\.\/api";)/, '$1import { districtTapWindow } from "' + EXTRAS + '";\n$2']
    ]
  },
  {
    file: 'src/api/index.ts', name: 'api',
    steps: [
      [/(^|\n)(import type \{ ExtensionContext \} from "\.\.\/registry";)/, '$1import { districtTabCapture, districtRealmExtras } from "' + EXTRAS + '";\nimport { asyncApi as districtAsyncApi, ApiError as DistrictApiError } from "../realm";\n$2'],
      ['["tabCapture", "tabCapture", (env) => createUnsupported(env, "tabCapture", ["capture", "getCapturedTabs", "getMediaStreamId"], ["onStatusChanged"])],', '["tabCapture", "tabCapture", (env) => districtTabCapture(env, () => createUnsupported(env, "tabCapture", ["capture", "getCapturedTabs", "getMediaStreamId"], ["onStatusChanged"]), { asyncApi: districtAsyncApi, ApiError: DistrictApiError })],'],
      ['  const api = buildNamespaces(s, ctx);\n  let target: Record<string, unknown>;', '  const api = buildNamespaces(s, ctx);\n  try { districtRealmExtras(s, ctx); } catch (e) { console.warn("[district] extension extras failed", e); }\n  let target: Record<string, unknown>;']
    ]
  }
];
const applied = new Set(), skipped = new Set();
const districtFixes = {
  name: 'district-sapphire-fixes',
  setup(b) {
    for (const fix of FIXES) {
      b.onLoad({ filter: new RegExp('@x8r[\\\\/]sapphire[\\\\/]' + fix.file.replace(/[/.]/g, (c) => (c === '/' ? '[\\\\/]' : '\\.')) + '$') }, (args) => {
        let src = readFileSync(args.path, 'utf8'), ok = true;
        for (const [from, to] of fix.steps || [[fix.from, fix.to]]) {
          const next = typeof from === 'string' ? src.replace(from, () => to) : src.replace(from, to);
          if (next === src) ok = false; else src = next;
        }
        (ok ? applied : skipped).add(fix.name);
        return { contents: src, loader: 'ts', resolveDir: dirname(args.path) };
      });
    }
  }
};

export async function buildSapphire() {
  if (!existsSync(join(root, 'node_modules/@x8r/sapphire/package.json'))) {
    console.warn('  Sapphire is not installed, so browser extensions will be off. Run: npm install');
    return false;
  }
  await build({ ...common, entryPoints: ['scripts/sapphire-entry.js'], outfile: 'public/vendor/sapphire.js', plugins: [districtFixes] });
  for (const f of skipped) console.warn('  Note: the "' + f + '" fix for the extension engine did not fit this Sapphire version, so it was left out.');
  await build({ ...common, entryPoints: ['node_modules/@x8r/sapphire/src/router/swEntry.ts'], outfile: 'public/vendor/sapphire-sw-router.js' });
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildSapphire().then(ok => { if (ok) console.log('Built the extension engine (Sapphire).'); })
    .catch(e => { console.warn('Could not build the extension engine: ' + e.message + '\nThe rest of District still works.'); });
}
