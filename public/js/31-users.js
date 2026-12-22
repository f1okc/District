/* The marker under the app shortcuts: how many people use District, on every site together. A browser is counted once,
   the first time, and nothing about the person is sent with it. It stays hidden when there is no count to show. */
(() => {
  const FLAG = 'districtCounted';   // not "district.…", so Reset All Settings doesn't count this browser a second time
  const show = j => {
    const n = j && j.enabled ? Number(j.users) : 0;
    if (!(n > 0)) return;
    el.ucountN.textContent = n.toLocaleString();
    el.ucountT.textContent = (n === 1 ? 'user' : 'users') + ' across all District sites';
    el.ucount.hidden = false;
  };
  const counted = () => { try { return !!localStorage.getItem(FLAG); } catch { return true; } };   // no storage: never count
  const mark = on => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* storage unavailable */ } };
  async function load() {
    const isNew = !counted();
    if (isNew) mark(true);   // marked first, so a second tab opening now doesn't count it again
    try {
      const r = await fetch(isNew ? '/api/users/hello' : '/api/users', isNew ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' } : { cache: 'no-store' });
      const j = await r.json();
      if (isNew && !(j.enabled && j.counted)) mark(false);   // not counted yet: try again next time
      show(j);
    } catch { if (isNew) mark(false); }
  }
  load();
  setInterval(() => { if (!document.hidden && el.start.classList.contains('show')) load(); }, 5 * 60000);
})();
