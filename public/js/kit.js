/* Shared building blocks, so every page uses the same controls:
   pick()    a custom dropdown (never a native <select>)
   seg()     a row of choices for short lists
   chk()     a custom checkbox
   upload()  a custom file chooser with a drop box
   ask()     a custom dialog that replaces confirm() and prompt()
   toast()   small notices that slide in under the toolbar */

/* ---------- dropdown ---------- */
/* pick([[value, label], ...], value, onPick, 'what it chooses', 'extra classes') -> element. Use .set(v) and .value. */
function pick(options, value, onPick, aria, cls) {
  const w = dropdown({ t: aria || 'Choose', o: options, cls: 'dd-full' + (cls ? ' ' + cls : ''), onPick: v => { w.value = v; if (onPick) onPick(v); } });
  w.value = value; w.paint(value);
  w.set = v => { w.value = v; w.paint(v); };
  return w;
}

/* ---------- segmented choice (short lists) ---------- */
function seg(options, value, onPick, aria) {
  const w = mk('div', 'seg'), bs = options.map(([v, l]) => {
    const b = mk('button', 'seg-b'); b.type = 'button'; b.dataset.v = v; b.textContent = l; b.setAttribute('role', 'radio'); return b;
  });
  w.setAttribute('role', 'radiogroup'); if (aria) w.setAttribute('aria-label', aria); w.append(...bs);
  const paint = v => { w.value = v; bs.forEach(b => { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); };
  w.addEventListener('click', e => { const b = e.target.closest('.seg-b'); if (!b) return; paint(b.dataset.v); if (onPick) onPick(b.dataset.v); });
  w.addEventListener('keydown', e => {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return; e.preventDefault();
    const i = bs.findIndex(b => b.getAttribute('aria-checked') === 'true'), n = bs[(i + (/Right|Down/.test(e.key) ? 1 : -1) + bs.length) % bs.length];
    n.click(); n.focus();
  });
  w.set = paint; paint(value); return w;
}

/* ---------- checkbox ---------- */
function chk(text, checked, onChange) {
  const l = mk('label', 'chk-row'), i = mk('input'), b = mk('span', 'box'), t = mk('span', 'chk-t');
  i.type = 'checkbox'; i.checked = !!checked; b.append(svg('s-check')); b.setAttribute('aria-hidden', 'true'); t.textContent = text;
  i.addEventListener('change', () => { if (onChange) onChange(i.checked); });
  l.append(i, b, t); l.input = i; return l;
}

/* ---------- upload ---------- */
/* upload({ title, hint, accept, multiple, button, icon, compact, onFiles }) -> a drop box with a button. */
function upload(o) {
  luSym('upload');
  const z = mk('div', 'up' + (o.compact ? ' compact' : '')), ic = mk('span', 'up-i'), tx = mk('div', 'up-t'), b = mk('b'), s = mk('small'), f = mk('input'), go = mk('button', 'btn');
  f.type = 'file'; f.hidden = true; if (o.accept) f.accept = o.accept; if (o.multiple) f.multiple = true; f.tabIndex = -1;
  ic.append(svg(o.icon || 'i-upload')); b.textContent = o.title || 'Drop a file here'; s.textContent = o.hint || ''; if (o.hint) tx.append(b, s); else tx.append(b);
  go.type = 'button'; go.textContent = o.button || 'Choose a file'; go.addEventListener('click', () => f.click());
  const take = list => { const a = [...list]; if (a.length) o.onFiles(o.multiple ? a : a.slice(0, 1)); };
  f.addEventListener('change', () => { const l = [...f.files]; f.value = ''; take(l); });
  ['dragenter', 'dragover'].forEach(n => z.addEventListener(n, e => { e.preventDefault(); z.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(n => z.addEventListener(n, e => { e.preventDefault(); z.classList.remove('over'); }));
  z.addEventListener('drop', e => take((e.dataTransfer && e.dataTransfer.files) || []));
  z.append(ic, tx, go, f); z.open = () => f.click(); return z;
}

/* ---------- dialog ---------- */
/* ask({ title, text, ok, cancel, danger, input: { label, placeholder, value } }) -> Promise: true/false, or the typed text / null. */
let dlgQueue = Promise.resolve();
function ask(o, text, okLabel) {
  if (typeof o === 'string') o = { title: o, text, ok: okLabel, danger: true };
  const run = () => new Promise(done => {
    const prev = document.activeElement, back = mk('div', 'dlg'), card = mk('div', 'dlg-card'), h = mk('h3'), acts = mk('div', 'dlg-act');
    const ok = mk('button', o.danger ? 'cta danger' : 'cta'), no = mk('button', 'btn'); let inp = null;
    back.setAttribute('role', 'presentation'); card.setAttribute('role', o.danger ? 'alertdialog' : 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', o.title || 'Confirm');
    h.textContent = o.title || 'Are you sure?'; card.append(h);
    if (o.text) { const p = mk('p'); p.textContent = o.text; card.append(p); }
    if (o.input) {
      const l = mk('label', 'dlg-in'), s = mk('span'); inp = mk('input', 'txt'); s.textContent = o.input.label || ''; inp.type = 'text'; inp.value = o.input.value || ''; inp.placeholder = o.input.placeholder || ''; inp.spellcheck = false; inp.autocomplete = 'off';
      if (o.input.label) l.append(s); l.append(inp); card.append(l);
    }
    ok.type = no.type = 'button'; ok.textContent = o.ok || 'OK'; no.textContent = o.cancel || 'Cancel'; if (o.cancel !== false) acts.append(no); acts.append(ok); card.append(acts); back.append(card);
    const end = v => { back.classList.remove('on'); document.removeEventListener('keydown', key, true); setTimeout(() => back.remove(), 180); try { if (prev && prev.focus) prev.focus(); } catch { /* ignore */ } done(v); };
    const yes = () => end(inp ? inp.value : true), nope = () => end(inp ? null : false);
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); nope(); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); yes(); }
      else if (e.key === 'Tab') { const f = [...card.querySelectorAll('input,button')]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
    }
    ok.addEventListener('click', yes); no.addEventListener('click', nope); back.addEventListener('pointerdown', e => { if (e.target === back) nope(); });
    document.addEventListener('keydown', key, true); document.body.append(back); requestAnimationFrame(() => { back.classList.add('on'); (inp || ok).focus(); if (inp) inp.select(); });
  });
  dlgQueue = dlgQueue.then(run, run); return dlgQueue;
}

/* ---------- toasts ---------- */
const TOAST_ERR = /\b(couldn.?t|can.?t|cannot|failed|didn.?t|doesn.?t|isn.?t|won.?t|error|wrong|too (big|long|large)|invalid|not (a|an|found|supported|allowed|available)|unable|missing|blocked)\b/i;
const TOAST_OK = /\b(added|saved|removed|copied|installed|cleared|reset|imported|exported|done|turned (on|off)|updated|ready|enabled|disabled|started|restored|deleted|opened|renamed|created|set)\b/i;
const TOAST_ICON = { ok: 's-check', err: 'i-circle-alert', info: 'i-info', ach: 'i-trophy' };
let toastShown = [];
function toast(text, kind) {
  text = String(text == null ? '' : text).trim(); if (!text) return;
  const host = el.toasts; if (!host) return;
  ['circle-alert', 'info', 'trophy'].forEach(luSym);
  kind = kind || (TOAST_ERR.test(text) ? 'err' : TOAST_OK.test(text) ? 'ok' : 'info');
  const life = Math.min(8000, 2600 + text.length * 45);
  const same = toastShown.find(t => t.text === text);
  if (same) { same.restart(); return; }
  const n = mk('div', 'tt tt-' + kind), ic = mk('span', 'tt-ic'), tx = mk('span', 'tt-tx'), x = mk('button', 'tt-x'), bar = mk('span', 'tt-bar');
  n.setAttribute('role', kind === 'err' ? 'alert' : 'status'); ic.append(svg(TOAST_ICON[kind])); ic.setAttribute('aria-hidden', 'true'); tx.textContent = text;
  x.type = 'button'; x.setAttribute('aria-label', 'Dismiss'); x.append(svg('s-x')); n.append(ic, tx, x, bar);
  const t = { text, node: n }; let timer = 0, left = life, started = 0;
  const kill = () => { clearTimeout(timer); toastShown = toastShown.filter(s => s !== t); n.classList.remove('on'); n.classList.add('out'); setTimeout(() => n.remove(), 220); };
  const run = ms => { clearTimeout(timer); started = Date.now(); left = ms; bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = 'ttbar ' + ms + 'ms linear forwards'; bar.style.animationPlayState = 'running'; timer = setTimeout(kill, ms); };
  t.restart = () => { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); run(life); };
  n.addEventListener('mouseenter', () => { clearTimeout(timer); left -= Date.now() - started; bar.style.animationPlayState = 'paused'; });
  n.addEventListener('mouseleave', () => { started = Date.now(); bar.style.animationPlayState = 'running'; timer = setTimeout(kill, Math.max(600, left)); });
  x.addEventListener('click', kill);
  const r = el.panes ? el.panes.getBoundingClientRect() : null; if (r) { host.style.left = r.left + 'px'; host.style.width = r.width + 'px'; host.style.top = (r.top + 12) + 'px'; }
  host.prepend(n); toastShown.unshift(t);
  while (toastShown.length > 3) { const o = toastShown.pop(); o.node.remove(); }
  requestAnimationFrame(() => n.classList.add('on')); run(life);
}

/* ---------- voice input ----------
   A microphone button that fills a search bar (or the AI chat box) with what you say.
   It uses the browser's own speech recognition. In Chrome that sends the sound to Google's speech service,
   so it does not go through District's tunnel. The button is hidden where the browser has no speech recognition. */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
if (!SpeechRec) document.body.classList.add('no-sr');
let voiceLive = null;   // the listening session that is running right now, if any
const VOICE_ERR = {
  'not-allowed': 'Microphone access is blocked. Allow it for this site in your browser, then try again.',
  'service-not-allowed': 'Your browser won’t let this site use speech recognition.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'I didn’t hear anything. Press the microphone and try again.',
  'network': 'The speech service couldn’t be reached. Check your connection and try again.',
  'language-not-supported': 'Your browser can’t recognize this language.'
};
function voiceStop() { if (voiceLive) { try { voiceLive.r.stop(); } catch { /* already over */ } } }
/* Starts listening into `input`, or stops if this button is already listening.
   o.append: add to what is there (the AI chat) instead of replacing it (search bars). o.submit: press Enter once you stop talking. o.onText: called after the text changes. */
function voiceListen(input, btn, o = {}) {
  if (!SpeechRec) { toast('Voice input isn’t supported in this browser.', 'err'); return; }
  const again = voiceLive && voiceLive.btn === btn; voiceStop(); if (again) return;
  if (!store.get('district.voiceNote', false)) { store.set('district.voiceNote', true); toast('Your browser’s speech service hears what you say. Speak now.', 'info'); }
  let r; try { r = new SpeechRec(); } catch { toast('Voice input couldn’t start.', 'err'); return; }
  const st = { r, btn }, keep = o.append ? input.value : '', glue = keep && !/\s$/.test(keep) ? ' ' : '';
  let said = '', final = false, failed = false;
  r.interimResults = true; r.continuous = false; r.maxAlternatives = 1; r.lang = navigator.language || 'en-US';
  r.onstart = () => { voiceLive = st; btn.classList.add('rec'); btn.setAttribute('aria-pressed', 'true'); btn.title = 'Stop listening'; };
  r.onresult = e => {
    said = ''; for (const x of e.results) said += x[0].transcript;
    final = e.results[e.results.length - 1].isFinal;
    input.value = (keep + glue + said).trimStart(); input.dispatchEvent(new Event('input', { bubbles: true })); if (o.onText) o.onText();
    if (said.trim()) Ach.flag('voice');
  };
  r.onerror = e => { if (e.error === 'aborted') return; failed = true; toast(VOICE_ERR[e.error] || 'Voice input stopped.', 'err'); };
  r.onend = () => {
    if (voiceLive === st) voiceLive = null;
    btn.classList.remove('rec'); btn.setAttribute('aria-pressed', 'false'); btn.title = btn.dataset.title || 'Voice input';
    if (!failed && said.trim() && o.submit) { const f = input.form; if (f && f.requestSubmit) f.requestSubmit(); else input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })); }
    else if (!o.submit) input.focus();
  };
  try { r.start(); } catch { toast('Voice input couldn’t start. Try again in a moment.', 'err'); }
}
/* A microphone button for a search bar, placed right after `input` (or after o.after). Returns the button. */
function voiceAttach(input, o = {}) {
  if (!input || input.dataset.voice) return null;
  const b = mk('button', 'icon-btn vbtn'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', o.label || 'Voice search');
  b.dataset.title = b.title = o.label || 'Voice search'; b.append(svg('s-mic'));
  b.addEventListener('click', () => voiceListen(input, b, { submit: o.submit !== false, append: !!o.append, onText: o.onText }));
  input.dataset.voice = '1'; (o.after || input).after(b); return b;
}
