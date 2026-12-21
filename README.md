# District

District is a browser-style start page that runs as a real website: tabs, an address bar, Games, Music, YouTube, AI, Settings, Docs and Contact. It can open other websites inside itself using three different proxy engines.

**New here? Read [GUIDE.md](GUIDE.md).** It walks through everything on a Chromebook, one step at a time.

## The short version

You need [Node.js](https://nodejs.org) 20 or newer and [git](https://git-scm.com). Then:

```bash
git clone https://github.com/nineloavesstudios-hash/District.git
cd District
npm install
npm start
```

Open **http://localhost:3000** in your browser. That's it.

Want AI chat with your own key? Copy `.env.example` to `.env`, fill in the keys you want, and run `npm start` again.

## What is in it

| Part | What it does |
| --- | --- |
| **Website** | The District page itself (`public/`): HTML, one CSS file, and a set of script files that load in order. |
| **Scramjet** | The main proxy engine. Opens websites inside District's tabs. |
| **Dynamo** | A third, very small proxy engine from [x8rr](https://github.com/x8rr/dynamo). It is new and still in alpha, so it is off the Automatic list: pick it yourself in Settings. Extensions don't run on its pages. |
| **Ad blocker** | On by default. The server refuses connections to about 90,000 known ad and tracker servers, on all three engines, and District hides the empty ad boxes and skips YouTube video ads. Each person has their own switch and a "let these through" list in **Settings → Privacy → Ad blocker**. See below. |
| **Ultraviolet** | An older proxy engine. Its makers have retired it, so it is slower than Scramjet. It is kept for the few pages that still prefer it. |
| **Everything through the proxy** | Google and Bing results, the Music and YouTube pages (Piped, Invidious, iTunes, Deezer), search suggestions, the hosted AI models and links in District's own pages all go through the same tunnel. There is no Cloudflare proxy any more. |
| **Search engines** | Google, DuckDuckGo, Bing, Brave, Startpage and Ecosia, each with its own suggestions. Clicking a result stays in the same tab. |
| **Extensions page** | `district://extensions`: search the Chrome Web Store (with each extension's icon) and add real Chrome extensions (or use a .crx, .zip or link). Run by [Sapphire](https://github.com/x8rr/sapphire), on pages opened with Scramjet. |
| **Extension buttons** | Installed extensions get a toolbar button with their icon and badge, a popup, a right-click menu (options, pin, reload, remove), side panels, and a puzzle-piece menu to pin or unpin them. |
| **Custom toolbar** | Settings → Toolbar: switch built-in buttons off, add extras (new tab, zoom, dark page, panic and more), or make your own buttons that open a site, a District page or run a script. |
| **Voice search** | A microphone button on the search bars and in the AI chat. It uses the browser's own speech recognition, so in Chrome the sound goes to Google's speech service and not through District's tunnel. Hide it in Settings → Customize. |
| **Start-up screen** | A seven-step first-run setup with a live preview of the look, then the features, toolbar buttons, privacy options and a short tour. Open it again from Settings → Advanced → Welcome Tour. |
| **Console games** | The **Homebrew Consoles** source in Games: about 330 free homebrew games for NES, SNES, Game Boy, Game Boy Advance, Genesis, Master System and Atari 2600, played with EmulatorJS. You can also add your own console game file in Settings → Games (it stays in your browser). `npm install` downloads the emulator (about 16 MB, into `emulatorjs/`); if that fails the site still works and only this source is missing. `npm run emulator:install` tries again. No commercial games and no BIOS files are included, so BIOS-based consoles such as the ColecoVision aren't supported. Server settings: `HOMEBREW=0` turns it off, `HOMEBREW_MAX_MB` caps a game's size (`server/homebrew.js`, `public/js/30-homebrew.js`, `public/emu/`). |
| **Performance mode** | Settings → Customize → Performance Mode (Automatic, On, Off) drops District's small animations and slows a few of its own timers. Automatic switches it on only when the computer looks slow (Data Saver, 2 GB of memory or less, 1 or 2 cores, or a short speed test that is about 4 times slower than usual) and remembers the answer for a week (`public/js/00d-perf.js`). It changes how District's own screens move, not how fast the sites you open load. |
| **Command palette** | Press Ctrl+K (Cmd+K on a Mac) to open one box that jumps to an open tab, a page, a Settings section, a bookmark, a game, a music control or an action such as the ad blocker. Anything that matches nothing is searched or opened like the address bar would. Nothing you type is stored. `/` still focuses the address bar. |
| **Site test** | Contact → Status and team → Test websites opens a list of real sites (plain pages, search, busy apps, video, games, sign-in pages) one at a time in a hidden frame through your proxy engine, or all three, and shows Works, Partly, Blocked or a DS error code for each. You can also test one address. It runs only when you press the button, and Copy results gives a plain-text report with nothing personal in it. |
| **Browser identity** | Settings → Privacy → Browser Identity makes sites see a Windows Chrome, a Mac Safari, an iPhone, an Android phone or a smart TV instead of your own browser. The server-side headers and the page's own `navigator` values are changed together so they agree (`public/js/00c-identity.js`). Scramjet only. A switch next to it keeps WebRTC from showing your real network address (off by default, because it also breaks calls and peer-to-peer games). It is for layouts and compatibility, not anonymity. |
| **Error codes** | When a page can't open through the proxy, the error screen shows a code (DS01 to DS13), one plain sentence about what it means and the button most likely to fix it. Some codes are decided after District asks the server and the tunnel directly (`public/js/00b-faults.js`). The list is in Docs → Troubleshooting. **Copy report** copies the code and the site's name, never the full address. |
| **Pause when a service keeps failing** | `server/breaker.js`. If YouTube, SoundCloud, YouTube Music's lists or an AI service fails several times in a row (4 for music, 5 for AI), the server stops asking it for a minute (5 minutes if it can't be reached), then lets one test request through. Visitors see a plain "paused" message at once, and Server checks lists what is paused. |
| **Server checks** | When District opens it checks in the background that the server, files, tunnel and internet access work, and shows a pop-up naming anything that does not. Results are on the Contact page. Switch off in Settings → Privacy. |
| **Your own games and AI** | Settings lets you add your own game files (.html or .swf), game sources (a JSON list or a GitHub repository), AI sources (any OpenAI-style service such as Ollama) and on-device models from Hugging Face. |
| **Search engine AI button** | The AI Mode button on the home page (its label never changes) opens the AI of the search engine you picked (Google AI Mode, Bing Copilot, Duck.ai, Ask Brave, Vanish, Ecosia AI), or District's own AI, or an address you choose. |
| **Soundboard** | `district://soundboard`: pads with 139 hand-picked sounds, search, categories, favorites, volume and your own clips. The sounds load from the `digitalcolony/soundboard-pwa` repository through the tunnel when you play them (they are not stored in this repo). |
| **Scratch Views games** | About 1,400 Scratch games from `nineloavesstudios-hash/Scratch-Views-CDN`, downloaded through the proxy tunnel. |
| **AI with your own key** | Chat through Groq, Google Gemini or OpenRouter. Your key stays on the server. |
| **Site add-ons** | Paste or load a userscript or a CSS style, and it runs inside the sites you open. |
| **District Games** | A small square button next to the search bar on the Games page (hover for what it does) turns the page into a shelf of 33 small games that run inside District (arcade, puzzle, word, brain, board and casual). Best scores are saved in the browser. Games are single files in `public/js/play/`. |
| **Mirror game source** | A link index of about 790 browser ports and unofficial PC ports, read at runtime through the tunnel from three public GitHub lists (Ultimate Catalog Of Web Game Ports, Browser Games Directory, Awesome Unofficial PC Ports). Adult titles are filtered out. Opening one plays the site inside the Games page, loaded through the proxy. District hosts none of it. |
| **Internet Archive game source** | About 2,700 classic DOS and arcade games from the Internet Archive's free Software Library and Internet Arcade, listed through its search API and played in the Archive's own in-browser emulator. District hosts none of it. |
| **Game list order** | The Games page is shuffled every time it opens. Picking a source in the Source menu makes a clicked game open that source's copy. Games that show code or a black screen are handled: wrapper pages are unwrapped, nested pages are filled in, locked frames get temporary storage, and a globe button loads a stubborn game through the proxy. |
| **Skins** | Seven full looks for the browser (District, Classic, Vertical tabs, Islands, Dock, Retro, Focus), picked in Settings → Skins. A skin reshapes the browser frame AND every page inside it: corner roundness and line weight come from one setting per skin (`--sk-rk`, `--rc`, `--bw`, `--pill` in `public/css/skins.css`), and the Corner Style setting multiplies it. |
| **Light mode (experimental)** | Settings → Experiments. The first-run screen always stays dark. |
| **Contact form** | No account and no server part. The form writes the message, then opens the visitor's own email app with it filled in. A Copy button is there for computers with no email app. |
| **Word Guess dictionary** | Guesses are checked against about 12,600 five-letter English words, and answers come from about 2,200 common ones. |
| **Study Page First** | Optional (off by default). New tabs open an original, made-up study page first, and District loads by itself one second later. Turn on **Require an Input** if you want to triple-click its heading or type `district` instead. |
| **Tab Disguise** | Changes the browser tab's name and icon together (presets use plain symbols on color tiles, not real logos, or your own name and image). |
| **YouTube Music and SoundCloud sources (yt-dlp)** | The main music sources. `npm install` fetches [yt-dlp](https://github.com/yt-dlp/yt-dlp) for you (or run `npm run music:install`). The server uses it to get a song's audio from YouTube Music or SoundCloud and stream it to the Music page, with seeking. It tries YouTube's player types one at a time, and if YouTube won't hand the audio over directly, yt-dlp downloads the song itself and District plays that temporary copy (deleted after about 20 minutes). **Every source shows the same lists** (YouTube Music's songs, albums, artists and covers, read on the server with [youtubei.js](https://github.com/LuanRT/YouTube.js)); the source only decides where the sound comes from. A song known only by name is matched with x8rr's rule: the artist, song, version and length must all agree, or nothing plays. When a song has a clean (radio) copy next to the original, the original plays: YouTube Music's explicit badge is used, and on SoundCloud the upload titles are ("Clean", "Radio Edit", "Explicit" ...). SoundCloud has no such badge, so an untitled clean upload can still slip through. Apple Music (iTunes) and Deezer are only the backup for the lists. If a source can't play a song, District tries the next one (yt-dlp, SoundCloud, Piped) and the message says why. **Settings → Music → Check Music Sources** (or `npm run music:test`) tests every step on your computer and says in plain words which one fails. See GUIDE.md, Part 6. |
| **+ button on the search bar** | Add up to four pictures for District AI (when a model that can read images is available) and pick the AI model. |

Pick the proxy engine in **Settings → Privacy → Proxy Engine**. "Automatic" uses Scramjet.

## How it fits together

```
Your browser ──► server.js ──┬─ serves the website (public/)
                             ├─ serves the proxy files from node_modules (Scramjet, Ultraviolet, Dynamo)
                             ├─ /dynamo/       the Dynamo engine's own pages and relay (dynamo-proxy package)
                             ├─ /wisp/         tunnel that carries proxied traffic to the internet (ad servers are refused here)
                             │                 (pages, search results, music, video and AI requests)
                             ├─ /api/adblock   each person's ad blocker switch and list, and what was blocked
                             ├─ /api/ai/*      Groq, Gemini and OpenRouter chat
```

The site is split into folders so it is easy to work on:

```
server.js            the web server
server/              ai.js (AI chat)
public/
  index.html         the page
  css/style.css      the main styling
  css/app.css        styling for the toolbar, extensions, contact, docs, start-up screen and checks
  js/                the app, in the order it loads (00-proxy.js first, 12-init.js last)
  js/addons.js       site add-ons (userscripts and styles)
  js/extensions.js   browser extensions (talks to Sapphire)
  js/13-extensions-page.js   the Extensions page
  js/15-toolbar.js           extension buttons and the customizable toolbar
  js/16-checks.js            server checks
  js/17-welcome.js           the start-up screen and tour
  js/18-custom.js            your own games, game sources, AI sources and on-device models
  vendor/            built by npm install, not stored in git: the Sapphire engine
  data/              big lists (icons, game catalogs)
  sw.js              the service worker (Scramjet, plus the extension files)
  uv/uv.config.js    Ultraviolet's settings
scripts/check.mjs    "npm run check" health check
scripts/build-sapphire.mjs   builds the extension engine from its npm package
scripts/scratch-index.mjs   "npm run games:scratch": rebuilds the Scratch Views game list
```

## Things that are not here, and why

- **nimbus-api is not included.** It creates throwaway accounts to get around a streaming site's free-trial limits.
- **goose.ai is not included.** It copies a Chrome browser's network fingerprint to get past DuckDuckGo's bot protection. AI chat here uses the official free APIs instead.
- **Music is not kept.** The music project you linked (x8rr/music) keeps downloaded YouTube audio on disk and also uses Tidal API credentials baked into its code and third-party mirror servers that relay Tidal streams. District copies none of that. It follows the same ideas (yt-dlp with player types tried one at a time, a strict artist + song + version + length match) with its own code. When yt-dlp has to download a song first, the copy lives in `data/music-tmp` and is deleted after about 20 minutes and at every start. There are no embedded accounts or mirrors. Without yt-dlp the Music page uses Piped or Invidious for playback.

## Ad blocker

Every proxy engine sends a page's traffic through the District server, so the blocker sits there (`server/adblock.js` and `server/tunnel.js`). Before a connection to a website is opened, its name is checked against the list. Ad servers are refused, so the ad never loads.

- **What it blocks:** about 90,000 ad and tracker names (the "unified hosts" list from [StevenBlack/hosts](https://github.com/StevenBlack/hosts), saved in `server/adblock-hosts.txt.gz`), plus a built-in set of big ad networks and everything under them.
- **Your own switch:** each browser gets a random id in a cookie, and the switch and the "let these through" list are kept against it in the server's memory (not on disk). Turning the blocker off changes nothing for anyone else. Dynamo can't send that cookie, so for Dynamo the setting is found by network address instead. People who share one address share one setting there.
- **Also in the browser:** `public/js/27-adblock.js` hides the empty boxes ads leave behind and, on YouTube, skips video ads. YouTube's ads come from YouTube's own servers, so they can't be blocked by name. The skipper is best effort and can break when YouTube changes its page.
- **What it can't do:** the tunnel sees which server a page wants, not the full address, so an ad served from the same server as the page stays. Pages opened outside the proxy don't go through the server at all.
- **Games that wait for an ad:** if one gets stuck, open **Settings → Privacy → Ad blocker**, press **Let through** next to the ad server it was waiting for, and reload it.
- **Refresh the list:** `npm run adblock:update`, then restart the site.
- **Server settings (`.env`):** `ADBLOCK=0` turns the whole thing off, and `ADBLOCK_EXTRA=example.com,another.net` blocks more names.

## Tunnel lock

The tunnel (`/wisp/`) and Dynamo's relay (`/dynamo/`) are what carry a page's traffic to the internet, so `server/guard.js` checks who is asking before anything opens.

- **Only pages from this site may use it.** The browser tells the server which page a connection comes from. If it isn't this site (or a name listed in `ALLOWED_ORIGINS`), the connection is refused with a 403. That stops another website from using your server as its own proxy.
- **One address can't take every slot.** A single network address may hold `WISP_MAX_PER_IP` open connections at once (default 800). More than that is refused with a 503 until some close.
- **What it can't do.** A program that isn't a browser can write any header it likes, so this keeps out other websites and casual misuse, not someone who is set on it. If the site is public, keep the link to people you trust.
- **Server settings (`.env`):** `WISP_ORIGIN_CHECK=0` turns the check off, `WISP_MAX_PER_IP=0` removes the cap, and `ALLOWED_ORIGINS=a.example,b.example` lets other sites in. **Server checks** and `/api/status` show the counts under `tunnel`.

## Good to know

- **Two things are not proxied, on purpose.** The optional **YouTube (direct)** video player and **YT Music (direct)** audio player are YouTube's own players, which load straight from YouTube. Both are off by default and only used if you pick them. Game files and game thumbnails also still load straight from their hosts.
- **Sapphire has no license.** It is installed from npm as a normal dependency, and District builds it into `public/vendor/` on your machine instead of copying its code into this repository. Its author did not include a license file, so ask them before you rely on it for anything public. Extensions only work in Scramjet pages, and some (those that need a side panel, for example) will not fully work.
- **Extensions and add-ons can read and change the pages they run on.** Only install ones you trust. Chrome extensions that block or rewrite network requests (most ad blockers) will not fully work in Sapphire. District adds two fixes to the engine when it builds it (`scripts/build-sapphire.mjs`, `scripts/sapphire-extras.ts`; the package in `node_modules` is never edited): extensions that change a page and then check their own work see the page the way real Chrome shows it (this is what makes Dark Reader work), and `chrome.tabCapture` hands an extension the sound of a proxied tab or of District's Music and YouTube screens (this is what makes volume boosters work). If a newer Sapphire changes the code these fixes look for, the build prints a note and skips the fix instead of failing.
- **Your own AI sources keep their key in the browser.** A key you type in Settings is saved in this browser's storage and only sent to the service it belongs to. A service on the internet is reached through the District tunnel. A service on your own computer, like Ollama, is reached straight from the browser and has to allow it (for Ollama, set `OLLAMA_ORIGINS`).
- **The Contact form doesn't send anything itself.** It opens the visitor's own email app with the message filled in, so District never sees or keeps it. The address it writes to is the one in the Contact page's "Find us online" list.
- **This server is a proxy.** Anyone who can open your site can send web traffic through it. The tunnel lock keeps other websites out, but not people who open your site themselves. On your own computer that is only you. If you put it online, think about who can find it, and check that your host allows proxy sites. Some hosts do not, and they may suspend the site.
- **Full-length streaming services aren't added.** Spotify, Apple Music, Tidal, Deezer and Amazon only give full songs to logged-in paying listeners through copy-protected players. The public tools for those are 30-second previews, and the only ways around that are shared accounts or leaked keys, which District doesn't use. SoundCloud (through yt-dlp) is the other full-length source, and it has many remixes and re-uploads next to official songs, so some songs simply aren't there. x8rr's music API uses Tidal only for its lists (its own playback is 30-second previews) with keys and mirror servers built into its code; District reads the same kind of lists (songs, albums, artists, covers) from YouTube Music instead, so no keys or third-party servers are needed. Tidal's own developer API also gives only catalogue data: playing the audio is limited to Tidal's official players.
- **yt-dlp music uses your server.** Each song asks your server's internet connection and processor for help, and anyone who can open your site can ask. There is a per-visitor limit (`MUSIC_RATE_LIMIT` in `.env`), and `YT_DLP_MAX_JOBS` caps how many yt-dlp runs happen at once.
- **Your AI keys use your free quota.** If the site is public, other people can use it. There is a small per-visitor limit (`AI_RATE_LIMIT` in `.env`), but keep the link to people you trust.
- **Pages opened through the proxy share District's address.** That is how the proxy works. AI keys you type into Settings are stored in the browser and a page on the same address could read them. Keep keys in `.env` on the server when you can.
- **Scratch games need their own storage.** They run in a frame that is allowed to use District's browser storage, because the Scratch player will not start without it.
- The proxy files come from npm packages, so `npm update` gets newer versions. Scramjet, Ultraviolet and Dynamo change quickly, so after an update, test each engine.

## Licenses

District is released under the **GNU AGPL v3** (see [LICENSE](LICENSE)). That matches Scramjet and its tunnel library, which are AGPL, and Ultraviolet, whose license file is AGPL too. Keeping this repository public and linking to it from your site satisfies the "offer the source" part of the AGPL. If you change the code and run it for other people, keep the changes public.

| Project | License |
| --- | --- |
| [Scramjet](https://github.com/MercuryWorkshop/scramjet) and its controller | AGPL-3.0 |
| [Ultraviolet](https://github.com/titaniumnetwork-dev/Ultraviolet) | AGPL-3.0 (its LICENSE file) |
| [Dynamo](https://github.com/x8rr/dynamo) (`dynamo-proxy`) | MIT |
| [StevenBlack/hosts](https://github.com/StevenBlack/hosts) (the starting ad list) | MIT |
| [Wisp (wisp-js)](https://github.com/MercuryWorkshop/wisp-js) | LGPL-3.0 |
| libcurl transport | AGPL-3.0 |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) (downloaded by `npm run music:install`, not part of this repository) | Unlicense (public domain) |
| [youtubei.js](https://github.com/LuanRT/YouTube.js) (reads YouTube Music's own lists) | MIT |
| [bare-mux](https://github.com/MercuryWorkshop/bare-mux) | MIT |
| [Sapphire](https://github.com/x8rr/sapphire) (`@x8r/sapphire`) | none given |
| [esbuild](https://esbuild.github.io) (builds Sapphire) | MIT |
| [Fastify](https://fastify.dev) | MIT |
| [Lucide icons](https://lucide.dev) | ISC |
| [SCOWL word lists](http://wordlist.aspell.net/) by Kevin Atkinson (through the [wordlist-english](https://www.npmjs.com/package/wordlist-english) package) | free to use and copy; the notice is kept in `public/js/play/words5.js` and `THIRD-PARTY.md` |
| [an-array-of-english-words](https://www.npmjs.com/package/an-array-of-english-words) and [word-list](https://www.npmjs.com/package/word-list) | MIT (used only to decide which extra words are valid guesses in Word Guess) |

Every game belongs to its creators. District only loads them.
