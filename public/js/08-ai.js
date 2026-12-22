/* ================= AI page ================= */
const LOGO_KEYS = [[/meta|llama/i, 'meta'], [/openai|gpt|whisper/i, 'openai'], [/groq|compound/i, 'groq'], [/alibaba|qwen/i, 'alibaba'], [/google|gemma|gemini/i, 'gemini'], [/mistral/i, 'mistral'], [/nvidia/i, 'nvidia'], [/cloudflare/i, 'cloudflare'], [/onnx-community|huggingface|smollm/i, 'hf']];
const logoFor = (...s) => { const t = s.join(' '), k = LOGO_KEYS.find(([re]) => re.test(t)); return k ? k[1] : ''; };
function logoBadge(key, cls) { const b = mk('span', cls || 'ai-badge'); b.dataset.o = key || 'gen'; b.append(svg(key ? 'l-' + key : 's-ai')); return b; }
const QUIZ_PROMPT = ' Quiz mode is ON: quiz the user one question at a time about their topic (ask which topic they want if none is given). Wait for each answer, say whether it is right, explain briefly, then ask the next question.';
const AI_MODES = [
  ['normal', 'Normal', 'Balanced and friendly', 'You are District AI, a friendly and accurate assistant inside the District browser. Use clear Markdown and keep answers focused.'],
  ['tutor', 'Tutor', 'Guides you step by step', 'You are District AI acting as a patient tutor. Guide the student step by step, explain the reasoning, and check understanding with a short question. Do not just hand over final answers to homework.'],
  ['simple', 'Explain simply', 'Plain words and everyday examples', 'You are District AI. Explain things in plain words with everyday examples, as if to a curious 12-year-old, without being condescending.'],
  ['concise', 'Concise', 'Short and to the point', 'You are District AI. Answer in as few words as possible, using short bullet points when they help.'],
  ['code', 'Code helper', 'Working code, brief notes', 'You are District AI acting as a senior software engineer. Give working code in fenced blocks with a short explanation, and point out edge cases.'],
  ['creative', 'Creative', 'Vivid and imaginative', 'You are District AI acting as a creative writing partner. Be imaginative, vivid and playful while staying on topic.']
];
const AI_SUGS = [['s-bulb', 'Explain recursion simply'], ['s-pencil', 'Write a haiku about rain'], ['s-gradcap', 'Help me study for a test'], ['s-code', 'Debug a piece of my code'], ['s-flask', 'Explain photosynthesis step by step'], ['s-calendar', 'Plan a study schedule for me']];
let chats = store.get('district.ai.chats', []).filter(c => c && typeof c.id === 'string' && Array.isArray(c.msgs));
let aiPrefs = store.get('district.ai.prefs', {}); if (!aiPrefs || typeof aiPrefs !== 'object') aiPrefs = {};
let aiCur = null, aiBusy = false, aiAbort = null, aiLive = null, aiLiveChat = null, aiReady = false, aiWas = false;
let aiModels = [], aiRaw = [], aiVoice = '', aiTts = !!window.speechSynthesis, aiModelMenu = null, aiModeMenu = null, atts = [], stick = true, speaking = 0, ttsRun = 0, patchRaf = 0;
const aiBad = new Set(), aiMenus = []; let aiNewId = '';
const closeAiMenus = () => aiMenus.forEach(m => m.close());
const escH = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const saveAiPrefs = () => store.set('district.ai.prefs', aiPrefs);
const fmtCtx = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1024) + 'K';

/* markdown (everything is escaped before any HTML is built) */
function mdHtml(src) {
  const codes = [];
  src = src.replace(/```([\w+#.-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g, (_, lang, code) => { codes.push([lang, code.replace(/\n$/, '')]); return '\n\u0000' + (codes.length - 1) + '\u0000\n'; });
  const inline = t => t.split(/(`[^`\n]+`)/).map((p, i) => i % 2 ? '<code>' + escH(p.slice(1, -1)) + '</code>' : escH(p)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*\n]*)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')).join('');
  const L = src.split('\n'), out = [], P = /^(\u0000\d+\u0000|#{1,4}\s|\s*>|\s*[-*+]\s|\s*\d+[.)]\s|\s*\|)/;
  let i = 0;
  while (i < L.length) {
    const ln = L[i]; let m;
    if (!ln.trim()) { i++; continue; }
    if ((m = ln.match(/^\u0000(\d+)\u0000$/))) { const c = codes[+m[1]]; out.push('<div class="code"><div class="code-h"><span>' + escH(c[0] || 'code') + '</span><button type="button" data-copy>Copy</button></div><pre><code>' + escH(c[1]) + '</code></pre></div>'); i++; }
    else if ((m = ln.match(/^(#{1,4})\s+(.*)$/))) { const h = m[1].length + 2; out.push('<h' + h + '>' + inline(m[2]) + '</h' + h + '>'); i++; }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(ln)) { out.push('<hr>'); i++; }
    else if (/^\s*>/.test(ln)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); out.push('<blockquote>' + inline(q.join('\n')).replace(/\n/g, '<br>') + '</blockquote>'); }
    else if (/^\s*[-*+]\s+/.test(ln)) { const it = []; while (i < L.length && /^\s*[-*+]\s+/.test(L[i])) it.push('<li>' + inline(L[i++].replace(/^\s*[-*+]\s+/, '')) + '</li>'); out.push('<ul>' + it.join('') + '</ul>'); }
    else if (/^\s*\d+[.)]\s+/.test(ln)) { const it = []; while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i])) it.push('<li>' + inline(L[i++].replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); out.push('<ol>' + it.join('') + '</ol>'); }
    else if (/^\s*\|.+\|\s*$/.test(ln) && i + 1 < L.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1])) {
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      const head = cells(L[i]), rows = []; i += 2;
      while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) rows.push(cells(L[i++]));
      out.push('<div class="tbl"><table><thead><tr>' + head.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
    } else { const p = [L[i++]]; while (i < L.length && L[i].trim() && !P.test(L[i])) p.push(L[i++]); out.push('<p>' + inline(p.join('\n')).replace(/\n/g, '<br>') + '</p>'); }
  }
  return out.join('');
}
function splitThink(s) {
  const a = s.indexOf('<think>'); if (a < 0) return { think: '', answer: s };
  const b = s.indexOf('</think>', a);
  if (b < 0) return { think: s.slice(a + 7), answer: s.slice(0, a) };
  return { think: s.slice(a + 7, b), answer: s.slice(0, a) + s.slice(b + 8) };
}

