/* District Games: small games that run inside District itself (no outside sites, no tunnel).
   The Games page has a switch at the top: Web games (the big libraries) or District Games (this section).
   The game code lives in js/play/*.js and is only loaded the first time you open this section. Each game calls Play.add({...}). */
const PL_FAV = 'district.pl.fav', PL_RECENT = 'district.pl.recent', PL_BEST = 'district.pl.best', PL_SECS = 'district.pl.secs', PL_SND = 'district.pl.sound', PL_MODE = 'district.games.mode', PL_STATS = 'district.pl.stats';
const PLAY_FILES = ['/js/play/arcade.js', '/js/play/puzzle.js', '/js/play/words5.js', '/js/play/word.js', '/js/play/brain.js', '/js/play/board.js', '/js/play/casual.js'];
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
        if (!o.quiet) { if (win) { streak++; beep('win'); } else { streak = 0; beep('lose'); } }
        if (!o.quiet) { stats[g.id] = (stats[g.id] || 0) + 1; store.set(PL_STATS, stats); }
        paintBest(bar, g); return { better };
      },
      restart() { start(g); },
      /* run fn when the player leaves this game */
      onLeave(fn) { undo.push(fn); },
      /* end of a round: saves the score, then shows a result screen. o.title, o.text and o.win (false = lost) are optional. */
      finish(score, o = {}) {
        const r = api.report(score, o) || {}, win = o.win !== false;
        return api.over(o.title || (win ? 'Nice run' : 'Game over'), (o.text || 'Score ' + fmtBest(g, score)) + (r.better ? ' · New best!' : ''));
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
    try { g.play(root, api); } catch (e) { console.error(e); root.textContent = 'This game hit a problem. Press restart to try again.'; }
  }
  function stop(keepView) {
    if (!run) return;
    secs += (Date.now() - run.t0) / 1000; store.set(PL_SECS, Math.round(secs));
    run.api.cleanup(); run = null; if (!keepView && ui) ui.stage.replaceChildren();
  }

  /* ----- the section: the same layout as the Web games page (header, genre chips, rails and cards) ----- */
  let cat = 'all', q = '', sortBy = 'rnd', recent = store.get(PL_RECENT, []).filter(x => typeof x === 'string'), favs = new Set(store.get(PL_FAV, []));
  const POPULAR = ['g2048', 'snake', 'wordguess', 'minesweeper', 'mines', 'breakout', 'connect4', 'flap', 'memory', 'hangman', 'tictactoe', 'simon', 'typing', 'reaction'];
  const initials = n => n.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const saveFav = () => store.set(PL_FAV, [...favs]);
  /* a card that looks like the ones on the Web games page: a coloured cover with the game's initials */
  function card(g, i, small) {
    const c = mk('div', 'gcard'), b = mk('button', 'gplay'), img = mk('div', 'gimg nothumb'), ov = mk('div', 'gov'), meta = mk('div', 'gmeta'), n = mk('b'), sm = mk('small'), f = mk('button', 'gfav');
    c.style.setProperty('--i', small ? 0 : i % 14);
    b.type = 'button'; b.setAttribute('aria-label', 'Play ' + g.name);
    img.style.setProperty('--h', hue(g.id)); img.dataset.i = initials(g.name); ov.append(svg('s-play')); img.append(ov);
    n.textContent = g.name; sm.textContent = best[g.id] != null ? 'Best ' + fmtBest(g, best[g.id]) : (PL_CATS.find(x => x[0] === g.cat) || [0, ''])[1]; meta.append(n, sm); b.append(img, meta);
    b.addEventListener('click', () => open(g.id));
    f.type = 'button'; f.setAttribute('aria-label', 'Save ' + g.name + ' to favorites'); f.setAttribute('aria-pressed', favs.has(g.id)); f.append(svg('s-star'));
    f.addEventListener('click', () => { if (favs.has(g.id)) favs.delete(g.id); else favs.add(g.id); saveFav(); f.setAttribute('aria-pressed', favs.has(g.id)); chipsPaint(); if (cat === 'fav') render(); });
    c.append(b, f); return c;
  }
  const chipsPaint = () => {
    if (!ui) return;
    const n = {}; games.forEach(g => { n[g.cat] = (n[g.cat] || 0) + 1; });
    ui.chips.querySelectorAll('.gchip').forEach(c => { c.setAttribute('aria-pressed', c.dataset.c === cat); const s = c.querySelector('small'); if (s) s.textContent = (c.dataset.c === 'all' ? games.length : c.dataset.c === 'fav' ? favs.size : n[c.dataset.c] || 0).toLocaleString(); });
  };
  let shuffled = null, shufN = -1;
  function view() {
    let list = games.filter(g => (cat === 'all' || (cat === 'fav' ? favs.has(g.id) : g.cat === cat)) && (!q || (g.name + ' ' + g.desc + ' ' + g.cat).toLowerCase().includes(q)));
    if (sortBy === 'az') list = list.slice().sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'za') list = list.slice().sort((a, b) => b.name.localeCompare(a.name));
    else { if (!shuffled || shufN !== games.length) { shuffled = new Map(games.map(g => [g, Math.random()])); shufN = games.length; } list = list.slice().sort((a, b) => (shuffled.get(a) || 0) - (shuffled.get(b) || 0)); }
    return list;
  }
  function render() {
    if (!ui) return;
    const list = view(), filtered = !!q || cat !== 'all';
    ui.grid.replaceChildren(...list.map((g, i) => card(g, i)));
    ui.empty.hidden = !!list.length; ui.empty.textContent = cat === 'fav' && !q ? 'You haven’t saved any mini-games yet. Click the star on a card to save it.' : 'No mini-games match that. Try another search or filter.';
    ui.gridTitle.textContent = filtered ? list.length.toLocaleString() + ' result' + (list.length === 1 ? '' : 's') : 'All games';
    ui.count.textContent = games.length + ' mini-game' + (games.length === 1 ? '' : 's') + ' · everything runs inside District';
    chipsPaint();
    const rec = recent.map(id => games.find(g => g.id === id)).filter(Boolean), pop = POPULAR.map(id => games.find(g => g.id === id)).filter(Boolean).filter((g, i, a) => a.indexOf(g) === i);
    ui.recSec.hidden = filtered || !rec.length; ui.rec.replaceChildren(...rec.map(g => card(g, 0, true)));
    ui.popSec.hidden = filtered || !pop.length; ui.pop.replaceChildren(...pop.slice(0, 14).map(g => card(g, 0, true)));
  }
  function build(host) {
    const root = mk('div', 'gm-inner pl'), list = mk('div', 'pl-list');
    /* list view: the same header, tools and chips as the Web games page */
    const head = mk('header', 'gm-head'), hd = mk('div'), h1 = mk('h1'), count = mk('p'), tools = mk('div', 'gm-tools'), search = mk('label', 'gm-search'), inp = mk('input'), sortW = mk('div'), rnd = mk('button', 'icon-btn');
    h1.textContent = 'District Games'; hd.append(h1, count);
    inp.type = 'search'; inp.placeholder = 'Search mini-games'; inp.setAttribute('aria-label', 'Search mini-games'); inp.autocomplete = 'off'; search.append(svg('s-search'), inp);
    const ws = dropdown({ k: 'plsort', t: 'Sort', o: [['rnd', 'Random'], ['az', 'A to Z'], ['za', 'Z to A']], onPick: v => { sortBy = v; render(); } }); ws.paint(sortBy); sortW.append(ws);
    rnd.type = 'button'; rnd.setAttribute('aria-label', 'Play a random mini-game'); rnd.title = 'Random game'; rnd.append(svg('s-shuffle'));
    rnd.addEventListener('click', () => { const L = view(); const pool = L.length ? L : games; if (pool.length) open(pool[Math.floor(Math.random() * pool.length)].id); });
    tools.append(Play.modeBtn(), search, sortW, rnd); head.append(hd, tools);
    const chips = mk('div', 'gm-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Genres');
    [...PL_CATS.slice(0, 1), ['fav', '★ Saved'], ...PL_CATS.slice(1)].forEach(([id, label]) => {
      const b = mk('button', 'gchip'), s = mk('small'); b.type = 'button'; b.dataset.c = id; b.append(label, s); b.addEventListener('click', () => { cat = id; render(); }); chips.append(b);
    });
    const sec = (t, id, hidden) => { const s = mk('section', 'gm-sec'), h = mk('h2'), body = mk('div', id === 'grid' ? 'gm-grid' : 'gm-rail'); h.textContent = t; s.hidden = !!hidden; s.append(h, body); return [s, body, h]; };
    const [recSec, rec] = sec('Continue playing', 'rail', true), [popSec, pop] = sec('Popular', 'rail', true), [gridSec, grid, gridTitle] = sec('All games', 'grid'), empty = mk('p', 'gm-empty');
    empty.hidden = true; gridSec.append(empty);
    inp.addEventListener('input', () => { q = inp.value.trim().toLowerCase(); render(); });
    list.append(head, chips, recSec, popSec, gridSec);
    /* play view: the same top bar as a web game, with the mini-game in the space below it */
    const play = mk('div', 'gm-play pl-play'); play.hidden = true;
    const pbar = mk('div', 'gm-bar pl-bar'), back = mk('button', 'icon-btn'), ttl = mk('div', 'gm-ttl'), title = mk('b'), sc = mk('span', 'pl-st'), bst = mk('span', 'pl-st'), status = mk('span', 'pl-stat'), rs = mk('button', 'icon-btn'), snd = mk('button', 'icon-btn'), fs = mk('button', 'icon-btn');
    back.type = 'button'; back.setAttribute('aria-label', 'Back to games'); back.append(svg('s-left')); back.addEventListener('click', leave);
    luSym('rotate-ccw'); luSym('volume-2'); luSym('volume-x'); rs.type = 'button'; rs.setAttribute('aria-label', 'Restart'); rs.title = 'Restart'; rs.append(svg('i-rotate-ccw')); rs.addEventListener('click', () => { if (run) start(run.g); });
    snd.type = 'button'; snd.append(svg(sound ? 'i-volume-2' : 'i-volume-x')); snd.setAttribute('aria-label', 'Sound'); snd.title = 'Sound on or off'; snd.addEventListener('click', () => { sound = !sound; store.set(PL_SND, sound); snd.replaceChildren(svg(sound ? 'i-volume-2' : 'i-volume-x')); });
    fs.type = 'button'; fs.setAttribute('aria-label', 'Full screen'); fs.title = 'Full screen'; fs.append(svg('s-max')); fs.addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : play.requestFullscreen()).catch(() => {}); });
    sc.innerHTML = 'Score <b></b>'; bst.innerHTML = 'Best <b></b>'; ttl.append(title);
    pbar.append(back, ttl, status, sc, bst, rs, snd, fs);
    const stage = mk('div', 'pl-root'), help = mk('p', 'pl-help'), area = mk('div', 'pl-area'), inner = mk('div', 'pl-inner'); inner.append(stage, help); area.append(inner); play.append(pbar, area);
    root.append(list); host.append(root); (el.gmPlay.parentNode || host).append(play);
    ui = { root, list, play, grid, gridTitle, chips, empty, count, rec, recSec, pop, popSec, area, stage, help, bar: { title, score: sc.querySelector('b'), best: bst.querySelector('b'), status } };
    render();
  }
  function open(id) {
    const g = games.find(x => x.id === id); if (!g || !ui) return;
    recent = [id, ...recent.filter(x => x !== id)].slice(0, 14); store.set(PL_RECENT, recent);
    ui.root.hidden = true; ui.play.hidden = false; start(g); ui.area.scrollTop = 0;
  }
  function leave() { stop(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (ui) { ui.play.hidden = true; ui.root.hidden = false; render(); } }

  function load() {
    if (!loading) loading = Promise.all(PLAY_FILES.map(f => DP.script(f))).then(() => games.sort((a, b) => PL_CATS.findIndex(c => c[0] === a.cat) - PL_CATS.findIndex(c => c[0] === b.cat) || a.name.localeCompare(b.name))).catch(e => { loading = null; throw e; });
    return loading;
  }
  return {
    add(g) {
      if (games.some(x => x.id === g.id)) return; games.push(g); luSym(g.icon || 'gamepad-2'); if (!LUCIDE[g.icon]) g.icon = 'gamepad-2';
    },
    all: () => games, load, build, render, open, leave, stop: () => stop(false), running: () => !!run, built: () => !!ui, util
  };
})();

