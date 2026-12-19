/* The + button on the home search bar: add pictures, and pick the AI model.
   A search engine can't take a picture from District, so a question with a picture goes to District's own AI,
   using a model that can read images. Without a picture, the search bar works exactly as before. */
let plusImgs = [];
const plusVision = () => aiModels.filter(m => isVision(m.id));
const plusModelName = () => { const m = aiModels.find(x => x.id === aiModelId(aiCur || { model: aiPrefs.model })); return m ? m.name : ''; };

function plusClear() { plusImgs = []; plusPaint(); }
function plusPaint() {
  const box = el.plusAtt; box.hidden = !plusImgs.length; el.qPlus.classList.toggle('has', !!plusImgs.length);
  if (!plusImgs.length) { box.replaceChildren(); return; }
  const chips = plusImgs.map((a, i) => {
    const c = mk('span', 'pa'), im = mk('img'), x = mk('button');
    im.src = a.data; im.alt = ''; x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + a.name); x.append(svg('s-x'));
    x.addEventListener('click', () => { plusImgs.splice(i, 1); plusPaint(); });
    c.append(im, x); return c;
  });
  const t = mk('span', 'pa-t'); const vm = plusVision(), cur_ = aiModels.find(m => m.id === aiModelId({ model: aiPrefs.model }));
  const use = cur_ && isVision(cur_.id) ? cur_ : vm[0];
  t.textContent = use ? 'Your question goes to District AI (' + use.name + ')' : 'Your question goes to District AI';
  box.replaceChildren(...chips, t);
}
async function plusAdd(files) {
  for (const f of files) {
    if (plusImgs.length >= 4) { toast('You can attach up to 4 images.'); break; }
    if (!/^image\//.test(f.type)) { toast(f.name + ' isn’t an image.'); continue; }
    try { plusImgs.push({ name: f.name || 'image', data: await imageData(f) }); } catch { toast('That image couldn’t be read.'); }
  }
  plusPaint(); if (plusImgs.length) el.q.focus({ preventScroll: true });
}
/* models can take a moment to load; wait for them, but not forever */
async function plusModels(ms = 9000) {
  if (!aiReady) aiInit();
  const t0 = Date.now(); while (!aiModels.some(m => !m.local) && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 200));
  return aiModels;
}
async function plusSend(text) {
  const imgs = plusImgs.slice(); plusClear();
  el.q.value = ''; el.clear.hidden = true; if (cur) cur.draft = ''; hideSugg(); showMsg('');
  openInternal(AI_URL);
  await plusModels();
  if (!plusVision().length) { toast('None of the available models can read images right now, so the image was left out.'); }
  newChat();
  atts = imgs.map(a => ({ kind: 'img', name: a.name, data: a.data })); paintAtts();
  Ach.flag('attachImg');
  await aiSend(text.trim() || 'What is in this image?');
}

/* the menu */
function plusClose() { el.plusPop.hidden = true; el.qPlus.setAttribute('aria-expanded', 'false'); }
function plusMenu(view) {
  const pop = el.plusPop, items = [];
  const item = (ic, title, sub, fn, dis) => { const b = mk('button', 'pp-i'), t = mk('span', 'pp-t'), n = mk('b'), s = mk('small'); b.type = 'button'; b.setAttribute('role', 'menuitem'); n.textContent = title; s.textContent = sub || ''; t.append(n, s); b.append(svg(ic), t); if (dis) { b.disabled = true; } else b.addEventListener('click', fn); return b; };
  if (view === 'models') {
    const head = mk('div', 'pp-h'), back = mk('button', 'icon-btn'), h = mk('b'), list = mk('div', 'pp-list');
    back.type = 'button'; back.setAttribute('aria-label', 'Back'); back.append(svg('s-left')); back.addEventListener('click', () => plusMenu('main')); h.textContent = 'AI model'; head.append(back, h);
    const sel = aiModelId({ model: aiPrefs.model });
    const all = [...aiModels.filter(m => !m.local), ...aiModels.filter(m => m.local)].slice(0, 80);
    if (!all.length) { const p = mk('p', 'pp-n'); p.textContent = 'The AI models are still loading. Try again in a moment.'; list.append(p); }
    all.forEach(m => {
      const b = mk('button', 'pp-m'), n = mk('span'), tag = mk('small'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', m.id === sel);
      n.textContent = m.name; tag.textContent = isVision(m.id) ? 'Sees images' : m.local ? 'On device' : ''; b.append(n, tag, svg('s-check'));
      b.addEventListener('click', () => { aiPrefs.model = m.id; saveAiPrefs(); if (aiCur) aiCur.model = m.id; if (aiReady) paintTools(); plusPaint(); plusClose(); toast('AI model set to ' + m.name + '.'); Ach.flag('pickModel'); });
      list.append(b);
    });
    pop.replaceChildren(head, list); const on = list.querySelector('[aria-checked=true]'); if (on) on.scrollIntoView({ block: 'nearest' }); return;
  }
  const vis = plusVision(), ready = aiModels.length > 0;
  items.push(item('i-image-plus', 'Add image', ready ? (vis.length ? 'Ask District AI about a picture' : 'No available model can read images right now') : 'Loading the AI models…', () => { plusClose(); plusFile.click(); }, ready && !vis.length));
  items.push(item('i-cpu', 'AI model', plusModelName() || (ready ? 'Pick a model' : 'Loading…'), () => plusMenu('models')));
  const eng = ENGINES[cur ? cur.engine : defEngine], note = mk('p', 'pp-n');
  note.textContent = 'Images and the model choice work with District AI. ' + (eng ? eng.label + ' can’t take a picture from District, so a question with a picture is answered by District AI instead.' : '');
  pop.replaceChildren(...items, note);
}
const plusFile = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
document.body.append(plusFile);
plusFile.addEventListener('change', () => { const l = [...plusFile.files]; plusFile.value = ''; plusAdd(l); });
el.qPlus.addEventListener('click', async () => {
  if (!el.plusPop.hidden) { plusClose(); return; }
  luSym('image-plus'); luSym('cpu');
  plusMenu('main'); el.plusPop.hidden = false; el.qPlus.setAttribute('aria-expanded', 'true');
  if (!aiModels.length) { await plusModels(6000); if (!el.plusPop.hidden) plusMenu('main'); }
  const f = el.plusPop.querySelector('button:not(:disabled)'); if (f) f.focus();
});
document.addEventListener('pointerdown', e => { if (!el.plusPop.hidden && !e.target.closest('#plus-pop,#q-plus')) plusClose(); });
el.plusPop.addEventListener('keydown', e => {
  const items = [...el.plusPop.querySelectorAll('button:not(:disabled)')], i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); plusClose(); el.qPlus.focus(); }
});
/* drop or paste a picture onto the search bar */
el.bar.addEventListener('dragover', e => { if ([...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files')) e.preventDefault(); });
el.bar.addEventListener('drop', e => { const f = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); plusAdd(f); } });
el.q.addEventListener('paste', e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); plusAdd(f); } });
