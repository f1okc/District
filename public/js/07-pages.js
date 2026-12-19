/* Contact page */
const TEAM = [{ name: 'BreadCat', role: 'Owner' }];
const CONTACT_WAYS = [
  { icon: 's-mail', label: 'Email', blurb: 'Send a message straight to the inbox.', handle: 'nineloavesstudios@gmail.com', href: 'mailto:nineloavesstudios@gmail.com', copy: 'nineloavesstudios@gmail.com', done: 'Email address copied.' },
  { icon: 'b-github', label: 'GitHub', blurb: 'Browse the code and projects.', handle: 'nineloavesstudios-hash', href: 'https://github.com/nineloavesstudios-hash', copy: 'https://github.com/nineloavesstudios-hash', done: 'GitHub link copied.' },
  { icon: 'b-youtube', label: 'YouTube', blurb: 'Watch videos from the channel.', handle: '@BredCatYT', href: 'https://www.youtube.com/@BredCatYT', copy: 'https://www.youtube.com/@BredCatYT', done: 'YouTube link copied.' }
];
function ctCopyBtn(text, done, label) {
  const b = mk('button', 'ct-copy'); b.type = 'button'; b.title = 'Copy'; b.setAttribute('aria-label', 'Copy ' + label); b.append(svg('i-copy'));
  b.addEventListener('click', () => copyText(text, () => {
    toast(done); b.classList.add('ok'); b.replaceChildren(svg('i-check'));
    setTimeout(() => { b.classList.remove('ok'); b.replaceChildren(svg('i-copy')); }, 1600);
  }));
  return b;
}
function ctWay(w) {
  const c = mk('article', 'ct-way'), ic = mk('span', 'ct-ico'), h = mk('h3'), a = mk('a', 'ct-link'), p = mk('p'), v = mk('div', 'ct-val'), t = mk('span'), go = mk('span', 'ct-go');
  a.href = w.href; a.textContent = w.label; if (!w.href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  h.append(a); p.textContent = w.blurb; t.textContent = w.handle; t.title = w.handle; ic.append(svg(w.icon)); go.append(svg('s-right'));
  v.append(t, ctCopyBtn(w.copy, w.done, w.label)); c.append(ic, go, h, p, v); return c;
}
/* A message someone else (like the docs) wants the Contact form to start with */
let ctPrefill = null;
const CT_KINDS = [['question', 'Question', 'i-circle-help'], ['bug', 'Bug report', 'i-bug'], ['idea', 'Idea', 'i-lightbulb'], ['other', 'Something else', 'i-message-circle']];
const CT_FAQ = [
  ['A game won’t load', 'Try another source from the source menu at the top of the Games page. Some games only work in one source. If none load, check the Status tab here: it shows if the game library or the tunnel is down.', ['Open Games', 'district:games']],
  ['A website is blank or won’t open', 'Some sites block proxies. Switch the proxy engine in Settings, under Privacy, and try again. Scramjet is the best first choice. Sites that need you to sign in often work better with Rammerhead.', ['Open Settings', 'district:settings']],
  ['How do I add a Chrome extension?', 'Open the Extensions page, search for it, and press Add. You can also drop a .crx or .zip file there. Its button shows up on the toolbar, and you can pin or hide it from the puzzle menu. Some extensions need browser features District doesn’t have and won’t work.', ['Open Extensions', 'district:extensions']],
  ['Does District keep my data on a server?', 'No. There are no accounts. Your settings, bookmarks and history stay in this browser. The server only passes your requests along. AI keys you type into Settings are saved in this browser only.', null],
  ['How do I start over?', 'In Settings, open Advanced and press Reset All Settings. It clears everything District saved in this browser and reloads the page. You can run the Welcome Tour again from the same place.', ['Open Settings', 'district:settings']],
  ['Where can I find out how things work?', 'The docs explain every page, shortcut and setting, and they have a search box at the top of the side list.', ['Open the docs', DOCS_URL]]
];
function ctReport(kind, name, from, text, tech) {
  const label = (CT_KINDS.find(k => k[0] === kind) || CT_KINDS[0])[1];
  const lines = [text.trim(), ''];
  if (name) lines.push('From: ' + name);
  if (from) lines.push('Reply to: ' + from);
  if (tech) lines.push('', '--- Technical details ---', ...ctTech());
  return { subject: 'District: ' + label, body: lines.join('\n') };
}
function ctTech() {
  const t = (typeof checksSummary === 'function' ? checksSummary() : '') || 'not run yet';
  return ['District: ' + (document.documentElement.dataset.version || 'web'), 'Browser: ' + navigator.userAgent, 'Window: ' + innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1) + 'x', 'Proxy engine: ' + prefs.proxyEngine, 'Search engine: ' + defEngine, 'Server checks: ' + t];
}
function buildContact() {
  ['send', 'at-sign', 'circle-help', 'activity', 'bug', 'lightbulb', 'message-circle', 'circle-help', 'copy', 'check', 'external-link', 'refresh-cw', 'circle-check', 'circle-x', 'triangle-alert', 'mail', 'github', 'chevron-down'].forEach(luSym);
  const app = el.ctApp, rail = mk('nav', 'exa-rail'), main = mk('div', 'exa-main'), panels = {}, navs = {};
  rail.setAttribute('aria-label', 'Contact sections');
  const h1 = mk('h1'), lead = mk('p', 'exa-lead'); h1.textContent = 'Contact'; lead.textContent = 'Questions, bugs and ideas are welcome. Here is the quickest way to reach the people behind District.'; rail.append(h1, lead);
  const defs = [['message', 'Send a message', 'i-send'], ['online', 'Find us online', 'i-at-sign'], ['faq', 'Quick answers', 'i-circle-help'], ['status', 'Status and team', 'i-activity']];
  const pick = id => { Object.entries(navs).forEach(([k, b]) => { b.classList.toggle('on', k === id); b.setAttribute('aria-current', k === id ? 'page' : 'false'); }); Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== id; }); main.scrollTop = 0; if (id === 'status' && typeof checksRender === 'function') checksRender(); };
  defs.forEach(([id, label, ic]) => {
    const b = mk('button', 'exa-nav'); b.type = 'button'; b.append(svg(ic), label); b.addEventListener('click', () => pick(id)); rail.append(b); navs[id] = b;
    const pn = mk('section', 'exa-panel'); pn.hidden = true; panels[id] = pn; main.append(pn);
  });
  const mail = CONTACT_WAYS.find(w => w.href.startsWith('mailto:')), ph = (t, d) => { const x = mk('div', 'exa-ph'), a = mk('h2'), b = mk('p'); a.textContent = t; b.textContent = d; x.append(a, b); return x; };

  /* send a message */
  const f = mk('form', 'ct-form'), kinds = mk('div', 'ct-kinds'), name = mk('input', 'txt'), from = mk('input', 'txt'), text = mk('textarea', 'txt'), techBox = chk('Include technical details (browser, window size, proxy engine). No history or personal data.', false), tech = techBox.input, prev = mk('pre', 'ct-prev'), acts = mk('div', 'ct-acts'), note = mk('p', 'ct-note'), err = mk('p', 'ct-err');
  let kind = 'question'; kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'What is this about?');
  const kindBtns = CT_KINDS.map(([id, label, ic]) => { const b = mk('button', 'exa-chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.append(svg(ic), label); b.addEventListener('click', () => setKind(id)); b.dataset.k = id; kinds.append(b); return b; });
  const setKind = id => { kind = id; kindBtns.forEach(b => { const on = b.dataset.k === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); if (id === 'bug') tech.checked = true; paintPrev(); };
  name.type = 'text'; name.placeholder = 'Your name (optional)'; name.maxLength = 60; name.setAttribute('aria-label', 'Your name'); name.autocomplete = 'off';
  from.type = 'email'; from.placeholder = 'Your email, if you want a reply (optional)'; from.maxLength = 100; from.setAttribute('aria-label', 'Your email'); from.autocomplete = 'off';
  text.placeholder = 'What would you like to tell us? For a bug, say what you did and what happened.'; text.maxLength = 3000; text.rows = 7; text.setAttribute('aria-label', 'Your message');
  techBox.classList.add('ct-check');
  const paintPrev = () => { prev.hidden = !tech.checked; prev.textContent = ctTech().join('\n'); };
  tech.addEventListener('change', paintPrev);
  const make = () => { const t = text.value.trim(); if (t.length < 5) { err.textContent = 'Write a few words about what you need first.'; text.focus(); return null; } err.textContent = ''; return ctReport(kind, name.value.trim(), from.value.trim(), t, tech.checked); };
  const email = mk('button', 'cta'), gh = mk('button', 'btn'), copy = mk('button', 'btn');
  email.type = gh.type = copy.type = 'button'; email.append(svg('i-mail'), 'Email it'); gh.append(svg('i-github'), 'Open on GitHub'); copy.append(svg('i-copy'), 'Copy');
  email.addEventListener('click', () => { const r = make(); if (r && mail) { const a = mk('a'); a.href = 'mailto:' + mail.copy + '?subject=' + encodeURIComponent(r.subject) + '&body=' + encodeURIComponent(r.body); document.body.append(a); a.click(); a.remove(); toast('Your email app should open with the message ready.'); } });
  gh.addEventListener('click', () => { const r = make(); if (r) openLinkInTab('https://github.com/nineloavesstudios-hash/District/issues/new?title=' + encodeURIComponent(r.subject) + '&body=' + encodeURIComponent(r.body)); });
  copy.addEventListener('click', () => { const r = make(); if (r) copyText(r.subject + '\n\n' + r.body, () => toast('Message copied.')); });
  acts.append(email, gh, copy); note.textContent = 'District has no inbox of its own. These buttons open your email app or GitHub with the message filled in, and nothing is sent until you press Send there.';
  f.append(kinds, ctField('Name', name), ctField('Email', from), ctField('Message', text), techBox, prev, err, acts, note); f.addEventListener('submit', e => e.preventDefault());
  panels.message.append(ph('Send a message', 'Pick what it’s about and write it below. You can email it or file it on GitHub.'), f);
  setKind('question');
  const prefill = () => { if (!ctPrefill) return; setKind(ctPrefill.kind || 'question'); text.value = ctPrefill.text || ''; ctPrefill = null; pick('message'); text.focus(); text.setSelectionRange(text.value.length, text.value.length); };
  APP_PAGES.contact = { show: prefill };

  /* find us online */
  const ways = mk('div', 'ct-ways'); ways.replaceChildren(...CONTACT_WAYS.map(ctWay));
  panels.online.append(ph('Find us online', 'Pick whichever is easiest. Email is best for anything private.'), ways);

  /* quick answers */
  const faq = mk('div', 'ct-faq');
  CT_FAQ.forEach(([q, a, go]) => {
    const d = mk('details'), sm = mk('summary'), body = mk('div'), p = mk('p'); sm.append(q, svg('i-chevron-down')); p.textContent = a; body.append(p);
    if (go) { const b = mk('button', 'btn sm'); b.type = 'button'; b.textContent = go[0]; b.addEventListener('click', () => openInternal(go[1])); body.append(b); }
    d.append(sm, body); faq.append(d);
  });
  panels.faq.append(ph('Quick answers', 'The things people ask most. Still stuck? Send a message.'), faq);

  /* status and team */
  const sc = mk('div', 'ct-status'), team = mk('section', 'ct-team2'), th = mk('h3');
  sc.id = 'ct-status'; th.textContent = 'The team'; team.append(th, ...TEAM.map(m => { const r = mk('div', 'ct-member'), av = mk('span', 'ct-avatar'), d = mk('div'), b = mk('b'), role = mk('span', 'ct-role'); av.textContent = m.name.slice(0, 1).toUpperCase(); av.setAttribute('aria-hidden', 'true'); b.textContent = m.name; role.textContent = m.role; d.append(b, role); r.append(av, d); return r; }));
  panels.status.append(ph('Status and team', 'District checks that everything it needs is reachable each time it opens. Here is the latest result.'), sc, team);

  app.append(rail, main); main.scrollTop = 0; pick('message');
}
function ctField(label, input) { const l = mk('label', 'ct-field'), s = mk('span'); s.textContent = label; l.append(s, input); return l; }
function buildSettings() {
  luSym('panel-top');
  const ents = []; let cur = 'customize', query = '';
  /* one section shows at a time; while you search, every section with a match shows */
  const paint = () => {
    ents.forEach(e => {
      const on = query ? e.hits > 0 : e.id === cur, here = !query && e.id === cur;
      e.p.hidden = !on; e.b.hidden = !!query && !e.hits; e.b.classList.toggle('on', here); e.b.setAttribute('aria-current', here ? 'page' : 'false');
    });
    el.spEmpty.hidden = !query || ents.some(e => e.hits);
  };
  const filter = () => {
    ents.forEach(e => {
      const q = query && !e.title.includes(query) ? query : ''; let hits = 0;
      e.p.querySelectorAll('.sg').forEach(g => {
        const rs = [...g.querySelectorAll('[data-s]')]; let any;
        if (rs.length) { any = false; rs.forEach(n => { const m = !q || g.dataset.s.includes(q) || n.dataset.s.includes(q); n.hidden = !m; if (m) any = true; }); }
        else any = !q || g.dataset.s.includes(q);
        g.hidden = !any; if (any) hits++;
      });
      e.hits = hits;
    });
    paint();
  };
  spGo = id => {
    const e = ents.find(x => x.id === id); if (!e) return;
    query = ''; el.spFilter.value = ''; el.spClr.hidden = true; filter(); cur = id; paint(); el.spMain.scrollTop = 0;
  };
  /* a section is a heading, a short line, then groups. Rows go into one card per group; a label starts a new group. */
  const sec = (id, title, icon, lead, kids) => {
    const p = mk('section', 'sp-panel'), head = mk('header', 'sp-head'), h = mk('h2'), l = mk('p'), b = mk('button', 'exa-nav');
    p.id = 'sec-' + id; p.hidden = true; h.textContent = title; l.textContent = lead; head.append(h, l); p.append(head);
    let grp = null, card = null;
    const open = t => { grp = mk('section', 'sg'); grp.dataset.s = ((t || '') + ' ' + title).toLowerCase(); card = null; if (t) { const gh = mk('h3'); gh.textContent = t; grp.append(gh); } p.append(grp); };
    kids.forEach(k => {
      if (k.classList.contains('slabel')) { open(k.textContent); return; }
      if (!grp) open('');
      if (k.classList.contains('srow')) { if (!card) { card = mk('div', 'sg-card'); grp.append(card); } card.append(k); }
      else { card = null; grp.append(k); if (!grp.querySelector('[data-s]')) grp.dataset.s += ' ' + k.textContent.toLowerCase().slice(0, 400); }
    });
    b.type = 'button'; b.append(svg(icon), title); b.addEventListener('click', () => spGo(id));
    el.spLinks.append(b); ents.push({ id, p, b, title: title.toLowerCase(), hits: 0 }); return p;
  };
  /* settings rows in the order given; any setting not named in a group is added at the end so none are ever lost */
  const used = new Set();
  const pickRows = (g, keys) => keys.map(k => { const r = SCHEMA[g].find(x => x.k === k); if (r) used.add(r.k); return r; }).filter(Boolean).map(r => row(r.t, r.d, ctl(r)));
  const restRows = g => SCHEMA[g].filter(r => !used.has(r.k)).map(r => row(r.t, r.d, ctl(r)));
  const rows = list => list.map(r => row(r.t, r.d, ctl(r)));
  const para = t => { const p = mk('p', 'sdesc'); p.textContent = t; return p; };
  const lbl = t => { const d = mk('div', 'slabel'); d.textContent = t; return d; };
  hlistEl = mk('div', 'hlist');
  el.spInner.append(
    sec('customize', 'Customize', 's-palette', 'Change how District looks and what the start page shows.', [
      lbl('Look'), ...pickRows('customize', ['theme', 'lightMode', 'accent', 'font', 'textSize', 'corner', 'wmStyle', 'crown']),
      lbl('Start page'), ...pickRows('customize', ['engine', 'bg', 'userName', 'splashOn', 'shortcuts', 'tileSize', 'tileLabels', 'searchW', 'quickBar']),
      lbl('Layout'), ...pickRows('customize', ['navScale', 'tabsBar', 'compact', 'noBm', 'loadAnim', 'pageAnim']),
      lbl('AI button and voice'), ...pickRows('customize', ['aiModeBtn', 'aiBtn', 'aiBtnUrl', 'voiceBtn']), ...restRows('customize')
    ]),
    sec('skins', 'Skins', 'i-layout-panel-left', 'A skin rewrites how the browser itself is laid out. Your theme and accent color still apply on top.', [lbl('Browser skin'), skinCards()]),
    sec('toolbar', 'Toolbar', 'i-panel-top', 'Pick which buttons show in the toolbar, and add your own.', [toolbarCards()]),
    sec('privacy', 'Privacy', 's-shield', 'Useful on shared or school computers. Everything here stays on this device.', [
      lbl('Browsing'), ...pickRows('privacy', ['incognito', 'proxyOn', 'proxyEngine']),
      lbl('Study page first'), ...pickRows('privacy', ['preCloak', 'preCloakPage']),
      lbl('Tab disguise'), ...pickRows('privacy', ['favCloak', 'favPreset', 'favTitle', 'favIcon']),
      lbl('Other disguises'), ...pickRows('privacy', ['siteTitle', 'cloakOn', 'cloakMethod', 'startCloak']),
      lbl('Quick exit'), ...pickRows('privacy', ['panic', 'panicKey', 'panicUrl', 'closePrev']),
      lbl('Health'), ...pickRows('privacy', ['serverChecks']), ...restRows('privacy')
    ]),
    sec('ai', 'AI', 's-ai', 'How chats behave, plus the models and servers District can talk to.', [
      lbl('Chats'), ...rows(SCHEMA.ai),
      lbl('Models'), para('On-device models are small and run entirely in your browser. They download once, then work offline.'), localManager(), clmCard(), cusCards(),
      lbl('Servers'), row('Test Connection', 'Check that District can reach the AI servers and see which are online.', btn('Test', aiTest))
    ]),
    sec('music', 'Music', 's-music', 'Where songs come from, and what District remembers.', [
      row('Default Source', 'Piped plays audio through the proxy and is the default. YT Music uses YouTube’s own player, straight from YouTube and not proxied. You can also switch on the Music page.', (() => { const w = dropdown({ k: 'muEngine', t: 'Default Source', o: MU_ENGINES, onPick: v => mpSwitch(v) }); w.paint(mp.pref); return w; })()),
      row('Remember Recently Played', 'Keep a list of songs you played so you can jump back in.', toggleNode(prefs.musicRecent !== false, v => setv('musicRecent', v), 'Remember Recently Played')),
      row('Clear Recently Played', 'Forget the songs you played recently.', btn('Clear', () => { muRecent = []; muSave('recent', []); if (muBuilt) muRender(); toast('Recently played cleared.'); })),
      row('Clear Liked Songs', 'Remove every song from Liked songs.', btn('Clear', () => { muLiked = []; muSave('liked', []); if (muBuilt) { muRender(); muPaintBar(); } toast('Liked songs cleared.'); }, true)),
      row('Clear Playlists', 'Delete every playlist you made.', btn('Clear', () => { muPl = []; muSave('lists', []); if (muBuilt) { muPaintLists(); muRender(); } toast('Playlists cleared.'); }, true))
    ]),
    sec('youtube', 'YouTube', 's-youtube', 'How videos play, and what District remembers.', [
      row('Default Player', 'Piped is the default: it streams the video through the proxy. YouTube loads YouTube’s own player straight from YouTube, which is not proxied. You can also switch on the video page.', (() => { const w = dropdown({ k: 'ytPlayerDd', t: 'Default Player', o: [['direct', 'Piped'], ['yt', 'YouTube (direct)']], onPick: v => setv('ytPlayer', v) }); w.paint(prefs.ytPlayer || 'yt'); return w; })()),
      row('Trending Region', 'Which country’s trending videos to show on the YouTube page.', (() => { const w = dropdown({ k: 'ytRegionDd', t: 'Trending Region', o: [['auto', 'Automatic'], ...YT_REGIONS], onPick: v => { setv('ytRegion', v); if (yv.built && yv.mode === 'home') ytRender(); } }); w.paint(prefs.ytRegion || 'auto'); return w; })()),
      row('Autoplay Next Video', 'When a video ends, play the first suggestion.', toggleNode(yv.auto, v => { yv.auto = v; store.set('district.yt.auto', v); }, 'Autoplay Next Video')),
      row('Remember Watch History', 'Keep a list of videos you watched on the History tab.', toggleNode(prefs.ytHistory !== false, v => setv('ytHistory', v), 'Remember Watch History')),
      row('Clear Watch History', 'Forget the videos you watched.', btn('Clear', () => { yv.hist = []; ytSave(); if (yv.built) { ytPaintTabs(); if (yv.mode === 'history') ytRender(true); } toast('Watch history cleared.'); })),
      row('Clear Saved Videos', 'Remove every video from Saved.', btn('Clear', () => { yv.saved = []; ytSave(); if (yv.built) { ytPaintTabs(); if (yv.mode === 'saved') ytRender(true); } toast('Saved videos cleared.'); }, true))
    ]),
    sec('games', 'Games', 's-games', 'Your game sources, your own games, and what District remembers.', [lbl('Playing'), ...rows(SCHEMA.games), lbl('Your games and sources'), ...cgGamesCards(), lbl('Libraries'),
      row('Refresh Game Libraries', 'Scan every game source again and rebuild the list. The source menu on the Games page shows how many games each one has.', btn('Refresh', () => { gmRefresh(); toast('Refreshing the game libraries…'); })),
      row('Clear Recently Played', 'Forget the games you played recently.', btn('Clear', () => { gmRecent = []; store.set('district.games.recent', []); if (gmReady) gmRows(); toast('Recently played cleared.'); })),
      row('Clear Favorite Games', 'Remove every game from your saved list.', btn('Clear', () => { gmFav.clear(); store.set('district.games.fav', []); if (gmReady) { gmBuildChips(); gmApply(true); } toast('Favorites cleared.'); }, true))]),
    sec('experiments', 'Experiments', 's-flask', 'Things that are still being tried out. Each one starts off, and they can change.', [
      para('Switch these on whenever you like. They may look odd on some content.'),
      row('Dynamic Music Colors', 'Tints the Music page with colors taken from the album art that is playing.', toggleNode(!!(prefs.exp && prefs.exp.musicTint), v => { prefs.exp = { ...prefs.exp, musicTint: v }; store.set('district.prefs', prefs); if (typeof muTintNow === 'function') muTintNow(); }, 'Dynamic Music Colors'))
    ]),
    sec('history', 'History', 's-history', 'Pages you opened recently. Click one to open it again.', [row('Recent pages', 'Click any entry to reopen it. Stored on this device only and capped at 200 entries. Also clears recent search suggestions.', btn('Clear all', clearHistory)), hlistEl]),
    sec('credits', 'Credits', 's-heart', 'District is built on these projects and services. Thanks to everyone who makes and shares them.', [
      ...CREDITS.flatMap(g => [crHead(g), crList(g.c)])
    ]),
    sec('advanced', 'Advanced', 's-tool', 'Backups, resets and a few housekeeping tools.', [
      lbl('This app'),
      row('About District', 'Smarter Tools. Better Learning.', badge('s-bookopen', 'Version ' + APP_VERSION)),
      row('Welcome Tour', 'Run the start-up screen again to change how District looks and which features are on.', btn('Open', () => openWelcome())),
      row('Check Now', 'Run the checks again and see the results on the Contact page.', btn('Check', () => { openInternal(CONTACT_URL); setTimeout(() => { const b = document.querySelector('#ct-app .exa-nav:nth-of-type(4)'); if (b) b.click(); if (typeof Checks !== 'undefined') Checks.run().catch(() => {}); }, 60); })),
      lbl('Your data'),
      row('Clear All Tabs', 'Close all open tabs and return to the new tab page.', btn('Clear Tabs', clearTabs)),
      row('Export Data', 'Download your settings, shortcuts, bookmarks and history as a file.', btn('Export', exportData)),
      row('Import Data', 'Restore from a District export file. The page reloads afterwards.', btn('Import', () => el.acFile.click())),
      row('Reset Shortcuts', 'Restore the default sidebar and shortcuts bar.', btn('Reset', () => { sc = { side: DEFAULT_SC(), tiles: DEFAULT_SC() }; saveSc(); renderShortcuts(); toast('Shortcuts reset.'); }, true)),
      row('Clear Bookmarks', 'Remove every bookmark from the bookmarks bar.', btn('Clear', () => { bms = []; commitBms(); toast('Bookmarks cleared.'); }, true)),
      row('Clear AI Chats', 'Delete every saved AI conversation on this device.', btn('Clear', () => aiClear(), true)),
      lbl('Start over'),
      row('Reset All Settings', 'Reset every setting to defaults and clear all data stored on this device, including shortcuts, bookmarks and history.', btn('Reset', resetAll, true))
    ])
  );
  ents.forEach(e => el.spInner.append(e.p));
  const onType = () => { query = el.spFilter.value.trim().toLowerCase(); el.spClr.hidden = !query; filter(); el.spMain.scrollTop = 0; };
  el.spFilter.addEventListener('input', onType);
  el.spFilter.addEventListener('keydown', e => { if (e.key === 'Escape' && el.spFilter.value) { e.preventDefault(); el.spFilter.value = ''; onType(); } });
  el.spClr.addEventListener('click', () => { el.spFilter.value = ''; onType(); el.spFilter.focus(); });
  el.spForm.addEventListener('submit', e => e.preventDefault());
  paint();
}

/* data export / import (local only) */
function exportData() {
  const data = {};
  try { Object.keys(localStorage).filter(k => k.startsWith('district.')).forEach(k => { data[k] = localStorage.getItem(k); }); } catch { /* ignore */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'district', data }, null, 2)], { type: 'application/json' }));
  a.download = 'district-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
