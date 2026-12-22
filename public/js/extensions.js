/* Browser extensions.
   Real Chrome extensions (.crx, .zip, or a Chrome Web Store link) run on pages opened with the Scramjet engine.
   The engine is Sapphire (the @x8r/sapphire package, built into /vendor/sapphire.js when the site is installed).
   Nothing here loads until an extension is installed, so a visitor who never uses extensions downloads none of it. */
const BX = (() => {
  const FLAG = 'district.bx';
  let sapphire = null, readyP = null, popup = null, popupExt = null, summary = [];
  const has = () => !!store.get(FLAG, false);
  const tabOf = id => tabs.find(t => t.id === id) || null;
  const winOf = t => { try { return t && t.frame ? t.frame.contentWindow : null; } catch { return null; } };
  const urlOf = t => { const u = (t && t.frame && addonRealUrl(t.frame)) || (t && t.entries[t.i] && t.entries[t.i].url) || ''; return !u || isInternal(u) ? 'chrome://newtab/' : u; };
  const info = t => ({ id: t.id, windowId: 1, url: urlOf(t), title: (t.entries[t.i] && t.entries[t.i].label) || '', active: t === cur, index: tabs.indexOf(t), status: t.loading ? 'loading' : 'complete' });
  const iconOf = u => { if (/^data:image\/(png|jpeg|webp|gif|x-icon);/.test(u || '')) return u; const m = /^https:\/\/([a-z0-9]+)\.sapphire-extension\.invalid\/(.*)$/.exec(u || ''); return m ? '/~/sx/' + m[1] + '/' + m[2] : null; };   // the service worker serves these

  function navTab(t, url, label) {
    t.entries = t.entries.slice(0, t.i + 1); t.entries.push({ url, label: label || hostOf(url) }); t.i++;
    t.loading = false; render();
  }
  const openPage = (url, label) => {
    if (!prefs.tabsBar) { goTo({ url, label: label || hostOf(url) }); return; }
    if (tabs.length >= CONFIG.maxTabs) { toast('Close a tab before opening another.'); return; }
    newTab(true); goTo({ url, label: label || hostOf(url) });
  };

  const host = {
    ensureController: () => { DP.scramjet().then(c => sapphire && sapphire.attachController(c)).catch(() => {}); },
    getTabId: win => { const t = tabs.find(x => winOf(x) === win); return t ? t.id : null; },
    getTab: id => { const t = tabOf(id); return t ? info(t) : null; },
    getAllTabs: () => tabs.map(info),
    getActiveTabId: () => (cur ? cur.id : null),
    getTabWindow: id => winOf(tabOf(id)),
    getPageMedia: () => [typeof muAudio !== 'undefined' ? muAudio : null, el.ytVideo].filter(Boolean),   // District's own players, for extensions that change a tab's sound
    createTab: (url, o) => {
      url = sapphire.resolveUrl(url);
      if (tabs.length >= CONFIG.maxTabs) return null;
      const t = newTab(!!(o && o.active)); navTab(t, url); return t.id;
    },
    navigateTab: (id, url) => {
      url = sapphire.resolveUrl(url); const t = id === null ? null : tabOf(id);
      if (t) navTab(t, url); else openPage(url);
    },
    closeTab: id => { const t = tabOf(id); if (t) closeTab(t); },
    reloadTab: id => { const t = tabOf(id); if (t && t.frame) { if (t.frame._sj) t.frame._sj.reload(); else { delete t.frame.dataset.u; render(); } } },
    activateTab: id => { const t = tabOf(id); if (t) select(t); },
    goBack: id => { const t = tabOf(id); if (t && t.i > 0) { t.i--; render(); } },
    goForward: id => { const t = tabOf(id); if (t && t.i < t.entries.length - 1) { t.i++; render(); } },
    openPopup: (extId, tabId) => { showPopup(extId, tabId); return true; },
    closePopup: () => hidePopup(),
    openSidePanel: (extId, path, tabId) => { showSide(extId, path, tabId); },
    showContextMenu: req => { showCtx(req); },
    createNotification: (extId, id, o, cb) => { toast(((o && o.title) || '') + (o && o.message ? ': ' + o.message : '')); },
    requestPermissions: (extId, perms, origins) => ask({ title: 'Allow more access?', text: 'This extension asks for:\n' + [...perms, ...origins].join('\n'), ok: 'Allow' }),
    search: text => { search(text); }
  };

  function ready() {
    return readyP || (readyP = (async () => {
      await DP.scramjet();
      await DP.script('/vendor/sapphire.js');
      if (!window.SapphireLib) throw new Error('The extension engine is not installed on this server. Running npm install there adds it.');
      sapphire = new SapphireLib.Sapphire({ host });
      sapphire.attachController(DP.controller);
      await sapphire.init();
      sapphire.onChange(() => { summary = sapphire.getInstalledExtensions(cur ? cur.id : null); changed(); });
      summary = sapphire.getInstalledExtensions(cur ? cur.id : null); queueMicrotask(changed);
      return sapphire;
    })().catch(e => { readyP = null; throw e; }));
  }
  const listeners = [];
  const changed = () => listeners.forEach(fn => { try { fn(); } catch { /* a closed card */ } });
  /* Which extensions have a button in the toolbar. Anything with a button of its own starts out pinned, so a new extension can be used right away. */
  let pins = store.get('district.bx.pins', {}); if (!pins || typeof pins !== 'object' || Array.isArray(pins)) pins = {};
  const hasAction = x => !!(x.hasPopup || (x.manifest && (x.manifest.action || x.manifest.browser_action || x.manifest.page_action)));
  const isPinned = x => x.enabled && (pins[x.id] === undefined ? hasAction(x) : !!pins[x.id]);
  const refresh = () => { if (!sapphire) return; try { summary = sapphire.getInstalledExtensions(cur ? cur.id : null); } catch { return; } changed(); };

  /* Every Scramjet tab frame gets the extension plugin, so content scripts can run in it. */
  DP.sjPlugins.push(async f => {
    if (!has()) return [];
    try { await ready(); const t = tabs.find(x => x.frame === f); return t ? [sapphire.createPlugin(t.id)] : []; }
    catch (e) { console.warn('Extensions are off:', e.message); return []; }
  });

  /* The popup (what opens when you click an extension's button) */
  let anchor = null;   // the toolbar button that was clicked, so the popup opens under it
  function showPopup(extId, tabId) {
    hidePopup();
    popup = popup || (() => {
      const w = mk('div', 'bx-pop'), f = mk('iframe'); f.title = 'Extension popup'; w.append(f); w.hidden = true; document.body.append(w); return w;
    })();
    const at = (anchor && anchor.isConnected ? anchor : null) || document.querySelector('[data-bx="' + extId + '"]') || el.extBtn || el.menuBtn, r = at.getBoundingClientRect();
    popup.style.top = r.bottom + 8 + 'px'; popup.style.left = Math.max(8, Math.min(innerWidth - popup.offsetWidth - 8 || innerWidth - 396, r.right - 380)) + 'px'; popup.style.right = 'auto';
    popup.hidden = false; popupExt = extId; popup.dataset.ext = extId; popup.style.width = '380px'; popup.style.height = '300px';
    popup.classList.add('bx-wait');   // stays invisible until its real size is known, so you never watch it grow
    sapphire.mountExtensionPopup(popup.firstChild, extId, tabId).then(ok => { if (!ok) { hidePopup(); toast('That extension has no popup.'); } else fit(popup, r); });
  }
  /* Popups are as big as their page (like Chrome: 25 to 800 wide, 25 to 600 high). The page is same-origin here, so its size can be read.
     The box waits until the page has loaded and its size has stopped changing, then appears once at that size. Later changes snap, with no slow resize. */
  let fitTimer = 0, fitRO = null;
  function fit(box, r) {
    clearInterval(fitTimer); if (fitRO) { fitRO.disconnect(); fitRO = null; }
    const frame = box.firstChild;
    /* The page's own size, not the size of the box it is in. (scrollWidth and scrollHeight never go below the box, so using them
       made the popup shrink a little on every check. Letting the page shrink-wrap for an instant gives its real size.) */
    const measure = () => {
      const d = frame.contentDocument; if (!d || !d.body || d.readyState !== 'complete' || d.URL === 'about:blank') return null;
      const e = d.documentElement, kept = e.getAttribute('style');
      e.style.width = 'max-content'; e.style.height = 'max-content';
      const q = e.getBoundingClientRect(), w = Math.ceil(Math.max(q.width, d.body.scrollWidth)), h = Math.ceil(Math.max(q.height, d.body.scrollHeight));
      if (kept === null) e.removeAttribute('style'); else e.setAttribute('style', kept);
      return [Math.min(800, Math.max(200, w)) + 2, Math.min(Math.max(120, innerHeight - 90), 600, Math.max(120, h)) + 2];   // + 2 for the box's border
    };
    const place = ([w, h]) => { box.style.width = w + 'px'; box.style.height = h + 'px'; box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; };
    let n = 0, last = '', same = 0, cur = [380, 300];
    const reveal = () => {
      clearInterval(fitTimer); if (box.hidden) return;
      place(cur); box.classList.remove('bx-wait');
      try {   // after it is showing, follow the page if it grows (snap, no animation)
        const d = frame.contentDocument; fitRO = new ResizeObserver(() => { try { const m = measure(); if (m && (Math.abs(m[0] - cur[0]) > 1 || Math.abs(m[1] - cur[1]) > 1)) { cur = m; place(m); } } catch { /* not readable */ } });
        fitRO.observe(d.documentElement); fitRO.observe(d.body);
      } catch { /* the size stays as it is */ }
    };
    fitTimer = setInterval(() => {
      if (box.hidden) { clearInterval(fitTimer); return; }
      let m = null; try { m = measure(); } catch { /* not readable yet */ }
      if (m) { const k = m.join('x'); same = k === last ? same + 1 : 0; last = k; cur = m; }
      if (same >= 2 || ++n > 30) reveal();   // steady for ~150 ms, or give up waiting after ~2 s
    }, 60);
  }
  function hidePopup() {
    if (!popup || popup.hidden) return;
    try { sapphire.unmountExtensionPopup(popup.firstChild); } catch { /* already gone */ }
    popup.hidden = true; popupExt = null; clearInterval(fitTimer); if (fitRO) { fitRO.disconnect(); fitRO = null; }
  }
  /* The side panel some extensions ask for: a panel docked on the right, over the page */
  let side = null;
  function showSide(extId, path, tabId) {
    if (!side) {
      side = mk('aside', 'bx-side'); side.setAttribute('aria-label', 'Extension side panel');
      const h = mk('div', 'bx-side-h'), t = mk('b'), x = mk('button', 'icon-btn'); x.type = 'button'; x.setAttribute('aria-label', 'Close side panel'); x.append(svg('s-x')); x.addEventListener('click', hideSide);
      h.append(t, x); const f = mk('iframe'); f.title = 'Extension side panel'; side.append(h, f); document.body.append(side);
    }
    const ext = summary.find(e => e.id === extId); side.firstChild.firstChild.textContent = ext ? ext.name : 'Extension';
    try { sapphire.unmountExtensionPopup(side.lastChild); } catch { /* nothing mounted yet */ }
    hidePopup(); side.hidden = false; side.dataset.ext = extId;
    sapphire.mountExtensionPage(side.lastChild, extId, path, tabId, 'sidepanel').then(ok => { if (!ok) { hideSide(); toast('That side panel didn’t open.'); } });
  }
  function hideSide() { if (!side || side.hidden) return; try { sapphire.unmountExtensionPopup(side.lastChild); } catch { /* already gone */ } side.hidden = true; }
  /* Right-click menus that extensions add to pages */
  let ctx = null;
  const hideCtx = () => { if (ctx) ctx.hidden = true; };
  function showCtx(req) {
    ctx = ctx || (() => { const m = mk('div', 'bx-ctx'); m.setAttribute('role', 'menu'); m.hidden = true; document.body.append(m); return m; })();
    const fill = (items, host) => items.forEach(it => {
      if (it.type === 'separator') { host.append(mk('hr')); return; }
      if (it.children && it.children.length) { const g = mk('div', 'bx-ctx-g'), t = mk('span'); t.textContent = it.title; g.append(t); fill(it.children, g); host.append(g); return; }
      const b = mk('button'); b.type = 'button'; b.setAttribute('role', it.type === 'checkbox' || it.type === 'radio' ? 'menuitemcheckbox' : 'menuitem'); b.disabled = !it.enabled;
      b.textContent = (it.type !== 'normal' ? (it.checked ? '✓ ' : '   ') : '') + it.title; b.addEventListener('click', () => { hideCtx(); try { req.select(it); } catch { /* the extension misbehaved */ } }); host.append(b);
    });
    ctx.replaceChildren(); fill(req.items, ctx); ctx.hidden = false;
    ctx.style.left = Math.min(req.x, innerWidth - 236) + 'px'; ctx.style.top = Math.min(req.y, innerHeight - ctx.offsetHeight - 8) + 'px';
  }
  document.addEventListener('pointerdown', e => { if (ctx && !ctx.hidden && !e.target.closest('.bx-ctx')) hideCtx(); });
  addEventListener('blur', () => setTimeout(hideCtx, 0));
  document.addEventListener('pointerdown', e => { if (popup && !popup.hidden && !e.target.closest('.bx-pop, #xpanel, .xb')) hidePopup(); });
  /* A click inside the page below is in another frame, so it never reaches the lines above. The window loses focus then instead. */
  addEventListener('blur', () => setTimeout(() => { if (popup && !popup.hidden && document.activeElement !== popup.firstChild) hidePopup(); }, 0));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (popup && !popup.hidden) hidePopup(); else if (side && !side.hidden) hideSide(); } });
  document.addEventListener('keydown', e => { if (sapphire && sapphire.handleKeyboardEvent(e, cur ? cur.id : null)) e.preventDefault(); });

  /* Telling extensions about tab changes (tabs.onCreated, onActivated, onRemoved) */
  const tell = (fn, id) => { try { if (sapphire) sapphire[fn](id); } catch { /* an extension misbehaved */ } };
  const _newTab = newTab, _select = select, _closeTab = closeTab;
  newTab = function (a) { const n = tabs.length, t = _newTab(a); if (tabs.length > n) tell('notifyTabCreated', t.id); return t; };
  select = function (t) { _select(t); tell('notifyTabActivated', t.id); refresh(); };
  closeTab = function (t) { const id = t.id; _closeTab(t); tell('notifyTabRemoved', id); };

  async function download(input) {
    input = String(input || '').trim(); if (!input) throw new Error('Paste a Chrome Web Store link or an extension ID first.');
    let id = /^[a-p]{32}$/.test(input) ? input : null;
    if (!id) { const m = /\/detail\/(?:[^/]+\/)?([a-p]{32})/.exec(input); if (m) id = m[1]; }
    const url = id ? 'https://clients2.google.com/service/update2/crx?response=redirect&prodversion=138.0&acceptformat=crx2,crx3&x=id%3D' + id + '%26uc' : normUrl(input);
    if (!url) throw new Error('That doesn’t look like a Chrome Web Store link, an extension ID, or a web address.');
    const r = await DP.fetch(url); if (!r.ok) throw new Error('The download failed (error ' + r.status + ').');
    const buf = await r.arrayBuffer(); if (buf.byteLength > 40 * 1024 * 1024) throw new Error('That extension is too big (40 MB max).');
    return { buf, name: (id || decodeURIComponent(url.split('/').pop().split('?')[0]) || 'extension') + (id ? '.crx' : '') };
  }
  async function install(buf, name) {
    const s = await ready(); const id = await s.installExtension(buf, name);
    const first = !has(); store.set(FLAG, true);
    toast(first ? 'Extension added. Open the page in a new tab to use it.' : 'Extension added. Reload the page to use it.');
    return id;
  }

  const api = {
    has, ready, popupExt: () => popupExt,
    onChange: fn => listeners.push(fn),
    list: () => summary,
    count: () => summary.filter(x => x.enabled).length,
    iconOf, hasAction, pinned: isPinned, refresh, hideSide,
    setPinned: (id, on) => { pins[id] = !!on; store.set('district.bx.pins', pins); changed(); },
    install, installFrom: async input => { const d = await download(input); return install(d.buf, d.name); },
    installFile: async f => { if (f.size > 40 * 1024 * 1024) throw new Error('That file is too big (40 MB max).'); return install(await f.arrayBuffer(), f.name); },
    setEnabled: async (id, on) => { await (await ready()).setExtensionEnabled(id, on); },
    remove: async id => { await (await ready()).uninstallExtension(id); delete pins[id]; store.set('district.bx.pins', pins); if (!sapphire.getInstalledExtensions(null).length) store.set(FLAG, false); },
    reload: async id => { await (await ready()).reloadExtension(id); },
    options: ext => { if (ext.optionsUrl) openPage(ext.optionsUrl, ext.name + ' options'); },
    click: (ext, at) => {
      const again = popup && !popup.hidden && popupExt === ext.id; hidePopup(); anchor = at || null;
      if (again) return;
      if (!hasAction(ext)) { if (ext.optionsUrl) openPage(ext.optionsUrl, ext.name + ' options'); else toast(ext.name + ' works on its own and has no button.'); return; }
      const r = sapphire.clickAction(ext.id, cur ? cur.id : null);
      if (r === 'disabled') toast(ext.name + ' isn’t available on this page.'); else if (r === null) toast(ext.name + ' is turned off.');
    },
    boot: () => { if (has()) ready().catch(e => console.warn('Extensions are off:', e.message)); }
  };
  return api;
})();
