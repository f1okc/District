/* District Games: brain training (reflexes, memory, quick thinking). */
(() => {
  const { rand, pick, shuffle } = Play.util;
  const COLS = [['Red', '#e5736a'], ['Blue', '#5ab0e0'], ['Green', '#6cc38a'], ['Yellow', '#e6cf5c']];
  const button = (label, fn, cls) => { const b = mk('button', cls || 'btn'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };

  /* ---------------- Reaction ---------------- */
  Play.add({
    id: 'reaction', name: 'Reaction Time', cat: 'brain', icon: 'zap', desc: 'Click the moment the screen turns green.', how: 'Wait for green, then click or press space as fast as you can. Go too early and the round restarts. Your score is the average of five rounds.',
    lower: true, fmt: v => v + ' ms', goal: 260, goalName: 'Lightning', goalText: 'Average under 260 ms over five rounds of Reaction Time.',
    play(root, a) {
      const pad = mk('button', 'pl-cell'); pad.type = 'button'; pad.style.cssText = 'width:100%;max-width:560px;height:280px;aspect-ratio:auto;border-radius:20px;font-size:1.6rem;color:#fff;background:#8a4a46;flex-direction:column;gap:6px'; root.append(pad);
      const sub = mk('p', 'pl-mid'); root.append(sub);
      let state = 'idle', t0 = 0, timer = 0, times = [], round = 0;
      const set = (bg, big, small) => { pad.style.background = bg; pad.textContent = big; sub.textContent = small || ''; };
      function arm() { state = 'wait'; set('#8a4a46', 'Wait for green…', 'Round ' + (round + 1) + ' of 5'); timer = a.after(() => { state = 'go'; t0 = performance.now(); set('#3f8f5a', 'Click now', ''); }, rand(1400, 4200)); }
      function hit() {
        if (state === 'idle') { arm(); return; }
        if (state === 'wait') { clearTimeout(timer); state = 'early'; set('#8a6a2a', 'Too soon', 'Click to try that round again'); a.beep('lose'); return; }
        if (state === 'early') { arm(); return; }
        if (state === 'go') {
          const ms = Math.round(performance.now() - t0); times.push(ms); round++; a.score(ms + ' ms'); a.status(times.map(x => x + '').join(' · '));
          if (round >= 5) { state = 'done'; const avg = Math.round(times.reduce((x, y) => x + y, 0) / 5); set('#2c5e80', avg + ' ms', 'Average of five'); a.beep('win'); a.after(() => a.finish(avg, { title: 'Average ' + avg + ' ms', text: 'Best round ' + Math.min(...times) + ' ms' }), 700); }
          else { state = 'between'; set('#2c5e80', ms + ' ms', 'Click for the next round'); a.beep('ok'); }
          return;
        }
        if (state === 'between') arm();
      }
      pad.addEventListener('pointerdown', e => { e.preventDefault(); hit(); }); a.keys(k => { if (k === ' ') hit(); });
      set('#2c5e80', 'Click to start', 'Five rounds'); a.score('–');
    }
  });

  /* ---------------- Simon ---------------- */
  Play.add({
    id: 'simon', name: 'Simon Says', cat: 'brain', icon: 'music', desc: 'Watch the pattern, then repeat it from memory.', how: 'Watch the pads light up, then press them in the same order. Each round adds one more. Keys Q W A S also work.',
    goal: 10, goalName: 'Perfect Pitch', goalText: 'Repeat a 10-step pattern in Simon Says.',
    play(root, a) {
      const PADS = [['#e5736a', 330, 'q'], ['#5ab0e0', 392, 'w'], ['#6cc38a', 262, 'a'], ['#e6cf5c', 440, 's']];
      const wrap = mk('div', 'pl-cells'); wrap.style.cssText = 'grid-template-columns:1fr 1fr;max-width:360px;gap:12px'; root.append(wrap);
      const msg = mk('p', 'pl-mid'); root.append(msg);
      const ps = PADS.map(([c, f, k], i) => { const b = mk('button', 'pl-cell'); b.type = 'button'; b.setAttribute('aria-label', 'Pad ' + (i + 1)); b.style.cssText = `background:${c};opacity:.38;border-radius:22px;transition:opacity .08s`; b.addEventListener('click', () => tap(i)); wrap.append(b); return b; });
      let seq = [], idx = 0, accept = false, over = false;
      const flash = (i, ms = 360) => { ps[i].style.opacity = '1'; a.tone(PADS[i][1], ms / 1000, 'triangle'); a.after(() => { ps[i].style.opacity = '.38'; }, ms); };
      function play() {
        accept = false; msg.textContent = 'Watch…'; idx = 0; const gap = Math.max(260, 520 - seq.length * 18);
        seq.forEach((p, k) => a.after(() => flash(p, gap * .7), 700 + k * gap));
        a.after(() => { accept = true; msg.textContent = 'Your turn'; }, 700 + seq.length * gap);
      }
      function addStep() { seq.push(rand(0, 3)); play(); }
      function tap(i) {
        if (!accept || over) return; flash(i, 220);
        if (seq[idx] !== i) { over = true; accept = false; a.beep('lose'); msg.textContent = 'Wrong pad'; a.after(() => a.finish(seq.length - 1, { win: seq.length > 1, title: 'Pattern broken', text: 'You repeated ' + (seq.length - 1) + ' step' + (seq.length === 2 ? '' : 's') }), 700); return; }
        idx++; if (idx === seq.length) { accept = false; a.score(seq.length); a.beep('ok'); msg.textContent = 'Nice'; a.after(addStep, 900); }
      }
      a.keys(k => { const i = PADS.findIndex(p => p[2] === k); if (i >= 0) tap(i); });
      a.score(0); msg.textContent = 'Get ready…'; a.after(addStep, 700);
    }
  });

  /* ---------------- Number memory ---------------- */
  Play.add({
    id: 'numbers', name: 'Number Memory', cat: 'brain', icon: 'hash', desc: 'Remember a number that gets one digit longer every level.', how: 'A number appears for a moment. When it disappears, type it in and press Enter. One mistake ends the run.',
    goal: 9, goalName: 'Digit Keeper', goalText: 'Remember a 9-digit number in Number Memory.',
    play(root, a) {
      let level = 1, num = '', over = false;
      const big = mk('div', 'pl-big'), bar = mk('div'), fill = mk('i'), inp = mk('input', 'pl-input'), msg = mk('p', 'pl-mid');
      big.style.cssText = 'font-size:3rem;letter-spacing:.12em;font-variant-numeric:tabular-nums;min-height:1.3em;word-break:break-all'; bar.style.cssText = 'width:min(320px,80%);height:6px;border-radius:9px;background:var(--tile);overflow:hidden'; fill.style.cssText = 'display:block;height:100%;background:var(--acc);width:100%'; bar.append(fill);
      inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'The number'); inp.hidden = true; root.append(big, bar, inp, msg);
      function round() {
        num = String(rand(1, 9)); for (let i = 1; i < level; i++) num += rand(0, 9); big.textContent = num; inp.hidden = true; inp.value = ''; msg.textContent = 'Remember it'; const ms = 1100 + level * 650;
        fill.style.transition = 'none'; fill.style.width = '100%'; fill.offsetWidth; fill.style.transition = `width ${ms}ms linear`; fill.style.width = '0%';
        a.after(() => { big.textContent = '?'; inp.hidden = false; msg.textContent = 'What was the number? Press Enter.'; inp.focus(); }, ms);
      }
      inp.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || over || inp.hidden) return;
        if (inp.value.trim() === num) { a.beep('ok'); a.score(level); level++; msg.textContent = 'Correct'; inp.hidden = true; a.after(round, 600); }
        else { over = true; a.beep('lose'); big.textContent = num; msg.textContent = 'You typed ' + (inp.value || 'nothing'); a.after(() => a.finish(level - 1, { win: level > 1, title: 'Not quite', text: 'It was ' + num + '. You reached ' + (level - 1) + ' digit' + (level === 2 ? '' : 's') + '.' }), 1000); }
      });
      a.score(0); a.after(round, 400);
    }
  });

  /* ---------------- Math sprint ---------------- */
  Play.add({
    id: 'math', name: 'Math Sprint', cat: 'brain', icon: 'calculator', desc: 'Answer quick sums for 45 seconds.', how: 'Type the answer and press Enter. Questions get harder as you go. A wrong answer just lets you try again.',
    goal: 20, goalName: 'Human Calculator', goalText: 'Answer 20 questions in one 45-second Math Sprint.',
    play(root, a) {
      let left = 45, score = 0, miss = 0, ans = 0, over = false;
      const clock = mk('div', 'pl-mid'), q = mk('div', 'pl-big'), inp = mk('input', 'pl-input'), msg = mk('p', 'pl-mid'); q.style.fontSize = '3rem'; inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'Answer'); inp.placeholder = 'Answer'; root.append(clock, q, inp, msg);
      function ask() {
        const lv = Math.min(6, Math.floor(score / 4)); let x, y, op = pick(lv < 1 ? ['+'] : lv < 3 ? ['+', '-'] : ['+', '-', '×']);
        if (op === '+') { x = rand(2, 9 + lv * 12); y = rand(2, 9 + lv * 12); ans = x + y; } else if (op === '-') { x = rand(5, 20 + lv * 12); y = rand(1, x); ans = x - y; } else { x = rand(2, 6 + lv); y = rand(2, 9 + lv); ans = x * y; }
        q.textContent = x + ' ' + op + ' ' + y; inp.value = '';
      }
      inp.addEventListener('keydown', e => { if (e.key !== 'Enter' || over || inp.value.trim() === '') return; if (+inp.value === ans) { score++; a.score(score); a.beep('ok'); msg.textContent = ''; ask(); } else { miss++; a.beep('lose'); msg.textContent = 'Try again'; inp.select(); } });
      a.timer(() => { if (over) return; left -= .25; clock.textContent = Math.ceil(left) + ' seconds left'; if (left <= 0) { over = true; inp.disabled = true; a.finish(score, { win: score > 0, title: 'Time', text: score + ' correct' + (miss ? ' · ' + miss + ' wrong' : '') }); } }, 250);
      clock.textContent = '45 seconds left'; ask(); a.score(0); a.after(() => inp.focus(), 50);
    }
  });

  /* ---------------- Colour match (Stroop) ---------------- */
  Play.add({
    id: 'stroop', name: 'Colour Clash', cat: 'brain', icon: 'palette', desc: 'Pick the colour of the ink, not what the word says.', how: 'A colour word appears in coloured ink. Press the button for the ink colour, not the word. A wrong answer costs 2 seconds. Keys 1 2 3 4 also work.',
    goal: 25, goalName: 'Clear Eyed', goalText: 'Get 25 right in one 30-second round of Colour Clash.',
    play(root, a) {
      let left = 30, score = 0, cur = 0, over = false;
      const clock = mk('div', 'pl-mid'), word = mk('div', 'pl-big'), row = mk('div', 'pl-row'); word.style.cssText = 'font-size:4rem;min-height:1.4em'; root.append(clock, word, row);
      const bs = COLS.map(([n], i) => { const b = button(n, () => pickI(i), 'btn'); b.style.minWidth = '92px'; row.append(b); return b; });
      function next() { const w = rand(0, 3); let ink; do ink = rand(0, 3); while (ink === w && Math.random() < .8); cur = ink; word.textContent = COLS[w][0]; word.style.color = COLS[ink][1]; }
      function pickI(i) { if (over) return; if (i === cur) { score++; a.score(score); a.beep('ok'); } else { left -= 2; a.beep('lose'); } next(); }
      a.keys(k => { if (/^[1-4]$/.test(k)) pickI(+k - 1); });
      a.timer(() => { if (over) return; left -= .2; clock.textContent = Math.max(0, Math.ceil(left)) + ' seconds left'; if (left <= 0) { over = true; bs.forEach(b => { b.disabled = true; }); a.finish(score, { win: score > 0, title: 'Time', text: score + ' right' }); } }, 200);
      clock.textContent = '30 seconds left'; next(); a.score(0);
    }
  });

  /* ---------------- Count up (number order memory) ---------------- */
  Play.add({
    id: 'countup', name: 'Count Up', cat: 'brain', icon: 'binary', desc: 'Remember where the numbers were, then tap them in order.', how: 'Numbers appear on the grid. Tap 1 and the rest hide. Tap the squares in order from memory. Three strikes and the run ends.',
    goal: 9, goalName: 'Chimp Brain', goalText: 'Clear a Count Up round with 9 numbers.',
    play(root, a) {
      const C = 8, R = 5; let n = 4, strikes = 0, next = 1, hidden = false, over = false, cleared = 0;
      const wrap = mk('div', 'pl-cells'); wrap.style.cssText = `grid-template-columns:repeat(${C},1fr);max-width:560px;gap:6px`; root.append(wrap);
      const msg = mk('p', 'pl-mid'); root.append(msg);
      const cells = Array.from({ length: C * R }, (_, i) => { const c = mk('button', 'pl-cell'); c.type = 'button'; c.style.cssText = 'border-radius:12px;background:transparent;box-shadow:none;cursor:default'; c.disabled = true; c.addEventListener('click', () => tap(i)); wrap.append(c); return c; });
      const pos = {};
      function round() {
        next = 1; hidden = false; Object.keys(pos).forEach(k => delete pos[k]); cells.forEach(c => { c.textContent = ''; c.disabled = true; c.style.background = 'transparent'; });
        shuffle([...Array(C * R).keys()]).slice(0, n).forEach((p, k) => { pos[p] = k + 1; cells[p].textContent = k + 1; cells[p].style.background = 'var(--tile)'; cells[p].disabled = false; cells[p].style.cursor = 'pointer'; });
        msg.textContent = 'Strikes ' + strikes + '/3 · Tap 1 to begin';
      }
      function tap(i) {
        if (over || !(i in pos)) return; const v = pos[i];
        if (v === next) {
          a.beep('pop'); cells[i].style.background = 'transparent'; cells[i].textContent = ''; cells[i].disabled = true; delete pos[i];
          if (next === 1) { hidden = true; Object.keys(pos).forEach(k => { cells[k].textContent = ''; }); msg.textContent = 'Now tap 2'; } else msg.textContent = 'Now tap ' + (next + 1);
          next++; if (next > n) { cleared = n; a.score(n); a.beep('win'); n++; msg.textContent = 'Cleared'; a.after(round, 700); }
        } else {
          strikes++; a.beep('lose'); Object.keys(pos).forEach(k => { cells[k].textContent = pos[k]; });
          if (strikes >= 3) { over = true; a.after(() => a.finish(cleared, { win: cleared > 0, title: 'Three strikes', text: cleared ? 'You cleared up to ' + cleared + ' numbers' : 'No round cleared this time' }), 900); return; }
          msg.textContent = 'Strike ' + strikes + '/3 · here they were'; a.after(round, 1500);
        }
      }
      a.score(0); round();
    }
  });
})();
