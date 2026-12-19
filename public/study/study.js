/* Shared by the Campus Notes pages. Unlock: triple-click the page heading, or type the word "district" anywhere on the page. */
(function () {
  function enter() { try { sessionStorage.setItem('district.in', '1'); } catch (e) { /* storage blocked */ } location.replace('/'); }
  var clicks = 0, t = 0, h = document.querySelector('h1');
  if (h) h.addEventListener('click', function () { clearTimeout(t); clicks++; if (clicks >= 3) { enter(); return; } t = setTimeout(function () { clicks = 0; }, 600); });
  var typed = '';
  document.addEventListener('keydown', function (e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key.length === 1) { typed = (typed + e.key.toLowerCase()).slice(-8); if (typed.slice(-8) === 'district') enter(); }
  });
  var pages = [['elements', 'Periodic Table'], ['times-tables', 'Times Tables'], ['capitals', 'World Capitals'], ['vocab', 'Vocabulary'], ['cells', 'Cell Biology']];
  var nav = document.querySelector('.cn-nav'), here = location.pathname.replace(/^.*\//, '').replace(/\.html$/, '');
  if (nav) nav.innerHTML = pages.map(function (p) { return '<a href="/study/' + p[0] + '.html"' + (p[0] === here ? ' aria-current="page"' : '') + '>' + p[1] + '</a>'; }).join('');
  var ic = document.createElement('link'); ic.rel = 'icon'; ic.href = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%232f6f5e'/%3E%3Cpath d='M9 8h9a5 5 0 0 1 5 5v11H14a5 5 0 0 1-5-5z' fill='none' stroke='%23fff' stroke-width='2.2' stroke-linejoin='round'/%3E%3C/svg%3E";
  document.head.appendChild(ic);
})();
