/*
  Site add-ons: small scripts (JS) and styles (CSS) that run inside the websites you open through District.

  They work on pages opened with Scramjet, Ultraviolet or Dynamo, because those pages live on the same address as District,
  so District is allowed to reach inside them. They can't reach pages opened any other way.

  A script can be a normal userscript (the kind with a "// ==UserScript==" header). The header lines @name, @match,
  @include and @exclude are understood, and these helpers are provided: GM_addStyle, GM_getValue, GM_setValue,
  GM_deleteValue, GM_log, GM_setClipboard, GM_openInTab and unsafeWindow. Scripts run once the page has finished loading.
*/
let addons = (store.get('district.addons', []) || [])
  .filter(a => a && typeof a.name === 'string' && typeof a.code === 'string' && (a.kind === 'js' || a.kind === 'css'))
  .map(a => ({ id: a.id || 'a' + Math.random().toString(36).slice(2, 9), name: a.name.slice(0, 60), kind: a.kind, code: a.code, match: Array.isArray(a.match) && a.match.length ? a.match.map(String) : ['*://*/*'], exclude: Array.isArray(a.exclude) ? a.exclude.map(String) : [], on: a.on !== false }));
const saveAddons = () => { store.set('district.addons', addons); if (typeof paintExtPanel === 'function' && el.xpanel && !el.xpanel.hidden) paintExtPanel(); };

/* "*://*.example.com/*" style patterns (and plain "*" wildcards) to a regular expression */
const addonRe = p => {
  p = String(p).trim();
  if (p === '<all_urls>' || p === '*') return /^https?:\/\//i;
  return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
};
const addonMatches = (a, url) => {
  try { return a.match.some(p => addonRe(p).test(url)) && !a.exclude.some(p => addonRe(p).test(url)); } catch { return false; }
};

/* Reads the // ==UserScript== header: name, match, include, exclude. */
function parseUserscript(code) {
  const m = /\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/.exec(code), out = { name: '', match: [], exclude: [], isScript: !!m };
  if (!m) return out;
  m[1].split(/\r?\n/).forEach(line => {
    const k = /^\s*\/\/\s*@(\S+)\s+(.+?)\s*$/.exec(line); if (!k) return;
    if (k[1] === 'name' && !out.name) out.name = k[2];
    else if (k[1] === 'match' || k[1] === 'include') out.match.push(k[2]);
    else if (k[1] === 'exclude' || k[1] === 'exclude-match') out.exclude.push(k[2]);
  });
  return out;
}

/* The real address of the page inside one of District's frames (not the proxy's scrambled address) */
function addonRealUrl(f) {
  try {
    const loc = f.contentWindow.location;
    if (f._sj) { const pre = f._sj.prefix; if (loc.pathname.startsWith(pre)) return decodeURIComponent(loc.pathname.slice(pre.length)) + loc.search + loc.hash; }
    if (f._dy) { const u = f._dy.decode(loc.href); if (u) return u; }
    if (typeof __uv$config !== 'undefined' && loc.pathname.startsWith(__uv$config.prefix)) return __uv$config.decodeUrl(loc.pathname.slice(__uv$config.prefix.length) + loc.search + loc.hash);
  } catch { /* a frame we can't see into, or still loading */ }
  return '';
}

const addonWrap = a => '(function(){var __go=function(){try{\n'
  + 'var unsafeWindow=window,GM_info={script:{name:' + JSON.stringify(a.name) + '}},__p="district.gm.' + a.id + '.";\n'
  + 'function GM_getValue(k,d){try{var v=localStorage.getItem(__p+k);return v===null?d:JSON.parse(v)}catch(e){return d}}\n'
  + 'function GM_setValue(k,v){try{localStorage.setItem(__p+k,JSON.stringify(v))}catch(e){}}\n'
  + 'function GM_deleteValue(k){try{localStorage.removeItem(__p+k)}catch(e){}}\n'
  + 'function GM_log(){try{console.log.apply(console,arguments)}catch(e){}}\n'
  + 'function GM_addStyle(c){var s=document.createElement("style");s.textContent=c;(document.head||document.documentElement).appendChild(s);return s}\n'
  + 'function GM_setClipboard(t){try{navigator.clipboard.writeText(String(t))}catch(e){}}\n'
  + 'function GM_openInTab(u){return window.open(u,"_blank")}\n'
  + a.code + '\n}catch(e){console.error("District add-on ' + a.name.replace(/[\\"'\r\n]/g, ' ') + ':",e)}};'
  // Proxy engines can run this a moment before the page has a <body>. Wait for it, so scripts that touch the page don't fail.
  + 'if(document.body||document.readyState==="complete")__go();else document.addEventListener("DOMContentLoaded",__go,{once:true});})();';

function addonsApply(f) {
  const url = addonRealUrl(f); if (!url) return;
  let doc; try { doc = f.contentDocument; } catch { return; }
  if (!doc || !(doc.head || doc.documentElement)) return;
  const root = doc.head || doc.documentElement;
  if (typeof adblockApply === 'function') adblockApply(doc, url, root);   // the ad blocker's own page changes (js/27-adblock.js)
  addons.filter(a => a.on && addonMatches(a, url)).forEach(a => {
    if (doc.querySelector('[data-district-addon="' + a.id + '"]')) return; // already added to this page
    const node = doc.createElement(a.kind === 'css' ? 'style' : 'script');
    node.dataset.districtAddon = a.id; node.textContent = a.kind === 'css' ? a.code : addonWrap(a);
    root.append(node);
  });
}
/* Every time one of District's page frames finishes loading, run the add-ons that match. */
document.addEventListener('load', e => { const f = e.target; if (f && f.tagName === 'IFRAME' && f.classList.contains('pane') && (addons.some(a => a.on) || (typeof adOn === 'function' && adOn()))) setTimeout(() => addonsApply(f), 60); }, true);

