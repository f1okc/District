# District

District is a start page that works like a small browser inside your browser. It has tabs, an address bar, search, bookmarks and settings, plus built-in apps for games, music, YouTube, AI, sounds and extensions. A small Node server lets it open other websites inside itself, through three proxy engines.

Everything runs from one `npm start`. There are no accounts: your tabs, bookmarks, history and settings stay in your own browser.

**New to this? Follow [GUIDE.md](GUIDE.md).** It goes step by step on a Chromebook.

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer and [git](https://git-scm.com).

```bash
git clone https://github.com/f1okc/District.git
cd District
npm install
npm start
```

Open **http://localhost:3000**. To update later: stop the server, then `git pull && npm install && npm start`.

`npm install` also fetches two optional helpers: **yt-dlp** (for full-length music) and the **console games engine** (about 50 MB with Freedoom). If either download fails, the site still works and just leaves that feature out. `npm run music:install` and `npm run emulator:install` try again.

## What is in it

**Browsing**
- Tabs (up to 20), split view, bookmarks, history and a command palette (`Ctrl+K`).
- Search with Google, DuckDuckGo, Bing, Brave, Startpage or Ecosia, with voice search.
- Three proxy engines: **Scramjet** (the default), **Ultraviolet** and **Dynamo** (new, alpha).
- A built-in ad blocker (about 90,000 ad and tracker names) with a per-person switch.
- Chrome extensions through [Sapphire](https://github.com/x8rr/sapphire), plus site add-ons (userscripts and styles).
- Seven skins, a customizable toolbar, tab disguises, a panic key, browser identity and a performance mode for slow computers.

**Apps**
- **Games:** over twenty sources and thousands of web games, with Flash through Ruffle. Also the Internet Archive's DOS, Windows 3.x and arcade libraries, and 33 small games that run inside District.
- **Console games:** about 430 free homebrew games for NES, SNES, Game Boy, Game Boy Advance, Genesis, Master System, Atari 2600, Commodore 64 and ZX Spectrum, plus **Freedoom**, two complete free first-person shooters. They play with [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), and you can add game files of your own.
- **Music:** songs, albums and artists from YouTube Music, played through yt-dlp from YouTube Music or SoundCloud, with lyrics.
- **YouTube:** trending, search, watch history and saved videos.
- **AI:** chat with hosted models (Groq, Cloudflare, NVIDIA) or small models on your own device, add any OpenAI-style service of your own in Settings, send pictures and use voice input.
- **Soundboard:** pads for hand-picked sounds, favorites, and your own clips.
- **Docs and Contact:** a full help site at `district://docs`, and a contact form that opens your email app.

**Keeping it healthy**
- Start-up and server checks, coded error messages (DS01 to DS13), a website test, and automatic pauses when a service keeps failing.
- A tunnel lock so other websites can't use your server as their proxy.

## Settings for the server

Everything is optional. Copy `.env.example` to `.env`, edit it, and restart.

| Setting | What it does |
| --- | --- |
| `PORT`, `HOST` | The port (default 3000) and address the server listens on. |
| `AI_WORKER_GROQ`, `AI_WORKER_CLOUDFLARE`, `AI_WORKER_NVIDIA`, `AI_WORKER_KEY` | The addresses of the Workers that run the hosted AI models, and an optional secret sent to them. They stay on the server and are never sent to a browser. |
| `AI_RATE_LIMIT` | AI chats one visitor may start in 10 minutes (default 40). |
| `YT_DLP_PATH`, `YT_DLP_COOKIES`, `YT_DLP_CLIENTS`, `YT_DLP_ARGS`, `YT_DLP_MAX_JOBS` | How yt-dlp runs. See [GUIDE.md](GUIDE.md#music-with-yt-dlp). |
| `MUSIC_RATE_LIMIT` | Songs and searches one visitor may ask for in 10 minutes (default 150). |
| `ADBLOCK`, `ADBLOCK_EXTRA` | `ADBLOCK=0` turns the blocker off. `ADBLOCK_EXTRA` adds names to block. |
| `WISP_ORIGIN_CHECK`, `WISP_MAX_PER_IP`, `ALLOWED_ORIGINS` | The tunnel lock: which sites may use the tunnel and how many connections one address may hold. |
| `HOMEBREW`, `HOMEBREW_MAX_MB`, `HOMEBREW_RAW` | `HOMEBREW=0` hides the console games. The others cap a game's size and change where games are fetched from. |
| `EMULATOR_SKIP`, `FREEDOOM_SKIP` | Skip the console engine or Freedoom when installing. |

## How it fits together

```
server.js           the web server, the proxy tunnel (/wisp/) and the API routes
server/             ai.js, music.js, ytmusic.js, adblock.js, guard.js, homebrew.js, breaker.js, tunnel.js
public/             the website: index.html, css/, js/ (loaded in number order), data/, emu/ (the console player)
scripts/            installers and tools: get-emulator.mjs, get-ytdlp.mjs, build-sapphire.mjs, check.mjs ...
emulatorjs/         made by npm install: the emulator, its cores and Freedoom (not in git)
```

`npm run check` tells you what is missing on your setup.

## Good to know

- **This server is a proxy.** Anyone who can open your site can send web traffic through it. On your own computer that is only you. If you put it online, keep the link to people you trust, and check that your host allows proxy sites.
- **Extensions and add-ons can read and change the pages they run on.** Only add ones you trust. Extensions work on pages opened with Scramjet, and ones that block network requests (most ad blockers) won't fully work.
- **Pages opened through the proxy share District's address**, so a page there could read a key you type into Settings (for example one for your own AI source). Use keys made for this, with a spending limit.
- **Only free homebrew and Freedoom are included for console games.** There are no commercial games and no BIOS files, so consoles that need a BIOS (such as the ColecoVision) aren't supported.
- **Sapphire has no license file.** It is installed from npm and built on your machine, and nothing of it is copied into this repository. Ask its author before relying on it for anything public.
- **Music is not stored.** If yt-dlp has to download a song first, the copy is deleted after about 20 minutes.

## Not included, on purpose

- **nimbus-api:** it creates throwaway accounts to get around a streaming site's free-trial limits.
- **goose.ai:** it copies a Chrome browser's network fingerprint to get past a search engine's bot protection. AI chat here uses the official free APIs.
- **Tidal keys and mirror servers** from other music projects, and **Spotify, Apple Music, Tidal, Deezer and Amazon playback.** Those only give full songs to logged-in paying listeners.

## License

District is released under the **GNU AGPL v3** (see [LICENSE](LICENSE)), matching Scramjet and its tunnel library. Keeping this repository public and linking to it from your site satisfies the "offer the source" part of the AGPL. If you change the code and run it for other people, keep the changes public.

Every game belongs to its creators; District only loads them. Notices for third-party material, including Freedoom and the word lists, are in [THIRD-PARTY.md](THIRD-PARTY.md), and the full credits are in **Settings → Credits**.

| Project | License |
| --- | --- |
| [Scramjet](https://github.com/MercuryWorkshop/scramjet) | AGPL-3.0 |
| [Ultraviolet](https://github.com/titaniumnetwork-dev/Ultraviolet) | AGPL-3.0 (its LICENSE file) |
| [Dynamo](https://github.com/x8rr/dynamo) | MIT |
| [wisp-js](https://github.com/MercuryWorkshop/wisp-js), libcurl transport, [bare-mux](https://github.com/MercuryWorkshop/bare-mux) | LGPL-3.0, AGPL-3.0, MIT |
| [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) and its cores | GPL (Snes9x and Genesis Plus GX: non-commercial only) |
| [Freedoom](https://freedoom.github.io) | BSD-3-Clause |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [youtubei.js](https://github.com/LuanRT/YouTube.js) | Unlicense, MIT |
| [StevenBlack/hosts](https://github.com/StevenBlack/hosts) (ad list) | MIT |
| [Fastify](https://fastify.dev), [esbuild](https://esbuild.github.io) | MIT |
| [Lucide icons](https://lucide.dev) | ISC |
| [Sapphire](https://github.com/x8rr/sapphire) | none given |
