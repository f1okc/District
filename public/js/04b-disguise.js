/* Disguise: the study page that opens first, and the tab name and icon.
   The study pages are plain, original pages in /study/. They are not copies of any real site.
   The early check that sends the tab to one of them is the small script at the top of index.html. */
const STUDY_PAGES = [['elements', 'Periodic Table'], ['times-tables', 'Times Tables'], ['capitals', 'World Capitals'], ['vocab', 'Vocabulary'], ['cells', 'Cell Biology']];
/* each preset is a title and a plain icon drawn from the icon set on a colored tile */
const TAB_PRESETS = {
  notes: { n: 'Notes', t: 'Notes', i: 'file-text', c: '#2f6f5e' },
  classroom: { n: 'Classroom', t: 'Classroom', i: 'graduation-cap', c: '#2e8b57' },
  docs: { n: 'Document', t: 'Untitled document - Google Docs', i: 'file-text', c: '#2f6bd8' },
  sheets: { n: 'Spreadsheet', t: 'Untitled spreadsheet', i: 'table-2', c: '#1f8a4c' },
  slides: { n: 'Slides', t: 'Untitled presentation', i: 'presentation', c: '#d9902b' },
  drive: { n: 'Files', t: 'My Drive - Google Drive', i: 'hard-drive', c: '#4a6fa5' },
  calendar: { n: 'Calendar', t: 'Calendar', i: 'calendar', c: '#3b82c4' },
  mail: { n: 'Inbox', t: 'Inbox', i: 'mail', c: '#c45a4a' },
  calc: { n: 'Calculator', t: 'Calculator', i: 'calculator', c: '#6b7280' }
};
const TAB_PRESET_OPTS = [...Object.entries(TAB_PRESETS).map(([k, p]) => [k, p.n]), ['custom', 'Custom']];

function tabPresetIcon(p) {
  const inner = LUCIDE[p.i] || '';
  const s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="' + p.c + '"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</g></svg>';
  return 'data:image/svg+xml,' + encodeURIComponent(s);
}
function tabTitle() {
  if (!prefs.favCloak) return '';
  const p = TAB_PRESETS[prefs.favPreset];
  return (prefs.favTitle || '').trim() || (p ? p.t : '') || 'Notes';
}
function tabIconUrl() {
  if (!prefs.favCloak) return '';
  const custom = (prefs.favIcon || '').trim();   /* an uploaded or typed icon wins over the preset */
  return custom || tabPresetIcon(TAB_PRESETS[prefs.favPreset] || TAB_PRESETS.notes);
}
let tabIconLast = null, ownIcons = null;
function applyTabCloak() {
  const u = tabIconUrl();
  if (u === tabIconLast) return; tabIconLast = u;
  let l = document.getElementById('tab-icon');
  const own = ownIcons || (ownIcons = [...document.querySelectorAll('link[data-district-icon]')]);   // District's own icon (index.html); the disguise replaces it
  if (!u) { if (l) l.remove(); own.forEach(x => { if (!x.isConnected) document.head.append(x); }); return; }
  own.forEach(x => x.remove());
  if (!l) { l = document.createElement('link'); l.id = 'tab-icon'; l.rel = 'icon'; document.head.append(l); }
  l.removeAttribute('type'); l.href = u;
}

/* the icon picker row: a preview, a web address box, and an upload button */
function tabIconCtl(r) {
  luSym('upload'); luSym('x');
  const w = mk('div', 'tabicon'), pv = mk('span', 'ti-pv'), im = mk('img'), i = mk('input', 'txt'), up = mk('button', 'btn'), cl = mk('button', 'btn'), f = mk('input');
  im.alt = ''; pv.append(im);
  i.type = 'text'; i.placeholder = 'Icon address (https://…)'; i.setAttribute('aria-label', r.t + ' address'); i.autocomplete = 'off'; i.spellcheck = false;
  f.type = 'file'; f.accept = 'image/*'; f.hidden = true; f.tabIndex = -1;
  up.type = 'button'; up.textContent = 'Upload'; cl.type = 'button'; cl.textContent = 'Clear';
  const paint = v => {
    const on = !!(v || '').trim(); cl.hidden = !on;
    const u = on ? v : tabPresetIcon(TAB_PRESETS[prefs.favPreset] || TAB_PRESETS.notes);
    im.src = u; i.value = /^data:/.test(v || '') ? '' : (v || ''); i.placeholder = /^data:/.test(v || '') ? 'Uploaded image' : 'Icon address (https://…)';
  };
  i.addEventListener('change', () => {
    const v = i.value.trim(); if (!v) { setv(r.k, ''); return; }
    const u = normUrl(v); if (u && /^https?:/.test(u)) { setv(r.k, u); toast('Icon saved. The tab loads it straight from that address.'); } else { toast('Enter a valid web address, or upload an image.'); paint(prefs[r.k]); }
  });
  up.addEventListener('click', () => f.click());
  cl.addEventListener('click', () => setv(r.k, ''));
  f.addEventListener('change', () => {
    const file = f.files[0]; f.value = ''; if (!file) return;
    if (!/^image\//.test(file.type)) { toast('Choose an image file.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), s = Math.min(img.width, img.height) || 1;
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 64, 64);
        setv(r.k, c.toDataURL('image/png')); toast('Icon saved.', 'ok');
      };
      img.onerror = () => toast('That image couldn’t be read.');
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
  w.append(pv, i, up, cl, f); ctls[r.k] = v => { tabIconLast = null; paint(v); }; return w;
}
