# District on a Chromebook: the simple guide

This guide gets District running on your Chromebook, shows you how to test it, and shows how to put it online. Copy each command exactly. Lines that start with `#` are notes, not commands.

**What you are doing:** District is now a real website made of many files, with a small server program that runs the proxies. You will start that server on your Chromebook and open it in Chrome.

---

## Part 1: Get it running

### Step 1. Turn on Linux

Your Chromebook can run a Linux "terminal" next to ChromeOS. This is where the server will run.

1. Open **Settings**.
2. In the search box at the top, type **Linux**.
3. Open **Linux development environment** and press **Turn on**. Pick the default options. It takes a few minutes.
4. A black **Terminal** window opens when it is done.

> **If you don't see the Linux option:** school or work Chromebooks often have it switched off by the admin. Skip to **Plan B: GitHub Codespaces** at the bottom. It does the same thing in your browser.

### Step 2. Update Linux

In the Terminal, paste this and press Enter. If it asks `Do you want to continue?`, type `y`.

```bash
sudo apt update && sudo apt upgrade -y
```

### Step 3. Install Node.js and git

Node.js runs the server. git downloads the code.

```bash
sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Check that it worked:

```bash
node --version
```

You should see `v22` or higher. Anything `v20` or higher is fine.

### Step 4. Download District from GitHub

```bash
git clone https://github.com/nineloavesstudios-hash/District.git
cd District
```

(`cd` means "go into that folder".)

### Step 5. Install what District needs

```bash
npm install
```

This takes a minute or two. You will see some yellow `deprecated` warnings. They are normal. Ultraviolet and bare-mux are marked old by their authors but still work.

### Step 6. Start it

```bash
npm start
```

You will see:

```
District is running.
Open this in your browser:  http://localhost:3000
```

### Step 7. Open it

Open **Chrome** (the normal browser, not the Terminal) and go to:

**http://localhost:3000**

Leave the Terminal window open while you use District. To stop the server, click the Terminal and press **Ctrl + C**. To start it again, type `npm start`.

---

## Part 2: Test that everything works

Go through these in order. Each one tests a different piece.

| # | Do this | You should see |
| --- | --- | --- |
| 1 | Open `http://localhost:3000` | The District home page. |
| 2 | Click the address bar, type `wikipedia.org`, press Enter | Wikipedia opens **inside** District. This is Scramjet. |
| 3 | **Settings → Privacy → Proxy Engine → Ultraviolet.** Open a new tab and go to `wikipedia.org` again | It opens again, this time through Ultraviolet. |
| 4 | Look at the **Proxy Engine** choices again | There are only Automatic, Scramjet and Ultraviolet (older). Rammerhead was removed. If you had picked it before, District switches you to Automatic by itself. |
| 5 | **Music**, search for a song and click it | The song plays. It is looked up and streamed through the proxy. |
| 6 | Click **Extensions** in the quick links row, then the **Site add-ons** tab. Paste `h1{color:red!important}` into the box, type `*://example.com/*` into "Run on", press **Add add-on**. Open `example.com` | The page heading is red. |
| 7 | Open the **Docs** page from the home screen and click a link in it | The docs open. The link opens in a new District tab, through the proxy. |
| 8 | Type a search in the address bar and press Enter | Google's results show inside District. Click a result: it opens **in the same tab**. Switch the little engine icon to DuckDuckGo, Bing, Brave, Startpage or Ecosia and try again. |
| 9 | **Extensions → Discover**, search for `dark reader` and press **Add** (or use the **Installed** tab to paste a link or pick a .crx/.zip file) | It installs, and its icon appears on the toolbar. Open a website in a **new tab** to use it, and click the toolbar button to open its popup. |
| 10 | **Games**, open the **Source** dropdown and pick **Scratch Views**, then click a game | It shows a progress bar while the game downloads through the proxy, then it plays. Scratch games are 10 to 20 MB, so the first one can take a little while. |
| 11 | **Settings → Toolbar.** Switch on **Page zoom**, then press **Add a button** to make one that opens a website | The new buttons appear on the toolbar. |
| 12 | **Settings → Games → Choose game files**, pick any single `.html` file, then open **Games** and choose **My games** in the Source menu | Your file is listed and plays. |
| 13 | **Settings → Advanced → Welcome Tour** | The start-up screen opens. Pick a color in the Look step and the preview changes as you go. |
| 14 | Open the **Contact** page, then **Status and team** | Each check shows a green tick. A red one means something District needs is not working. |
| 15 | Click **Soundboard** in the quick links row and tap a pad | The sound plays. The first tap on each sound downloads it through the tunnel, so it can take a second. Tap the star to favourite it, or add your own clip under **My sounds**. |
| 16 | Open **Settings** and type `proxy` into the search box | Every setting that mentions the proxy shows up, grouped by section. |
| 17 | Press the **microphone** on the home page search bar and say a search (Chrome asks for microphone access the first time) | The words appear in the box and the search runs when you stop talking. Voice uses your browser's own speech service, so it does not go through District's tunnel. |
| 18 | **Games**, then click the small square button next to the search bar (hover first to read what it does). Open **2048** and press an arrow key | The page switches to District Games. The tiles slide. The count says 33 mini-games. Click the button again to go back to the big library. |
| 19 | **Games → Source → Mirror**, or search for `doom` | Mirror results appear last in the source menu. Opening one plays it inside the Games page, through the proxy, with no new tab. |
| 20 | **Settings → Skins** and pick **Vertical tabs** | The tabs move to a column on the left straight away. |
| 21 | **Settings → Experiments → Light or Dark Mode → Light** | District switches to a light look. Reload: it stays light. (It is no longer in the ⋮ menu.) The start-up screen stays dark. |
| 22 | **Settings → Privacy → Tab Disguise**: switch it on, then pick **Classroom** as the preset | The browser tab's name and icon change together. |
| 23 | On the home page, press **+** left of the search bar | A menu offers **Add image** and **AI model**. Add image is greyed out if no image-reading model is available. |
| 24 | **Settings → Privacy → Study Page First**, switch it on, then open a new tab | A plain study page shows first, and District loads about one second later with no input. Switch on **Require an Input** next to it and the page waits until you triple-click its big heading (or type `district`). |
| 25 | Open **Games** twice (go to Music in between) | The order of the games is different each time. Pick a source in the Source menu, click a game: it opens that source's copy. |
| 26 | **Music**, then pick **Audius** at the top | The home page gets a Trending on Audius row. Search adds an On Audius list. A song Audius doesn't have plays through Piped, with a small message. |
| 27 | On the home page, open the search-engine menu (the logo left of the search bar) | A compact two-column list opens right under the button and fits on short screens, with no scrolling of the page. |
| 28 | **Contact → Send a message** | A form with what-it-is-about buttons, subject, an optional email box and the message. No sign-in. |
| 29 | Fill it in with no `SMTP_` lines in `.env` and press the button | It says **Open in my email app**, and your email app opens with the message written. |
| 30 | Set up email (Part 6), run `npm run contact-test`, restart, send a message | It says **Message sent**, and the email arrives in your inbox. |
| 31 | Send four messages quickly | The fourth one says to wait a while (the limit per person). |
| 32 | **Games → District Games** | The same header, genre chips, Popular row and cover cards (with initials) as the web games page. |
| 33 | **Games → District Games → Word Guess**, type `zzzzz` and press Enter | It says that word isn't in the word list and doesn't use up a try. |
| 34 | **Settings → Experiments → Light or Dark Mode → Light** | District turns light. It is no longer in the ⋮ menu. |

