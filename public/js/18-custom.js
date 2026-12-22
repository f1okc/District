/* Your own AI sources and AI models (all in Settings).
   AI:     add any OpenAI-compatible service (OpenAI, Ollama, LM Studio, OpenRouter, Together and so on),
           and add extra on-device models from Hugging Face that you can download and use offline.
   Everything here is saved in this browser only. API keys never leave it except to go to the service they belong to. */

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