/* the switch between Web games and District Games: a square button next to the search bar */
(function () {
  const sc = el.gmScroll; if (!sc) return;
  const host = mk('div'); host.id = 'pl-host'; host.hidden = true;
  let mode = store.get(PL_MODE, 'web') === 'district' ? 'district' : 'web';
  const btns = [];
  const INFO = {
    web: ['gamepad-2', 'District Games: small games that play right inside District. Click to switch.'],
    district: ['globe', 'Web games: the big libraries of browser games. Click to switch.']
  };
  const paint = b => {
    const [ic, tip] = INFO[mode]; luSym(ic); b.replaceChildren(svg('i-' + ic)); b.dataset.hint = tip; b.setAttribute('aria-label', tip);
  };
  const apply = async () => {
    const d = mode === 'district'; sc.classList.toggle('pl-on', d); host.hidden = !d;
    btns.forEach(paint);
    if (d) {
      if (!el.gmPlay.hidden && typeof gmClose === 'function') gmClose(false);
      try { await Play.load(); } catch { host.replaceChildren(Object.assign(mk('p', 'gm-empty'), { textContent: 'The mini-games couldn’t be loaded. Check that District is running with its server, then try again.' })); return; }
      if (!Play.built()) Play.build(host); else Play.render();
    } else if (Play.running()) Play.leave();
    sc.scrollTop = 0;
  };
  const set = m => { mode = m; store.set(PL_MODE, m); apply(); };
  Play.modeBtn = () => {
    const b = mk('button', 'icon-btn hint gm-modebtn'); b.type = 'button'; paint(b); btns.push(b);
    b.addEventListener('click', () => set(mode === 'district' ? 'web' : 'district')); return b;
  };
  const wt = sc.querySelector('.gm-tools'); if (wt) wt.prepend(Play.modeBtn());
  sc.append(host);
  Play.setMode = set; Play.mode = () => mode;
  /* open the right side when the Games page is first shown */
  let started = false;
  Play.showed = () => { if (started) return; started = true; if (mode === 'district') apply(); };
})();