/* models: three hosted services plus small models that run on this device */
/* The hosted models. Only their names live here: the Workers' addresses stay in the server's private .env file and the page talks to /api/ai/w/<name>/ on this server. */
const AI_WORKERS = { groq: { name: 'Groq' }, cloudflare: { name: 'Cloudflare' }, nvidia: { name: 'NVIDIA' } };
const AI_PROV = { groq: 'Groq', cloudflare: 'Cloudflare', nvidia: 'NVIDIA', local: 'On device' };
const LOCAL_MODELS = [
  { hf: 'onnx-community/SmolLM2-360M-Instruct', name: 'SmolLM2 360M', size: '~250 MB', note: 'Tiny and quick' },
  { hf: 'onnx-community/Qwen2.5-0.5B-Instruct', name: 'Qwen 2.5 0.5B', size: '~400 MB', note: 'Small and capable' },
  { hf: 'onnx-community/Llama-3.2-1B-Instruct', name: 'Llama 3.2 1B', size: '~800 MB', note: 'Balanced' },
  { hf: 'onnx-community/gemma-3-1b-it-ONNX', name: 'Gemma 3 1B', size: '~900 MB', note: 'Balanced' },
  { hf: 'onnx-community/Qwen2.5-1.5B-Instruct', name: 'Qwen 2.5 1.5B', size: '~1.1 GB', note: 'Best of the small ones' },
  { hf: 'onnx-community/Qwen2.5-Coder-0.5B-Instruct', name: 'Qwen 2.5 Coder 0.5B', size: '~400 MB', note: 'Code helper' }
].map(m => ({ ...m, id: 'local::' + m.hf, raw: m.hf, provider: 'local', owner: 'Hugging Face', local: true }));
const AI_NAMES = {};
const AI_OWNERS = { llama: 'Meta', 'meta-llama': 'Meta', meta: 'Meta', openai: 'OpenAI', groq: 'Groq', qwen: 'Alibaba Cloud', google: 'Google', mistralai: 'Mistral AI', nvidia: 'NVIDIA' };
const AI_RANK = [/llama-3\.3-70b/i, /gpt-oss-120b/i, /llama-3\.1-405b|llama-3\.1-70b/i, /gpt-oss-20b/i, /llama-4/i, /qwen/i, /gemma/i, /llama/i];
const isChatId = id => !/whisper|tts|orpheus|playai|guard|safeguard|embed|moderation|bge|rerank|stable-diffusion|flux|melotts|image|vision-encoder|reward/i.test(id);
/* models that can read pictures; text-only models are left alone */
const VISION_RE = /vision|llava|pixtral|gpt-4o|gpt-4\.1|gpt-5|gemini|llama-4|scout|maverick|qwen[\w.-]*-vl|-vl-|gemma-3-(?:4|12|27)b|internvl|molmo|minicpm-v|multimodal|mistral-small-3|claude/i;
const isVision = id => { const M = aiModels.find(m => m.id === id); return !!M && !M.local && VISION_RE.test(M.raw); };
const thinkable = () => false;
function prettyModel(key) {
  const id = String(key).split('::').pop(), L = LOCAL_MODELS.find(m => m.id === key);
  if (L) return L.name;
  return id.split('/').pop().replace(/[-_]+/g, ' ').replace(/\b(instruct|chat|fp8|awq|hf|it)\b/gi, '').replace(/\s+/g, ' ').trim()
    .split(' ').map(w => /^(\d+(\.\d+)?b|gpt|oss|vl|moe|fp8)$/i.test(w) ? w.toUpperCase() : w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
}
function ownerOf(id, owned) { return owned || AI_OWNERS[id.split('/').filter(x => x && x !== '@cf')[0]] || ''; }
function normModel(x, provider) {
  const id = typeof x === 'string' ? x : x && (x.id || x.model || x.name || x.slug); if (!id || !isChatId(String(id))) return null;
  const raw = String(id), label = x && typeof x === 'object' && x.name && x.name !== raw && !/\//.test(x.name) ? String(x.name) : '';
  return { id: provider + '::' + raw, raw, provider, name: label || prettyModel(raw), owner: ownerOf(raw, x && x.owned_by) };
}
async function fetchProvider(p) {
  const r = await fetch('/api/ai/w/' + p + '/models', { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(), arr = Array.isArray(j) ? j : j.models || j.data || j.result || [];
  return arr.map(x => normModel(x, p)).filter(Boolean);
}
/* The shared count: hosted AI requests made today by everyone who uses this District. The server keeps the number;
   a day is a UTC day, and the time left is worked out from the server's clock, not this computer's. */
let aiUse = null;
const aiUsageSeen = () => !document.hidden && el.aiPage.classList.contains('show');
async function aiUsageLoad() {
  try {
    const r = await fetch('/api/ai/usage', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    aiUse = j.enabled ? { used: j.used, limit: j.limit, end: Date.parse(j.resetsAt), left: Date.parse(j.resetsAt) - Date.parse(j.now) } : null;
  } catch { /* keep what is on screen */ }
  aiUsagePaint();
}
function aiUsagePaint() {
  el.aiUsage.hidden = !aiUse;
  if (!aiUse) return;
  const { used, limit, end, left } = aiUse, full = limit > 0 && used >= limit, mins = Math.max(1, Math.ceil(left / 60000)), n = v => v.toLocaleString();
  el.aiUsageText.textContent = (full ? 'Used up for today: ' : 'Used today by everyone: ') + n(used) + (limit ? ' of ' + n(limit) : '') + (used === 1 && !limit ? ' request' : ' requests');
  el.aiUsage.title = 'Requests to the hosted AI from everyone who uses this District. On-device models and your own AI sources are not counted.';
  el.aiUsageBar.hidden = !limit;
  el.aiUsageFill.style.width = limit ? Math.min(100, used / limit * 100) + '%' : '0';
  el.aiUsage.dataset.s = full ? 'full' : limit && used >= limit * 0.8 ? 'low' : 'ok';
  el.aiUsageReset.textContent = 'Resets in ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' : '') + mins % 60 + ' min, at ' + new Date(end).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
const localInstalled = new Set(store.get('district.ai.local', []));
function setModels(hosted) {
  aiRaw = hosted;
  const rank = m => { const k = AI_RANK.findIndex(re => re.test(m.raw)); return k < 0 ? 99 : k; }, po = ['groq', 'cloudflare', 'nvidia', ...cusList.map(cusProv)];
  const seen = new Set();
  aiModels = [...hosted.filter(m => !seen.has(m.id) && seen.add(m.id) && (AI_PROV[m.provider] || cusGet(m.provider)) && (!/^cus-/.test(m.provider) || cusGet(m.provider))).sort((a, b) => po.indexOf(a.provider) - po.indexOf(b.provider) || rank(a) - rank(b) || a.name.localeCompare(b.name)), ...LOCAL_MODELS]
    .map(m => ({ ...m, logo: logoFor(m.raw, m.owner) || (m.local ? 'hf' : '') }));
  if (aiReady) { aiModelMenu.paint(); paintTools(); const n = aiModels.filter(m => !m.local).length; el.aiSub.textContent = n ? n + (n === 1 ? ' model' : ' models') + ' ready. Pick one below.' : 'On-device models are ready. Hosted models are loading.'; }
}
function setStatus(st, text, tip) { el.aiStatus.dataset.s = st; el.aiStatus.lastChild.textContent = text; el.aiStatus.title = tip || 'Check connection'; }
async function loadModels() {
  const c = store.get('district.ai.models2', null);
  setModels(c && Array.isArray(c.list) ? c.list : []);
  setStatus('wait', 'Connecting…');
  const res = await Promise.allSettled([...Object.keys(AI_WORKERS).map(fetchProvider), fetchCustomModels()]), list = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  if (list.length) { store.set('district.ai.models2', { t: Date.now(), list }); setModels(list); setStatus('ok', 'Connected', list.length + ' models available. Click to refresh.'); }
  else setStatus('bad', 'Can’t reach the AI servers', 'Check your connection. Click to retry.');
}
async function aiTest() {
  toast('Testing the connection…');
  const own = cusList.filter(s => !s.off), keys = [...Object.keys(AI_WORKERS), ...own.map(cusProv)], res = await Promise.allSettled([...Object.keys(AI_WORKERS).map(fetchProvider), ...own.map(cusModels)]);
  const ok = keys.filter((k, i) => res[i].status === 'fulfilled' && res[i].value.length).map(k => AI_PROV[k]);
  toast(ok.length ? 'Connected to ' + ok.join(', ') + '.' : 'Couldn’t reach any of the AI servers.');
}
const webModel = () => null;
function aiModelId(chat) {
  const ok = id => aiModels.some(m => m.id === id);
  return ok(chat.model) ? chat.model : ok(aiPrefs.model) ? aiPrefs.model : (aiModels.find(m => m.provider === 'groq' && /llama-3\.3-70b/i.test(m.raw)) || aiModels.find(m => !m.local) || aiModels[0] || {}).id || '';
}
const aiEff = () => aiModelId(aiCur || {});

/* custom drop-down used for the mode and model pickers */
function aiModelPicker(wrap) {
  wrap.classList.add('r');
  const b = mk('button', 'ai-chip ai-ddb'), m = mk('div', 'ai-menu pick'), sr = mk('label', 'pk-search'), inp = mk('input'), tabs = mk('div', 'pk-tabs'), list = mk('div', 'pk-list');
  b.type = 'button'; b.title = 'Model'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
  inp.type = 'search'; inp.placeholder = 'Search models'; inp.setAttribute('aria-label', 'Search models'); inp.autocomplete = 'off'; sr.append(svg('s-search'), inp);
  m.hidden = true; m.append(sr, tabs, list); wrap.append(b, m);
  let tab = 'all';
  const close = () => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); };
  const pickModel = M => { close(); b.focus(); aiCur.model = aiPrefs.model = M.id; saveAiPrefs(); paintTools(); };
  const paintList = () => {
    const q = inp.value.trim().toLowerCase(), cur = aiEff();
    const items = aiModels.filter(x => (tab === 'all' || x.provider === tab) && (!q || (x.name + ' ' + x.raw + ' ' + x.owner + ' ' + AI_PROV[x.provider]).toLowerCase().includes(q)));
    list.replaceChildren(...(items.length ? items.map(x => {
      const o = mk('button', 'ai-opt'), tx = mk('span', 'tx'), n = mk('b'), sm = mk('small');
      o.type = 'button'; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', x.id === cur);
      n.textContent = x.name; sm.textContent = x.local ? (localInstalled.has(x.hf) ? 'On device · installed' : 'On device · downloads on first use (' + x.size + ')') : AI_PROV[x.provider]; tx.append(n, sm);
      o.append(logoBadge(x.logo), tx, svg('s-check')); o.addEventListener('click', () => pickModel(x)); return o;
    }) : [Object.assign(mk('p', 'pk-none'), { textContent: 'No models match that.' })]));
  };
  const paintTabs = () => {
    const have = ['all', ...['groq', 'cloudflare', 'nvidia', ...cusList.map(cusProv), 'local'].filter(p => aiModels.some(x => x.provider === p))];
    tabs.replaceChildren(...have.map(p => { const t = mk('button', 'pk-tab'); t.type = 'button'; t.textContent = p === 'all' ? 'All' : AI_PROV[p]; t.setAttribute('aria-pressed', p === tab); t.addEventListener('click', () => { tab = p; paintTabs(); paintList(); }); return t; }));
  };
  const paint = () => {
    const sel = aiModels.find(x => x.id === aiEff());
    const l = mk('span', 'ai-lbl'); l.textContent = sel ? sel.name : 'Loading…';
    b.replaceChildren(logoBadge(sel && sel.logo), l, svg('s-chev')); paintTabs(); paintList();
  };
  b.addEventListener('click', () => { const open = m.hidden; closeAiMenus(); if (open) { m.hidden = false; b.setAttribute('aria-expanded', 'true'); inp.value = ''; paintList(); inp.focus(); } });
  inp.addEventListener('input', paintList);
  m.addEventListener('keydown', e => {
    const os = [...list.querySelectorAll('.ai-opt')], i = os.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = e.key === 'ArrowDown' ? i + 1 : i - 1; (os[Math.max(0, Math.min(os.length - 1, n))] || inp).focus(); }
    else if (e.key === 'Enter' && document.activeElement === inp && os[0]) { e.preventDefault(); os[0].click(); }
  });
  const api = { paint, close }; aiMenus.push(api); paint(); return api;
}
function aiMenu(wrap, cfg) {
  const b = mk('button', 'ai-chip ai-ddb'), m = mk('div', 'ai-menu');
  b.type = 'button'; b.title = cfg.title; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
  m.hidden = true; m.setAttribute('role', 'menu'); if (cfg.right) wrap.classList.add('r'); wrap.append(b, m);
  const close = () => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); };
  const paint = () => {
    const items = cfg.items(), cur = cfg.cur();
    b.replaceChildren(...cfg.btn(items.find(i => i.id === cur)), svg('s-chev'));
    m.replaceChildren(...items.map(it => {
      if (it.head) { const h = mk('div', 'ai-mh'); h.textContent = it.head; return h; }
      const o = mk('button', 'ai-opt'), tx = mk('span', 'tx'), n = mk('b'), s = mk('small');
      o.type = 'button'; o.setAttribute('role', 'menuitemradio'); o.setAttribute('aria-checked', it.id === cur); o.dataset.id = it.id;
      n.textContent = it.label; s.textContent = it.sub || ''; tx.append(n, s);
      o.append(cfg.badge(it), tx, svg('s-check')); return o;
    }));
  };
  b.addEventListener('click', () => {
    const open = m.hidden; closeAiMenus();
    if (open) { m.hidden = false; b.setAttribute('aria-expanded', 'true'); (m.querySelector('[aria-checked=true]') || m.querySelector('.ai-opt') || b).focus(); }
  });
  m.addEventListener('click', e => { const o = e.target.closest('.ai-opt'); if (o) { close(); b.focus(); cfg.pick(o.dataset.id); } });
  m.addEventListener('keydown', e => {
    const os = [...m.querySelectorAll('.ai-opt')], i = os.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); os[(i + (e.key === 'ArrowDown' ? 1 : -1) + os.length) % os.length].focus(); }
    else if (e.key === 'Tab') close();
  });
  const api = { paint, close }; aiMenus.push(api); paint(); return api;
}
document.addEventListener('click', e => { if (!e.composedPath().some(n => n.classList && n.classList.contains('ai-dd'))) closeAiMenus(); });

