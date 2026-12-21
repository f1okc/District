/* Command palette. Ctrl+K opens one box that jumps to an open tab, a page, a setting, a bookmark,
   a game, a music control or an action. Whatever you type that matches nothing is searched or opened,
   exactly as if you had typed it in the address bar. Nothing here is stored or sent anywhere. */
const Palette = (() => {
  const MAX = 12;
  let back = null, input = null, list = null, note = null, rows = [], sel = 0, prev = null, isOpen = false, ver = 0;

  /* how well `text` matches what was typed: 0 = not at all. Starts-with beats a word start beats anywhere;
     several typed words all have to appear. Letters scattered through a word do not count, that only adds noise. */
  const score = (text, q) => {
    text = String(text || '').toLowerCase();
    if (!q) return 1;
    const i = text.indexOf(q);
    if (i === 0) return 100;
    if (i > 0) return (/[\s\-_/.:]/.test(text[i - 1]) ? 80 : 60) - Math.min(i, 20) / 4;
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every(w => text.includes(w))) return 50;
    return 0;
  };
  const best = (it, q) => Math.max(score(it.title, q), score(it.kw, q) * 0.7, q.length > 2 ? score(it.sub, q) * 0.5 : 0);

  const tabTitle = t => { const te = t.entries[t.i]; return te.url ? te.label || hostOf(te.url) : 'New Tab'; };
  const item = (tag, title, sub, icon, run, kw) => ({ tag, title, sub: sub || '', icon, run, kw: kw || '' });

  /* everything that is always there, built fresh each time the palette opens or the typing changes */
  const fixed = () => {
    const a = [];
    const page = (url, title, icon, kw) => a.push(item('Page', title, 'Open ' + title, icon, () => openInternal(url), kw));
    page(GAMES_URL, 'Games', 's-games', 'play arcade'); page(MUSIC_URL, 'Music', 's-music', 'songs player');
    page('district:youtube', 'YouTube', 's-youtube', 'videos watch'); page(AI_URL, 'AI', 's-ai', 'chat assistant');
    page(DOCS_URL, 'Docs', 's-bookopen', 'help guide how to'); page(CONTACT_URL, 'Contact', 's-mail', 'support message report status checks');
    page('district:extensions', 'Extensions', 's-puzzle', 'addons plugins sapphire'); page('district:soundboard', 'Soundboard', 'i-audio-lines', 'sounds effects');
    page(ABOUT, 'About', 's-info', 'version');
    [['customize', 'Customize', 's-palette', 'look theme color font start page layout performance'], ['skins', 'Skins', 'i-layout-panel-left', 'layout look'],
      ['toolbar', 'Toolbar', 'i-panel-top', 'buttons'], ['privacy', 'Privacy', 's-shield', 'incognito disguise cloak panic ad blocker identity proxy engine'],
      ['ai', 'AI', 's-ai', 'models servers'], ['music', 'Music', 's-music', 'source yt-dlp'], ['youtube', 'YouTube', 's-youtube', 'player region'],
      ['games', 'Games', 's-games', 'sources libraries'], ['experiments', 'Experiments', 's-flask', 'light mode'], ['history', 'History', 's-history', 'recent pages'],
      ['credits', 'Credits', 's-heart', 'thanks projects'], ['advanced', 'Advanced', 's-tool', 'backup export import reset']
    ].forEach(([id, n, ic, kw]) => a.push(item('Setting', 'Settings: ' + n, 'Open the ' + n + ' settings', ic, () => openSettings(id), kw)));

    a.push(item('Action', 'New tab', 'Alt+T', 's-plus', () => prefs.tabsBar ? newTab() : goHome(), 'open blank'));
    if (tabs.length > 1 || (cur && entry().url)) a.push(item('Action', 'Close this tab', 'Alt+W', 's-x', () => closeTab(cur), 'close tab'));
    if (typeof closedTabs !== 'undefined' && closedTabs.length) a.push(item('Action', 'Reopen closed tab', 'Alt+Shift+T', 's-undo', reopenTab, 'restore undo'));
    a.push(item('Action', 'Duplicate this tab', '', 's-copy', dupTab, 'copy clone'));
    a.push(item('Action', 'Go to the home page', '', 's-home', goHome, 'start new tab'));
    if (cur && entry().url && !isInternal(entry().url)) {
      a.push(item('Action', 'Reload this page', '', 's-reload', () => el.reload.click(), 'refresh'));
      a.push(item('Action', 'Copy this page’s link', '', 's-link', copyLink, 'url address'));
    }
    a.push(item('Action', 'Split view', 'Two pages side by side', 's-split', openSplit, 'two panes'));
    a.push(item('Action', 'Full screen', '', 's-max', () => el.fs.click(), 'fullscreen'));
    a.push(item('Action', adOn() ? 'Turn the ad blocker off' : 'Turn the ad blocker on', 'Blocks ads and trackers in proxied pages', 's-shield', () => { setv('adblock', !adOn()); syncSettings(); toast('Ad blocker ' + (adOn() ? 'on' : 'off') + '.'); }, 'adblock ads block trackers'));
    const lite = prefs.perf === 'on' || (prefs.perf !== 'off' && typeof Perf !== 'undefined' && Perf.on());
    a.push(item('Action', lite ? 'Turn performance mode off' : 'Turn performance mode on', 'Fewer animations for slower computers', 's-zap', () => { setv('perf', lite ? 'off' : 'on'); syncSettings(); toast('Performance mode ' + (lite ? 'off' : 'on') + '.'); }, 'speed fast slow lag lite animations'));
    if (typeof SKINS !== 'undefined') SKINS.forEach(([id, name]) => a.push(item('Skin', 'Skin: ' + name, id === prefs.skin ? 'In use now' : 'Change the browser layout', 'i-layout-panel-left', () => setv('skin', id), 'layout look skin')));
    a.push(item('Action', 'Quick exit', 'Leave District right now', 's-eye', () => goAway(prefs.panicUrl || SAFE_URL), 'panic hide boss escape'));
    a.push(item('Action', 'Test websites', 'Try real sites through each proxy engine', 's-globe', () => { openInternal(CONTACT_URL); setTimeout(() => { const b = document.querySelector('#ct-app .exa-nav[data-id=status]'); if (b) b.click(); const s = document.querySelector('.stx'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'start' }); }, 80); }, 'site proxy engine compare works scramjet ultraviolet dynamo'));
    a.push(item('Action', 'Run the checks', 'Test the server, tunnel and music sources', 's-refresh', () => { openInternal(CONTACT_URL); setTimeout(() => { const b = document.querySelector('#ct-app .exa-nav[data-id=status]'); if (b) b.click(); if (typeof Checks !== 'undefined') Checks.run().catch(() => {}); }, 60); }, 'status health server problem broken'));
    if (typeof mp !== 'undefined' && mp.q.length) {
      const t = mp.q[mp.i];
      a.push(item('Music', mp.playing ? 'Pause music' : 'Play music', t ? t.title : '', mp.playing ? 's-pause' : 's-play', mpToggle, 'song resume stop'));
      a.push(item('Music', 'Next song', '', 's-next', () => mpNext(), 'skip track'));
      a.push(item('Music', 'Previous song', '', 's-prev', mpPrev, 'back track'));
    }
    return a;
  };

  /* open tabs come first when nothing is typed */
  const tabItems = () => tabs.map(t => {
    const te = t.entries[t.i];
    return item('Tab', tabTitle(t) + (t === cur ? '  (this tab)' : ''), te.url ? (isInternal(te.url) ? 'District' : hostOf(te.url)) : 'District', tabIcon(te), () => select(t), tabTitle(t) + ' ' + (te.url || ''));
  });

  const build = raw => {
    const q = raw.trim().toLowerCase(), out = [];
    const all = [...tabItems(), ...fixed()];
    if (q) {
      if (typeof bms !== 'undefined') bms.forEach(b => all.push(item('Bookmark', b.name || hostOf(b.url), hostOf(b.url), b.icon || 's-bookmark', () => goTo({ url: b.url, label: b.name || hostOf(b.url), q: b.q, engine: b.engine, icon: b.icon }), b.url)));
      if (q.length >= 2 && typeof gmList !== 'undefined') {
        const g = [];
        for (const G of gmList) { const s = score(G.name, q); if (s) g.push([s, G]); }
        g.sort((x, y) => y[0] - x[0] || x[1].name.length - y[1].name.length).slice(0, 6).forEach(([, G]) => all.push(item('Game', G.name, 'Play on the Games page', 's-games', () => paletteGame(G), G.name)));
      }
      if (q.length >= 2 && typeof pageLog !== 'undefined') {
        const seen = new Set(all.map(x => x.kw));
        let n = 0;
        for (const p of pageLog) { if (n >= 4) break; if (!p.url || seen.has(p.url)) continue; if (score(p.label, q) || score(p.url, q)) { seen.add(p.url); n++; all.push(item('History', p.label || hostOf(p.url), hostOf(p.url), 's-history', () => goTo({ url: p.url, label: p.label || hostOf(p.url), q: p.q, engine: p.engine }), p.url)); } }
      }
    }
    if (!q) { // nothing typed: your tabs, then the handy things
      const tb = all.filter(x => x.tag === 'Tab'), rest = all.filter(x => x.tag !== 'Tab' && !['Setting', 'Skin'].includes(x.tag));
      return [...tb.slice(0, 8), ...rest.slice(0, MAX)].slice(0, MAX + 4);
    }
    const scored = all.map(it => [best(it, q), it]).filter(x => x[0] > 0);
    scored.sort((x, y) => y[0] - x[0]);
    scored.slice(0, MAX).forEach(x => out.push(x[1]));
    const go = item('Go', parseDistrict(raw) || toUrl(raw.trim()) ? 'Open “' + raw.trim() + '”' : 'Search for “' + raw.trim() + '”', parseDistrict(raw) || toUrl(raw.trim()) ? 'Go to this address' : 'With ' + (ENGINES[cur.engine] ? ENGINES[cur.engine].name || 'your search engine' : 'your search engine'), 's-search', () => search(raw), '');
    if (parseDistrict(raw) || toUrl(raw.trim())) out.unshift(go); else out.push(go);
    return out;
  };

  /* a game from the palette: show the Games page first so the game has somewhere to play */
  function paletteGame(G) {
    if (!isGamesPane(entry().url)) openInternal(GAMES_URL);
    setTimeout(() => gmGo(G, typeof gmVerFor === 'function' ? gmVerFor(G) : 0), 40);
  }

  const paint = () => {
    const frag = document.createDocumentFragment();
    rows.forEach((r, i) => {
      const li = mk('li', 'pal-row' + (i === sel ? ' on' : '')), t = mk('span', 'pal-t'), s = mk('small'), tag = mk('span', 'pal-tag');
      li.id = 'pal-' + ver + '-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); li.dataset.i = i;
      t.textContent = r.title; s.textContent = r.sub; tag.textContent = r.tag;
      const txt = mk('span', 'pal-tx'); txt.append(t, s);
      const ic = svg(r.icon || 's-search'); li.append(ic, txt, tag); frag.append(li);
    });
    list.replaceChildren(frag);
    note.hidden = rows.length > 0;
    if (rows.length) input.setAttribute('aria-activedescendant', 'pal-' + ver + '-' + sel); else input.removeAttribute('aria-activedescendant');
  };
  const setSel = n => {
    if (!rows.length) return;
    sel = (n + rows.length) % rows.length;
    [...list.children].forEach((li, i) => { li.classList.toggle('on', i === sel); li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); });
    input.setAttribute('aria-activedescendant', 'pal-' + ver + '-' + sel);
    const li = list.children[sel]; if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
  };
  const refresh = () => { ver++; rows = build(input.value); sel = 0; paint(); };

  const run = i => {
    const r = rows[i]; if (!r) return;
    close(true);
    try { r.run(); } catch (e) { toast('That didn’t work. Try it from the menu instead.'); }
  };

  function open() {
    if (isOpen) { input.focus(); input.select(); return; }
    prev = document.activeElement; isOpen = true;
    if (!back) {
      back = mk('div', 'pal'); const card = mk('div', 'pal-card'), top = mk('div', 'pal-top'); list = mk('ul', 'pal-list'); note = mk('p', 'pal-note');
      input = mk('input', 'pal-in'); input.type = 'text'; input.placeholder = 'Type to find a tab, page, setting, game or action…'; input.autocomplete = 'off'; input.spellcheck = false;
      input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'true'); input.setAttribute('aria-controls', 'pal-list'); input.setAttribute('aria-label', 'Command palette');
      list.id = 'pal-list'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Results');
      note.textContent = 'Nothing matches yet.'; note.hidden = true;
      const hint = mk('div', 'pal-hint'); hint.textContent = '↑ ↓ to move · Enter to open · Esc to close';
      top.append(svg('s-search'), input); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Command palette');
      card.append(top, list, note, hint); back.append(card); document.body.append(back);
      input.addEventListener('input', refresh);
      list.addEventListener('pointermove', e => { const li = e.target.closest('.pal-row'); if (li && +li.dataset.i !== sel) setSel(+li.dataset.i); });
      list.addEventListener('click', e => { const li = e.target.closest('.pal-row'); if (li) run(+li.dataset.i); });
      back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
      back.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setSel(sel + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(sel - 1); }
        else if (e.key === 'PageDown') { e.preventDefault(); setSel(Math.min(sel + 5, rows.length - 1)); }
        else if (e.key === 'PageUp') { e.preventDefault(); setSel(Math.max(sel - 5, 0)); }
        else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setSel(0); }
        else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); setSel(rows.length - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'Tab') { e.preventDefault(); }
      });
    }
    input.value = ''; back.hidden = false; refresh(); input.focus(); // focus at once, so fast typing is not lost
    requestAnimationFrame(() => back.classList.add('on'));
  }
  function close(keepFocus) {
    if (!isOpen) return; isOpen = false; back.classList.remove('on'); back.hidden = true;
    if (!keepFocus && prev && prev.focus && document.contains(prev)) { try { prev.focus(); } catch { /* the page took focus */ } }
  }
  return { open, close, toggle: () => isOpen ? close() : open(), isOpen: () => isOpen, build, score };
})();
