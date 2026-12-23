/* 7. UI INTERACTIONS */
function showMsg(t) { el.msg.textContent = t; el.bar.classList.toggle('invalid', !!t); }
function focusSearch() { if (entry().url === AI_URL) { el.aiInput.focus(); return; } const start = !entry().url, f = start ? el.q : el.omni; f.focus(); f.select(); (start ? openQ : openOmni)(); }
const hideSugg = () => $$('.sugg').forEach(b => { b.hidden = true; });
function closeMenus() { $$('.engmenu').forEach(m => { m.hidden = true; }); $$('.engbtn').forEach(b => b.setAttribute('aria-expanded', 'false')); }

/* Engine picker */
function buildEngine(w) {
  w.innerHTML = '<button type="button" class="engbtn" aria-haspopup="menu" aria-expanded="false"><svg class="i cur"><use href="#l-google"/></svg><svg class="i s chev"><use href="#s-chev"/></svg></button>' +
    '<div class="engmenu" role="menu" aria-label="Search engine" hidden><h4>Search with</h4>' +
    Object.entries(ENGINES).map(([id, g]) => '<button type="button" class="engopt" role="menuitemradio" data-engine="' + id + '" title="' + g.sub + '" aria-checked="false"><span class="lg"><svg class="i"><use href="#' + g.logo + '"/></svg></span><span class="tx"><b>' + g.label + '</b><small>' + g.sub + '</small></span><svg class="i s chk"><use href="#s-check"/></svg></button>').join('') + '</div>';
  const b = w.querySelector('.engbtn'), m = w.querySelector('.engmenu'), opts = [...m.querySelectorAll('.engopt')];
  /* keep the menu on screen: open upward when there is more room above, and scroll inside the menu when neither side fits */
  const fit = () => {
    m.classList.remove('eng-up'); m.style.maxHeight = '';
    const r = b.getBoundingClientRect(), below = innerHeight - r.bottom - 22, above = r.top - (r.top > 110 ? 118 : 22), need = m.scrollHeight + 4;   /* the top bar covers the first 104px */
    if (need <= below) return;
    const up = above > below; m.classList.toggle('eng-up', up); if (need > (up ? above : below)) m.style.maxHeight = Math.max(150, up ? above : below) + 'px';
  };
  const open = v => { closeMenus(); m.hidden = !v; b.setAttribute('aria-expanded', v); if (v) { fit(); (m.querySelector('[aria-checked=true]') || opts[0]).focus({ preventScroll: true }); const on = m.querySelector('[aria-checked=true]'); if (on) on.scrollIntoView({ block: 'nearest' }); } };
  b.addEventListener('click', () => open(m.hidden));
  b.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); open(true); } });
  m.addEventListener('keydown', e => {
    const i = opts.indexOf(document.activeElement);
    if (/^Arrow(Down|Up|Left|Right)$/.test(e.key)) { e.preventDefault(); opts[(i + (/Down|Right/.test(e.key) ? 1 : -1) + opts.length) % opts.length].focus(); }
    else if (e.key === 'Tab') closeMenus();
  });
  m.addEventListener('click', e => { const o = e.target.closest('.engopt'); if (o) { closeMenus(); b.focus(); setEngine(o.dataset.engine); } });
}
function setEngine(id) {
  if (!ENGINES[id]) return;
  defEngine = cur.engine = id; store.set('district.engine', id);
  const e = entry(); if (e.q) search(e.q); else paintEngine();
}
/* The AI button opens the AI that belongs to the selected search engine (Google AI Mode, Bing Copilot, Duck.ai, Ask Brave, ...).
   Settings can point it at another engine, at District's own AI page, or at an address of your own ({q} is replaced by what you typed). */
