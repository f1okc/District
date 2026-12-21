/*
  Performance mode.

  When it is on, District drops the small animations (page and menu fades, slides, shimmers) and slows a few of its own
  background timers, so a weak computer has less to draw. Loading spinners stay, because they tell you something is happening.

    Settings -> Customize -> Performance Mode:  Automatic, On, or Off.

  Automatic decides by looking at the computer, once, and remembers the answer for a week:
    - Data Saver is on, or
    - the browser reports 2 GB of memory or less, or only 1 or 2 processor cores, or
    - a short speed test (a fraction of a second, right after District opens) is much slower than a normal computer.
  Memory and core counts on their own don't switch it on for a 4 GB / 4-core machine: those handle District fine, and
  the animations are part of how it looks.

  It only changes how District's own screens move. It does not make the sites you open faster; those are limited by the
  site and by the tunnel.
*/
const Perf = (() => {
  const KEY = 'district.perf', NOTED = 'district.perf.noted', WEEK = 7 * 864e5;
  let verdict = null;
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && Date.now() - v.at < WEEK) verdict = v; } catch { /* no saved verdict */ }

  const mode = () => (typeof prefs !== 'undefined' && (prefs.perf === 'on' || prefs.perf === 'off') ? prefs.perf : 'auto');
  const on = () => { const m = mode(); return m === 'on' || (m === 'auto' && !!(verdict && verdict.slow)); };

  /* A small fixed piece of work: build, style and lay out a pile of boxes. Returns milliseconds (median of three). */
  const bench = () => {
    const runs = [];
    for (let r = 0; r < 3; r++) {
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:600px;contain:strict;visibility:hidden';
      const t0 = performance.now();
      for (let i = 0; i < 500; i++) { const d = document.createElement('div'); d.style.cssText = 'padding:' + (i % 7) + 'px;margin:' + (i % 5) + 'px;border:1px solid;border-radius:' + (i % 9) + 'px;box-shadow:0 ' + (i % 6) + 'px ' + (i % 11) + 'px #0003;width:' + (40 + i % 60) + 'px;display:inline-block'; d.textContent = 'District ' + i; box.append(d); }
      document.body.append(box); void box.offsetHeight; box.style.width = '420px'; void box.offsetHeight;
      runs.push(performance.now() - t0); box.remove();
    }
    runs.sort((a, b) => a - b); return runs[1];
  };

  /* Why this computer counts as slow, or '' when it doesn't. Takes the facts as an object so it can be tested on its own. */
  const decide = s => {
    if (s.saveData) return 'Data Saver is on';
    if (s.mem && s.mem <= 2) return 'this computer reports ' + s.mem + ' GB of memory';
    if (s.cores && s.cores <= 2) return 'this computer has ' + s.cores + ' processor core' + (s.cores === 1 ? '' : 's');
    if (s.bench && s.bench > SLOW_MS) return 'a quick speed test took ' + Math.round(s.bench) + ' ms';
    return '';
  };
  const SLOW_MS = 30;   // the test takes about 8 ms on an ordinary computer and scales with its speed, so 30 ms is a computer roughly 4 times slower

  const sync = () => { document.documentElement.classList.toggle('perf', on()); };
  /* when the answer arrives later, the page-level calm classes have to follow too: applyPrefs() sets all of it */
  const refresh = () => { if (typeof applyPrefs === 'function') applyPrefs(); else sync(); };

  let running = null;
  /* Looks at the computer (once a week, or when asked to) and keeps the answer. */
  const check = force => {
    if (!force && verdict) return Promise.resolve(verdict);
    if (running) return running;
    return (running = new Promise(ok => {
      const go = () => {
        if (document.hidden) { document.addEventListener('visibilitychange', go, { once: true }); return; }   // a hidden tab is slowed by the browser: wait until it is shown
        const nav = navigator, conn = nav.connection || {};
        const s = { saveData: !!conn.saveData || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-data: reduce)').matches), mem: nav.deviceMemory || 0, cores: nav.hardwareConcurrency || 0, bench: 0 };
        let why = decide(s);
        if (!why) { s.bench = bench(); why = decide(s); }
        verdict = { at: Date.now(), slow: !!why, why, bench: Math.round(s.bench), mem: s.mem, cores: s.cores };
        try { localStorage.setItem(KEY, JSON.stringify(verdict)); } catch { /* storage full or blocked */ }
        running = null; ok(verdict);
      };
      (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 800));
    }));
  };

  /* At start-up: apply what is known now, then (in Automatic) look at the computer if there is no recent answer. */
  const boot = () => {
    sync();
    if (mode() !== 'auto' || verdict) return;
    setTimeout(() => check().then(v => {
      refresh();
      if (v.slow && !localStorage.getItem(NOTED) && typeof toast === 'function') { try { localStorage.setItem(NOTED, '1'); } catch { /* ignore */ } toast('Performance mode is on because ' + v.why + '. Change it in Settings → Customize.'); }
    }), 1500);
  };

  /* Called when the setting changes. Choosing Automatic looks at the computer again. */
  const changed = () => { if (mode() === 'auto') { verdict = null; try { localStorage.removeItem(KEY); } catch { /* ignore */ } sync(); check(true).then(refresh); } else sync(); };

  return { on, mode, sync, boot, check, changed, decide, bench, get verdict() { return verdict; }, get SLOW_MS() { return SLOW_MS; } };
})();
