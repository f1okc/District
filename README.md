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
| **Ultraviolet** | A second proxy engine. Try it when a site breaks in Scramjet. |
| **Rammerhead** | A third proxy engine with a different design. Runs on its own port (8080). |
| **Everything through the proxy** | Google and Bing results, the Music and YouTube pages (Piped, Invidious, iTunes, Deezer), search suggestions, the hosted AI models and links in District's own pages all go through the same tunnel. There is no Cloudflare proxy any more. |
| **Browser extensions** | Install real Chrome extensions (.crx, .zip or a Web Store link). Run by [Sapphire](https://github.com/x8rr/sapphire), on pages opened with Scramjet. |
| **AI with your own key** | Chat through Groq, Google Gemini or OpenRouter. Your key stays on the server. |
| **Site add-ons** | Paste or load a userscript or a CSS style, and it runs inside the sites you open. |

Pick the proxy engine in **Settings → Privacy → Proxy Engine**. "Automatic" uses Scramjet.

## How it fits together

```
Your browser ──► server.js ──┬─ serves the website (public/)
                             ├─ serves the proxy files from node_modules (Scramjet, Ultraviolet)
                             ├─ /wisp/         tunnel that carries proxied traffic to the internet
                             │                 (pages, search results, music, video and AI requests)
                             ├─ /api/ai/*      Groq, Gemini and OpenRouter chat
                             └─ starts Rammerhead on its own port (server/rammerhead.cjs)
```

The site is split into folders so it is easy to work on:

```
server.js            the web server
server/              ai.js and the Rammerhead starter
public/
  index.html         the page
  css/style.css      all the styling
  js/                the app, in the order it loads (00-proxy.js first, 12-init.js last)
  js/addons.js       site add-ons (userscripts and styles)
  js/extensions.js   browser extensions (talks to Sapphire)
  vendor/            built by npm install, not stored in git: the Sapphire engine
  data/              big lists (icons, game catalogs)
  sw.js              the service worker (Scramjet, plus the extension files)
  uv/uv.config.js    Ultraviolet's settings
scripts/check.mjs    "npm run check" health check
scripts/build-sapphire.mjs   builds the extension engine from its npm package
```

## Things that are not here, and why

- **nimbus-api is not included.** It creates throwaway accounts to get around a streaming site's free-trial limits.
- **goose.ai is not included.** It copies a Chrome browser's network fingerprint to get past DuckDuckGo's bot protection. AI chat here uses the official free APIs instead.
- **No YouTube audio downloading, and no extra free-music sources.** The music project you linked pulls audio from YouTube with yt-dlp and stores it, so it was not copied. The Music page keeps using iTunes for the catalog and Piped or Invidious for playback.

## Good to know

- **Two things are not proxied, on purpose.** The optional **YouTube (direct)** video player and **YT Music (direct)** audio player are YouTube's own players, which load straight from YouTube. Both are off by default and only used if you pick them. Game files and game thumbnails also still load straight from their hosts.
- **Sapphire has no license.** It is installed from npm as a normal dependency, and District builds it into `public/vendor/` on your machine instead of copying its code into this repository. Its author did not include a license file, so ask them before you rely on it for anything public. Extensions only work in Scramjet pages, and some (those that need a side panel, for example) will not fully work.
- **Extensions and add-ons can read and change the pages they run on.** Only install ones you trust.
- **This server is a proxy.** Anyone who can open your site can send web traffic through it. On your own computer that is only you. If you put it online, think about who can find it, and check that your host allows proxy sites. Some hosts do not, and they may suspend the site.
- **Your AI keys use your free quota.** If the site is public, other people can use it. There is a small per-visitor limit (`AI_RATE_LIMIT` in `.env`), but keep the link to people you trust.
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
| [Sapphire](https://github.com/x8rr/sapphire) (`@x8r/sapphire`) | none given |
| [esbuild](https://esbuild.github.io) (builds Sapphire) | MIT |
| [Fastify](https://fastify.dev) | MIT |
| [Lucide icons](https://lucide.dev) | ISC |

Every game belongs to its creators. District only loads them.