If a site won't load in one engine, try another. Different engines work on different sites. That is the whole point of having three.

---

## Part 3: Add your own AI key (optional)

You can chat with AI using your own free key. Pick one (or all three):

| Service | Get a key here |
| --- | --- |
| Groq | https://console.groq.com/keys |
| Google Gemini | https://aistudio.google.com/apikey |
| OpenRouter | https://openrouter.ai/keys |

1. In the Terminal, in the District folder, make your settings file:
   ```bash
   cp .env.example .env
   nano .env
   ```
2. Paste your key after the `=` sign, like `GROQ_API_KEY=your-key-here`.
3. Press **Ctrl + O**, then **Enter** to save, then **Ctrl + X** to leave.
4. Stop the server (**Ctrl + C**) and start it again (`npm start`).
5. Open the **AI** page. Your models show up under the **My Groq**, **My Gemini** or **My OpenRouter** tab of the model picker.

**Never put your keys on GitHub.** The `.env` file is already on the "do not upload" list (`.gitignore`), so `git` will skip it.

---

## Part 4: Change things and save them to GitHub

When you change a file, send it to GitHub like this:

```bash
git add .
git commit -m "Describe what you changed"
git push
```

The first `git push` asks you to sign in to GitHub. Use a **personal access token** as the password (GitHub → Settings → Developer settings → Personal access tokens), or sign in with the browser if it offers.

