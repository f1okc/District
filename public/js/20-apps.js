/* ================= Apps (district://apps) =================
   Popular sites as apps. Each one opens inside this page, through the proxy, never in a new District tab.
   Apps keep running when you go back to the grid or to another tab, so a chat or a song carries on.
   To add one, add a line to SITE_APPS (and a logo to data/applogos.js; without one, the site's own icon is used). */
const APPS_URL = 'district:apps';
const APPS_MAX = 4;   // each running app is a whole website; four is plenty for a small computer
const APP_CATS = [['chat', 'Chat'], ['social', 'Social'], ['watch', 'Watch & Listen'], ['games', 'Games'], ['study', 'Study & Make'], ['ai', 'AI'], ['shop', 'Shop']];
/* [category, id (also the logo's name), name, address] */
const SITE_APPS = [
  ['chat', 'discord', 'Discord', 'https://discord.com/app'],
  ['chat', 'snapchat', 'Snapchat', 'https://web.snapchat.com/'],
  ['chat', 'whatsapp', 'WhatsApp', 'https://web.whatsapp.com/'],
  ['chat', 'telegram', 'Telegram', 'https://web.telegram.org/'],
  ['social', 'instagram', 'Instagram', 'https://www.instagram.com/'],
  ['social', 'tiktok', 'TikTok', 'https://www.tiktok.com/'],
  ['social', 'x', 'X', 'https://x.com/'],
  ['social', 'reddit', 'Reddit', 'https://www.reddit.com/'],
  ['social', 'facebook', 'Facebook', 'https://www.facebook.com/'],
  ['social', 'pinterest', 'Pinterest', 'https://www.pinterest.com/'],
  ['social', 'threads', 'Threads', 'https://www.threads.com/'],
  ['social', 'tumblr', 'Tumblr', 'https://www.tumblr.com/'],
  ['social', 'bluesky', 'Bluesky', 'https://bsky.app/'],
  ['watch', 'twitch', 'Twitch', 'https://www.twitch.tv/'],
  ['watch', 'kick', 'Kick', 'https://kick.com/'],
  ['watch', 'spotify', 'Spotify', 'https://open.spotify.com/'],
  ['watch', 'soundcloud', 'SoundCloud', 'https://soundcloud.com/'],
  ['watch', 'vimeo', 'Vimeo', 'https://vimeo.com/watch'],
  ['watch', 'dailymotion', 'Dailymotion', 'https://www.dailymotion.com/'],
  ['watch', 'imdb', 'IMDb', 'https://www.imdb.com/'],
  ['watch', 'letterboxd', 'Letterboxd', 'https://letterboxd.com/'],
  ['games', 'poki', 'Poki', 'https://poki.com/'],
  ['games', 'crazygames', 'CrazyGames', 'https://www.crazygames.com/'],
  ['games', 'chessdotcom', 'Chess.com', 'https://www.chess.com/'],
  ['games', 'lichess', 'Lichess', 'https://lichess.org/'],
  ['games', 'itchdotio', 'itch.io', 'https://itch.io/games/platform-web'],
  ['games', 'steam', 'Steam', 'https://store.steampowered.com/'],
  ['games', 'scratch', 'Scratch', 'https://scratch.mit.edu/'],
  ['study', 'wikipedia', 'Wikipedia', 'https://www.wikipedia.org/'],
  ['study', 'googletranslate', 'Translate', 'https://translate.google.com/'],
  ['study', 'googlemaps', 'Maps', 'https://www.google.com/maps'],
  ['study', 'duolingo', 'Duolingo', 'https://www.duolingo.com/'],
  ['study', 'quizlet', 'Quizlet', 'https://quizlet.com/'],
  ['study', 'khanacademy', 'Khan Academy', 'https://www.khanacademy.org/'],
  ['study', 'github', 'GitHub', 'https://github.com/'],
  ['study', 'replit', 'Replit', 'https://replit.com/'],
  ['study', 'canva', 'Canva', 'https://www.canva.com/'],
  ['study', 'figma', 'Figma', 'https://www.figma.com/'],
  ['study', 'notion', 'Notion', 'https://www.notion.so/'],
  ['study', 'wattpad', 'Wattpad', 'https://www.wattpad.com/'],
  ['ai', 'chatgpt', 'ChatGPT', 'https://chatgpt.com/'],
  ['ai', 'claude', 'Claude', 'https://claude.ai/'],
  ['ai', 'googlegemini', 'Gemini', 'https://gemini.google.com/'],
  ['ai', 'perplexity', 'Perplexity', 'https://www.perplexity.ai/'],
  ['shop', 'amazon', 'Amazon', 'https://www.amazon.com/'],
  ['shop', 'ebay', 'eBay', 'https://www.ebay.com/'],
  ['shop', 'etsy', 'Etsy', 'https://www.etsy.com/']
].map(([cat, id, name, url]) => ({ cat, id, name, url }));