/* chats */
function saveChats() {
  if (!prefs.aiSave) return;
  store.set('district.ai.chats', chats.slice(0, 50).map(c => ({ ...c, msgs: c.msgs.filter(m => !m.pending && !(m.error && !m.content)).map(({ imgs, pending, error, ...m }) => m) })));
}
function newChat() {
  if (aiBusy && aiAbort) aiAbort.abort();
  aiCur = { id: 'c' + Date.now().toString(36), title: 'New chat', model: aiPrefs.model || '', mode: aiPrefs.mode || 'normal', quiz: false, msgs: [], t: Date.now() };
  atts = []; paintAtts(); paintChat(); renderList();
}
function openChat(c) {
  if (aiBusy && aiAbort) aiAbort.abort();
  aiCur = c; atts = []; paintAtts(); paintChat(); renderList(); stick = true; toBottom(true);
  if (el.aiPage.offsetWidth <= 900) el.aiPage.classList.remove('sb-open');
}
function aiClear() { chats = []; saveChats(); if (aiReady) { newChat(); } toast('AI chats cleared.'); }
function renderList() {
  const q = el.aiFilter.value.trim().toLowerCase();
  const list = chats.filter(c => !q || c.title.toLowerCase().includes(q) || c.msgs.some(m => (m.content || '').toLowerCase().includes(q))).sort((a, b) => b.t - a.t);
  if (!list.length) { const d = mk('div', 'ai-none'); d.textContent = q ? 'No matching chats.' : 'No chats yet.'; el.aiList.replaceChildren(d); return; }
  const day = t => { const d = new Date(t), n = new Date(); d.setHours(0, 0, 0, 0); n.setHours(0, 0, 0, 0); const k = Math.round((n - d) / 864e5); return k <= 0 ? 'Today' : k === 1 ? 'Yesterday' : k < 8 ? 'Previous 7 days' : 'Older'; };
  const nodes = []; let last = '';
  list.forEach(c => {
    const g = day(c.t); if (g !== last) { const h = mk('div', 'ai-gh'); h.textContent = g; nodes.push(h); last = g; }
    const w = mk('div', 'ai-citem' + (c.id === aiNewId ? ' in' : '')), b = mk('button', 'ai-ci'), x = mk('button', 'ai-cx');
    w.setAttribute('aria-current', !!aiCur && c.id === aiCur.id); b.type = 'button'; b.textContent = c.title; b.title = c.title;
    b.addEventListener('click', () => openChat(c));
    x.type = 'button'; x.setAttribute('aria-label', 'Delete chat ' + c.title); x.append(svg('s-x'));
    x.addEventListener('click', async () => {
      if (!await ask('Delete chat?', 'Delete “' + c.title + '”? This can’t be undone.', 'Delete')) return;
      chats = chats.filter(k => k !== c); saveChats(); if (aiCur && c.id === aiCur.id) newChat(); else renderList();
    });
    w.append(b, x); nodes.push(w);
  });
  el.aiList.replaceChildren(...nodes); aiNewId = '';
}

