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
  const iconOf = u => { const m = /^https:\/\/([a-z0-9]+)\.sapphire-extension\.invalid\/(.*)$/.exec(u || ''); return m ? '/~/sx/' + m[1] + '/' + m[2] : null; };   // the service worker serves these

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
    openSidePanel: () => toast('This extension wants a side panel, which District doesn’t have.'),
    createNotification: (extId, id, o, cb) => { toast(((o && o.title) || '') + (o && o.message ? ': ' + o.message : '')); },
    requestPermissions: (extId, perms, origins) => confirm('This extension asks for more access:\n\n' + [...perms, ...origins].join('\n') + '\n\nAllow it?'),
    search: text => { search(text); }
  };

  function ready() {
    return readyP || (readyP = (async () => {
      await DP.scramjet();
      await DP.script('/vendor/sapphire.js');
      if (!window.SapphireLib) throw new Error('The extension engine is not installed on this server. Run: npm install');
      sapphire = new SapphireLib.Sapphire({ host });
      sapphire.attachController(DP.controller);
      await sapphire.init();
      sapphire.onChange(() => { summary = sapphire.getInstalledExtensions(cur ? cur.id : null); changed(); });
      summary = sapphire.getInstalledExtensions(cur ? cur.id : null);
      return sapphire;
    })().catch(e => { readyP = null; throw e; }));
  }
  const listeners = [];
  const changed = () => listeners.forEach(fn => { try { fn(); } catch { /* a closed card */ } });

  /* Every Scramjet tab frame gets the extension plugin, so content scripts can run in it. */
  DP.sjPlugins.push(async f => {
    if (!has()) return [];
    try { await ready(); const t = tabs.find(x => x.frame === f); return t ? [sapphire.createPlugin(t.id)] : []; }
    catch (e) { console.warn('Extensions are off:', e.message); return []; }
  });

  /* The popup (what opens when you click an extension's button) */
  function showPopup(extId, tabId) {
    hidePopup();
    popup = popup || (() => {
      const w = mk('div', 'bx-pop'), f = mk('iframe'); f.title = 'Extension popup'; w.append(f); w.hidden = true; document.body.append(w); return w;
    })();
    const r = el.menuBtn.getBoundingClientRect();
    Object.assign(popup.style, { top: r.bottom + 8 + 'px', right: Math.max(8, innerWidth - r.right) + 'px' });
    popup.hidden = false; popupExt = extId;
    sapphire.mountExtensionPopup(popup.firstChild, extId, tabId).then(ok => { if (!ok) { hidePopup(); toast('That extension has no popup.'); } });
  }
  function hidePopup() {
    if (!popup || popup.hidden) return;
    try { sapphire.unmountExtensionPopup(popup.firstChild); } catch { /* already gone */ }
    popup.hidden = true; popupExt = null;
  }
  document.addEventListener('pointerdown', e => { if (popup && !popup.hidden && !e.target.closest('.bx-pop, #xpanel')) hidePopup(); });
  document.addEventListener('keydown', e => { if (sapphire && sapphire.handleKeyboardEvent(e, cur ? cur.id : null)) e.preventDefault(); });

  /* Telling extensions about tab changes (tabs.onCreated, onActivated, onRemoved) */
  const tell = (fn, id) => { try { if (sapphire) sapphire[fn](id); } catch { /* an extension misbehaved */ } };
  const _newTab = newTab, _select = select, _closeTab = closeTab;
  newTab = function (a) { const n = tabs.length, t = _newTab(a); if (tabs.length > n) tell('notifyTabCreated', t.id); return t; };
  select = function (t) { _select(t); tell('notifyTabActivated', t.id); };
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
    iconOf,
    install, installFrom: async input => { const d = await download(input); return install(d.buf, d.name); },
    installFile: async f => { if (f.size > 40 * 1024 * 1024) throw new Error('That file is too big (40 MB max).'); return install(await f.arrayBuffer(), f.name); },
    setEnabled: async (id, on) => { await (await ready()).setExtensionEnabled(id, on); },
    remove: async id => { await (await ready()).uninstallExtension(id); if (!sapphire.getInstalledExtensions(null).length) store.set(FLAG, false); },
    reload: async id => { await (await ready()).reloadExtension(id); },
    options: ext => { if (ext.optionsUrl) openPage(ext.optionsUrl, ext.name + ' options'); },
    click: ext => { hidePopup(); const r = sapphire.clickAction(ext.id, cur ? cur.id : null); if (r === 'disabled') toast(ext.name + ' isn’t available on this page.'); },
    boot: () => { if (has()) ready().catch(e => console.warn('Extensions are off:', e.message)); }
  };
  return api;
})();

/* ---- the Settings card ---- */
function bxCard() {
  const c = mk('div', 'card');
  c.dataset.s = 'browser extensions chrome web store crx zip sapphire install';
  c.innerHTML = '<h3>Browser extensions</h3><p>Install real Chrome extensions, from a file (.crx or .zip) or a Chrome Web Store link. They run on websites opened with the Scramjet engine, and they can read and change those pages, so only install ones you trust. Some extensions need features District doesn’t have and won’t work.</p>'
    + '<div class="bx-add"><input class="txt" type="text" placeholder="Chrome Web Store link or extension ID" aria-label="Chrome Web Store link or ID"><button class="btn" data-a="store" type="button">Install</button><button class="btn" data-a="file" type="button">From a file…</button></div>'
    + '<input type="file" accept=".crx,.zip,application/zip,application/x-chrome-extension" hidden><p class="bx-msg" role="status"></p><ul class="exl"></ul>';
  const input = c.querySelector('input.txt'), file = c.querySelector('input[type=file]'), msg = c.querySelector('.bx-msg'), list = c.querySelector('.exl');
  const say = (t, bad) => { msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); };
  const run = async (p, doing) => { say(doing || 'Working…'); try { await p(); say(''); } catch (e) { say(e && e.message ? e.message : 'That didn’t work.', true); } paint(); };
  const paint = () => {
    const items = BX.list();
    if (!items.length) { const li = mk('li'); li.textContent = BX.has() ? 'Loading…' : 'No browser extensions installed.'; list.replaceChildren(li); return; }
    list.replaceChildren(...items.map(x => {
      const li = mk('li', 'bx-row'), ic = mk('span', 'bx-ic'), sp = mk('span', 'bx-tx'), end = mk('div', 'xact'), icon = BX.iconOf(x.iconUrl);
      if (icon) { const im = mk('img'); im.alt = ''; im.src = icon; im.onerror = () => im.remove(); ic.append(im); } else ic.textContent = (x.name || '?')[0];
      const nm = mk('b'); nm.textContent = x.name + (x.version ? ' ' + x.version : ''); const ds = mk('small'); ds.textContent = x.description || ''; sp.append(nm, ds);
      end.append(toggleNode(x.enabled, v => run(() => BX.setEnabled(x.id, v)), x.name + ' on or off'));
      if (x.optionsUrl) end.append(btn('Options', () => BX.options(x)));
      end.append(btn('Remove', () => run(() => BX.remove(x.id))));
      li.append(ic, sp, end); return li;
    }));
  };
  c.querySelector('[data-a=store]').addEventListener('click', () => run(async () => { await BX.installFrom(input.value); input.value = ''; }, 'Downloading…'));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') c.querySelector('[data-a=store]').click(); });
  c.querySelector('[data-a=file]').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; if (f) run(() => BX.installFile(f), 'Installing…'); });
  BX.onChange(() => { if (c.isConnected) paint(); });
  if (BX.has()) BX.ready().then(paint).catch(e => say(e.message, true));
  paint(); return c;
}
