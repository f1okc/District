/* District Games: small games that run inside District itself (no outside sites, no tunnel).
   The Games page has a switch at the top: Web games (the big libraries) or District Games (this section).
   The game code lives in js/play/*.js and is only loaded the first time you open this section. Each game calls Play.add({...}). */
const PL_BEST = 'district.pl.best', PL_SECS = 'district.pl.secs', PL_SND = 'district.pl.sound', PL_MODE = 'district.games.mode', PL_STATS = 'district.pl.stats';
const PLAY_FILES = ['/js/play/arcade.js', '/js/play/puzzle.js', '/js/play/word.js', '/js/play/brain.js', '/js/play/board.js', '/js/play/casual.js'];
const PL_CATS = [['all', 'All'], ['arcade', 'Arcade'], ['puzzle', 'Puzzle'], ['word', 'Word'], ['brain', 'Brain'], ['board', 'Board'], ['casual', 'Casual']];

const Play = (() => {
  const games = [], best = store.get(PL_BEST, {}), stats = store.get(PL_STATS, {});
  let secs = +store.get(PL_SECS, 0) || 0, loading = null, ui = null, run = null, streak = 0, sound = store.get(PL_SND, true) !== false, ac = null;
  const saveBest = () => store.set(PL_BEST, best);
  const hue = id => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);

  /* ----- helpers every game can use ----- */
  const util = {
    rand: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
    pick: a => a[Math.floor(Math.random() * a.length)],
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    time: ms => { const s = ms / 1000; return s < 60 ? s.toFixed(1) + 's' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); },
    mk, svg
  };
  function beep(kind) {
    if (!sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = { hit: [520, .05], ok: [660, .08], win: [880, .22], lose: [160, .3], tick: [400, .03], pop: [760, .05] }[kind] || [440, .05];
      o.type = kind === 'lose' ? 'sawtooth' : 'sine'; o.frequency.value = f[0]; if (kind === 'win') o.frequency.linearRampToValueAtTime(1320, t + f[1]); if (kind === 'lose') o.frequency.linearRampToValueAtTime(90, t + f[1]);
      g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + f[1]); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + f[1] + .02);
    } catch { /* no audio here */ }
  }

  /* ----- what a running game gets ----- */
  function makeApi(g, root, bar) {
    const vis = () => !document.hidden && root.offsetParent !== null;
    const undo = [], theme = (() => { const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim(); return { acc: v('--acc') || '#c9ccd3', text: v('--text') || '#f4f5f7', muted: v('--muted') || '#a4a7af', bg: v('--bg') || '#1d1e20', surface: v('--surface') || '#1a1b1d', tile: v('--tile') || '#2b2c2f', line: v('--line-2') || 'rgba(255,255,255,.26)', on: v('--on') || '#2c2d30', star: v('--star') || '#f5c542', err: v('--err') || '#f0a3a3' }; })();
    const api = {
      root, theme, util, beep,
      on(t, ev, fn, o) { t.addEventListener(ev, fn, o); undo.push(() => t.removeEventListener(ev, fn, o)); },
      timer(fn, ms) { const id = setInterval(() => { if (vis()) fn(); }, ms); undo.push(() => clearInterval(id)); return id; },
      after(fn, ms) { const id = setTimeout(fn, ms); undo.push(() => clearTimeout(id)); return id; },
      /* a frame loop: fn(dt seconds). Returns a stop function. Pauses while the tab is hidden. */
      loop(fn) {
        let id = 0, last = 0, on = true;
        const f = t => { if (!on) return; const dt = Math.min(.05, (t - (last || t)) / 1000); last = t; if (vis()) fn(dt); id = requestAnimationFrame(f); };
        id = requestAnimationFrame(f); const stop = () => { on = false; cancelAnimationFrame(id); }; undo.push(stop); return stop;
      },
      /* a sharp canvas that scales down to fit; pointer() turns a mouse or touch event into canvas coordinates */
      canvas(w, h) {
        const c = document.createElement('canvas'), d = Math.min(2, window.devicePixelRatio || 1), x = c.getContext('2d');
        c.width = Math.round(w * d); c.height = Math.round(h * d); c.className = 'pl-cv'; c.style.aspectRatio = w + '/' + h; c.style.width = 'min(100%, ' + w + 'px, max(260px, calc((100vh - 290px) * ' + (w / h).toFixed(4) + ')))'; x.scale(d, d); if (!x.roundRect) x.roundRect = function (px, py, w, h) { this.rect(px, py, w, h); };
        const pointer = e => { const r = c.getBoundingClientRect(), p = e.touches && e.touches[0] ? e.touches[0] : e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : e; return { x: (p.clientX - r.left) * w / r.width, y: (p.clientY - r.top) * h / r.height }; };
        root.append(c); return { c, g: x, w, h, pointer };
      },
      score(n) { bar.score.textContent = String(n); },
      /* a short musical note (respects the sound button) */
      tone(freq, secs = .25, type = 'sine') {
        if (!sound) return;
        try {
          ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
          o.type = type; o.frequency.value = freq; gn.gain.setValueAtTime(.001, t); gn.gain.exponentialRampToValueAtTime(.08, t + .02); gn.gain.exponentialRampToValueAtTime(.0001, t + secs); o.connect(gn); gn.connect(ac.destination); o.start(t); o.stop(t + secs + .02);
        } catch { /* no audio here */ }
      },
      status(t) { bar.status.textContent = t || ''; },
      best: () => best[g.id],
      /* a round is over. score is the number for this round; o.win false means you lost. */
      report(score, o = {}) {
        if (!run || run.g !== g) return;
        const win = o.win !== false, prev = best[g.id], better = win && (g.lower || score > 0) && (prev == null || (g.lower ? score < prev : score > prev));
        if (better) { best[g.id] = score; saveBest(); }
        if (!o.quiet) { if (win) { streak++; Ach.track('mgWins'); Ach.max('mgStreak', streak); beep('win'); } else { streak = 0; beep('lose'); } }
        const hit = g.goal != null && win && (g.lower ? score <= g.goal : score >= g.goal);
        if (hit) Ach.unlock('mg-' + g.id);
        if (!o.quiet) { stats[g.id] = (stats[g.id] || 0) + 1; store.set(PL_STATS, stats); }
        paintBest(bar, g); return { better, hit };
      },
      restart() { start(g); },
      /* run fn when the player leaves this game */
      onLeave(fn) { undo.push(fn); },
      /* end of a round: saves the score, then shows a result screen. o.title, o.text and o.win (false = lost) are optional. */
      finish(score, o = {}) {
        const r = api.report(score, o) || {}, win = o.win !== false;
        return api.over(o.title || (win ? 'Nice run' : 'Game over'), (o.text || 'Score ' + fmtBest(g, score)) + (r.better ? ' · New best!' : '') + (r.hit ? ' · Achievement earned' : ''));
      },
      /* a plain screen over the game: a title, a line of text and a button that plays again */
      over(title, sub, label) {
        const o = mk('div', 'pl-over'), h = mk('h2'), p = mk('p'), b = mk('button', 'cta'); h.textContent = title; p.textContent = sub || ''; b.type = 'button'; b.textContent = label || 'Play again';
        b.addEventListener('click', () => start(g)); o.append(h, p, b); root.append(o); b.focus({ preventScroll: true }); return o;
      },
      /* keyboard: returns the set of keys held right now; down(key) and up(key) are called on each press and release. Arrow keys and space don't scroll the page. */
      keys(down, up) {
        const held = new Set(), ok = e => root.offsetParent !== null && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') && !e.target.isContentEditable;
        const nm = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
        api.on(document, 'keydown', e => { if (!ok(e)) return; const k = nm(e); if (/^(Arrow(Up|Down|Left|Right))$/.test(e.key) || (e.key === ' ' && e.target.tagName !== 'BUTTON')) e.preventDefault(); held.add(k); if (down && !e.repeat) down(k, e); });
        api.on(document, 'keyup', e => { const k = nm(e); held.delete(k); if (up) up(k, e); });
        api.on(window, 'blur', () => held.clear());
        return held;
      },
      /* a finger swipe on t calls fn('left' | 'right' | 'up' | 'down') */
      swipe(t, fn) {
        let s = null;
        api.on(t, 'touchstart', e => { const p = e.touches[0]; s = [p.clientX, p.clientY]; }, { passive: true });
        api.on(t, 'touchend', e => { if (!s) return; const p = e.changedTouches[0], dx = p.clientX - s[0], dy = p.clientY - s[1]; s = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); });
      },
      /* wait for a click, tap or key press, then call go() */
      ready(text, go) {
        const o = mk('div', 'pl-over'), p = mk('p'); p.textContent = text || 'Click or press any key to start'; o.append(p); root.append(o);
        const fire = () => { if (!o.isConnected) return; o.remove(); go(); };
        o.addEventListener('pointerdown', fire);
        api.on(document, 'keydown', e => { if (o.isConnected && !/^(Escape|Tab|Shift|Control|Alt|Meta|F\d+)$/.test(e.key) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); fire(); } });
        return o;
      }
    };
    api.cleanup = () => { undo.splice(0).forEach(f => { try { f(); } catch { /* ignore */ } }); };
    return api;
  }
  const fmtBest = (g, v) => v == null ? '–' : g.fmt ? g.fmt(v) : String(v);
  const paintBest = (bar, g) => { bar.best.textContent = fmtBest(g, best[g.id]); };

  /* ----- playing a game ----- */
  function start(g) {
    if (run) stop(true);
    const root = ui.stage; root.replaceChildren(); root.className = 'pl-root';
    const bar = ui.bar; bar.title.textContent = g.name; bar.score.textContent = '0'; bar.status.textContent = ''; paintBest(bar, g);
    ui.help.textContent = g.how || '';
    const api = makeApi(g, root, bar);
    run = { g, api, t0: Date.now() };
    Ach.flag('mgPlay'); Ach.uniq('mgGames', g.id); Ach.uniq('mgDays', new Date().toISOString().slice(0, 10));
    try { g.play(root, api); } catch (e) { console.error(e); root.textContent = 'This game hit a problem. Press restart to try again.'; }
  }
  function stop(keepView) {
    if (!run) return;
    secs += (Date.now() - run.t0) / 1000; store.set(PL_SECS, Math.round(secs)); Ach.max('mgMinutes', Math.floor(secs / 60));
    run.api.cleanup(); run = null; if (!keepView && ui) ui.stage.replaceChildren();
  }

  /* ----- the section ----- */
  let cat = 'all', q = '';
  function card(g) {
    const b = mk('button', 'pl-card'), ic = mk('span', 'pl-ic'), t = mk('span', 'pl-ct'), n = mk('b'), s = mk('small'), bs = mk('em');
    b.type = 'button'; b.style.setProperty('--h', hue(g.id)); luSym(g.icon || 'gamepad-2'); ic.append(svg('i-' + (LUCIDE[g.icon] ? g.icon : 'gamepad-2')));
    n.textContent = g.name; s.textContent = g.desc; bs.textContent = best[g.id] != null ? 'Best ' + fmtBest(g, best[g.id]) : (PL_CATS.find(c => c[0] === g.cat) || [0, ''])[1];
    t.append(n, s, bs); b.append(ic, t); b.addEventListener('click', () => open(g.id)); return b;
  }
  function render() {
    if (!ui) return;
    const list = games.filter(g => (cat === 'all' || g.cat === cat) && (!q || (g.name + ' ' + g.desc + ' ' + g.cat).toLowerCase().includes(q)));
    ui.grid.replaceChildren(...list.map(card));
    ui.empty.hidden = !!list.length;
    ui.count.textContent = games.length + ' mini-game' + (games.length === 1 ? '' : 's') + ' · everything runs inside District';
    ui.chips.querySelectorAll('.gchip').forEach(c => c.setAttribute('aria-pressed', c.dataset.c === cat));
    const a = Ach.count(); ui.ach.textContent = 'Achievements · ' + a.done + ' of ' + a.total;
    const pick = games.length ? games[Math.floor(new Date().getDate() * 7 % games.length)] : null;
    ui.daily.replaceChildren(); if (pick && cat === 'all' && !q) { const h = mk('div', 'pl-dh'), l = mk('small'), b = mk('b'), p = mk('span'), go = mk('button', 'cta'); l.textContent = 'Today’s pick'; b.textContent = pick.name; p.textContent = pick.desc; go.type = 'button'; go.textContent = 'Play'; go.addEventListener('click', () => open(pick.id)); const ic = mk('span', 'pl-ic'); ic.style.setProperty('--h', hue(pick.id)); ic.append(svg('i-' + (LUCIDE[pick.icon] ? pick.icon : 'gamepad-2'))); const tx = mk('div'); tx.append(l, b, p); h.append(ic, tx, go); ui.daily.append(h); }
  }
  function build(host) {
    const root = mk('div', 'pl'), list = mk('div', 'pl-list'), play = mk('div', 'pl-play'); play.hidden = true;
    /* list view */
    const head = mk('header', 'pl-head'), hd = mk('div'), h1 = mk('h1'), count = mk('p'), tools = mk('div', 'pl-tools'), search = mk('label', 'gm-search'), inp = mk('input'), ach = mk('button', 'btn');
    h1.textContent = 'District Games'; hd.append(h1, count);
    inp.type = 'search'; inp.placeholder = 'Search mini-games'; inp.setAttribute('aria-label', 'Search mini-games'); inp.autocomplete = 'off'; search.append(svg('s-search'), inp);
    ach.type = 'button'; ach.addEventListener('click', () => openInternal('district:achievements'));
    tools.append(search, ach); head.append(hd, tools);
    const chips = mk('div', 'gm-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Categories');
    PL_CATS.forEach(([id, label]) => { const b = mk('button', 'gchip'); b.type = 'button'; b.dataset.c = id; b.textContent = label; b.addEventListener('click', () => { cat = id; render(); }); chips.append(b); });
    const daily = mk('div', 'pl-daily'), grid = mk('div', 'pl-grid'), empty = mk('p', 'gm-empty'); empty.textContent = 'No mini-games match that.'; empty.hidden = true;
    inp.addEventListener('input', () => { q = inp.value.trim().toLowerCase(); render(); });
    list.append(head, chips, daily, grid, empty);
    /* play view */
    const pbar = mk('div', 'pl-bar'), back = mk('button', 'icon-btn'), title = mk('b'), sc = mk('span', 'pl-st'), bst = mk('span', 'pl-st'), status = mk('span', 'pl-stat'), rs = mk('button', 'icon-btn'), snd = mk('button', 'icon-btn'), fs = mk('button', 'icon-btn');
    back.type = 'button'; back.setAttribute('aria-label', 'Back to District Games'); back.append(svg('s-left')); back.addEventListener('click', leave);
    luSym('rotate-ccw'); luSym('volume-2'); luSym('volume-x'); rs.type = 'button'; rs.setAttribute('aria-label', 'Restart'); rs.title = 'Restart'; rs.append(svg('i-rotate-ccw')); rs.addEventListener('click', () => { if (run) start(run.g); });
    snd.type = 'button'; snd.append(svg(sound ? 'i-volume-2' : 'i-volume-x')); snd.setAttribute('aria-label', 'Sound'); snd.title = 'Sound on or off'; snd.addEventListener('click', () => { sound = !sound; store.set(PL_SND, sound); snd.replaceChildren(svg(sound ? 'i-volume-2' : 'i-volume-x')); });
    fs.type = 'button'; fs.setAttribute('aria-label', 'Full screen'); fs.title = 'Full screen'; fs.append(svg('s-max')); fs.addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : play.requestFullscreen()).catch(() => {}); });
    sc.innerHTML = 'Score <b></b>'; bst.innerHTML = 'Best <b></b>';
    pbar.append(back, title, status, sc, bst, rs, snd, fs);
    const stage = mk('div', 'pl-root'), help = mk('p', 'pl-help'); play.append(pbar, stage, help);
    root.append(list, play); host.append(root);
    ui = { root, list, play, grid, chips, daily, empty, count, ach, stage, help, bar: { title, score: sc.querySelector('b'), best: bst.querySelector('b'), status } };
    render();
  }
  function open(id) {
    const g = games.find(x => x.id === id); if (!g || !ui) return;
    ui.list.hidden = true; ui.play.hidden = false; start(g); const sc = el.gmScroll; if (sc) sc.scrollTop = 0;
  }
  function leave() { stop(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (ui) { ui.play.hidden = true; ui.list.hidden = false; render(); } }

  function load() {
    if (!loading) loading = Promise.all(PLAY_FILES.map(f => DP.script(f))).then(() => games.sort((a, b) => PL_CATS.findIndex(c => c[0] === a.cat) - PL_CATS.findIndex(c => c[0] === b.cat) || a.name.localeCompare(b.name))).catch(e => { loading = null; throw e; });
    return loading;
  }
  return {
    add(g) {
      if (games.some(x => x.id === g.id)) return; games.push(g); luSym(g.icon || 'gamepad-2'); if (!LUCIDE[g.icon]) g.icon = 'gamepad-2';
      if (g.goal != null) Ach.add([{ id: 'mg-' + g.id, name: g.goalName || g.name + ' Pro', desc: g.goalText || ('Reach ' + g.goal + ' in ' + g.name + '.'), icon: 'i-' + (LUCIDE[g.icon] ? g.icon : 'trophy'), cat: 'Mini-games', ev: 'mgGoal:' + g.id, goal: 1, pts: 15 }]);
    },
    all: () => games, load, build, render, open, leave, stop: () => stop(false), running: () => !!run, built: () => !!ui, util
  };
})();

