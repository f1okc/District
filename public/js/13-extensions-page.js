/* The Extensions page (district:extensions).
   Discover: search the Chrome Web Store and add real Chrome extensions.
   Installed: everything you added, with an install-by-link-or-file box.
   Built-in and styles: District's own small extensions and your custom CSS.
   Site add-ons: scripts and styles that run inside the websites you open. */

/* A short list of well-known extensions, shown before you search. Their IDs are the ones the Chrome Web Store uses. */
const EX_PICKS = [
  { id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh', slug: 'dark-reader', name: 'Dark Reader', desc: 'Dark mode for every website. Easy on the eyes at night.' },
  { id: 'mnjggcdmjocbbbhaepdhchncahnbgone', slug: 'sponsorblock-for-youtube', name: 'SponsorBlock for YouTube', desc: 'Skips sponsor segments and other interruptions in YouTube videos.' },
  { id: 'gebbhagfogifgggkldgodflihgfeacdo', slug: 'return-youtube-dislike', name: 'Return YouTube Dislike', desc: 'Shows the dislike count on YouTube videos again.' },
  { id: 'dbepggeogbaibhgnhhndojpepiihcmeb', slug: 'vimium', name: 'Vimium', desc: 'Browse the web with the keyboard instead of the mouse.' },
  { id: 'clngdbkpkpeebahjckkjfobafhncgmne', slug: 'stylus', name: 'Stylus', desc: 'Change how any website looks with your own styles.' },
  { id: 'dhdgffkkebhmkfjojejmpbldmpobfkfo', slug: 'tampermonkey', name: 'Tampermonkey', desc: 'Run userscripts on the websites you visit.' },
  { id: 'pkehgijcmpdhfbdbbnkijodmdjhbjlgp', slug: 'privacy-badger', name: 'Privacy Badger', desc: 'Learns which trackers follow you and blocks them.' },
  { id: 'aapbdbdomjkkjkaonfhkkikfgjllcleb', slug: 'google-translate', name: 'Google Translate', desc: 'Translate a word, a selection or a whole page.' }
];
const exNorm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const exHuman = slug => decodeURIComponent(slug || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
const exStoreUrl = x => 'https://chromewebstore.google.com/detail/' + (x.slug ? enc(x.slug) + '/' : '') + x.id;

/* Reads the Chrome Web Store's search page and returns [{ id, slug, name, desc, icon }].
   The page has no public data feed, so this looks for the links to each extension's page and reads the card around each one. */
function exParse(html) {
  const out = new Map(), link = /\/detail\/(?:([\w%.~-]+)\/)?([a-p]{32})(?![a-p])/;
  let doc = null; try { doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); } catch { /* use the plain-text fallback below */ }
  if (doc) doc.querySelectorAll('a[href*="/detail/"]').forEach(a => {
    const m = link.exec(a.getAttribute('href') || ''); if (!m || out.has(m[2])) return;
    const slug = m[1] || '', want = exNorm(decodeURIComponent(slug));
    const leaves = [...a.querySelectorAll('*')].filter(n => !n.children.length && n.tagName !== 'IMG').map(n => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const nameLeaf = want && leaves.find(t => exNorm(t) === want);
    const label = (a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    const name = nameLeaf || (label && label.length < 80 ? label : '') || exHuman(slug) || 'Extension ' + m[2].slice(0, 6);
    const desc = leaves.filter(t => t !== name && t.length > 25 && t.length < 200).sort((p, q) => q.length - p.length)[0] || '';
    const img = a.querySelector('img'); let icon = img ? img.getAttribute('src') || '' : '';
    if (!/^https:\/\//.test(icon)) icon = '';
    out.set(m[2], { id: m[2], slug, name, desc, icon });
  });
  const raw = /\/detail\/(?:([\w%.~-]+)\/)?([a-p]{32})(?![a-p])/g; let m;
  while ((m = raw.exec(String(html || ''))) && out.size < 60) if (!out.has(m[2])) out.set(m[2], { id: m[2], slug: m[1] || '', name: exHuman(m[1]) || 'Extension ' + m[2].slice(0, 6), desc: '', icon: '' });
  return [...out.values()].slice(0, 40);
}
async function exSearch(q) {
  const r = await DP.fetch('https://chromewebstore.google.com/search/' + enc(q) + '?itemTypes=EXTENSION&hl=en');
  if (!r.ok) throw new Error('The Chrome Web Store answered with error ' + r.status + '.');
  return exParse(await r.text());
}
const exMatches = q => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return EX_PICKS.filter(x => w.every(t => (x.name + ' ' + x.desc).toLowerCase().includes(t))); };

function exCard(x, again) {
  const c = mk('div', 'ex-card'), ic = mk('div', 'ex-ic'), tx = mk('div', 'ex-tx'), nm = mk('b'), ds = mk('p'), act = mk('div', 'ex-act');
  if (x.icon) { const im = mk('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onerror = () => { im.remove(); ic.textContent = (x.name || '?')[0]; }; DP.src(im, x.icon); ic.append(im); } else ic.textContent = (x.name || '?')[0];
  nm.textContent = x.name; ds.textContent = x.desc || 'Chrome extension'; tx.append(nm, ds);
  const add = mk('button', 'cta sm'), open = mk('button', 'btn sm');
  add.type = open.type = 'button'; open.textContent = 'Details'; open.title = 'Open this extension’s Chrome Web Store page in a new tab';
  const have = () => BX.list().some(e => e.id === x.id);
  const paint = () => { const on = have(); add.disabled = on; add.textContent = on ? 'Added' : 'Add'; c.classList.toggle('on', on); };
  add.addEventListener('click', async () => {
    add.disabled = true; add.textContent = 'Adding…';
    try { await BX.installFrom(x.id); } catch (e) { toast(e && e.message ? e.message : 'That didn’t work.'); }
    paint(); if (again) again();
  });
  open.addEventListener('click', () => openLinkInTab(exStoreUrl(x)));
  c._paint = paint; paint(); act.append(add, open); c.append(ic, tx, act); return c;
}

function buildExtensionsPage(root) {
  luSym('search'); luSym('puzzle'); luSym('package'); luSym('code'); luSym('external-link');
  const wrap = mk('div', 'ap-wrap'), hero = mk('header', 'ap-hero'), ic = mk('div', 'ap-ic'), ht = mk('div');
  ic.append(svg('i-puzzle'));
  const h1 = mk('h1'); h1.textContent = 'Extensions';
  const hp = mk('p'); hp.textContent = 'Add real Chrome extensions, District’s own add-ons, and scripts that run inside the websites you open.';
  ht.append(h1, hp); hero.append(ic, ht);

  const tabs = mk('div', 'ap-tabs'), panels = {};
  tabs.setAttribute('role', 'tablist');
  const defs = [['discover', 'Discover'], ['installed', 'Installed'], ['builtin', 'Built-in and styles'], ['addons', 'Site add-ons']];
  const pick = id => {
    tabs.querySelectorAll('.ap-tab').forEach(b => b.setAttribute('aria-selected', b.dataset.t === id));
    Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== id; });
    if (id === 'installed' && BX.has()) BX.ready().catch(() => {});
  };
  defs.forEach(([id, label]) => {
    const b = mk('button', 'ap-tab'); b.type = 'button'; b.dataset.t = id; b.textContent = label; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => pick(id)); tabs.append(b);
    const p = mk('section', 'ap-panel'); p.hidden = true; panels[id] = p;
  });

  /* Discover */
  const form = mk('form', 'ex-search'), field = mk('input', 'txt'), go = mk('button', 'cta sm'), note = mk('p', 'ex-note'), status = mk('p', 'ex-status'), head = mk('h2', 'ap-h2'), grid = mk('div', 'ex-grid');
  form.setAttribute('role', 'search'); form.append(svg('i-search'));
  field.type = 'search'; field.placeholder = 'Search the Chrome Web Store'; field.setAttribute('aria-label', 'Search Chrome extensions'); field.maxLength = 80; field.autocomplete = 'off'; field.spellcheck = false;
  go.type = 'submit'; go.textContent = 'Search'; form.append(field, go);
  note.textContent = 'Extensions run on pages opened with the Scramjet engine. They can read and change those pages, so only add ones you trust. Some need browser features District doesn’t have and won’t work.';
  status.setAttribute('role', 'status');
  panels.discover.append(form, note, status, head, grid);

  let token = 0;
  const cards = () => [...grid.children];
  const repaint = () => cards().forEach(c => c._paint && c._paint());
  const showPicks = () => { token++; head.textContent = 'Popular picks'; status.textContent = ''; status.classList.remove('bad'); grid.replaceChildren(...EX_PICKS.map(x => exCard(x))); };
  const search = async q => {
    const my = ++token; q = q.trim();
    if (!q) { showPicks(); return; }
    head.textContent = 'Results for “' + q + '”'; status.classList.remove('bad'); status.textContent = 'Searching the Chrome Web Store…';
    const local = exMatches(q); grid.replaceChildren(...local.map(x => exCard(x)));
    let live = [], failed = '';
    try { live = await exSearch(q); } catch (e) { failed = e && e.message ? e.message : 'The search didn’t work.'; }
    if (my !== token) return;
    const seen = new Set(local.map(x => x.id)), more = live.filter(x => !seen.has(x.id));
    grid.append(...more.map(x => exCard(x)));
    const n = grid.children.length;
    status.replaceChildren();
    if (n) { status.textContent = n + (n === 1 ? ' extension' : ' extensions') + (failed ? '. The live search didn’t work, so these are only the popular picks that match.' : '.'); status.classList.toggle('bad', !!failed); return; }
    status.classList.add('bad');
    const t = document.createTextNode((failed || 'Nothing came back for that search.') + ' You can '), a = mk('button', 'lnk'), t2 = document.createTextNode(' or paste an extension’s link or ID on the Installed tab.');
    a.type = 'button'; a.textContent = 'search on the Chrome Web Store itself'; a.addEventListener('click', () => openLinkInTab('https://chromewebstore.google.com/search/' + enc(q) + '?itemTypes=EXTENSION'));
    status.append(t, a, t2);
  };
  form.addEventListener('submit', e => { e.preventDefault(); search(field.value); });
  field.addEventListener('input', () => { if (!field.value.trim() && head.textContent !== 'Popular picks') showPicks(); });
  showPicks();

  /* Installed, Built-in and styles, Site add-ons: the cards that used to live in Settings */
  panels.installed.append(bxCard());
  const bh = mk('h2', 'ap-h2'), bp = mk('p', 'ap-p'); bh.textContent = 'Built-in extensions'; bp.textContent = 'Small extras that District provides itself. Switch an installed one on or off from the menu (⋮) without removing it.';
  extCardsEl = mk('div', 'xgrid'); panels.builtin.append(bh, bp, extCardsEl, extCard()); renderExtCards();
  panels.addons.append(addonCard());

  wrap.append(hero, tabs, ...Object.values(panels)); root.append(wrap);
  pick('discover');
  BX.onChange(() => { if (root.isConnected) repaint(); });
  APP_PAGES.extensions.repaint = repaint;
}

APP_PAGES.extensions = { build: buildExtensionsPage, show() { if (this.repaint) this.repaint(); if (BX.has()) BX.ready().then(() => this.repaint && this.repaint()).catch(() => {}); } };
