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
  list.forEach(([n, l]) => { const d = mk('div'), b = mk('b'), s = mk('span'); b.textContent = n; if (l === 'game sources') b.dataset.gsrc = '1'; s.textContent = l; d.append(b, s); w.append(d); });
  return w;
}
/* the game-source count is only final once the server has said whether console games are installed */
function docRefreshStats() { const n = String(Object.keys(GSRC).length); document.querySelectorAll('[data-gsrc]').forEach(b => { b.textContent = n; }); }
function docFaq(items) {
  const w = mk('div', 'dx-faq');
  items.forEach(([q, a]) => {
    const d = mk('details'), s = mk('summary'), body = mk('div'), qs = mk('span');
    qs.textContent = q; s.append(qs, svg('s-chev')); body.append(docInline(a)); d.append(s, body); w.append(d);
  });
  return w;
}
function DOCS() {
  const tabs = CONFIG.maxTabs, sources = Object.keys(GSRC).length;   // only the stat card below shows it, and docRefreshStats() keeps that one right
  return [
    { id: 'overview', g: 'Get started', t: 'Welcome', icon: 's-bookopen',
      lede: 'District is a start page that works like a small browser inside your browser. These docs cover every part of it, from tabs and search to games, music and privacy.',
      body: () => [
        docStats([[tabs, 'tabs at once'], [sources, 'game sources'], ['0', 'accounts to browse']]),
        docH2('Start here'),
        docCards([
          ['start', 'i-rocket', 'Getting started', 'What District is and where your data lives.'],
          ['games', 's-games', 'Games', 'Search the library, switch sources and share game links.'],
          ['music', 's-music', 'Music', 'Browse artists, keep a queue and pick a playback source.'],
          ['youtube', 's-youtube', 'YouTube', 'Trending, categories, search and a watch page.'],
          ['ai', 's-ai', 'AI', 'A chat assistant with modes, files, pictures and voice input.'],
          ['soundboard', 'i-audio-lines', 'Soundboard', 'A board of pads that play on a tap, with your own clips too.'],
          ['extensions', 's-puzzle', 'Extensions', 'Chrome extensions, built-in extras and scripts for the sites you open.'],
          ['playables', 'i-gamepad-2', 'District Games', 'Thirty-three mini-games that run inside District.'],
          ['privacy', 's-shield', 'Privacy and cloaking', 'Incognito, tab disguises, the panic key and the proxy.'],
          ['adblock', 's-shield', 'Ad blocker', 'Blocks ads and trackers, and what to do if a game gets stuck.'],
          ['identity', 'i-user-round', 'Browser identity', 'Show sites a phone or TV layout, and keep WebRTC from giving away your address.'],
          ['perf', 'i-gauge', 'Performance mode', 'Fewer animations and timers for a slow computer, switched on by itself when needed.'],
          ['palette', 'i-command', 'Command palette', 'Press Ctrl+K to jump to any tab, page, setting, game or action.']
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
          ['[[games|Games]]', docAddr('district://games'), 'A searchable library of games from over twenty different sources.'],
          ['[[music|Music]]', docAddr('district://music'), 'A streaming-style app for songs and artists.'],
          ['[[youtube|YouTube]]', docAddr('district://youtube'), 'Trending, categories, search, watch history and saved videos.'],
          ['[[ai|AI]]', docAddr('district://ai'), 'A chat assistant with several modes.'],
          ['[[soundboard|Soundboard]]', docAddr('district://soundboard'), 'A board of pads that play a sound when you tap them.'],
          ['[[extensions|Extensions]]', docAddr('district://extensions'), 'Chrome extensions, built-in extras and scripts for the sites you open.'],
          ['[[contact|Contact]]', docAddr('district://contact'), 'How to reach the team, and the quick answers.'],
          ['[[overview|Docs]]', docAddr('district://docs'), 'These pages.']
        ]),
        docH2('Your data stays on this device'),
        docP('None of it needs an account. Your tabs, shortcuts, playlists, bookmarks, history and settings are all saved on this device, inside this browser’s own storage, so they’re still here the next time you open District here. There are two exceptions. The ad blocker’s switch and “let these through” list are sent to the District server, which holds them in memory only (not on disk) so it can apply them. And where the home page shows a user count, this browser adds one to it the first time, without sending anything about you.'),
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
          ['**Address bar**', 'Doubles as a search box, with a picker for six search engines on its left, and a microphone for voice search. See [[address|Address bar and search]].']
        ]),
        docH2('Now-playing controls'),
        docP('When a song is playing on the Music page, small now-playing controls appear in the toolbar so you can pause or skip without switching tabs.'),
        docH2('Extension buttons'),
        docP('Browser extensions you install put their own buttons on the toolbar, next to the star, just like in Chrome. A button shows the extension’s icon and, when the extension sets one, a small badge. Click it to open the extension’s popup. Right-click it for **Options**, **Unpin**, **Reload**, **Turn off** and **Remove**. The puzzle-piece button lists every installed extension, so you can pin or unpin each one. See [[extensions|Extensions]].'),
        docH2('Bookmark, cloak and full screen'),
        docTable(['Control', 'What it does'], [
          ['**Star**', 'Bookmarks the current page. It’s disabled on `district://` pages.'],
          ['**Cloak**', 'Opens a disguised copy of District in a new window. See [[privacy|Privacy and cloaking]].'],
          ['**Full screen**', 'Toggles full screen.'],
          ['**⋮ menu**', 'Opens the menu described below.']
        ]),
        docH2('The ⋮ menu'),
        docUL(['New Tab, Duplicate Tab, Reopen Closed Tab, Clear All Tabs', 'Extensions', 'History', 'Bookmarks Bar (show or hide it)', 'Copy Page Link', 'Full Screen', 'Settings', 'About']),
        docH2('Make the toolbar your own'),
        docP('**Settings → Toolbar** has three cards:'),
        docTable(['Card', 'What it does'], [
          ['**Buttons that are already there**', 'Switch off the ones you never use. Back, Forward and the ⋮ menu always stay.'],
          ['**More buttons you can add**', 'Ready-made extras that start off: New Tab, Duplicate Tab, Reopen Closed Tab, Copy Link, Page Zoom, Dark Page, Panic Button and a button for each District page.'],
          ['**Your own buttons**', 'Make a button that opens a website, opens a District page, or runs a short script. Pick an icon, name it, then reorder it with Up and Down.']
        ]),
        docCall('warn', 'A script button runs on District’s own page, so it can read everything District stores. Only paste scripts you wrote or fully trust.'),
        docCall('tip', '**Start Over** at the bottom of that section brings back every built-in button and removes the extras and your own buttons.')
      ] },
    { id: 'tabs', g: 'Get started', t: 'Tabs and split view', icon: 'i-columns-2',
      lede: 'Keep up to ' + tabs + ' tabs open, or put any two pages side by side.',
      body: () => [
        docH2('Tabs'),
        docP('The tabs bar can hold up to ' + tabs + ' tabs at once. It can also be turned off entirely in Settings → Customize, so District behaves like a single page.'),
        docP('Right-click a tab for **Reload**, **Duplicate**, **Close**, or **Close other tabs**.'),
        docP('The address bar, the tab’s name and its icon follow the page. Click a link, follow a redirect, or let a site move you along, and they change to the new address. Back and Forward step through the pages you really visited.'),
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
        docH2('Search by voice'),
        docP('The **microphone** button on the right of a search bar listens to you and fills the box with what you say. On the address bar, the home page search, Music and YouTube it then searches by itself when you stop talking. Press it again to stop early. The same button is on the Games, Docs, Extensions, Soundboard and Settings search boxes (which just filter as you speak) and in the AI chat (which adds your words to the message and leaves it for you to send).'),
        docCall('note', 'Voice uses your browser’s own speech recognition. In Chrome, the sound is sent to Google’s speech service, and that does not go through District’s tunnel. The first press asks your browser for microphone access. If the button is missing, your browser has no speech recognition. You can hide the buttons in **Settings → Customize → AI button and voice**.'),
        docH2('Search engines'),
        docP('The little engine icon on the left of the address bar picks the search engine: Google (most results), DuckDuckGo (private, Bing-backed), Bing (Microsoft), Brave (independent index), Startpage (Google results, no tracking) or Ecosia (plants trees). The suggestions under the box come from the engine you picked. Results open like any other page, through the proxy, so they load right inside District. The **AI** button at the right of the home page’s search bar opens the AI of the engine you picked: Google AI Mode, Bing Copilot, Duck.ai, Ask Brave, Vanish (Startpage) or Ecosia AI. Its name changes with the engine. **Settings → Customize → AI Button Opens** can point it at one engine, at District’s own AI page, or at an address of your own, where `{q}` stands for your search words.'),
        docCall('note', 'Each engine decides what its AI page does with your search words. Some open with your question already filled in, others open an empty chat. Startpage and Ecosia don’t publish an AI address that takes a question.'),
        docCall('note', 'Clicking a result stays in the same tab. A link that wants a new window (`target="_blank"`) loads in place, and `Ctrl` or middle-click opens it in a new District tab instead. The address bar changes to match each page as you click through it.')
      ] },
    { id: 'palette', g: 'Get started', t: 'Command palette', icon: 'i-command',
      lede: 'One box, opened with Ctrl+K, that jumps to anything in District.',
      body: () => [
        docH2('How it works'),
        docP('Press `Ctrl+K` (or `Cmd+K` on a Mac) anywhere in District and start typing. The list narrows as you type. Use the **up and down arrows** to pick a row, **Enter** to open it, and **Esc** to close the box. Clicking a row works too.'),
        docH2('What it finds'),
        docTable(['Label', 'What it is'], [
          ['**Tab**', 'One of your open tabs. Choose it to switch to it. With nothing typed, the open tabs are listed first.'],
          ['**Page**', 'Games, Music, YouTube, AI, Docs, Contact, Extensions, Soundboard and About.'],
          ['**Setting**', 'Each section of Settings, so `privacy` or `skins` takes you straight there.'],
          ['**Action**', 'New tab, close or reopen a tab, split view, full screen, the ad blocker, performance mode, quick exit and running the checks.'],
          ['**Skin**', 'Change the browser layout without opening Settings.'],
          ['**Music**', 'Pause, play, next and previous, shown while a song is queued.'],
          ['**Bookmark**, **History**', 'Anything you saved, and pages you opened recently, once you type two letters.'],
          ['**Game**', 'A game from your game libraries. It opens on the Games page.']
        ]),
        docP('Anything that matches nothing can still be used: the last row searches for it (or opens it, if it looks like a web address), the same as the address bar would. Pressing `/` jumps straight to the address bar.'),
        docCall('note', 'The palette only looks at things already on your device: your tabs, bookmarks, history and the game lists District loaded. What you type in it is not stored and is not sent anywhere until you choose the search row.')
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
        docP('Under the home page’s search bar sits the quick links row: Extensions, Soundboard, Settings, Contact and Docs. It can be hidden with the **Quick Links Bar** toggle in Settings → Customize.'),
      ] },
    { id: 'games', g: 'Apps', t: 'Games', icon: 's-games',
      lede: 'A searchable library of games, with a link for every one.',
      body: () => [
        docP('Next to the search bar on the Games page there is a small square button. Hover over it to see what it does and click it to switch the page between **Web games** (the big library below) and **District Games** (small games that run inside District itself, see [[playables|District Games]]).'),
        docH2('Finding games'),
        docP('`district://games` pulls its library from **over twenty different sources**. Search by name, filter by genre, or use the **Source** dropdown on the right of the search row to narrow things down to one source at a time. It shows how many games each source has.'),
        docP('The list is **shuffled every time you open the page**, so you always see something different first. The **Sort** menu can also order it A to Z, Z to A or by most sources, and the shuffle button next to it opens a random game. When a source is picked in the Source menu, clicking a game opens **that source’s** copy of it. Continue Playing and Favorites get their own rows once you’ve played a few.'),
        docH2('Playing a game'),
        docP('The bar above a game has these controls:'),
        docTable(['Control', 'What it does'], [
          ['**Back**', 'Stops the game and returns to the games list. Pressing Esc or closing the game’s tab does the same.'],
          ['**Source**', 'Appears when a game is available from more than one source. Pick one to switch versions: the game reloads and its address updates to match.'],
          ['**Globe**', 'Appears for games that load straight from another site. If a game stays blank, press it to load the game through the proxy instead.'],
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
        docP('One of the sources is **Scratch Views**: about 1,400 Scratch games kept in a GitHub repository (`f1okc/Scratch-Views-CDN`) and served from a CDN. District’s copy of the list is built in, so the games show up straight away. The game files themselves are big (10 to 20 MB each), so they are downloaded **through the proxy tunnel**, with a progress bar, and the cover pictures go through it too. If the first CDN doesn’t answer, District tries the next one.'),
        docCall('note', 'District also checks the repository in the background (at most every 6 hours) for games added after this copy was built. Scratch games need to run with their own storage, so this source skips the extra sandbox the other sources get.'),
        docH2('Mirror'),
        docP('**Mirror** is a source built from three public lists of browser ports and unofficial PC ports: the Ultimate Catalog of Web Game Ports, the Browser Games Directory and Awesome Unofficial PC Ports. District reads those lists through the tunnel when the Games page opens and adds around 790 entries. Adult titles are left out. Mirror games **play inside the Games page**, loaded through the proxy, so you stay in the same tab. When a game also comes from other sources, Mirror is listed last in its Source menu.'),
        docCall('warn', 'District doesn’t host any of these games. They are other people’s projects: many are unofficial fan ports of commercial games, some need game files that you have to bring, and sites come and go. The PC ports entries open a project page where you download the port. They are not games you can play in the tab.', 'About Mirror'),
        docH2('Internet Archive'),
        docP('**Internet Archive** adds more than 3,000 classic DOS, Windows 3.x and arcade games from the Archive’s own free Software Library and Internet Arcade. Each one plays in the Archive’s in-browser emulator, so it can be slow on older computers. Use the keyboard to play and press Esc to let go of the mouse.'),
        docH2('Console games'),
        docP('The **Homebrew Consoles** source holds about 430 free games for old machines: NES, SNES, Game Boy and Game Boy Color, Game Boy Advance, Genesis, Master System, Atari 2600, Commodore 64 and ZX Spectrum, all made by fans and small studios. It also has **Freedoom**, two complete free first-person shooters in the style of Doom. The games come from the open retrobrews collection on GitHub (and Freedoom’s own release) and play in the browser with the EmulatorJS emulator. Press the **Play** button inside the game to start it, which also lets the sound begin. Keys, a gamepad and a touch screen all work, and the small menu bar under the game has save states and the controls. ZX Spectrum games load from a virtual tape, so give them about twenty seconds.'),
        docP('You can also add a console game file of your own (`.nes`, `.smc`, `.sfc`, `.gb`, `.gbc`, `.gba`, `.md`, `.gen`, `.smd`, `.sms`, `.gg`, `.a26`, `.d64`, `.prg`, `.tap`, `.tzx`, `.z80`, `.wad` and a few more) in **Settings → Games**, the same way as an `.html` file. It stays in this browser and is never sent to the server.'),
        docCall('note', 'Only free homebrew games are listed. District doesn’t include commercial games, and it doesn’t include the BIOS files that some consoles need, so consoles that need one (the ColecoVision, for one) aren’t supported. The emulator is downloaded when District is installed. If that download failed, this source doesn’t appear until whoever runs District runs `npm run emulator:install` and restarts it.'),
        docH2('Games that show code or a black screen'),
        docP('Some libraries serve a game as a small wrapper page that holds the real game in a frame, and some CDNs hand out pages as plain text. District opens the real game page itself, fills in pages that sit inside other pages, and gives locked game frames temporary storage so they don’t crash. A game that comes straight from another website (UG-CDN, for example) is given the permissions it needs. If a game is still blank, press the **globe** button in the player to load it through the proxy.'),
        docH2('Game libraries'),
        docP('Settings → Games can refresh every library, and clear your recently-played or favorites lists. Game sources are switched on and off from the **Source** menu on the Games page.')
        ,docH2('Your own games and sources'),
        docP('**Settings → Games** lets you add your own games. They stay in this browser.'),
        docTable(['What', 'How it works'], [
          ['**A game file**', 'Choose or drop a single `.html` file, a Flash `.swf` file or a console game file (see Console games above). It is stored in this browser and shows up on the Games page under **My games**. Flash files play with Ruffle.'],
          ['**A game by link**', 'Paste the address of a game page and give it a name. District fetches it through the tunnel when you play it.'],
          ['**A game source**', 'A whole library. Give a link to a JSON list of games (each with a `name` and a `url`, and optionally a `thumb`), or a GitHub repository such as `owner/repo` that holds game folders. District tests it before adding it. It then appears in the **Source** menu, can be switched off, and can be removed.']
        ]),
        docCall('note', 'A single uploaded file can’t bring along images or sounds that sit next to it. For games like that, put them in a GitHub repository and add the repository as a source. Games from your own sources run in the same sandbox as the built-in ones.')
      ] },
    { id: 'playables', g: 'Apps', t: 'District Games', icon: 'i-gamepad-2',
      lede: 'Thirty-three small games that run inside District, with scores that stay on your device.',
      body: () => [
        docH2('Opening them'),
        docP('On the Games page, use the switch at the top and pick **District Games**. The page changes into the same kind of shelf as the web games: the same header, genre chips, a Popular row and cover cards with each game’s initials. Nothing is downloaded from another site and nothing goes through the proxy, so they work as soon as District has loaded. The game code is only loaded the first time you open the shelf.'),
        docP('Search the shelf, sort it, filter by category, press the shuffle button for a random game, or click the star on a card to save it under **★ Saved**. A game’s card shows your best score once you have one, and the games you played last show up under **Continue playing**.'),
        docH2('What’s there'),
        docTable(['Category', 'Games'], [
          ['**Arcade**', 'Snake, Brick Breaker, Pong Rally, Flap, Hurdle Run, Tower Stack, Meteor Dodge, Aim Trainer'],
          ['**Puzzle**', '2048, Minesweeper, Slide 15, Lights Out, Memory Match, Flood Fill, Tower Shift'],
          ['**Word**', 'Word Guess, Hangman, Word Scramble, Typing Sprint'],
          ['**Brain**', 'Reaction Time, Simon Says, Number Memory, Math Sprint, Colour Clash, Count Up'],
          ['**Board**', 'Tic-Tac-Toe, Connect Four, Reversi, Pig Dice (all against the computer)'],
          ['**Casual**', 'Whack-a-Mole, Rock Paper Scissors, Pocket Mint, Higher or Lower']
        ]),
        docP('Each game shows how to play under the board, and has its own keys (arrow keys or WASD for most, number keys where they fit). On a touch screen you can tap, drag or swipe instead.'),
        docH2('Scores and sound'),
        docP('The bar above a game shows your **Score** and **Best**. **Restart** starts a new round, the speaker button turns sound effects on or off, and **Full screen** fills the screen. Best scores are saved in this browser. For games where a lower number wins (moves, tries or time), the lowest is kept.'),
        docCall('note', 'Word Guess checks your guess against a dictionary of about 12,600 five-letter English words, and picks the answer from about 2,200 common ones, so a made-up word is turned down and doesn’t use up a try. Pocket Mint saves its coins and machines in this browser, and it only earns while the page is open.')
      ] },
    { id: 'music', g: 'Apps', t: 'Music', icon: 's-music',
      lede: 'A streaming-style app for songs and artists.',
      body: () => [
        docH2('Browsing'),
        docP('`district://music` looks and works like a modern streaming app: a featured hero, quick picks, mood tiles, artist pages and search. **Every source shows the same lists: YouTube Music’s songs, albums, artists and covers.** The source you pick only decides where the sound comes from (the table below). Every lookup, cover picture and audio stream goes through District’s server or the proxy, so nothing is fetched straight from those services by your browser.'),
        docP('An artist page shows **Popular**, **Albums**, **Singles & EPs**, **All songs** and **Fans might also like**. A small line under the title says where a page is from, and, when you picked another source, where its songs play from. Switching source while you look at a page keeps the same lists.'),
        docH2('Playback sources'),
        docTable(['Source', 'How it plays'], [
          ['**yt-dlp** (automatic once installed)', 'The District server asks the free program yt-dlp to get the song’s audio from YouTube Music and streams it to the page, with seeking. It tries YouTube’s different “player types” one at a time, the way x8rr’s music API does. If YouTube refuses to hand the audio over directly, yt-dlp downloads the song itself and District plays that temporary copy. The lists are read with a small free library called youtubei.js, which `npm install` adds. It is picked for you automatically as soon as the server has yt-dlp, until you click another source yourself. If YouTube Music can’t give a song, District tries SoundCloud, then Piped, and a short message says what happened and why.'],
          ['**SoundCloud**', 'Also through yt-dlp, but it is a different website with its own checks, so it keeps working when YouTube is being difficult. The lists stay YouTube Music’s; District looks the song up on SoundCloud by name. SoundCloud is full of re-uploads, remixes and DJ edits, so a song only plays from there when the upload names the song **and** the artist, is the same version (not sped up, live or karaoke) and has the same length, give or take a few seconds. If it isn’t there, the next source plays it. When a song has a clean (radio) copy beside the original, District plays the original: YouTube Music marks explicit songs with a badge, and on SoundCloud the upload titles give it away (“Clean”, “Radio Edit”, “Explicit”). SoundCloud has no badge, so a clean copy with a plain title can still slip through. SoundCloud’s paid-only songs give only a 30-second sample, so District opens each matching upload first and skips the samples for the next upload. Many SoundCloud songs have no plain audio file, only a “streaming playlist”: for those yt-dlp downloads the song itself and District plays that temporary copy, which starts a few seconds later.'],
          ['**Piped** (used until yt-dlp is installed)', 'Streams the audio through the proxy. The song’s own YouTube video is used when the lists know it, so there is no guessing; otherwise it is looked up with the same rule as SoundCloud.'],
          ['**YT Music (direct)**', 'Plays through YouTube’s own player, which loads straight from YouTube and is **not** proxied. It is only used if you pick it yourself. It plays the song’s own YouTube video from the lists.']
        ]),
        docP('**Apple Music and Deezer are the backup.** If YouTube Music’s lists can’t be reached (or have nothing for a search), the page shows Apple Music’s (iTunes) results instead and says so under the title. The home page’s **Top songs** chart is Apple Music’s, and the pictures on its **Popular artists** cards come from Deezer.'),
        docP('Pick the source with the buttons at the bottom of the Music page. It is remembered. The **yt-dlp** and **SoundCloud** buttons are dimmed when the server doesn’t have yt-dlp yet.'),
        docH2('Installing and updating yt-dlp'),
        docP('yt-dlp is a free, open program (public domain) that knows how to find a song on YouTube or SoundCloud and get its audio. It runs on the same computer as the District server, so it does not depend on the free public Piped and Invidious servers that are often slow or down.'),
        docP('It is downloaded automatically when District is installed. YouTube changes often, and an old yt-dlp is the usual reason songs stop playing. If the **yt-dlp** button is dimmed, or songs stopped playing, whoever runs District can install or update it:'),
        docSteps([
          'Stop District by pressing `Ctrl + C` in the Terminal where it runs.',
          'In the District folder, run `npm run music:install`. It downloads the newest yt-dlp (about 40 MB), checks that the file is genuine, and keeps it in District’s `bin` folder.',
          'Start District again with `npm start`. The text it prints should include **Music: yt-dlp … is ready.**',
          'Open Music, search for a song and play it. The first song can take 5 to 10 seconds.'
        ]),
        docH2('When songs won’t play'),
        docP('Open **Settings → Music → Check Music Sources** and press **Run check**. It does exactly what pressing play does, one step at a time, on the District server: is yt-dlp installed and how old is it, do the YouTube Music lists answer, can SoundCloud and YouTube be searched, can a song be opened, and can its audio be downloaded (straight from the site, or by yt-dlp downloading it itself). Each step says OK or PROBLEM in plain words and what to do. **Copy report** puts the whole report on your clipboard so you can send it to whoever is helping you.'),
        docP('The same report can be printed without a browser: whoever runs District stops it and runs `npm run music:test` in the District folder. When a song falls back to another source, the message that pops up also says why (for example “YouTube is asking this server to prove it isn’t a robot”).'),
        docCall('warn', 'If YouTube says it wants proof that this server is not a robot, that is YouTube blocking the server’s internet address for a while. Wait and try again. If it keeps happening, whoever runs District can point `YT_DLP_COOKIES` in `.env` at a `cookies.txt` file from a spare Google account (never a main one). The guide that comes with District (GUIDE.md, under “Music with yt-dlp”) has the steps. After a few robot checks in a row District pauses YouTube for five minutes and uses SoundCloud, then Piped, meanwhile. SoundCloud is paused separately if it ever blocks the server.'),
        docCall('note', 'District plays a song while you listen. When yt-dlp has to download it first (the backup way), the copy sits in the `data/music-tmp` folder and is deleted after about 20 minutes, and everything is cleared when District starts. YouTube’s and SoundCloud’s rules limit using their content outside their own apps, so this is meant for personal listening, not for a public music site. YouTube blocks most web hosting companies, so yt-dlp works best when District runs on a home computer.'),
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
        docP('The composer also has a **Quiz me** button, file attachments and a microphone for voice input (see [[address|Address bar and search]] for how voice works and where the sound goes). Each reply shows response stats (model, token count and speed) underneath.'),
        docH2('The + button and pictures'),
        docP('The **+** at the left of the home page search bar opens a small menu. **Add image** lets you pick (or drop, or paste) up to four pictures, and **AI model** lets you choose which model will answer. Press Enter and District opens the AI page with the pictures attached to a new chat.'),
        docCall('note', 'Search engines can’t take a picture from District, so images always go to District’s own AI. The Add image item is greyed out unless a model that can read pictures is available (the model list marks them **Sees images**). Pictures are shrunk before they are sent, and they are only kept for the chat.'),
        docH2('Models'),
        docP('It can answer from three hosted providers (Groq, Cloudflare and NVIDIA) or from a small model running entirely on your own device through transformers.js. The hosted models run on Workers that only District’s server talks to, so your browser never sees where they are. The on-device option is slower to start and smaller in scope, but it needs no server once it’s downloaded.'),
        docH2('The daily count'),
        docP('The hosted models are shared by everyone who uses this District. The bar at the top of the AI page shows how many requests they have all sent today, and when the count goes back to zero. A new day starts at 00:00 UTC, and the bar shows that moment in your own time.'),
        docP('Each message to a hosted model is one request, and so is asking for a new reply. A request that gets no answer isn’t counted, and neither are on-device models or your own AI sources. When the day’s limit is reached (5,000 unless whoever runs this District has changed it), the hosted models stop answering until the count resets. One network address can also only send 40 messages in 10 minutes and 750 in a day, unless those numbers have been changed.'),
        docP('Copies of District can share these models without knowing where they are, through a small “front door” Worker. It keeps one daily total for all of them, and gives each outside site a smaller share of it (750 a day unless changed), so one site can’t use it all.'),
        docH2('Your own AI sources'),
        docP('**Settings → AI → Your own AI sources** adds any service that speaks the same language as OpenAI: OpenAI itself, Ollama, LM Studio, OpenRouter, Together, Mistral and many others. Give it a name and the address (for example `https://api.openai.com/v1`), and an API key if it needs one. District asks the service for its models, or you can type the model names. They then get their own tab in the model picker.'),
        docP('A service on the internet is reached **through District’s tunnel**. A service on your own computer or network (such as Ollama at `http://localhost:11434/v1`) is reached **straight from your browser**, and it has to allow that. For Ollama, start it with `OLLAMA_ORIGINS` set to this site’s address.'),
        docCall('warn', 'The key is saved in this browser in plain text, like the rest of District’s settings, and is only sent to the service it belongs to. Use a key made for this, with a spending limit, and don’t add keys on a computer you share.'),
        docH2('Your own on-device models'),
        docP('Under **Add an on-device model**, paste the name of a Hugging Face model, such as `onnx-community/Qwen2.5-0.5B-Instruct`. District asks Hugging Face about it, tells you if it can’t run in a browser, and adds it to the on-device list. Press **Download** there. It downloads once, then works offline. **Forget** takes a model you added back out of the list.'),
        docCall('note', 'Only chat models with ONNX files work, and District asks for the 4-bit version (`model_q4.onnx`). Most `onnx-community` models have it. Bigger models need a lot of memory, and a phone or an older computer may not manage them.'),
        docH2('Chat history'),
        docP('Chats are saved on this device by default. Turning off **Save AI Chats** in Settings → AI keeps a conversation only for as long as the tab stays open.')
      ] },
    { id: 'soundboard', g: 'Apps', t: 'Soundboard', icon: 'i-audio-lines',
      lede: 'A board of pads. Tap one and it plays.',
      body: () => [
        docH2('Playing sounds'),
        docP('`district://soundboard` shows a pad for every sound. Tap a pad to play it. The first time you play a sound it is fetched through District’s tunnel, then kept in this browser, so it plays at once from then on. Moving the pointer over a pad starts loading it ahead of time.'),
        docP('Use the list on the left to see **All sounds**, your **Favorites**, **My sounds** or a single category. The search box looks across every sound at once.'),
        docUL(['Tap the star on a pad to add it to Favorites.', 'The volume slider and **Stop all** button sit above the pads.', 'Turn off **Let sounds overlap** if you want a new sound to cut off the one that is playing.']),
        docH2('Your own clips'),
        docP('Open **My sounds** and drop in MP3, WAV, OGG or M4A files (up to 10 MB each, 60 clips). They are saved in this browser only and never uploaded anywhere. Use the pencil on a pad to rename a clip and the bin to remove it.'),
        docH2('Keys'),
        docTable(['Key', 'What it does'], [
          [docKeys('1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 0'), 'Play the first ten pads on the screen'],
          [docKeys('Space'), 'Stop every sound'],
          [docKeys('/'), 'Jump to the search box']
        ]),
        docH2('Where the sounds come from'),
        docP('The built-in sounds are loaded from the **digitalcolony/soundboard-pwa** project on GitHub (its code is MIT licensed). That collection has a lot of explicit and offensive clips, so District only lists a small hand-picked set, chosen by title. If a clip is not okay, use the **tell us** link at the bottom of the page.'),
        docCall('note', 'If a sound will not play, check your connection and tap the pad again. A pad with a red outline could not be loaded.')
      ] },
    { id: 'settings', g: 'Customize and privacy', t: 'Settings', icon: 's-gear',
      lede: 'Where you change how District looks and behaves.',
      body: () => [
        docP('The search box at the top of the Settings sidebar filters every section at once, so typing part of a setting’s name is usually the fastest way to find it.'),
        docH2('Sections'),
        docTable(['Section', 'What’s in it'], [
          ['**Customize**', 'The look of District itself: the accent color, font, background, text size, corner roundness, the District name’s style, shortcut sizing, and toggles for the rotating tagline, the loading animation and more.'],
          ['**Skins**', 'Seven different looks for the whole browser. See [[skins|Skins and light mode]].'],
          ['**Toolbar**', 'Which buttons the toolbar shows, extra buttons you can add, and buttons you make yourself. See [[toolbar|The toolbar]].'],
          ['**Privacy**', 'Incognito, the proxy, browser identity, the ad blocker, the study page, tab disguises, the panic key and Server Checks. See [[privacy|Privacy and cloaking]] and [[checks|Start-up and server checks]].'],
          ['**AI**', 'Whether chats are saved, the on-device models that download once and then work offline, models you add from Hugging Face, and your own AI sources.'],
          ['**Music**', 'The default playback source, **Check Music Sources**, and clearing your recently played songs, liked songs and playlists.'],
          ['**YouTube**', 'The default player, the trending region, autoplay and watch history.'],
          ['**Games**', 'Game saves, your own game files and game sources, refreshing the libraries, and clearing your recently played or favorite games.'],
          ['**Experiments**', 'Two things still being tried out, both off by default: Light or Dark Mode and Dynamic Music Colors.'],
          ['**History**', 'Recent pages, stored on this device only and capped at 200 entries.'],
          ['**Credits**', 'Who and what District is built from.'],
          ['**Advanced**', 'The version number, the Welcome Tour, Check Now, and device-wide actions such as export, import and reset. See [[data|Your data]].']
        ])
      ] },
    { id: 'privacy', g: 'Customize and privacy', t: 'Privacy and cloaking', icon: 's-shield',
      lede: 'Incognito, tab disguises, the panic key and the proxy.',
      body: () => [
        docH2('Incognito'),
        docP('Incognito stops new entries from being added to history or search suggestions while it’s on.'),
        docH2('Study page first'),
        docP('Turn on **Study Page First** in Settings → Privacy and each new tab opens a plain study page (a periodic table, times tables, flash cards and so on) instead of District. The pages are made up for this and don’t copy any real school site. Pick which one to show under **Study page**. One second after it shows, District loads by itself, so you don’t have to click or type anything. If you would rather stay on the study page until you choose, turn on **Require an Input**, then triple-click the page’s big heading or type the word **district**.'),
        docP('To get into District, **triple-click the page’s big heading**, or type `district` anywhere on the page. It only shows once per tab, so a reload goes straight to District. Add `?nodecoy` to the address to skip it once.'),
        docCall('note', 'It is off by default. The page can’t hide District from anyone who goes looking: it is only a first screen.'),
        docH2('Disguising the tab'),
        docP('**Tab Disguise** changes the tab’s name and icon together. Pick a preset (Notes, Classroom, Docs, Sheets, Slides, Drive, Calendar, Mail or Calculator), or type your own name and give an icon by link or upload. The preset icons are plain symbols on a colored tile, not the real logos. An icon you add yourself wins over the preset. A link is loaded straight from that address.'),
        docP('**Site Title** changes only what the browser tab is titled (Classroom, Google Docs or Google Drive). Tab Disguise wins when it is on.'),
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
          ['**Dynamo (alpha)**', 'A tiny engine from the same author as the extension engine. It is still in alpha, so it may break on some sites. Automatic never uses it, so choose it yourself. Chrome extensions do not run on its pages, but Site add-ons do.'],
        ]),
        docP('District’s own requests (music and video lookups, cover pictures, search suggestions and the hosted AI models) always go through the same tunnel, whichever engine you pick. Links in District’s own pages open in a new District tab through the proxy too.'),
        docP('If a page fails, the error screen offers **Try again**, **Open without proxy**, **Open in a new tab**, **Home**, and a one-click link to turn the proxy off.')
      ] },
    { id: 'adblock', g: 'Customize and privacy', t: 'Ad blocker', icon: 's-shield',
      lede: 'Stops ads and trackers in the sites you open through District.',
      body: () => [
        docH2('What it does'),
        docP('Every site you open through District reaches the internet through the District server. The ad blocker sits there: before the server connects to a website, it checks the name against a list of about 90,000 ad and tracker servers, and refuses the ones on it. The ad never loads. It works the same on **Scramjet**, **Ultraviolet** and **Dynamo**.'),
        docP('It also hides the empty boxes ads leave behind, and on YouTube it skips video ads.'),
        docH2('Turn it on or off'),
        docP('It is **on** by default. The switch is **Ad Blocker** in Settings → Privacy. It is your own switch: turning it off changes nothing for anyone else who uses the same District server. Reload a page that is already open to see the change.'),
        docH2('If a game or site gets stuck'),
        docP('Some games wait for an ad to finish before they start. When the ad server is blocked, a few of them wait forever. Open Settings → Privacy → Ad blocker. **Blocked Requests** lists what was stopped, newest first. Press **Let through** next to the ad server the game was waiting for, then reload the game. You can also type a name yourself under **Let These Through**, or just turn the ad blocker off.'),
        docH2('What it can’t do'),
        docTable(['Limit', 'Why'], [
          ['**YouTube video ads**', 'They come from YouTube’s own servers, so they can’t be blocked by name. District skips them with a small script instead. It is best effort: YouTube changes its page often, so it can stop working for a while.'],
          ['**Ads served by the site itself**', 'The server only sees which website a page wants, not the full address, so it blocks whole ad servers. An ad that comes from the same server as the page stays.'],
          ['**Pages opened another way**', 'Pages that open straight from the original site, not through a proxy engine, don’t go through the District server. They aren’t covered.'],
          ['**Dynamo on a shared network**', 'Dynamo can’t send District your cookie, so it finds your setting by your network address instead. People who share one address, such as a school network, share one ad blocker setting on Dynamo. Scramjet and Ultraviolet always use your own.'],
          ['**Dynamo’s raw pipe**', 'Dynamo has one rarely used side channel that can’t read your setting, so it isn’t filtered. Normal Dynamo pages are.']
        ]),
        docH2('Keeping the list fresh'),
        docP('District comes with a list. To get the newest one, whoever runs District can stop it, run `npm run adblock:update`, and start it again. The list is StevenBlack/hosts (MIT license).'),
        docCall('note', 'Whoever runs District can turn the whole ad blocker off by putting `ADBLOCK=0` in the `.env` file, or add more names to block with `ADBLOCK_EXTRA=example.com,another.net`.')
      ] },
    { id: 'identity', g: 'Customize and privacy', t: 'Browser identity', icon: 'i-user-round',
      lede: 'Choose which browser sites think you are using, and stop WebRTC from showing your real network address.',
      body: () => [
        docH2('What it does'),
        docP('A website normally sees the browser you are really using: its name, version and system. **Browser Identity** (Settings → Privacy) lets you pick another one. A site that gives phones a phone layout, or TVs a big-screen layout, then gives you that one. District changes what the site’s **server** receives and what the page’s **own scripts** read, together, so the two agree. If only one changed, sites would notice.'),
        docTable(['Choice', 'What sites see'], [
          ['**Your own browser**', 'Nothing is changed. This is the default.'],
          ['**Chrome on Windows**', 'A desktop Chrome running on Windows.'],
          ['**Safari on a Mac**', 'A desktop Safari. Safari doesn’t send Chrome’s extra “client hint” headers, so District doesn’t either.'],
          ['**Safari on an iPhone**', 'A phone, with touch. Most sites switch to their phone layout.'],
          ['**Chrome on an Android phone**', 'A phone running Chrome, with touch.'],
          ['**A smart TV**', 'A TV browser. Some sites, such as YouTube, serve a big-screen layout to it.']
        ]),
        docH2('Hide my network address (WebRTC)'),
        docP('WebRTC is the part of a browser that does voice calls, video calls and player-to-player games. To connect, it can ask the browser for network addresses, and a page’s scripts can read them. With **Hide My Network Address (WebRTC)** on, District makes every proxied page use relayed connections only, so a page can’t find out your real address that way.'),
        docCall('note', 'That switch is **off** by default, because it also stops voice and video calls and some multiplayer games that connect player to player. Turn it on if you want it, and off again if something that uses a camera, microphone or live connection stops working.'),
        docH2('What it can’t do'),
        docTable(['Limit', 'Why'], [
          ['**Scramjet only**', 'Ultraviolet and Dynamo have no way to change a page before its scripts run, and a half-changed identity is worse than none. They keep showing your own browser.'],
          ['**Not anonymity**', 'The District server still sees your network address, and a site can learn more about your browser than its user-agent says (your screen size and fonts, for example). This helps with layouts and compatibility, not with hiding who you are.'],
          ['**Web workers**', 'A page’s background workers keep your own browser’s values.'],
          ['**Pages already open**', 'The server-side half changes for the next request. The in-page half needs a reload of the page.'],
          ['**Your screen**', 'A phone identity on a laptop screen gets a phone layout in a wide window. Some sites look odd. Switch back to **Your own browser** if one does.'],
          ['**District’s own requests**', 'Music, YouTube and search requests travel the same way, so they carry the identity too. They don’t depend on it.']
        ])
      ] },
    { id: 'perf', g: 'Customize and privacy', t: 'Performance mode', icon: 'i-gauge',
      lede: 'Fewer animations and background timers, for a computer that struggles.',
      body: () => [
        docH2('What it does'),
        docP('Performance mode drops District’s small animations (menus and pages fading and sliding, shimmering placeholders, the equalizer bars) and slows a few of its own background timers, such as the rotating tagline and the music progress bar. Loading spinners stay, because they tell you something is happening. Everything works the same, it just moves less.'),
        docP('The switch is **Performance Mode** in Settings → Customize: **Automatic**, **On** or **Off**.'),
        docH2('What Automatic looks at'),
        docTable(['Sign', 'Counts as slow when'], [
          ['**Data Saver**', 'Your browser’s Data Saver is on.'],
          ['**Memory**', 'The browser reports 2 GB of memory or less.'],
          ['**Processor cores**', 'The computer has 1 or 2 cores.'],
          ['**A quick speed test**', 'District builds and lays out a pile of small boxes once, right after it opens. It takes a fraction of a second on an ordinary computer. If it takes 30 ms or more (about four times slower than usual), the computer counts as slow.']
        ]),
        docP('The answer is kept for a week, so the test doesn’t run every time. If it turns Performance mode on, District tells you once and says why. Choosing **Automatic** again in Settings looks at the computer again.'),
        docCall('note', 'Four gigabytes of memory and four cores is not “slow” here: those computers run District fine, and the animations are part of how it looks. If you want fewer animations anyway, choose **On**. Page Animations in Settings → Customize still switches the page and menu animations off on its own.'),
        docH2('What it can’t do'),
        docP('It only changes how District’s own screens move. It does **not** make the sites you open load faster: those are limited by the site itself and by the tunnel that carries them. If a heavy site is slow, a lighter proxy engine or closing other tabs will help more.')
      ] },
    { id: 'checks', g: 'Customize and privacy', t: 'Start-up and server checks', icon: 'i-activity',
      lede: 'The first-run setup screen, and the checks District runs each time it opens.',
      body: () => [
        docH2('The start-up screen'),
        docP('The first time you open District, a setup screen takes about a minute. It has seven steps, listed down the left side: Welcome, Look, Features, Toolbar, Privacy, Tour and Ready. Look has a live preview that changes as you pick a color, background, corner roundness, name style, font and text size. Features and Privacy show each option as a card, and you can click anywhere on a card to flip its switch. Toolbar adds extra buttons, and the Tour shows where everything is.'),
        docP('Every choice applies straight away. Use **Next** and **Back**, the arrow keys, or click a step on the left to move around. You can skip it at any time (**Esc** also closes it), and everything it sets can be changed later in Settings. To see it again, use **Settings → Advanced → Welcome Tour**.'),
        docH2('Server checks'),
        docP('Each time District opens, it quietly checks in the background that everything it needs was fetched correctly:'),
        docTable(['Check', 'What it looks at'], [
          ['**District server**', 'That the server answers, and which proxy engines it has.'],
          ['**Page files**', 'That District’s own styles and scripts loaded.'],
          ['**Game library**', 'That the game lists are there.'],
          ['**Proxy engines**', 'That the engine files are available.'],
          ['**Private tunnel**', 'That the connection that carries proxied traffic opens. The tunnel is locked to pages from this site (see the note below).'],
          ['**Internet through the tunnel**', 'That a request can reach the web through that tunnel.'],
          ['**Outside services**', 'Whether the server has paused YouTube, SoundCloud, YouTube Music lists or an AI service because it kept failing (see the note below). Shows as a warning, never a pop-up.'],
          ['**Saved settings**', 'That this browser lets District save your settings.'],
          ['Chrome extensions engine, AI servers', 'Optional parts. If one is missing it shows as a warning on the Contact page, without a pop-up.']
        ]),
        docP('If something that matters isn’t working, a pop-up says what it is and what it affects. **Check again** runs the checks again, and **Close** hides that pop-up for an hour. Smaller warnings, such as an optional extra being unavailable, don’t pop up, but they show on **Contact → Status and team**.'),
        docH2('When a service keeps failing'),
        docP('If YouTube, SoundCloud or an AI service fails five times in a row (four for the music sources), the District server stops sending it requests for a minute. If it can’t be reached at all, the pause is five minutes. Visitors get a plain “paused” message straight away instead of waiting, and the service isn’t hit while it is already unhappy. When the pause ends, one test request goes out. If it works, everything carries on. If it fails, the pause starts again. Your own mistakes (such as a bad model name) never count towards it.'),
        docH2('Test websites'),
        docP('Below the checks, on the Contact page’s **Status and team** tab, **Test websites** opens a list of real sites one at a time, out of sight, through a proxy engine, and tells you which ones worked. Nothing runs until you press **Test all sites**. **My engine** uses the engine you picked in Settings, and **All three engines** compares Scramjet, Ultraviolet and Dynamo side by side. It takes about a minute for one engine. **Stop** ends it early and keeps what it found so far.'),
        docTable(['Result', 'What it means'], [
          ['**Works**', 'The page opened and drew real content.'],
          ['**Partly**', 'It opened, but the page is nearly empty or most of its pictures are missing.'],
          ['**Blocked**', 'The site itself turned the request away, or asked for a human check. District can’t fix that one.'],
          ['**DS** and a number', 'It failed, and the code says why. Hover it for the reason, and look the code up in the error codes table under Troubleshooting.']
        ]),
        docP('The sites are grouped by kind (plain pages, search, busy apps, video and music, games, sign-in pages), because each kind breaks in a different way. Only the sign-in page is loaded, nothing is typed into it. To check just one site, type its address in the box and press **Test this one**. **Copy results** puts a short plain-text report on your clipboard that you can paste into a message. It lists the sites, the engines and the codes, and nothing about you.'),
        docCall('note', 'Results can change from one run to the next, because sites change and some of them treat repeated requests differently. A site that is blocked today may open tomorrow. If a site fails on one engine and works on another, switch the Proxy Engine in Settings → Privacy.'),
        docH2('Who can use the tunnel'),
        docP('The tunnel is locked to District itself. When a page opens a connection, the browser says which site it came from, and the server refuses anything that isn’t this site. That keeps other websites from using the District server as their own proxy. One network address can also only hold a set number of open connections at once, so one person can’t use them all up.'),
        docP('It can’t stop a program that isn’t a browser from writing those headers by hand, so on a District that is online, such a program could still use the tunnel or the shared AI. The daily limit is the most the shared AI can be used in one day, whoever is asking. Whoever runs District can change the tunnel lock in the `.env` file with `WISP_ORIGIN_CHECK=0` (turn the check off), `WISP_MAX_PER_IP=800` (the connection cap, 0 for no cap) and `ALLOWED_ORIGINS=other.example` (more sites that may use it).'),
        docCall('note', 'The checks only look at what your browser can see. Nothing is reported to anyone automatically, so if a problem keeps coming back, tell the team on the Contact page. Turn them off with **Server Checks** in Settings → Privacy.')
      ] },
    { id: 'skins', g: 'Customize and privacy', t: 'Skins and light mode', icon: 'i-layout-panel-left',
      lede: 'Seven complete looks for District, and an experimental light mode.',
      body: () => [
        docH2('Skins'),
        docP('A skin changes the layout and style of the whole browser, not just its colors. Pick one in **Settings → Skins**. Each card shows a small preview, and the change is instant. Your theme, accent color and font still apply on top. A skin also sets how round corners are and how heavy the lines are on every page (Music, YouTube, AI, Games, Settings and so on), so Retro is square with thick lines everywhere and Islands is extra round. The **Corner Style** setting (Sharp, Default, Extra round) works on top of the skin.'),
        docTable(['Skin', 'What it looks like'], [
          ['**District**', 'The default: tabs along the top, app bar on the left.'],
          ['**Classic**', 'A darker, more traditional browser strip.'],
          ['**Vertical tabs**', 'Tabs in a list on the left, with the toolbar above the page.'],
          ['**Islands**', 'Floating, rounded panels with space between them.'],
          ['**Dock**', 'The app bar moves to the bottom as a dock.'],
          ['**Retro**', 'Square corners, hard outlines and a monospace font.'],
          ['**Focus**', 'Almost no chrome: just the page and a slim bar.']
        ]),
        docH2('Light mode (experimental)'),
        docP('**Settings → Experiments → Light or Dark Mode** switches District to a light look. The accent color gets darker so it still reads. The first-run start-up screen always stays dark.'),
        docCall('warn', 'Light mode is still being worked out. Pages loaded from other sites keep whatever colors they have, and a few of District’s own screens may look rough. If something is hard to read, switch back to dark and tell us on the Contact page (`district://contact`).', 'Experimental')
      ] },
    { id: 'extensions', g: 'Customize and privacy', t: 'Extensions', icon: 's-puzzle',
      lede: 'Built-in extras, Chrome extensions, custom styles, and scripts that run inside the sites you open.',
      body: () => [
        docP('Everything about extensions lives on its own page, `district://extensions`, which is also in the quick links row under the home page’s search bar. It has four tabs: **Discover** (search for Chrome extensions), **Installed**, **Built-in**, and **Site add-ons**. Anything you switch on appears in the ⋮ menu, where it can be turned off again without uninstalling it.'),
        docH2('Built-in extensions'),
        docTable(['Extension', 'What it does'], EXT_CATALOG.map(x => ['**' + x.name + '**', x.desc])),
        docH2('Browser extensions'),
        docP('On the **Discover** tab, search for a Chrome extension by name and press **Add**. District looks the search up through the proxy, so it can take a moment. If the live search doesn’t answer, the popular picks that match still show, and you can paste an extension’s link or ID on the **Installed** tab. That tab also takes a `.crx` or `.zip` file. Installed extensions get their own button on the toolbar, with the extension’s icon and badge. Click it to open the popup, and right-click it for Options, Unpin, Reload, Turn off or Remove. The puzzle-piece button lists them all and lets you pin or unpin each one. They are run by Sapphire, which copies the parts of Chrome’s extension system that extensions use most: content scripts, background workers, storage, messaging, popups, side panels, badges, context menus and options pages.'),
        docCall('warn', 'An extension can read and change every page it runs on. Only install ones you trust.'),
        docCall('note', 'Extensions only work on pages opened with Scramjet. After the first install, open pages in a new tab to use them. Many extensions work, but not all: ones that block or rewrite network requests (most ad blockers) and ones that need parts of Chrome that Sapphire doesn’t copy won’t fully work. Downloads from the Chrome Web Store go through the proxy.'),
        docCall('note', 'Extensions change the pages you open **inside District**, not District’s own screens. Dark-mode extensions such as Dark Reader darken the sites you visit, and volume boosters such as Volume Master change the sound of a proxied page, and of District’s Music and YouTube screens too. One exception: if you switch the YouTube page’s player to “YouTube” (Settings → YouTube), that is YouTube’s own embedded player, which no extension can reach. The default Piped player works with volume boosters.'),
        docH2('Site add-ons'),
        docP('On the **Site add-ons** tab you can add a script or a style that runs inside the websites you open. Paste it, pick a file, or load it from a link. A script can be a normal userscript with a `// ==UserScript==` header, and `@match` lines decide which sites it runs on. You can also type the sites yourself, using `*` as a wildcard.'),
        docCall('warn', 'An add-on can read and change every page it runs on. Only add code you trust.'),
        docCall('note', 'Add-ons run on pages opened with any of the three engines. They run once the page has finished loading. They are small scripts and styles, not Chrome extensions. For those, use the **Discover** tab above.')
      ] },
    { id: 'data', g: 'Customize and privacy', t: 'Your data', icon: 's-folder',
      lede: 'Where District keeps things, and how to back up, move or clear them.',
      body: () => [
        docCall('note', 'What District saves stays in this browser’s own storage. The only things sent to the server for it are the ad blocker setting and, once, a plus one for the user count on the home page (see [[start|Getting started]]).'),
        docH2('Advanced actions'),
        docP('Settings → Advanced is where the bigger, device-wide actions live.'),
        docTable(['Action', 'What it does'], [
          ['**Reset All Settings**', 'Starts over: settings, shortcuts, bookmarks, history, playlists, saved chats and added AI sources are all cleared.'],
          ['**Clear All Tabs**', 'Closes every open tab.'],
          ['**Export Data**', 'Downloads your settings, shortcuts, bookmarks, history, playlists, scores and saved chats as one file. Your uploaded games, your sound clips and downloaded AI models are not included.'],
          ['**Import Data**', 'Restores from that file and reloads the page.'],
          ['**Reset Shortcuts**', 'Puts the shortcut lists back to the defaults.'],
          ['**Clear Bookmarks**', 'Removes your bookmarks.'],
          ['**Clear AI Chats**', 'Removes your saved AI chats.']
        ]),
        docCall('warn', 'The exported file also holds any API keys added under your own AI sources. Keep it private.'),
        docCall('tip', 'Export your data before a reset if you might want it back, or before moving to another browser or device.')
      ] },
    { id: 'contact', g: 'Customize and privacy', t: 'Contact form', icon: 'i-mail',
      lede: 'How to send the team a message.',
      body: () => [
        docCall('note', 'There is no account and no sign-in. District doesn’t send or keep your message at all. It opens your own email app, and you send it from there.'),
        docH2('Send a message'),
        docP('Open **Contact → Send a message**. Pick what it’s about, add a short subject and your message, and press **Open in my email app**. Your email app opens with the message already written, addressed to the team. Press send there. Ticking **Include technical details** adds your browser, window size and proxy engine, which helps a lot with bug reports. It never includes your history or anything personal.'),
        docH2('If nothing opens'),
        docP('Some computers have no email app set up for links. Press **Copy message** instead, and paste the text into an email from any mail service. The address is on the **Find us online** tab, with a copy button.'),
        docCall('tip', 'Don’t put a password or anything private in a message. Your email app and mail service keep a copy, the same as any email you send.')
      ] },
    { id: 'keys', g: 'Reference', t: 'Keyboard shortcuts', icon: 'i-keyboard',
      lede: 'Every keyboard shortcut in one place.',
      body: () => [
        docH2('Tabs and navigation'),
        docTable(['Shortcut', 'What it does'], [
          [docKeys('/'), 'Focus the address bar'],
          [docKeys('Ctrl+K'), 'Open the command palette: jump to a tab, page, setting, game or action'],
          [docKeys('Alt+T'), 'New tab'],
          [docKeys('Alt+W'), 'Close the current tab'],
          [docKeys('Alt+Shift+T'), 'Reopen the last closed tab'],
          [docKeys('Alt+←'), 'Back'],
          [docKeys('Alt+→'), 'Forward']
        ]),
        docH2('Pages and tools'),
        docTable(['Shortcut', 'What it does'], [
          [docKeys('Ctrl+F'), 'Find in page (on District’s own pages)'],
          [docKeys('Esc'), 'Close a menu or the find bar, or leave a game'],
          [docKeys('Space'), 'Play or pause, on the Music page'],
          [docKeys('Alt+Arrow keys'), 'Reorder a shortcut while editing']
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
          [docAddr('district://soundboard'), 'Soundboard'],
          [docAddr('district://extensions'), 'Extensions']
        ])
      ] },
    { id: 'faq', g: 'Reference', t: 'Troubleshooting', icon: 'i-life-buoy',
      lede: 'Fixes for the most common problems, and what each error code means.',
      body: () => [
        docH2('Common problems'),
        docFaq([
          ['A video or song won’t play', 'Switch the source (Piped or YouTube (direct) for video; yt-dlp, SoundCloud, Piped or YT Music (direct) for audio) from the watch page or the Music page. If everything fails, check that the District server is running.'],
          ['Music says yt-dlp isn’t installed, or songs stopped playing from it', 'yt-dlp needs installing or updating on the server. Whoever runs District can stop it, run `npm run music:install` in the District folder, then start it with `npm start`. See [[music|Music]].'],
          ['Music or AI says a service is “paused” or “being given a rest”', 'That service (YouTube, SoundCloud, an AI provider) failed several times in a row, so District stopped asking it for a minute (five if it can’t be reached at all). Asking more would only make it worse. When the pause ends, District sends one test request and carries on if it works. **Server checks → Outside services** shows what is paused and for how long.'],
          ['A site won’t load through the proxy', 'Try another **Proxy Engine** in Settings → Privacy (Scramjet, Ultraviolet or Dynamo). If neither works, use **Open without proxy** on the error screen, or turn **Use Proxy for Sites** off.'],
          ['Music, videos or sites say they need the server', 'Everything that goes through a proxy, and the hosted AI models, comes from the District server. It has to be running (`npm start`), and District has to be opened from the address it prints.'],
          ['The games library looks smaller than it should', 'A few sources are read straight from GitHub, which can briefly rate-limit requests. **Refresh Game Libraries** in Settings → Games after a minute usually brings the rest back.'],
          ['A pop-up says something isn’t working', 'That is Server Checks. It lists what failed and what it affects. Press **Check again** after a minute, or look at **Contact → Status and team**. If “Internet through the tunnel” fails, the server can’t reach the web, which usually means the host is blocking outgoing connections.'],
          ['An extension’s button does nothing', 'Reload the extension from its right-click menu, then open a page in a **new tab**, since extensions only run on pages opened with Scramjet. Some extensions need parts of Chrome that Sapphire doesn’t have, and won’t work at all.'],
          ['My own AI source says it can’t be reached', 'For a service on your own computer (Ollama, LM Studio), choose **Straight from this browser** and make sure it allows this site’s address (for Ollama, set `OLLAMA_ORIGINS`). For a service on the internet, choose **Through District’s tunnel** and check the address ends the way the service says, often in `/v1`.']
        ]),
        docH2('Error codes'),
        docP('When a page can’t open through the proxy, the error screen shows a short code such as **DS06**, one sentence about what it means, and the button most likely to fix it. For some codes District first asks the server and the tunnel directly, so a vague “timed out” turns into the real cause when it can. **Copy report**, under *Technical details*, copies the code and the site’s name (never the full address), which is handy to send if you ask for help.'),
        docTable(['Code', 'What it means', 'What to do'], Faults.rows().map(r => ['**' + r.code + '** · ' + r.stage, r.title, r.hint]))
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
  el.docMenu.replaceChildren(svg('i-list')); ['thumbs-up', 'thumbs-down', 'pencil', 'message-circle', 'check'].forEach(luSym);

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
    pager(p); toc(p); vote(p);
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
  function vote(p) {
    const q = mk('span'), yes = mk('button', 'btn sm'), no = mk('button', 'btn sm');
    q.textContent = 'Was this page helpful?'; yes.type = no.type = 'button'; yes.append(svg('i-thumbs-up'), 'Yes'); no.append(svg('i-thumbs-down'), 'No');
    yes.addEventListener('click', () => { const t = mk('span', 'dx-thanks'); t.append(svg('i-check'), 'Thanks for letting us know.'); el.docVote.replaceChildren(t); });
    no.addEventListener('click', () => { ctPrefill = { kind: 'idea', text: 'About the docs page “' + p.t + '”: ' }; openInternal(CONTACT_URL); });
    el.docVote.replaceChildren(q, yes, no);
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
  const prog = () => { const m = el.docMain; el.docProg.style.transform = 'scaleX(' + (m.scrollTop / Math.max(1, m.scrollHeight - m.clientHeight)).toFixed(3) + ')'; };
  el.docMain.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { spy(); prog(); }); });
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
  el.docAsk.addEventListener('click', () => { ctPrefill = { kind: 'question', text: cur ? 'About the docs page “' + cur.t + '”: ' : '' }; openInternal(CONTACT_URL); });
  el.docEdit.prepend(svg('i-pencil')); el.docEdit.addEventListener('click', () => openLinkInTab('https://github.com/f1okc/District/blob/main/public/js/06-docs.js'));
  el.docAsk.prepend(svg('i-message-circle'));

  go('overview');
}