el.acFile.addEventListener('change', async () => {
  const f = el.acFile.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'district' || !j.data || typeof j.data !== 'object') throw 0;
    Object.entries(j.data).forEach(([k, v]) => { if (k.startsWith('district.') && typeof v === 'string') localStorage.setItem(k, v); });
    reloadApp();
  } catch { toast('That file isn’t a District export.'); }
  el.acFile.value = '';
});

/* app menu (the three-dot button) */
function openSettings(section) {
  const t = tabs.find(x => x.entries[x.i].url === INTERNAL);
  if (t) select(t); else { if (entry().url && prefs.tabsBar) newTab(true); goTo({ url: INTERNAL, label: 'Settings', icon: 's-gear' }); }
  if (section) setTimeout(() => spGo(section), 120);
}
function openAppMenu() {
  el.miReopen.disabled = !closedTabs.length; el.miBm.textContent = prefs.noBm ? 'Hidden' : 'Shown'; el.miExts.textContent = extCount() ? extCount() + ' on' : '';
  const r = el.menuBtn.getBoundingClientRect();
  Object.assign(el.appMenu.style, { top: r.bottom + 8 + 'px', right: Math.max(8, innerWidth - r.right) + 'px' });
  el.appMenu.hidden = false; el.menuBtn.setAttribute('aria-expanded', 'true'); el.appMenu.querySelector('button').focus();
}
function closeAppMenu() { if (el.appMenu.hidden) return; el.appMenu.hidden = true; el.menuBtn.setAttribute('aria-expanded', 'false'); }
el.menuBtn.addEventListener('click', () => el.appMenu.hidden ? openAppMenu() : closeAppMenu());
el.appMenu.addEventListener('keydown', e => {
  const items = [...el.appMenu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  else if (e.key === 'Tab') closeAppMenu();
});
el.appMenu.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  closeAppMenu();
  ({ newtab: () => prefs.tabsBar ? newTab() : goHome(), dup: dupTab, reopen: reopenTab, clear: clearTabs, exts: openExtPanel, history: () => openSettings('history'), bm: () => { setv('noBm', !prefs.noBm); syncSettings(); }, link: copyLink, full: () => el.fs.click(), tasks: () => openInternal('district:tasks'), ach: () => openInternal('district:achievements'), mode: () => { setv('lightMode', prefs.lightMode === 'light' ? 'dark' : 'light'); syncSettings(); }, settings: openSettings, about: () => openInternal(ABOUT) })[b.dataset.act]();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#app-menu,#menu-btn')) closeAppMenu(); });
addEventListener('blur', () => { // focus moved into a page frame (or another window)
  closeAppMenu(); closeMenus(); hideSugg(); closeDd(); closeAiMenus();
  setTimeout(() => {
    const f = document.activeElement;
    if (split && f && f.tagName === 'IFRAME') { const t = split.find(x => x.frame === f); if (t && t !== cur) { cur = t; render(); } }
  }, 0);
});

/* confirmation dialog, tooltips, About page, split view, selection search */
function isInternal(u) { return typeof u === 'string' && u.startsWith('district:'); }
const isWeb = e => !!e.url && !isInternal(e.url);
const side =document.querySelector('.side');
let tipEl = null;
const hideTip = () => { el.tip.hidden = true; if (tipEl) { tipEl.classList.remove('tipping'); tipEl = null; } };
function showTip(n) {
  if (tipEl === n && !el.tip.hidden) return;
  if (tipEl) tipEl.classList.remove('tipping');
  const r = n.getBoundingClientRect(); tipEl = n; n.classList.add('tipping');
  el.tip.textContent = n.dataset.tip; el.tip.hidden = true; void el.tip.offsetWidth; el.tip.hidden = false; // restart the grow-out animation
  Object.assign(el.tip.style, { top: r.top + 'px', height: r.height + 'px', left: r.right + 'px' });
}
side.addEventListener('pointerover', e => { const n = e.target.closest('[data-tip]'); if (n) showTip(n); else hideTip(); });
side.addEventListener('pointerleave', hideTip);
side.addEventListener('focusin', e => { const n = e.target.closest('[data-tip]'); if (n) showTip(n); });
side.addEventListener('focusout', hideTip);
el.sideList.addEventListener('scroll', hideTip);

function openAbout() {
  const t = tabs.find(x => x.entries[x.i].url === ABOUT);
  if (t) { select(t); return; }
  if (entry().url && prefs.tabsBar) newTab(true);
  goTo({ url: ABOUT, label: 'About', icon: 's-info' });
}
el.sideAbout.addEventListener('click', openAbout);
el.abSettings.addEventListener('click', openSettings);

let split = null, splPick = [];
function reopenTab() {
  const c = closedTabs.shift(); if (!c) { toast('No recently closed tabs.'); return; }
  const t = newTab(true); if (!t || t === cur && tabs.length >= CONFIG.maxTabs && closedTabs.unshift(c)) return;
  t.entries = c.entries; t.i = c.i; t.engine = c.engine; render();
}
function dupTab() {
  const src = cur, t = newTab(true); if (t === src) return;
  t.entries = src.entries.map(x => ({ ...x })); t.i = src.i; t.engine = src.engine; render();
}
function copyLink() {
  const e = entry(), text = !e.url ? 'district://home' : isInternal(e.url) ? 'district://' + e.url.slice(9) : e.url;
  copyText(text, () => toast('Link copied.'));
}
function paneOf(t) {
  const u = t.entries[t.i].url;
  return !u ? el.start : u === INTERNAL ? el.settingsPage : u === ABOUT ? el.aboutPage : u === AI_URL ? el.aiPage : isGamesPane(u) ? el.gamesPage : u === MUSIC_URL ? el.musicPage : u === YOUTUBE_URL ? el.youtubePage : u === DOCS_URL ? el.docsPage : u === CONTACT_URL ? el.contactPage : isAppUrl(u) ? appPaneFor(u.slice(9)) : isSoonUrl(u) ? soonPaneFor(u.slice(9)) : t.err && t.errNode ? t.errNode : t.frame;
}
const paneKey = t => { const u = t.entries[t.i].url; return !u || isInternal(u) ? 'i:' + (isGameUrl(u) ? GAMES_URL : u) : 't:' + t.id; };
function openSplit() {
  if (split) { split = null; render(); return; }
  if (innerWidth < 700) { toast('Split view needs a wider window.'); return; }
  const cand = tabs.slice();
  if (new Set(cand.map(paneKey)).size < 2) { toast('Open another page in a new tab first. Two tabs can’t show the same District page.'); return; }
  splPick = [cur]; paintSplit(cand); el.splitDialog.showModal();
}
function paintSplit(cand) {
  el.splList.replaceChildren(...cand.map(t => {
    const e = t.entries[t.i], b = mk('button', 'splrow'), tx = mk('span'), ti = mk('b'), sm = mk('small'), em = mk('em'), n = splPick.indexOf(t);
    b.type = 'button'; b.setAttribute('aria-pressed', n >= 0);
    ti.textContent = e.url ? e.label || hostOf(e.url) : 'New Tab'; sm.textContent = !e.url ? 'Home' : isInternal(e.url) ? 'district://' + e.url.slice(9) : hostOf(e.url); em.textContent = n === 0 ? 'Left' : n === 1 ? 'Right' : '';
    tx.append(ti, sm); b.append(svg(tabIcon(e)), tx, em);
    b.addEventListener('click', () => { if (n < 0 && splPick.some(x => paneKey(x) === paneKey(t))) { toast('Those tabs show the same page.'); return; } splPick = n >= 0 ? splPick.filter(x => x !== t) : [...splPick, t].slice(-2); paintSplit(cand); el.splList.children[cand.indexOf(t)].focus(); });
    return b;
  }));
  el.splGo.disabled = splPick.length !== 2;
}
el.splGo.addEventListener('click', () => { split = splPick.slice(); cur = split[0]; setSp(50); el.splitDialog.close(); render(); Ach.flag('split'); });
el.splCancel.addEventListener('click', () => el.splitDialog.close());
el.splSwap.addEventListener('click', () => { split.reverse(); render(); });
el.splExit.addEventListener('click', () => { split = null; render(); });
el.sideSplit.addEventListener('click', openSplit);

let selText = '';
const hideSel = () => { el.selpop.hidden = true; selText = ''; };
function updateSel() {
  const sel = getSelection(), t = sel && !sel.isCollapsed ? sel.toString().trim() : '', a = document.activeElement;
  if (!t || t.length > 200 || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) return hideSel();
  const r = sel.getRangeAt(0).getBoundingClientRect(); if (!r.width && !r.height) return hideSel();
  selText = t; el.selpop.hidden = false;
  const w = el.selpop.offsetWidth, h = el.selpop.offsetHeight;
  el.selpop.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
  el.selpop.style.top = (r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10) + 'px';
}
document.addEventListener('mouseup', e => { if (!e.target.closest('#selpop')) setTimeout(updateSel, 0); });
document.addEventListener('keyup', e => { if (e.shiftKey || e.key.startsWith('Arrow')) updateSel(); });
document.addEventListener('selectionchange', () => { const s = getSelection(); if (!s || s.isCollapsed) hideSel(); });
document.addEventListener('scroll', hideSel, true);
el.selpop.addEventListener('mousedown', e => e.preventDefault());
el.selpop.addEventListener('click', () => {
  const t = selText; hideSel(); getSelection().removeAllRanges();
  if (!t) return;
  if (entry().url && prefs.tabsBar) newTab(true);
  search(t);
});

/* internal pages, split-view resizing */
const INTERNALS = { 'district:settings': ['Settings', 's-gear'], 'district:about': ['About', 's-info'], 'district:ai': ['AI', 's-ai'], 'district:games': ['Games', 's-games'], 'district:music': ['Music', 's-music'], 'district:youtube': ['YouTube', 's-youtube'], 'district:docs': ['Docs', 's-bookopen'], 'district:contact': ['Contact', 's-mail'] };
Object.entries(APP).forEach(([k, v]) => { INTERNALS['district:' + k] = [v[0], v[1]]; });
Object.entries(SOON).forEach(([k, v]) => { INTERNALS['district:' + k] = [v[0], v[1]]; });
function openInternal(u) {
  const info = INTERNALS[u] || (isGameUrl(u) ? ['Games', 's-games'] : null); if (!info) return;
  const t = tabs.find(x => x.entries[x.i].url === u) || (isGamesPane(u) ? tabs.find(x => isGamesPane(x.entries[x.i].url)) : null);
  if (t) { if (t !== cur) select(t); if (t.entries[t.i].url === u) return; }
  else if (entry().url && prefs.tabsBar) newTab(true);
  goTo({ url: u, label: info[0], icon: info[1] });
}
const QUICK = [['extensions', 'i-puzzle'], ['soundboard', 'i-audio-lines'], ['donations', 'i-hand-coins'], ['contact', 'i-mail'], ['docs', 'i-book-open']];
el.quick.replaceChildren(...QUICK.map(([pg, ic]) => {
  luSym(ic.slice(2)); const b = mk('button', 'ql'), sp = mk('span'); b.type = 'button'; sp.textContent = QUICK_META[pg]; b.title = QUICK_META[pg]; b.append(svg(ic), sp); b.addEventListener('click', () => openInternal('district:' + pg)); return b;
}));
/* Pages built in JavaScript (Extensions). Each registers APP_PAGES[name] = { build(root), show() }. */
const appPane = {};
function appPaneFor(pg) {
  if (appPane[pg]) return appPane[pg];
  const p = mk('div', 'pane apane'), body = mk('div', 'ap-scroll'); p.setAttribute('aria-label', APP[pg][0]); p.append(body); el.panes.append(p);
  appPane[pg] = p; luSym(APP[pg][1].slice(2));
  if (APP_PAGES[pg]) APP_PAGES[pg].build(body);
  return p;
}
const appShow = pg => { const a = APP_PAGES[pg]; if (appPane[pg] && a && a.show) a.show(); };
/* Coming soon pages */
const soonPane = {};
function soonPaneFor(pg) {
  if (soonPane[pg]) return soonPane[pg];
  const [title, icon, line, feats] = SOON[pg], p = mk('div', 'pane soon'), c = mk('div', 'soon-card'), em = mk('div', 'soon-emb'), ck = mk('span', 'soon-clock'), tag = mk('span', 'soon-tag'), h = mk('h1'), d = mk('p'), b = mk('button', 'btn');
  luSym(icon.slice(2)); luSym('clock'); luSym('house');
  ck.append(svg('i-clock')); em.append(svg(icon), ck); tag.textContent = 'Coming soon'; h.textContent = title; d.textContent = line;
  b.type = 'button'; b.append(svg('i-house'), 'Back to home'); b.addEventListener('click', goHome);
  c.append(em, tag, h, d, b); const pn = mk('div', 'soon-panel');
  pn.append(c);
  if (feats) {
    const fl = mk('ul', 'soon-feats');
    feats.forEach(([ic, t, tx]) => { luSym(ic.slice(2)); const li = mk('li'), i = mk('span', 'sf-ic'), bx = mk('div'), bb = mk('b'), sm = mk('span'); i.append(svg(ic)); bb.textContent = t; sm.textContent = tx; bx.append(bb, sm); li.append(i, bx); fl.append(li); });
    pn.append(fl);
  }
  p.append(pn); p.setAttribute('aria-label', title); el.panes.append(p); return soonPane[pg] = p;
}
let sp = 50;
function setSp(v) { sp = Math.min(80, Math.max(20, v)); el.panes.style.setProperty('--sp', sp + '%'); }
el.splitbar.addEventListener('pointerdown', e => { el.splitbar.setPointerCapture(e.pointerId); el.panes.classList.add('dragging'); });
el.splitbar.addEventListener('pointermove', e => { if (!el.panes.classList.contains('dragging')) return; const r = el.panes.getBoundingClientRect(); setSp((e.clientX - r.left) / r.width * 100); });
['pointerup', 'pointercancel'].forEach(ev => el.splitbar.addEventListener(ev, () => el.panes.classList.remove('dragging')));
el.splitbar.addEventListener('dblclick', () => setSp(50));
el.splitbar.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setSp(sp + (e.key === 'ArrowRight' ? 2 : -2)); } });
el.splHl.addEventListener('click', () => { if (split) { cur = split[0]; render(); } });
el.splHr.addEventListener('click', () => { if (split) { cur = split[1]; render(); } });

