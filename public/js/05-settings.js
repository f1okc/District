/* Preferences, settings page, history log, extensions, account and app menu */
const INTERNAL = 'district:settings', ABOUT = 'district:about', AI_URL = 'district:ai', GAMES_URL = 'district:games', MUSIC_URL = 'district:music', YOUTUBE_URL = 'district:youtube', SAFE_URL = 'https://classroom.google.com/';
/* pages that aren't open yet, and the links to individual games */
const GAMES_PFX = 'district:games/';
const SOON = {
  donations: ['Donations', 'i-hand-coins', 'Ways to support District will be listed here. This page isn’t open yet.']
};
/* pages District builds itself in JavaScript (see 13-extensions-page.js and 19-soundboard.js) */
const APP = { extensions: ['Extensions', 'i-puzzle'], soundboard: ['Soundboard', 'i-audio-lines'] };
const APP_PAGES = {};
const QUICK_META = { extensions: 'Extensions', soundboard: 'Soundboard', donations: 'Donations', contact: 'Contact', docs: 'Docs' };
const DOCS_URL = 'district:docs', CONTACT_URL = 'district:contact';
const DISTRICT_PAGES = ['settings', 'about', 'ai', 'games', 'music', 'youtube', 'docs', 'contact', ...Object.keys(APP), ...Object.keys(SOON)];
const isGameUrl = u => typeof u === 'string' && u.startsWith(GAMES_PFX);
const isGamesPane = u => u === GAMES_URL || isGameUrl(u);
const isAppUrl = u => typeof u === 'string' && u.startsWith('district:') && !!APP[u.slice(9)];
const isSoonUrl = u => typeof u === 'string' && u.startsWith('district:') && !!SOON[u.slice(9)];
function parseDistrict(v) {
  const m = String(v).trim().match(/^district:\/\/([a-z]+)((?:\/[^\s?#]*)?)$/i); if (!m) return null;
  const pg = m[1].toLowerCase(); if (!DISTRICT_PAGES.includes(pg)) return null;
  const path = m[2].replace(/\/+$/, '');
  return 'district:' + pg + (pg === 'games' && /^\/[\w-]+\/[^/]+/.test(path) ? path : '');
}
const THEMES = { gray: ['#c9ccd3', '#62666f', '#474a52'], indigo: ['#b9beff', '#4f5cec', '#7c4fe8'], sakura: ['#ffb4d2', '#d6336c', '#e0457f'], ocean: ['#9bdcff', '#0284c7', '#2563eb'], forest: ['#a7f3c0', '#15803d', '#0f766e'], sunset: ['#ffc59a', '#c2410c', '#be123c'], amber: ['#ffd98a', '#b45309', '#c2410c'] };
const FONTS = { system: 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif', humanist: 'Optima,Candara,"Segoe UI",Seravek,"Gill Sans",sans-serif', geometric: '"Avenir Next",Avenir,Montserrat,"Century Gothic",Futura,sans-serif', rounded: 'ui-rounded,"SF Pro Rounded",Nunito,"Segoe UI",system-ui,sans-serif', serif: 'Georgia,"Times New Roman",serif', classic: 'Palatino,"Palatino Linotype","Book Antiqua",Georgia,serif', mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', typewriter: '"Courier New",Courier,"Lucida Console",monospace', casual: '"Comic Sans MS","Chalkboard SE","Marker Felt","Segoe Print",cursive', condensed: '"Arial Narrow","Roboto Condensed","Helvetica Neue Condensed","Franklin Gothic Medium",sans-serif' };
const SITE_TITLES = { classroom: 'Classroom', docs: 'Untitled document - Google Docs', drive: 'My Drive - Google Drive' };
const PREF_DEFAULTS = { v: 2, skin: 'district', lightMode: 'dark', serverChecks: true, pageAnim: true, voiceBtn: true, preCloak: false, preCloakAsk: false, preCloakPage: 'elements', favCloak: false, favPreset: 'notes', favTitle: '', favIcon: '', aiBtn: 'auto', aiBtnUrl: '', theme: 'gray', font: 'system', bg: 'waves', navScale: '1', tabsBar: true, shortcuts: true, compact: false, incognito: false, siteTitle: 'default', startCloak: false, panic: false, panicKey: '', panicUrl: SAFE_URL, calm: false, noBm: false, aiAnim: true, aiSave: true, aiStats: true, aiEnter: true, closePrev: false, proxyOn: true, proxyEngine: 'auto', identity: 'real', rtcGuard: false, perf: 'auto', adblock: true, adAllow: [], ytRegion: 'auto', accent: '', textSize: '1', corner: 'default', tileSize: 'md', searchW: 'md', wmStyle: 'gradient', crown: true, aiModeBtn: true, quickBar: true, tileLabels: true, userName: '', ytHistory: true, ytPlayer: 'direct', splashOn: true, loadAnim: true, musicRecent: true, exp: {}, cloakOn: false, cloakPct: 30, cloakMethod: 'blank', gamesSaves: false, gamesRecent: true, gamesAnim: true };
const saved0 = store.get('district.prefs', {});
if (saved0 && typeof saved0 === 'object' && (!saved0.exp || typeof saved0.exp !== 'object')) saved0.exp = {};
let prefs = { ...PREF_DEFAULTS, ...(saved0 && typeof saved0 === 'object' ? saved0 : {}) };
if (prefs.v !== 2) { prefs.theme = 'gray'; prefs.v = 2; }
if (prefs.proxyEngine === 'worker' || prefs.proxyEngine === 'rammerhead') prefs.proxyEngine = 'auto';   // the Cloudflare worker proxy and Rammerhead are gone
const SCHEMA = {
  experiments: [
    { k: 'lightMode', t: 'Light or Dark Mode', d: 'Switch District between its dark look and a light look. Some pages may still look rough in light mode. The start-up screen always stays dark.', type: 'select', o: [['dark', 'Dark (default)'], ['light', 'Light (experimental)']] }
  ],
  customize: [
    { k: 'engine', t: 'Default Search Engine', d: 'Used when you type a search query into the address bar.', type: 'select', o: Object.entries(ENGINES).map(([k, g]) => [k, g.label]) },
    { k: 'theme', t: 'Site Theme', d: 'Pick an accent color for the whole browser, including the home screen.', type: 'select', o: [['gray', 'Gray (default)'], ['indigo', 'Indigo'], ['sakura', 'Sakura'], ['ocean', 'Ocean'], ['forest', 'Forest'], ['sunset', 'Sunset'], ['amber', 'Amber']] },
    { k: 'font', t: 'Font', d: 'Applies across the whole site.', type: 'select', o: [['system', 'Default'], ['humanist', 'Humanist'], ['geometric', 'Geometric'], ['rounded', 'Rounded'], ['serif', 'Serif'], ['classic', 'Classic'], ['mono', 'Monospace'], ['typewriter', 'Typewriter'], ['casual', 'Casual'], ['condensed', 'Condensed']] },
    { k: 'bg', t: 'Background Design', d: 'Customize the start page background.', type: 'select', o: [['waves', 'Waves'], ['glow', 'Glow'], ['aurora', 'Aurora'], ['spotlight', 'Spotlight'], ['horizon', 'Horizon'], ['grid', 'Grid'], ['dots', 'Dots'], ['stripes', 'Stripes'], ['rings', 'Rings'], ['solid', 'Solid']] },
    { k: 'accent', t: 'Custom Accent Color', d: 'Pick any color for buttons and highlights. It overrides the theme. Press Reset to go back to the theme.', type: 'color' },
    { k: 'textSize', t: 'Text Size', d: 'Make text across District larger or smaller.', type: 'select', o: [['0.92', 'Small'], ['1', 'Default'], ['1.08', 'Large'], ['1.16', 'Extra large']] },
    { k: 'corner', t: 'Corner Style', d: 'How round buttons, cards and panels look.', type: 'select', o: [['sharp', 'Sharp'], ['default', 'Default'], ['soft', 'Extra round']] },
    { k: 'wmStyle', t: 'Name Style', d: 'How the District name looks on the home page.', type: 'select', o: [['gradient', 'Gradient'], ['solid', 'Solid'], ['outline', 'Outline']] },
    { k: 'crown', t: 'Show Crown', d: 'Show the small crown above the District name.', type: 'toggle' },
    { k: 'tileSize', t: 'Shortcut Size', d: 'The size of the shortcut tiles on the home page.', type: 'select', o: [['sm', 'Small'], ['md', 'Default'], ['lg', 'Large']] },
    { k: 'tileLabels', t: 'Shortcut Labels', d: 'Show names under the shortcut tiles.', type: 'toggle' },
    { k: 'searchW', t: 'Search Bar Width', d: 'How wide the home page search bar is.', type: 'select', o: [['sm', 'Narrow'], ['md', 'Default'], ['lg', 'Wide']] },
    { k: 'aiModeBtn', t: 'AI Button', d: 'Show an AI Mode button in the home page search bar. The label always says AI Mode, and it opens the AI of your selected search engine: Google AI Mode, Bing Copilot, Duck.ai, Ask Brave, Vanish or Ecosia AI.', type: 'toggle' },
    { k: 'aiBtn', t: 'AI Button Opens', d: 'Automatic follows your search engine. You can also pick one engine’s AI, District’s own AI page, or your own address.', type: 'select', o: [['auto', 'Automatic (selected engine)'], ...Object.entries(ENGINES).map(([k, g]) => [k, g.ai.label + ' (' + g.label + ')']), ['district', 'District AI page'], ['custom', 'My own address']] },
    { k: 'aiBtnUrl', t: 'AI Button Address', d: 'Used when the button opens “My own address”. Put {q} where the search words should go, for example https://example.com/ask?q={q}.', type: 'text', ph: 'https://example.com/ask?q={q}' },
    { k: 'quickBar', t: 'Quick Links Bar', d: 'Show the Extensions, Soundboard, Donations, Contact and Docs links under the home page search bar.', type: 'toggle' },
    { k: 'userName', t: 'Your Name', d: 'Used in greetings, like on the Music page, and in some home page lines.', type: 'name', ph: 'Optional' },
    { k: 'navScale', t: 'Navigation Scale', d: 'Scale the tabs and toolbar size globally.', type: 'select', o: [['0.9', '90%'], ['1', '100%'], ['1.1', '110%'], ['1.25', '125%']] },
    { k: 'tabsBar', t: 'Tabs Bar', d: 'Show the tabs bar, allowing you to open multiple pages when browsing.', type: 'toggle' },
    { k: 'splashOn', t: 'Rotating Tagline', d: 'Show a new tip or joke under the District name every time you open the home page, and every minute while you stay on it.', type: 'toggle' },
    { k: 'loadAnim', t: 'Loading Animation', d: 'Show a District loading screen while a site is opening.', type: 'toggle' },
    { k: 'pageAnim', t: 'Page Animations', d: 'Pages and menus fade and slide in gently. Switch off for no movement.', type: 'toggle' },
    { k: 'perf', t: 'Performance Mode', d: 'Drops District’s small animations (fades, slides, shimmering placeholders) and slows a few of its background timers, so a slow computer has less to draw. Loading spinners stay. Automatic switches it on only when this computer looks slow (Data Saver, 2 GB of memory or less, 1 or 2 processor cores, or a quick speed test that runs once and is remembered for a week). It changes how District’s own screens move, not how fast the sites you open load.', type: 'select', o: [['auto', 'Automatic'], ['on', 'On'], ['off', 'Off']] },
    { k: 'voiceBtn', t: 'Voice Buttons', d: 'Show a microphone button on the search bars and in the AI chat. Your browser’s own speech service hears you, and that does not go through District’s tunnel.', type: 'toggle' },
    { k: 'shortcuts', t: 'New Tab Shortcuts', d: 'Show the shortcuts bar on the new tab page.', type: 'toggle' },
    { k: 'compact', t: 'Compact App Header', d: 'Shrink the tabs and toolbar to a slimmer size.', type: 'toggle' },
    { k: 'noBm', t: 'Hide Bookmarks Bar', d: 'Hide the bookmarks bar under the toolbar.', type: 'toggle' }
  ],
  privacy: [
    { k: 'incognito', t: 'Incognito', d: 'Don’t save the pages you visit or the searches you make to history.', type: 'toggle' },
    { k: 'siteTitle', t: 'Site Title', d: 'Change the browser tab’s title to disguise the site. Tab Disguise above does this and the icon too, and wins when it is on.', type: 'select', o: [['default', 'Default'], ['classroom', 'Google Classroom'], ['docs', 'Google Docs'], ['drive', 'Google Drive']] },
    { k: 'preCloak', t: 'Study Page First', d: 'Opens a plain study page in this tab first. One second later District loads by itself, so you don’t have to type or click anything. It shows once for each tab. To skip it one time, add ?nodecoy to the address.', type: 'toggle' },
    { k: 'preCloakAsk', t: 'Require an Input', d: 'Off by default. Turn it on to stay on the study page until you triple-click its big heading, or type the word district.', type: 'toggle' },
    { k: 'preCloakPage', t: 'Study Page', d: 'Which study page opens first. The pages are original and live inside District, so they load without the tunnel.', type: 'select', o: STUDY_PAGES },
    { k: 'favCloak', t: 'Tab Disguise', d: 'Changes this tab’s icon and name. It only changes the tab of the District page itself, not the sites you open in it.', type: 'toggle' },
    { k: 'favPreset', t: 'Tab Look', d: 'The icon and name the tab shows. Pick Custom to use your own name and icon below.', type: 'select', o: TAB_PRESET_OPTS },
    { k: 'favTitle', t: 'Tab Name', d: 'Type a name to use in place of the one from Tab Look. Leave it empty to keep the preset’s name.', type: 'name', max: 60, ph: 'e.g. Homework' },
    { k: 'favIcon', t: 'Tab Icon', d: 'Upload an image or paste an address. It replaces the preset’s icon. Uploaded images are squared to 64 pixels and stay in this browser.', type: 'tabicon' },
    { k: 'startCloak', t: 'Open cloaked window on startup', d: 'On your first click after loading, the site opens inside a cloaked window (see Cloak Method) and this page switches to Google Classroom.', type: 'toggle' },
    { k: 'panic', t: 'Panic Key', d: 'Enable a keyboard shortcut that instantly redirects to a safe page.', type: 'toggle' },
    { k: 'panicKey', t: 'Panic Shortcut', d: 'Click the box, then press the key that triggers the redirect. It works while focus is on District itself, not inside a loaded page.', type: 'key' },
    { k: 'panicUrl', t: 'Safe Page', d: 'Where the panic key sends you.', type: 'text', ph: SAFE_URL },
    { k: 'serverChecks', t: 'Server Checks', d: 'When District opens, it checks in the background that everything it needs has loaded. If something is wrong, a pop-up tells you what and says a fix is in progress. See the results on the Contact page.', type: 'toggle' },
    { k: 'adblock', t: 'Ad Blocker', d: 'Blocks ads and trackers in the sites you open through District, and hides the empty boxes ads leave behind. On YouTube it also skips video ads, which can stop working when YouTube changes. Some games wait for an ad before they start. If one gets stuck, turn this off or let that ad server through below.', type: 'toggle' },
    { k: 'proxyOn', t: 'Use Proxy for Sites', d: 'Sites you open or type in, and Google and Bing results, load through the proxy so more of them can show inside District. Turn this off only if you want pages to load directly.', type: 'toggle' },
    { k: 'proxyEngine', t: 'Proxy Engine', d: 'Which proxy opens sites, search results and links. Automatic uses Scramjet, which is the best on modern sites. Ultraviolet is older and its makers have retired it, so some big sites load slowly or break there. Dynamo is brand new, tiny and fast, but it is still in alpha, and browser extensions only work on Scramjet pages. If a site won’t load, try another engine.', type: 'select', o: [['auto', 'Automatic'], ['scramjet', 'Scramjet'], ['ultraviolet', 'Ultraviolet (older)'], ['dynamo', 'Dynamo (new, alpha)']] },
    { k: 'identity', t: 'Browser Identity', d: 'Which browser sites think you are using. Pick a phone to get phone layouts, or a TV for a big-screen layout. It changes what the site’s server and its own scripts see, together, so they agree. Works in Scramjet only (the other engines show your own browser). It does not make you anonymous, and pages you already have open need a reload. Some sites behave oddly when the identity doesn’t match your screen.', type: 'select', o: Identity.options() },
    { k: 'rtcGuard', t: 'Hide My Network Address (WebRTC)', d: 'Stops a page from using WebRTC to discover your real network address. Off by default because it also stops voice and video calls and some multiplayer games that connect player to player. Works in Scramjet only. Reload open pages to apply.', type: 'toggle' },
    { k: 'closePrev', t: 'Close Prevention', d: 'Ask “Are you sure you would like to close this tab?” before this District tab is closed or reloaded. Your browser decides the exact wording of its prompt.', type: 'toggle' },
    { k: 'cloakOn', t: 'Text Cloaking', d: 'Swaps letters on District’s own screens for look-alike Unicode characters. The slider sets how many letters change, from some to all. It can’t reach inside websites that load in frames.', type: 'cloak' },
    { k: 'cloakMethod', t: 'Cloak Method', d: 'The window type used by the cloak button and the startup cloak setting.', type: 'select', o: [['blank', 'about:blank'], ['blob', 'Blob URL']] }
  ],
  ai: [
    { k: 'aiSave', t: 'Save AI Chats', d: 'Keep conversations on this device so they show up in the chat list after a reload.', type: 'toggle' },
    { k: 'aiStats', t: 'Show Response Stats', d: 'Show the model, token count and speed under each reply.', type: 'toggle' },
    { k: 'aiEnter', t: 'Enter to Send', d: 'Press Enter to send and Shift+Enter for a new line. Turn this off to send with Ctrl+Enter.', type: 'toggle' },
    { k: 'aiAnim', t: 'AI Page Animations', d: 'Smooth message, menu and sidebar animations on the AI page.', type: 'toggle' }
  ],
  games: [
    { k: 'gamesSaves', t: 'Allow Game Saves', d: 'Let games keep their progress. This runs games with full access to this page’s storage, so it is off by default and games run in a sandbox.', type: 'toggle' },
    { k: 'gamesRecent', t: 'Remember Recently Played', d: 'Show a “Continue playing” row on the Games page.', type: 'toggle' },
    { k: 'gamesAnim', t: 'Games and About Animations', d: 'Card, player and scroll animations on the Games and About pages.', type: 'toggle' }
  ]
};
const ctls = {};
const getv = k => k === 'engine' ? defEngine : prefs[k];
function setv(k, v) {
  if (k === 'engine') { setDefault(v); return; }
  const run = () => { prefs[k] = v; store.set('district.prefs', prefs); if (k === 'perf') Perf.changed(); applyPrefs(); if (k === 'skin' && ctls.skin) ctls.skin(v); };
  /* a new skin changes the whole layout, so fade between the two looks instead of jumping */
  if (k === 'skin' && prefs.skin !== v && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && prefs.pageAnim !== false) { try { document.startViewTransition(run); return; } catch { /* fall back to a plain switch */ } }
  run();
}
function setDefault(id) {
  if (!ENGINES[id]) return;
  defEngine = id; store.set('district.engine', id);
  tabs.forEach(t => { if (!t.entries[t.i].url) t.engine = id; });
  paintEngine();
}
function syncSettings() { Object.keys(ctls).forEach(k => ctls[k](getv(k))); }
function docTitle(t) { const v = tabTitle() || SITE_TITLES[prefs.siteTitle] || t; document.title = prefs.cloakOn ? cloakStr(v, prefs.cloakPct) : v; }
function refreshTitle() {
  if (!cur) return docTitle(CONFIG.name);
  const e = entry();
  docTitle(!e.url ? CONFIG.name : (e.label || hostOf(e.url)) + ' – ' + CONFIG.name);
}
function applyPrefs() {
  const r = document.documentElement, th = THEMES[prefs.theme] || THEMES.indigo, c = document.body.classList;
  r.style.setProperty('--acc', th[0]); r.style.setProperty('--grad', 'linear-gradient(135deg,' + th[1] + ',' + th[2] + ')');
  r.style.setProperty('--font', FONTS[prefs.font] || FONTS.system); r.style.setProperty('--navz', Number(prefs.navScale) || 1);
  el.start.dataset.bg = prefs.bg;
  if (typeof adblockSync === 'function') adblockSync();
  const ck = (prefs.cloakOn ? 1 : 0) + ':' + prefs.cloakPct; if (ck !== clLast) { clLast = ck; cloakSync(); }
  const lite = Perf.on(); Perf.sync(); c.toggle('pg-calm', prefs.pageAnim === false || lite); c.toggle('no-voice', prefs.voiceBtn === false); c.toggle('ai-calm', !prefs.aiAnim || lite); c.toggle('gm-calm', !prefs.gamesAnim || lite); el.aiFoot.textContent = prefs.aiEnter ? 'Enter to send · Shift+Enter for a new line · AI can make mistakes.' : 'Ctrl+Enter to send · Enter for a new line · AI can make mistakes.';
  const acc = /^#[0-9a-f]{6}$/i.test(prefs.accent || '') ? prefs.accent : '';
  if (acc) { r.style.setProperty('--acc', acc); r.style.setProperty('--grad', 'linear-gradient(135deg,' + acc + ',color-mix(in srgb,' + acc + ' 55%,#000))'); }
  { /* light mode: the accent gets darker so it still reads on a light page; the start-up screen keeps the dark values through --acc-d */
    const light = prefs.lightMode === 'light', dk = acc || th[0];
    r.style.setProperty('--acc-d', dk); r.style.setProperty('--acc', light ? (acc ? 'color-mix(in srgb,' + acc + ' 58%,#000)' : th[1]) : dk);
    r.dataset.mode = light ? 'light' : 'dark';
  }
  r.dataset.skin = skinOk(prefs.skin) ? prefs.skin : 'district';
  r.style.fontSize = (Number(prefs.textSize) || 1) * 100 + '%'; r.dataset.corner = prefs.corner || 'default'; r.dataset.tile = prefs.tileSize || 'md'; r.dataset.sw = prefs.searchW || 'md'; r.dataset.wm = prefs.wmStyle || 'gradient';
  c.toggle('no-crown', prefs.crown === false); c.toggle('no-aimode', prefs.aiModeBtn === false); c.toggle('no-quick', prefs.quickBar === false); c.toggle('no-tilelabels', prefs.tileLabels === false);
  c.toggle('no-tabs', !prefs.tabsBar); c.toggle('no-tiles', !prefs.shortcuts); c.toggle('compact', !!prefs.compact); c.toggle('calm', !!prefs.calm); c.toggle('no-bm', !!prefs.noBm);
  refreshTitle(); applyTabCloak(); if (typeof paintAiBtn === 'function') paintAiBtn();
}

/* text cloaking: look-alike Unicode swaps on District's own screens */
const HG = { a: 'а', c: 'с', e: 'е', i: 'і', j: 'ј', o: 'о', p: 'р', s: 'ѕ', x: 'х', y: 'у', d: 'ԁ', g: 'ɡ', h: 'һ', l: 'ӏ', q: 'ԛ', w: 'ԝ', v: 'ν', n: 'ո', u: 'ս', k: 'κ', t: 'τ', b: 'Ь', r: 'г', f: 'ƒ', z: 'ᴢ', m: 'м', A: 'А', B: 'В', C: 'С', D: 'Ꭰ', E: 'Е', F: 'Ϝ', G: 'Ԍ', H: 'Н', I: 'І', J: 'Ј', K: 'К', L: 'Ⅼ', M: 'М', N: 'Ν', O: 'О', P: 'Р', Q: 'Ԛ', R: 'Ʀ', S: 'Ѕ', T: 'Т', U: 'Ս', V: 'Ѵ', W: 'Ԝ', X: 'Х', Y: 'Υ', Z: 'Ζ', 0: 'О', 1: 'Ӏ' };
const CL_EXCL = 'script,style,textarea,input,select,option,noscript,svg,pre,code,[contenteditable],.nocloak';
const clOrig = new WeakMap(), clDone = new WeakMap(), clQ = new Set();
let clObs = null, clTimer = 0, clLast = '';
function cloakStr(str, pct) {
  let out = '';
  for (let i = 0; i < str.length; i++) { const ch = str[i], h = HG[ch]; out += h && ((str.charCodeAt(i) * 2654435761 + i * 40503) >>> 0) % 100 < pct ? h : ch; }
  return out;
}
function clText(n) {
  const cv = clDone.get(n); if (cv !== undefined && n.data === cv) return;
  const o = n.data, c = cloakStr(o, prefs.cloakPct);
  if (c !== o) { clOrig.set(n, o); clDone.set(n, c); n.data = c; } else { clOrig.delete(n); clDone.delete(n); }
}
function clWalk(root) {
  if (root.nodeType === 3) { if (!root.parentElement || !root.parentElement.closest(CL_EXCL)) clText(root); return; }
  if (root.nodeType !== 1 || root.closest(CL_EXCL)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest(CL_EXCL) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let n; while ((n = tw.nextNode())) clText(n);
}
function cloakSync() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const o = clOrig.get(n); if (o !== undefined) { n.data = o; clOrig.delete(n); clDone.delete(n); } }
  if (clObs) { clObs.disconnect(); clObs = null; }
  if (prefs.cloakOn) {
    clWalk(document.body);
    clObs = new MutationObserver(ms => {
      ms.forEach(m => m.addedNodes.forEach(x => clQ.add(x)));
      if (!clTimer) clTimer = setTimeout(() => { clTimer = 0; clQ.forEach(x => { if (x.isConnected) clWalk(x); }); clQ.clear(); }, 90);
    });
    clObs.observe(document.body, { childList: true, subtree: true });
  }
  refreshTitle();
}

/* history log (pages opened), stored on this device */
let pageLog = store.get('district.pages', []).filter(p => p && typeof p.url === 'string').slice(0, 200), hlistEl = null, spGo = () => {};
function logPage(e) {
  if (prefs.incognito) return;
  pageLog = [{ url: e.url, label: e.label || hostOf(e.url), q: e.q, engine: e.engine, icon: tabIcon(e), t: Date.now() }, ...pageLog.filter(p => p.url !== e.url)].slice(0, 200);
  store.set('district.pages', pageLog);
}
function clearHistory() { pageLog = []; recent = []; store.set('district.pages', []); store.set('district.history', []); renderHist(); toast('History cleared.'); }
function renderHist() {
  if (!hlistEl) return;
  if (!pageLog.length) {
    const d = document.createElement('div'); d.className = 'empty'; d.append(svg('s-clock'), 'No history yet.'); hlistEl.replaceChildren(d); return;
  }
  hlistEl.replaceChildren(...pageLog.map(p => {
    const b = document.createElement('button'), tx = document.createElement('span'), t = document.createElement('b'), sm = document.createElement('small');
    b.type = 'button'; b.className = 'hrow'; t.textContent = p.label;
    sm.textContent = hostOf(p.url) + ' · ' + new Date(p.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    tx.append(t, sm); b.append(svg(isIcon(p.icon) ? p.icon : 's-ext'), tx);
    b.addEventListener('click', () => goTo({ url: p.url, label: p.label, q: p.q, engine: p.engine, icon: p.icon }));
    return b;
  }));
}

/* custom CSS extensions (restyle District only) */
let exts = store.get('district.exts', []).filter(x => x && typeof x.name === 'string' && typeof x.css === 'string').map(x => ({ id: x.id || 'x' + Math.random().toString(36).slice(2, 8), on: x.on !== false, name: x.name, css: x.css }));
let extState = store.get('district.ext.state', null);
if (!extState || !Array.isArray(extState.installed) || !Array.isArray(extState.off)) extState = { installed: [], off: [] };
const saveExts = () => { store.set('district.exts', exts); extSync(); };
const applyExts = () => extSync();
const xrun = new Set(); let xstyle = null, extCardsEl = null, panelBusy = false;
const isOn = id => extState.installed.includes(id) && !extState.off.includes(id);
const extCount = () => EXT_CATALOG.filter(x => isOn(x.id)).length + exts.filter(x => x.on).length + (typeof addons !== 'undefined' ? addons.filter(x => x.on).length : 0) + (typeof BX !== 'undefined' ? BX.count() : 0);

function toggleNode(checked, fn, label) {
  const l = mk('label', 'tg'), i = mk('input'), t = mk('span', 'trk');
  i.type = 'checkbox'; i.checked = checked; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', label); i.addEventListener('change', () => fn(i.checked)); l.append(i, t); return l;
}
/* built-in extensions that run in the toolbar */
const clockExt = (() => {
  let n, t;
  const tick = () => { const d = new Date(); n.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' + d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }); };
  return { start() { n = mk('span', 'xchip static'); tick(); el.xslot.append(n); t = setInterval(tick, 20000); }, stop() { clearInterval(t); n.remove(); } };
})();
const timerExt = (() => {
  let b, tm = 0, left = 1500;
  const paint = () => { b.lastChild.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); b.setAttribute('aria-pressed', !!tm); };
  const tick = () => { if (--left <= 0) { clearInterval(tm); tm = 0; left = 1500; toast('Time’s up! Take a short break.'); } paint(); };
  const toggle = () => { if (tm) { clearInterval(tm); tm = 0; } else tm = setInterval(tick, 1000); paint(); };
  return {
    start() {
      b = mk('button', 'xchip'); b.type = 'button'; b.title = 'Study timer: click to start or pause, double-click to reset'; b.append(svg('s-timer'), document.createTextNode(''));
      b.addEventListener('click', toggle); b.addEventListener('dblclick', () => { clearInterval(tm); tm = 0; left = 1500; paint(); });
      paint(); el.xslot.append(b);
    },
    stop() { clearInterval(tm); tm = 0; b.remove(); }
  };
})();
const notesExt = (() => {
  let b, box, ta;
  const close = () => { box.hidden = true; b.setAttribute('aria-pressed', 'false'); };
  const outside = e => { if (!box.hidden && !e.target.closest('.xnotes,.xchip')) close(); };
  return {
    start() {
      b = mk('button', 'xchip'); b.type = 'button'; b.title = 'Quick notes'; b.append(svg('s-pencil'), document.createTextNode('Notes')); b.setAttribute('aria-pressed', 'false');
      box = mk('div', 'xnotes'); box.hidden = true; ta = mk('textarea'); ta.placeholder = 'Jot something down. It saves as you type.'; ta.setAttribute('aria-label', 'Quick notes');
      try { ta.value = localStorage.getItem('district.notes') || ''; } catch { /* storage unavailable */ }
      ta.addEventListener('input', () => { try { localStorage.setItem('district.notes', ta.value); } catch { /* ignore */ } });
      box.append(ta); document.body.append(box);
      b.addEventListener('click', () => { const open = box.hidden; if (open) { const r = b.getBoundingClientRect(); box.style.top = r.bottom + 8 + 'px'; box.style.right = Math.max(8, innerWidth - r.right) + 'px'; } box.hidden = !open; b.setAttribute('aria-pressed', open); if (open) ta.focus(); });
      document.addEventListener('pointerdown', outside); el.xslot.append(b);
    },
    stop() { document.removeEventListener('pointerdown', outside); box.remove(); b.remove(); }
  };
})();
const EXT_CATALOG = [
  { id: 'focus', name: 'Focus Mode', icon: 's-eye', desc: 'Hides the sidebar and bookmarks bar so nothing distracts you.', css: '.side,.bmbar{display:none!important}' },
  { id: 'reader', name: 'Reading Mode', icon: 's-bookopen', desc: 'Larger, airier text on the About, Settings, Docs, Games and AI pages.', css: '.md,.utext,.ab-card p,.ab-card li,.st span,.doc-body p,.doc-body li{font-size:1.07em!important;line-height:1.75!important}' },
  { id: 'contrast', name: 'High Contrast', icon: 's-palette', desc: 'Brighter text and stronger borders across District.', css: ':root{--muted:#d6d9e0!important;--line:rgba(255,255,255,.24)!important;--line-2:rgba(255,255,255,.55)!important}' },
  { id: 'calm', name: 'Calm Mode', icon: 's-shield', desc: 'Turns off animations and transitions for a quieter, faster feel.', css: '*,*::before,*::after{animation:none!important;transition:none!important}' },
  { id: 'clock', name: 'Toolbar Clock', icon: 's-clock', desc: 'Shows the time and date in the toolbar.', js: clockExt },
  { id: 'timer', name: 'Study Timer', icon: 's-timer', desc: 'A 25 minute focus timer in the toolbar. Click to start or pause, double-click to reset.', js: timerExt },
  { id: 'notes', name: 'Quick Notes', icon: 's-pencil', desc: 'A notepad in the toolbar that saves as you type.', js: notesExt }
];
function extSync() {
  if (!xstyle) { xstyle = document.createElement('style'); xstyle.id = 'ext-style'; document.head.append(xstyle); }
  xstyle.textContent = [...EXT_CATALOG.filter(x => x.css && isOn(x.id)).map(x => x.css), ...exts.filter(x => x.on).map(x => x.css)].join('\n');
  EXT_CATALOG.forEach(x => {
    if (!x.js) return; const want = isOn(x.id), run = xrun.has(x.id);
    if (want && !run) { x.js.start(); xrun.add(x.id); } else if (!want && run) { x.js.stop(); xrun.delete(x.id); }
  });
  renderExtCards(); if (!panelBusy) paintExtPanel();
}
function saveExtState() { store.set('district.ext.state', extState); extSync(); }
function installExt(id) { if (!extState.installed.includes(id)) extState.installed.push(id); extState.off = extState.off.filter(x => x !== id); saveExtState(); toast(EXT_CATALOG.find(x => x.id === id).name + ' installed.'); }
function uninstallExt(id) { extState.installed = extState.installed.filter(x => x !== id); extState.off = extState.off.filter(x => x !== id); saveExtState(); toast(EXT_CATALOG.find(x => x.id === id).name + ' uninstalled.'); }
function toggleExt(id, on) { extState.off = on ? extState.off.filter(x => x !== id) : [...new Set([...extState.off, id])]; panelBusy = true; saveExtState(); panelBusy = false; }
function renderExtCards() {
  if (!extCardsEl) return;
  extCardsEl.replaceChildren(...EXT_CATALOG.map(x => {
    const inst = extState.installed.includes(x.id), c = mk('article', 'exa-card' + (inst ? ' on' : '')), ic = mk('div', 'exa-ic glyph'), tx = mk('div', 'exa-tx'), b = mk('b'), p = mk('p'), foot = mk('div', 'exa-foot'), tag = mk('span', 'exa-tag'), bt = mk('button', inst ? 'btn' : 'cta sm'), end = mk('div', 'exa-end');
    ic.append(svg(x.icon)); b.textContent = x.name; p.textContent = x.desc; tx.append(b, p); tag.textContent = x.js ? 'Toolbar' : 'Changes how District looks';
    bt.type = 'button'; bt.textContent = inst ? 'Uninstall' : 'Install'; bt.addEventListener('click', () => inst ? uninstallExt(x.id) : installExt(x.id));
    if (inst) end.append(toggleNode(isOn(x.id), v => toggleExt(x.id, v), x.name + ' on or off'));
    end.append(bt); foot.append(tag, end); c.append(ic, tx, foot); c.dataset.s = (x.name + ' ' + x.desc).toLowerCase(); return c;
  }));
}
/* extensions menu (the puzzle button, or Extensions in the three-dot menu) */
function paintExtPanel() {
  const h = mk('div', 'xp-h'), t = mk('b'), mg = mk('button', 'icon-btn'); t.textContent = 'Extensions';
  mg.type = 'button'; mg.title = 'Manage extensions'; mg.setAttribute('aria-label', 'Manage extensions'); mg.append(svg('s-gear')); mg.addEventListener('click', () => { closeExtPanel(); openInternal('district:extensions'); }); h.append(t, mg);
  const list = mk('div', 'xp-l'), group = (title, nodes) => { if (!nodes.length) return; const g = mk('div', 'xp-g'); g.textContent = title; list.append(g, ...nodes); };
  const icon = (img, name, sym) => { const ic = mk('div', 'xic'); if (img) { const im = mk('img'); im.alt = ''; im.draggable = false; im.onerror = () => { im.remove(); ic.append(svg(sym)); }; im.src = img; ic.append(im); } else ic.append(svg(sym)); return ic; };
  const bx = BX.list().map(x => {
    const r = mk('div', 'xp-r' + (x.enabled ? '' : ' off')), main = mk('button', 'xp-main'), tx = mk('div', 'xtx'), b = mk('b'), p = mk('p'), pin = mk('button', 'icon-btn xp-pin'), on = BX.pinned(x);
    b.textContent = x.name; p.textContent = x.enabled ? (x.title && x.title !== x.name ? x.title : x.description || 'Browser extension') : 'Turned off'; tx.append(b, p);
    main.type = 'button'; main.disabled = !x.enabled; main.append(icon(BX.iconOf(x.iconUrl), x.name, 's-puzzle'), tx);
    if (x.badgeText) { const bd = mk('span', 'xb-badge in'); bd.textContent = String(x.badgeText).slice(0, 4); if (x.badgeColor) bd.style.background = x.badgeColor; main.append(bd); }
    main.addEventListener('click', () => { closeExtPanel(); BX.click(x, el.extBtn.hidden ? el.menuBtn : el.extBtn); });
    pin.type = 'button'; pin.title = on ? 'Unpin from the toolbar' : 'Pin to the toolbar'; pin.setAttribute('aria-label', pin.title); pin.setAttribute('aria-pressed', on); pin.disabled = !x.enabled; luSym('pin'); pin.append(svg('i-pin'));
    pin.addEventListener('click', () => BX.setPinned(x.id, !on));
    r.append(main, pin, toggleNode(x.enabled, v => BX.setEnabled(x.id, v).catch(() => toast('That didn’t work.')), x.name + ' on or off')); return r;
  });
  const own = [
    ...EXT_CATALOG.filter(x => extState.installed.includes(x.id)).map(x => ({ name: x.name, icon: x.icon, desc: x.desc, on: isOn(x.id), set: v => toggleExt(x.id, v) })),
    ...exts.map(x => ({ name: x.name, icon: 's-code', desc: 'Custom CSS', on: x.on, set: v => { x.on = v; panelBusy = true; saveExts(); panelBusy = false; } })),
    ...addons.map(x => ({ name: x.name, icon: 's-code', desc: x.kind === 'css' ? 'Site style' : 'Site script', on: x.on, set: v => { x.on = v; store.set('district.addons', addons); } }))
  ].map(it => { const r = mk('div', 'xp-r'), main = mk('div', 'xp-main'), tx = mk('div', 'xtx'), b = mk('b'), p = mk('p'); b.textContent = it.name; p.textContent = it.desc; tx.append(b, p); main.append(icon(null, it.name, it.icon), tx); r.append(main, toggleNode(it.on, it.set, it.name + ' on or off')); return r; });
  group('Browser extensions', bx); group('District extras', own);
  if (!bx.length && !own.length) { const e = mk('div', 'xp-e'), p = mk('p'); p.textContent = 'No extensions yet. Find some on the Extensions page.'; e.append(p); list.append(e); }
  const f = mk('button', 'btn'); f.type = 'button'; f.append(svg('s-search'), 'Find extensions');
  f.addEventListener('click', () => { closeExtPanel(); openInternal('district:extensions'); });
  el.xpanel.replaceChildren(h, list, f);
}
function openExtPanel() {
  paintExtPanel();
  if (BX.has()) BX.ready().then(() => { if (!el.xpanel.hidden) paintExtPanel(); }).catch(() => {});
  const at = el.extBtn && !el.extBtn.hidden ? el.extBtn : el.menuBtn, r = at.getBoundingClientRect();
  Object.assign(el.xpanel.style, { top: r.bottom + 8 + 'px', right: Math.max(8, innerWidth - r.right - 8) + 'px' });
  el.xpanel.hidden = false;
}
function closeExtPanel() { el.xpanel.hidden = true; }
document.addEventListener('pointerdown', e => { if (!el.xpanel.hidden && !e.target.closest('#xpanel,#app-menu,#menu-btn,#ext-btn')) closeExtPanel(); });

/* settings page builder */
const mk = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
function row(t, d, c) {
  const r = mk('div', 'srow'), st = mk('div', 'st'), b = mk('b'), sp = mk('span');
  r.dataset.s = (t + ' ' + d).toLowerCase(); b.textContent = t; sp.textContent = d; st.append(b, sp); r.append(st);
  if (c) { const w = mk('div', 'sctl'); w.append(c); r.append(w); }
  return r;
}
function btn(label, fn, confirm) {
  const b = mk('button', 'btn'); let tm; b.type = 'button'; b.textContent = label;
  b.addEventListener('click', () => {
    if (!confirm) return fn();
    if (b.dataset.arm) { clearTimeout(tm); delete b.dataset.arm; b.textContent = label; fn(); return; }
    b.dataset.arm = '1'; b.textContent = 'Click again to confirm';
    tm = setTimeout(() => { delete b.dataset.arm; b.textContent = label; }, 3000);
  });
  return b;
}
function badge(icon, text) { const b = mk('span', 'badge'); b.append(svg(icon), text); return b; }
function closeDd() { $$('.dd-list').forEach(l => { l.hidden = true; }); $$('.dd-btn').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function dropdown(r) {
  const w = mk('div', 'dd' + (r.cls ? ' ' + r.cls : '')), b = mk('button', 'dd-btn'), lab = mk('span', 'dd-v'), list = mk('div', 'dd-list');
  b.type = 'button'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false'); b.append(lab, svg('s-chev'));
  if (r.label) { const k = mk('span', 'dd-k'); k.textContent = r.label; b.prepend(k); } else b.setAttribute('aria-label', r.t);
  if (r.icon) b.prepend(svg(r.icon));
  list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', r.t); list.hidden = true;
  const opts = r.o.map(([v, l]) => {
    const o = mk('button', 'dd-opt'); o.type = 'button'; o.setAttribute('role', 'option'); o.dataset.v = v;
    if (r.avatar) { const av = mk('span', 'dd-av'), tx = mk('span', 'dd-t'); av.textContent = String(l).trim().charAt(0).toUpperCase(); av.setAttribute('aria-hidden', 'true'); tx.textContent = l; o.append(av, tx, svg('s-check')); }
    else o.append(l, svg('s-check'));
    if (r.k === 'font') o.style.fontFamily = FONTS[v];
    return o;
  });
  list.append(...opts);
  if (r.head) { const h = mk('div', 'dd-head'), a = mk('span'), c = mk('small'); a.textContent = r.head[0]; c.textContent = r.head[1] || ''; h.setAttribute('aria-hidden', 'true'); h.append(a, c); list.prepend(h); }
  const paint = v => { lab.textContent = (r.o.find(x => x[0] === v) || r.o[0])[1]; opts.forEach(o => o.setAttribute('aria-selected', o.dataset.v === v)); };
  const open = () => {
    closeDd(); list.hidden = false; b.setAttribute('aria-expanded', 'true');
    /* open downward unless the list would run past the bottom of the box that scrolls (or the window) and there is more room above */
    let lo = 0, hi = innerHeight;
    for (let n = w.parentElement; n && n !== document.body; n = n.parentElement) { if (/(auto|scroll|hidden)/.test(getComputedStyle(n).overflowY)) { const q = n.getBoundingClientRect(); lo = Math.max(lo, q.top); hi = Math.min(hi, q.bottom); } }
    const rc = b.getBoundingClientRect(), need = list.scrollHeight + 14, below = hi - rc.bottom - 10, above = rc.top - lo - 10, up = need > below && above > below;
    list.style.maxHeight = Math.max(150, Math.min(300, up ? above : below)) + 'px';
    list.style.top = up ? 'auto' : ''; list.style.bottom = up ? 'calc(100% + 6px)' : '';
    (opts.find(o => o.getAttribute('aria-selected') === 'true') || opts[0]).focus();
  };
  b.addEventListener('click', () => list.hidden ? open() : closeDd());
  b.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
  list.addEventListener('keydown', e => {
    const i = opts.indexOf(document.activeElement), k = e.key.toLowerCase();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); }
    else if (e.key === 'Tab') closeDd();
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDd(); b.focus(); }
    else if (k.length === 1) { const n = opts.find((o, j) => j > i && o.textContent.toLowerCase().startsWith(k)) || opts.find(o => o.textContent.toLowerCase().startsWith(k)); if (n) n.focus(); }
  });
  list.addEventListener('click', e => { const o = e.target.closest('.dd-opt'); if (!o) return; if (r.onPick) r.onPick(o.dataset.v); else setv(r.k, o.dataset.v); paint(o.dataset.v); closeDd(); b.focus(); });
  w.append(b, list); if (r.onPick) w.paint = paint; else ctls[r.k] = paint; return w;
}
document.addEventListener('click', e => { if (!e.target.closest('.dd')) closeDd(); });
function ctl(r) {
  if (r.type === 'select') return dropdown(r);
  if (r.type === 'tabicon') return tabIconCtl(r);
  if (r.type === 'color') {
    const w = mk('div', 'colorctl'), sw = mk('button', 'colorsw'), b = mk('button', 'btn');
    sw.type = 'button'; sw.setAttribute('aria-label', r.t + ': choose a color'); b.type = 'button'; b.textContent = 'Reset';
    sw.addEventListener('click', () => openColorPop(sw, prefs[r.k] || '#b9beff', v => { setv(r.k, v); ctls[r.k](v); }));
    b.addEventListener('click', () => { setv(r.k, ''); ctls[r.k](''); });
    ctls[r.k] = v => { const on = /^#[0-9a-f]{6}$/i.test(v || ''); sw.style.setProperty('--c', on ? v : 'var(--acc)'); sw.classList.toggle('auto', !on); b.hidden = !on; }; w.append(sw, b); return w;
  }
  if (r.type === 'name') {
    const i = mk('input', 'txt'); i.setAttribute('aria-label', r.t); i.maxLength = r.max || 24; i.placeholder = r.ph || ''; i.autocomplete = 'off';
    i.addEventListener('change', () => { setv(r.k, i.value.trim().slice(0, r.max || 24)); i.value = prefs[r.k]; });
    ctls[r.k] = v => { i.value = v || ''; }; return i;
  }
  if (r.type === 'cloak') {
    const w = mk('div', 'cloakctl'), l = mk('label', 'tg'), i = mk('input'), t = mk('span', 'trk'), rg = mk('input', 'rng'), v = mk('span', 'rv');
    i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', r.t); i.addEventListener('change', () => setv('cloakOn', i.checked)); l.append(i, t);
    rg.type = 'range'; rg.min = 10; rg.max = 100; rg.step = 10; rg.setAttribute('aria-label', 'Cloaking strength');
    const paintRg = () => { v.textContent = rg.value + '%'; rg.style.setProperty('--p', (rg.value - 10) / 90 * 100 + '%'); };
    rg.addEventListener('input', paintRg); rg.addEventListener('change', () => setv('cloakPct', +rg.value));
    ctls.cloakOn = x => { i.checked = !!x; w.classList.toggle('off', !x); };
    ctls.cloakPct = x => { rg.value = x; paintRg(); };
    w.append(rg, v, l); return w;
  }
  if (r.type === 'secret' || r.type === 'proxy') {
    const i = mk('input', 'txt'); i.setAttribute('aria-label', r.t); i.autocomplete = 'off'; i.spellcheck = false;
    i.type = r.type === 'secret' ? 'password' : 'text'; i.placeholder = r.ph || '';
    i.addEventListener('change', () => {
      const v = i.value.trim();
      if (r.type === 'secret' || !v) { setv(r.k, v); return; }
      const u = normUrl(v); if (u) { setv(r.k, u.replace(/\/+$/, '')); i.value = prefs[r.k]; } else { toast('Enter a valid web address.'); i.value = prefs[r.k] || ''; }
    });
    ctls[r.k] = v => { i.value = v || ''; }; return i;
  }
  if (r.type === 'toggle') {
    const l = mk('label', 'tg'), i = mk('input'), t = mk('span', 'trk');
    i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', r.t);
    i.addEventListener('change', () => setv(r.k, i.checked)); l.append(i, t); ctls[r.k] = v => { i.checked = !!v; }; return l;
  }
  const i = mk('input', 'txt'); i.setAttribute('aria-label', r.t);
  if (r.type === 'key') {
    i.classList.add('keycap'); i.readOnly = true; i.placeholder = 'e.g. Escape';
    i.addEventListener('keydown', e => { if (e.key === 'Tab') return; e.preventDefault(); setv(r.k, e.key); i.value = e.key; });
  } else {
    i.type = 'text'; i.placeholder = r.ph || '';
    i.addEventListener('change', () => { const u = normUrl(i.value); if (u) { setv(r.k, u); i.value = u; } else { toast('Enter a valid web address.'); i.value = prefs[r.k]; } });
  }
  ctls[r.k] = v => { i.value = v || ''; }; return i;
}
function extCard() {
  const c = mk('div', 'card');
  c.dataset.s = 'add custom extension css style';
  c.innerHTML = '<h3>Add custom extension</h3><p>Add CSS that restyles District’s own interface. It can’t reach inside other sites’ pages.</p><input class="txt" type="text" maxlength="40" placeholder="Extension name" aria-label="Extension name"><textarea class="txt" placeholder="/* CSS */" spellcheck="false" aria-label="CSS"></textarea><button class="cta" type="button">Add extension</button><ul class="exl"></ul>';
  const [name, css] = c.querySelectorAll('input,textarea'), list = c.querySelector('.exl');
  const paint = () => list.replaceChildren(...exts.map(x => {
    const li = mk('li'), sp = mk('span'), end = mk('div', 'xact');
    sp.textContent = x.name; end.append(toggleNode(x.on, v => { x.on = v; saveExts(); }, x.name + ' on or off'), btn('Remove', () => { exts = exts.filter(o => o !== x); saveExts(); paint(); }));
    li.append(sp, end); return li;
  }));
  c.querySelector('.cta').addEventListener('click', () => {
    const n = name.value.trim(), t = css.value.trim();
    if (!n || !t) { toast('Give it a name and some CSS.'); return; }
    exts.push({ id: 'x' + Math.random().toString(36).slice(2, 8), on: true, name: n, css: t }); saveExts(); name.value = css.value = ''; paint();
  });
  paint(); return c;
}
function clearTabs() {
  split = null;
  tabs.splice(0).forEach(t => { t.node.classList.add('out'); setTimeout(() => t.node.remove(), 210); if (t.frame) t.frame.remove(); });
  cur = null; select(newTab(false));
}
function resetAll() {
  try { Object.keys(localStorage).filter(k => k.startsWith('district.')).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
  reloadApp();
}
function localManager() {
  const box = mk('div', 'lm'); box.dataset.s = 'on-device models local download offline';
  const paint = () => box.replaceChildren(...LOCAL_MODELS.map(M => {
    const r = mk('div', 'lm-row'), ic = mk('div', 'xic'), tx = mk('div', 'xtx'), b = mk('b'), p = mk('p'), inst = localInstalled.has(M.hf), bt = mk('button', inst ? 'btn' : 'cta sm');
    ic.append(logoBadge('hf', 'ai-badge')); b.textContent = M.name; p.textContent = M.note + ' · ' + M.size; tx.append(b, p);
    bt.type = 'button'; bt.textContent = inst ? 'Remove' : 'Download';
    bt.addEventListener('click', async () => {
      if (inst) { await localRemove(M); paint(); aiReady && aiModelMenu.paint(); toast(M.name + ' removed.'); return; }
      bt.disabled = true; bt.textContent = 'Starting…';
      try { await localLoad(M, pct => { bt.textContent = pct + '%'; }); toast(M.name + ' is ready.'); } catch (e) { toast('Couldn’t download ' + M.name + '. ' + (e.message || '')); }
      paint(); aiReady && aiModelMenu.paint();
    });
    r.append(ic, tx, bt);
    if (M.custom && !inst) { const fg = mk('button', 'btn'); fg.type = 'button'; fg.textContent = 'Forget'; fg.addEventListener('click', () => { LOCAL_MODELS.splice(LOCAL_MODELS.indexOf(M), 1); clmSave(); paint(); if (typeof setModels === 'function') setModels(aiRaw || []); toast(M.name + ' removed from the list.'); }); r.append(fg); }
    return r;
  }));
  box._paint = paint; paint(); return box;
}
const CREDITS = [
  { t: 'Design', i: 'i-palette', c: [
    ['Lucide', 'Every icon in District, including the 1,500+ you can pick for shortcuts.', ['ISC'], 'b-lucide'],
    ['Simple Icons, Remix Icon, Lobe Icons', 'Brand marks next to AI models. They belong to their owners and only identify them.', ['CC0', 'Apache 2.0', 'MIT'], 'b-simpleicons'],
    ['react-icons', 'Used to package the icon sets.', ['MIT'], 'b-react']
  ] },
  { t: 'Sites and search', i: 'i-globe', c: [
    ['Search engines', 'Google, DuckDuckGo, Bing, Brave, Startpage and Ecosia. Their results, suggestions and logos belong to them. Results open through the proxy.', ['Proxied'], 'b-google'],
    ['Scramjet', 'The main proxy engine that opens sites inside District, from Mercury Workshop.', ['AGPL-3.0'], 'b-github'],
    ['Ultraviolet', 'The second proxy engine, from Titanium Network.', ['AGPL-3.0'], 'b-github'],
    ['Dynamo', 'The third proxy engine, a tiny service-worker proxy from x8rr.', ['MIT'], 'b-github'],
    ['StevenBlack/hosts', 'The list of about 90,000 ad and tracker names the ad blocker starts with.', ['MIT'], 'b-github'],
    ['Wisp, libcurl.js and bare-mux', 'The tunnel that carries proxied traffic from the District server to the sites (wisp-js, libcurl-transport and bare-mux, from Mercury Workshop).', ['LGPL-3.0', 'AGPL-3.0', 'MIT'], 'b-github'],
    ['Sapphire', 'Runs Chrome extensions inside proxied pages, by x8rr. Installed from npm. It has no license file yet.', ['No license'], 'b-github'],
    ['Cherri', 'Another proxy site (cherriunblocked/svg and x8rr/cherri-v3). Looking at what it does gave District ideas for the tunnel lock, the coded error messages, browser identity, the website test, the command palette, performance mode and console games. None of its code is used.', ['Ideas only'], 'b-github'],
    ['Fastify', 'The small web server that runs District.', ['MIT'], 'b-github']
  ] },
  { t: 'Games', i: 'i-gamepad-2', c: [
    ['Alpha, NTH, Selenite, UGS', 'AlexDuyNguyen/gamesiteallprojects, NoahsAmazingTutoringHelp/Noahs-Calculus-Tutor, BradleyLikesCoding/thingy, bubbls/ugs-singlefile.', ['GitHub'], 'b-github'],
    ['Dominum and GN Math', 'dominum-ubg and freebuisness libraries with their covers.', ['GitHub'], 'b-github'],
    ['Lumin, Nebula CDN, Seraph', 'The Lumin SDK, GoatTech-42/NEBULACDN and a456pur/seraph.', ['SDK', 'GitHub'], 'b-github'],
    ['CKV and Truffled', 'gmshelf/ckv and gmshelf/truffled, loaded from the CDN with their images.', ['GitHub'], 'b-github'],
    ['UG-CDN', 'swarmintelli/Unblocked-Games-CDN, a catalog of hosted games with icons.', ['GitHub'], 'b-github'],
    ['3kh0, X8rr, gfiles', 'GalacticNetwork/3kh0-assets, x8rr/games and HTML5GameArchive/gfiles, read from their full file lists.', ['GitHub', 'raw.githack'], 'b-github'],
    ['Scratch Views', 'nineloavesstudios-hash/Scratch-Views-CDN, an archive of Scratch Views games, downloaded through the tunnel.', ['GitHub'], 'b-github'],
    ['ChiliBowl, FGD, Offline HTML', 'CBGamesdev/chilibowlflash, AmmarSAA/Flash-Games-Directory and CoolDude2349/Offline-HTML-Games-Pack.', ['GitHub'], 'b-github'],
    ['Ruffle', 'The Flash emulator that runs .swf games in the browser.', ['MIT', 'Apache 2.0'], 'i-zap'],
    ['EmulatorJS', 'The emulator behind Homebrew Consoles and your own console game files. It runs from your District server (npm run emulator:install) and never contacts another site.', ['GPL-3.0'], 'b-github'],
    ['Console cores', 'FCEUmm (NES), Snes9x (SNES), Gambatte (Game Boy), mGBA (Game Boy Advance), Genesis Plus GX (Genesis and Game Gear), SMS Plus GX (Master System), Stella (Atari 2600), VICE (Commodore 64), Fuse (ZX Spectrum) and PrBoom (Freedoom), built for EmulatorJS. Snes9x and Genesis Plus GX are free for non-commercial use only.', ['GPL', 'MPL', 'Non-commercial'], 'b-github'],
    ['retrobrews', 'The free homebrew games and their pictures, shared by their makers and collected by the retrobrews project on GitHub. District downloads them from GitHub on demand.', ['GitHub'], 'b-github'],
    ['Freedoom', 'Two complete, free first-person shooters in the style of Doom, made by the Freedoom project. Installed on your District server with the emulator.', ['BSD-3-Clause'], 'b-github'],
    ['Internet Archive', 'The Software Library (DOS and Windows 3.x games) and Internet Arcade. Each game plays in the Archive’s own in-browser emulator.', ['Archive.org'], 'b-github'],
    ['Mirror lists', 'Three public lists of browser game ports and unofficial PC ports: the Ultimate Catalog of Web Game Ports, the Browser Games Directory and Awesome Unofficial PC Ports. District only reads the lists and links to the projects.', ['GitHub'], 'b-github'],
    ['jsDelivr and raw.githack', 'The CDNs that serve game files and the file lists of each library.', ['CDN'], 'b-jsdelivr'],
    ['SCOWL word lists', 'The English words that Word Guess checks guesses against and picks answers from, by Kevin Atkinson, through the wordlist-english package.', ['Free to use'], 'i-spell-check'],
    ['Game creators', 'Every game belongs to its creators. District only loads them.', ['Not affiliated'], 'i-gamepad-2']
  ] },
  { t: 'Sounds and extensions', i: 'i-audio-lines', c: [
    ['Soundboard sounds', 'The built-in clips come from digitalcolony/soundboard-pwa on GitHub. District lists a small hand-picked set of them.', ['MIT'], 'b-github'],
    ['Chrome Web Store', 'Where the Discover tab finds Chrome extensions. Every extension belongs to its makers.', ['Google'], 'b-google']
  ] },
  { t: 'AI', i: 'i-sparkles', c: [
    ['Groq, Cloudflare Workers AI, NVIDIA', 'Host the models you chat with, through District’s own Workers. Requests reach them through the proxy.', ['Hosted'], 'l-groq'],
    ['Groq, Google Gemini, OpenRouter', 'Chat through your own free API keys, kept on the District server.', ['Your keys'], 'l-groq'],
    ['Transformers.js', 'Runs the small on-device models in your browser.', ['Apache 2.0'], 'l-hf'],
    ['Open models', 'Llama (Meta), GPT-OSS (OpenAI), Qwen (Alibaba Cloud), Gemma (Google), SmolLM and others, each under its creator’s license.', ['Various'], 'l-meta']
  ] },
  { t: 'Music', i: 'i-music', c: [
    ['Apple iTunes Search API', 'The backup for song, album and artist lists and covers, used when the chosen source has none of its own. Also the home page’s Top Songs chart.', ['Apple'], 'b-apple'],
    ['Deezer', 'Backup artist pictures and top songs, and the pictures on the home page’s artist cards.', ['Images', 'Charts'], 'b-deezer'],
    ['Wikipedia', 'Backup artist pictures.', ['Images'], 'b-wikipedia'],
    ['YouTube Player API', 'The YT Music source plays through the YouTube player.', ['YouTube'], 'b-youtube'],
    ['yt-dlp', 'Runs on your District server to find a song’s audio on YouTube Music or SoundCloud and stream it for the yt-dlp and SoundCloud sources. Install it with npm run music:install.', ['Public domain'], 'i-music'],
    ['youtubei.js', 'Reads YouTube Music’s own songs, albums, artists and covers on your server. Every music source shows these same lists.', ['MIT'], 'i-music'],
    ['SoundCloud', 'A second place to find a full-length song when YouTube Music can’t give one. Looked up through yt-dlp on your server and only used when the artist, song, version and length match.', ['Streaming'], 'i-music'],
    ['Piped', 'The audio stream for the Piped source, and a place to look a song up by name when the lists don’t know its YouTube video.', ['Open source'], 'b-piped'],
    ['Invidious', 'A second place to look up songs, videos and streams.', ['Open source'], 'b-invidious'],
    ['LRCLIB', 'Synced and plain lyrics.', ['Free API'], 'i-mic-vocal']
  ] },
  { t: 'Videos', i: 'i-circle-play', c: [
    ['YouTube', 'Videos play in the YouTube player (youtube-nocookie). Thumbnails come from i.ytimg.com.', ['YouTube'], 'b-youtube'],
    ['Piped and Invidious', 'Trending, search, details, comments and the direct-stream backup.', ['Open source'], 'b-piped']
  ] }
];
const crHue = t => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function crHead(g) { const h = mk('div', 'crgh'), n = mk('span'); h.append(svg(g.i), Object.assign(mk('b'), { textContent: g.t }), n); n.textContent = g.c.length; h.dataset.s = g.t.toLowerCase(); return h; }
function crList(list) {
  const box = mk('div', 'crlist');
  list.forEach(([t, d, tags, icon]) => {
    const r = mk('div', 'crrow'), ic = mk('span', 'crico'), tx = mk('div', 'crtx'), b = mk('b'), p = mk('p'), tg = mk('div', 'crtags');
    r.dataset.s = (t + ' ' + d + ' ' + tags.join(' ')).toLowerCase(); ic.append(svg(icon || 'i-info'));
    b.textContent = t; p.textContent = d; tx.append(b, p); tags.forEach(x => tg.append(Object.assign(mk('span'), { textContent: x }))); r.append(ic, tx, tg); box.append(r);
  });
  return box;
}
/* colour picker */
function hex2hsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
function hsv2hex(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6, x = v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); return Math.round(x * 255).toString(16).padStart(2, '0'); };
  return '#' + f(5) + f(3) + f(1);
}
let cpPop = null;
function closeColorPop() { if (cpPop) { cpPop.remove(); cpPop = null; } }
function openColorPop(anchor, start, onPick) {
  closeColorPop();
  const pop = cpPop = mk('div', 'colorpop'), area = mk('div', 'cp-area'), th = mk('i', 'cp-thumb'), hue = mk('div', 'cp-hue'), ht = mk('i', 'cp-ht'), row = mk('div', 'cp-row'), prev = mk('span', 'cp-prev'), inp = mk('input'), sws = mk('div', 'cp-sws');
  let [h, sa, v] = hex2hsv(/^#[0-9a-f]{6}$/i.test(start) ? start : '#b9beff');
  const paint = () => { const hex = hsv2hex(h, sa, v); area.style.background = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(' + h + ' 100% 50%))'; th.style.left = sa * 100 + '%'; th.style.top = (1 - v) * 100 + '%'; ht.style.left = h / 360 * 100 + '%'; prev.style.background = hex; if (document.activeElement !== inp) inp.value = hex; return hex; };
  const drag = (node, fn) => {
    const move = e => { const r = node.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); onPick(paint()); };
    node.addEventListener('pointerdown', e => { e.preventDefault(); node.setPointerCapture(e.pointerId); move(e); node.onpointermove = move; });
    node.addEventListener('pointerup', () => { node.onpointermove = null; });
  };
  drag(area, (x, y) => { sa = x; v = 1 - y; }); drag(hue, x => { h = x * 359.9; });
  inp.maxLength = 7; inp.spellcheck = false; inp.setAttribute('aria-label', 'Hex color');
  inp.addEventListener('input', () => { const t = '#' + inp.value.replace(/[^0-9a-f]/gi, '').slice(0, 6); if (/^#[0-9a-f]{6}$/i.test(t)) { [h, sa, v] = hex2hsv(t); onPick(paint()); } });
  inp.addEventListener('blur', paint);
  ['#b9beff', '#7c8cff', '#4f9dff', '#35c2c9', '#41c27a', '#e7c34d', '#ff9548', '#ff5f7a', '#c06cff', '#9aa0a6'].forEach(c => { const b = mk('button', 'cp-sw'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', c); b.addEventListener('click', () => { [h, sa, v] = hex2hsv(c); onPick(paint()); }); sws.append(b); });
  area.append(th); hue.append(ht); row.append(prev, inp); pop.append(area, hue, row, sws); document.body.append(pop);
  const r = anchor.getBoundingClientRect(); pop.style.left = Math.max(10, Math.min(r.left, innerWidth - pop.offsetWidth - 10)) + 'px'; pop.style.top = Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 10) + 'px'; paint();
}
document.addEventListener('pointerdown', e => { if (cpPop && !cpPop.contains(e.target) && !e.target.closest('.colorsw')) closeColorPop(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeColorPop(); });

