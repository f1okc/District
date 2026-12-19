/* Soundboard: tap a pad to play a sound.
   The built-in sounds are not stored in District. Each one is fetched through the tunnel the first time you play it
   (the list is in data/sounds.js) and kept in this browser afterwards. Your own clips are stored in this browser only. */
const SB_FAV = 'district.sb.fav', SB_VOL = 'district.sb.vol', SB_OVL = 'district.sb.overlap', SB_MINE = 'district.sb.mine', SB_MAX = 60, SB_FILE_MAX = 10 * 1024 * 1024;
const SB_ICONS = { reactions: 'i-smile', yesno: 'i-thumbs-up', talk: 'i-message-circle', laughs: 'i-laugh', gross: 'i-wind', fun: 'i-party-popper', mine: 'i-audio-lines' };
const sb = {
  ctx: null, dec: null, master: null, bufs: new Map(), pend: new Map(), voices: new Set(), fail: new Set(), wait: new Set(), pads: new Map(),
  fav: new Set(store.get(SB_FAV, []).filter(x => typeof x === 'string')), vol: Math.min(100, Math.max(0, +store.get(SB_VOL, 80) || 0)), overlap: store.get(SB_OVL, true) !== false,
  mine: store.get(SB_MINE, []).filter(m => m && m.id && m.name), view: 'all', q: '', base: (store.get('district.sb.base', '') || SB_BASE).replace(/\/*$/, '/'), ui: null
};
const sbDb = () => new Promise((ok, no) => { const r = indexedDB.open('district-sounds', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function sbPut(id, blob) { const db = await sbDb(); return new Promise((ok, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(blob, id); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
async function sbGet(id) { const db = await sbDb(); return new Promise((ok, no) => { const q = db.transaction('files').objectStore('files').get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); }
async function sbDel(id) { const db = await sbDb(); return new Promise(ok => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').delete(id); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
const sbSaveMine = () => store.set(SB_MINE, sb.mine);
const sbHue = n => [...String(n)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 11);
const sbAll = () => [
  ...sb.mine.map(m => ({ id: 'm:' + m.id, key: m.id, name: m.name, cat: 'mine', mine: true })),
  ...SB_SOUNDS.map(([name, file, cat]) => ({ id: 'b:' + file, name, cat, url: sb.base + encodeURIComponent(file) }))
];
const sbCatName = c => c === 'mine' ? 'My sounds' : (SB_CATS.find(x => x[0] === c) || [0, c])[1];

/* ---- audio ---- */
function sbCtx() {
  if (!sb.ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) throw new Error('This browser can’t play sounds this way.');
    sb.ctx = new C(); sb.master = sb.ctx.createGain(); sb.master.gain.value = sb.vol / 100; sb.master.connect(sb.ctx.destination);
  }
  if (sb.ctx.state === 'suspended') sb.ctx.resume().catch(() => {});
  return sb.ctx;
}
async function sbFetch(url) {
  let c = null;
  try { c = await caches.open('district-sounds'); const hit = await c.match(url); if (hit) return await hit.arrayBuffer(); } catch { c = null; }
  const r = await DP.fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
  let copy = null; try { copy = r.clone(); } catch { /* no cache copy */ }
  const ab = await r.arrayBuffer();
  if (c && copy) c.put(url, copy).catch(() => {});
  return ab;
}
/* decoding is done on an offline context, so it works before the first tap (no sound is started) */
const sbDecoder = () => sb.dec || (sb.dec = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100));
function sbBuffer(s) {
  if (sb.bufs.has(s.id)) return Promise.resolve(sb.bufs.get(s.id));
  if (sb.pend.has(s.id)) return sb.pend.get(s.id);
  const p = (async () => {
    let ab;
    if (s.mine) { const b = await sbGet(s.key); if (!b) throw new Error('That clip is missing from this browser.'); ab = await b.arrayBuffer(); } else ab = await sbFetch(s.url);
    const buf = await sbDecoder().decodeAudioData(ab); sb.bufs.set(s.id, buf); return buf;
  })();
  sb.pend.set(s.id, p); const done = () => sb.pend.delete(s.id); p.then(done, done); return p;
}
const sbIsPlaying = id => { for (const v of sb.voices) if (v.s.id === id) return true; return false; };
function sbPaint(s) {
  const p = sb.pads.get(s.id); if (!p) return;
  const st = sbIsPlaying(s.id) ? 'playing' : sb.wait.has(s.id) ? 'loading' : sb.fail.has(s.id) ? 'error' : '';
  p.dataset.st = st; p.firstChild.setAttribute('aria-busy', st === 'loading');
  const n = p.querySelector('.sbp-n'); if (n) n.title = st === 'error' ? 'Couldn’t load this one. Tap to try again.' : '';
}
const sbAny = () => sb.voices.size > 0;
function sbStop() { const all = [...sb.voices]; sb.voices.clear(); all.forEach(v => { try { v.src.onended = null; v.src.stop(); } catch { /* already over */ } sbPaint(v.s); }); sbBar(); }
async function sbPlay(s) {
  Ach.track('sbPlay');
  try { sbCtx(); } catch (e) { toast(e.message); return; }
  if (sb.wait.has(s.id)) return;
  let buf = sb.bufs.get(s.id);
  if (!buf) {
    sb.wait.add(s.id); sb.fail.delete(s.id); sbPaint(s);
    try { buf = await sbBuffer(s); } catch { sb.fail.add(s.id); sb.wait.delete(s.id); sbPaint(s); toast('Couldn’t load “' + s.name + '”. Check your connection and tap it again.'); return; }
    sb.wait.delete(s.id);
  }
  if (!sb.overlap) sbStop();
  const src = sb.ctx.createBufferSource(), g = sb.ctx.createGain(), v = { s, src };
  src.buffer = buf; src.connect(g); g.connect(sb.master); sb.voices.add(v);
  src.onended = () => { sb.voices.delete(v); sbPaint(s); sbBar(); };
  src.start(); sbPaint(s); sbBar();
}

