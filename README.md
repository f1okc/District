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

Want AI chat with your own key, or Jamendo music? Copy `.env.example` to `.env`, fill in the keys you want, and run `npm start` again.

## What is in it

| Part | What it does |
| --- | --- |
| **Website** | The District page itself (`public/`): HTML, one CSS file, and a set of script files that load in order. |
| **Scramjet** | The main proxy engine. Opens websites inside District's tabs. |
| **Ultraviolet** | A second proxy engine. Try it when a site breaks in Scramjet. |
| **Rammerhead** | A third proxy engine with a different design. Runs on its own port (8080). |
| **Free music** | Search and play music from Audius, Jamendo and the Internet Archive. All three stream legally. |
| **AI with your own key** | Chat through Groq, Google Gemini or OpenRouter. Your key stays on the server. |
| **Site add-ons** | Paste or load a userscript or a CSS style, and it runs inside the sites you open. |

Pick the proxy engine in **Settings → Privacy → Proxy Engine**. "Automatic" uses Scramjet.

## How it fits together

```
Your browser ──► server.js ──┬─ serves the website (public/)
                             ├─ serves the proxy files from node_modules (Scramjet, Ultraviolet)
                             ├─ /wisp/         tunnel that carries proxied traffic to the internet
                             ├─ /api/music/*   Audius, Jamendo and Internet Archive lookups
                             ├─ /api/ai/*      Groq, Gemini and OpenRouter chat
                             └─ starts Rammerhead on its own port (server/rammerhead.cjs)
```

The site is split into folders so it is easy to work on:

```
server.js            the web server
server/              music.js, ai.js and the Rammerhead starter
public/
  index.html         the page
  css/style.css      all the styling
  js/                the app, in the order it loads (00-proxy.js first, 12-init.js last)
  js/addons.js       site add-ons
  data/              big lists (icons, game catalogs)
  sw.js              Scramjet's service worker
  uv/uv.config.js    Ultraviolet's settings
scripts/check.mjs    "npm run check" health check
```

## Things that are not here, and why

- **Sapphire (Chrome extension support) is not wired in.** Its npm package is TypeScript source only, it has no license file (so it is "all rights reserved" by default), and it is pinned to an older Scramjet controller than the one District uses. Site add-ons cover the common case (scripts and styles that run on pages). Real Chrome extensions would be a separate project. If you want it, ask the author about a license first.
- **nimbus-api is not included.** It creates throwaway accounts to get around a streaming site's free-trial limits.
- **goose.ai is not included.** It copies a Chrome browser's network fingerprint to get past DuckDuckGo's bot protection. AI chat here uses the official free APIs instead.
- **No YouTube audio downloading.** The music project you linked pulls audio from YouTube with yt-dlp and stores it. Instead, District's Free music page uses services that offer streaming on purpose, and the existing YouTube player sources still work.

## Good to know

- **This server is a proxy.** Anyone who can open your site can send web traffic through it. On your own computer that is only you. If you put it online, think about who can find it, and check that your host allows proxy sites. Some hosts do not, and they may suspend the site.
- **Your AI keys use your free quota.** If the site is public, other people can use it. There is a small per-visitor limit (`AI_RATE_LIMIT` in `.env`), but keep the link to people you trust.
- **Add-ons can read and change the pages they run on.** Only add code you trust.
- **Rammerhead needs its own port.** Hosts that give you one port (like Render) cannot run it. Set `RAMMERHEAD=off` there.
- The proxy files come from npm packages, so `npm update` gets newer versions. Scramjet and Ultraviolet change quickly, so after an update, test each engine.

## Licenses

District is released under the **GNU AGPL v3** (see [LICENSE](LICENSE)). That matches Scramjet and its tunnel library, which are AGPL, and Ultraviolet, whose license file is AGPL too. Keeping this repository public and linking to it from your site satisfies the "offer the source" part of the AGPL. If you change the code and run it for other people, keep the changes public.

| Project | License |
| --- | --- |
| [Scramjet](https://github.com/MercuryWorkshop/scramjet) and its controller | AGPL-3.0 |
| [Ultraviolet](https://github.com/titaniumnetwork-dev/Ultraviolet) | AGPL-3.0 (its LICENSE file) |
| [Rammerhead](https://github.com/binary-person/rammerhead) | MIT |
| [Wisp (wisp-js)](https://github.com/MercuryWorkshop/wisp-js) | LGPL-3.0 |
| libcurl transport | AGPL-3.0 |
| [bare-mux](https://github.com/MercuryWorkshop/bare-mux) | MIT |
| [Fastify](https://fastify.dev) | MIT |
| [Lucide icons](https://lucide.dev) | ISC |

Every game belongs to its creators. District only loads them. Audius, Jamendo and the Internet Archive songs belong to their artists and stay on those services.