/* messages */
function metaText(m) {
  const u = m.usage || {}, n = u.completion_tokens, tps = n && u.completion_time ? Math.round(n / u.completion_time) : n && m.ms ? Math.round(n / (m.ms / 1000)) : 0;
  return [prettyModel(m.model || ''), n ? n + ' tokens' : '', tps ? tps + ' tok/s' : '', m.stopped ? 'stopped' : ''].filter(Boolean).join(' · ');
}
function iconBtn(act, icon, label) { const b = mk('button', 'icon-btn'); b.type = 'button'; b.dataset.act = act; b.title = label; b.setAttribute('aria-label', label); b.append(svg(icon)); return b; }
function msgNode(m, i, last, anim) {
  const w = mk('div', 'cm ' + (m.role === 'user' ? 'user' : 'ai') + (anim ? ' in' : '')); w.dataset.i = i;
  if (m.role === 'user') {
    const b = mk('div', 'bubble');
    (m.imgs || []).forEach(u => { const im = mk('img', 'thumb'); im.src = u; im.alt = 'Attached image'; b.append(im); });
    if (!(m.imgs || []).length && m.imgN) { const c = mk('span', 'fchip'); c.textContent = m.imgN + ' image' + (m.imgN > 1 ? 's' : ''); b.append(c); }
    (m.files || []).forEach(n => { const c = mk('span', 'fchip'); c.textContent = n; b.append(c); });
    const t = mk('div', 'utext'); t.textContent = m.shown != null ? m.shown : m.content; b.append(t); w.append(b); return w;
  }
  const av = mk('div', 'av'), body = mk('div', 'abody'), th = mk('details', 'ai-think'), sm = mk('summary'), tk = mk('div', 'tk'), md = mk('div', 'md'), foot = mk('div', 'foot'), meta = mk('span', 'meta');
  const lk = logoFor(m.model || ''); if (lk) { av.className = 'av logo'; av.dataset.o = lk; av.append(svg('l-' + lk)); } else av.append(svg('s-ai'));
  sm.textContent = 'Thinking'; th.append(sm, tk); th.hidden = true;
  foot.append(iconBtn('copy', 's-copy', 'Copy'));
  if (aiTts) foot.append(iconBtn('speak', 's-volume', 'Read aloud'));
  if (last) foot.append(iconBtn('regen', 's-refresh', 'Regenerate'));
  foot.append(meta); body.append(th, md, foot); w.append(av, body); patchAssistant(w, m); return w;
}
function patchAssistant(w, m) {
  const th = w.querySelector('.ai-think'), md = w.querySelector('.md'), foot = w.querySelector('.foot'), p = splitThink(m.content || ''), tk = ((m.reasoning || '') + p.think).trim();
  th.hidden = !tk; th.querySelector('.tk').textContent = tk;
  if (m.pending) th.open = !p.answer.trim();
  md.className = 'md' + (m.pending && p.answer.trim() ? ' live' : '');
  if (m.pending && !p.answer.trim() && !tk) md.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>' + (m.status ? '<span class="pstat">' + escH(m.status) + '</span>' : '');
  else md.innerHTML = mdHtml(p.answer);
  if (m.error) { const e = mk('p', 'err'); e.textContent = m.error; md.append(e); }
  foot.hidden = !!m.pending; foot.querySelector('.meta').textContent = prefs.aiStats ? metaText(m) : '';
}
function renderMsgs(from = 1e9) {
  const ms = aiCur.msgs;
  el.aiEmpty.hidden = ms.length > 0;
  el.aiMsgs.replaceChildren(...ms.map((m, i) => msgNode(m, i, i === ms.length - 1, i >= from)));
}
function patchLater() {
  if (patchRaf) return;
  patchRaf = requestAnimationFrame(() => {
    patchRaf = 0;
    if (aiLive && aiCur === aiLiveChat && el.aiMsgs.lastElementChild) { patchAssistant(el.aiMsgs.lastElementChild, aiLive); toBottom(); }
  });
}
const nearBottom = () => el.aiScroll.scrollHeight - el.aiScroll.scrollTop - el.aiScroll.clientHeight < 90;
function toBottom(force) { if (force || stick) el.aiScroll.scrollTop = el.aiScroll.scrollHeight; }

