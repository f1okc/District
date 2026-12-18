/* The Web Store page (district:webstore).
   Browse themes, skins, extensions, add-ons and downloads that District staff publish, and install them with one click.
   Staff can sign in (the Staff button) to add, change or remove things. The server checks every staff action again,
   so nothing on this page is trusted by itself. All text from the server is shown as plain text, never as HTML. */

const ST_KINDS = [['all', 'All', 'layout-grid'], ['extension', 'Extensions', 'puzzle'], ['theme', 'Themes', 'palette'], ['skin', 'Skins', 'brush'], ['addon', 'Add-ons', 'code'], ['other', 'More', 'package']];
const ST_ONE = { extension: 'Extension', theme: 'Theme', skin: 'Skin', addon: 'Add-on', other: 'Download' };
const ST_HELP = {
  extension: 'A real Chrome extension. It runs on pages opened with the Scramjet engine and can read and change those pages.',
  theme: 'Changes District’s colors. Only one theme is on at a time.',
  skin: 'Restyles District’s own screens with extra CSS. It can’t touch other websites.',
  addon: 'A script or style that runs inside the websites you open.',
  other: 'A file to download.'
};
let stInstalled = store.get('district.store.installed', {});
if (!stInstalled || typeof stInstalled !== 'object' || Array.isArray(stInstalled)) stInstalled = {};
const stSave = () => store.set('district.store.installed', stInstalled);

/* ---- talking to the server ---- */
let stStaff = null;   // { name, csrf } while signed in
async function stApi(path, opt = {}) {
  const init = { method: opt.method || 'GET', credentials: 'same-origin', headers: {}, cache: 'no-store' };
  if (opt.json !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opt.json); }
  if (opt.raw) { init.headers['Content-Type'] = 'application/octet-stream'; init.body = opt.raw; }
  if (stStaff && init.method !== 'GET') init.headers['X-Staff-CSRF'] = stStaff.csrf;
  let r; try { r = await fetch(path, init); } catch { throw new Error('Could not reach the District server.'); }
  let j = null; try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) {
    if (r.status === 401 && stStaff && !/login/.test(path)) { stStaff = null; if (typeof stPaintStaffBtn === 'function') stPaintStaffBtn(); }
    throw new Error((j && j.error) || (r.status === 404 ? 'The Web Store isn’t available on this server.' : 'Something went wrong (error ' + r.status + ').'));
  }
  return j;
}

/* ---- installing ---- */
const stRoot = () => document.documentElement;
let stAppliedVars = [];
function stApplyTheme() {
  const id = store.get('district.store.theme', ''), rec = id && stInstalled[id];
  stAppliedVars.forEach(k => stRoot().style.removeProperty(k)); stAppliedVars = [];
  if (!rec || rec.kind !== 'theme' || !rec.vars) return;
  Object.entries(rec.vars).forEach(([k, v]) => { stRoot().style.setProperty(k, v); stAppliedVars.push(k); });
}
function stApplySkins() {
  document.querySelectorAll('style[data-st-skin]').forEach(s => { if (!stInstalled[s.dataset.stSkin]) s.remove(); });
  Object.entries(stInstalled).forEach(([id, rec]) => {
    if (rec.kind !== 'skin' || typeof rec.css !== 'string') return;
    let s = document.querySelector('style[data-st-skin="' + id + '"]');
    if (!s) { s = document.createElement('style'); s.dataset.stSkin = id; document.head.append(s); }
    if (s.textContent !== rec.css) s.textContent = rec.css;
  });
}
function stBoot() { stApplyTheme(); stApplySkins(); }