/* the switch at the top of the Games page: Web games or District Games */
(function () {
  const sc = el.gmScroll; if (!sc) return;
  const bar = mk('div', 'gm-modebar'), host = mk('div'); host.id = 'pl-host'; host.hidden = true;
  let mode = store.get(PL_MODE, 'web') === 'district' ? 'district' : 'web', sw;
  const apply = async () => {
    const d = mode === 'district'; sc.classList.toggle('pl-on', d); host.hidden = !d;
    if (sw) sw.set(mode);
    if (d) {
      if (!el.gmPlay.hidden && typeof gmClose === 'function') gmClose(false);
      try { await Play.load(); } catch { host.replaceChildren(Object.assign(mk('p', 'gm-empty'), { textContent: 'The mini-games couldn’t be loaded. Check that District is running with its server, then try again.' })); return; }
      if (!Play.built()) Play.build(host); else Play.render();
    } else if (Play.running()) Play.leave();
  };
  const set = m => { mode = m; store.set(PL_MODE, m); apply(); };
  sw = seg([['web', 'Web games'], ['district', 'District Games']], mode, set, 'Games section');
  bar.append(sw); sc.prepend(bar); sc.append(host);
  Play.setMode = set; Play.mode = () => mode;
  /* open the right side when the Games page is first shown */
  let started = false;
  Play.showed = () => { if (started) return; started = true; if (mode === 'district') apply(); };
})();