/* running: one entry per open app: { app, frame, url, back, loaded, since, used, state } */
const apx = { ui: null, cat: 'all', q: '', running: [], cur: null };

/* the engine picked for this app, or '' to follow Settings → Privacy → Proxy Engine */
const appsEngines = () => store.get('district.apps.engine', {}) || {};
const appsEngine = id => appsEngines()[id] || prefs.proxyEngine || 'auto';

function appsLogo(app) {
  const box = mk('span', 'apx-ic'), logo = APP_LOGOS[app.id];
  box.setAttribute('aria-hidden', 'true');
  if (logo) {
    const [hex, d] = logo, n = parseInt(hex, 16), light = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 165;
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); box.append(s);
    box.style.background = '#' + hex; box.style.color = light ? '#000' : '#fff';
    return box;
  }
  /* no logo in the set: show the first letter until the site's own icon arrives through the proxy */
  const letter = mk('b'), img = mk('img'), list = favUrls(app.url); let i = 0;
  letter.textContent = app.name[0]; img.alt = ''; img.hidden = true; img.referrerPolicy = 'no-referrer';
  img.addEventListener('load', () => { img.hidden = false; letter.hidden = true; box.classList.add('pic'); });
  img.addEventListener('error', () => { if (list[++i]) DP.src(img, list[i]); });
  box.append(letter, img); DP.src(img, list[0]);
  return box;
}

const appsRun = app => apx.running.find(r => r.app === app);