function aiTarget(q) {
  const src = prefs.aiBtn || 'auto', id = ENGINES[src] ? src : (cur ? cur.engine : defEngine), g = ENGINES[id];
  if (src === 'district') return { internal: AI_URL };
  if (src === 'custom') {
    const t = String(prefs.aiBtnUrl || '').trim(), u = t && normUrl(t.replace('{q}', q ? enc(q) : ''));
    if (u) return { url: u, label: hostOf(u) + (q ? ': ' + q : '') };
  }
  return { url: g.ai.url(q), engine: id, q: q || g.ai.label, label: g.ai.label + (q ? ': ' + q : '') };
}
function aiBtnName() {
  const src = prefs.aiBtn || 'auto';
  if (src === 'district') return 'AI';
  if (src === 'custom' && String(prefs.aiBtnUrl || '').trim()) return 'AI';
  return ENGINES[ENGINES[src] ? src : (cur ? cur.engine : defEngine)].ai.label;
}
function paintAiBtn() {
  const n = aiBtnName(), t = n === 'AI' ? (prefs.aiBtn === 'district' ? 'Ask District’s AI' : 'Ask the AI') : 'Ask ' + n + ' (the AI of the selected search engine)';
  const sp = el.aiMode.querySelector('span'); if (sp) sp.textContent = 'AI Mode'; /* the label never changes; the tooltip names the engine */ el.aiMode.title = t; el.aiMode.setAttribute('aria-label', t);
}
function paintEngine() {
  const id = cur ? cur.engine : defEngine, g = ENGINES[id]; paintAiBtn();
  $$('.engbtn .cur use').forEach(u => u.setAttribute('href', '#' + g.logo));
  $$('.engbtn').forEach(b => b.setAttribute('aria-label', 'Search engine: ' + g.label + '. Change'));
  $$('.engopt').forEach(o => o.setAttribute('aria-checked', o.dataset.engine === id));
  el.q.placeholder = 'Search ' + g.label + ' or type URL…';
}
document.addEventListener('click', e => { if (!e.target.closest('.eng-wrap')) closeMenus(); });

/* The engines' own icons. Each one is fetched once through the tunnel, kept as a small PNG in this browser, and swapped into the
   sprite, so every place that shows the engine (menu, address bar, tabs) updates at once. Until then a letter badge stands in. */
const engineIcons = (() => {
  const KEY = 'district.engineIcons', saved = store.get(KEY, {}) || {};
  const ids = () => Object.keys(ENGINES).filter(id => { const sy = document.getElementById(ENGINES[id].logo); return sy && (sy.querySelector('text') || sy.dataset.real); });
  const put = (id, data) => { const sy = document.getElementById(ENGINES[id].logo); if (!sy || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data)) return false; sy.innerHTML = '<image href="' + data + '" width="64" height="64"/>'; sy.dataset.real = '1'; return true; };
  const sources = host => ['https://icons.duckduckgo.com/ip3/' + host + '.ico', 'https://www.google.com/s2/favicons?domain=' + host + '&sz=128', 'https://' + host + '/favicon.ico'];
  async function png(blob) {
    const bmp = await createImageBitmap(blob); if (bmp.width < 12 || bmp.height < 12) throw new Error('too small');
    const c = document.createElement('canvas'); c.width = c.height = 64; const k = Math.min(64 / bmp.width, 64 / bmp.height);
    c.getContext('2d').drawImage(bmp, (64 - bmp.width * k) / 2, (64 - bmp.height * k) / 2, bmp.width * k, bmp.height * k); return c.toDataURL('image/png');
  }
  async function grab(id) {
    for (const u of sources(ENGINES[id].host)) {
      try {
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 9000);
        const r = await DP.fetch(u, { signal: ac.signal }); clearTimeout(t); if (!r.ok) continue;
        const b = await r.blob(); if (b.size < 100 || b.size > 300000) continue; return await png(b);
      } catch { /* try the next place */ }
    }
    return null;
  }
  const show = () => Object.keys(saved).forEach(id => { if (ENGINES[id] && typeof saved[id] === 'string') put(id, saved[id]); });
  return {
    show,
    async boot() {
      const need = ids().filter(id => !saved[id]); if (!need.length) return;
      const tried = store.get(KEY + '.tried', 0); if (Date.now() - tried < 6 * 3600e3) return;   // don't hammer a blocked service on every load
      store.set(KEY + '.tried', Date.now());
      for (const id of need) { const d = await grab(id); if (d && put(id, d)) { saved[id] = d; store.set(KEY, saved); } }
    }
  };
})();
engineIcons.show();