async function stInstall(item) {
  const d = await stApi('/api/store/items/' + item.id);
  if (d.kind === 'theme') {
    if (!d.theme) throw new Error('This theme is empty.');
    stInstalled[d.id] = { kind: 'theme', name: d.name, version: d.version, vars: d.theme };
    store.set('district.store.theme', d.id); stSave(); stApplyTheme();
  } else if (d.kind === 'skin') {
    stInstalled[d.id] = { kind: 'skin', name: d.name, version: d.version, css: d.css }; stSave(); stApplySkins();
  } else if (d.kind === 'addon') {
    const idx = addons.findIndex(a => a.id === 'st-' + d.id), rec = { id: 'st-' + d.id, name: d.name, kind: d.addonKind, code: d.code, match: d.match && d.match.length ? d.match : ['*://*/*'], exclude: [], on: idx < 0 ? true : addons[idx].on };
    if (idx < 0) addons.push(rec); else addons[idx] = rec;
    saveAddons(); stInstalled[d.id] = { kind: 'addon', name: d.name, version: d.version }; stSave();
  } else if (d.kind === 'extension') {
    const r = await fetch('/api/store/file/' + d.id, { cache: 'no-store' });
    if (!r.ok) throw new Error('The extension file couldn’t be downloaded.');
    const old = stInstalled[d.id]; if (old && old.bxId) { try { await BX.remove(old.bxId); } catch { /* it may already be gone */ } }
    const bxId = await BX.install(await r.arrayBuffer(), (d.file && d.file.name) || 'extension.crx');
    stInstalled[d.id] = { kind: 'extension', name: d.name, version: d.version, bxId }; stSave();
  } else if (d.kind === 'other') {
    const a = document.createElement('a'); a.href = '/api/store/file/' + d.id; a.download = (d.file && d.file.name) || ''; document.body.append(a); a.click(); a.remove();
    toast('Downloading ' + d.name + '…'); return;
  }
  toast(d.name + (stInstalled[d.id] && stInstalled[d.id].version !== item.version ? ' updated.' : ' installed.'));
}
async function stRemove(item) {
  const rec = stInstalled[item.id]; if (!rec) return;
  if (rec.kind === 'theme') { if (store.get('district.store.theme', '') === item.id) store.set('district.store.theme', ''); delete stInstalled[item.id]; stSave(); stApplyTheme(); applyPrefs(); }
  else if (rec.kind === 'skin') { delete stInstalled[item.id]; stSave(); stApplySkins(); }
  else if (rec.kind === 'addon') { addons = addons.filter(a => a.id !== 'st-' + item.id); saveAddons(); delete stInstalled[item.id]; stSave(); }
  else if (rec.kind === 'extension') { if (rec.bxId) { try { await BX.remove(rec.bxId); } catch { /* already gone */ } } delete stInstalled[item.id]; stSave(); }
  toast(item.name + ' removed.');
}
const stState = item => { const rec = stInstalled[item.id]; if (item.kind === 'other') return 'download'; if (!rec) return 'new'; return rec.version !== item.version ? 'update' : 'on'; };
const stThemeOn = id => store.get('district.store.theme', '') === id;

/* ---- small DOM helpers ---- */
const stEl = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
function stIcon(item, cls) {
  const b = stEl('div', 'st-ic ' + (cls || '')), k = ST_KINDS.find(x => x[0] === item.kind);
  if (item.hasIcon) { const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.src = '/api/store/icon/' + item.id + '?v=' + (item.updatedAt || 0); im.onerror = () => { im.remove(); b.append(svg('i-' + (k ? k[2] : 'package'))); }; b.append(im); }
  else if (item.kind === 'theme' && item.preview) { b.classList.add('sw'); b.style.background = item.preview.grad || item.preview.acc; }
  else { luSym(k ? k[2] : 'package'); b.append(svg('i-' + (k ? k[2] : 'package'))); }
  return b;
}
const stSize = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