/* tool state */
function paintChat() {
  el.aiTitle.textContent = aiCur.title; renderMsgs(); aiModeMenu.paint(); aiModelMenu.paint(); paintTools();
  el.aiDown.classList.remove('show');
}
function paintTools() {
  if (!aiCur) return;
  const webOk = !!webModel(), eff = aiEff();
  el.aiWeb.disabled = !webOk; el.aiWeb.setAttribute('aria-pressed', !!(webOk && aiPrefs.web));
  el.aiThink.disabled = !thinkable(eff) || !!(aiPrefs.web && webOk); el.aiThink.setAttribute('aria-pressed', !!(aiPrefs.think && !el.aiThink.disabled));
  el.aiThink.title = thinkable(eff) ? 'Think harder' : 'This model has no adjustable thinking mode';
  el.aiQuiz.setAttribute('aria-pressed', !!aiCur.quiz);
  el.aiMic.hidden = !(window.SpeechRecognition || window.webkitSpeechRecognition); el.aiWeb.hidden = el.aiThink.hidden = true;
  aiModelMenu.paint();
}
function paintBusy() {
  el.aiSend.classList.toggle('busy', aiBusy); el.aiSend.setAttribute('aria-label', aiBusy ? 'Stop' : 'Send');
  el.aiSend.querySelector('use').setAttribute('href', aiBusy ? '#s-stop' : '#s-up');
}
function showRate(h) {
  const rem = h.get('x-ratelimit-remaining-requests'), lim = h.get('x-ratelimit-limit-requests');
  el.aiRate.hidden = !(rem && lim); if (rem && lim) { el.aiRate.textContent = rem + '/' + lim; el.aiRate.title = 'Requests left today on this key'; }
}
function autosize() { const t = el.aiInput; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 200) + 'px'; }
function paintAtts() {
  el.aiAtts.hidden = !atts.length;
  el.aiAtts.replaceChildren(...atts.map(a => {
    const d = mk('div', 'att'), n = mk('span'), x = mk('button');
    if (a.kind === 'img') { const im = mk('img'); im.src = a.data; im.alt = ''; d.append(im); }
    n.textContent = a.name; x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + a.name); x.append(svg('s-x'));
    x.addEventListener('click', () => { atts = atts.filter(k => k !== a); paintAtts(); }); d.append(n, x); return d;
  }));
}
/* shrink a picture so it is small enough to send: at most 1280 pixels on the long side, as a JPEG */
async function imageData(f, max = 1280) {
  const bmp = await createImageBitmap(f), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
  return c.toDataURL('image/jpeg', .82);
}
const isTextFile = f => /^text\/|json|xml|javascript|yaml/.test(f.type) || /\.(txt|md|csv|json|js|ts|py|html|css|java|c|cpp|cs|go|rs|xml|ya?ml|log)$/i.test(f.name);
function addFiles(files) {
  [...files].forEach(f => {
    if (atts.length >= 6) { toast('You can attach up to 6 files.'); return; }
    if (f.type.startsWith('image/')) {
      if (!aiModels.some(m => isVision(m.id))) { toast('None of the available models can read images right now. Attach a text file instead.'); return; }
      imageData(f).then(d => { atts.push({ kind: 'img', name: f.name || 'image', data: d }); paintAtts(); }).catch(() => toast('That image couldn’t be read.'));
    }
    else if (isTextFile(f) && f.size <= 150000) f.text().then(t => { atts.push({ kind: 'text', name: f.name, text: t }); paintAtts(); });
    else toast(f.name + ' isn’t supported (images, or text files up to 150 KB).');
  });
}