To get updated proxy versions later:

```bash
npm update
```

Then test both engines again (Part 2).

---

## Part 5: Put it online (optional)

District needs a host that runs a Node.js server all the time. **GitHub Pages and Netlify (static) will not work.**

**Vercel is not supported.** Vercel runs your code in short bursts, one request at a time. Vercel added WebSocket support in beta in mid-2026, but each connection is cut off when the function's time limit is reached, and District's server (the tunnel and the accounts files) is built to run non-stop. It has not been tested on Vercel, so treat it as unsupported. Use your Chromebook, Codespaces or Render instead.

**Render** is the easiest place to start:

1. Make an account at https://render.com and click **New → Web Service**.
2. Connect your GitHub and pick this repository.
3. Settings:
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
4. Under **Environment**, add your AI keys, the same names as in `.env`. (To get contact messages by email, also add the `SMTP_` lines. Read Part 6.)
5. Press **Create Web Service**. When it finishes, Render gives you a link.

Before you do this, remember:
- **Check the host's rules.** Some hosts do not allow proxy sites. They may stop your site.
- **Free hosts go to sleep** when nobody visits, so the first load after a break is slow.
- **Contact messages by email** need the `SMTP_` lines in your host's Environment settings. Read Part 6. Nothing needs to be saved on the server for that.
- **Anyone with the link can use your proxy and your AI key's free quota.** Keep the link private.

Scramjet and Ultraviolet need a secure connection (`https://`) or `localhost`. Hosts like Render give you `https://` automatically.


---

## Part 6: The Contact form and email (what you have to do)

The Contact page has a form. There are no accounts. When someone sends a message, District **emails it to you**. For that it needs a mail account it is allowed to send from. This part sets that up. It takes about ten minutes.

**If you skip this part, nothing breaks.** The form still works: its button becomes **Open in my email app**, which opens the visitor's own email with the message already written. You just don't get messages sent straight to you.

### Set it up with Gmail (about ten minutes)

Use a Gmail address that is only for the site if you can. Make a new one if you like (a free address is fine).

