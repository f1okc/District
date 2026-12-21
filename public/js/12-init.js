/* tidy up: the Achievements feature was removed, so forget anything it saved */
try { localStorage.removeItem('district.ach'); } catch { /* storage blocked */ }

/* 9. KEYBOARD SHORTCUTS */
document.addEventListener('keydown', e => {
  if (prefs.panic && prefs.panicKey && e.key === prefs.panicKey && !e.repeat && !e.target.classList.contains('keycap')) { goAway(prefs.panicUrl || SAFE_URL); return; }
  if (e.altKey && !e.ctrlKey && !e.metaKey && ['KeyT', 'KeyW'].includes(e.code)) {
    e.preventDefault();
    if (e.code === 'KeyW') closeTab(cur); else if (e.shiftKey) reopenTab(); else if (prefs.tabsBar) newTab(); else goHome();
    return;
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.defaultPrevented && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f' && (split || [cur]).some(t => { const pn = paneOf(t); return pn && pn.tagName !== 'IFRAME'; })) { e.preventDefault(); openFind(); return; }
  const typing = e.target.matches('input,textarea,select,[contenteditable]');
  if (e.key === ' ' && !typing && !e.target.closest('button,a,dialog') && (split || [cur]).some(t => t.entries[t.i].url === MUSIC_URL) && mp.q.length) { e.preventDefault(); mpToggle(); return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); Palette.toggle(); }
  else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); focusSearch(); }
  else if (e.key === 'Escape') {
    const m = document.querySelector('.engmenu:not([hidden])');
    if (m) m.parentElement.querySelector('.engbtn').focus();
    if (!el.appMenu.hidden) el.menuBtn.focus();
    const dd = document.activeElement;
    if (dd && dd.classList.contains('dd-opt')) dd.closest('.dd').querySelector('.dd-btn').focus();
    if (!el.gmPlay.hidden && !document.querySelector('dialog[open]')) gmLeave();
    closeCtx(); closeFind();
    closeAppMenu(); closeMenus(); closeDd(); closeAiMenus(); closeExtPanel(); hideSugg(); showChip(false); closePop();
  }
});

/* 10. INITIALIZATION */
(function init() {
  document.title = CONFIG.name;
  $$('[data-brand]').forEach(n => { n.textContent = CONFIG.name; });
  el.omni.placeholder = 'Search ' + CONFIG.name + ' or enter a URL…';
  const saved = store.get('district.engine', 'google'); defEngine = ENGINES[saved] ? saved : 'google';
  $$('.eng-wrap').forEach(buildEngine);
  if (prefs.calm) { if (!extState.installed.includes('calm')) extState.installed.push('calm'); prefs.calm = false; store.set('district.prefs', prefs); store.set('district.ext.state', extState); }
  buildSettings(); buildDocs(); buildContact(); applyPrefs(); applyExts();
  Perf.boot();   // Performance mode: look at this computer once if needed (js/00d-perf.js)
  DP.detect().then(() => { DP.warm(prefs.proxyEngine); engineIcons.boot(); }); BX.boot(); Checks.boot(); wlBoot(); renderShortcuts(); renderBms(); newTab(true);
  if (prefs.startCloak && !IN_CLOAK) {
    const first = () => { document.removeEventListener('pointerdown', first); document.removeEventListener('keydown', first); cloak(); };
    document.addEventListener('pointerdown', first); document.addEventListener('keydown', first);
  }
  if (finePointer()) el.q.focus({ preventScroll: true }); // never auto-open the mobile keyboard
})();

/* 10. LINKS
   A link inside one of District's own pages (docs, credits, contact, AI replies, video descriptions) opens in a new District
   tab through the proxy, instead of leaving to a new browser tab. Mark a link data-direct to opt out. */
function openLinkInTab(href) {
  if (!prefs.tabsBar) { goTo({ url: href, label: hostOf(href) }); return; }
  const before = cur, t = newTab(true);
  if (t === before) return;   // too many tabs: newTab already showed a message
  goTo({ url: href, label: hostOf(href) });
}
function linkClick(e) {
  if (e.defaultPrevented || e.button > 1) return;
  const a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
  let u; try { u = new URL(a.getAttribute('href'), location.href); } catch { return; }
  if (!/^https?:$/.test(u.protocol) || u.origin === location.origin || a.hasAttribute('download') || a.dataset.direct != null) return;
  e.preventDefault(); openLinkInTab(u.href);
}
document.addEventListener('click', linkClick);
DP.onOpen(openLinkInTab);
document.addEventListener('auxclick', e => { if (e.button === 1) linkClick(e); });

/* microphone buttons on the search bars (they hide themselves where the browser has no speech recognition) */
voiceAttach(el.omni);
voiceAttach(el.q, { after: el.q.closest('.field') });
voiceAttach(el.muQ);
voiceAttach(el.ytQ);
voiceAttach(el.gmQ, { submit: false });
voiceAttach(el.docFilter, { submit: false });
voiceAttach(el.spFilter, { submit: false });
