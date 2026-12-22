# District

**Version 1.0.0**

District is a start page that works like a small browser inside your browser. It has tabs, an address bar, search, bookmarks and settings, plus built-in apps for games, music, YouTube, AI, sounds and extensions. A small Node.js server lets it open other websites inside itself, through a choice of three proxy engines.

Everything runs from one `npm start`. There are no accounts: tabs, bookmarks, history and settings stay in each person's own browser.

**New to this? Follow [GUIDE.md](GUIDE.md).** It goes step by step on a Chromebook.

## Quick start

You need [git](https://git-scm.com) and [Node.js](https://nodejs.org) 22 or newer (24 recommended).

```bash
git clone https://github.com/f1okc/District.git
cd District
npm install
npm start
```

Then open **http://localhost:3000**.

To update later, stop the server (`Ctrl+C`) and run this in the `District` folder:

```bash
git pull && npm install && npm start
```

`npm install` also downloads two optional helpers: **yt-dlp** (for full-length music) and the **console games engine** (about 50 MB, including Freedoom). If a download fails, everything else still works.

## Features

**Browsing**
- Up to 20 tabs, split view, bookmarks, history and a command palette (`Ctrl+K`).
- Search with Google, DuckDuckGo, Bing, Brave, Startpage or Ecosia, with voice search.
- Three proxy engines: **Scramjet** (the default), **Ultraviolet** (older) and **Dynamo** (alpha).
- A built-in ad blocker (about 90,000 ad and tracker names) that each person can switch off.
- Chrome extensions through [Sapphire](https://github.com/x8rr/sapphire), plus site add-ons (userscripts and styles).
- Seven skins, a customizable toolbar, tab disguises, a panic key, a browser identity switch and a performance mode for slow computers.

**Apps**
- **Games:** under maintenance for now (the page shows a notice; `gamesOff` in `public/js/01-config.js` turns it back on). The library has over 2,000: popular games on their makers' own sites (Cookie Clicker, Minecraft Classic, Slither.io, Tetris and more), thousands of [js13kGames](https://js13kgames.com) contest entries, open-source browser games, eight puzzles from [Simon Tatham's collection](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/), and your own games and sources. District doesn't copy or re-host anyone's game unless its license allows it.
- **District Games:** 33 small games built into District.
- **Console games and Doom:** 66 free Game Boy, Game Boy Advance and NES games made by fans and small studios, plus **Freedoom**, two complete free first-person shooters. They run on [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), which also plays console game files of your own.
- **Music:** songs, albums and artists from YouTube Music, with lyrics and playlists. Audio comes from YouTube Music or SoundCloud through yt-dlp, with backups if that fails.
- **YouTube:** trending, search, watch history and saved videos.
- **AI:** chat with hosted models (Groq, Cloudflare, NVIDIA) or small models on your own device, add any OpenAI-style service of your own, send pictures and use voice input. A bar at the top of the page shows how much the hosted models have been used today by everyone, and when that count resets.
- **Soundboard:** hand-picked sounds, favorites and your own clips.
- **Docs and Contact:** a full help site at `district://docs` and a contact form that opens your email app.

**Reliability**
- With a front door set up, the home page shows how many people use District across all sites.
- Start-up and server checks, short error codes (such as DS06) with a suggested fix, a website test, and automatic pauses when an outside service keeps failing.
- A tunnel lock, so other websites can't use the District server as their proxy.

## Host your own copy

Anyone may run their own District, on as many sites as they like, under the [license](#license) below. Each copy has its own settings. Copies can share one set of hosted AI models through a [front door](GUIDE.md#letting-other-copies-use-your-ai-the-front-door), which keeps the AI Workers hidden and limits how much each site can use. [Put it online](GUIDE.md#put-it-online-optional) in the guide has the steps.

## Server settings

Every setting is optional. Copy `.env.example` to `.env`, edit it, and restart.

| Setting | What it does |
| --- | --- |
| `PORT`, `HOST` | The port (default 3000) and the address the server listens on. Setting `PORT` also makes it listen on every network interface, which web hosts need. |
| `AI_WORKER_GROQ`, `AI_WORKER_CLOUDFLARE`, `AI_WORKER_NVIDIA` | Addresses of the Cloudflare Workers that run the hosted AI models. They stay on the server and are never sent to a browser. |
| `AI_WORKER_KEY` | An optional secret sent to those Workers, so they can refuse everyone else. |
| `AI_RATE_LIMIT` | AI chats one visitor may start in 10 minutes (default 40). |
| `AI_DAILY_LIMIT` | AI chats everyone together may send in one day (default 5000, `0` for no limit). The count resets at 00:00 UTC. |
| `AI_PERSON_LIMIT` | AI chats one visitor may send in one day (default 750, `0` for no limit). |
| `AI_FRONT` | Address of a front door, used for any AI Worker address left empty. One is built in; `off` uses none. |
| `AI_FRONT_KEY` | For the front door owner's own site, so it isn't held to a per-site share. |
| `YT_DLP_PATH`, `YT_DLP_COOKIES`, `YT_DLP_CLIENTS`, `YT_DLP_ARGS`, `YT_DLP_MAX_JOBS` | How yt-dlp runs. `.env.example` explains each one. |
| `MUSIC_RATE_LIMIT` | Songs and searches one visitor may ask for in 10 minutes (default 150). |
| `ADBLOCK`, `ADBLOCK_EXTRA` | `ADBLOCK=0` turns the ad blocker off for everyone. `ADBLOCK_EXTRA` adds names to block. |
| `WISP_ORIGIN_CHECK`, `WISP_MAX_PER_IP`, `ALLOWED_ORIGINS` | The tunnel lock: which sites may use the tunnel and how many connections one address may hold. |
| `WISP_ALLOW_PRIVATE` | `1` lets the proxy open addresses on a private network. Off by default for safety. |
| `HOMEBREW`, `HOMEBREW_MAX_MB`, `HOMEBREW_RAW` | `HOMEBREW=0` hides the console games, Freedoom and the emulator. The others cap a game's size and change where games are fetched from. |
| `EMULATOR_SKIP`, `FREEDOOM_SKIP` | Skip downloading the console engine or Freedoom during install. |

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Start District. |
| `npm run check` | List anything missing or broken in the setup. |
| `npm run music:test` | Test every step a song needs and say which one fails. |
| `npm run music:install` | Install or update yt-dlp. |
| `npm run emulator:install` | Install the console games engine. |
| `npm run adblock:update` | Fetch the newest ad blocker list. |

## How it fits together

```
server.js      the web server, the proxy tunnel (/wisp/) and the API routes
server/        AI, music, ad blocker, emulator games, tunnel lock and automatic pauses
front-door/    an optional Cloudflare Worker that lets copies use the hosted AI without knowing where it is
public/        the website: index.html, css/, js/ (loaded in number order), data/, emu/
scripts/       installers and tools
emulatorjs/    created by npm install: the emulator, its cores and Freedoom (not in git)
bin/           created by npm install: yt-dlp (not in git)
```

## Good to know

- **This server is a proxy.** Anyone who can open the site can send web traffic through it, and use the hosted AI. On your own computer that is only you. Online there is no password, so that traffic comes from your server's address: check that your host allows proxy sites, and keep an eye on its usage.
- **Extensions and add-ons can read and change the pages they run on.** Only add ones you trust. Extensions work on pages opened with Scramjet, and ones that block network requests (most ad blockers) won't fully work.
- **A proxied page shares District's address**, so it could read what District stores, including an API key added for your own AI source. Use keys made for this, with a spending limit.
- **Only freely shareable games are included.** There are no commercial games and no BIOS files, so consoles that need a BIOS (such as the ColecoVision) aren't supported. A game is added only when its own project gives a license for it.
- **Music is not kept.** If yt-dlp has to download a song to play it, the temporary copy is deleted after about 20 minutes.
- **Paid streaming services are not playback sources.** Spotify, Apple Music, Tidal, Deezer and Amazon only give full songs to signed-in, paying listeners.
- **Sapphire has no license file.** It is installed from npm and built on your machine, and none of it is copied into this repository. Ask its author before relying on it for anything public.

## License

District is released under the **GNU AGPL v3** (see [LICENSE](LICENSE)), the same as Scramjet and its tunnel library. If you change the code and let other people use it, share your changes with them; keeping your copy of the repository public is the simplest way.

Every game belongs to its creators. Notices for third-party material, including every game, Freedoom and the word lists, are in [THIRD-PARTY.md](THIRD-PARTY.md), and the full credits are in **Settings → Credits**.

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
