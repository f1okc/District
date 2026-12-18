/*
  Starts Rammerhead (one of the three proxy engines) on its own port.
  server.js runs this file as a child process. It reads its settings from environment variables.
*/
const path = require('path');
const fs = require('fs');
const Module = require('module');
const RammerheadJSMemCache = require('rammerhead/src/classes/RammerheadJSMemCache.js');

const port = Number(process.env.RAMMERHEAD_PORT || 8080);
const cross = Number(process.env.RAMMERHEAD_CROSS_PORT || port + 1);
const publicPort = Number(process.env.RAMMERHEAD_PUBLIC_PORT || port);
const publicCross = Number(process.env.RAMMERHEAD_PUBLIC_CROSS_PORT || cross);
const protocol = process.env.RAMMERHEAD_PROTOCOL || 'http:';
const dataDir = process.env.DISTRICT_DATA_DIR || path.join(__dirname, '..', 'data');
const sessionsDir = path.join(dataDir, 'rammerhead-sessions');
fs.mkdirSync(sessionsDir, { recursive: true });

/*
  Rammerhead's own config file builds a disk cache folder inside node_modules, which does not exist
  in the npm package. So we hand it a ready-made config instead of letting it load that file.
*/
const config = {
  bindingAddress: process.env.HOST || '127.0.0.1',
  port,
  crossDomainPort: cross,
  publicDir: null,                       // the npm package ships no web page; District has its own
  enableWorkers: false,                  // one process is plenty for a small site
  workers: 1,
  ssl: null,
  getServerInfo: (req) => {
    let hostname = 'localhost';
    try { if (req && req.headers && req.headers.host) hostname = new URL('http://' + req.headers.host).hostname; } catch { /* keep localhost */ }
    return { hostname, port: publicPort, crossDomainPort: publicCross, protocol };
  },
  password: process.env.RAMMERHEAD_PASSWORD || null,
  disableLocalStorageSync: false,
  restrictSessionToIP: false,            // sessions are made by District's server, not by the visitor
  jsCache: new RammerheadJSMemCache(50 * 1024 * 1024),
  disableHttp2: false,
  stripClientHeaders: [],
  rewriteServerHeaders: {},
  fileCacheSessionConfig: {
    saveDirectory: sessionsDir,
    cacheTimeout: 1000 * 60 * 20,
    cacheCheckInterval: 1000 * 60 * 10,
    deleteUnused: true,
    staleCleanupOptions: { staleTimeout: 1000 * 60 * 60 * 24 * 3, maxToLive: null, staleCheckInterval: 1000 * 60 * 60 * 6 },
    deleteCorruptedSessions: true
  },
  logLevel: process.env.RAMMERHEAD_LOG || 'warn',
  generatePrefix: (level) => `[rammerhead] [${level.toUpperCase()}] `,
  getIP: (req) => req.socket.remoteAddress
};

/* District's server already read the .env file, so Rammerhead's own .env loader (which only prints a warning) is turned off. */
const dfPath = require.resolve('dotenv-flow');
const dfFake = new Module(dfPath);
dfFake.filename = dfPath; dfFake.loaded = true; dfFake.exports = { config: () => ({}) };
require.cache[dfPath] = dfFake;

const cfgPath = require.resolve('rammerhead/src/config.js');
const fake = new Module(cfgPath);
fake.filename = cfgPath;
fake.loaded = true;
fake.exports = config;
require.cache[cfgPath] = fake;

/*
  Fix for putting Rammerhead inside another website's frame (which is what District does).
  Rammerhead's browser script looks at window.parent["%hammerhead"] without a safety net, and the browser
  throws an error when the parent page is a different site. This wraps that one line in a try/catch.
  Everything else in the file is left exactly as it was.
*/
const realReadFileSync = fs.readFileSync;
const NEEDLES = [
  ['for(var e=window;e!==e.top&&e.parent["%hammerhead"];)e=e.parent;return e',
   'for(var e=window;e!==e.top&&function(){try{return e.parent["%hammerhead"]}catch(_){return!1}}();)e=e.parent;return e'],
  ['while (w !== w.top && w.parent["%hammerhead"]) w = w.parent;',
   'while (w !== w.top && (function() { try { return w.parent["%hammerhead"]; } catch (_) { return false; } })()) w = w.parent;']
];
let patched = 0;
fs.readFileSync = function (file, ...rest) {
  const out = realReadFileSync.call(this, file, ...rest);
  if (typeof file === 'string' && /[\\/]rammerhead[\\/]src[\\/]client[\\/]hammerhead(\.min)?\.js$/.test(file)) {
    let text = out.toString('utf8');
    for (const [from, to] of NEEDLES) if (text.includes(from)) { text = text.replace(from, to); patched++; }
    return Buffer.from(text, 'utf8');
  }
  return out;
};

require('rammerhead/src/server/index.js');

fs.readFileSync = realReadFileSync;
if (!patched) console.warn('[rammerhead] Could not apply the frame fix (the Rammerhead version may have changed). Rammerhead may not load inside District.');
