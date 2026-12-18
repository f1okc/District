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
function buildContact() {
  const mail = CONTACT_WAYS.find(w => w.href.startsWith('mailto:'));
  if (mail) {
    el.ctMail.href = mail.href;
    el.ctCopy.append(svg('i-copy'), document.createTextNode('Copy address'));
    el.ctCopy.addEventListener('click', () => copyText(mail.copy, () => toast(mail.done)));
  } else { el.ctMail.hidden = el.ctCopy.hidden = true; }
  el.ctWays.replaceChildren(...CONTACT_WAYS.map(ctWay));
  el.ctTeam.replaceChildren(...TEAM.map(m => {
    const r = mk('div', 'ct-member'), av = mk('span', 'ct-avatar'), d = mk('div'), b = mk('b'), role = mk('span', 'ct-role');
    av.textContent = m.name.slice(0, 1).toUpperCase(); av.setAttribute('aria-hidden', 'true'); b.textContent = m.name; role.textContent = m.role;
    d.append(b, role); r.append(av, d); return r;
  }));
  el.ctDocs.append(svg('s-bookopen'), document.createTextNode('Open the docs'));
  el.ctDocs.addEventListener('click', () => openInternal(DOCS_URL));
}
function buildSettings() {
  const secs = []; let lockUntil = 0;
  const setOn = on => secs.forEach(x => x.b.setAttribute('aria-current', x === on));
  const sec = (id, title, icon, kids) => {
    const s = mk('section', 'ssec'), h = mk('h2'), b = mk('button', 'sp-link');
    s.id = 'sec-' + id; h.textContent = title; s.append(h, ...kids);
    b.type = 'button'; b.append(svg(icon), title);
    const ent = { s, b, title: title.toLowerCase() };
    b.addEventListener('click', () => { lockUntil = Date.now() + 900; setOn(ent); s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
    el.spLinks.append(b); secs.push(ent); return s;
  };
  const rows = list => list.map(r => row(r.t, r.d, ctl(r)));
  const para = t => { const p = mk('p', 'sdesc'); p.textContent = t; return p; };
  const lbl = t => { const d = mk('div', 'slabel'); d.textContent = t; return d; };
  hlistEl = mk('div', 'hlist');
  el.spInner.append(
    sec('customize', 'Customize', 's-palette', rows(SCHEMA.customize)),
    sec('privacy', 'Privacy', 's-shield', rows(SCHEMA.privacy)),
    sec('ai', 'AI', 's-ai', [...rows(SCHEMA.ai), row('On-device models', 'Small models that run entirely in your browser. They download once, then work offline.'), localManager(), row('Test Connection', 'Check that District can reach the AI servers and see which are online.', btn('Test', aiTest))]),
    sec('music', 'Music', 's-music', [
      row('Default Source', 'Piped plays audio through the proxy and is the default. YT Music uses YouTube’s own player, straight from YouTube and not proxied. You can also switch on the Music page.', (() => { const w = dropdown({ k: 'muEngine', t: 'Default Source', o: MU_ENGINES, onPick: v => mpSwitch(v) }); w.paint(mp.pref); return w; })()),
      row('Remember Recently Played', 'Keep a list of songs you played so you can jump back in.', toggleNode(prefs.musicRecent !== false, v => setv('musicRecent', v), 'Remember Recently Played')),
      row('Clear Recently Played', 'Forget the songs you played recently.', btn('Clear', () => { muRecent = []; muSave('recent', []); if (muBuilt) muRender(); toast('Recently played cleared.'); })),
      row('Clear Liked Songs', 'Remove every song from Liked songs.', btn('Clear', () => { muLiked = []; muSave('liked', []); if (muBuilt) { muRender(); muPaintBar(); } toast('Liked songs cleared.'); }, true)),
      row('Clear Playlists', 'Delete every playlist you made.', btn('Clear', () => { muPl = []; muSave('lists', []); if (muBuilt) { muPaintLists(); muRender(); } toast('Playlists cleared.'); }, true))
    ]),
    sec('youtube', 'YouTube', 's-youtube', [
      row('Default Player', 'Piped is the default: it streams the video through the proxy. YouTube loads YouTube’s own player straight from YouTube, which is not proxied. You can also switch on the video page.', (() => { const w = dropdown({ k: 'ytPlayerDd', t: 'Default Player', o: [['direct', 'Piped'], ['yt', 'YouTube (direct)']], onPick: v => setv('ytPlayer', v) }); w.paint(prefs.ytPlayer || 'yt'); return w; })()),
      row('Trending Region', 'Which country’s trending videos to show on the YouTube page.', (() => { const w = dropdown({ k: 'ytRegionDd', t: 'Trending Region', o: [['auto', 'Automatic'], ...YT_REGIONS], onPick: v => { setv('ytRegion', v); if (yv.built && yv.mode === 'home') ytRender(); } }); w.paint(prefs.ytRegion || 'auto'); return w; })()),
      row('Autoplay Next Video', 'When a video ends, play the first suggestion.', toggleNode(yv.auto, v => { yv.auto = v; store.set('district.yt.auto', v); }, 'Autoplay Next Video')),
      row('Remember Watch History', 'Keep a list of videos you watched on the History tab.', toggleNode(prefs.ytHistory !== false, v => setv('ytHistory', v), 'Remember Watch History')),
      row('Clear Watch History', 'Forget the videos you watched.', btn('Clear', () => { yv.hist = []; ytSave(); if (yv.built) { ytPaintTabs(); if (yv.mode === 'history') ytRender(true); } toast('Watch history cleared.'); })),
      row('Clear Saved Videos', 'Remove every video from Saved.', btn('Clear', () => { yv.saved = []; ytSave(); if (yv.built) { ytPaintTabs(); if (yv.mode === 'saved') ytRender(true); } toast('Saved videos cleared.'); }, true))
    ]),
    sec('games', 'Games', 's-games', [...rows(SCHEMA.games),
      row('Refresh Game Libraries', 'Scan every game source again and rebuild the list. The source menu on the Games page shows how many games each one has.', btn('Refresh', () => { gmRefresh(); toast('Refreshing the game libraries…'); })),
      row('Clear Recently Played', 'Forget the games you played recently.', btn('Clear', () => { gmRecent = []; store.set('district.games.recent', []); if (gmReady) gmRows(); toast('Recently played cleared.'); })),
      row('Clear Favorite Games', 'Remove every game from your saved list.', btn('Clear', () => { gmFav.clear(); store.set('district.games.fav', []); if (gmReady) { gmBuildChips(); gmApply(true); } toast('Favorites cleared.'); }, true))]),
    sec('experiments', 'Experiments', 's-flask', [
      para('Things that are still being tried out. Each one starts off and can be switched on whenever you like. They may look odd on some content, and they can change.'),
      row('Dynamic Music Colors', 'Tints the Music page with colors taken from the album art that is playing.', toggleNode(!!(prefs.exp && prefs.exp.musicTint), v => { prefs.exp = { ...prefs.exp, musicTint: v }; store.set('district.prefs', prefs); if (typeof muTintNow === 'function') muTintNow(); }, 'Dynamic Music Colors'))
    ]),
    sec('history', 'History', 's-history', [row('Recent pages', 'Click any entry to reopen it. Stored on this device only and capped at 200 entries. Also clears recent search suggestions.', btn('Clear all', clearHistory)), hlistEl]),
    sec('credits', 'Credits', 's-heart', [
      para('District is built on these projects and services. Thanks to everyone who makes and shares them.'),
      ...CREDITS.flatMap(g => [crHead(g), crList(g.c)])
    ]),
    sec('advanced', 'Advanced', 's-tool', [
      row('About District', 'Smarter Tools. Better Learning.', badge('s-bookopen', 'Version ' + APP_VERSION)),
      row('Reset All Settings', 'Reset every setting to defaults and clear all data stored on this device, including shortcuts, bookmarks and history.', btn('Reset', resetAll, true)),
      row('Clear All Tabs', 'Close all open tabs and return to the new tab page.', btn('Clear Tabs', clearTabs)),
      row('Export Data', 'Download your settings, shortcuts, bookmarks and history as a file.', btn('Export', exportData)),
      row('Import Data', 'Restore from a District export file. The page reloads afterwards.', btn('Import', () => el.acFile.click())),
      row('Reset Shortcuts', 'Restore the default sidebar and shortcuts bar.', btn('Reset', () => { sc = { side: DEFAULT_SC(), tiles: DEFAULT_SC() }; saveSc(); renderShortcuts(); toast('Shortcuts reset.'); }, true)),
      row('Clear Bookmarks', 'Remove every bookmark from the bookmarks bar.', btn('Clear', () => { bms = []; commitBms(); toast('Bookmarks cleared.'); }, true)),
      row('Clear AI Chats', 'Delete every saved AI conversation on this device.', btn('Clear', () => aiClear(), true))
    ])
  );
  el.spFilter.addEventListener('input', () => {
    const q = el.spFilter.value.trim().toLowerCase();
    secs.forEach(({ s, b, title }) => {
      const whole = !q || title.includes(q); let shown = 0;
      s.querySelectorAll('[data-s]').forEach(n => { const m = whole || n.dataset.s.includes(q); n.hidden = !m; if (m) shown++; });
      s.hidden = b.hidden = !(whole || shown);
    });
  });
  let raf = 0;
  const spy = () => {
    if (Date.now() < lockUntil) return;
    const y = el.spMain.scrollTop + 90; let on = secs[0];
    secs.forEach(x => { if (!x.s.hidden && x.s.offsetTop <= y) on = x; });
    setOn(on);
  };
  el.spMain.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); });
  spy();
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
function openSettings() {
  const t = tabs.find(x => x.entries[x.i].url === INTERNAL);
  if (t) { select(t); return; }
  if (entry().url && prefs.tabsBar) newTab(true);
  goTo({ url: INTERNAL, label: 'Settings', icon: 's-gear' });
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
  ({ newtab: () => prefs.tabsBar ? newTab() : goHome(), dup: dupTab, reopen: reopenTab, clear: clearTabs, exts: openExtPanel, history: () => { openSettings(); setTimeout(() => { const h = document.getElementById('sec-history'); if (h) h.scrollIntoView(); }, 120); }, bm: () => { setv('noBm', !prefs.noBm); syncSettings(); }, link: copyLink, full: () => el.fs.click(), settings: openSettings, about: () => openInternal(ABOUT) })[b.dataset.act]();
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
function ask(title, text, ok) {
  return new Promise(res => {
    el.cfTitle.textContent = title; el.cfText.textContent = text; el.cfYes.textContent = ok;
    const done = v => { el.cfYes.onclick = el.cfNo.onclick = null; el.askDialog.close(); res(v); };
    el.cfYes.onclick = () => done(true); el.cfNo.onclick = () => done(false);
    el.askDialog.addEventListener('close', () => res(false), { once: true });
    el.askDialog.showModal(); el.cfNo.focus();
  });
}
const side = document.querySelector('.side');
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
el.splGo.addEventListener('click', () => { split = splPick.slice(); cur = split[0]; setSp(50); el.splitDialog.close(); render(); });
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
const QUICK = [['webstore', 'i-store'], ['extensions', 'i-puzzle'], ['donations', 'i-hand-coins'], ['contact', 'i-mail'], ['docs', 'i-book-open']];
el.quick.replaceChildren(...QUICK.map(([pg, ic]) => {
  luSym(ic.slice(2)); const b = mk('button', 'ql'), sp = mk('span'); b.type = 'button'; sp.textContent = QUICK_META[pg]; b.title = QUICK_META[pg]; b.append(svg(ic), sp); b.addEventListener('click', () => openInternal('district:' + pg)); return b;
}));
/* Pages built in JavaScript (Extensions, Web Store). Each registers APP_PAGES[name] = { build(root), show() }. */
const appPane = {};
function appPaneFor(pg) {
  if (appPane[pg]) return appPane[pg];
  const p = mk('div', 'pane app'), body = mk('div', 'ap-scroll'); p.setAttribute('aria-label', APP[pg][0]); p.append(body); el.panes.append(p);
  appPane[pg] = p; luSym(APP[pg][1].slice(2));
  if (APP_PAGES[pg]) APP_PAGES[pg].build(body);
  return p;
}
const appShow = pg => { const a = APP_PAGES[pg]; if (appPane[pg] && a && a.show) a.show(); };
/* Coming soon pages */
const soonPane = {};
function soonPaneFor(pg) {
  if (soonPane[pg]) return soonPane[pg];
  const [title, icon, line] = SOON[pg], p = mk('div', 'pane soon'), c = mk('div', 'soon-card'), em = mk('div', 'soon-emb'), ck = mk('span', 'soon-clock'), tag = mk('span', 'soon-tag'), h = mk('h1'), d = mk('p'), b = mk('button', 'btn');
  luSym(icon.slice(2)); luSym('clock'); luSym('house');
  ck.append(svg('i-clock')); em.append(svg(icon), ck); tag.textContent = 'Coming soon'; h.textContent = title; d.textContent = line;
  b.type = 'button'; b.append(svg('i-house'), 'Back to home'); b.addEventListener('click', goHome);
  c.append(em, tag, h, d, b); const pn = mk('div', 'soon-panel'); pn.append(c); p.append(pn); p.setAttribute('aria-label', title); el.panes.append(p); return soonPane[pg] = p;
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