/* Recent searches + live suggestions. Typed text goes only to the chosen engine's own suggestion service (Startpage uses Google's), through the proxy. */
let recent = store.get('district.history', []).filter(h => typeof h === 'string').slice(0, CONFIG.historyLimit);
function addRecent(q) { if (prefs.incognito) return; recent = [q, ...recent.filter(h => h.toLowerCase() !== q.toLowerCase())].slice(0, CONFIG.historyLimit); store.set('district.history', recent); }
let sid = 0; const sugCache = new Map();
/* The engines reply in one of two shapes: ["query", ["a", "b"]] or [{"phrase": "a"}, ...] */
const hintList = d => {
  if (Array.isArray(d) && Array.isArray(d[1])) return d[1];
  if (Array.isArray(d) && d.every(x => x && typeof x === 'object')) return d.map(x => x.phrase || x.value || x.q);
  if (d && Array.isArray(d.suggestions)) return d.suggestions;
  throw 0;
};
async function remote(q) {
  const id = cur ? cur.engine : defEngine, k = id + '|' + q.toLowerCase(); if (sugCache.has(k)) return sugCache.get(k);
  const ask = u => { const ac = new AbortController(); setTimeout(() => ac.abort(), 6000); return DP.fetch(u, { signal: ac.signal }).then(r => r.json()).then(hintList); };
  let l = []; try { l = await ask(ENGINES[id].hint(q)); } catch { /* that engine's service is down or blocked: local history only */ }
  l = l.filter(s => typeof s === 'string'); if (sugCache.size > 100) sugCache.clear(); sugCache.set(k, l); return l;
}
function suggestBox(input, box, pick) {
  let items = [], sel = -1, seq = 0, timer, raw = '';
  const show = (list, typed) => {
    items = list; sel = -1;
    box.replaceChildren(...list.map((it, i) => {
      const li = document.createElement('li'), sp = document.createElement('span');
      li.setAttribute('role', 'option'); li.dataset.i = i; li.append(svg(it.k === 'h' ? 's-history' : 's-search'));
      if (it.k === 's' && typed && it.t.toLowerCase().startsWith(typed.toLowerCase())) { const b = document.createElement('b'); b.textContent = it.t.slice(typed.length); sp.append(typed, b); }
      else sp.textContent = it.t;
      li.append(sp); return li;
    }));
    box.hidden = !list.length || document.activeElement !== input;
  };
  const update = () => {
    clearTimeout(timer); const my = ++seq, typed = input.value.trim(), low = typed.toLowerCase(); raw = input.value;
    if (!typed) return show(recent.map(t => ({ t, k: 'h' })), '');
    const local = recent.filter(h => h.toLowerCase().startsWith(low) && h.toLowerCase() !== low).slice(0, 3).map(t => ({ t, k: 'h' }));
    show(local, typed);
    timer = setTimeout(async () => {
      const rem = await remote(typed); if (my !== seq || !rem.length) return;
      const seen = new Set(local.map(l => l.t.toLowerCase()));
      show([...local, ...rem.filter(s => !seen.has(s.toLowerCase()) && s.toLowerCase() !== low).map(t => ({ t, k: 's' }))].slice(0, 8), typed);
    }, 130);
  };
  input.addEventListener('input', update);
  input.addEventListener('pointerdown', () => { if (box.hidden) update(); });
  input.addEventListener('blur', () => { box.hidden = true; });
  input.addEventListener('keydown', e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    if (box.hidden || !items.length) { if (e.key === 'ArrowDown') update(); return; }
    e.preventDefault(); sel += e.key === 'ArrowDown' ? 1 : -1;
    if (sel < -1) sel = items.length - 1; if (sel >= items.length) sel = -1;
    input.value = sel >= 0 ? items[sel].t : raw;
    [...box.children].forEach((c, i) => c.setAttribute('aria-selected', i === sel));
  });
  box.addEventListener('mousedown', e => e.preventDefault());
  box.addEventListener('click', e => { const li = e.target.closest('li'); if (li) pick(items[li.dataset.i].t); });
  return update;
}
const openQ = suggestBox(el.q, el.hist, t => { el.q.value = t; el.clear.hidden = false; search(t); });
const openOmni = suggestBox(el.omni, el.omniSugg, t => { el.omni.value = t; search(t); });

