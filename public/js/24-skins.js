/* Browser skins: full layouts for the browser itself (see css/skins.css). The picker lives in Settings > Skins. */
const SKINS = [
  ['district', 'District', 'The original. Tabs along the top and shortcuts down the side.'],
  ['classic', 'Classic', 'Small tabs that join the toolbar, with a slimmer side rail.'],
  ['vertical', 'Vertical tabs', 'Your tabs stand in a column on the left and the toolbar runs across the top.'],
  ['island', 'Islands', 'Every part floats as its own rounded card.'],
  ['dock', 'Dock', 'The shortcuts move into a bar at the bottom.'],
  ['retro', 'Retro', 'Square corners, heavy lines and a typewriter font.'],
  ['focus', 'Focus', 'Just the page and a slim bar. The side rail and extra buttons go away.']
];
const skinOk = id => SKINS.some(s => s[0] === id);
function skinPreview(id) {
  const w = mk('div', 'sk-w'), strip = mk('div', 'sk-strip'), top = mk('div', 'sk-top'), body = mk('div', 'sk-body'), side = mk('div', 'sk-side'), view = mk('div', 'sk-view');
  w.dataset.s = id; w.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) { const t = mk('i'); if (i === 0) t.className = 'on'; strip.append(t); }
  top.append(mk('i'), mk('i'), mk('i'), Object.assign(mk('i'), { className: 'o' }), mk('i'));
  for (let i = 0; i < 4; i++) side.append(mk('i'));
  view.append(mk('i')); body.append(side, view); w.append(strip, top, body); return w;
}
function skinCards() {
  luSym('check');
  const wrap = mk('div', 'sg-card'), grid = mk('div', 'skg'); grid.setAttribute('role', 'radiogroup'); grid.setAttribute('aria-label', 'Browser skin');
  const cards = SKINS.map(([id, name, desc]) => {
    const b = mk('button', 'skc'), t = mk('div'), n = mk('b'), d = mk('small'), on = mk('span', 'sk-on');
    b.type = 'button'; b.dataset.v = id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name + '. ' + desc);
    n.textContent = name; d.textContent = desc; t.append(n, d); on.append(svg('i-check')); on.setAttribute('aria-hidden', 'true');
    b.append(skinPreview(id), t, on);
    b.addEventListener('click', () => { setv('skin', id); });
    return b;
  });
  grid.append(...cards); wrap.append(grid); wrap.dataset.s = 'skin skins layout browser look vertical tabs dock islands retro focus classic';
  ctls.skin = v => { const cur = skinOk(v) ? v : 'district'; cards.forEach(c => c.setAttribute('aria-checked', c.dataset.v === cur)); };
  return wrap;
}
