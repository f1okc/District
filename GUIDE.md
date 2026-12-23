# District guide

How to run District on a Chromebook, check that it works, and fix the usual problems. Copy each command exactly, one block at a time.

District is a real website with a small server behind it. You start the server in a Terminal, then open District in Chrome.

Contents: [Get it running](#get-it-running) · [Start and stop](#start-and-stop) · [Update it](#update-it) · [Check it works](#check-it-works) · [Music with yt-dlp](#music-with-yt-dlp) · [Hosted AI](#hosted-ai-optional) · [Put it online](#put-it-online-optional) · [Codespaces](#no-linux-use-codespaces) · [Troubleshooting](#troubleshooting)

---

## Get it running

**1. Turn on Linux.** Open ChromeOS **Settings**, search for **Linux**, open **Linux development environment** and press **Turn on**. It takes a few minutes, then a black **Terminal** window opens.

> No Linux option? School and work Chromebooks often have it switched off. See [No Linux? Use Codespaces](#no-linux-use-codespaces).

**2. Install Node.js and git.** Paste this into the Terminal and press Enter. If it asks `Do you want to continue?`, type `y` and press Enter.

```bash
sudo apt update && sudo apt install -y git curl && curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt install -y nodejs
```

Check it with:

```bash
node --version
```

`v22` or higher is fine.

**3. Download District and install it.**

```bash
cd ~ && git clone https://github.com/f1okc/District.git && cd District && npm install
```

This takes a few minutes. Yellow `deprecated` warnings are normal, and so is a note about **vulnerabilities** at the end (see [Troubleshooting](#troubleshooting)).

**4. Start it.**

```bash
npm start
```

**5. Open it.** In Chrome (not the Terminal) go to **http://localhost:3000**.

---

## Start and stop

Leave the Terminal open while you use District.

To **stop** it, click the Terminal and press **Ctrl + C**.

To **start** it again later:

```bash
cd ~/District && npm start
```

---

## Update it

Stop District (**Ctrl + C**), then:

```bash
cd ~/District && git pull && npm install && npm start
```

Reload the District tab in Chrome afterwards.

---

## Check it works

Try these in order. Each one tests a different part.

| Do this | You should see |
| --- | --- |
| Type `wikipedia.org` in the address bar | Wikipedia opens **inside** District. |
| In **Settings → Privacy → Proxy Engine**, pick another engine and open a page again | It still loads. Some sites work better in one engine than another. |
| Search for something in the address bar | Results open in the same tab. The small icon on the left switches search engine. |
| Open **Music**, search for a song and click it | It plays. Drag the progress bar to skip. |
| In **Extensions → Discover**, search `dark reader` and press **Add** | Its icon appears on the toolbar. It works on pages opened in a **new tab**. |
| Open **Twitch** and click a stream | It plays inside District. (This needs the [Twitch](#twitch) key.) |
| Open **Soundboard** and tap a pad | The sound plays. The first tap on each sound loads it, so give it a second. |
| Press **Ctrl + K** and type `music` | A box opens with Music first. Enter opens it. |
| Open **Contact → Status and team** | Green ticks. Red means something District needs isn't working. Yellow means an optional extra is off (hosted AI shows yellow until it is set up). |

The same **Status and team** tab has **Test websites**, which tries a list of real sites through each proxy engine and says which ones work.

---

## Music with yt-dlp

Music plays full songs from YouTube Music and SoundCloud using a free program called **yt-dlp**. `npm install` downloads it for you. Without it, Music falls back to free public servers, which are often slow or down.

**Update it** when songs stop playing (YouTube changes often, and an old yt-dlp is the usual reason). Stop District (**Ctrl + C**), then:

```bash
cd ~/District && npm run music:install && npm start
```

Look for **Music: yt-dlp ... is ready.** in the text it prints.

**Not sure what is wrong?** Open **Settings → Music → Check Music Sources** and press **Run check**. It tests each step and says in plain words which one fails. The same report in the Terminal (stop District first):

```bash
cd ~/District && npm run music:test
```

**"YouTube wants proof you're not a robot"** means YouTube has blocked your internet address for a while. Wait and try again. If it keeps happening, yt-dlp can use a `cookies.txt` file from a **spare** Google account (never your main one). Save the file as `cookies.txt` inside the `District` folder, then run this and start District again:

```bash
cd ~/District && printf '\nYT_DLP_COOKIES=%s\n' "$PWD/cookies.txt" >> .env
```

Keep your music use personal: YouTube's rules limit using its content outside its own apps. Online hosts often can't use yt-dlp at all, because YouTube blocks most hosting companies, so it works best on your own computer.

---

## Twitch

The **Twitch** page shows live streams, categories and search, and plays them inside District. Twitch asks for a **free key** before it will share its lists. You only do this once. Without a key you can still watch a channel by typing its name in the Twitch search bar.

**1. Turn on two-factor authentication** on your Twitch account (make an account first if you need one): on twitch.tv open **Settings → Security and Privacy**. Your email also has to be verified.

**2. Register your app.** Open https://dev.twitch.tv/console/apps and press **Register Your Application**.

| Box | What to put |
| --- | --- |
| Name | Anything no one else has used, such as `district-yourname` |
| OAuth Redirect URLs | `http://localhost` and then press **Add** |
| Category | **Website Integration** |
| Client Type (if it asks) | **Confidential** |

Press **Create**.

**3. Get the two codes.** Press **Manage** next to your app. Copy the **Client ID**. Then press **New Secret** to get the **Client Secret**. Treat the secret like a password: don't send it to anyone or put it on GitHub.

**4. Give them to District.** Stop District (**Ctrl + C**), then:

```bash
cd ~/District && npm run twitch:setup
```

Paste each one when it asks (**Ctrl + Shift + V** pastes in the Terminal). The secret stays hidden while you paste, so it is normal to see nothing. Press **Enter** after each.

**5. Start District again:**

```bash
npm start
```

Open District at **http://localhost:3000**. Twitch only lets its player run there or on an `https` website.

The video plays in Twitch's own player, straight from Twitch. If your network blocks it, press **Open on Twitch** to load Twitch's website through District's proxy instead (which does not work for every site every time).

---

## Hosted AI (optional)

The **AI** page works without any setup: it has small models that run on your own device, and **Settings → AI → Your own AI sources** accepts any OpenAI-style service with your own key.

The **hosted** models (Groq, Cloudflare, NVIDIA) are different. They run on three Cloudflare Workers, which are not included in this repository. If you have the addresses of those Workers, District's server can talk to them for you, and the addresses are never sent to a browser.

1. Stop District (**Ctrl + C**) and make your settings file:

   ```bash
   cd ~/District && cp -n .env.example .env
   ```

2. Add the three addresses. Change the three example addresses to the real ones **before** you press Enter:

   ```bash
   cd ~/District && sed -i '/^AI_WORKER_\(GROQ\|CLOUDFLARE\|NVIDIA\)=/d' .env && printf '\n%s\n%s\n%s\n' 'AI_WORKER_GROQ=https://example-groq.workers.dev' 'AI_WORKER_CLOUDFLARE=https://example-cloudflare.workers.dev' 'AI_WORKER_NVIDIA=https://example-nvidia.workers.dev' >> .env
   ```

3. Start District with `npm start`. A list of models on the **AI** page means it works.

**Keep strangers off the Workers.** A line such as `AI_WORKER_KEY=make-up-a-long-secret` in `.env` makes District send that secret with each request (as `Authorization: Bearer …`), so a Worker can be set to refuse any request without it.

**The daily count.** The bar at the top of the AI page counts the hosted AI requests of everyone together and resets at 00:00 UTC. It stops at 5,000 a day, and one visitor can send 750 of those. To pick other numbers, add lines such as `AI_DAILY_LIMIT=3000` or `AI_PERSON_LIMIT=300` to `.env` (`0` means no limit), then restart District. The count is kept in the `data` folder.

**Running your own copy without those Workers?** If the code has a front door address built in, the hosted models work with no setup. On-device models and your own AI sources always work. To use a different AI service, point the third address, `AI_WORKER_NVIDIA`, at any OpenAI-style service and put that service's key in `AI_WORKER_KEY`. Fill in only that address, so the key goes to no other. Its models appear on the AI page under **NVIDIA**, and the key stays on your server.

Never put `.env` on GitHub. It is already on the "do not upload" list, so `git` skips it.

### Letting other copies use your AI (the front door)

This is for whoever owns the three AI Workers. A **front door** is a fourth, small Worker. Copies of District talk only to it, and it talks to your three privately. It stops anyone using more than you allow:

- **5,000 chats a day in total**, for every site together. This can't be passed.
- **750 a day for each outside site or person**, so one of them can't take everything.

It also counts how many people use District on all sites together, which the home page shows under the app shortcuts.

Set it up in the [Cloudflare dashboard](https://dash.cloudflare.com):

1. **Workers & Pages → Create**, pick the **Hello World** Worker, name it (for example `district-door`) and press **Deploy**.
2. Press **Edit code**, delete what's there, paste all of [`front-door/worker.js`](front-door/worker.js), and press **Deploy**.
3. In that Worker's **Settings → Bindings**, add three **Service bindings** named `GROQ`, `CLOUDFLARE` and `NVIDIA`, each pointing at the matching AI Worker.
4. Under **Storage & Databases → D1**, create a database (any name). Back in the front door's **Settings → Bindings**, add it as a **D1 database** named `DB`.
5. In **Settings → Variables and Secrets**, add a **Secret** named `MY_SITE_KEY`: a long password you make up. If your `.env` has an `AI_WORKER_KEY` line, add its value as a Secret named `WORKER_KEY` too.
6. Open the front door's address in your browser. `groq`, `cloudflare`, `nvidia` and `database` should all say `ok`, and `limits` shows the two numbers above.

Then use it:

- Put the front door's address in `FRONT_DOOR` near the top of `server/front.js`, so every copy uses it.
- On your own site, remove the `AI_WORKER_…` lines from `.env` and add `AI_FRONT_KEY=` followed by the password from step 5.
- **Last, switch off the three AI Workers' public addresses:** on each one, **Settings → Domains & Routes → workers.dev → Disable** (and **Preview URLs**, if that's on). Now only the front door can reach them, even for someone who guesses their names. Don't do this if something else of yours uses those addresses.

To change the limits, add variables named `DAILY_LIMIT` or `SITE_LIMIT` to the front door. The front door's address is public, so make sure it doesn't contain your real name.

---

## Put it online (optional)

District needs a host that keeps a Node.js server running. GitHub Pages, Netlify and Vercel will not work.

Before you start, know that:

- There is no password. Anyone with the link can use the proxy and the hosted AI, and that traffic comes from your server.
- Some hosts don't allow proxy sites. They may remove your site or suspend your whole account, so read their rules first.

**On Render**

> **Warning: your account could be suspended.** District includes a web proxy, and Render's [rules](https://render.com/acceptable-use) don't allow using its service to get past network blocks. Render can suspend an account without warning you first. If you can't afford to lose the account, don't put District there.

1. Sign in at [render.com](https://render.com) and choose **New → Web Service**.
2. Connect this repository (or your own copy of it): `https://github.com/f1okc/District`
3. Set **Build command** to `npm install` and **Start command** to `npm start`.
4. Add any settings from your `.env` under **Environment**.
5. Press the button to create the service. When it finishes, Render gives you an `https://` link.

Render's free plan has limits that matter here: the site goes to sleep after 15 minutes without visitors, its files are wiped when it does (so the daily AI count starts again), and Render may suspend a free service that sends unusually large amounts of traffic.

**On your own server or another host**

- Run `npm install`, then `npm start`. Node.js 22 or newer is needed.
- If the host doesn't set `PORT` itself, add `HOST=0.0.0.0` to `.env` so other computers can reach the site.
- Visitors must open it with `https://`. Browsers won't run the proxy on a plain `http://` address (except `localhost`).
- If something like nginx sits in front of District, let it pass WebSocket connections through.

**More than one site:** repeat the steps for each. Every copy keeps its own settings and its own AI count.

---

## No Linux? Use Codespaces

GitHub Codespaces gives you a Terminal in a browser tab. You need a free GitHub account.

1. Open [github.com/f1okc/District](https://github.com/f1okc/District).
2. Press **Code → Codespaces → Create codespace on main**.
3. In the Terminal that opens, run:

   ```bash
   npm install && npm start
   ```

4. Press **Open in Browser** when it says port 3000 is available.

---

## Troubleshooting

First, this lists anything that is missing:

```bash
cd ~/District && npm run check
```

| Problem | Try this |
| --- | --- |
| `npm: command not found` | Redo step 2 of [Get it running](#get-it-running). |
| `destination path 'District' already exists` | It is already downloaded. Use [Update it](#update-it) instead. |
| npm reports **2 high severity vulnerabilities** | This comes from a library inside the older proxy engine, Ultraviolet. **Don't** run `npm audit fix --force`: it replaces Ultraviolet with a different version that District wasn't built for. |
| `EADDRINUSE` (port already in use) | District is probably already running in another Terminal. Close that one, or use another port: `PORT=3001 npm start`, then open `http://localhost:3001`. |
| `localhost:3000` won't open | Press **Ctrl + C**, run `HOST=0.0.0.0 npm start`, and open it again. |
| "This needs the District server" | The page was opened without the server. Run `npm start` and use `http://localhost:3000`. |
| A site loads blank or broken | Try another **Proxy Engine** in Settings → Privacy. Some sites block proxies, and some only work in one engine. |
| A site stays on a loading screen | The ad blocker may be blocking an ad the site waits for. In **Settings → Privacy → Ad blocker**, press **Let through** next to that ad server, or switch the blocker off. |
| An extension does nothing | Extensions only run on pages opened with **Scramjet**, and only in tabs opened after you added them. |
| "The extension engine is not installed" | Run `npm install` again. |
| Twitch shows a setup message | Add the free key: see [Twitch](#twitch). |
| A Twitch stream won't play | Open District at `http://localhost:3000`. If your network blocks the player, press **Open on Twitch**. |
| Music says yt-dlp isn't installed | See [Music with yt-dlp](#music-with-yt-dlp). |
| `git pull` says your local changes would be overwritten | A file in the folder was edited. Run `git stash`, then update again. |
