# District guide

How to run District on a Chromebook, check that it works, and fix the usual problems. Copy each command exactly, one block at a time. District is a real website with a small server behind it, so you start the server in a Terminal and open it in Chrome.

Contents: [Get it running](#get-it-running) · [Update it](#update-it) · [Check it works](#check-it-works) · [Hosted AI](#hosted-ai-optional) · [Music with yt-dlp](#music-with-yt-dlp) · [Console games](#console-games) · [Put it online](#put-it-online-optional) · [Troubleshooting](#troubleshooting)

---

## Get it running

**1. Turn on Linux.** Open ChromeOS **Settings**, search for **Linux**, open **Linux development environment** and press **Turn on**. It takes a few minutes, then a black **Terminal** window opens.

> No Linux option? School and work Chromebooks often have it switched off. Use [GitHub Codespaces](#no-linux-use-codespaces) instead.

**2. Install Node.js and git.** Paste this into the Terminal and press Enter. If it asks `Do you want to continue?`, type `y`.

```bash
sudo apt update && sudo apt install -y git curl && curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
```

Check it with `node --version`. Anything `v20` or higher is fine.

**3. Download District and install it.**

```bash
git clone https://github.com/f1okc/District.git
cd District
npm install
```

This takes a few minutes. Yellow `deprecated` warnings are normal. It also downloads two helpers (yt-dlp for music and the console games engine); if one fails the site still works.

**4. Start it.**

```bash
npm start
```

**5. Open it.** In Chrome (not the Terminal) go to **http://localhost:3000**.

Leave the Terminal open while you use District. To stop it, click the Terminal and press **Ctrl + C**. To start it again later:

```bash
cd ~/District && npm start
```

---

## Update it

Stop the server (**Ctrl + C**), then:

```bash
cd ~/District && git pull && npm install && npm start
```

---

## Check it works

Try these in order. Each tests a different part.

| Do this | You should see |
| --- | --- |
| Type `wikipedia.org` in the address bar | Wikipedia opens **inside** District. |
| **Settings → Privacy → Proxy Engine**, pick another engine, and open a page again | It still loads. Different engines work on different sites. |
| Search for something in the address bar | Results open in the same tab. The small icon on the left switches search engine. |
| **Games**, then open any game | It plays. Pick a **Source** to open that source's copy. |
| **Games → Source → Homebrew Consoles**, open a game and press **Play** inside it | An old console or computer game starts, with sound. The arrow keys, Z and X are the buttons. |
| **Music**, search for a song and click it | It plays. Drag the progress bar to skip. |
| **Extensions → Discover**, search `dark reader` and press **Add** | Its icon appears on the toolbar. Use it in a **new tab**. |
| **Soundboard**, tap a pad | The sound plays. The first tap on each sound loads it, so give it a second. |
| Press **Ctrl + K** and type `games` | A box opens with Games first. Enter opens it. |
| **Contact → Status** | Every check has a green tick. A red one means something District needs isn't working. |

If something fails, see [Troubleshooting](#troubleshooting). **Contact → Status → Test websites** also tests a list of real sites through each engine and tells you which ones work.

---

## Hosted AI (optional)

The **AI** page always has small on-device models, and **Settings → AI → Your own AI sources** takes any OpenAI-style service with your own key (saved only in your browser). The hosted models (Groq, Cloudflare, NVIDIA) run on three Cloudflare Workers. District's server talks to them for you, so their addresses are never sent to a browser or stored in the repository. You tell the server where they are in `.env`:

1. Make your settings file:

   ```bash
   cd ~/District && cp -n .env.example .env
   ```

2. Put each Worker's address in it. Replace the three addresses with yours:

   ```bash
   sed -i 's#^AI_WORKER_GROQ=.*#AI_WORKER_GROQ=https://your-groq-worker.workers.dev#' .env
   sed -i 's#^AI_WORKER_CLOUDFLARE=.*#AI_WORKER_CLOUDFLARE=https://your-cloudflare-worker.workers.dev#' .env
   sed -i 's#^AI_WORKER_NVIDIA=.*#AI_WORKER_NVIDIA=https://your-nvidia-worker.workers.dev#' .env
   ```

3. Stop the server (**Ctrl + C**) and run `npm start` again. A model list that shows up on the **AI** page means it works.

**Keep strangers off your Workers.** Add a line like `AI_WORKER_KEY=make-up-a-long-secret` to `.env`. District sends it to the Workers as `Authorization: Bearer …`, so each Worker can refuse any request that doesn't carry it.

Never put these on GitHub. `.env` is already on the "do not upload" list, so `git` skips it.

---

## Music with yt-dlp

Music plays full songs from YouTube Music and SoundCloud using a free program called **yt-dlp**. `npm install` fetches it for you. Without it, Music still works through free public servers, which are slow or down a lot.

To fetch or update it yourself, stop District and run:

```bash
cd ~/District && npm run music:install && npm start
```

Look for **Music: yt-dlp ... is ready.** in the text it prints. Then open **Music**, search for a song and click it. The first song can take 5 to 10 seconds.

- **Songs stopped playing?** An old yt-dlp is the usual reason, because YouTube changes often. Run the command above again.
- **Not sure what is wrong?** **Settings → Music → Check Music Sources → Run check** tests each step and says which one fails in plain words. `npm run music:test` does the same from the Terminal.
- **"YouTube wants proof you're not a robot"** means YouTube has blocked your internet address for a while. Wait and try again. If it keeps happening, you can give yt-dlp a `cookies.txt` file from a **spare** Google account (never your main one) saved as `~/District/cookies.txt`, then run `echo 'YT_DLP_COOKIES=/home/YOURNAME/District/cookies.txt' >> .env` (replace `YOURNAME` with what `whoami` prints) and restart.
- **Online hosts** often can't use yt-dlp, because YouTube blocks most hosting addresses. It works best on your own computer. District plays a song while you listen and deletes any temporary copy after about 20 minutes. YouTube's rules limit using its videos outside its own apps, so keep this for your own listening.

---

## Console games

The **Homebrew Consoles** source in Games holds about 430 free games for NES, SNES, Game Boy, Game Boy Advance, Genesis, Master System, Atari 2600, Commodore 64 and ZX Spectrum, plus **Freedoom**, two complete free first-person shooters. They are played by [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), which `npm install` downloads (about 50 MB, into the `emulatorjs` folder).

- Press **Play** inside the game to start it. The ZX Spectrum loads from a virtual tape, so give it about twenty seconds.
- You can add a console game file of your own in **Settings → Games**. It stays in your browser.
- If the source is missing, the download didn't finish. Run `npm run emulator:install` and restart.
- Only free games are included, with no commercial games and no BIOS files.

---

## Put it online (optional)

District needs a host that runs a Node.js server all the time. GitHub Pages, Netlify (static) and Vercel will not work.

**Render** is the easiest: create a **Web Service** from this repository, with **Build command** `npm install` and **Start command** `npm start`, and add the `AI_WORKER_…` settings under **Environment**. When it finishes, Render gives you an `https://` link, which the proxy engines need.

Before you do:

- Some hosts don't allow proxy sites and may stop yours, so check their rules.
- Free hosts go to sleep when nobody visits, so the first load is slow.
- Anyone with the link can use your proxy and your AI key's free quota. Keep the link private.

---

## No Linux? Use Codespaces

Codespaces gives you the same Terminal in a browser tab. On your repository on github.com, press **Code → Codespaces → Create codespace on main**, open its Terminal, then run:

```bash
npm install
npm start
```

Click **Open in Browser** when it says port 3000 is available.

---

## Troubleshooting

| Problem | Try this |
| --- | --- |
| `npm: command not found` | Redo step 2 of [Get it running](#get-it-running). |
| `EADDRINUSE` (port already in use) | Close the old Terminal, or use another port: `PORT=3001 npm start` and open `http://localhost:3001`. |
| `localhost:3000` won't open | Press **Ctrl + C**, run `HOST=0.0.0.0 npm start`, and open it again. |
| A site loads blank or broken | Try another **Proxy Engine** in Settings → Privacy. Some sites block proxies, and some only work in one engine. |
| "This needs the District server" | You opened the page without the server. Run `npm start` and use `http://localhost:3000`. |
| A game stays on a loading screen | The ad blocker may be blocking an ad it waits for. In **Settings → Privacy → Ad blocker** press **Let through** next to that ad server, or switch the blocker off. |
| An extension does nothing | Extensions only run on pages opened with **Scramjet**, and only in tabs opened after you installed them. |
| "The extension engine is not installed" | Run `npm install` again. |
| Music says yt-dlp isn't installed | See [Music with yt-dlp](#music-with-yt-dlp). |
| Console games are missing | Run `npm run emulator:install`, then restart. |
| Something stopped working after an update | Run `npm install`, then try the other proxy engines. `npm run check` lists anything that needs fixing. |
