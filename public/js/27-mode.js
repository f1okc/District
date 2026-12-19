/* Light or dark mode (experimental): the menu entry. The colours themselves are in css/style.css (html[data-mode=light]) and applyPrefs() sets the mode. */
let modeBtn = null;
function paintMode() {
  if (!modeBtn) return;
  const light = prefs.lightMode === 'light'; luSym('sun'); luSym('moon');
  modeBtn.replaceChildren(svg(light ? 'i-moon' : 'i-sun'), light ? 'Dark mode' : 'Light mode (experimental)');
}
(function () {
  const m = el.appMenu, before = m && m.querySelector('[data-act=settings]'); if (!before) return;
  modeBtn = document.createElement('button'); modeBtn.type = 'button'; modeBtn.setAttribute('role', 'menuitem'); modeBtn.dataset.act = 'mode';
  before.before(modeBtn); paintMode();
})();