/* sending */
function buildMessages(chat, model) {
  const mode = AI_MODES.find(m => m[0] === chat.mode) || AI_MODES[0], vision = isVision(model);
  const sys = mode[3] + (chat.quiz ? QUIZ_PROMPT : '') + ' Today is ' + new Date().toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + '.';
  const msgs = chat.msgs.filter(m => !m.pending && m.content).slice(-30).map(m =>
    m.role === 'user' && vision && m.imgs && m.imgs.length
      ? { role: 'user', content: [{ type: 'text', text: m.content }, ...m.imgs.map(u => ({ type: 'image_url', image_url: { url: u } }))] }
      : { role: m.role, content: m.content });
  return [{ role: 'system', content: sys }, ...msgs];
}
async function apiError(r) {
  let msg = '', code = '';
  try { const j = await r.json(); msg = (j.error && j.error.message) || ''; code = (j.error && (j.error.code || j.error.type)) || ''; } catch { /* no body */ }
  return Object.assign(new Error(msg || 'Request failed (' + r.status + ')'), { status: r.status, code, retry: r.headers.get('retry-after') });
}
function friendly(e, model) {
  const name = model ? prettyModel(model) : 'This model';
  if (e.code === 'daily_limit' || e.code === 'site_limit' || e.code === 'visitor_limit') return e.message;
  if (e.status === 429) return name + ' is busy right now. Wait a moment or pick another model.';
  if (e.status === 403 || e.status === 404 || /decommission|not found|terms/i.test(e.message)) return name + ' isn’t available on this key right now. ' + e.message;
  if (e.name === 'TypeError') return 'Couldn’t reach the AI servers. Check your connection and try again.';
  return e.message;
}
async function readStream(r, onDelta, onReason, onUsage) {
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) return;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const d = line.slice(5).trim(); if (d === '[DONE]') return;
      try {
        const j = JSON.parse(d), dl = j.choices && j.choices[0] && j.choices[0].delta, u = j.usage || (j.x_groq && j.x_groq.usage);
        if (dl) { if (dl.content) onDelta(dl.content); if (dl.reasoning) onReason(dl.reasoning); }
        if (u) onUsage(u);
      } catch { /* partial line */ }
    }
  }
}
/* running a model */
const errText = d => d && (typeof d.error === 'string' ? d.error : d.error && d.error.message) || d && d.message || '';
function replyText(d) {
  const c = d.reply ?? d.response ?? (d.result && (d.result.response ?? d.result.reply ?? d.result.text)) ?? (d.choices && d.choices[0] && (d.choices[0].message ? d.choices[0].message.content : d.choices[0].text)) ?? d.output_text ?? d.text ?? '';
  return typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => x.text || '').join('') : String(c || '');
}
async function workerJson(r) {
  let d = null; try { d = await r.json(); } catch { /* not json */ }
  if (!r.ok || (d && d.success === false)) throw Object.assign(new Error(errText(d) || 'Request failed (' + r.status + ')'), { status: r.status });
  return d || {};
}
function reveal(text, add, sig) {
  return new Promise(res => {
    let i = 0;
    const step = () => { if (sig.aborted) { res(); return; } const n = Math.max(4, Math.ceil((text.length - i) / 14)); add(text.slice(i, i + n)); i += n; if (i < text.length) setTimeout(step, 18); else res(); };
    step();
  });
}
/* Hosted models: the request goes to this server, which passes it on to the Worker (the Workers' addresses never reach the browser) */
async function hostedRun(M, messages, add, sig, am) {
  const r = await fetch('/api/ai/w/' + M.provider + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: M.raw, messages }), signal: sig });
  if (!r.ok) throw await apiError(r);
  if (!r.body || !/event-stream/i.test(r.headers.get('content-type') || '')) { await reveal(replyText(await workerJson(r)), add, sig); return; }
  await readStream(r, add, d => { am.reasoning = (am.reasoning || '') + d; patchLater(); }, u => { am.usage = u; });
}
let tfRt = null, localPipe = null, localKey = '';
async function tfRuntime() {
  if (!tfRt) { tfRt = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2'); tfRt.env.allowLocalModels = false; tfRt.env.useBrowserCache = true; }
  return tfRt;
}
async function localLoad(M, onProgress) {
  if (localPipe && localKey === M.hf) return localPipe;
  const rt = await tfRuntime(), files = {};
  const cb = p => { if (p && p.file) { files[p.file] = { l: p.loaded || 0, t: p.total || 0 }; const v = Object.values(files), t = v.reduce((a, x) => a + x.t, 0); if (t) onProgress(Math.round(v.reduce((a, x) => a + x.l, 0) / t * 100)); } };
  const opts = { dtype: 'q4', device: navigator.gpu ? 'webgpu' : 'wasm', progress_callback: cb };
  try { localPipe = await rt.pipeline('text-generation', M.hf, opts); }
  catch (e) { if (opts.device !== 'webgpu') throw e; opts.device = 'wasm'; localPipe = await rt.pipeline('text-generation', M.hf, opts); }
  localKey = M.hf; localInstalled.add(M.hf); store.set('district.ai.local', [...localInstalled]);
  return localPipe;
}
async function localRun(M, messages, add, sig, am) {
  const rt = await tfRuntime();
  am.status = 'Preparing ' + M.name + '…'; patchLater();
  const pipe = await localLoad(M, pct => { am.status = 'Downloading ' + M.name + ' · ' + pct + '%'; patchLater(); });
  am.status = ''; if (sig.aborted) return;
  const stop = new rt.InterruptableStoppingCriteria(); sig.addEventListener('abort', () => stop.interrupt());
  const streamer = new rt.TextStreamer(pipe.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: add });
  await pipe(messages, { max_new_tokens: 1024, do_sample: true, temperature: 0.7, streamer, stopping_criteria: stop, return_full_text: false });
}
async function localRemove(M) {
  try { const c = await caches.open('transformers-cache'); for (const r of await c.keys()) if (r.url.includes(M.hf)) await c.delete(r); } catch { /* cache unavailable */ }
  if (localKey === M.hf) { localPipe = null; localKey = ''; }
  localInstalled.delete(M.hf); store.set('district.ai.local', [...localInstalled]);
}
async function aiRun(chat, back = 2) {
  const model = aiModelId(chat), M = aiModels.find(m => m.id === model);
  if (!M) { toast('No AI models are available right now.'); return; }
  const am = { role: 'assistant', content: '', pending: true, model };
  chat.msgs.push(am); aiBusy = true; aiAbort = new AbortController(); aiLive = am; aiLiveChat = chat; stick = true;
  if (aiCur === chat) { renderMsgs(chat.msgs.length - back); toBottom(true); } paintBusy();
  const t0 = performance.now(), sig = aiAbort.signal;
  const msgs = buildMessages(chat, model).map(({ role, content }) => ({ role, content: typeof content === 'string' || isVision(model) ? content : content.map(x => x.text || '').join('\n') }));
  const add = d => { am.content += d; patchLater(); };
  try {
    if (M.provider === 'local') await localRun(M, msgs, add, sig, am);
    else if (/^cus-/.test(M.provider)) await customRun(M, msgs, add, sig, am);
    else await hostedRun(M, msgs, add, sig, am);
    if (!am.content.trim() && !sig.aborted) am.content = '(The model returned an empty reply.)';
    if (sig.aborted) am.stopped = true;
  } catch (e) {
    if (e.name === 'AbortError' || sig.aborted) am.stopped = true; else am.error = friendly(e, model);
  } finally {
    am.status = ''; am.pending = false; am.ms = performance.now() - t0; aiBusy = false; aiAbort = null; aiLive = null; chat.t = Date.now();
    if (AI_WORKERS[M.provider]) aiUsageLoad();
    saveChats(); if (aiCur === chat) { renderMsgs(); toBottom(); } renderList(); paintBusy(); paintTools();
  }
}
async function aiSend(text) {
  if (aiBusy) return;
  const chat = aiCur; text = text.trim();
  if (!text && !atts.length) return;
  const files = atts.filter(a => a.kind === 'text'), imgs = atts.filter(a => a.kind === 'img').map(a => a.data);
  let model = aiPrefs.web && webModel() ? webModel().id : aiModelId(chat);
  if (imgs.length && !isVision(model)) {
    const v = aiModels.find(m => isVision(m.id));
    if (v) { chat.model = aiPrefs.model = v.id; saveAiPrefs(); aiPrefs.web = false; toast('Switched to ' + v.name + ' to read your image.'); paintTools(); }
    else toast('None of the available models can read images, so the image was left out.');
  }
  let content = text; files.forEach(f => { content += '\n\n[File: ' + f.name + ']\n```\n' + f.text + '\n```'; });
  chat.msgs.push({ role: 'user', content: content.trim() || '(See the attached image.)', shown: text, files: files.map(f => f.name), imgs, imgN: imgs.length });
  if (chat.title === 'New chat') chat.title = (text || files[0]?.name || 'Image chat').slice(0, 48);
  if (!chats.includes(chat)) { chats.unshift(chat); aiNewId = chat.id; }
  chat.t = Date.now(); atts = []; paintAtts(); el.aiInput.value = ''; autosize(); el.aiTitle.textContent = chat.title;
  saveChats(); renderList(); await aiRun(chat);
}
function aiRegen() {
  if (aiBusy) return;
  const ms = aiCur.msgs; while (ms.length && ms[ms.length - 1].role === 'assistant') ms.pop();
  if (ms.length) aiRun(aiCur, 1);
}

