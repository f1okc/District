/* Your own games, game sources, AI sources and AI models (all in Settings).
   Games:  upload single-file games (.html or .swf), add a game by link, or add a whole source:
           a link to a JSON list of games, or a GitHub repository full of games.
   AI:     add any OpenAI-compatible service (OpenAI, Ollama, LM Studio, OpenRouter, Together and so on),
           and add extra on-device models from Hugging Face that you can download and use offline.
   Everything here is saved in this browser only. API keys never leave it except to go to the service they belong to. */

/* ======================= games: your files ======================= */
const CG_KEY = 'district.games.mine', CGS_KEY = 'district.games.sources';
let cgMeta = store.get(CG_KEY, []).filter(m => m && m.id && m.name);
let cgSrc = store.get(CGS_KEY, []).filter(s => s && s.id && s.name);
let cgAux = '';
const cgId = () => Math.random().toString(36).slice(2, 10);
const cgSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const cgDb = () => new Promise((ok, no) => { const r = indexedDB.open('district-games', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function cgPut(id, blob) { const db = await cgDb(); return new Promise((ok, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(blob, id); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
async function cgGet(id) { const db = await cgDb(); return new Promise((ok, no) => { const q = db.transaction('files').objectStore('files').get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); }
async function cgDel(id) { const db = await cgDb(); return new Promise(ok => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').delete(id); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
const cgSave = () => store.set(CG_KEY, cgMeta);
const cgSaveSrc = () => store.set(CGS_KEY, cgSrc);
const CG_ROM_EXT = ['nes', 'fds', 'smc', 'sfc', 'gb', 'gbc', 'gba', 'md', 'smd', 'gen', 'sms', 'gg', 'a26', 'd64', 'prg', 't64', 'crt', 'tap', 'tzx', 'z80', 'sna', 'wad'], CG_ROM = new RegExp('\\.(' + CG_ROM_EXT.join('|') + '|col|bin)$', 'i');
const CG_HINT = () => 'An .html or .swf file' + (HB.ready() ? ', or a console game file (' + HB.accepts().map(x => '.' + x).join(' ') + ')' : '') + '. Games that need other files next to them (images, sounds) won’t work from a single upload, so use a game source below for those.';   // console game files (played by the emulator, see 30-homebrew.js)
const cgNameOf = f => gmPretty(String(f).replace(/\.(html?|swf|nes|fds|smc|sfc|gb|gbc|gba|md|smd|gen|sms|gg|a26)$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim()) || 'My game';

/* the games page learns about your games and sources through the same lists the built-in ones use */
const cgMineLoad = async () => cgMeta.map(m => ({ name: m.name, url: 'mine:' + m.id + '/' + enc(gmNorm(m.name) || 'game'), thumb: '', direct: false }));
function cgSync() {
  if (cgMeta.length) { GSRC.mine = 'My games'; GLOAD.mine = cgMineLoad; } else { delete GSRC.mine; delete GLOAD.mine; }
  cgSrc.forEach(s => { const id = 'c-' + s.id; if (s.off) { delete GSRC[id]; delete GLOAD[id]; } else { GSRC[id] = s.name; GLOAD[id] = () => cgLoadSource(s); } });
}
function cgReload(id) {
  if (typeof gmReady === 'undefined' || !gmReady) return;
  gmDropSource(id); delete gmStat[id];
  if (GLOAD[id] && gmOn(id)) gmLoadSource(id); else gmAfter();
}
cgSync();

/* ---- sources: a JSON list or a GitHub repository ---- */
const cgRepoOf = t => {
  t = String(t || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const m = /^([\w.-]+)\/([\w.-]+)(?:\/tree\/([\w./-]+))?(?:@([\w./-]+))?$/.exec(t);
  return m ? { repo: m[1] + '/' + m[2], branch: m[4] || m[3] || '' } : null;
};
async function cgJson(u) {
  const r = await DP.fetch(u); if (!r.ok) throw new Error('The link answered with error ' + r.status + '.');
  let d; try { d = JSON.parse(await r.text()); } catch { throw new Error('That link isn’t a JSON list of games.'); }
  const arr = Array.isArray(d) ? d : d.games || d.items || d.zones || d.list || (d && typeof d === 'object' ? Object.values(d) : []);
  const abs = x => { try { return x ? new URL(String(x), u).href : ''; } catch { return ''; } };
  const out = arr.filter(e => e && typeof e === 'object').map(e => ({ name: String(e.name || e.title || '').trim(), url: abs(e.url || e.game_url || e.link || e.file || e.path || e.href), thumb: abs(e.thumb || e.thumbnail || e.image || e.cover || e.icon || e.img), direct: true })).filter(g => g.name && /^https?:/.test(g.url));
  if (!out.length) throw new Error('No games found in that list. Each game needs a name and a url.');
  return out;
}
async function cgLoadSource(s) {
  if (s.kind === 'repo') {
    const id = 'c-' + s.id;
    if (!FSRC[id]) {
      let branch = s.branch;
      if (!branch) { const info = await jjson('https://api.github.com/repos/' + s.repo); branch = info.default_branch || 'main'; }
      FSRC[id] = { repo: s.repo, branch, base: 'https://raw.githack.com/' + s.repo + '/' + branch + '/' };
    }
    return gmCached(id, () => loadFolderSource(id));
  }
  return gmCached('c-' + s.id, () => cgJson(s.url));
}
/* a game in your files is read from this browser's storage when you press play (see gmLoad) */
async function cgOpen(id, name) {
  const m = cgMeta.find(x => x.id === id); if (!m) throw new Error('That game was removed.');
  if (m.kind === 'url') return { url: m.url };
  const blob = await cgGet(id); if (!blob) throw new Error('That game’s file is missing from this browser.');
  if (cgAux) { URL.revokeObjectURL(cgAux); cgAux = ''; }
  if (m.kind === 'rom') { const s = HB.systems().find(x => x.id === m.sys); if (!s) throw new Error('This server can’t play that console.'); return { rom: blob, sys: s.ejs, file: m.file }; }
  if (m.kind === 'swf') { cgAux = URL.createObjectURL(blob); return { html: swfDoc(cgAux, name) }; }
  return { html: await blob.text() };
}

/* ---- the Settings cards ---- */
const cuRow = (label, node, hint) => { const r = mk(node.classList.contains('dd') ? 'div' : 'label', 'tbf-r'), s = mk('span'); s.textContent = label; r.append(s, node); if (hint) { const h = mk('small'); h.textContent = hint; r.append(h); } return r; };
const cuInput = (ph, type, max) => { const i = mk('input', 'txt'); i.type = type || 'text'; i.placeholder = ph; i.maxLength = max || 200; i.autocomplete = 'off'; i.spellcheck = false; return i; };
const cuList = rows => { const c = mk('div', 'tbs-c'); c.append(...rows); return c; };
function cuItem(icon, title, sub, ...ctrl) {
  const r = mk('div', 'tbs-r'), ic = mk('span', 'tbs-ic'), tx = mk('div', 'tbs-t'), b = mk('b'), s = mk('small'), a = mk('div', 'tbs-a');
  ic.append(svg(icon)); b.textContent = title; s.textContent = sub; tx.append(b, s); a.append(...ctrl); r.append(ic, tx, a); return r;
}
const cuCard = (title, text) => { const c = mk('div', 'card'), h = mk('h3'), p = mk('p'); h.textContent = title; p.textContent = text; c.append(h, p); return c; };
const cuWrap = (...cards) => { const w = mk('div', 'tbs'); w.append(...cards); return w; };
const cuMsg = () => { const m = mk('p', 'tbf-msg'); m.setAttribute('role', 'status'); return m; };
const cuSay = (m, t, ok) => { m.textContent = t || ''; m.style.color = ok ? 'var(--muted)' : ''; };

function cgGamesCards() {
  ['upload', 'link', 'trash-2', 'gamepad-2', 'file-code', 'github', 'database', 'plus', 'refresh-cw'].forEach(luSym);
  /* your files */
  const files = cuCard('Your own games', 'Add a game from a file on this device (a single .html file, a Flash .swf file, or a console game file such as .nes or .gba), or from a link. Files stay in this browser and show up on the Games page under My games.');
  files.dataset.s = 'custom games upload file html swf my games add';
  const list = mk('div'), msg = cuMsg(), url = cuInput('Link to a game page, like https://example.com/game/', 'text', 400), urlName = cuInput('Name', 'text', 60), addUrl = mk('button', 'cta sm');
  addUrl.type = 'button'; addUrl.textContent = 'Add link';
  const paint = () => {
    list.replaceChildren(cgMeta.length ? cuList(cgMeta.map(m => {
      const rm = btn('Remove', async () => { cgMeta = cgMeta.filter(x => x !== m); cgSave(); await cgDel(m.id); cgSync(); cgReload('mine'); paint(); toast(m.name + ' removed.'); }, true);
      return cuItem(m.kind === 'url' ? 'i-link' : m.kind === 'rom' ? 'i-gamepad-2' : 'i-file-code', m.name, m.kind === 'url' ? m.url : (m.kind === 'rom' ? 'Console game · ' + ((HB.systems().find(x => x.id === m.sys) || {}).name || 'console') + ' · ' : m.kind === 'swf' ? 'Flash file · ' : 'HTML file · ') + cgSize(m.size || 0), rm);
    })) : Object.assign(mk('p', 'tb-none'), { textContent: 'No games of your own yet.' }));
  };
  const addFiles = async fl => {
    let n = 0; cuSay(msg, 'Adding…', true);
    for (const f of fl) {
      const rom = HB.forFile(f.name), kind = /\.swf$/i.test(f.name) ? 'swf' : /\.html?$/i.test(f.name) ? 'html' : rom ? 'rom' : '';
      if (!kind && CG_ROM.test(f.name)) { cuSay(msg, HB.ready() ? f.name + ' isn’t a console game file District can play. It plays ' + HB.accepts().map(x => '.' + x).join(' ') + ' files.' : f.name + ' is a console game file, but this server doesn’t have the console games installed. On the server, run  npm run emulator:install  and restart District.'); continue; }
      if (!kind) { cuSay(msg, f.name + ' isn’t an .html, .swf or console game file, so it was skipped.'); continue; }
      if (f.size > 60 * 1024 * 1024) { cuSay(msg, f.name + ' is bigger than 60 MB, so it was skipped.'); continue; }
      try { const id = cgId(); await cgPut(id, f); cgMeta.push({ id, name: cgNameOf(f.name), kind, size: f.size, t: Date.now(), ...(rom ? { sys: rom.id, file: f.name.replace(/[^\w .,'()+&!\-[\]]/g, '_').slice(-150) } : {}) }); n++; } catch { cuSay(msg, 'This browser wouldn’t store ' + f.name + '. It may be out of space.'); }
    }
    cgSave(); cgSync(); cgReload('mine'); paint(); if (n) { cuSay(msg, ''); toast(n + (n === 1 ? ' game' : ' games') + ' added. Find them on the Games page under My games.'); }
  };
  addUrl.addEventListener('click', () => {
    const u = normUrl(url.value); if (!u) { cuSay(msg, 'Enter a web address that starts with https://'); return; }
    const name = urlName.value.trim() || cgNameOf(decodeURIComponent((new URL(u).pathname.split('/').filter(Boolean).pop() || new URL(u).hostname)));
    cgMeta.push({ id: cgId(), name, kind: 'url', url: u, t: Date.now() }); cgSave(); cgSync(); cgReload('mine'); url.value = urlName.value = ''; cuSay(msg, ''); paint(); toast(name + ' added.');
  });
  const zone = upload({ title: 'Drop game files here', hint: CG_HINT(), accept: '.html,.htm,.swf,text/html,application/x-shockwave-flash,' + CG_ROM_EXT.map(x => '.' + x).join(','), multiple: true, button: 'Choose game files', onFiles: addFiles });
  HB.whenReady(() => { const h = zone.querySelector('.up-t small'); if (h) h.textContent = CG_HINT(); });   // the console list can arrive after this screen was built
  const drop = mk('div', 'tbf'), actU = mk('div', 'tbf-act'); actU.append(addUrl);
  drop.append(cuRow('Or add a game by link', url), cuRow('Name (optional)', urlName), actU, msg);
  files.append(list, zone, drop); paint();

  /* your sources */
  const srcs = cuCard('Your own game sources', 'A source is a whole library of games. Add a link to a JSON list (each game has a name and a url, and maybe a thumb), or a GitHub repository that holds game folders. The games load through District’s tunnel and appear in the source menu on the Games page.');
  srcs.dataset.s = 'custom game sources json github repository library add';
  const slist = mk('div'), name = cuInput('Name, like My Library', 'text', 40), addr = cuInput('https://example.com/games.json   or   owner/repo', 'text', 300), smsg = cuMsg(), addS = mk('button', 'cta sm'), form = mk('div', 'tbf');
  addS.type = 'button'; addS.textContent = 'Test and add';
  const spaint = () => {
    slist.replaceChildren(cgSrc.length ? cuList(cgSrc.map(s => {
      const id = 'c-' + s.id, rm = btn('Remove', () => { cgSrc = cgSrc.filter(x => x !== s); cgSaveSrc(); try { localStorage.removeItem(gmCacheKey(id)); } catch { /* ignore */ } delete FSRC[id]; delete GSRC[id]; delete GLOAD[id]; cgReload(id); spaint(); toast(s.name + ' removed.'); }, true);
      const on = toggleNode(s.off !== true, v => { s.off = !v; cgSaveSrc(); cgSync(); cgReload(id); }, s.name + ' on or off');
      const st = (typeof gmStat !== 'undefined' && gmStat[id] === 'er') ? ' · could not load' : '';
      return cuItem(s.kind === 'repo' ? 'i-github' : 'i-database', s.name, (s.kind === 'repo' ? 'GitHub: ' + s.repo : s.url) + st, on, rm);
    })) : Object.assign(mk('p', 'tb-none'), { textContent: 'No game sources of your own yet.' }));
  };
  addS.addEventListener('click', async () => {
    const nm = name.value.trim(), a = addr.value.trim(); if (!nm) { cuSay(smsg, 'Give the source a name.'); return; }
    const rp = !/^https?:\/\/(?!(www\.)?github\.com)/i.test(a) ? cgRepoOf(a) : null, u = rp ? '' : normUrl(a);
    if (!rp && !u) { cuSay(smsg, 'Enter a link to a JSON list, or a GitHub repository like owner/repo.'); return; }
    const s = { id: cgId(), name: nm.slice(0, 40), kind: rp ? 'repo' : 'json', ...(rp ? { repo: rp.repo, branch: rp.branch } : { url: u }) };
    addS.disabled = true; cuSay(smsg, 'Testing… this can take a few seconds.', true);
    try {
      const got = await cgLoadSource(s); addS.disabled = false;
      cgSrc.push(s); cgSaveSrc(); cgSync(); name.value = addr.value = ''; cuSay(smsg, ''); spaint(); cgReload('c-' + s.id); toast(s.name + ' added with ' + got.length.toLocaleString() + ' games.');
    } catch (e) { addS.disabled = false; delete FSRC['c-' + s.id]; cuSay(smsg, (e && e.message ? e.message : 'That didn’t work.') + ' Check the address and try again.'); }
  });
  const act = mk('div', 'tbf-act'); act.append(addS);
  form.append(cuRow('Name', name), cuRow('Address', addr, 'A link to a JSON list, or a GitHub repository (owner/repo, or add @branch).'), act, smsg);
  srcs.append(slist, form); spaint();
  return [cuWrap(files, srcs)];
}

/* ======================= AI: your own sources ======================= */
const CUS_KEY = 'district.ai.sources';
let cusList = store.get(CUS_KEY, []).filter(s => s && s.id && s.base);
const cusSave = () => store.set(CUS_KEY, cusList);
const cusProv = s => 'cus-' + s.id;
const cusGet = p => cusList.find(s => cusProv(s) === p);
const cusIsLocal = base => { try { const h = new URL(base).hostname; return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h) || h.endsWith('.local'); } catch { return false; } };
const cusSync = () => cusList.forEach(s => { AI_PROV[cusProv(s)] = s.name; });
const cusFetch = s => (s.direct ? fetch : DP.fetch.bind(DP));
const cusHead = s => ({ 'Content-Type': 'application/json', ...(s.key ? { Authorization: 'Bearer ' + s.key } : {}) });
async function cusModels(s) {
  if (s.models && s.models.length) return s.models.map(m => normModel(m, cusProv(s))).filter(Boolean);
  const r = await cusFetch(s)(s.base.replace(/\/+$/, '') + '/models', { headers: cusHead(s), cache: 'no-store' });
  if (!r.ok) throw new Error('The service answered with error ' + r.status + (r.status === 401 || r.status === 403 ? ' (the key may be wrong).' : '.'));
  const j = await r.json(), arr = Array.isArray(j) ? j : j.data || j.models || [];
  return arr.map(x => normModel(typeof x === 'string' ? x : { id: x.id || x.model || x.name, name: x.name !== x.id ? x.name : '', owned_by: x.owned_by }, cusProv(s))).filter(Boolean);
}
async function fetchCustomModels() {
  const res = await Promise.allSettled(cusList.filter(s => !s.off).map(cusModels));
  return res.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
}
async function customRun(M, messages, add, sig, am) {
  const s = cusGet(M.provider); if (!s) throw new Error('That AI source was removed. Pick another model.');
  const r = await cusFetch(s)(s.base.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: cusHead(s), body: JSON.stringify({ model: M.raw, messages, stream: true, temperature: 0.7 }), signal: sig });
  if (!r.ok) { let m = ''; try { m = errText(await r.json()); } catch { /* not JSON */ } const e = new Error(m || s.name + ' answered with error ' + r.status + '.'); e.status = r.status; throw e; }
  if (!r.body || (r.headers.get('content-type') || '').includes('json')) { await reveal(replyText(await r.json()), add, sig); return; }
  await readStream(r, add, d => { am.reasoning = (am.reasoning || '') + d; patchLater(); }, u => { am.usage = u; });
}
cusSync();

/* ======================= AI: extra on-device models ======================= */
const CLM_KEY = 'district.ai.localCustom';
const clmList = store.get(CLM_KEY, []).filter(m => m && /^[\w.-]+\/[\w.-]+$/.test(m.hf || ''));
const clmMake = m => ({ hf: m.hf, name: m.name, size: m.size || 'size unknown', note: m.note || 'Added by you', id: 'local::' + m.hf, raw: m.hf, provider: 'local', owner: 'Hugging Face', local: true, custom: true });
clmList.forEach(m => { if (!LOCAL_MODELS.some(x => x.hf === m.hf)) LOCAL_MODELS.push(clmMake(m)); });
const clmSave = () => store.set(CLM_KEY, LOCAL_MODELS.filter(m => m.custom).map(m => ({ hf: m.hf, name: m.name, size: m.size, note: m.note })));
/* asks Hugging Face about a model and works out whether it can run here */
async function clmCheck(hf) {
  const r = await DP.fetch('https://huggingface.co/api/models/' + hf + '?blobs=true', { cache: 'no-store' });
  if (r.status === 404 || r.status === 401) throw new Error('Hugging Face doesn’t have a public model called ' + hf + '.');
  if (!r.ok) throw new Error('Hugging Face answered with error ' + r.status + '.');
  const j = await r.json(), sib = j.siblings || [], q4 = sib.filter(f => /(^|\/)model_q4\.onnx(_data(_\d+)?)?$/.test(f.rfilename)), onnx = sib.some(f => /\.onnx$/.test(f.rfilename));
  const bytes = q4.reduce((a, f) => a + (f.size || 0), 0), tags = j.tags || [];
  const warn = !onnx ? 'This model has no ONNX files, so it can’t run in a browser.' : !q4.length ? 'This model has no 4-bit file (model_q4.onnx), which District asks for. It may not load.' : (j.pipeline_tag && j.pipeline_tag !== 'text-generation' ? 'This model is for “' + j.pipeline_tag + '”, not chat.' : '');
  return { size: bytes ? '~' + (bytes > 1073741824 ? (bytes / 1073741824).toFixed(1) + ' GB' : Math.round(bytes / 1048576) + ' MB') : 'size unknown', warn, can: onnx && (tags.includes('transformers.js') || q4.length > 0) };
}

/* ---- the Settings cards ---- */
function cusCards() {
  ['server', 'cpu', 'key-round', 'plus', 'external-link'].forEach(luSym);
  const c = cuCard('Your own AI sources', 'Add any service that works like OpenAI (OpenAI itself, Ollama, LM Studio, OpenRouter, Together, Mistral and many more). Its models then show up in the AI model menu under their own tab. Your key is saved in this browser only.');
  c.dataset.s = 'custom ai sources openai compatible ollama lm studio api key endpoint model add';
  const list = mk('div'), name = cuInput('Name, like Ollama', 'text', 40), base = cuInput('Address, like https://api.openai.com/v1', 'text', 300), key = cuInput('API key (optional)', 'password', 300), models = cuInput('Models, separated by commas (optional)', 'text', 400), via = pick([['tunnel', 'Through District’s tunnel (for services on the internet)'], ['direct', 'Straight from this browser (for a service on this computer or network)']], 'tunnel', null, 'How District connects'), msg = cuMsg(), add = mk('button', 'cta sm'), form = mk('div', 'tbf');
  key.autocomplete = 'new-password'; add.type = 'button'; add.textContent = 'Test and add';
  base.addEventListener('input', () => { via.set(cusIsLocal(base.value) ? 'direct' : 'tunnel'); });
  const paint = () => {
    list.replaceChildren(cusList.length ? cuList(cusList.map(s => {
      const rm = btn('Remove', () => { cusList = cusList.filter(x => x !== s); cusSave(); delete AI_PROV[cusProv(s)]; paint(); if (typeof loadModels === 'function') loadModels(); toast(s.name + ' removed.'); }, true);
      const on = toggleNode(!s.off, v => { s.off = !v; cusSave(); if (typeof loadModels === 'function') loadModels(); }, s.name + ' on or off');
      let host = s.base; try { host = new URL(s.base).host; } catch { /* keep as typed */ }
      return cuItem('i-server', s.name, host + (s.key ? ' · key saved' : '') + (s.direct ? ' · direct' : ' · tunnel') + (s.models && s.models.length ? ' · ' + s.models.length + ' models' : ''), on, rm);
    })) : Object.assign(mk('p', 'tb-none'), { textContent: 'No AI sources of your own yet.' }));
  };
  add.addEventListener('click', async () => {
    const nm = name.value.trim(), b = normUrl(base.value); if (!nm) { cuSay(msg, 'Give the source a name.'); return; }
    if (!b) { cuSay(msg, 'Enter the service’s address, starting with https:// (or http:// for a service on your own computer).'); return; }
    const s = { id: cgId(), name: nm.slice(0, 40), base: b.replace(/\/+$/, ''), key: key.value.trim(), models: models.value.split(',').map(x => x.trim()).filter(Boolean), direct: via.value === 'direct' };
    add.disabled = true; cuSay(msg, 'Testing the connection…', true);
    try {
      const got = await cusModels(s); add.disabled = false;
      if (!got.length) throw new Error('It connected, but it listed no chat models. Type the model names in the Models box.');
      cusList.push(s); cusSave(); cusSync(); name.value = base.value = key.value = models.value = ''; cuSay(msg, ''); paint(); if (typeof loadModels === 'function') loadModels(); toast(s.name + ' added with ' + got.length + (got.length === 1 ? ' model.' : ' models.'));
    } catch (e) {
      add.disabled = false; const t = e && e.name === 'TypeError' ? 'Couldn’t reach it. ' + (s.direct ? 'Check that it is running, and that it allows requests from this site (for Ollama, set OLLAMA_ORIGINS).' : 'Check the address. If it is on your own computer, choose “Straight from this browser”.') : (e && e.message) || 'That didn’t work.';
      cuSay(msg, t);
    }
  });
  const act = mk('div', 'tbf-act'); act.append(add);
  form.append(cuRow('Name', name), cuRow('Address', base, 'The part before /chat/completions, like https://api.openai.com/v1 or http://localhost:11434/v1.'), cuRow('API key', key), cuRow('Models', models, 'Leave empty to ask the service for its list.'), cuRow('Connection', via), act, msg);
  c.append(list, form); paint();
  return cuWrap(c);
}
function clmCard() {
  const c = cuCard('Add an on-device model', 'Any chat model on Hugging Face that has ONNX files (most “onnx-community” ones do) can run in this browser. Paste its name, add it, then download it in the list above. It works offline after that. Bigger models need a good computer.');
  c.dataset.s = 'custom on-device local llm model hugging face onnx download add';
  const hf = cuInput('Hugging Face name, like onnx-community/Qwen2.5-0.5B-Instruct', 'text', 120), nm = cuInput('Name to show (optional)', 'text', 40), msg = cuMsg(), add = mk('button', 'cta sm'), find = mk('button', 'btn'), form = mk('div', 'tbf');
  add.type = find.type = 'button'; add.textContent = 'Check and add'; find.append(svg('i-external-link'), 'Browse models');
  find.addEventListener('click', () => openLinkInTab('https://huggingface.co/models?library=transformers.js&pipeline_tag=text-generation&sort=trending'));
  add.addEventListener('click', async () => {
    const id = hf.value.trim().replace(/^https?:\/\/huggingface\.co\//i, '').replace(/\/+$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(id)) { cuSay(msg, 'Use the form owner/name, like onnx-community/Qwen2.5-0.5B-Instruct.'); return; }
    if (LOCAL_MODELS.some(m => m.hf === id)) { cuSay(msg, 'That model is already in the list.'); return; }
    add.disabled = true; cuSay(msg, 'Asking Hugging Face…', true);
    try {
      const info = await clmCheck(id); add.disabled = false;
      if (!info.can) throw new Error(info.warn || 'This model can’t run in a browser.');
      LOCAL_MODELS.push(clmMake({ hf: id, name: nm.value.trim() || prettyModel(id), size: info.size, note: 'Added by you' })); clmSave();
      hf.value = nm.value = ''; cuSay(msg, info.warn ? 'Added, but note: ' + info.warn : '', true); toast('Added. Press Download in the list above.');
      if (typeof setModels === 'function') setModels(aiRaw || []);
      document.querySelectorAll('.lm').forEach(b => b._paint && b._paint());
    } catch (e) { add.disabled = false; cuSay(msg, e && e.message ? e.message : 'That didn’t work.'); }
  });
  const act = mk('div', 'tbf-act'); act.append(add, find);
  form.append(cuRow('Model', hf), cuRow('Name', nm), act, msg); c.append(form);
  return cuWrap(c);
}