/* The grid. Its icons are made once and only shown or hidden, so typing in the search box never reloads them. */
function appsPaintHome() {
  const ui = apx.ui, q = apx.q.trim().toLowerCase(); let any = false;
  ui.tiles.forEach(({ app, node }) => {
    node.hidden = !((q || apx.cat === 'all' || app.cat === apx.cat) && (!q || app.name.toLowerCase().includes(q)));
    node.classList.toggle('on', !!appsRun(app));
  });
  ui.sections.forEach(s => { s.node.hidden = ![...s.grid.children].some(n => !n.hidden); if (!s.node.hidden) any = true; });
  ui.empty.hidden = any;
  ui.chips.forEach((b, id) => { const on = !q && apx.cat === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function appsChip(r, inBar) {
  const w = mk('span', 'apx-tab' + (inBar && r === apx.cur ? ' on' : '')), b = mk('button', 'apx-tab-go'), x = mk('button', 'apx-tab-x'), t = mk('span');
  b.type = x.type = 'button'; t.textContent = r.app.name; b.title = r.app.name; b.append(appsLogo(r.app), t);
  if (inBar && r === apx.cur) b.setAttribute('aria-current', 'page');
  x.append(svg('s-x')); x.setAttribute('aria-label', 'Close ' + r.app.name); x.title = 'Close ' + r.app.name;
  b.addEventListener('click', () => appsOpen(r.app)); x.addEventListener('click', () => appsClose(r));
  w.append(b, x); return w;
}
/* everything that depends on which apps are running and which one is in front */
function appsPaint() {
  const ui = apx.ui, r = apx.cur;
  ui.root.classList.toggle('running', !!r);
  ui.home.hidden = !!r; ui.view.hidden = !r;
  ui.open.hidden = !apx.running.length;
  ui.openList.replaceChildren(...(r ? [] : apx.running.map(x => appsChip(x, false))));
  ui.tabs.replaceChildren(...(r ? apx.running.map(x => appsChip(x, true)) : []));
  apx.running.forEach(x => { x.frame.hidden = x !== r; x.cover.hidden = x !== r || x.state === 'ok'; });
  if (r) { ui.back.disabled = !r.back.length; ui.engine.paint(appsEngines()[r.app.id] || ''); }
  appsPaintHome();
}

/* What covers an app while it is loading, or says why it did not open. */
function appsCover(r, state, fault) {
  r.state = state; const c = r.cover; c.replaceChildren(); c.dataset.st = state;
  if (state !== 'ok') {
    const h = mk('h2'), p = mk('p'), row = mk('div', 'apx-acts');
    h.textContent = state === 'loading' ? 'Opening ' + r.app.name + '…' : state === 'slow' ? r.app.name + ' is taking a while' : r.app.name + ' didn’t open';
    p.textContent = state === 'loading' ? '' : state === 'slow' ? 'It may still arrive. If it doesn’t, try again or pick another engine at the top.' : fault.hint + ' (' + fault.code + ')';
    c.append(appsLogo(r.app), h, p);
    if (state !== 'loading') {
      const again = mk('button', 'btn'); again.type = 'button'; again.textContent = 'Try again'; again.addEventListener('click', () => appsGo(r, r.url));
      row.append(again);
      if (state === 'slow') { const wait = mk('button', 'btn'); wait.type = 'button'; wait.textContent = 'Show it anyway'; wait.addEventListener('click', () => { appsCover(r, 'ok'); appsPaint(); }); row.append(wait); }
      c.append(row);
    }
  }
  c.hidden = r !== apx.cur || state === 'ok';
}
function appsFault(r, kind, msg) { clearTimeout(r.slow); appsCover(r, 'failed', Faults.classify(kind, msg)); }

/* opens an address in a running app's own frame */
function appsGo(r, url) {
  r.loaded = false; r.url = url; appsCover(r, 'loading');
  clearTimeout(r.slow); r.slow = setTimeout(() => { if (r.state === 'loading') appsCover(r, 'slow'); }, 30000);
  const f = r.frame;
  DP.load(f, appsEngine(r.app.id), url).catch(e => { if (r.frame === f) appsFault(r, 'proxy', e && e.message ? e.message : 'The proxy could not start.'); });
}
function appsFrame(r) {
  const f = mk('iframe', 'apx-frame'); f.title = r.app.name; f.allowFullscreen = true;
  f._dpOpen = u => { if (r.frame === f) { r.back.push(r.url); appsGo(r, u); appsPaint(); } };   // the site's own pop-ups stay in the app
  apx.ui.stage.insertBefore(f, apx.ui.stage.firstChild);
  f.addEventListener('load', () => {
    if (r.frame !== f) return;
    let href = '', text = ''; try { href = f.contentWindow.location.href; text = f.contentDocument.body ? f.contentDocument.body.innerText : ''; } catch { /* not readable */ }
    if (href === 'about:blank') return;
    const msg = Faults.fromFrame(text, href); if (msg) return appsFault(r, 'frame', msg);
    clearTimeout(r.slow); appsTrack(r); r.loaded = true; r.since = Date.now(); appsCover(r, 'ok');
  });
  return r.frame = f;
}
function appsOpen(app) {
  let r = appsRun(app);
  if (!r) {
    if (apx.running.length >= APPS_MAX) {
      const old = apx.running.reduce((a, b) => (b.used < a.used ? b : a));
      appsDrop(old); toast('Closed ' + old.app.name + ' to keep District quick.');
    }
    r = { app, back: [], url: app.url, state: 'loading', cover: mk('div', 'apx-cover') };
    apx.running.push(r); apx.ui.stage.append(r.cover);
    apx.cur = r; appsFrame(r); appsGo(r, app.url);
  }
  apx.cur = r; r.used = Date.now(); appsPaint();
}
function appsDrop(r) {
  clearTimeout(r.slow); r.frame.remove(); r.cover.remove(); r.frame = null;
  apx.running = apx.running.filter(x => x !== r);
  if (apx.cur === r) apx.cur = null;
}
function appsClose(r) { appsDrop(r); appsPaint(); }
/* a different engine keeps its own cookies, so it gets a fresh frame */
function appsPickEngine(v) {
  const r = apx.cur; if (!r) return;
  const all = appsEngines(); if (v) all[r.app.id] = v; else delete all[r.app.id];
  store.set('district.apps.engine', all);
  r.frame.remove(); appsFrame(r); appsGo(r, r.url); appsPaint();
}

/* Follows the app as it moves, so Back and Try again know where it is. A move you caused is a step to go back to;
   a redirect or a script moving the page on by itself is not. */
function appsTrack(r) {
  const f = r.frame, real = DP.where(f); if (!real) return;
  watchGestures(f);
  if (real === r.url) return;
  if (r.loaded && f._dpGesture > r.since && pathOf(real) !== pathOf(r.url)) { r.back.push(r.url); if (r.back.length > 30) r.back.shift(); r.since = Date.now(); }
  r.url = real;
  if (r === apx.cur) apx.ui.back.disabled = !r.back.length;
}
setInterval(() => { if (!document.hidden) apx.running.forEach(r => { try { if (r.loaded) appsTrack(r); } catch { /* a frame that is closing */ } }); }, 600);

/* Called every time District redraws (02-core.js). Closing the Apps tab closes the apps. Moving that tab somewhere else
   keeps them, but pauses their videos and songs. */
function appsSync() {
  if (!apx.running.length) return;
  if (!tabs.some(t => t.entries.some(e => e.url === APPS_URL))) { apx.running.slice().forEach(appsDrop); appsPaint(); return; }
  if (tabs.some(t => t.entries[t.i].url === APPS_URL)) return;
  apx.running.forEach(r => { try { r.frame.contentDocument.querySelectorAll('video,audio').forEach(m => m.pause()); } catch { /* not readable */ } });
}

function buildApps(root) {
  ['chevron-left', 'arrow-left', 'rotate-cw', 'house', 'search', 'x', 'check', 'cpu'].forEach(luSym);
  const home = mk('div', 'apx-home'), view = mk('div', 'apx-view'), head = mk('header', 'apx-head'), intro = mk('div'), h1 = mk('h1'), lead = mk('p');
  h1.textContent = 'Apps'; lead.textContent = 'Your favorite sites, opened right here through District.'; intro.append(h1, lead);
  const find = mk('label', 'apx-find'), field = mk('input'); field.type = 'search'; field.placeholder = 'Find an app'; field.autocomplete = 'off'; field.setAttribute('aria-label', 'Find an app');
  field.addEventListener('input', () => { apx.q = field.value; appsPaintHome(); });
  field.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const hit = apx.ui.tiles.find(t => !t.node.hidden); if (hit && apx.q.trim()) appsOpen(hit.app); }
    else if (e.key === 'Escape' && field.value) { field.value = ''; apx.q = ''; appsPaintHome(); }
  });
  find.append(svg('i-search'), field); head.append(intro, find);

  const cats = mk('nav', 'apx-cats'), chips = new Map(); cats.setAttribute('aria-label', 'App categories');
  [['all', 'All'], ...APP_CATS].forEach(([id, label]) => {
    const b = mk('button', 'apx-cat'); b.type = 'button'; b.textContent = label;
    b.addEventListener('click', () => { apx.cat = id; apx.q = field.value = ''; appsPaintHome(); });
    cats.append(b); chips.set(id, b);
  });
  const open = mk('section', 'apx-open'), oh = mk('h2'), openList = mk('div', 'apx-tabs'); oh.textContent = 'Open now'; open.append(oh, openList);

  const tiles = [], sections = APP_CATS.map(([id, label]) => {
    const node = mk('section'), h = mk('h2'), grid = mk('div', 'apx-grid'); h.textContent = label; node.append(h, grid);
    SITE_APPS.filter(a => a.cat === id).forEach(app => {
      const b = mk('button', 'apx-app'), n = mk('span', 'apx-name'); b.type = 'button'; b.dataset.id = app.id; n.textContent = app.name;
      b.append(appsLogo(app), n); b.addEventListener('click', () => appsOpen(app)); grid.append(b); tiles.push({ app, node: b });
    });
    return { node, grid };
  });
  const empty = mk('p', 'apx-none'), note = mk('p', 'apx-note'); empty.textContent = 'No app by that name. You can still type its address in the bar at the top.';
  note.textContent = 'Some sites don’t work through a proxy, or won’t let you sign in. A sign-in through a proxy can also get an account checked or locked, so only sign in on a District you trust.';
  home.append(head, cats, open, ...sections.map(s => s.node), empty, note);

  const bar = mk('div', 'apx-bar'), tabsBox = mk('div', 'apx-tabs'), stage = mk('div', 'apx-stage');
  const tool = (icon, label, run) => { const b = mk('button', 'icon-btn'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.append(svg(icon)); b.addEventListener('click', run); return b; };
  const all = mk('button', 'apx-all'); all.type = 'button'; all.append(svg('i-chevron-left'), 'Apps'); all.addEventListener('click', () => { apx.cur = null; appsPaint(); });
  const back = tool('i-arrow-left', 'Back', () => { const r = apx.cur; if (r && r.back.length) { appsGo(r, r.back.pop()); appsPaint(); } });
  const again = tool('i-rotate-cw', 'Reload', () => {
    const r = apx.cur; if (!r) return;
    if (r.state !== 'ok') return appsGo(r, r.url);
    try { r.frame.contentWindow.location.reload(); } catch { appsGo(r, r.url); }
  });
  const first = tool('i-house', 'First page of this app', () => { const r = apx.cur; if (r) { if (r.url !== r.app.url) r.back.push(r.url); appsGo(r, r.app.url); appsPaint(); } });
  const engine = dropdown({ k: 'appsEngine', t: 'Proxy engine for this app', o: [['', 'Default engine'], ['scramjet', 'Scramjet'], ['ultraviolet', 'Ultraviolet'], ['dynamo', 'Dynamo']], onPick: appsPickEngine });
  bar.append(all, tabsBox, back, again, first, engine); view.append(bar, stage); view.hidden = true;

  root.classList.add('apx'); root.append(home, view);
  apx.ui = { root, home, view, chips, open, openList, tabs: tabsBox, stage, back, engine, tiles, sections, empty };
  appsPaint();
}
APP_PAGES.apps = { build: buildApps, show() { if (apx.ui) appsPaint(); } };
