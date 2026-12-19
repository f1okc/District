/* District Games: board games against the computer. */
(() => {
  const { rand, pick, shuffle } = Play.util;
  const button = (label, fn, cls) => { const b = mk('button', cls || 'btn'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };

  /* ---------------- Tic-Tac-Toe ---------------- */
  Play.add({
    id: 'tictactoe', name: 'Tic-Tac-Toe', cat: 'board', icon: 'x', desc: 'Beat the computer as long as you can. It learns as you win.', how: 'You are X. Win rounds to build a streak; a draw keeps you going; one loss ends the run. The computer plays better after every win.',
    goal: 4, goalName: 'Three in a Row', goalText: 'Win 4 rounds in a row in Tic-Tac-Toe.',
    play(root, a) {
      const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
      const win = b => { for (const [x, y, z] of L) if (b[x] && b[x] === b[y] && b[y] === b[z]) return b[x]; return b.every(Boolean) ? 'd' : 0; };
      function mm(b, p) { const w = win(b); if (w === 'O') return 1; if (w === 'X') return -1; if (w === 'd') return 0; let best = p === 'O' ? -2 : 2; b.forEach((v, i) => { if (v) return; b[i] = p; const s = mm(b, p === 'O' ? 'X' : 'O'); b[i] = 0; best = p === 'O' ? Math.max(best, s) : Math.min(best, s); }); return best; }
      function ai(b, wins) {
        const free = b.map((v, i) => v ? -1 : i).filter(i => i >= 0);
        if (Math.random() > Math.min(1, .3 + wins * .22)) return pick(free);
        let best = -2, mv = []; free.forEach(i => { b[i] = 'O'; const s = mm(b, 'X'); b[i] = 0; if (s > best) { best = s; mv = [i]; } else if (s === best) mv.push(i); }); return pick(mv);
      }
      let b = Array(9).fill(0), wins = 0, locked = false, over = false, first = true;
      const wrap = mk('div', 'pl-cells'); wrap.style.cssText = 'grid-template-columns:repeat(3,1fr);max-width:330px;gap:8px'; root.append(wrap);
      const msg = mk('p', 'pl-mid'); root.append(msg);
      const cs = b.map((_, i) => { const c = mk('button', 'pl-cell'); c.type = 'button'; c.style.cssText = 'font-size:3rem;border-radius:16px'; c.setAttribute('aria-label', 'Square ' + (i + 1)); c.addEventListener('click', () => tap(i)); wrap.append(c); return c; });
      const paint = () => cs.forEach((c, i) => { c.textContent = b[i] || ''; c.style.color = b[i] === 'X' ? '#5ab0e0' : '#e5736a'; c.disabled = !!b[i] || locked || over; });
      function endRound(w) {
        locked = true;
        if (w === 'X') { wins++; a.score(wins); msg.textContent = 'You won this round'; a.beep('win'); a.after(fresh, 1100); }
        else if (w === 'd') { msg.textContent = 'A draw. Next round'; a.beep('ok'); a.after(fresh, 1100); }
        else { over = true; paint(); a.beep('lose'); msg.textContent = 'The computer won'; a.after(() => a.finish(wins, { win: wins > 0, text: wins + ' round' + (wins === 1 ? '' : 's') + ' won in a row' }), 800); }
        paint();
      }
      function tap(i) { if (locked || over || b[i]) return; b[i] = 'X'; a.beep('tick'); let w = win(b); if (w) { endRound(w); return; } locked = true; paint(); a.after(() => { b[ai(b, wins)] = 'O'; a.beep('hit'); w = win(b); locked = false; if (w) endRound(w); else paint(); }, 380); }
      function fresh() { b = Array(9).fill(0); locked = false; msg.textContent = 'Your move'; first = !first; if (!first) { locked = true; a.after(() => { b[ai(b, wins)] = 'O'; locked = false; paint(); }, 450); } paint(); }
      first = false; fresh(); a.score(0);
    }
  });

  /* ---------------- Connect Four ---------------- */
  Play.add({
    id: 'connect4', name: 'Connect Four', cat: 'board', icon: 'circle-dot', desc: 'Line up four discs before the computer does.', how: 'Click a column to drop a disc. Get four in a row in any direction. Beat the computer to build a streak; it thinks further ahead after each win.',
    goal: 3, goalName: 'Four Wins', goalText: 'Win 3 games in a row in Connect Four.',
    play(root, a) {
      const R = 6, C = 7;
      const wins4 = b => { for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const p = b[r * C + c]; if (!p) continue; for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { let k = 1; while (k < 4) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= R || cc < 0 || cc >= C || b[rr * C + cc] !== p) break; k++; } if (k === 4) return p; } } return b.every(Boolean) ? 3 : 0; };
      const drop = (b, c, p) => { for (let r = R - 1; r >= 0; r--) if (!b[r * C + c]) { b[r * C + c] = p; return r; } return -1; };
      const cols = b => [3, 2, 4, 1, 5, 0, 6].filter(c => !b[c]);
      const evalB = b => { let s = 0; const win = (cells) => { const m = cells.filter(x => x === 2).length, h = cells.filter(x => x === 1).length, e = cells.filter(x => !x).length; if (m && h) return 0; if (m === 3 && e === 1) return 5; if (m === 2 && e === 2) return 2; if (h === 3 && e === 1) return -6; if (h === 2 && e === 2) return -2; return 0; }; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (c === 3) s += b[r * C + c] === 2 ? 3 : b[r * C + c] === 1 ? -3 : 0; for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const cells = []; for (let k = 0; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= R || cc < 0 || cc >= C) break; cells.push(b[rr * C + cc]); } if (cells.length === 4) s += win(cells); } } return s; };
      function mm(b, d, al, be, mx) { const w = wins4(b); if (w === 2) return 1e4 + d; if (w === 1) return -1e4 - d; if (w === 3) return 0; if (!d) return evalB(b); let best = mx ? -1e9 : 1e9; for (const c of cols(b)) { const nb = b.slice(); drop(nb, c, mx ? 2 : 1); const s = mm(nb, d - 1, al, be, !mx); if (mx) { best = Math.max(best, s); al = Math.max(al, s); } else { best = Math.min(best, s); be = Math.min(be, s); } if (al >= be) break; } return best; }
      function aiMove(b, wins) { const depth = 2 + Math.min(wins, 3); if (Math.random() < .12 - wins * .03) return pick(cols(b)); let best = -1e9, mv = []; for (const c of cols(b)) { const nb = b.slice(); drop(nb, c, 2); const s = mm(nb, depth - 1, -1e9, 1e9, false); if (s > best) { best = s; mv = [c]; } else if (s === best) mv.push(c); } return pick(mv); }
      let b = Array(R * C).fill(0), wins = 0, locked = false, over = false;
      const wrap = mk('div'); wrap.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:6px;width:100%;max-width:420px;padding:10px;border-radius:18px;background:#2c4a66'; root.append(wrap);
      const msg = mk('p', 'pl-mid'); root.append(msg);
      const colEls = Array.from({ length: C }, (_, c) => { const d = mk('button'); d.type = 'button'; d.setAttribute('aria-label', 'Column ' + (c + 1)); d.style.cssText = 'display:grid;gap:6px;padding:0;border:0;background:transparent;cursor:pointer'; d.addEventListener('click', () => tap(c)); wrap.append(d); return d; });
      const paint = () => colEls.forEach((d, c) => { d.replaceChildren(...Array.from({ length: R }, (_, r) => { const s = mk('span'); const v = b[r * C + c]; s.style.cssText = `aspect-ratio:1;border-radius:50%;display:block;background:${v === 1 ? '#e5736a' : v === 2 ? '#e6cf5c' : '#1d2c3b'}`; return s; })); d.disabled = locked || over || !!b[c]; });
      function finishRound(w) {
        locked = true;
        if (w === 1) { wins++; a.score(wins); msg.textContent = 'You win this game'; a.beep('win'); a.after(fresh, 1300); }
        else if (w === 3) { msg.textContent = 'Board full: a draw'; a.beep('ok'); a.after(fresh, 1300); }
        else { over = true; msg.textContent = 'The computer connected four'; a.beep('lose'); a.after(() => a.finish(wins, { win: wins > 0, text: wins + ' game' + (wins === 1 ? '' : 's') + ' won in a row' }), 900); }
        paint();
      }
      function tap(c) { if (locked || over || b[c]) return; drop(b, c, 1); a.beep('tick'); let w = wins4(b); paint(); if (w) { finishRound(w); return; } locked = true; paint(); a.after(() => { drop(b, aiMove(b, wins), 2); a.beep('hit'); w = wins4(b); locked = false; paint(); if (w) finishRound(w); }, 450); }
      function fresh() { b = Array(R * C).fill(0); locked = false; msg.textContent = 'You are red. Click a column'; paint(); }
      fresh(); a.score(0);
    }
  });

  /* ---------------- Reversi ---------------- */
  Play.add({
    id: 'reversi', name: 'Reversi', cat: 'board', icon: 'circle', desc: 'Flip the computer’s discs by trapping them between yours.', how: 'You are the light discs. Place a disc so it traps a line of dark discs between two of yours; they flip. Dots show legal squares. Whoever has more discs at the end wins. Corners are strong.',
    goal: 40, goalName: 'Board Control', goalText: 'Win Reversi with 40 discs or more.',
    play(root, a) {
      const N = 8, DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      const W = [[100, -20, 10, 5, 5, 10, -20, 100], [-20, -50, -2, -2, -2, -2, -50, -20], [10, -2, 1, 1, 1, 1, -2, 10], [5, -2, 1, 0, 0, 1, -2, 5], [5, -2, 1, 0, 0, 1, -2, 5], [10, -2, 1, 1, 1, 1, -2, 10], [-20, -50, -2, -2, -2, -2, -50, -20], [100, -20, 10, 5, 5, 10, -20, 100]].flat();
      const flips = (b, i, p) => { if (b[i]) return []; const x = i % N, y = (i / N) | 0, out = []; for (const [dx, dy] of DIRS) { const line = []; let X = x + dx, Y = y + dy; while (X >= 0 && Y >= 0 && X < N && Y < N && b[Y * N + X] === 3 - p) { line.push(Y * N + X); X += dx; Y += dy; } if (line.length && X >= 0 && Y >= 0 && X < N && Y < N && b[Y * N + X] === p) out.push(...line); } return out; };
      const moves = (b, p) => b.map((_, i) => i).filter(i => flips(b, i, p).length);
      const apply = (b, i, p) => { const f = flips(b, i, p); const nb = b.slice(); nb[i] = p; f.forEach(k => { nb[k] = p; }); return nb; };
      const val = (b, p) => b.reduce((s, v, i) => s + (v === p ? W[i] : v ? -W[i] : 0), 0);
      function aiPick(b) {
        let best = -1e9, mv = [];
        moves(b, 2).forEach(i => {
          const nb = apply(b, i, 2), rep = moves(nb, 1); let s = val(nb, 2);
          if (rep.length) s -= Math.max(...rep.map(j => val(apply(nb, j, 1), 1))) * .5; else s += 60;
          s += (Math.random() - .5) * 6; if (s > best) { best = s; mv = [i]; }
        });
        return mv[0];
      }
      let b = Array(N * N).fill(0); b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2; let turn = 1, over = false;
      const wrap = mk('div', 'pl-cells'); wrap.style.cssText = 'grid-template-columns:repeat(8,1fr);max-width:440px;gap:3px;padding:6px;border-radius:14px;background:#2f5a46'; root.append(wrap);
      const msg = mk('p', 'pl-mid'); root.append(msg);
      const cs = b.map((_, i) => { const c = mk('button', 'pl-cell'); c.type = 'button'; c.style.cssText = 'border-radius:6px;background:#3b7058;display:grid;place-items:center;padding:0'; c.setAttribute('aria-label', 'Square ' + (i + 1)); c.addEventListener('click', () => tap(i)); wrap.append(c); return c; });
      const count = p => b.filter(v => v === p).length;
      function paint() {
        const lm = new Set(turn === 1 && !over ? moves(b, 1) : []);
        cs.forEach((c, i) => { c.replaceChildren(); const d = mk('span'); if (b[i]) { d.style.cssText = `width:78%;aspect-ratio:1;border-radius:50%;display:block;background:${b[i] === 1 ? '#f2f2ee' : '#232526'};box-shadow:0 1px 0 rgba(0,0,0,.35)`; c.append(d); } else if (lm.has(i)) { d.style.cssText = 'width:22%;aspect-ratio:1;border-radius:50%;display:block;background:rgba(255,255,255,.35)'; c.append(d); } c.disabled = !lm.has(i); });
        a.score(count(1)); a.status('You ' + count(1) + ' · Computer ' + count(2));
      }
      function end() { over = true; paint(); const me = count(1), cp = count(2), w = me > cp; a.beep(w ? 'win' : 'lose'); msg.textContent = w ? 'You win' : me === cp ? 'A tie' : 'The computer wins'; a.after(() => a.finish(me, { win: w, title: w ? 'You win' : me === cp ? 'A tie' : 'The computer wins', text: me + ' to ' + cp }), 700); }
      function step() {
        if (over) return;
        if (!moves(b, turn).length) { const other = 3 - turn; if (!moves(b, other).length) { end(); return; } msg.textContent = (turn === 1 ? 'You have no move. ' : 'The computer has no move. ') + 'Passing'; turn = other; a.after(step, 900); paint(); return; }
        if (turn === 2) { msg.textContent = 'The computer is thinking…'; paint(); a.after(() => { b = apply(b, aiPick(b), 2); a.beep('hit'); turn = 1; msg.textContent = 'Your move'; paint(); a.after(step, 50); }, 600); }
        else { msg.textContent = 'Your move'; paint(); }
      }
      function tap(i) { if (turn !== 1 || over || !flips(b, i, 1).length) return; b = apply(b, i, 1); a.beep('pop'); turn = 2; paint(); a.after(step, 250); }
      step();
    }
  });

  /* ---------------- Pig ---------------- */
  Play.add({
    id: 'pig', name: 'Pig Dice', cat: 'board', icon: 'dices', desc: 'Push your luck: first to 100 wins.', how: 'On your turn, roll as many times as you like and add the rolls up. Roll a 1 and you lose the turn’s points. Press Hold to bank them. First to 100 wins. Space rolls, H holds.',
    lower: true, fmt: v => v + ' turns', goal: 13, goalName: 'Lucky Streak', goalText: 'Win Pig Dice in 13 of your turns or fewer.',
    play(root, a) {
      let me = 0, cp = 0, pot = 0, turns = 0, mine = true, over = false, busy = false;
      const sc = mk('div', 'pl-row'), die = mk('div', 'pl-cell'), msg = mk('p', 'pl-mid'), row = mk('div', 'pl-row');
      sc.style.cssText = 'gap:24px;font-size:1.1rem'; die.style.cssText = 'width:96px;font-size:2.8rem;border-radius:20px'; die.textContent = '?';
      const roll = button('Roll', () => doRoll(), 'cta'), hold = button('Hold', () => doHold(), 'btn'); row.append(roll, hold); root.append(sc, die, msg, row);
      const paint = () => { sc.textContent = ''; sc.append(Object.assign(mk('span'), { textContent: 'You ' + me }), Object.assign(mk('span'), { textContent: 'Computer ' + cp }), Object.assign(mk('span', 'pl-pill'), { textContent: (mine ? 'Your' : 'Computer’s') + ' turn total ' + pot })); roll.disabled = hold.disabled = !mine || over || busy; a.score(me); };
      function turnEnd(lost) { pot = 0; mine = !mine; paint(); if (!mine) a.after(cpTurn, 700); else msg.textContent = lost ? 'Your turn' : 'Your turn: roll'; }
      function doRoll() {
        if (!mine || over || busy) return; const d = rand(1, 6); die.textContent = d; a.beep('tick');
        if (d === 1) { msg.textContent = 'You rolled a 1. Turn lost'; a.beep('lose'); pot = 0; turns++; busy = true; paint(); a.after(() => { busy = false; turnEnd(true); }, 900); } else { pot += d; msg.textContent = 'You rolled ' + d; paint(); if (me + pot >= 100) doHold(); }
      }
      function doHold() { if (!mine || over || busy) return; me += pot; turns++; msg.textContent = 'You banked ' + pot; a.beep('ok'); if (me >= 100) { over = true; paint(); a.beep('win'); a.after(() => a.finish(turns, { title: 'You win', text: 'You reached 100 in ' + turns + ' turn' + (turns === 1 ? '' : 's') }), 600); return; } turnEnd(false); }
      function cpTurn() {
        if (over) return; msg.textContent = 'The computer is rolling…'; let t = 0; const go = () => {
          if (over) return; const d = rand(1, 6); die.textContent = d;
          if (d === 1) { msg.textContent = 'The computer rolled a 1'; pot = 0; a.beep('ok'); paint(); a.after(() => { mine = true; pot = 0; paint(); msg.textContent = 'Your turn: roll'; }, 900); return; }
          pot += d; t++; paint();
          if (pot >= 20 || cp + pot >= 100 || t >= 6) { cp += pot; msg.textContent = 'The computer banked ' + pot; if (cp >= 100) { over = true; paint(); a.beep('lose'); a.after(() => a.finish(turns, { win: false, title: 'The computer wins', text: 'It reached 100 first' }), 700); return; } a.after(() => { pot = 0; mine = true; paint(); msg.textContent = 'Your turn: roll'; }, 900); return; }
          a.after(go, 600);
        }; a.after(go, 500);
      }
      a.keys(k => { if (k === ' ') doRoll(); else if (k === 'h') doHold(); });
      msg.textContent = 'Your turn: roll'; paint();
    }
  });
})();