/* ---- favorites and your own clips ---- */
function sbToggleFav(s) {
  if (sb.fav.has(s.id)) sb.fav.delete(s.id); else sb.fav.add(s.id);
  store.set(SB_FAV, [...sb.fav]); if (sb.ui) { sb.ui.render(); sb.ui.count(); }
}
async function sbAdd(files) {
  let n = 0;
  for (const f of files) {
    if (sb.mine.length >= SB_MAX) { toast('You can keep up to ' + SB_MAX + ' clips of your own.'); break; }
    if (!/^audio\//.test(f.type) && !/\.(mp3|wav|ogg|oga|m4a|aac|flac|webm|opus)$/i.test(f.name)) { toast(f.name + ' isn’t an audio file, so it was skipped.'); continue; }
    if (f.size > SB_FILE_MAX) { toast(f.name + ' is bigger than 10 MB, so it was skipped.'); continue; }
    try {
      const ab = await f.arrayBuffer(); await sbDecoder().decodeAudioData(ab.slice(0));
      const id = Math.random().toString(36).slice(2, 10);
      await sbPut(id, f); sb.mine.push({ id, name: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'My sound', size: f.size, t: Date.now() }); n++;
    } catch { toast('Couldn’t play ' + f.name + '. This browser may not support that kind of file.'); }
  }
  if (n) { sbSaveMine(); toast(n + (n === 1 ? ' clip' : ' clips') + ' added to My sounds.'); if (sb.ui) { sb.ui.go('mine'); sb.ui.count(); } }
}
async function sbRemove(s) {
  if (!await ask({ title: 'Remove “' + s.name + '”?', text: 'It is deleted from this browser.', ok: 'Remove', danger: true })) return;
  const v = [...sb.voices].filter(x => x.s.id === s.id); v.forEach(x => { sb.voices.delete(x); try { x.src.stop(); } catch { /* over */ } });
  sb.mine = sb.mine.filter(m => m.id !== s.key); sbSaveMine(); await sbDel(s.key); sb.bufs.delete(s.id); sb.fav.delete(s.id); store.set(SB_FAV, [...sb.fav]);
  if (sb.ui) { sb.ui.render(); sb.ui.count(); } toast('Removed.');
}
async function sbRename(s) {
  const n = await ask({ title: 'Rename this clip', ok: 'Save', input: { label: 'Name', value: s.name } }); if (n == null) return;
  const m = sb.mine.find(x => x.id === s.key), name = String(n).trim().slice(0, 40); if (!m || !name) return;
  m.name = name; sbSaveMine(); if (sb.ui) sb.ui.render();
}
function sbBar() { if (sb.ui) sb.ui.stop.disabled = !sbAny(); }

/* ---- the page ---- */
function buildSoundboard(root) {
  ['audio-lines', 'star', 'upload', 'square', 'volume-2', 'volume-x', 'search', 'x', 'smile', 'thumbs-up', 'message-circle', 'laugh', 'wind', 'party-popper', 'trash-2', 'pencil', 'loader-circle', 'rotate-cw', 'external-link', 'circle-alert', 'heart'].forEach(luSym);
  const app = mk('div', 'exa sb-app'), rail = mk('nav', 'exa-rail'), main = mk('div', 'exa-main sb-main'), navs = {}, rh = mk('h1'), rp = mk('p', 'exa-lead');
  rail.setAttribute('aria-label', 'Soundboard sections'); rh.textContent = 'Soundboard'; rp.textContent = 'Tap a pad and it plays. Keep your favorites, or add clips of your own.'; rail.append(rh, rp);
  const nFav = mk('span', 'exa-n'), nMine = mk('span', 'exa-n');
  const defs = [['all', 'All sounds', 'i-audio-lines'], ['fav', 'Favorites', 'i-star'], ['mine', 'My sounds', 'i-upload']];
  const addNav = (id, label, ic, badge) => { const b = mk('button', 'exa-nav'); b.type = 'button'; b.append(svg(ic), label); if (badge) b.append(badge); b.addEventListener('click', () => go(id)); rail.append(b); navs[id] = b; };
  defs.forEach(([id, l, ic]) => addNav(id, l, ic, id === 'fav' ? nFav : id === 'mine' ? nMine : null));
  const cl = mk('div', 'sb-cl'); cl.textContent = 'Categories'; rail.append(cl);
  SB_CATS.forEach(([id, l]) => addNav(id, l, SB_ICONS[id]));
  const warn = mk('p', 'exa-warn'); warn.append(svg('i-heart'), 'Sounds come from the digitalcolony/soundboard-pwa project and load when you play them.'); rail.append(warn);

  /* top bar: search, stop, volume, overlap */
  const bar = mk('form', 'exa-bar sb-bar'), field = mk('input'), clear = mk('button', 'exa-clr'), top = mk('div', 'sb-top'), stop = mk('button', 'btn sb-stop');
  field.type = 'search'; field.placeholder = 'Search sounds'; field.setAttribute('aria-label', 'Search sounds'); field.autocomplete = 'off'; field.spellcheck = false;
  clear.type = 'button'; clear.hidden = true; clear.setAttribute('aria-label', 'Clear search'); clear.append(svg('i-x')); bar.append(svg('i-search'), field, clear); voiceAttach(field, { submit: false });
  stop.type = 'button'; stop.disabled = true; stop.append(svg('i-square'), 'Stop all'); stop.addEventListener('click', sbStop); top.append(bar, stop);
  const ctl = mk('div', 'sb-ctl'), vol = mk('div', 'sb-vol'), vi = mk('span', 'sb-vi'), rg = mk('input', 'rng'), rv = mk('span', 'rv');
  rg.type = 'range'; rg.min = 0; rg.max = 100; rg.step = 1; rg.value = sb.vol; rg.setAttribute('aria-label', 'Volume');
  const paintVol = () => { rv.textContent = sb.vol + '%'; rg.style.setProperty('--p', sb.vol + '%'); vi.replaceChildren(svg(sb.vol ? 'i-volume-2' : 'i-volume-x')); };
  rg.addEventListener('input', () => { sb.vol = +rg.value; if (sb.master) sb.master.gain.value = sb.vol / 100; paintVol(); });
  rg.addEventListener('change', () => store.set(SB_VOL, sb.vol));
  vol.append(vi, rg, rv); paintVol();
  const ov = chk('Let sounds overlap', sb.overlap, v => { sb.overlap = v; store.set(SB_OVL, v); }); ov.classList.add('sb-ov');
  ctl.append(vol, ov);

  const head = mk('header', 'sp-head sb-head'), h2 = mk('h2'), lead = mk('p'), slot = mk('div', 'sb-slot'), grid = mk('div', 'sb-grid'), empty = mk('div', 'sp-empty'), cred = mk('p', 'sb-credit');
  head.append(h2, lead); grid.setAttribute('role', 'list'); empty.hidden = true;
  const credLink = (t, fn) => { const b = mk('button', 'sb-link'); b.type = 'button'; b.textContent = t; b.addEventListener('click', fn); return b; };
  cred.append('Sounds are picked by their titles. If one is not okay, ', credLink('tell us', () => { ctPrefill = { kind: 'bug', text: 'Soundboard: ' }; openInternal(CONTACT_URL); }), '. The collection is ', credLink('digitalcolony/soundboard-pwa', () => openLinkInTab('https://github.com/digitalcolony/soundboard-pwa')), ' (MIT licence).');
  main.append(top, ctl, head, slot, grid, empty, cred);
  const up = upload({ title: 'Drop sound files here', hint: 'MP3, WAV, OGG or M4A, up to 10 MB each. They stay in this browser.', accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus', multiple: true, button: 'Choose sounds', icon: 'i-upload', onFiles: sbAdd });

  const list = () => {
    const q = sb.q.trim().toLowerCase(), all = sbAll();
    if (q) return all.filter(s => s.name.toLowerCase().includes(q) || sbCatName(s.cat).toLowerCase().includes(q));
    if (sb.view === 'fav') return all.filter(s => sb.fav.has(s.id));
    if (sb.view === 'mine') return all.filter(s => s.mine);
    return sb.view === 'all' ? all : all.filter(s => s.cat === sb.view);
  };
  const pad = (s, i) => {
    const w = mk('div', 'sbp'), b = mk('button', 'sbp-b'), ic = mk('span', 'sbp-i'), nm = mk('span', 'sbp-n'), eq = mk('span', 'sbp-eq'), f = mk('button', 'sbp-f');
    w.setAttribute('role', 'listitem'); w.style.setProperty('--h', sbHue(s.name)); w.dataset.id = s.id;
    b.type = 'button'; b.setAttribute('aria-label', 'Play ' + s.name); ic.append(svg(SB_ICONS[s.cat] || 'i-audio-lines')); ic.setAttribute('aria-hidden', 'true');
    nm.textContent = s.name; eq.setAttribute('aria-hidden', 'true'); eq.append(mk('i'), mk('i'), mk('i'), mk('i'));
    b.append(ic, nm, eq);
    if (i < 10 && !sb.q) { const k = mk('kbd', 'sbp-k'); k.textContent = String((i + 1) % 10); k.setAttribute('aria-hidden', 'true'); b.append(k); }
    b.addEventListener('click', () => sbPlay(s));
    const warm = () => { if (!sb.bufs.has(s.id) && !sb.fail.has(s.id) && !s.mine) { try { sbBuffer(s).catch(() => {}); } catch { /* no audio here */ } } };
    b.addEventListener('pointerenter', warm); b.addEventListener('focus', warm);
    f.type = 'button'; f.setAttribute('aria-pressed', sb.fav.has(s.id)); f.setAttribute('aria-label', (sb.fav.has(s.id) ? 'Remove ' : 'Add ') + s.name + (sb.fav.has(s.id) ? ' from favorites' : ' to favorites')); f.append(svg('i-star'));
    f.addEventListener('click', () => sbToggleFav(s));
    w.append(b, f);
    if (s.mine) {
      const a = mk('div', 'sbp-a'), r = mk('button'), d = mk('button'); r.type = d.type = 'button'; r.setAttribute('aria-label', 'Rename ' + s.name); d.setAttribute('aria-label', 'Remove ' + s.name); r.append(svg('i-pencil')); d.append(svg('i-trash-2'));
      r.addEventListener('click', () => sbRename(s)); d.addEventListener('click', () => sbRemove(s)); a.append(r, d); w.append(a);
    }
    sb.pads.set(s.id, w); return w;
  };
  const TXT = {
    all: ['All sounds', 'Tap a pad to play it. Press 1 to 0 for the first ten, and Space to stop everything.'],
    fav: ['Favorites', 'Tap the star on any pad to keep it here.'],
    mine: ['My sounds', 'Clips you added. They never leave this browser.']
  };
  function render() {
    const q = sb.q.trim(), items = list(), kept = new Set(items.map(s => s.id));
    h2.textContent = q ? 'Results for “' + q + '”' : (TXT[sb.view] || [sbCatName(sb.view)])[0];
    lead.textContent = q ? items.length + (items.length === 1 ? ' sound' : ' sounds') + ' match.' : sb.view in TXT ? TXT[sb.view][1] : 'Tap a pad to play it.';
    Object.entries(navs).forEach(([id, b]) => { const on = !q && id === sb.view; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    slot.replaceChildren(); if (sb.view === 'mine' && !q) slot.append(up);
    sb.pads.forEach((_, id) => { if (!kept.has(id)) sb.pads.delete(id); });
    grid.replaceChildren(...items.map(pad)); items.forEach(sbPaint);
    const none = !items.length; empty.hidden = !none; grid.hidden = none; empty.replaceChildren();
    if (none) {
      const ic = svg(q ? 'i-search' : sb.view === 'fav' ? 'i-star' : 'i-upload'), b = mk('b'), sp = mk('span');
      b.textContent = q ? 'No sounds match' : sb.view === 'fav' ? 'No favorites yet' : 'No clips yet'; sp.textContent = q ? 'Try a different word.' : sb.view === 'fav' ? 'Tap the star on a pad to save it here.' : 'Add some above, then tap them to play.';
      empty.append(ic, b, sp);
    }
  }
  function count() { nFav.textContent = sb.fav.size || ''; nFav.hidden = !sb.fav.size; nMine.textContent = sb.mine.length || ''; nMine.hidden = !sb.mine.length; }
  function go(id) { sb.view = id; sb.q = ''; field.value = ''; clear.hidden = true; render(); main.scrollTop = 0; }
  field.addEventListener('input', () => { sb.q = field.value; clear.hidden = !field.value; render(); });
  field.addEventListener('keydown', e => { if (e.key === 'Escape' && field.value) { e.preventDefault(); field.value = ''; sb.q = ''; clear.hidden = true; render(); } });
  clear.addEventListener('click', () => { field.value = ''; sb.q = ''; clear.hidden = true; render(); field.focus(); });
  bar.addEventListener('submit', e => e.preventDefault());

  /* keys: 1 to 0 play the first ten pads, Space stops, / jumps to search */
  document.addEventListener('keydown', e => {
    if (!root.isConnected || !root.closest('.pane.show') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) && t !== rg;
    if (typing || document.querySelector('.dlg')) return;
    if (/^[0-9]$/.test(e.key) && !sb.q) { const i = (+e.key + 9) % 10, p = grid.children[i]; if (p && !p.hidden) { e.preventDefault(); const s = sbAll().find(x => x.id === p.dataset.id); if (s) sbPlay(s); } }
    else if (e.key === ' ' && !(t && t.tagName === 'BUTTON')) { e.preventDefault(); sbStop(); }
    else if (e.key === '/') { e.preventDefault(); field.focus(); }
  });

  app.append(rail, main); root.append(app);
  sb.ui = { render, count, go, stop }; count(); render();
}
APP_PAGES.soundboard = { build: buildSoundboard, show() { if (sb.ui) { sb.ui.count(); sb.ui.render(); } } };