/* voice in and read aloud use the browser */
const micToggle = () => voiceListen(el.aiInput, el.aiMic, { append: true, submit: false, onText: autosize });
const paintSpeak = () => $$('.foot [data-act=speak]').forEach(b => b.setAttribute('aria-pressed', !!speaking));
function stopSpeak() { if (window.speechSynthesis) speechSynthesis.cancel(); speaking = 0; paintSpeak(); }
function speak(text) {
  if (speaking) { stopSpeak(); return; }
  const t = text.replace(/```[\s\S]*?```/g, ' ').replace(/[*_#>`|]/g, '').replace(/\s+/g, ' ').trim();
  if (!t || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(t.slice(0, 4000)); u.onend = u.onerror = () => { speaking = 0; paintSpeak(); };
  speaking = 1; paintSpeak(); speechSynthesis.speak(u);
}
function copyText(t, done) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(done, () => toast('Couldn’t copy. Select the text and copy it instead.')); }

/* wiring */
function aiShow() {
  if (!aiReady) aiInit();
  if (!aiWas) aiUsageLoad();
  if (!aiWas && finePointer()) setTimeout(() => el.aiInput.focus(), 60);
}
function aiInit() {
  aiReady = true;
  aiModeMenu = aiMenu(el.aiModeWrap, {
    title: 'Study mode', items: () => AI_MODES.map(([id, label, sub]) => ({ id, label, sub })), cur: () => aiCur ? aiCur.mode : 'normal',
    btn: sel => { const s = mk('span', 'ai-lbl'); s.textContent = sel ? sel[1] || sel.label : 'Normal'; return [svg('s-gradcap'), s]; },
    badge: () => document.createTextNode(''), pick: id => { aiCur.mode = aiPrefs.mode = id; saveAiPrefs(); aiModeMenu.paint(); }
  });
  aiModelMenu = aiModelPicker(el.aiModelWrap);
  el.aiSugs.replaceChildren(...AI_SUGS.map(([ic, t, web]) => {
    const b = mk('button', 'ai-sug'), sp2 = mk('span'); b.type = 'button'; sp2.textContent = t; b.append(svg(ic), sp2);
    b.addEventListener('click', () => { if (web && webModel()) { aiPrefs.web = true; saveAiPrefs(); paintTools(); } aiSend(t); });
    return b;
  }));
  el.aiPage.classList.toggle('sb-closed', aiPrefs.side === false);
  el.aiToggle.setAttribute('aria-expanded', aiPrefs.side !== false);
  el.aiToggle.addEventListener('click', () => {
    if (el.aiPage.offsetWidth <= 900) { const o = !el.aiPage.classList.contains('sb-open'); el.aiPage.classList.toggle('sb-open', o); el.aiToggle.setAttribute('aria-expanded', o); return; }
    const closed = el.aiPage.classList.toggle('sb-closed'); el.aiToggle.setAttribute('aria-expanded', !closed); aiPrefs.side = !closed; saveAiPrefs();
  });
  el.aiNew.addEventListener('click', () => { newChat(); el.aiInput.focus(); });
  el.aiFind.addEventListener('click', () => { el.aiFilterWrap.hidden = !el.aiFilterWrap.hidden; if (!el.aiFilterWrap.hidden) el.aiFilter.focus(); else { el.aiFilter.value = ''; renderList(); } });
  el.aiFilter.addEventListener('input', renderList);
  el.aiForm.addEventListener('submit', e => { e.preventDefault(); if (aiBusy) { if (aiAbort) aiAbort.abort(); return; } aiSend(el.aiInput.value); });
  el.aiInput.addEventListener('input', autosize);
  el.aiInput.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing) return; if (prefs.aiEnter ? !e.shiftKey : (e.ctrlKey || e.metaKey)) { e.preventDefault(); el.aiForm.requestSubmit(); } });
  el.aiInput.addEventListener('paste', e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addFiles(f); } });
  el.aiAttachBtn.addEventListener('click', () => el.aiFile.click());
  el.aiFile.addEventListener('change', () => { addFiles(el.aiFile.files); el.aiFile.value = ''; });
  el.aiWeb.addEventListener('click', () => { aiPrefs.web = !aiPrefs.web; saveAiPrefs(); paintTools(); });
  el.aiThink.addEventListener('click', () => { aiPrefs.think = !aiPrefs.think; saveAiPrefs(); paintTools(); });
  el.aiQuiz.addEventListener('click', () => { aiCur.quiz = !aiCur.quiz; paintTools(); });
  el.aiMic.addEventListener('click', micToggle);
  el.aiDown.addEventListener('click', () => { stick = true; toBottom(true); el.aiDown.classList.remove('show'); });
  el.aiScroll.addEventListener('scroll', () => { stick = nearBottom(); el.aiDown.classList.toggle('show', !stick && aiCur.msgs.length > 0); });
  el.aiMsgs.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-copy')) { const t = b.closest('.code').querySelector('pre').textContent; copyText(t, () => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); }); return; }
    const m = aiCur.msgs[+b.closest('.cm').dataset.i]; if (!m) return;
    if (b.dataset.act === 'copy') copyText(splitThink(m.content).answer.trim(), () => toast('Copied.'));
    else if (b.dataset.act === 'speak') speak(splitThink(m.content).answer);
    else if (b.dataset.act === 'regen') aiRegen();
  });
  el.aiSub.textContent = 'Pick a model and ask anything.';
  el.aiStatus.addEventListener('click', () => { loadModels(); aiUsageLoad(); });
  /* other people use the shared AI too, so the count is read again while the page is open */
  setInterval(() => { if (aiUsageSeen()) aiUsageLoad(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (aiUsageSeen()) aiUsageLoad(); });
  newChat(); loadModels();
}