el.form.addEventListener('submit', e => { e.preventDefault(); search(el.q.value); });
el.omniForm.addEventListener('submit', e => { e.preventDefault(); search(el.omni.value); });
el.omni.addEventListener('focus', () => el.omni.select());
el.q.addEventListener('input', () => { el.clear.hidden = !el.q.value; showMsg(''); if (cur) cur.draft = el.q.value; });
el.clear.addEventListener('click', () => { el.q.value = ''; el.clear.hidden = true; el.q.focus(); });
[el.sideHome, el.homeBtn].forEach(b => b.addEventListener('click', goHome));
el.tabNew.addEventListener('click', () => newTab());
el.back.addEventListener('click', () => step(-1));
el.fwd.addEventListener('click', () => step(1));
el.reload.addEventListener('click', () => { cur.err = null; if (cur.frame) { delete cur.frame.dataset.u; render(); } });
el.fs.addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); });
document.addEventListener('fullscreenchange', () => el.fs.querySelector('use').setAttribute('href', document.fullscreenElement ? '#s-min' : '#s-max'));

/* Cloak: open this page inside about:blank, then replace this tab with Google Classroom */
let allowLeave = false;
const goAway = u => { allowLeave = true; location.replace(u); };
const reloadApp = () => { allowLeave = true; location.reload(); };
addEventListener('beforeunload', e => { if (prefs.closePrev && !allowLeave) { e.preventDefault(); e.returnValue = 'Are you sure you would like to close this tab?'; return e.returnValue; } });
function cloak() {
  const name = 'district-cloaked'; let w;
  if (prefs.cloakMethod === 'blob') w = window.open(URL.createObjectURL(new Blob([DISTRICT_SRC()], { type: 'text/html' })), name);
  else {
    w = window.open('about:blank', name);
    if (w) {
      try { w.document.open(); w.document.write(DISTRICT_SRC()); w.document.close(); }
      catch { const d = w.document, f = d.createElement('iframe'); d.body.style.cssText = 'margin:0;height:100vh;background:#1d1e20'; f.src = location.href; f.style.cssText = 'border:0;width:100%;height:100%;display:block'; d.body.append(f); }
    }
  }
  if (!w) { toast('Pop-ups are blocked. Allow pop-ups for this page, then try again.'); return; }
  goAway(SAFE_URL);
}
el.cloak.addEventListener('click', cloak);

