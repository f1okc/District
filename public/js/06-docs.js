/* Docs page */
let docGo = () => {};
const docEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* Inline markup for doc text: `code`, **bold** and [[page|link text]]. Built from DOM nodes, never innerHTML. */
function docInline(text) {
  const f = document.createDocumentFragment(), re = /`([^`]+)`|\*\*([^*]+)\*\*|\[\[([a-z]+)\|([^\]]+)\]\]/g;
  let last = 0, m; text = String(text);
  while ((m = re.exec(text))) {
    if (m.index > last) f.append(text.slice(last, m.index));
    if (m[1]) { const c = mk('code'); c.textContent = m[1]; f.append(c); }
    else if (m[2]) { const b = mk('b'); b.textContent = m[2]; f.append(b); }
    else { const a = mk('button', 'dx-xref'), id = m[3]; a.type = 'button'; a.textContent = m[4]; a.addEventListener('click', () => docGo(id)); f.append(a); }
    last = re.lastIndex;
  }
  if (last < text.length) f.append(text.slice(last));
  return f;
}
function docEl(tag, cls, text) { const n = mk(tag, cls); if (text != null) n.append(docInline(text)); return n; }
const docP = t => docEl('p', '', t);
function docH2(t) { const h = mk('h2'); h.textContent = t; return h; }
function docH3(t) { const h = mk('h3'); h.textContent = t; return h; }
function docUL(items, ordered) { const l = mk(ordered ? 'ol' : 'ul'); items.forEach(t => l.append(docEl('li', '', t))); return l; }
function docSteps(items) { const l = mk('ol', 'dx-steps'); items.forEach(t => l.append(docEl('li', '', t))); return l; }
const DOC_CALL = { note: ['s-info', 'Note'], tip: ['i-lightbulb', 'Tip'], warn: ['i-triangle-alert', 'Heads up'] };
function docCall(kind, text, title) {
  const [ic, def] = DOC_CALL[kind], d = mk('div', 'dx-call ' + kind), b = mk('div'), t = mk('b');
  t.textContent = title || def; b.append(t, docP(text)); d.append(svg(ic), b); d.setAttribute('role', 'note'); return d;
}
const docNote = t => docCall('note', t);
function docTable(head, rows) {
  const w = mk('div', 'dx-tw'), t = mk('table', 'dx-table'), th = mk('thead'), tb = mk('tbody'), hr = mk('tr');
  head.forEach(h => { const c = mk('th'); c.scope = 'col'; c.textContent = h; hr.append(c); }); th.append(hr);
  rows.forEach(r => { const tr = mk('tr'); r.forEach(c => { const td = mk('td'); td.append(c instanceof Node ? c : docInline(c)); tr.append(td); }); tb.append(tr); });
  t.append(th, tb); w.append(t); return w;
}
/* "Alt+T", or "/ | Ctrl+K" for alternatives */
function docKeys(spec) {
  const w = mk('span', 'dx-keys');
  spec.split(' | ').forEach((alt, i) => {
    if (i) { const o = mk('i', 'dx-or'); o.textContent = 'or'; w.append(o); }
    const g = mk('span', 'dx-chord');
    alt.split('+').forEach((k, j) => { if (j) { const p = mk('i'); p.textContent = '+'; g.append(p); } const kb = mk('kbd'); kb.textContent = k; g.append(kb); });
    w.append(g);
  });
  return w;
}
function docAddr(addr) {
  const w = mk('span', 'dx-addr'), c = mk('code'); c.textContent = addr; w.append(c);
  if (!/[<>]/.test(addr)) {
    const b = mk('button', 'dx-copy'); b.type = 'button'; b.title = 'Copy address'; b.setAttribute('aria-label', 'Copy ' + addr); b.append(svg('i-copy'));
    b.addEventListener('click', () => copyText(addr, () => toast('Address copied.'))); w.append(b);
  }
  return w;
}
function docCards(list) {
  const g = mk('div', 'dx-cards');
  list.forEach(([id, icon, title, text]) => {
    const b = mk('button', 'dx-card'), ic = mk('span', 'dx-ci'), t = mk('b'), d = mk('span', 'dx-cd');
    b.type = 'button'; ic.append(svg(icon)); t.textContent = title; d.textContent = text; b.append(ic, t, d);
    b.addEventListener('click', () => docGo(id)); g.append(b);
  });
  return g;
}
function docStats(list) {
  const w = mk('div', 'dx-stats');
  list.forEach(([n, l]) => { const d = mk('div'), b = mk('b'), s = mk('span'); b.textContent = n; s.textContent = l; d.append(b, s); w.append(d); });
  return w;
}
function docFaq(items) {
  const w = mk('div', 'dx-faq');
  items.forEach(([q, a]) => {
    const d = mk('details'), s = mk('summary'), body = mk('div'), qs = mk('span');
    qs.textContent = q; s.append(qs, svg('s-chev')); body.append(docInline(a)); d.append(s, body); w.append(d);
  });
  return w;
}
function DOCS() {
  const tabs = CONFIG.maxTabs, sources = Object.keys(GSRC).length;
  return [
    { id: 'overview', g: 'Get started', t: 'Welcome', icon: 's-bookopen',
      lede: 'District is a start page that works like a small browser inside your browser. These docs cover every part of it, from tabs and search to games, music and privacy.',
      body: () => [
        docStats([[tabs, 'tabs at once'], [sources, 'game sources'], ['0', 'accounts needed']]),
        docH2('Start here'),
        docCards([
          ['start', 'i-rocket', 'Getting started', 'What District is and where your data lives.'],
          ['games', 's-games', 'Games', 'Search the library, switch sources and share game links.'],
          ['music', 's-music', 'Music', 'Browse artists, keep a queue and pick a playback source.'],
          ['youtube', 's-youtube', 'YouTube', 'Trending, categories, search and a watch page.'],
          ['ai', 's-ai', 'AI', 'A chat assistant with modes, files and voice input.'],
          ['privacy', 's-shield', 'Privacy and cloaking', 'Incognito, tab disguises, the panic key and the proxy.']
        ]),
        docH2('Look something up'),
        docCards([
          ['keys', 'i-keyboard', 'Keyboard shortcuts', 'Every shortcut in one table.'],
          ['addr', 's-globe', 'district:// addresses', 'Each built-in page and its address.'],
          ['faq', 'i-life-buoy', 'Troubleshooting', 'Fixes for the most common problems.']
        ])
      ] },
    { id: 'start', g: 'Get started', t: 'Getting started', icon: 'i-rocket',
      lede: 'What District is, what comes with it, and where your data lives.',
      body: () => [
        docP('District is a start page that works like a small browser inside your browser: it has its own tabs, address bar, search, bookmarks and history, plus built-in apps that live at `district://` addresses instead of out on the open web.'),
        docH2('Built-in apps'),
        docTable(['App', 'Address', 'What it does'], [
          ['[[games|Games]]', docAddr('district://games'), 'A searchable library of games from ' + sources + ' different sources.'],
          ['[[music|Music]]', docAddr('district://music'), 'A streaming-style app for songs and artists.'],
          ['[[youtube|YouTube]]', docAddr('district://youtube'), 'Trending, categories, search, watch history and saved videos.'],
          ['[[ai|AI]]', docAddr('district://ai'), 'A chat assistant with several modes.']
        ]),
        docH2('Your data stays on this device'),
        docP('None of it needs an account. Your tabs, shortcuts, playlists, bookmarks, history and settings are all saved on this device, inside this browser’s own storage, so they’re still here the next time you open District here.'),
        docNote('That storage is local to this browser on this device. Opening District somewhere else starts fresh, unless you export your data first and import it there. See [[data|Your data]].'),
        docH2('Where to next'),
        docCards([
          ['toolbar', 's-layers', 'The toolbar', 'Navigation, bookmarks and the ⋮ menu.'],
          ['tabs', 'i-columns-2', 'Tabs and split view', 'Up to ' + tabs + ' tabs, or two pages side by side.'],
          ['address', 's-search', 'Address bar and search', 'One box for searching and visiting.']
        ])
      ] },
    { id: 'toolbar', g: 'Get started', t: 'The toolbar', icon: 's-layers',
      lede: 'Everything across the top of District, from Back and Forward to the ⋮ menu.',
      body: () => [
        docH2('Navigation'),
        docTable(['Control', 'What it does'], [
          ['**Back** and **Forward**', 'Move through the pages this tab has visited.'],
          ['**Reload**', 'Reloads the page. It’s grayed out on `district://` pages, since there’s nothing to reload.'],
          ['**Home**', 'Takes you back to the start page.'],
          ['**Address bar**', 'Doubles as a search box and carries its own Google/Bing engine picker. See [[address|Address bar and search]].']
        ]),
        docH2('Now-playing controls'),
        docP('When a song is playing on the Music page, small now-playing controls appear in the toolbar so you can pause or skip without switching tabs.'),
        docH2('Bookmark, cloak and full screen'),
        docTable(['Control', 'What it does'], [
          ['**Star**', 'Bookmarks the current page. It’s disabled on `district://` pages.'],
          ['**Cloak**', 'Opens a disguised copy of District in a new window. See [[privacy|Privacy and cloaking]].'],
          ['**Full screen**', 'Toggles full screen.'],
          ['**⋮ menu**', 'Opens the menu described below.']
        ]),
        docH2('The ⋮ menu'),
        docUL(['New Tab, Duplicate Tab, Reopen Closed Tab, Clear All Tabs', 'Extensions', 'History', 'Bookmarks Bar (show or hide it)', 'Copy Page Link', 'Full Screen', 'Settings', 'About'])
      ] },
    { id: 'tabs', g: 'Get started', t: 'Tabs and split view', icon: 'i-columns-2',
      lede: 'Keep up to ' + tabs + ' tabs open, or put any two pages side by side.',
      body: () => [
        docH2('Tabs'),
        docP('The tabs bar can hold up to ' + tabs + ' tabs at once. It can also be turned off entirely in Settings → Customize, so District behaves like a single page.'),
        docP('Right-click a tab for **Reload**, **Duplicate**, **Close**, or **Close other tabs**.'),
        docH2('Split view'),
        docP('Split view puts two tabs side by side.'),
        docSteps([
          'Click the **split icon** at the bottom of the sidebar.',
          'Pick another open tab for the right-hand side.',
          'Drag the bar between the two sides to resize them, from 20% to 80%. You can also focus the bar and use the arrow keys.'
        ]),
        docNote('The only thing split view won’t allow is two tabs showing the exact same `district://` page at once. It also needs a window at least 700 pixels wide.')
      ] },
    { id: 'address', g: 'Get started', t: 'Address bar and search', icon: 's-search',
      lede: 'One box for searching, visiting websites and opening `district://` pages.',
      body: () => [
        docH2('What you can type'),
        docP('Type a search term, a website address, or a `district://` address into the address bar and press Enter. The same box sits on the home page, and whatever you type there is mirrored into the address bar as you type it.'),
        docH2('Search engines'),
        docP('The little engine icon on the left of the address bar picks the search engine: Google (most results), DuckDuckGo (private, Bing-backed), Bing (Microsoft), Brave (independent index), Startpage (Google results, no tracking) or Ecosia (plants trees). The suggestions under the box come from the engine you picked. Results open like any other page, through the proxy, so they load right inside District. The **AI Mode** button at the right of the home page’s search bar sends your search straight to Google’s AI Mode instead.'),
        docCall('note', 'Clicking a result stays in the same tab. A link that wants a new window (`target="_blank"`) loads in place, and `Ctrl` or middle-click opens it in a new District tab instead. The address bar only knows about pages District itself navigates to, so it doesn’t follow clicks inside a proxied page. Rammerhead blocks pop-ups quietly instead of opening a tab.')
      ] },
    { id: 'shortcuts', g: 'Get started', t: 'Shortcuts and quick links', icon: 's-bookmark',
      lede: 'The tiles on the home page, the icons in the sidebar, and the quick links row under the search bar.',
      body: () => [
        docH2('Shortcuts'),
        docP('The row of tiles on the home page and the icons down the sidebar are both shortcut lists, and each can be reordered on its own.'),
        docSteps([
          'Click **Edit** (or the pencil) to enter edit mode.',
          'Drag a shortcut to a new spot, or focus it and use `Alt` plus an arrow key to move it.'
        ]),
        docP('Each list holds up to ' + CONFIG.maxShortcuts + ' shortcuts. **Reset Shortcuts** in Settings → Advanced puts both lists back to the defaults (Games, Music, YouTube, AI) without touching anything else.'),
        docH2('Quick links'),
        docP('Under the home page’s search bar sits the quick links row: Web Store, Extensions, Donations, Contact and Docs. It can be hidden with the **Quick Links Bar** toggle in Settings → Customize.'),
        docCall('note', 'Donations is a placeholder for now, and says so when you open it.')
      ] },
    { id: 'games', g: 'Apps', t: 'Games', icon: 's-games',
      lede: 'A searchable library of games, with a link for every one.',
      body: () => [
        docH2('Finding games'),
        docP('`district://games` pulls its library from **' + sources + ' different sources**. Search by name, filter by genre, or use the **Source** dropdown on the right of the search row to narrow things down to one source at a time. It shows how many games each source has.'),
        docP('The **Sort** menu orders the list A to Z, Z to A, by most sources, or shuffled, and the shuffle button next to it opens a random game. Continue Playing and Favorites get their own rows once you’ve played a few.'),
        docH2('Playing a game'),
        docP('The bar above a game has these controls:'),
        docTable(['Control', 'What it does'], [
          ['**Back**', 'Stops the game and returns to the games list. Pressing Esc or closing the game’s tab does the same.'],
          ['**Source**', 'Appears when a game is available from more than one source. Pick one to switch versions: the game reloads and its address updates to match.'],
          ['**Star**', 'Adds the game to your Favorites.'],
          ['**Reload**', 'Reloads the game.'],
          ['**Shield**', 'Lets the game keep its progress. See the note below.'],
          ['**Full screen**', 'Fills the screen with the game.'],
          ['**Copy link**', 'Copies the game’s `district://` address.'],
          ['**Cloaked window**', 'Opens the game in a cloaked window.']
        ]),
        docCall('warn', 'The shield toggle is off by default, so games normally run sandboxed. Turning it on lets a game keep its progress, in exchange for fuller access to this page’s storage.', 'About game saves'),
        docH2('Game links'),
        docP('Every game has its own address, such as `district://games/alpha/slope.html`, so a specific game can be bookmarked, shared, or typed straight into the address bar. The **Copy link** button in the player copies that address.'),
        docH2('Scratch Views'),
        docP('One of the sources is **Scratch Views**: about 1,400 Scratch games kept in a GitHub repository (`nineloavesstudios-hash/Scratch-Views-CDN`) and served from a CDN. District’s copy of the list is built in, so the games show up straight away. The game files themselves are big (10 to 20 MB each), so they are downloaded **through the proxy tunnel**, with a progress bar, and the cover pictures go through it too. If the first CDN doesn’t answer, District tries the next one.'),
        docCall('note', 'District also checks the repository in the background (at most every 6 hours) for games added after this copy was built. To refresh the built-in list itself, run `npm run games:scratch` on the server. Scratch games need to run with their own storage, so this source skips the extra sandbox the other sources get.'),
        docH2('Game libraries'),
        docP('Settings → Games can refresh every library, and clear your recently-played or favorites lists. The Experiments section in Settings has a short list of extra sources that are off by default and can be switched on individually.')
      ] },
    { id: 'music', g: 'Apps', t: 'Music', icon: 's-music',
      lede: 'A streaming-style app for songs and artists.',
      body: () => [
        docH2('Browsing'),
        docP('`district://music` looks and works like a modern streaming app: a featured hero, quick picks, mood tiles, artist pages and search, all built from iTunes’ catalog for songs and Deezer for artist pictures and each artist’s own top songs. Every lookup, cover picture and audio stream goes through the proxy, so nothing is fetched straight from those services by your browser.'),
        docP('An artist page shows **Popular**, **Albums**, **Singles & EPs** and **All songs**. Search returns up to 20 songs per query.'),
        docH2('Playback sources'),
        docTable(['Source', 'How it plays'], [
          ['**Piped** (default)', 'Streams the audio through the proxy.'],
          ['**YT Music (direct)**', 'Plays through YouTube’s own player, which loads straight from YouTube and is **not** proxied. It is only used if you pick it yourself.']
        ]),
        docP('The default can be changed in Settings → Music, or on the Music page.'),
        docCall('tip', 'Music keeps playing even if you close the Music tab. The toolbar’s now-playing controls stay live, and reopening Music drops you right back into the same queue.')
      ] },
    { id: 'youtube', g: 'Apps', t: 'YouTube', icon: 's-youtube',
      lede: 'Trending, category shelves, search, watch history and saved videos.',
      body: () => [
        docH2('Browsing'),
        docP('Trending reads YouTube’s real chart (through Piped, falling back to Invidious or a most-viewed-this-week search, all through the proxy), and the region it reads can be changed in Settings → YouTube.'),
        docP('Category shelves leave out live streams, upcoming premieres, Shorts, and (outside of Study Music) anything longer than two hours, so what you see is meant to actually be watchable.'),
        docH2('Watching'),
        docP('Videos are streamed by Piped through the proxy by default. You can switch a video to **YouTube (direct)**, YouTube’s own player, on the watch page or in Settings → YouTube. That player loads straight from YouTube and is not proxied.'),
        docP('The watch page also shows up-next suggestions, comments, and a description with clickable timestamps.')
      ] },
    { id: 'ai', g: 'Apps', t: 'AI', icon: 's-ai',
      lede: 'A chat assistant with several modes, file attachments and voice input.',
      body: () => [
        docH2('Modes and tools'),
        docP('`district://ai` has several modes to choose from in the composer:'),
        docUL(['Normal', 'Tutor', 'Explain simply', 'Concise', 'Code helper', 'Creative']),
        docP('The composer also has a **Quiz me** button, file attachments and voice input. Each reply shows response stats (model, token count and speed) underneath.'),
        docH2('Models'),
        docP('It can answer from three hosted providers (Groq, Cloudflare and NVIDIA, reached through the proxy) or from a small model running entirely on your own device through transformers.js. The on-device option is slower to start and smaller in scope, but it needs no server once it’s downloaded.'),
        docP('If you run your own District server and put a free API key for **Groq**, **Google Gemini** or **OpenRouter** in its `.env` file, those models show up under the **My Groq**, **My Gemini** and **My OpenRouter** tabs of the model picker and are chosen first. The key stays on the server.'),
        docH2('Chat history'),
        docP('Chats are saved on this device by default. Turning off **Save AI Chats** in Settings → AI keeps a conversation only for as long as the tab stays open.')
      ] },
    { id: 'settings', g: 'Customize and privacy', t: 'Settings', icon: 's-gear',
      lede: 'Where you change how District looks and behaves.',
      body: () => [
        docP('The search box at the top of the Settings sidebar filters every section at once, so typing part of a setting’s name is usually the fastest way to find it.'),
        docH2('Sections'),
        docTable(['Section', 'What’s in it'], [
          ['**Customize**', 'The look of District itself: the accent color, font, background, text size, corner roundness, the District name’s style, shortcut sizing, and toggles for the rotating tagline, the loading animation and more.'],
          ['**Privacy**', 'Incognito, Site Title, Text Cloaking, Cloak Method, Startup Cloak, the Panic Key and the proxy. See [[privacy|Privacy and cloaking]].'],
          ['**AI**', 'Whether chats are saved, plus the small on-device models that download once and then work offline.'],
          ['**Music**', 'The default playback source.'],
          ['**YouTube**', 'The trending region and the default video source.'],
          ['**Games**', 'Refresh the game libraries and clear your recently-played or favorites lists.'],
          ['**Experiments**', 'Extra game sources that are off by default.'],
          ['**History**', 'Recent pages, stored on this device only and capped at 200 entries.'],
          ['**Extensions**', 'Install built-in extras. See [[extensions|Extensions]].'],
          ['**Credits**', 'Who and what District is built from.'],
          ['**Advanced**', 'Device-wide actions such as export, import and reset. See [[data|Your data]].']
        ])
      ] },
    { id: 'privacy', g: 'Customize and privacy', t: 'Privacy and cloaking', icon: 's-shield',
      lede: 'Incognito, tab disguises, the panic key and the proxy.',
      body: () => [
        docH2('Incognito'),
        docP('Incognito stops new entries from being added to history or search suggestions while it’s on.'),
        docH2('Disguising the tab'),
        docP('**Site Title** changes what the browser tab itself is titled (Classroom, Google Docs or Google Drive).'),
        docP('**Text Cloaking** swaps letters on District’s own screens for look-alike characters, with a slider for how many.'),
        docCall('note', 'Text Cloaking can’t reach inside a page loaded in a frame.'),
        docH2('Cloaking the window'),
        docP('The **Cloak** button opens District inside a blank new window and switches this tab over to a safe page. Whether that new window is a plain pop-up or a `blob:` URL is set by **Cloak Method** in Settings → Privacy.'),
        docP('**Startup Cloak** does the same thing automatically on your first click or key press after the page loads.'),
        docH2('Panic key'),
        docP('The Panic Key sets a keyboard shortcut (you choose it) that instantly jumps to a safe page. It’s useful if someone walks up while District is open.'),
        docCall('note', 'The Panic Key works while focus is on District itself, not inside a page loaded in a frame.'),
        docH2('Proxy'),
        docP('**Use Proxy for Sites** sends anything you open or type, Google and Bing searches included, through a proxy so more sites can load inside the frame. **Proxy Engine** picks which one:'),
        docTable(['Engine', 'Good to know'], [
          ['**Scramjet** (Automatic)', 'The newest engine and the best choice for modern sites. Needs the District server.'],
          ['**Ultraviolet (older)**', 'Its makers have retired it in favor of Scramjet, so it is slower and struggles with heavy sites. It is kept for the few pages that still prefer it. If a page fails in it, the error screen has a **Try Scramjet** button.'],
          ['**Rammerhead**', 'A different design that works on some sites the others can’t. It needs the District server **and two open ports on the same address** (8080 and 8081). On hosts that give every port its own web address, such as Codespaces, Replit, Render, Railway and Fly, it is switched off and says why. Set `RAMMERHEAD_FORCE=1` to try anyway.']
        ]),
        docP('District’s own requests (music and video lookups, cover pictures, search suggestions and the hosted AI models) always go through the same tunnel, whichever engine you pick. Links in District’s own pages open in a new District tab through the proxy too.'),
        docP('If a page fails, the error screen offers **Try again**, **Open without proxy**, **Open in a new tab**, **Home**, and a one-click link to turn the proxy off.')
      ] },
    { id: 'extensions', g: 'Customize and privacy', t: 'Extensions', icon: 's-puzzle',
      lede: 'Built-in extras, Chrome extensions, custom styles, and scripts that run inside the sites you open.',
      body: () => [
        docP('Everything about extensions lives on its own page, `district://extensions`, which is also in the quick links row under the home page’s search bar. It has four tabs: **Discover** (search the Chrome Web Store), **Installed**, **Built-in and styles**, and **Site add-ons**. Anything you switch on appears in the ⋮ menu, where it can be turned off again without uninstalling it.'),
        docH2('Built-in extensions'),
        docTable(['Extension', 'What it does'], EXT_CATALOG.map(x => ['**' + x.name + '**', x.desc])),
        docH2('Browser extensions'),
        docP('On the **Discover** tab, search for a Chrome extension by name and press **Add**. District looks the search up through the proxy, so it can take a moment. If the live search doesn’t answer, the popular picks that match still show, and you can paste an extension’s link or ID on the **Installed** tab. That tab also takes a `.crx` or `.zip` file. Installed extensions show up in the ⋮ menu, where the **Open** button shows an extension’s popup. They are run by Sapphire, which copies the parts of Chrome’s extension system that extensions use most: content scripts, background workers, storage, messaging, popups and options pages.'),
        docCall('warn', 'An extension can read and change every page it runs on. Only install ones you trust.'),
        docCall('note', 'Extensions only work on pages opened with Scramjet. After the first install, open pages in a new tab to use them. Extensions that need things District doesn’t have, like a side panel, won’t fully work. Downloads from the Chrome Web Store go through the proxy.'),
        docH2('Site add-ons'),
        docP('On the **Site add-ons** tab you can add a script or a style that runs inside the websites you open. Paste it, pick a file, or load it from a link. A script can be a normal userscript with a `// ==UserScript==` header, and `@match` lines decide which sites it runs on. You can also type the sites yourself, using `*` as a wildcard.'),
        docCall('warn', 'An add-on can read and change every page it runs on. Only add code you trust.'),
        docCall('note', 'Add-ons run on pages opened with Scramjet or Ultraviolet. They can’t reach pages opened with Rammerhead, and they run once the page has finished loading. They are small scripts and styles, not Chrome extensions. For those, use the **Discover** tab above.')
      ] },
    { id: 'data', g: 'Customize and privacy', t: 'Your data', icon: 's-folder',
      lede: 'Where District keeps things, and how to back up, move or clear them.',
      body: () => [
        docCall('note', 'Everything District stores lives in this browser’s local storage. District itself doesn’t upload any of it anywhere.'),
        docH2('Advanced actions'),
        docP('Settings → Advanced is where the bigger, device-wide actions live.'),
        docTable(['Action', 'What it does'], [
          ['**Reset All Settings**', 'Also clears shortcuts, bookmarks and history.'],
          ['**Clear All Tabs**', 'Closes every open tab.'],
          ['**Export Data**', 'Downloads everything District has stored as one file.'],
          ['**Import Data**', 'Restores from that file and reloads the page.'],
          ['**Reset Shortcuts**', 'Puts the shortcut lists back to the defaults.'],
          ['**Clear Bookmarks**', 'Removes your bookmarks.'],
          ['**Clear AI Chats**', 'Removes your saved AI chats.']
        ]),
        docCall('tip', 'Export your data before a reset if you might want it back, or before moving to another browser or device.')
      ] },
    { id: 'keys', g: 'Reference', t: 'Keyboard shortcuts', icon: 'i-keyboard',
      lede: 'Every keyboard shortcut in one place.',
      body: () => [
        docH2('Tabs and navigation'),
        docTable(['Shortcut', 'What it does'], [
          [docKeys('/ | Ctrl+K'), 'Focus the address bar'],
          [docKeys('Alt+T'), 'New tab'],
          [docKeys('Alt+W'), 'Close the current tab'],
          [docKeys('Alt+Shift+T'), 'Reopen the last closed tab'],
          [docKeys('Alt+←'), 'Back'],
          [docKeys('Alt+→'), 'Forward']
        ]),
        docH2('Pages and tools'),
        docTable(['Shortcut', 'What it does'], [
          [docKeys('Ctrl+F'), 'Find in page (on District’s own pages)'],
          [docKeys('Esc'), 'Close a menu, leave a game, or stop inspecting'],
          [docKeys('Space'), 'Play or pause, on the Music page'],
          [docKeys('Alt+Arrow keys'), 'Reorder a shortcut while editing'],
          [docKeys('F12 | Ctrl+Shift+I'), 'Open developer tools']
        ])
      ] },
    { id: 'addr', g: 'Reference', t: 'district:// addresses', icon: 's-globe',
      lede: 'Every built-in page has an address you can type, share or use as a shortcut.',
      body: () => [
        docP('Type any of these into the address bar. The address of a page is also what the **Copy Page Link** command copies.'),
        docTable(['Address', 'Opens'], [
          [docAddr('district://settings'), 'Settings'],
          [docAddr('district://about'), 'About District'],
          [docAddr('district://ai'), 'AI chat'],
          [docAddr('district://games'), 'Games library'],
          [docAddr('district://games/<source>/<slug>'), 'A specific game'],
          [docAddr('district://music'), 'Music'],
          [docAddr('district://youtube'), 'YouTube'],
          [docAddr('district://docs'), 'These docs'],
          [docAddr('district://contact'), 'Contact'],
          [docAddr('district://webstore'), 'Web Store'],
          [docAddr('district://extensions'), 'Extensions'],
          [docAddr('district://donations'), 'Donations (not open yet)']
        ])
      ] },
    { id: 'webstore', g: 'Customize and privacy', t: 'Web Store', icon: 'i-store',
      lede: 'Themes, skins, extensions and add-ons published by the District team.',
      body: () => [
        docP('`district://webstore` is a small store run by the people who run your District server. Browse by category (Extensions, Themes, Skins, Add-ons and More), search, open an item to read about it, and press **Install**.'),
        docTable(['Kind', 'What installing does'], [
          ['**Theme**', 'Changes District’s colors. One theme is on at a time, and it sits on top of the color settings. Remove it to go back.'],
          ['**Skin**', 'Adds extra CSS that restyles District’s own screens. It can’t touch other websites.'],
          ['**Extension**', 'Installs a real Chrome extension, the same way as on the Extensions page.'],
          ['**Add-on**', 'Adds a script or style that runs inside the websites you open. It also shows up on the Site add-ons tab.'],
          ['**More**', 'A plain file that downloads to your computer.']
        ]),
        docP('Installed items are remembered on this device. If staff publish a newer version, the card shows **Update**.'),
        docH2('For staff'),
        docP('Only staff can add, change or remove things. Staff accounts are made on the computer that runs the server:'),
        docSteps([
          'Run `npm run staff -- add yourname` and type a password of at least 12 characters.',
          'Open the Web Store, press **Staff**, and sign in. Sessions end after 2 hours.',
          'Press **New item**, pick what kind it is, fill in the details and press **Publish**. Extensions and downloads need a file; themes, skins and add-ons are typed or loaded in.'
        ]),
        docP('The server checks everything again. Themes can only change plain colors. Skins can’t use `@import` or outside links, and add-ons are limited to 200 KB. Extension files must be real `.crx` or `.zip` files, up to 40 MB. Downloads are always sent as attachments.'),
        docCall('warn', 'Everything staff publish is trusted by the people who install it, and extensions and add-ons can read the pages they run on. Publish only things you have checked. Pages opened through the proxy share District’s address, so keep staff sessions short and sign out when you’re done. Hosting District’s proxy on a separate domain is the strongest fix.'),
        docCall('note', 'Staff passwords are kept scrambled in `data/staff.json`, and uploads live in `data/store`. Neither is ever committed to git. Back that folder up if you care about what’s in it.')
      ] },
    { id: 'faq', g: 'Reference', t: 'Troubleshooting', icon: 'i-life-buoy',
      lede: 'Fixes for the most common problems.',
      body: () => [
        docFaq([
          ['A video or song won’t play', 'Switch the source (Piped or YouTube (direct) for video, Piped or YT Music (direct) for audio) from the watch page, the Music player, or Settings. If everything fails, check that the District server is running.'],
          ['A site won’t load through the proxy', 'Try another **Proxy Engine** in Settings → Privacy (Scramjet, Ultraviolet or Rammerhead). If none of them work, use **Open without proxy** on the error screen, or turn **Use Proxy for Sites** off.'],
          ['Music, videos or sites say they need the server', 'Everything that goes through a proxy, plus the AI keys, comes from the District server. Start it with `npm start`, then open the address it prints.'],
          ['The games library looks smaller than it should', 'A few sources are read straight from GitHub, which can briefly rate-limit requests. **Refresh Game Libraries** in Settings → Games after a minute usually brings the rest back.'],
          ['My shortcuts changed order on their own', 'A one-time update to District’s defaults re-sorted lists that were still in the old default order. A custom order you’d already made is left alone.']
        ])
      ] }
  ];
}
function buildDocs() {
  const pages = DOCS(), byId = new Map(pages.map(p => [p.id, p])), groups = [...new Set(pages.map(p => p.g))];
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
  let cur = null, tocItems = [], lockUntil = 0, raf = 0, hits = [], active = -1;

  /* build every page once, so search can read all of them */
  pages.forEach(p => {
    p.root = mk('div', 'doc-body'); p.root.append(...p.body());
    p.text = [...p.root.querySelectorAll('h2,h3,p,li,td,th,summary,.dx-faq details>div,.dx-cd,.dx-card>b,.dx-stats>div')].map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim(); p.low = p.text.toLowerCase();
    p.heads = [...p.root.querySelectorAll('h2,h3')].map(h => h.textContent.toLowerCase());
  });

  /* sidebar */
  groups.forEach(g => {
    const sec = mk('div', 'dx-grp'), lab = mk('div', 'dx-gl'); lab.textContent = g; sec.append(lab);
    pages.filter(p => p.g === g).forEach(p => {
      const b = mk('button', 'dx-link'), sp = mk('span'); b.type = 'button'; sp.textContent = p.t; b.append(svg(p.icon), sp);
      b.addEventListener('click', () => go(p.id)); p.link = b; sec.append(b);
    });
    el.docLinks.append(sec);
  });
  el.docMenu.replaceChildren(svg('i-list'));

  /* navigation */
  function go(id, find) {
    const p = byId.get(id); if (!p) return;
    cur = p; clearSearch();
    pages.forEach(x => { if (x === p) x.link.setAttribute('aria-current', 'page'); else x.link.removeAttribute('aria-current'); });
    const home = mk('button'), sep = svg('i-chevron-right'), grp = mk('span'), here = mk('span');
    home.type = 'button'; home.textContent = 'Docs'; home.addEventListener('click', () => go('overview'));
    grp.textContent = p.g; here.textContent = p.t; here.setAttribute('aria-current', 'page');
    el.docCrumbs.replaceChildren(...(p.id === 'overview' ? [home] : [home, sep, grp, svg('i-chevron-right'), here]));
    el.docTitle.textContent = p.t; el.docLede.replaceChildren(docInline(p.lede));
    el.docInner.replaceChildren(p.root);
    el.docInner.querySelectorAll('details[open]').forEach(d => { d.open = false; });
    pager(p); toc(p);
    el.docArticle.style.animation = 'none'; void el.docArticle.offsetWidth; el.docArticle.style.animation = '';
    el.docMain.scrollTop = 0; lockUntil = 0; spy();
    el.docNav.classList.remove('open'); el.docMenu.setAttribute('aria-expanded', 'false');
    if (find && find.length) requestAnimationFrame(() => reveal(p, find));
  }
  docGo = go;
  function pager(p) {
    const i = pages.indexOf(p);
    const mkPg = (q, dir) => {
      const b = mk('button', 'dx-pg ' + dir), s = mk('small'), t = mk('b'), tt = mk('span');
      b.type = 'button'; s.textContent = dir === 'prev' ? 'Previous' : 'Next'; tt.textContent = q.t;
      t.append(...(dir === 'prev' ? [svg('i-arrow-left'), tt] : [tt, svg('i-arrow-right')])); b.append(s, t);
      b.addEventListener('click', () => go(q.id)); return b;
    };
    el.docPager.replaceChildren(...[pages[i - 1] && mkPg(pages[i - 1], 'prev'), pages[i + 1] && mkPg(pages[i + 1], 'next')].filter(Boolean));
  }
  function toc(p) {
    const hs = [...p.root.querySelectorAll('h2,h3')]; tocItems = [];
    el.docToc.hidden = hs.length < 3;
    if (el.docToc.hidden) { el.docToc.replaceChildren(); return; }
    const h4 = mk('h4'); h4.textContent = 'On this page';
    el.docToc.replaceChildren(h4, ...hs.map(h => {
      const b = mk('button', h.tagName === 'H3' ? 'h3' : ''); b.type = 'button'; b.textContent = h.textContent;
      b.addEventListener('click', () => {
        lockUntil = Date.now() + 700; tocItems.forEach(x => x.b.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true');
        h.scrollIntoView({ behavior: calm(), block: 'start' });
      });
      tocItems.push({ h, b }); return b;
    }));
    tocItems[0].b.setAttribute('aria-current', 'true');
  }
  function spy() {
    if (Date.now() < lockUntil || !tocItems.length || !el.docMain.clientHeight) return;
    const m = el.docMain, line = m.getBoundingClientRect().top + 100; let on = tocItems[0];
    tocItems.forEach(x => { if (x.h.getBoundingClientRect().top <= line) on = x; });
    if (m.scrollTop + m.clientHeight >= m.scrollHeight - 4) on = tocItems[tocItems.length - 1];
    tocItems.forEach(x => { if (x === on) x.b.setAttribute('aria-current', 'true'); else x.b.removeAttribute('aria-current'); });
  }
  el.docMain.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); });
  if (window.ResizeObserver) new ResizeObserver(() => spy()).observe(el.docMain);

  /* search */
  function marked(text, terms) {
    const f = document.createDocumentFragment();
    if (!terms.length) { f.append(text); return f; }
    text.split(new RegExp('(' + terms.map(docEsc).join('|') + ')', 'gi')).forEach((part, i) => {
      if (i % 2) { const m = mk('mark'); m.textContent = part; f.append(m); } else if (part) f.append(part);
    });
    return f;
  }
  function snippet(p, terms) {
    let at = -1;
    terms.forEach(t => { const i = p.low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at < 0) return p.lede.replace(/`/g, '');
    let from = Math.max(0, at - 40);
    if (from) { const sp = p.text.indexOf(' ', from); if (sp >= 0 && sp < at) from = sp + 1; }
    return (from ? '…' : '') + p.text.slice(from, at + 100).trim() + (at + 100 < p.text.length ? '…' : '');
  }
  function find(q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = pages.map(p => {
      const tl = p.t.toLowerCase(), ll = p.lede.toLowerCase(); let score = 0;
      for (const t of terms) {
        const s = (tl.includes(t) ? 10 : 0) + (p.heads.some(h => h.includes(t)) ? 5 : 0) + (ll.includes(t) ? 3 : 0) + (p.low.includes(t) ? 1 : 0);
        if (!s) return null; score += s;
      }
      return { p, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 8);
    return { terms, out };
  }
  function setActive(i) {
    active = i;
    [...el.docResults.children].forEach((c, j) => { c.setAttribute('aria-selected', j === i); if (j === i) { c.scrollIntoView({ block: 'nearest' }); el.docFilter.setAttribute('aria-activedescendant', c.id); } });
    if (i < 0) el.docFilter.removeAttribute('aria-activedescendant');
  }
  function clearSearch() {
    el.docFilter.value = ''; el.docClear.hidden = true; el.docResults.hidden = true; el.docLinks.hidden = false; hits = []; active = -1;
    el.docFilter.setAttribute('aria-expanded', 'false'); el.docFilter.removeAttribute('aria-activedescendant');
  }
  function onInput() {
    const q = el.docFilter.value.trim(); el.docClear.hidden = !el.docFilter.value;
    if (!q) { clearSearch(); return; }
    const { terms, out } = find(q); hits = out.map(x => x.p);
    el.docLinks.hidden = true; el.docResults.hidden = false; el.docFilter.setAttribute('aria-expanded', 'true');
    el.docNav.classList.add('open'); el.docMenu.setAttribute('aria-expanded', 'true');
    if (!out.length) {
      const n = mk('div', 'dx-none'), t = mk('b'), s = mk('span');
      t.textContent = 'No results for “' + q + '”'; s.textContent = 'Try a shorter word, or browse the pages instead.';
      n.append(svg('i-search'), t, s); el.docResults.replaceChildren(n); active = -1; return;
    }
    el.docResults.replaceChildren(...out.map(({ p }, i) => {
      const b = mk('button', 'dx-res'), top = mk('span', 'dx-rt'), tt = mk('span', 'dx-rn'), g = mk('span', 'dx-rg'), sn = mk('span', 'dx-rs');
      b.type = 'button'; b.id = 'dx-res-' + i; b.setAttribute('role', 'option'); b.tabIndex = -1;
      tt.append(marked(p.t, terms)); g.textContent = p.g; sn.append(marked(snippet(p, terms), terms)); top.append(svg(p.icon), tt); b.append(top, g, sn);
      b.addEventListener('click', () => go(p.id, terms)); b.addEventListener('mousemove', () => { if (active !== i) setActive(i); });
      return b;
    }));
    setActive(0);
  }
  function reveal(p, terms) {
    const sel = 'h2,h3,p,li,td,summary,.dx-faq details>div,.dx-cd,.dx-card>b';
    const hit = [...p.root.querySelectorAll(sel)].find(n => terms.some(t => n.textContent.toLowerCase().includes(t)));
    if (!hit) return;
    const d = hit.closest('details'); if (d) d.open = true;
    hit.scrollIntoView({ behavior: calm(), block: 'center' });
    hit.classList.remove('dx-hit'); void hit.offsetWidth; hit.classList.add('dx-hit');
    setTimeout(() => hit.classList.remove('dx-hit'), 1800);
  }
  el.docFilter.addEventListener('input', onInput);
  el.docFilter.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!hits.length) return; e.preventDefault();
      setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      if (hits.length) { e.preventDefault(); const t = el.docFilter.value.trim().toLowerCase().split(/\s+/).filter(Boolean); go(hits[Math.max(active, 0)].id, t); }
    } else if (e.key === 'Escape' && el.docFilter.value) { e.stopPropagation(); clearSearch(); }
  });
  el.docClear.addEventListener('click', () => { clearSearch(); el.docFilter.focus(); });
  el.docMenu.addEventListener('click', () => { const on = el.docNav.classList.toggle('open'); el.docMenu.setAttribute('aria-expanded', on); });
  el.docContact.addEventListener('click', () => openInternal(CONTACT_URL));

  go('overview');
}