1. Sign in to that Google account and turn on **2-Step Verification**: open `https://myaccount.google.com/security`. Google only gives out app passwords when it is on.
2. Open `https://myaccount.google.com/apppasswords`. Type a name like `District` and press **Create**. Google shows a password of 16 letters. Copy it. (You can't see it again later, but you can make a new one.)
3. In the Terminal, in the District folder, paste these lines **one block at a time**. Change `your-address@gmail.com` to the Gmail address, and `the-16-letters` to the app password with no spaces:
   ```
   cp -n .env.example .env
   sed -i '/^SMTP_/d' .env
   echo "SMTP_HOST=smtp.gmail.com" >> .env
   echo "SMTP_PORT=465" >> .env
   echo "SMTP_USER=your-address@gmail.com" >> .env
   echo "SMTP_PASS=the-16-letters" >> .env
   ```
   By default the messages arrive in that same Gmail inbox. To send them somewhere else, add `echo "CONTACT_TO=other-address@example.com" >> .env`.
4. Test it:
   ```
   npm run contact-test
   ```
   It says **Done. A test email was sent.** Look in the inbox (and the spam folder). If it says something else, it explains what to fix. The usual cause is a wrong app password.
5. Stop District (**Ctrl + C**) and start it again with `npm start`. Open **Contact → Send a message**. The button says **Send message** (not "Open in my email app"). Send yourself one to check.

### Other mail services

Any service that gives you SMTP details works (Outlook, Brevo, Mailgun, Resend and others). Put their values in the same four lines: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`. Port `465` goes with `SMTP_SECURE=true` (it is the default for 465). Port `587` needs `SMTP_SECURE=false`.

### If you put District online

- Put the same `SMTP_` lines into your host's **Environment** settings (Part 5), the same names as in `.env`. Nothing is stored on the server, so this works on hosts that don't keep files, too.
- Anyone who finds the site can use the form, so District limits it: three messages per person per hour, ten per day, and 100 for the whole site per day (change that with `CONTACT_MAX_PER_DAY`). A hidden box on the form catches most robots.
- Gmail lets a normal account send about 500 emails a day, so those limits keep you well under it.

### Looking after people's information

The message goes through your mail provider to your inbox. District does not keep a copy and does not write it to a log. If a visitor typed their email address, it is in the email so you can answer them. If you run the site for other people (especially children at a school), tell them that, and check what your school or country requires.

### If it doesn't work

| What you see | What to do |
| --- | --- |
| The button says **Open in my email app** | District doesn't have working mail settings. Run `npm run contact-test` and read what it says. Then restart District. |
| `contact-test` says the login was refused | The app password is wrong, or 2-Step Verification is off. Make a new app password and redo step 3. |
| `contact-test` works but nothing arrives | Look in the spam folder of the `CONTACT_TO` address (or the Gmail address, if you didn't set one). |
| Someone says "You sent a few messages already" | That is the limit per person. It clears after an hour. |

---

## Plan B: GitHub Codespaces (no Linux needed)

Codespaces gives you the same Terminal, in a browser tab.

1. Open your repository on github.com.
2. Press the green **Code** button → **Codespaces** → **Create codespace on main**.
3. Wait for the editor to load. Open its Terminal (**Terminal → New Terminal**).
4. Type:
   ```bash
   npm install
   npm start
   ```
5. A pop-up says "Your application running on port 3000 is available". Click **Open in Browser**.

Scramjet and Ultraviolet work this way.

---

## Troubleshooting

| Problem | Try this |
| --- | --- |
| `npm: command not found` | Redo Step 3. |
| `EADDRINUSE` or "port already in use" | Something is already using the port. Close the old Terminal, or start on another port: `PORT=3001 npm start`, then open `http://localhost:3001`. |
| `localhost:3000` doesn't open | In the Terminal press **Ctrl + C**, then run `HOST=0.0.0.0 npm start`. Open `http://localhost:3000` again. |
| A site loads blank or broken | Try another **Proxy Engine** in Settings → Privacy. Some sites block proxies completely, and some work in only one engine. |
| It says the proxy "needs the District server" | You opened the page without the server. Start it with `npm start` and open `http://localhost:3000`. |
| The Contact button says "Open in my email app" | Email isn't set up yet. See Part 6, then run `npm run contact-test`. |
| Ultraviolet is slow or breaks on a site | Its makers have retired it. Use Scramjet. If a page fails in Ultraviolet, the error screen has a **Try Scramjet** button. |
| A Scratch Views game won't download | The game files are big. Check the server is running and try again. District tries three CDNs in turn. If your network blocks all of them, the game can't load. |
| Music, videos or search hints say they can't load | They all go through the District server. Check that `npm start` is still running and that you opened `http://localhost:3000` (not a saved copy of the page). Piped and Invidious servers also go down sometimes, so try again later. |
| "The extension engine is not installed" | Run `npm install` again, or `node scripts/build-sapphire.mjs`. |
| An extension installs but does nothing | Extensions only work in pages opened with the **Scramjet** engine, and only in tabs opened after you installed it. Try a new tab. |
| After an update, a proxy stopped working | Proxy projects change fast. Try the other engines, and look for new versions with `npm update`. |
| You want to check your setup | Run `npm run check`. It lists anything that needs fixing. |