/* Shortcuts: the sidebar and the shortcuts bar each keep their own list */
function loadSc(k) { const v = store.get('district.sc.' + k, null); return Array.isArray(v) ? v.filter(s => s && typeof s.name === 'string' && typeof s.url === 'string' && !s.url.startsWith('district:games') && isIcon(s.icon)).slice(0, CONFIG.maxShortcuts).map(s => s.url === 'https://www.google.com/search?q=best+AI+tools' ? { ...s, url: 'district:ai' } : s.url === 'https://www.google.com/search?q=free+online+games' ? { ...s, url: 'district:games' } : s.url === 'https://www.google.com/search?q=music+streaming' ? { ...s, url: 'district:music' } : s.url === 'https://www.google.com/search?q=YouTube' ? { ...s, url: 'district:youtube' } : s) : DEFAULT_SC(); }
let sc = { side: loadSc('side'), tiles: loadSc('tiles') }, scKind = 'tiles';
if (store.get('district.sc.ver', 0) < 3) {
  /* older saved lists get YouTube and Chat, and lists still in the old default order move to the new one */
  const OLD = ['AI', 'Games', 'Music', 'YouTube', 'Chat'], NEW = DEFAULT_SC();
  ['side', 'tiles'].forEach(k => {
    NEW.filter(d => d.name === 'YouTube' || d.name === 'Chat').forEach(d => { if (!sc[k].some(x => x.name === d.name) && sc[k].length < CONFIG.maxShortcuts) sc[k].push(d); });
    const have = sc[k].filter(x => OLD.includes(x.name)).map(x => x.name);
    if (have.join() === OLD.filter(n => have.includes(n)).join()) { const first = NEW.map(d => sc[k].find(x => x.name === d.name)).filter(Boolean); sc[k] = [...first, ...sc[k].filter(x => !first.includes(x))]; }
  });
  store.set('district.sc.ver', 3); store.set('district.sc.side', sc.side); store.set('district.sc.tiles', sc.tiles);
}
if (store.get('district.sc.ver', 0) < 4) {
  /* the Chat shortcut was only a placeholder search; take it out of saved lists */
  ['side', 'tiles'].forEach(k => { sc[k] = sc[k].filter(x => !(x.name === 'Chat' && /^https:\/\/www\.google\.com\/search\?q=Chat$/.test(x.url))); });
  store.set('district.sc.ver', 4); store.set('district.sc.side', sc.side); store.set('district.sc.tiles', sc.tiles);
}
if (store.get('district.sc.ver', 0) < 5) {
  /* saved lists get the Twitch shortcut once, after YouTube */
  const twitch = DEFAULT_SC().find(d => d.url === 'district:twitch');
  ['side', 'tiles'].forEach(k => {
    if (!sc[k].length || sc[k].some(x => x.url === twitch.url) || sc[k].length >= CONFIG.maxShortcuts) return;
    const after = sc[k].findIndex(x => x.url === 'district:youtube');
    sc[k].splice(after < 0 ? sc[k].length : after + 1, 0, { ...twitch });
  });
  store.set('district.sc.ver', 5); store.set('district.sc.side', sc.side); store.set('district.sc.tiles', sc.tiles);
}
function saveSc() { store.set('district.sc.side', sc.side); store.set('district.sc.tiles', sc.tiles); }
const editing = { side: false, tiles: false };
function scItem(s, kind, anim) {
  const side = kind === 'side', ed = editing[kind], w = document.createElement('div'), b = document.createElement('button');
  w.className = (side ? 'sc-item' : 'tile-wrap') + (s === enterRef ? ' enter' : ''); w._s = s;
  if (ed) w.draggable = true;
  b.type = 'button'; b.className = (side ? 'sc' : 'tile') + (ed ? ' ed' : ''); b.append(svg(s.icon));
  if (side) { b.setAttribute('aria-label', (ed ? 'Edit shortcut ' : '') + s.name); b.dataset.tip = ed ? 'Edit ' + s.name : s.name; }
  else { const sp = document.createElement('span'); sp.textContent = s.name; b.append(sp); if (ed) b.setAttribute('aria-label', 'Edit shortcut ' + s.name); }
  b.addEventListener('click', () => ed ? openSc(kind, s) : s.url.startsWith('district:') ? openInternal(s.url) : goTo({ url: s.url, label: s.name, icon: s.icon }));
  w.append(b);
  if (ed) {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'sc-x' + (anim ? ' chipin' : ''); x.setAttribute('aria-label', 'Delete shortcut ' + s.name); x.append(svg('s-x'));
    x.addEventListener('click', async () => {
      if (!await ask('Delete shortcut?', 'Are you sure you want to delete “' + s.name + '”? You can add it again with New.', 'Delete')) return;
      leave(w, () => { sc[kind] = sc[kind].filter(o => o !== s); saveSc(); renderShortcuts(); });
    });
    w.append(x);
  }
  return w;
}
function flip(box, mutate) {
  const items = [...box.children], first = new Map(items.map(n => [n, n.getBoundingClientRect()]));
  mutate();
  items.forEach(n => { const a = first.get(n), b = n.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (dx || dy) n.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)' }); });
}
function paintSideCurrent() {
  if (!cur) return;
  const u = entry().url;
  el.sideList.querySelectorAll('.sc-item').forEach(w => { const b = w.firstElementChild; if (b && w._s) b.setAttribute('aria-current', !!u && w._s.url === u ? 'page' : 'false'); });
}
function wireReorder(box, kind) {
  let drag = null;
  box.addEventListener('dragstart', e => { const w = e.target.closest ? e.target.closest('[draggable=true]') : null; if (!w || !editing[kind]) return; drag = w; w.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'shortcut'); });
  box.addEventListener('dragover', e => {
    if (!drag) return; e.preventDefault();
    const over = e.target.closest('[draggable=true]'); if (!over || over === drag) return;
    const r = over.getBoundingClientRect(), after = kind === 'side' ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
    flip(box, () => box.insertBefore(drag, after ? over.nextSibling : over));
  });
  box.addEventListener('dragend', () => {
    if (!drag) return; drag.classList.remove('dragging');
    sc[kind] = [...box.querySelectorAll('[draggable=true]')].map(n => n._s); drag = null; saveSc(); renderShortcuts();
  });
  box.addEventListener('keydown', e => {
    if (!editing[kind] || !e.altKey || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const w = e.target.closest('[draggable=true]'); if (!w) return; e.preventDefault();
    const list = sc[kind], i = list.indexOf(w._s), j = i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; saveSc(); renderShortcuts();
    const nb = [...box.querySelectorAll('[draggable=true]')][j]; if (nb) nb.querySelector('button').focus();
    toast('Moved ' + w._s.name + ' to position ' + (j + 1) + '.');
  });
}
wireReorder(el.sideList, 'side'); wireReorder(el.tiles, 'tiles');
function actBtn(kind, mode, anim) {
  const side = kind === 'side', b = document.createElement('button'), w = document.createElement('div');
  const info = { new: ['s-new', 'New', 'New ' + (side ? 'sidebar' : 'shortcuts bar') + ' shortcut'], edit: ['s-pencil', 'Edit', 'Edit shortcuts'], done: ['s-check', 'Done', 'Finish editing shortcuts'] }[mode];
  b.type = 'button'; b.className = (side ? 'sc' : 'tile') + ' act' + (anim ? ' enter' : ''); b.append(svg(info[0])); b.setAttribute('aria-label', info[2]);
  if (side) b.dataset.tip = info[1]; else { const sp = document.createElement('span'); sp.textContent = info[1]; b.append(sp); }
  b.addEventListener('click', () => { if (mode === 'new') openSc(kind); else { editing[kind] = mode === 'edit'; renderShortcuts(true); } });
  if (side) return b; w.className = 'tile-wrap'; w.append(b); return w;
}
function renderShortcuts(anim) { renderShortcuts0(anim); paintSideCurrent(); }
function renderShortcuts0(anim) {
  const kinds = [['side', el.sideList], ['tiles', el.tiles]];
  kinds.forEach(([k, box]) => {
    const ed = editing[k];
    box.replaceChildren(...sc[k].map(s => scItem(s, k, anim)), ...(ed && sc[k].length < CONFIG.maxShortcuts ? [actBtn(k, 'new', anim)] : []), actBtn(k, ed ? 'done' : 'edit', anim));
    if (k === 'side') box.classList.toggle('editing', ed); else box.classList.toggle('many', box.children.length > 7);
  });
  enterRef = null;
}
let scEditing = null;
function openSc(kind, ex) {
  scKind = kind; scEditing = ex || null;
  el.scName.value = ex ? ex.name : ''; el.scUrl.value = ex ? (ex.url.startsWith('district:') ? 'district://' + ex.url.slice(9) : ex.url) : ''; el.scErr.textContent = '';
  el.scUrl.removeAttribute('aria-invalid');
  scIcon = ex ? ex.icon : ICONS[0][0]; scIconQ = ''; el.scIsearch.value = ''; paintScIcons(true);
  if (ex && !el.scIcons.querySelector('[aria-pressed=true]')) { const b = mk('button', 'ico'), ib = mk('span', 'ibox'); b.type = 'button'; b.dataset.id = ex.icon; b.setAttribute('aria-pressed', 'true'); ib.append(svg(ex.icon)); b.append(ib); el.scIcons.prepend(b); }
  el.scTitle.textContent = ex ? 'Edit shortcut' : 'New shortcut'; el.scSubmit.textContent = ex ? 'Save' : 'Add';
  el.scWhere.textContent = (ex ? 'Changes apply to the ' : 'Adds to the ') + (kind === 'side' ? 'sidebar' : 'shortcuts bar') + ' only.';
  el.scDialog.showModal(); el.scName.focus();
}
let scIcon = 's-ai', scIconQ = '', scIconN = 0;
function scIconList() {
  const q = scIconQ.trim().toLowerCase(), k = q.replace(/\s+/g, '-');
  const base = ICONS.filter(([id, n]) => !q || n.toLowerCase().includes(q) || id.includes(k));
  const lu = Object.keys(LUCIDE).filter(n => !q || n.includes(k)).map(n => ['i-' + n, n.replace(/-/g, ' ')]);
  return [...base, ...lu.filter(x => !base.some(b => b[0] === x[0]))];
}
function paintScIcons(reset) {
  const list = scIconList();
  if (reset) { scIconN = 0; el.scIcons.replaceChildren(); el.scIcons.scrollTop = 0; }
  const next = list.slice(scIconN, scIconN + 120); scIconN += next.length;
  el.scIcons.append(...next.map(([id, n]) => {
    const b = mk('button', 'ico'), ib = mk('span', 'ibox');
    b.type = 'button'; b.title = n; b.dataset.id = id; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', id === scIcon); ib.append(svg(id)); b.append(ib); return b;
  }));
  if (reset && !list.length) { const e = mk('p', 'ico-none'); e.textContent = 'No icons match that.'; el.scIcons.append(e); }
}
el.scIcons.addEventListener('click', e => {
  const b = e.target.closest('.ico'); if (!b) return;
  scIcon = b.dataset.id; el.scIcons.querySelectorAll('.ico').forEach(x => x.setAttribute('aria-pressed', x === b));
});
el.scIcons.addEventListener('scroll', () => { if (el.scIcons.scrollTop + el.scIcons.clientHeight > el.scIcons.scrollHeight - 60 && scIconN < scIconList().length) paintScIcons(false); });
let scIT = 0; el.scIsearch.addEventListener('input', () => { clearTimeout(scIT); scIT = setTimeout(() => { scIconQ = el.scIsearch.value; paintScIcons(true); }, 120); });
el.scCancel.addEventListener('click', () => el.scDialog.close());
el.scForm.addEventListener('submit', e => {
  e.preventDefault();
  if (!scEditing && sc[scKind].length >= CONFIG.maxShortcuts) { el.scDialog.close(); return; }
  const url = normUrl(el.scUrl.value);
  if (!url) { el.scErr.textContent = 'Enter a valid web address, like example.com.'; el.scUrl.setAttribute('aria-invalid', 'true'); el.scUrl.focus(); return; }
  const data = { name: el.scName.value.trim() || hostOf(url) || url, url, icon: scIcon };
  if (scEditing) Object.assign(scEditing, data); else { enterRef = data; sc[scKind].push(data); }
  saveSc(); renderShortcuts(); el.scDialog.close();
});

/* Bookmarks */
let bms = store.get('district.bm', []).filter(b => b && typeof b.url === 'string' && !b.url.startsWith('district:games') && typeof b.name === 'string' && isIcon(b.icon)), popBm = null, popAnchor = null;
function commitBms() { store.set('district.bm', bms); renderBms(); syncStar(); }
function renderBms() {
  el.bmbar.hidden = !bms.length;
  el.bmbar.replaceChildren(...bms.map(b => {
    const n = document.createElement('button'), label = b.name || hostOf(b.url);
    n.type = 'button'; n.className = 'bm' + (b === enterRef ? ' enter' : ''); n.title = label + ' · ' + b.url; n.setAttribute('aria-label', label); n.append(svg(b.icon));
    if (!b.iconOnly && b.name) { const s = document.createElement('span'); s.textContent = b.name; n.append(s); }
    n.addEventListener('click', () => goTo({ url: b.url, label, q: b.q, engine: b.engine, icon: b.icon }));
    n.addEventListener('contextmenu', e => { e.preventDefault(); openPop(b, n); });
    return n;
  }));
  enterRef = null;
}
function syncStar() {
  const e = cur ? entry() : { url: '' }, on = !!e.url && bms.some(b => b.url === e.url);
  el.pin.disabled = !e.url || isInternal(e.url); el.pin.classList.toggle('on', on); el.pin.setAttribute('aria-pressed', on);
}
el.pin.addEventListener('click', () => {
  const e = entry(); if (!e.url) return;
  let b = bms.find(x => x.url === e.url);
  if (!b) { b = { name: e.label || hostOf(e.url), url: e.url, icon: tabIcon(e), iconOnly: false, q: e.q, engine: e.engine }; enterRef = b; bms.push(b); commitBms(); }
  openPop(b, el.pin);
});
function openPop(b, anchor) {
  popBm = b; popAnchor = anchor;
  el.bmName.value = b.name; el.bmUrl.value = b.url; el.bmIcon.checked = !!b.iconOnly; el.bmUrl.removeAttribute('aria-invalid');
  el.bmTitle.textContent = 'Edit bookmark';
  el.bmPop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = Math.min(330, innerWidth - 16);
  Object.assign(el.bmPop.style, { width: w + 'px', left: Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px', top: r.bottom + 8 + 'px' });
  el.bmName.focus(); el.bmName.select();
}
function closePop() {
  if (el.bmPop.hidden) return;
  el.bmPop.hidden = true; popBm = null;
  if (popAnchor && popAnchor.isConnected && finePointer()) popAnchor.focus();
}
el.bmName.addEventListener('input', () => { popBm.name = el.bmName.value; commitBms(); });
el.bmIcon.addEventListener('change', () => { popBm.iconOnly = el.bmIcon.checked; commitBms(); });
el.bmUrl.addEventListener('input', () => {
  const u = normUrl(el.bmUrl.value); el.bmUrl.setAttribute('aria-invalid', !u);
  if (u && u !== popBm.url) { popBm.url = u; delete popBm.q; delete popBm.engine; commitBms(); }
});
el.bmRemove.addEventListener('click', () => { const b = popBm, n = el.bmbar.children[bms.indexOf(b)]; closePop(); leave(n, () => { bms = bms.filter(x => x !== b); commitBms(); }); });
el.bmDone.addEventListener('click', closePop);
el.bmPop.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') closePop(); });
document.addEventListener('pointerdown', e => { if (!el.bmPop.hidden && !e.target.closest('#bm-pop,#pin,.bm')) closePop(); });

