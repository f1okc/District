/* The Extensions page (district:extensions): a two-pane app like Games and Music.
   Discover: search the Chrome Web Store, or browse popular picks by topic, and add real Chrome extensions.
   Installed: everything you added, with pin, on/off, options, reload and remove, plus install by file, link or ID.
   Built-in: District's own small extensions and your custom styles.
   Site add-ons: scripts and styles that run inside the websites you open. */

/* Popular extensions, shown before you search. Their IDs are the ones the Chrome Web Store uses. */
const EX_PICKS = [
  { id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh', slug: 'dark-reader', name: 'Dark Reader', cat: 'appearance', desc: 'Dark mode for every website. Easy on the eyes at night.' },
  { id: 'clngdbkpkpeebahjckkjfobafhncgmne', slug: 'stylus', name: 'Stylus', cat: 'appearance', desc: 'Change how any website looks with your own styles.' },
  { id: 'dhdgffkkebhmkfjojejmpbldmpobfkfo', slug: 'tampermonkey', name: 'Tampermonkey', cat: 'developer', desc: 'Run userscripts on the websites you visit.' },
  { id: 'dbepggeogbaibhgnhhndojpepiihcmeb', slug: 'vimium', name: 'Vimium', cat: 'productivity', desc: 'Browse the web with the keyboard instead of the mouse.' },
  { id: 'mnjggcdmjocbbbhaepdhchncahnbgone', slug: 'sponsorblock-for-youtube', name: 'SponsorBlock for YouTube', cat: 'youtube', desc: 'Skips sponsor segments and other interruptions in YouTube videos.' },
  { id: 'gebbhagfogifgggkldgodflihgfeacdo', slug: 'return-youtube-dislike', name: 'Return YouTube Dislike', cat: 'youtube', desc: 'Shows the dislike count on YouTube videos again.' },
  { id: 'ponfpcnoihfmfllpaingbgckeeldkhle', slug: 'enhancer-for-youtube', name: 'Enhancer for YouTube', cat: 'youtube', desc: 'More controls for YouTube: speed, volume, themes and more.' },
  { id: 'nffaoalbilbmmfgbnbgppjihopabppdk', slug: 'video-speed-controller', name: 'Video Speed Controller', cat: 'productivity', desc: 'Speed up, slow down and skip through any video with shortcuts.' },
  { id: 'pkehgijcmpdhfbdbbnkijodmdjhbjlgp', slug: 'privacy-badger', name: 'Privacy Badger', cat: 'privacy', desc: 'Learns which trackers follow you and blocks them.' },
  { id: 'edibdbjcniadpccecjdfdjjppcpchdlm', slug: 'i-still-dont-care-about-cookies', name: 'I still don’t care about cookies', cat: 'privacy', desc: 'Hides cookie pop-ups so you can just read the page.' },
  { id: 'lckanjgmijmafbedllaakclkaicjfmnk', slug: 'clearurls', name: 'ClearURLs', cat: 'privacy', desc: 'Strips tracking junk out of the links you open.' },
  { id: 'aapbdbdomjkkjkaonfhkkikfgjllcleb', slug: 'google-translate', name: 'Google Translate', cat: 'productivity', desc: 'Translate a word, a selection or a whole page.' },
  { id: 'fpnmgdkabkmnadcjpehmlllkndpkmiak', slug: 'wayback-machine', name: 'Wayback Machine', cat: 'productivity', desc: 'Open an older saved copy of a page that is gone or broken.' },
  { id: 'hlepfoohegkhhmjieoechaddaejaokhf', slug: 'refined-github', name: 'Refined GitHub', cat: 'developer', desc: 'Small improvements that make GitHub nicer to use.' },
  { id: 'bfbameneiokkgbdmiekhjnmfkcnldhhm', slug: 'web-developer', name: 'Web Developer', cat: 'developer', desc: 'A toolbar of tools for inspecting and testing web pages.' }
];
const EX_CATS = [['all', 'All picks', 'i-sparkles'], ['appearance', 'Appearance', 'i-palette'], ['privacy', 'Privacy', 'i-shield-check'], ['productivity', 'Productivity', 'i-zap'], ['youtube', 'YouTube', 'i-youtube'], ['developer', 'Developer', 'i-terminal']];
const exNorm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const exHuman = slug => decodeURIComponent(slug || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
const exStoreUrl = x => 'https://chromewebstore.google.com/detail/' + (x.slug ? enc(x.slug) + '/' : '') + x.id;
const EX_LINK = /\/detail\/(?:([\w%.~-]+)\/)?([a-p]{32})(?![a-p])/;
const exBad = e => e && e.message ? e.message : 'That didn’t work.';

/* Reads the Chrome Web Store's search page and returns [{ id, slug, name, desc, icon }].
   The page has no public data feed, so this finds each extension's link and reads the card around it.
   If a card has no picture in it, the page asks for one later (exInfo). */
function exParse(html) {
  const out = new Map(); let doc = null;
  try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch { /* use the plain-text fallback below */ }
  const idOf = a => { const m = EX_LINK.exec(a.getAttribute('href') || ''); return m ? m[2] : ''; };
  /* the smallest box around the link that has a picture and belongs to this extension alone */
  const boxOf = a => {
    let n = a;
    for (let i = 0; i < 5 && n && n !== doc.body; i++, n = n.parentElement) {
      if (!n.querySelector('img')) continue;
      const ids = new Set([...n.querySelectorAll('a[href*="/detail/"]')].map(idOf).filter(Boolean));
      if (ids.size <= 1) return n;
      break;
    }
    return a;
  };
  const picOf = box => {
    for (const img of box.querySelectorAll('img')) {
      let s = img.getAttribute('src') || img.getAttribute('data-src') || (img.getAttribute('srcset') || '').split(/\s+/)[0] || '';
      if (s.startsWith('//')) s = 'https:' + s;
      if (/^https:\/\//.test(s) && !/\.svg(\?|$)/i.test(s)) return s;
    }
    return '';
  };
  if (doc) doc.querySelectorAll('a[href*="/detail/"]').forEach(a => {
    const id = idOf(a); if (!id || out.has(id)) return;
    const slug = (EX_LINK.exec(a.getAttribute('href')) || [])[1] || '', want = exNorm(decodeURIComponent(slug)), box = boxOf(a);
    const leaves = [...box.querySelectorAll('*')].filter(n => !n.children.length && n.tagName !== 'IMG' && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE').map(n => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const nameLeaf = want && leaves.find(t => exNorm(t) === want);
    const label = (a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    const name = nameLeaf || (label && label.length < 80 ? label : '') || exHuman(slug) || 'Extension ' + id.slice(0, 6);
    const desc = leaves.filter(t => t !== name && t.length > 25 && t.length < 200).sort((p, q) => q.length - p.length)[0] || '';
    out.set(id, { id, slug, name, desc, icon: picOf(box) });
  });
  const raw = new RegExp(EX_LINK.source, 'g'); let m;
  while ((m = raw.exec(String(html || ''))) && out.size < 60) if (!out.has(m[2])) out.set(m[2], { id: m[2], slug: m[1] || '', name: exHuman(m[1]) || 'Extension ' + m[2].slice(0, 6), desc: '', icon: '' });
  return [...out.values()].slice(0, 40);
}
async function exSearch(q) {
  const r = await DP.fetch('https://chromewebstore.google.com/search/' + enc(q) + '?itemTypes=EXTENSION&hl=en');
  if (!r.ok) throw new Error('The Chrome Web Store answered with error ' + r.status + '.');
  return exParse(await r.text());
}
const exMatches = q => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return EX_PICKS.filter(x => w.every(t => (x.name + ' ' + x.desc + ' ' + x.cat).toLowerCase().includes(t))); };

/* A picture and a longer description for any extension, from its own store page. Asked at most three at a time and remembered. */
const exInfoStore = store.get('district.exInfo', {}), exWait = new Map(), exFailed = new Set(), exLine = []; let exBusy = 0;
function exInfo(x) {
  if (exInfoStore[x.id]) return Promise.resolve(exInfoStore[x.id]);
  if (exFailed.has(x.id)) return Promise.resolve(null);
  if (exWait.has(x.id)) return exWait.get(x.id);
  const p = new Promise(done => { exLine.push({ x, done }); exPump(); }); exWait.set(x.id, p); return p;
}
function exPump() {
  while (exBusy < 3 && exLine.length) {
    const { x, done } = exLine.shift(); exBusy++;
    exFetchInfo(x).then(i => { if (i) { exInfoStore[x.id] = i; const ks = Object.keys(exInfoStore); if (ks.length > 150) delete exInfoStore[ks[0]]; store.set('district.exInfo', exInfoStore); } else exFailed.add(x.id); exWait.delete(x.id); done(i); }).finally(() => { exBusy--; exPump(); });
  }
}
async function exFetchInfo(x) {
  try {
    const r = await DP.fetch(exStoreUrl(x) + '?hl=en'); if (!r.ok) return null;
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const meta = p => { const m = doc.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]'); return m ? (m.getAttribute('content') || '').trim() : ''; };
    let icon = meta('og:image'); if (icon.startsWith('//')) icon = 'https:' + icon; if (!/^https:\/\//.test(icon)) icon = '';
    const name = meta('og:title').replace(/\s*[-–|]\s*Chrome Web Store\s*$/i, ''), desc = (meta('og:description') || meta('description')).slice(0, 400);
    return icon || name || desc ? { icon, name, desc } : null;
  } catch { return null; }
}
/* The tile for an extension: its picture when there is one, a coloured letter until then. */
function exTile(x, big) {
  const t = mk('div', 'exa-ic' + (big ? ' big' : '')), h = [...exNorm(x.name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  t.style.setProperty('--h', h); t.textContent = (x.name || '?').trim()[0] || '?';
  const put = src => { const im = mk('img'); im.alt = ''; im.draggable = false; im.referrerPolicy = 'no-referrer'; im.onload = () => { t.textContent = ''; t.append(im); t.classList.add('pic'); }; im.onerror = () => { if (!x._tried) { x._tried = 1; exInfo(x).then(i => { if (i && i.icon && i.icon !== src) put(i.icon); }); } }; DP.src(im, src); };
  if (x.icon) put(x.icon); else exInfo(x).then(i => { if (i && i.icon) { x.icon = i.icon; put(i.icon); } });
  return t;
}

function buildExtensionsPage(root) {
  ['search', 'puzzle', 'package', 'code', 'external-link', 'compass', 'sparkles', 'palette', 'shield-check', 'zap', 'youtube', 'terminal', 'pin', 'pin-off', 'rotate-cw', 'trash-2', 'upload', 'check', 'plus', 'x', 'settings', 'link', 'folder-open', 'info', 'circle-alert'].forEach(luSym);
  const app = mk('div', 'exa'), rail = mk('nav', 'exa-rail'), main = mk('div', 'exa-main'), panels = {}, navBtn = {}, badge = mk('span', 'exa-n');
  rail.setAttribute('aria-label', 'Extensions sections');
  const rh = mk('h1'); rh.textContent = 'Extensions';
  const rp = mk('p', 'exa-lead'); rp.textContent = 'Add real Chrome extensions, District’s own add-ons, and scripts for the sites you open.';
  rail.append(rh, rp);
  const defs = [['discover', 'Discover', 'i-compass'], ['installed', 'Installed', 'i-puzzle'], ['builtin', 'Built-in', 'i-package'], ['addons', 'Site add-ons', 'i-code']];
  const pick = id => {
    Object.entries(navBtn).forEach(([k, b]) => { b.classList.toggle('on', k === id); b.setAttribute('aria-current', k === id ? 'page' : 'false'); });
    Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== id; });
    main.scrollTop = 0; if (id === 'installed' && BX.has()) BX.ready().catch(() => {});
  };
  defs.forEach(([id, label, ic]) => {
    const b = mk('button', 'exa-nav'); b.type = 'button'; b.append(svg(ic), label); if (id === 'installed') b.append(badge);
    b.addEventListener('click', () => pick(id)); rail.append(b); navBtn[id] = b;
    const p = mk('section', 'exa-panel'); p.hidden = true; panels[id] = p; main.append(p);
  });
  const warn = mk('p', 'exa-warn'); warn.append(svg('i-info'), 'Extensions can read and change the pages they run on, so only add ones you trust. They run on pages opened with the Scramjet engine.');
  rail.append(warn);

  /* ---- Discover ---- */
  const dis = panels.discover, bar = mk('form', 'exa-bar'), field = mk('input'), clear = mk('button', 'exa-clr'), chips = mk('div', 'exa-chips'), status = mk('p', 'exa-status'), feat = mk('div', 'exa-feat'), head = mk('h2', 'exa-h'), grid = mk('div', 'exa-grid');
  bar.setAttribute('role', 'search'); field.type = 'search'; field.placeholder = 'Search the Chrome Web Store'; field.setAttribute('aria-label', 'Search Chrome extensions'); field.maxLength = 80; field.autocomplete = 'off'; field.spellcheck = false;
  clear.type = 'button'; clear.setAttribute('aria-label', 'Clear search'); clear.append(svg('i-x')); clear.hidden = true;
  const store_ = mk('button', 'btn exa-web'); store_.type = 'button'; store_.append(svg('i-external-link'), 'Chrome Web Store'); store_.addEventListener('click', () => openLinkInTab(field.value.trim() ? 'https://chromewebstore.google.com/search/' + enc(field.value.trim()) + '?itemTypes=EXTENSION' : 'https://chromewebstore.google.com/category/extensions'));
  bar.append(svg('i-search'), field, clear); const top = mk('div', 'exa-top'); top.append(bar, store_);
  let cat = 'all', token = 0;
  EX_CATS.forEach(([id, label, ic]) => { const c = mk('button', 'exa-chip'); c.type = 'button'; c.dataset.c = id; c.append(svg(ic), label); c.addEventListener('click', () => { field.value = ''; cat = id; showPicks(); }); chips.append(c); });
  status.setAttribute('role', 'status'); dis.append(top, chips, status, feat, head, grid);

  const drawer = mk('aside', 'exa-drawer'), scrim = mk('div', 'exa-scrim'); drawer.hidden = scrim.hidden = true; drawer.setAttribute('aria-label', 'Extension details');
  const closeDrawer = () => { drawer.hidden = scrim.hidden = true; };
  scrim.addEventListener('click', closeDrawer);
  app.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) { closeDrawer(); e.stopPropagation(); } });
  const have = x => BX.list().some(e => e.id === x.id);
  const addFlow = async (x, b) => {
    b.disabled = true; b.textContent = 'Adding…';
    try { await BX.installFrom(x.id); toast(x.name + ' added. Its button is on the toolbar.'); } catch (e) { toast(exBad(e)); }
    repaint();
  };
  const addBtn = (x, cls) => {
    const b = mk('button', cls || 'cta sm exa-add'); b.type = 'button';
    b._paint = () => { const on = have(x); b.disabled = on; b.replaceChildren(...(on ? [svg('i-check'), 'Added'] : [svg('i-plus'), 'Add'])); b.classList.toggle('done', on); };
    b.addEventListener('click', e => { e.stopPropagation(); addFlow(x, b); }); b._paint(); return b;
  };
  const showDetail = x => {
    const ic = exTile(x, true), h = mk('h2'), id = mk('p', 'exa-id'), d = mk('p', 'exa-desc'), acts = mk('div', 'exa-dacts'), notes = mk('ul', 'exa-notes'), close = mk('button', 'icon-btn exa-x');
    close.type = 'button'; close.setAttribute('aria-label', 'Close details'); close.append(svg('i-x')); close.addEventListener('click', closeDrawer);
    h.textContent = x.name; id.textContent = x.id; d.textContent = x.desc || 'Loading the description…';
    exInfo(x).then(i => { if (i && i.desc && drawer.dataset.id === x.id) d.textContent = i.desc; else if (!x.desc && drawer.dataset.id === x.id) d.textContent = 'No description available.'; });
    const web = mk('button', 'btn'); web.type = 'button'; web.append(svg('i-external-link'), 'Chrome Web Store page'); web.addEventListener('click', () => openLinkInTab(exStoreUrl(x)));
    acts.append(addBtn(x, 'cta exa-add'), web);
    ['Runs on pages opened with the Scramjet engine.', 'Can read and change those pages.', 'Needs only features District has. Some extensions won’t work.'].forEach(t => { const li = mk('li'); li.append(svg('i-check'), t); notes.append(li); });
    drawer.dataset.id = x.id; drawer.replaceChildren(close, ic, h, id, d, acts, notes); drawer.hidden = scrim.hidden = false; close.focus();
  };
  const card = x => {
    const c = mk('article', 'exa-card'), tx = mk('div', 'exa-tx'), nm = mk('b'), ds = mk('p'), ct = x.cat ? EX_CATS.find(k => k[0] === x.cat) : null;
    nm.textContent = x.name; ds.textContent = x.desc || 'Chrome extension';
    if (!x.desc) exInfo(x).then(i => { if (i && i.desc) { x.desc = i.desc; ds.textContent = i.desc; } });
    tx.append(nm, ds); c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', x.name + ', details');
    const foot = mk('div', 'exa-foot'), tag = mk('span', 'exa-tag'); tag.textContent = ct ? ct[1] : 'Chrome Web Store'; foot.append(tag, addBtn(x));
    c.append(exTile(x), tx, foot);
    c.addEventListener('click', e => { if (!e.target.closest('.exa-add')) showDetail(x); });
    c.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); showDetail(x); } });
    return c;
  };
  const skeleton = n => [...Array(n)].map(() => { const c = mk('div', 'exa-card sk'); c.append(mk('div', 'exa-ic'), mk('div', 'exa-sk1'), mk('div', 'exa-sk2')); return c; });
  const repaint = () => { dis.querySelectorAll('.exa-add').forEach(b => b._paint && b._paint()); drawer.querySelectorAll('.exa-add').forEach(b => b._paint && b._paint()); };
  const feature = x => {
    const f = mk('div', 'exa-hero'), tx = mk('div', 'exa-hero-tx'), k = mk('span', 'exa-kick'), h = mk('h2'), p = mk('p'), a = mk('div', 'exa-dacts'), more = mk('button', 'btn'); more.type = 'button'; more.textContent = 'Details'; more.addEventListener('click', () => showDetail(x));
    k.textContent = 'Featured'; h.textContent = x.name; p.textContent = x.desc; a.append(addBtn(x, 'cta exa-add'), more); tx.append(k, h, p, a); f.append(tx, exTile(x, true)); f.style.setProperty('--h', [...exNorm(x.name)].reduce((q, c) => (q * 31 + c.charCodeAt(0)) % 360, 7)); return f;
  };
  const showPicks = () => {
    token++; clear.hidden = true; status.textContent = ''; status.classList.remove('bad');
    chips.querySelectorAll('.exa-chip').forEach(c => c.classList.toggle('on', c.dataset.c === cat));
    const list = cat === 'all' ? EX_PICKS : EX_PICKS.filter(x => x.cat === cat);
    feat.replaceChildren(); if (cat === 'all') feat.append(feature(EX_PICKS[0]));
    head.textContent = cat === 'all' ? 'Popular picks' : EX_CATS.find(k => k[0] === cat)[1];
    grid.replaceChildren(...(cat === 'all' ? list.slice(1) : list).map(card));
  };
  const search = async q => {
    q = q.trim(); const my = ++token;
    if (!q) { showPicks(); return; }
    clear.hidden = false; chips.querySelectorAll('.exa-chip').forEach(c => c.classList.remove('on')); feat.replaceChildren();
    head.textContent = 'Results for “' + q + '”'; status.classList.remove('bad'); status.textContent = 'Searching the Chrome Web Store…';
    const local = exMatches(q); grid.replaceChildren(...local.map(card), ...skeleton(local.length ? 3 : 6));
    let live = [], failed = '';
    try { live = await exSearch(q); } catch (e) { failed = exBad(e); }
    if (my !== token) return;
    const seen = new Set(local.map(x => x.id)), more = live.filter(x => !seen.has(x.id));
    grid.replaceChildren(...local.map(card), ...more.map(card));
    const n = grid.children.length; status.replaceChildren();
    if (n) { status.textContent = n + (n === 1 ? ' extension' : ' extensions') + (failed ? '. The live search didn’t work, so these are only the popular picks that match.' : ''); status.classList.toggle('bad', !!failed); return; }
    status.classList.add('bad'); status.append((failed || 'Nothing came back for that search.') + ' You can paste an extension’s link or ID on the ');
    const a = mk('button', 'lnk'); a.type = 'button'; a.textContent = 'Installed'; a.addEventListener('click', () => pick('installed')); status.append(a, ' page.');
  };
  bar.addEventListener('submit', e => { e.preventDefault(); search(field.value); });
  field.addEventListener('input', () => { clear.hidden = !field.value; if (!field.value.trim()) { cat = 'all'; showPicks(); } });
  clear.addEventListener('click', () => { field.value = ''; cat = 'all'; showPicks(); field.focus(); });
  showPicks();

  /* ---- Installed ---- */
  const ins = panels.installed, ih = mk('div', 'exa-ph'), drop = mk('div', 'exa-drop'), list = mk('div', 'exa-rows'), msg = mk('p', 'exa-msg');
  ih.innerHTML = '<h2>Installed</h2><p>Pin an extension to put its button on the toolbar. Turn one off to pause it without removing it.</p>';
  msg.setAttribute('role', 'status');
  const input = mk('input', 'txt'), go = mk('button', 'cta sm'), file = mk('input'), choose = mk('button', 'btn'), dz = mk('div', 'exa-dz');
  input.type = 'text'; input.placeholder = 'Chrome Web Store link or extension ID'; input.setAttribute('aria-label', 'Chrome Web Store link or ID');
  go.type = 'button'; go.textContent = 'Install'; choose.type = 'button'; choose.append(svg('i-folder-open'), 'Choose a file…');
  file.type = 'file'; file.accept = '.crx,.zip,application/zip,application/x-chrome-extension'; file.hidden = true;
  const dt = mk('div', 'exa-dt'); dt.append(svg('i-upload')); const dtx = mk('div'); dtx.innerHTML = '<b>Drop a .crx or .zip here</b><span>or paste a Chrome Web Store link below</span>'; dt.append(dtx);
  const row = mk('div', 'exa-add-row'); row.append(input, go, choose, file); drop.append(dt, row);
  const say = (t, bad) => { msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); };
  const run = async (p, doing) => { say(doing || 'Working…'); try { await p(); say(''); } catch (e) { say(exBad(e), true); } paintInstalled(); repaint(); };
  go.addEventListener('click', () => run(async () => { await BX.installFrom(input.value); input.value = ''; }, 'Downloading…'));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); });
  choose.addEventListener('click', () => file.click());
  file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; if (f) run(() => BX.installFile(f), 'Installing…'); });
  ['dragenter', 'dragover'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) run(() => BX.installFile(f), 'Installing…'); });
  const iconBtn = (sym, label, fn, on) => { const b = mk('button', 'icon-btn'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); if (on != null) b.setAttribute('aria-pressed', on); b.append(svg(sym)); b.addEventListener('click', fn); return b; };
  function paintInstalled() {
    const items = BX.list(); badge.textContent = items.length || ''; badge.hidden = !items.length;
    if (!items.length) {
      const e = mk('div', 'exa-empty'), b = mk('button', 'cta'); b.type = 'button'; b.textContent = BX.has() ? 'Loading…' : 'Find extensions';
      e.append(svg('i-puzzle')); const t = mk('b'); t.textContent = BX.has() ? 'Getting your extensions ready…' : 'No extensions yet'; const p = mk('p'); p.textContent = BX.has() ? 'This only takes a moment.' : 'Add one from Discover, or drop a file above.';
      e.append(t, p); if (!BX.has()) { b.addEventListener('click', () => pick('discover')); e.append(b); } list.replaceChildren(e); return;
    }
    list.replaceChildren(...items.map(x => {
      const r = mk('div', 'exa-row' + (x.enabled ? '' : ' off')), tx = mk('div', 'exa-rtx'), nm = mk('b'), ds = mk('p'), act = mk('div', 'exa-ract'), pinned = BX.pinned(x), meta = mk('span', 'exa-ver');
      nm.textContent = x.name; meta.textContent = x.version ? 'v' + x.version : ''; nm.append(meta);
      ds.textContent = x.description || 'Browser extension'; tx.append(nm, ds);
      const tile = { name: x.name, icon: BX.iconOf(x.iconUrl) || '' }, ic = mk('div', 'exa-ic');
      ic.style.setProperty('--h', [...exNorm(x.name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)); ic.textContent = (x.name || '?')[0];
      if (tile.icon) { const im = mk('img'); im.alt = ''; im.draggable = false; im.onload = () => { ic.textContent = ''; ic.append(im); ic.classList.add('pic'); }; im.src = tile.icon; }
      act.append(iconBtn(pinned ? 'i-pin-off' : 'i-pin', pinned ? 'Unpin from the toolbar' : 'Pin to the toolbar', () => BX.setPinned(x.id, !pinned), pinned));
      if (x.optionsUrl) act.append(iconBtn('i-settings', 'Options', () => BX.options(x)));
      act.append(iconBtn('i-rotate-cw', 'Reload extension', () => run(() => BX.reload(x.id), 'Reloading…')));
      const rm = btn('Remove', () => run(() => BX.remove(x.id)), true); rm.classList.add('exa-rm');
      act.append(toggleNode(x.enabled, v => run(() => BX.setEnabled(x.id, v)), x.name + ' on or off'), rm);
      r.append(ic, tx, act); return r;
    }));
  }
  ins.append(ih, drop, msg, list);

  /* ---- Built-in ---- */
  const bih = mk('div', 'exa-ph'); bih.innerHTML = '<h2>Built-in</h2><p>Small extras that District provides itself. They work everywhere in District and need no download.</p>';
  extCardsEl = mk('div', 'exa-grid exa-built'); const ch = mk('h2', 'exa-h'); ch.textContent = 'Your own styles';
  panels.builtin.append(bih, extCardsEl, ch, extCard()); renderExtCards();

  /* ---- Site add-ons ---- */
  const ah = mk('div', 'exa-ph'); ah.innerHTML = '<h2>Site add-ons</h2><p>Scripts and styles that run inside the websites you open. Userscripts from Greasyfork and GitHub work here too.</p>';
  panels.addons.append(ah, addonCard());

  app.append(rail, main, scrim, drawer); root.append(app);
  pick('discover'); paintInstalled();
  extPageRefresh = () => { if (!root.isConnected) return; paintInstalled(); repaint(); };
  BX.onChange(() => { if (root.isConnected) { paintInstalled(); repaint(); } });
}
let extPageRefresh = null;

APP_PAGES.extensions = { build: buildExtensionsPage, show() { if (extPageRefresh) extPageRefresh(); if (BX.has()) BX.ready().then(() => extPageRefresh && extPageRefresh()).catch(() => {}); } };
