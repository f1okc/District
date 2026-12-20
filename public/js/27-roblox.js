/* Roblox: a page that opens Roblox's own browser client (served by District at /blox/, see server/roblox.js).
   The game itself has to run in a tab of its own: it needs memory shared between threads, which a page inside a frame can't have.
   So this page checks that Roblox is installed, and opens /blox/ in a new tab. */
const ROBLOX_SETUP_CMD = 'cd ~/District && npm run roblox:install';
luSym('blocks');   // the sidebar button uses this icon
let robloxReady = false;

/* "920587237", "roblox.com/games/920587237/Some-Name", "...?placeId=920587237" -> "920587237" (or '') */
function robloxPlaceId(v) {
  const s = String(v || '').trim(); if (!s) return '';
  if (/^\d{1,16}$/.test(s)) return s;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
    if (!/(^|\.)roblox\.com$/i.test(u.hostname)) return '';
    const q = u.searchParams.get('placeId'); if (q && /^\d{1,16}$/.test(q)) return q;
    const m = /\/(?:games|experiences)\/(?:start\/)?(\d{1,16})(?:\/|$)/.exec(u.pathname); return m ? m[1] : '';
  } catch { return ''; }
}
/* Opens /blox/ (optionally at one game) in a new tab. A real link click keeps the browser from calling it a pop-up. */
function robloxOpen(placeId) {
  const a = document.createElement('a'); a.href = '/blox/' + (placeId ? '?placeId=' + encodeURIComponent(placeId) : ''); a.target = '_blank'; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
}

