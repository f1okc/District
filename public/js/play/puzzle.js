/* District Games: puzzles (think, then tap). */
(() => {
  const { rand, pick, shuffle, clamp, time } = Play.util;
  const PAL = ['#e5736a', '#e8a65a', '#e6cf5c', '#6cc38a', '#5ab0e0', '#8f86e0', '#d97fc0'];
  const grid = (root, cols, max, gap) => { const w = mk('div', 'pl-cells'); w.style.gridTemplateColumns = `repeat(${cols},1fr)`; w.style.maxWidth = (max || 460) + 'px'; if (gap != null) w.style.gap = gap + 'px'; root.append(w); return w; };
  const row = (root, ...kids) => { const r = mk('div', 'pl-row'); r.append(...kids); root.append(r); return r; };
  const button = (label, fn, cls) => { const b = mk('button', cls || 'btn'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };

  /* ---------------- 2048 ---------------- */
  Play.add({
    id: 'g2048', name: '2048', cat: 'puzzle', icon: 'layout-grid', desc: 'Slide and merge tiles to build bigger numbers.', how: 'Arrow keys or WASD slide every tile. On a touch screen, swipe on the board. Equal tiles merge into one.',
    goal: 2000, goalName: 'Power of Two', goalText: 'Score 2,000 points in 2048.',
    play(root, a) {
      let b = Array(16).fill(0), score = 0, over = false;
      const wrap = grid(root, 4, 420, 8); wrap.style.cssText += ';padding:8px;background:var(--surface);border-radius:14px;touch-action:none';
      const add = () => { const e = b.map((v, i) => v ? -1 : i).filter(i => i >= 0); if (e.length) b[pick(e)] = Math.random() < .9 ? 2 : 4; };
      const canMove = () => b.some((v, i) => !v || (i % 4 < 3 && v === b[i + 1]) || (i < 12 && v === b[i + 4]));
      function paint() {
        wrap.replaceChildren(...b.map(v => {
          const d = mk('div', 'pl-cell'); if (v) { const l = Math.log2(v); d.textContent = v; d.style.background = `hsl(${(l * 34 + 12) % 360} 48% ${Math.max(30, 50 - l * 1.2)}%)`; d.style.color = '#fff'; d.style.fontSize = v > 999 ? '1.05rem' : v > 99 ? '1.35rem' : '1.7rem'; } return d;
        }));
      }
      function move(d) {
        if (over) return; let moved = false, gain = 0; const nb = b.slice();
        for (let k = 0; k < 4; k++) {
          const idx = [0, 1, 2, 3].map(j => d === 'left' ? k * 4 + j : d === 'right' ? k * 4 + 3 - j : d === 'up' ? j * 4 + k : (3 - j) * 4 + k);
          const t = idx.map(i => b[i]).filter(Boolean), out = [];
          for (let i = 0; i < t.length; i++) { if (t[i] === t[i + 1]) { out.push(t[i] * 2); gain += t[i] * 2; i++; } else out.push(t[i]); }
          while (out.length < 4) out.push(0);
          idx.forEach((i, j) => { if (nb[i] !== out[j]) moved = true; nb[i] = out[j]; });
        }
        if (!moved) return;
        b = nb; score += gain; add(); a.score(score); paint(); a.beep(gain ? 'ok' : 'tick');
        a.status('Best tile ' + Math.max(...b));
        if (!canMove()) { over = true; a.beep('lose'); a.after(() => a.finish(score, { win: score > 0, text: score + ' points · best tile ' + Math.max(...b) }), 350); }
      }
      const K = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
      a.keys(k => { if (K[k]) move(K[k]); }); a.swipe(wrap, move);
      add(); add(); paint(); a.status('Best tile ' + Math.max(...b));
    }
  });

  /* ---------------- Minesweeper ---------------- */
  Play.add({
    id: 'mines', name: 'Minesweeper', cat: 'puzzle', icon: 'bomb', desc: 'Clear the field without touching a mine.', how: 'Click to open a square. Right-click (or switch to Flag mode) to mark a mine. Numbers say how many mines touch a square. Click a number with enough flags around it to open the rest.',
    lower: true, fmt: v => v + 's', goal: 60, goalName: 'Bomb Squad', goalText: 'Clear the minefield in 60 seconds or less.',
    play(root, a) {
      const N = 9, M = 10; let mines = null, open = Array(N * N).fill(false), flag = Array(N * N).fill(false), t0 = 0, done = false, flagMode = false, flags = 0;
      const wrap = grid(root, N, 410, 3), cells = [];
      const nb = i => { const x = i % N, y = (i / N) | 0, r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) r.push(Y * N + X); } return r; };
      const cnt = i => nb(i).filter(j => mines[j]).length, COL = ['', '#5ab0e0', '#6cc38a', '#e5736a', '#8f86e0', '#e8a65a', '#4fc3c3', '#ddd', '#999'];
      for (let i = 0; i < N * N; i++) { const c = mk('button', 'pl-cell'); c.type = 'button'; c.style.fontSize = '1.05rem'; c.dataset.i = i; wrap.append(c); cells.push(c); }
      const modeBtn = button('Mode: open', () => { flagMode = !flagMode; modeBtn.textContent = flagMode ? 'Mode: flag' : 'Mode: open'; }); const info = mk('span', 'pl-pill'); row(root, modeBtn, info);
      const upd = () => { info.textContent = 'Mines left ' + (M - flags); };
      function paint() {
        cells.forEach((c, i) => {
          if (open[i]) { c.disabled = done; c.style.background = 'var(--surface)'; const n = mines[i] ? -1 : cnt(i); c.textContent = n > 0 ? n : ''; c.style.color = COL[n] || ''; if (mines[i]) { c.textContent = '✱'; c.style.color = '#e5736a'; c.style.background = 'rgba(229,115,106,.25)'; } }
          else { c.disabled = done; c.style.background = ''; c.textContent = flag[i] ? '⚑' : ''; c.style.color = '#e8a65a'; }
        });
        upd();
      }
      function reveal(i) {
        const st = [i];
        while (st.length) { const k = st.pop(); if (open[k] || flag[k]) continue; open[k] = true; if (!mines[k] && cnt(k) === 0) nb(k).forEach(j => { if (!open[j]) st.push(j); }); }
      }
      function lose(i) { done = true; mines.forEach((m, k) => { if (m) open[k] = true; }); paint(); a.beep('lose'); a.after(() => a.finish(Math.floor((Date.now() - t0) / 1000), { win: false, title: 'Boom', text: 'You hit a mine' }), 600); }
      function check() {
        if (open.filter(Boolean).length === N * N - M) { done = true; const s = Math.max(1, Math.round((Date.now() - t0) / 1000)); a.score(s + 's'); paint(); a.beep('win'); a.after(() => a.finish(s, { title: 'Field cleared', text: 'Cleared in ' + s + ' seconds' }), 500); }
      }
      function act(i, forceFlag) {
        if (done) return;
        if (forceFlag || flagMode) { if (!open[i]) { flag[i] = !flag[i]; flags += flag[i] ? 1 : -1; a.beep('tick'); paint(); } return; }
        if (flag[i]) return;
        if (!mines) { mines = Array(N * N).fill(false); const safe = new Set([i, ...nb(i)]); const spots = shuffle([...Array(N * N).keys()].filter(k => !safe.has(k))); spots.slice(0, M).forEach(k => { mines[k] = true; }); t0 = Date.now(); a.timer(() => { if (!done) a.score(Math.floor((Date.now() - t0) / 1000) + 's'); }, 500); }
        if (open[i]) { /* chord */
          const n = cnt(i), fl = nb(i).filter(j => flag[j]).length; if (n && n === fl) { nb(i).forEach(j => { if (!flag[j] && !open[j]) { if (mines[j]) lose(j); else reveal(j); } }); if (!done) { paint(); check(); } } return;
        }
        if (mines[i]) { open[i] = true; lose(i); return; }
        reveal(i); a.beep('pop'); paint(); check();
      }
      mines = null; wrap.addEventListener('click', e => { const c = e.target.closest('.pl-cell'); if (c) act(+c.dataset.i); });
      wrap.addEventListener('contextmenu', e => { const c = e.target.closest('.pl-cell'); if (c) { e.preventDefault(); act(+c.dataset.i, true); } });
      let lp = 0; wrap.addEventListener('touchstart', e => { const c = e.target.closest('.pl-cell'); if (c) lp = a.after(() => { lp = -1; act(+c.dataset.i, true); }, 450); }, { passive: true });
      wrap.addEventListener('touchend', e => { if (lp === -1) e.preventDefault(); clearTimeout(lp); lp = 0; });
      paint(); a.score('0s');
    }
  });

  /* ---------------- Slide puzzle ---------------- */
  Play.add({
    id: 'slide', name: 'Slide 15', cat: 'puzzle', icon: 'move', desc: 'Slide the numbered tiles back into order.', how: 'Click a tile next to the gap to slide it (clicking further along the row slides the whole row). Arrow keys also work.',
    lower: true, fmt: v => v + ' moves', goal: 120, goalName: 'Smooth Slider', goalText: 'Solve Slide 15 in 120 moves or fewer.',
    play(root, a) {
      const N = 4; let b = [...Array(N * N).keys()].map(i => (i + 1) % (N * N)), moves = 0, done = false;
      const sw = (i, j) => { [b[i], b[j]] = [b[j], b[i]]; };
      const wrap = grid(root, N, 400, 6); wrap.style.cssText += ';padding:8px;background:var(--surface);border-radius:14px';
      const gap = () => b.indexOf(0);
      function slideTo(i) {
        const g = gap(), gx = g % N, gy = (g / N) | 0, x = i % N, y = (i / N) | 0; if (i === g || (x !== gx && y !== gy)) return false;
        const step = x === gx ? (y > gy ? N : -N) : (x > gx ? 1 : -1); let k = g; while (k !== i) { sw(k, k + step); k += step; } return true;
      }
      let g0 = N * N - 1; for (let i = 0; i < 260; i++) { const g = gap(), x = g % N, y = (g / N) | 0, o = []; if (x > 0) o.push(g - 1); if (x < N - 1) o.push(g + 1); if (y > 0) o.push(g - N); if (y < N - 1) o.push(g + N); const m = pick(o); sw(g, m); }
      const solved = () => b.every((v, i) => v === (i + 1) % (N * N));
      if (solved()) sw(gap(), gap() - 1);
      function paint() {
        wrap.replaceChildren(...b.map((v, i) => { const c = mk('button', 'pl-cell'); c.type = 'button'; c.dataset.i = i; if (v) { c.textContent = v; c.style.fontSize = '1.5rem'; c.style.background = v === i + 1 ? 'hsl(150 32% 32%)' : ''; } else { c.style.background = 'transparent'; c.disabled = true; } return c; }));
      }
      function tap(i) {
        if (done || !slideTo(i)) return; moves++; a.score(moves); a.beep('tick'); paint();
        if (solved()) { done = true; a.beep('win'); a.after(() => a.finish(moves, { title: 'Solved', text: moves + ' moves' }), 400); }
      }
      wrap.addEventListener('click', e => { const c = e.target.closest('.pl-cell'); if (c) tap(+c.dataset.i); });
      const D = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: N, ArrowDown: -N, a: 1, d: -1, w: N, s: -N };
      a.keys(k => { if (D[k] == null) return; const g = gap(), x = g % N, t = g + D[k]; if (t < 0 || t >= N * N || (Math.abs(D[k]) === 1 && ((t / N | 0) !== (g / N | 0)))) return; tap(t); });
      paint(); a.score(0);
    }
  });

  /* ---------------- Lights Out ---------------- */
  Play.add({
    id: 'lights', name: 'Lights Out', cat: 'puzzle', icon: 'lightbulb', desc: 'Turn every light off. Each press flips its neighbours too.', how: 'Click a light: it and the four lights touching it switch. Switch them all off in as few presses as you can.',
    lower: true, fmt: v => v + ' presses', goal: 12, goalName: 'Bright Idea', goalText: 'Clear Lights Out in 12 presses or fewer.',
    play(root, a) {
      const N = 5; let L = Array(N * N).fill(false), moves = 0, done = false;
      const press = i => { const x = i % N, y = (i / N) | 0;[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) L[Y * N + X] = !L[Y * N + X]; }); };
      shuffle([...Array(N * N).keys()]).slice(0, rand(7, 11)).forEach(press);
      if (!L.some(Boolean)) press(12);
      const wrap = grid(root, N, 400, 8);
      function paint() { wrap.replaceChildren(...L.map((on, i) => { const c = mk('button', 'pl-cell'); c.type = 'button'; c.dataset.i = i; c.setAttribute('aria-label', on ? 'Light on' : 'Light off'); c.style.background = on ? '#e6cf5c' : ''; c.style.boxShadow = on ? 'none' : ''; c.style.borderRadius = '14px'; return c; })); }
      wrap.addEventListener('click', e => { const c = e.target.closest('.pl-cell'); if (!c || done) return; press(+c.dataset.i); moves++; a.score(moves); a.beep(L.some(Boolean) ? 'tick' : 'win'); paint(); if (!L.some(Boolean)) { done = true; a.after(() => a.finish(moves, { title: 'Lights out', text: moves + ' presses' }), 400); } });
      paint(); a.score(0);
    }
  });

  /* ---------------- Memory match ---------------- */
  Play.add({
    id: 'memory', name: 'Memory Match', cat: 'puzzle', icon: 'copy', desc: 'Flip cards and find every pair.', how: 'Click two cards to flip them. Matching pairs stay up. Fewer tries is better.',
    lower: true, fmt: v => v + ' tries', goal: 12, goalName: 'Elephant Memory', goalText: 'Match every pair in 12 tries or fewer.',
    play(root, a) {
      const IC = ['heart', 'sun', 'moon', 'fish', 'bird', 'cat', 'rocket', 'apple']; IC.forEach(luSym);
      const deck = shuffle([...IC, ...IC]); let up = [], matched = new Set(), tries = 0, lock = false;
      const wrap = grid(root, 4, 420, 10);
      const cs = deck.map((n, i) => {
        const c = mk('button', 'pl-cell'); c.type = 'button'; c.style.cssText = 'border-radius:14px;transition:transform .2s,background-color .2s'; c.setAttribute('aria-label', 'Card'); c.dataset.i = i; wrap.append(c); return c;
      });
      const show = (i, on) => { const c = cs[i]; c.replaceChildren(); if (on) { const s = svg('i-' + deck[i]); s.setAttribute('width', 34); s.setAttribute('height', 34); s.style.cssText = 'width:36px;height:36px'; c.append(s); c.style.background = `hsl(${IC.indexOf(deck[i]) * 45 + 10} 38% 28%)`; c.style.color = `hsl(${IC.indexOf(deck[i]) * 45 + 10} 80% 76%)`; } else { c.style.background = ''; c.style.color = ''; } };
      wrap.addEventListener('click', e => {
        const c = e.target.closest('.pl-cell'); if (!c || lock) return; const i = +c.dataset.i; if (up.includes(i) || matched.has(i)) return;
        up.push(i); show(i, true); a.beep('tick');
        if (up.length === 2) {
          tries++; a.score(tries); const [x, y] = up;
          if (deck[x] === deck[y]) { matched.add(x); matched.add(y); cs[x].disabled = cs[y].disabled = true; up = []; a.beep('ok'); if (matched.size === 16) { a.beep('win'); a.after(() => a.finish(tries, { title: 'All matched', text: tries + ' tries' }), 500); } }
          else { lock = true; a.after(() => { show(x, false); show(y, false); up = []; lock = false; }, 800); }
        }
      });
      deck.forEach((_, i) => show(i, false)); a.score(0);
    }
  });

  /* ---------------- Flood ---------------- */
  Play.add({
    id: 'flood', name: 'Flood Fill', cat: 'puzzle', icon: 'palette', desc: 'Turn the whole board one colour, starting in the corner.', how: 'Pick a colour: the block in the top-left corner changes to it and swallows every touching square of that colour. Fill the board in 25 moves or fewer.',
    lower: true, fmt: v => v + ' moves', goal: 21, goalName: 'Colour Master', goalText: 'Flood the board in 21 moves or fewer.',
    play(root, a) {
      const N = 14, S = 28, MAX = 25, C = PAL.slice(0, 6), cv = a.canvas(N * S, N * S), g = cv.g;
      let b = Array.from({ length: N * N }, () => rand(0, 5)), moves = 0, done = false;
      const paint = () => { b.forEach((v, i) => { g.fillStyle = C[v]; g.fillRect((i % N) * S, ((i / N) | 0) * S, S - 1, S - 1); }); };
      function fill(to) {
        const from = b[0]; if (from === to) return false; const st = [0], seen = new Set([0]);
        while (st.length) { const i = st.pop(); b[i] = to; const x = i % N, y = (i / N) | 0;[[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const X = x + dx, Y = y + dy, j = Y * N + X; if (X >= 0 && Y >= 0 && X < N && Y < N && !seen.has(j) && b[j] === from) { seen.add(j); st.push(j); } }); }
        return true;
      }
      const bar = mk('div', 'pl-row'); C.forEach((col, k) => { const bt = mk('button', 'pl-cell'); bt.type = 'button'; bt.style.cssText = `width:48px;aspect-ratio:1;background:${col};border-radius:12px`; bt.setAttribute('aria-label', 'Colour ' + (k + 1)); bt.addEventListener('click', () => pickC(k)); bar.append(bt); }); root.append(bar);
      function pickC(k) {
        if (done || !fill(k)) return; moves++; a.score(moves + '/' + MAX); paint(); a.beep('pop');
        if (b.every(v => v === b[0])) { done = true; a.beep('win'); a.after(() => a.finish(moves, { title: 'Flooded', text: moves + ' moves' }), 400); }
        else if (moves >= MAX) { done = true; a.beep('lose'); a.after(() => a.finish(moves, { win: false, title: 'Out of moves', text: 'The board isn’t one colour yet' }), 400); }
      }
      a.keys(k => { if (/^[1-6]$/.test(k)) pickC(+k - 1); });
      paint(); a.score('0/' + MAX);
    }
  });

  /* ---------------- Tower of Hanoi ---------------- */
  Play.add({
    id: 'hanoi', name: 'Tower Shift', cat: 'puzzle', icon: 'layers', desc: 'Move the whole stack to the last peg, one disc at a time.', how: 'Click a peg to lift its top disc, then click another peg to put it down. A bigger disc can never sit on a smaller one. The fewest possible moves is 15.',
    lower: true, fmt: v => v + ' moves', goal: 15, goalName: 'Perfect Tower', goalText: 'Solve Tower Shift in the fewest possible moves (15).',
    play(root, a) {
      const D = 4; let pegs = [[4, 3, 2, 1], [], []], held = null, moves = 0, done = false;
      const wrap = mk('div', 'pl-row'); wrap.style.cssText = 'gap:14px;align-items:flex-end;width:100%;max-width:560px'; root.append(wrap);
      const msg = mk('p', 'pl-mid'); msg.textContent = 'Pick a peg'; root.append(msg);
      function paint() {
        wrap.replaceChildren(...pegs.map((p, i) => {
          const b = mk('button', 'pl-cell'); b.type = 'button'; b.setAttribute('aria-label', 'Peg ' + (i + 1)); b.style.cssText = 'flex:1;aspect-ratio:auto;height:250px;display:flex;flex-direction:column-reverse;align-items:center;justify-content:flex-start;gap:4px;padding:8px 4px;border-radius:14px;' + (held === i ? 'outline:2px solid var(--acc);' : '');
          p.forEach((d, k) => { const x = mk('span'); x.style.cssText = `display:block;height:26px;width:${28 + d * 18}%;border-radius:8px;background:${PAL[d + 1]};${held === i && k === p.length - 1 ? 'transform:translateY(-14px);' : ''}`; b.append(x); });
          b.addEventListener('click', () => tap(i)); return b;
        }));
      }
      function tap(i) {
        if (done) return;
        if (held == null) { if (!pegs[i].length) return; held = i; msg.textContent = 'Now pick where it goes'; a.beep('tick'); }
        else if (held === i) { held = null; msg.textContent = 'Pick a peg'; }
        else {
          const d = pegs[held][pegs[held].length - 1], t = pegs[i];
          if (t.length && t[t.length - 1] < d) { msg.textContent = 'A bigger disc can’t go on a smaller one'; a.beep('lose'); held = null; }
          else { pegs[held].pop(); t.push(d); held = null; moves++; a.score(moves); msg.textContent = 'Pick a peg'; a.beep('pop'); if (pegs[2].length === D) { done = true; paint(); a.beep('win'); a.after(() => a.finish(moves, { title: 'Moved the tower', text: moves + ' moves' + (moves === 15 ? ' · the fewest possible' : '') }), 450); return; } }
        }
        paint();
      }
      a.keys(k => { if (/^[1-3]$/.test(k)) tap(+k - 1); });
      paint(); a.score(0);
    }
  });
})();