/* ---- the Settings card ---- */
function addonCard() {
  const c = mk('div', 'card');
  c.dataset.s = 'site add-ons userscript script greasemonkey tampermonkey css style website';
  c.innerHTML = '<h3>Site add-ons</h3><p>Add a script or style that runs inside the websites you open. Paste it, pick a file, or load it from a link. Only add code you trust: it can read and change the pages it runs on. Add-ons work on pages opened with Scramjet or Ultraviolet.</p>'
    + '<input class="txt" type="text" maxlength="60" placeholder="Name (optional for userscripts)" aria-label="Add-on name">'
    + '<textarea class="txt" placeholder="Paste a userscript or CSS here" spellcheck="false" aria-label="Add-on code"></textarea>'
    + '<input class="txt" type="text" placeholder="Run on: *://*/*   (use * as a wildcard, separate with spaces)" aria-label="Run on these sites">'
    + '<div class="addon-slot"></div><div class="addon-row"><div class="addon-type"></div><button class="btn" data-a="url" type="button">From a link…</button></div><button class="cta" data-a="add" type="button">Add add-on</button>'
    + '<ul class="exl"></ul>';
  const [name, code, runOn] = c.querySelectorAll('input.txt,textarea.txt'), kindSel = pick([['auto', 'Detect type'], ['js', 'Script'], ['css', 'Style']], 'auto', null, 'Type of add-on'), list = c.querySelector('.exl');
  c.querySelector('.addon-type').append(kindSel);
  const paint = () => list.replaceChildren(...addons.map(a => {
    const li = mk('li'), sp = mk('span'), end = mk('div', 'xact');
    sp.textContent = a.name + ' · ' + (a.kind === 'css' ? 'Style' : 'Script') + ' · ' + (a.match.length > 1 ? a.match.length + ' patterns' : a.match[0]);
    end.append(toggleNode(a.on, v => { a.on = v; saveAddons(); }, a.name + ' on or off'), btn('Remove', () => { addons = addons.filter(o => o !== a); saveAddons(); paint(); }));
    li.append(sp, end); return li;
  }));
  const add = (text, fallbackName) => {
    text = String(text || '').trim(); if (!text) { toast('Paste some code first.'); return false; }
    const meta = parseUserscript(text);
    const looksJs = meta.isScript || /(^|\n)\s*(\/\/|const\s|let\s|var\s|function[\s(]|document\.|window\.|\(function|\(\(\)|import\s)/.test(text);
    const kind = kindSel.value === 'auto' ? (looksJs ? 'js' : 'css') : kindSel.value;
    const nm = (name.value.trim() || meta.name || fallbackName || (kind === 'css' ? 'My style' : 'My script')).slice(0, 60);
    const typed = runOn.value.trim().split(/\s+/).filter(Boolean);
    addons.push({ id: 'a' + Math.random().toString(36).slice(2, 9), name: nm, kind, code: text, match: typed.length ? typed : meta.match.length ? meta.match : ['*://*/*'], exclude: meta.exclude, on: true });
    saveAddons(); name.value = code.value = runOn.value = ''; kindSel.set('auto'); paint(); toast(nm + ' added. Reload the page to use it.'); return true;
  };
  c.querySelector('[data-a=add]').addEventListener('click', () => add(code.value));
  c.querySelector('.addon-slot').append(upload({
    title: 'Drop a script or style file', hint: '.js, .css or .txt, up to 500 KB', accept: '.js,.css,.txt,text/javascript,text/css,text/plain', button: 'Choose a file', icon: 'i-file-code', compact: true,
    onFiles: async ([f]) => {
      if (f.size > 500 * 1024) { toast('That file is too big for an add-on (500 KB max).'); return; }
      const base = f.name.replace(/\.(user)?\.(js|css)$|\.txt$/i, '');
      if (/\.css$/i.test(f.name) && kindSel.value === 'auto') kindSel.set('css');
      add(await f.text(), base);
    }
  }));
  c.querySelector('[data-a=url]').addEventListener('click', async () => {
    const u = normUrl(await ask({ title: 'Add from a link', text: 'Paste the address of a script or style file, for example a raw.githubusercontent.com link.', ok: 'Add', input: { placeholder: 'https://raw.githubusercontent.com/…' } }) || ''); if (!u) return;
    try {
      const r = await DP.fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status);
      const t = await r.text(); if (t.length > 500 * 1024) throw new Error('too big');
      if (/\.css(\?|$)/i.test(u) && kindSel.value === 'auto') kindSel.set('css');
      add(t, decodeURIComponent(u.split('/').pop().split('?')[0]).replace(/\.(user)?\.(js|css)$/i, ''));
    } catch { toast('Couldn’t load that link. Some sites block this. Open it, copy the code, and paste it here instead.'); }
  });
  paint(); return c;
}