function buildRoblox(root) {
  const wrap = mk('div', 'rb'), head = mk('header', 'sp-head'), h2 = mk('h2'), lead = mk('p');
  h2.textContent = 'Roblox'; lead.textContent = 'Play Roblox in a new tab, using Roblox’s own browser version. It runs through District’s tunnel, so it can work where the Roblox site is blocked.';
  head.append(h2, lead);

  /* 1. is it installed? */
  const stat = mk('section', 'card rb-card'), sh = mk('h3'), sp = mk('p'), slot = mk('div', 'rb-slot'), again = mk('button', 'btn rb-again');
  again.type = 'button'; again.append(svg('i-refresh-cw'), 'Check again'); luSym('refresh-cw');
  stat.append(sh, sp, slot);

  /* 2. play */
  const play = mk('section', 'card rb-card'), ph = mk('h3'), pp = mk('p'), form = mk('form', 'rb-form'), field = mk('input', 'txt'), go = mk('button', 'cta rb-go'), lau = mk('button', 'btn rb-launch');
  ph.textContent = 'Play a game'; pp.textContent = 'Paste a game link or its number. Leave it empty and press the second button to search for a game inside Roblox’s own launcher.';
  field.type = 'text'; field.placeholder = 'roblox.com/games/… or a game number'; field.autocomplete = 'off'; field.spellcheck = false; field.setAttribute('aria-label', 'Roblox game link or number');
  go.type = 'submit'; go.append(svg('i-gamepad-2'), 'Play in a new tab'); luSym('gamepad-2');
  lau.type = 'button'; lau.append(svg('i-search'), 'Open the Roblox launcher'); luSym('search');
  const row = mk('div', 'rb-row'); row.append(go, lau); form.append(field, row); play.append(ph, pp, form);

  /* 3. before you play */
  const info = mk('section', 'card rb-card'), ih = mk('h3'), ul = mk('ul', 'rb-list');
  ih.textContent = 'Before you play';
  [
    ['i-log-in', 'You need to sign in to Roblox.', 'The easy way: open roblox.com in a District tab (Scramjet works best), choose “Email me a One Time Code” to sign in, then press Sign in on the Roblox tab. Or paste your .ROBLOSECURITY cookie there. It stays in this browser and only goes to Roblox. Never paste it anywhere else, and never share it with anyone.'],
    ['i-gauge', 'It needs a fairly fast computer.', 'Close your other tabs first. A Chromebook may run it slowly, and some games won’t run well.'],
    ['i-triangle-alert', 'This is not an official Roblox app.', 'Roblox could warn or limit an account that uses it. Use it at your own risk.'],
    ['i-app-window', 'It opens in its own tab.', 'Roblox needs that to run. Close the tab to leave the game.']
  ].forEach(([ic, b, t]) => {
    luSym(ic.slice(2)); const li = mk('li'), i = mk('span', 'rb-ic'), x = mk('div'), bb = mk('b'), tt = mk('span');
    i.append(svg(ic)); bb.textContent = b; tt.textContent = t; x.append(bb, tt); li.append(i, x); ul.append(li);
  });
  info.append(ih, ul);

  const setPlayable = on => { go.disabled = lau.disabled = field.disabled = !on; play.classList.toggle('rb-off', !on); };
  const cmd = () => {
    const box = mk('div', 'rb-code'), c = mk('code'), cp = mk('button', 'btn rb-copy');
    c.textContent = ROBLOX_SETUP_CMD; cp.type = 'button'; cp.append(svg('i-copy'), 'Copy'); luSym('copy');
    cp.addEventListener('click', () => copyText(ROBLOX_SETUP_CMD, () => toast('Command copied.')));
    box.append(c, cp); return box;
  };
  async function refresh() {
    sh.textContent = 'Checking…'; sp.textContent = ''; slot.replaceChildren(); setPlayable(false); robloxReady = false;
    let st = null;
    try { const r = await fetch('/api/roblox/status', { cache: 'no-store' }); st = r.ok ? await r.json() : null; } catch { st = null; }
    slot.replaceChildren();
    if (!st || !st.ok) {
      sh.textContent = 'Roblox needs the District server';
      sp.textContent = 'This copy of District has no server behind it. Start it with npm start and open the address it prints (the guide shows how).';
      slot.append(again); return;
    }
    if (st.installed) {
      sh.textContent = 'Roblox is ready';
      sp.textContent = st.version ? 'Roblox engine ' + st.version + '. To get a newer one, run the setup command again.' : 'To get a newer engine, run the setup command again.';
      slot.append(cmd(), again); setPlayable(true); robloxReady = true; return;
    }
    sh.textContent = 'Roblox is not set up yet';
    sp.textContent = 'Roblox’s game files (about 255 MB) are not on this computer yet. They download straight from Roblox. Do this once:';
    const ol = mk('ol', 'rb-steps');
    ['In the Terminal, stop District (press Ctrl + C).', 'Copy this command, paste it in the Terminal and press Enter. It takes a few minutes:', 'When it says Done, start District again with npm start, then come back and press Check again.'].forEach((t, i) => {
      const li = mk('li'); li.textContent = t; ol.append(li); if (i === 1) { li.append(cmd()); }
    });
    slot.append(ol, again);
  }
  again.addEventListener('click', refresh);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = field.value.trim(), id = robloxPlaceId(v);
    if (v && !id) { toast('That doesn’t look like a Roblox game link or number.'); field.focus(); return; }
    if (!id) { toast('Paste a game link or number, or press Open the Roblox launcher.'); field.focus(); return; }
    robloxOpen(id);
  });
  lau.addEventListener('click', () => robloxOpen(''));

  wrap.append(head, stat, play, info); root.append(wrap);
  buildRoblox.refresh = refresh; refresh();
}
/* Coming back to the page checks again, but only while it is not set up yet, so a finished install shows up by itself. */
APP_PAGES.roblox = { build: buildRoblox, show() { if (!robloxReady && buildRoblox.refresh && !buildRoblox.busy) { buildRoblox.busy = true; Promise.resolve(buildRoblox.refresh()).finally(() => { setTimeout(() => { buildRoblox.busy = false; }, 3000); }); } } };
el.sideRoblox.addEventListener('click', () => openInternal('district:roblox'));