/* ---- dialogs ---- */
let stDlgOpen = null;
function stDialog(title, build, wide) {
  stCloseDialog();
  const ov = stEl('div', 'st-ov'), box = stEl('div', 'st-dlg' + (wide ? ' wide' : '')), head = stEl('div', 'st-dh'), h = stEl('h2', '', title), x = stEl('button', 'st-x');
  const back = document.activeElement;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
  x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.append(svg('i-x'));
  head.append(h, x); const body = stEl('div', 'st-db'); box.append(head, body); ov.append(box);
  const close = () => { ov.remove(); stDlgOpen = null; document.removeEventListener('keydown', onKey, true); if (back && back.isConnected) back.focus({ preventScroll: true }); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  x.addEventListener('click', close); ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', onKey, true);
  (document.querySelector('.pane.app.show') || document.body).append(ov);
  build(body, close); stDlgOpen = { close };
  const f = box.querySelector('[data-first]') || x; f.focus({ preventScroll: true });
  return close;
}
function stCloseDialog() { if (stDlgOpen) stDlgOpen.close(); }

/* ---- the page ---- */
function buildStorePage(root) {
  ST_KINDS.forEach(k => luSym(k[2])); ['search', 'x', 'check', 'log-in', 'log-out', 'plus', 'pencil', 'trash-2', 'upload', 'shield-check', 'download', 'star', 'eye', 'file-up'].forEach(luSym);
  const S = { items: [], counts: {}, kind: 'all', q: '', loaded: 0, loading: false, err: '' };
  const wrap = stEl('div', 'ap-wrap st-wrap'), hero = stEl('header', 'ap-hero'), ic = stEl('div', 'ap-ic'), ht = stEl('div', 'st-ht');
  ic.append(svg('i-store'));
  ht.append(stEl('h1', '', 'Web Store'), stEl('p', '', 'Themes, skins, extensions and add-ons for District, picked and published by the District team.'));
  const staffBtn = stEl('button', 'btn st-staff'); staffBtn.type = 'button';
  hero.append(ic, ht, staffBtn);

  const bar = stEl('form', 'ex-search'), field = stEl('input', 'txt'), go = stEl('button', 'cta sm', 'Search');
  bar.setAttribute('role', 'search'); bar.append(svg('i-search'));
  field.type = 'search'; field.placeholder = 'Search the Web Store'; field.setAttribute('aria-label', 'Search the Web Store'); field.maxLength = 80; field.autocomplete = 'off'; go.type = 'submit'; bar.append(field, go);

  const body = stEl('div', 'st-body'), side = stEl('nav', 'st-side'), main = stEl('div', 'st-main'), status = stEl('p', 'ex-status'), feat = stEl('div', 'st-feat'), grid = stEl('div', 'ex-grid st-grid');
  side.setAttribute('aria-label', 'Categories'); status.setAttribute('role', 'status');
  main.append(status, feat, grid); body.append(side, main);
  wrap.append(hero, bar, body); root.append(wrap);

  window.stPaintStaffBtn = () => {
    staffBtn.replaceChildren(svg(stStaff ? 'i-shield-check' : 'i-log-in'), document.createTextNode(stStaff ? 'Staff: ' + stStaff.name : 'Staff'));
    staffBtn.title = stStaff ? 'Open the staff tools' : 'Staff sign-in';
  };
  const paintSide = () => {
    side.replaceChildren(...ST_KINDS.map(([id, label, icon]) => {
      const b = stEl('button', 'st-cat'), n = id === 'all' ? Object.values(S.counts).reduce((a, c) => a + c, 0) : S.counts[id] || 0;
      b.type = 'button'; b.setAttribute('aria-pressed', S.kind === id); b.append(svg('i-' + icon), stEl('span', '', label), stEl('small', '', String(n)));
      b.addEventListener('click', () => { S.kind = id; load(); }); return b;
    }));
  };

  function card(item, big) {
    const c = stEl('div', 'ex-card st-card' + (big ? ' big' : '')), tx = stEl('div', 'ex-tx'), nm = stEl('b', '', item.name), ds = stEl('p', '', item.summary || ST_HELP[item.kind]), meta = stEl('small', 'st-meta');
    meta.textContent = [ST_ONE[item.kind], item.version ? 'v' + item.version : '', item.author].filter(Boolean).join(' · ');
    tx.append(nm, ds, meta);
    const act = stEl('div', 'ex-act'), st = stState(item), b = stEl('button', st === 'on' ? 'btn sm' : 'cta sm'), more = stEl('button', 'btn sm', 'Details');
    b.type = more.type = 'button';
    b.textContent = st === 'on' ? (item.kind === 'theme' && !stThemeOn(item.id) ? 'Use theme' : 'Installed') : st === 'update' ? 'Update' : st === 'download' ? 'Download' : 'Install';
    if (st === 'on' && !(item.kind === 'theme' && !stThemeOn(item.id))) b.disabled = true;
    b.addEventListener('click', () => doInstall(item, b));
    more.addEventListener('click', () => detail(item));
    act.append(b, more); c.append(stIcon(item), tx, act);
    if (big) c.classList.add('on');
    return c;
  }
  async function doInstall(item, b) {
    const old = b.textContent; b.disabled = true; b.textContent = item.kind === 'other' ? 'Starting…' : 'Installing…';
    try {
      if (item.kind === 'theme' && stInstalled[item.id] && stState(item) === 'on') { store.set('district.store.theme', item.id); stApplyTheme(); toast(item.name + ' is on.'); }
      else await stInstall(item);
    } catch (e) { toast(e && e.message ? e.message : 'That didn’t work.'); b.textContent = old; b.disabled = false; return; }
    paint();
  }
  function detail(item) {
    stDialog(item.name, (box, close) => {
      const top = stEl('div', 'st-dtop'), tt = stEl('div'), sub = stEl('p', 'st-dsub');
      sub.textContent = [ST_ONE[item.kind], item.version ? 'Version ' + item.version : '', item.author ? 'by ' + item.author : '', item.size ? stSize(item.size) : ''].filter(Boolean).join(' · ');
      tt.append(sub); if (item.tags && item.tags.length) { const tg = stEl('div', 'st-tags'); item.tags.forEach(t => tg.append(stEl('span', 'st-tag', t))); tt.append(tg); }
      top.append(stIcon(item, 'lg'), tt); box.append(top);
      const dsc = stEl('p', 'st-desc', 'Loading…'); box.append(dsc);
      const note = stEl('p', 'st-note', ST_HELP[item.kind]); box.append(note);
      const act = stEl('div', 'st-dact'); box.append(act);
      const paintAct = () => {
        act.replaceChildren(); const st = stState(item);
        const main = stEl('button', st === 'on' ? 'btn' : 'cta'); main.type = 'button'; main.dataset.first = '1';
        main.textContent = st === 'on' ? (item.kind === 'theme' && !stThemeOn(item.id) ? 'Use this theme' : 'Installed') : st === 'update' ? 'Update to ' + item.version : st === 'download' ? 'Download' : 'Install';
        if (st === 'on' && !(item.kind === 'theme' && !stThemeOn(item.id))) main.disabled = true;
        main.addEventListener('click', async () => { main.disabled = true; const t = main.textContent; main.textContent = 'Working…'; try { if (item.kind === 'theme' && st === 'on') { store.set('district.store.theme', item.id); stApplyTheme(); toast(item.name + ' is on.'); } else await stInstall(item); } catch (e) { toast(e && e.message ? e.message : 'That didn’t work.'); main.textContent = t; main.disabled = false; return; } paint(); paintAct(); });
        act.append(main);
        if (stInstalled[item.id]) { const rm = stEl('button', 'btn', 'Remove'); rm.type = 'button'; rm.addEventListener('click', async () => { rm.disabled = true; try { await stRemove(item); } catch (e) { toast(e.message); } paint(); paintAct(); }); act.append(rm); }
        const cl = stEl('button', 'btn', 'Close'); cl.type = 'button'; cl.addEventListener('click', close); act.append(cl);
      };
      paintAct();
      stApi('/api/store/items/' + item.id).then(d => {
        dsc.textContent = d.description || d.summary || 'No description.';
        if (d.kind === 'addon' && d.match && d.match.length) note.textContent = ST_HELP.addon + ' Runs on: ' + d.match.join(', ');
        if (d.kind === 'theme' && d.theme) { const sw = stEl('div', 'st-sw'); Object.entries(d.theme).forEach(([k, v]) => { if (k === '--grad') return; const s = stEl('span', 'st-chip'); s.style.background = v; s.title = k + ' ' + v; sw.append(s); }); box.insertBefore(sw, note); }
      }).catch(e => { dsc.textContent = e.message; });
    });
  }
  function paint() {
    paintSide(); paintStaffBtnOnce();
    status.classList.toggle('bad', !!S.err);
    if (S.loading && !S.items.length) { status.textContent = 'Loading the Web Store…'; grid.replaceChildren(); feat.replaceChildren(); return; }
    if (S.err) { status.textContent = S.err; grid.replaceChildren(); feat.replaceChildren(); return; }
    const featured = S.kind === 'all' && !S.q ? S.items.find(x => x.featured) : null;
    feat.replaceChildren(...(featured ? [(() => { const f = stEl('section', 'st-hero'), t = stEl('div'); t.append(stEl('small', '', 'Featured'), stEl('h2', '', featured.name), stEl('p', '', featured.summary || ST_HELP[featured.kind])); f.append(stIcon(featured, 'lg'), t, card(featured, true).querySelector('.ex-act')); return f; })()] : []));
    const rest = S.items.filter(x => x !== featured);
    grid.replaceChildren(...rest.map(x => card(x)));
    const total = S.items.length;
    status.textContent = total ? '' : S.q ? 'Nothing matches “' + S.q + '”.' : S.kind === 'all' ? 'The Web Store is empty for now. Staff can add themes, skins, extensions and add-ons with the Staff button.' : 'Nothing in this category yet.';
  }
  const paintStaffBtnOnce = () => window.stPaintStaffBtn();
  async function load() {
    S.loading = true; S.err = ''; paint();
    try { const j = await stApi('/api/store/items?kind=' + (S.kind === 'all' ? '' : S.kind) + '&q=' + enc(S.q)); S.items = j.items || []; if (!S.q && S.kind === 'all') S.counts = j.counts || {}; else if (!Object.keys(S.counts).length) S.counts = j.counts || {}; S.loaded = Date.now(); }
    catch (e) { S.err = e.message; S.items = []; }
    S.loading = false; paint();
  }
  bar.addEventListener('submit', e => { e.preventDefault(); S.q = field.value.trim(); load(); });
  field.addEventListener('input', () => { if (!field.value.trim() && S.q) { S.q = ''; load(); } });

  /* ---- staff ---- */
  staffBtn.addEventListener('click', () => (stStaff ? staffPanel() : loginDialog()));
  function loginDialog() {
    stDialog('Staff sign-in', (box, close) => {
      const form = stEl('form', 'st-form'), u = stEl('input', 'txt'), p = stEl('input', 'txt'), msg = stEl('p', 'bx-msg'), go2 = stEl('button', 'cta', 'Sign in');
      msg.setAttribute('role', 'status');
      u.type = 'text'; u.placeholder = 'Staff name'; u.autocomplete = 'username'; u.maxLength = 40; u.dataset.first = '1'; u.setAttribute('aria-label', 'Staff name'); u.spellcheck = false;
      p.type = 'password'; p.placeholder = 'Password'; p.autocomplete = 'current-password'; p.maxLength = 200; p.setAttribute('aria-label', 'Password');
      go2.type = 'submit';
      form.append(stEl('p', 'st-note', 'Only District staff can add things to the Web Store. Accounts are made by whoever runs the server, with:  npm run staff'), u, p, msg, go2);
      form.addEventListener('submit', async e => {
        e.preventDefault(); go2.disabled = true; msg.classList.remove('bad'); msg.textContent = 'Signing in…';
        try { const j = await stApi('/api/staff/login', { method: 'POST', json: { name: u.value, password: p.value } }); p.value = ''; stStaff = { name: j.name, csrf: j.csrf }; stPaintStaffBtn(); close(); toast('Signed in as ' + j.name + '.'); staffPanel(); }
        catch (e2) { msg.classList.add('bad'); msg.textContent = e2.message; go2.disabled = false; p.value = ''; p.focus(); }
      });
      box.append(form);
    });
  }
  async function signOut() { try { await stApi('/api/staff/logout', { method: 'POST', json: {} }); } catch { /* the cookie dies on its own */ } stStaff = null; stPaintStaffBtn(); stCloseDialog(); toast('Signed out.'); }
  async function staffPanel() {
    if (!stStaff) { loginDialog(); return; }
    stDialog('Staff tools', (box, close) => {
      const top = stEl('div', 'st-stop'), who = stEl('p', 'st-note', 'Signed in as ' + stStaff.name + '. Sessions end after 2 hours.'), newb = stEl('button', 'cta sm'), out = stEl('button', 'btn sm', 'Sign out'), list = stEl('div', 'st-alist'), msg = stEl('p', 'bx-msg');
      newb.type = out.type = 'button'; newb.append(svg('i-plus'), 'New item'); newb.dataset.first = '1';
      newb.addEventListener('click', () => editor(null)); out.addEventListener('click', signOut);
      top.append(who, newb, out); box.append(top, msg, list);
      const fill = async () => {
        msg.textContent = 'Loading…'; msg.classList.remove('bad');
        try {
          const j = await stApi('/api/store/admin/items'); msg.textContent = j.items.length ? '' : 'Nothing here yet. Make the first item with “New item”.';
          list.replaceChildren(...j.items.map(it => {
            const r = stEl('div', 'st-arow'), tx = stEl('div', 'st-atx'), b = stEl('b', '', it.name), s = stEl('small', '', [ST_ONE[it.kind], 'v' + it.version, it.hidden ? 'hidden' : it.ready ? 'live' : 'not ready (no file yet)', it.featured ? 'featured' : ''].filter(Boolean).join(' · '));
            tx.append(b, s); const ac = stEl('div', 'xact'), ed = stEl('button', 'btn sm', 'Edit'), hd = stEl('button', 'btn sm', it.hidden ? 'Show' : 'Hide'), dl = stEl('button', 'btn sm', 'Delete');
            ed.type = hd.type = dl.type = 'button';
            ed.addEventListener('click', () => editor(it)); hd.addEventListener('click', async () => { try { await stApi('/api/store/items/' + it.id, { method: 'PUT', json: { hidden: !it.hidden } }); fill(); load(); } catch (e) { msg.classList.add('bad'); msg.textContent = e.message; } });
            let armed = 0; dl.addEventListener('click', async () => { if (!armed) { armed = 1; dl.textContent = 'Click again'; setTimeout(() => { armed = 0; dl.textContent = 'Delete'; }, 3000); return; } try { await stApi('/api/store/items/' + it.id, { method: 'DELETE' }); fill(); load(); } catch (e) { msg.classList.add('bad'); msg.textContent = e.message; } });
            ac.append(ed, hd, dl); r.append(stIcon(it, 'sm'), tx, ac); return r;
          }));
        } catch (e) { msg.classList.add('bad'); msg.textContent = e.message; if (!stStaff) { close(); loginDialog(); } }
      };
      fill();
    }, true);
  }

  function editor(item) {
    stDialog(item ? 'Edit ' + item.name : 'New item', (box, close) => {
      const f = stEl('form', 'st-form'), row = (label, input, hint) => { const l = stEl('label', 'st-f'); l.append(stEl('span', '', label), input); if (hint) l.append(stEl('small', '', hint)); return l; };
      const msg = stEl('p', 'bx-msg'); msg.setAttribute('role', 'status');
      const kind = stEl('select', 'txt'); ST_KINDS.slice(1).forEach(([id, l]) => { const o = stEl('option', '', ST_ONE[id]); o.value = id; kind.append(o); });
      const name = stEl('input', 'txt'), summary = stEl('input', 'txt'), version = stEl('input', 'txt'), author = stEl('input', 'txt'), tags = stEl('input', 'txt'), desc = stEl('textarea', 'txt');
      name.maxLength = 60; summary.maxLength = 140; version.maxLength = 20; author.maxLength = 60; tags.placeholder = 'dark, blue (up to 5)'; desc.maxLength = 4000; desc.rows = 4;
      const icon = stEl('input'); icon.type = 'file'; icon.accept = 'image/png,image/jpeg,image/webp';
      const hidden = stEl('input'); hidden.type = 'checkbox'; const featured = stEl('input'); featured.type = 'checkbox';
      const checks = stEl('div', 'st-checks'); [[hidden, 'Hidden (not shown to visitors)'], [featured, 'Featured on the front page']].forEach(([c, t]) => { const l = stEl('label', 'st-ck'); l.append(c, document.createTextNode(' ' + t)); checks.append(l); });
      /* kind-specific parts */
      const theme = stEl('div', 'st-sub'), colors = {};
      [['--acc', 'Accent color', '#7aa2ff', true], ['--bg', 'Background', '', false], ['--surface', 'Panels', '', false], ['--text', 'Text', '', false]].forEach(([k, l, d, req]) => {
        const i = stEl('input'); i.type = 'color'; i.value = d || '#000000'; const on = stEl('input'); on.type = 'checkbox'; on.checked = req || !!d; on.disabled = req;
        const w = stEl('label', 'st-col'); w.append(on, i, document.createTextNode(' ' + l)); colors[k] = { i, on }; theme.append(w);
      });
      const g1 = stEl('input'), g2 = stEl('input'), gon = stEl('input'); g1.type = g2.type = 'color'; g1.value = '#3b5bdb'; g2.value = '#1c2a6b'; gon.type = 'checkbox'; gon.checked = true;
      const gw = stEl('label', 'st-col'); gw.append(gon, g1, g2, document.createTextNode(' Gradient (buttons and highlights)')); theme.append(gw);
      const css = stEl('textarea', 'txt'); css.rows = 8; css.spellcheck = false; css.placeholder = '/* CSS that restyles District. No imports and no outside links. */';
      const cssFile = stEl('input'); cssFile.type = 'file'; cssFile.accept = '.css,text/css';
      const skin = stEl('div', 'st-sub'); skin.append(row('Style (CSS)', css), row('…or load it from a file', cssFile));
      const ak = stEl('select', 'txt'); [['js', 'Script (JavaScript)'], ['css', 'Style (CSS)']].forEach(([v, l]) => { const o = stEl('option', '', l); o.value = v; ak.append(o); });
      const code = stEl('textarea', 'txt'); code.rows = 8; code.spellcheck = false; const match = stEl('input', 'txt'); match.placeholder = '*://*.example.com/*   (leave empty for every site)';
      const codeFile = stEl('input'); codeFile.type = 'file'; codeFile.accept = '.js,.css,text/javascript,text/css';
      const addon = stEl('div', 'st-sub'); addon.append(row('Kind', ak), row('Code', code), row('…or load it from a file', codeFile), row('Run on these sites', match));
      const file = stEl('input'); file.type = 'file';
      const filePart = stEl('div', 'st-sub'), fileNote = stEl('small', '', '');
      filePart.append(row('File', file, ''), fileNote);
      const showKind = () => { theme.hidden = kind.value !== 'theme'; skin.hidden = kind.value !== 'skin'; addon.hidden = kind.value !== 'addon'; filePart.hidden = kind.value !== 'extension' && kind.value !== 'other'; file.accept = kind.value === 'extension' ? '.crx,.zip' : ''; fileNote.textContent = kind.value === 'extension' ? '.crx or .zip, up to 40 MB.' : 'Any file, up to 20 MB.'; };
      kind.addEventListener('change', showKind);
      cssFile.addEventListener('change', async () => { const t = cssFile.files[0]; if (t) css.value = await t.text(); });
      codeFile.addEventListener('change', async () => { const t = codeFile.files[0]; if (t) { code.value = await t.text(); if (/\.css$/i.test(t.name)) ak.value = 'css'; } });
      const save = stEl('button', 'cta', item ? 'Save changes' : 'Publish'); save.type = 'submit'; const cancel = stEl('button', 'btn', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', () => { close(); staffPanel(); });
      f.append(row('What is it?', kind), row('Name', name), row('One-line summary', summary), row('Description', desc), row('Version', version), row('Made by', author), row('Tags', tags), theme, skin, addon, filePart, row('Icon (PNG, JPEG or WebP, up to 512 KB)', icon), checks, msg, stEl('div', 'st-dact'));
      f.lastChild.append(save, cancel);
      kind.value = 'theme'; version.value = '1.0'; showKind(); name.dataset.first = '1';
      if (item) {
        kind.value = item.kind; kind.disabled = true; name.value = item.name; summary.value = item.summary || ''; version.value = item.version || '1.0'; author.value = item.author || ''; tags.value = (item.tags || []).join(', '); hidden.checked = !!item.hidden; featured.checked = !!item.featured; showKind();
        msg.textContent = 'Loading its content…';
        stApi('/api/store/items/' + item.id).then(d => {
          msg.textContent = ''; desc.value = d.description || '';
          if (d.kind === 'skin') css.value = d.css || '';
          if (d.kind === 'addon') { ak.value = d.addonKind || 'js'; code.value = d.code || ''; match.value = (d.match || []).join(' '); }
          if (d.kind === 'theme' && d.theme) { Object.entries(colors).forEach(([k, c]) => { if (d.theme[k] && /^#[0-9a-f]{6}$/i.test(d.theme[k])) { c.i.value = d.theme[k]; c.on.checked = true; } else if (k !== '--acc') c.on.checked = false; }); gon.checked = !!d.theme['--grad']; const all = (d.theme['--grad'] || '').match(/#[0-9a-f]{6}/gi) || []; if (all[0]) g1.value = all[0]; if (all[1]) g2.value = all[1]; }
          if (d.file) fileNote.textContent = 'Current file: ' + d.file.name + ' (' + stSize(d.file.size) + '). Choose a new one to replace it.';
        }).catch(e => { msg.classList.add('bad'); msg.textContent = e.message; });
      }
      f.addEventListener('submit', async e => {
        e.preventDefault(); msg.classList.remove('bad'); save.disabled = true; msg.textContent = 'Saving…';
        const body = { name: name.value, summary: summary.value, description: desc.value, version: version.value, author: author.value, tags: tags.value, hidden: hidden.checked, featured: featured.checked };
        if (!item) body.kind = kind.value;
        const k = item ? item.kind : kind.value;
        if (k === 'theme') { const v = {}; Object.entries(colors).forEach(([key, c]) => { if (c.on.checked) v[key] = c.i.value; }); if (gon.checked) v['--grad'] = 'linear-gradient(135deg,' + g1.value + ',' + g2.value + ')'; body.theme = v; }
        if (k === 'skin') body.css = css.value;
        if (k === 'addon') { body.addonKind = ak.value; body.code = code.value; body.match = match.value.trim().split(/\s+/).filter(Boolean); }
        try {
          const saved = await stApi(item ? '/api/store/items/' + item.id : '/api/store/items', { method: item ? 'PUT' : 'POST', json: body });
          if (file.files[0] && (k === 'extension' || k === 'other')) { msg.textContent = 'Uploading the file…'; await stApi('/api/store/items/' + saved.id + '/file?name=' + enc(file.files[0].name), { method: 'PUT', raw: file.files[0] }); }
          if (icon.files[0]) { msg.textContent = 'Uploading the icon…'; await stApi('/api/store/items/' + saved.id + '/icon', { method: 'PUT', raw: icon.files[0] }); }
          if ((k === 'extension' || k === 'other') && !file.files[0] && !(item && item.ready)) toast('Saved. It won’t show up until you upload its file.'); else toast(item ? 'Changes saved.' : 'Published.');
          close(); load(); staffPanel();
        } catch (e2) { msg.classList.add('bad'); msg.textContent = e2.message; save.disabled = false; }
      });
      box.append(f);
    }, true);
  }

  stPaintStaffBtn(); paint();
  APP_PAGES.webstore.reload = load; APP_PAGES.webstore.last = Date.now();
  stApi('/api/staff/me').then(j => { stStaff = { name: j.name, csrf: j.csrf }; stPaintStaffBtn(); }).catch(() => {});
  load();
}

APP_PAGES.webstore = { build: buildStorePage, show() { if (this.reload && Date.now() - (this.last || 0) > 30000) { this.last = Date.now(); this.reload(); } } };
