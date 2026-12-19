/* District Games: casual (relaxed, quick, or just for fun). */
(() => {
  const { rand, pick, shuffle } = Play.util;
  const button = (label, fn, cls) => { const b = mk('button', cls || 'btn'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };

  /* ---------------- Whack-a-Mole ---------------- */
  Play.add({
    id: 'whack', name: 'Whack-a-Mole', cat: 'casual', icon: 'hand', desc: 'Tap the moles. Leave the bombs alone.', how: 'Tap each mole as it pops up. Tapping a bomb costs you 3 points. You have 30 seconds. Keys 1 to 9 hit the holes in the same layout as a phone keypad (7 8 9 on top).',
    goal: 25, goalName: 'Mole Patrol', goalText: 'Score 25 in one round of Whack-a-Mole.',
    play(root, a) {
      let left = 30, score = 0, over = false, spawn = 0; const holes = Array(9).fill(null);
      const wrap = mk('div', 'pl-cells'); wrap.style.cssText = 'grid-template-columns:repeat(3,1fr);max-width:380px;gap:12px'; root.append(wrap);
      const clock = mk('p', 'pl-mid'); root.append(clock); luSym('bomb');
      const bs = holes.map((_, i) => { const b = mk('button', 'pl-cell'); b.type = 'button'; b.style.cssText = 'border-radius:50%;background:#3a2f28;overflow:hidden;position:relative'; b.setAttribute('aria-label', 'Hole ' + (i + 1)); b.addEventListener('pointerdown', e => { e.preventDefault(); hit(i); }); wrap.append(b); return b; });
      const paint = i => { const b = bs[i], h = holes[i]; b.replaceChildren(); if (!h) return; const m = mk('span'); if (h.type === 'mole') { m.style.cssText = 'position:absolute;inset:14% 14% 0;border-radius:50% 50% 0 0;background:#8b5e3c'; const e1 = mk('i'), e2 = mk('i'), n = mk('i'); e1.style.cssText = 'position:absolute;left:28%;top:32%;width:11%;aspect-ratio:1;border-radius:50%;background:#1d1e20'; e2.style.cssText = e1.style.cssText.replace('left:28%', 'right:28%'); n.style.cssText = 'position:absolute;left:41%;top:52%;width:18%;height:14%;border-radius:50%;background:#e58f9b'; m.append(e1, e2, n); } else { m.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;color:#e5736a'; const ic = svg('i-bomb'); ic.style.cssText = 'width:52%;height:52%'; m.append(ic); } b.append(m); };
      function hit(i) {
        if (over) return; const h = holes[i]; if (!h) { a.beep('tick'); return; }
        if (h.type === 'mole') { score++; a.beep('pop'); } else { score = Math.max(0, score - 3); a.beep('lose'); }
        holes[i] = null; paint(i); a.score(score);
      }
      const PAD = [6, 7, 8, 3, 4, 5, 0, 1, 2]; a.keys(k => { if (/^[1-9]$/.test(k)) hit(PAD[+k - 1]); });
      a.timer(() => {
        if (over) return; left -= .1; clock.textContent = Math.max(0, Math.ceil(left)) + ' seconds left';
        const now = Date.now(); holes.forEach((h, i) => { if (h && h.until < now) { holes[i] = null; paint(i); } });
        spawn -= .1; if (spawn <= 0) { const free = holes.map((h, i) => h ? -1 : i).filter(i => i >= 0); if (free.length) { const i = pick(free), life = Math.max(550, 1200 - (30 - left) * 22); holes[i] = { type: Math.random() < .18 ? 'bomb' : 'mole', until: now + life }; paint(i); } spawn = Math.max(.25, .75 - (30 - left) * .015); }
        if (left <= 0) { over = true; a.finish(score, { win: score > 0, title: 'Time', text: score + ' point' + (score === 1 ? '' : 's') }); }
      }, 100);
      clock.textContent = '30 seconds left'; a.score(0);
    }
  });

  /* ---------------- Rock Paper Scissors ---------------- */
  Play.add({
    id: 'rps', name: 'Rock Paper Scissors', cat: 'casual', icon: 'scissors', desc: 'Outguess a computer that watches your habits.', how: 'Pick rock, paper or scissors. The computer studies what you tend to play. Win as many rounds as you can before losing 3. Keys R P S work too.',
    goal: 10, goalName: 'Mind Reader', goalText: 'Win 10 rounds of Rock Paper Scissors in one run.',
    play(root, a) {
      const M = [['Rock', 'mountain', 'r'], ['Paper', 'hand', 'p'], ['Scissors', 'scissors', 's']]; M.forEach(m => luSym(m[1])); let wins = 0, lives = 3, hist = [], over = false, trans = {}, freq = [0, 0, 0];
      const arena = mk('div', 'pl-row'), msg = mk('p', 'pl-mid'), row = mk('div', 'pl-row'); arena.style.cssText = 'gap:40px;min-height:140px'; root.append(arena, msg, row);
      const face = (i, who) => { const d = mk('div', 'pl-cell'); d.style.cssText = 'width:110px;border-radius:24px;flex-direction:column;gap:6px;font-size:.9rem;display:flex'; const s = svg('i-' + M[i][1]); s.style.cssText = 'width:44px;height:44px'; d.append(s, Object.assign(mk('span'), { textContent: who + ': ' + M[i][0] })); return d; };
      M.forEach(([n, ic], i) => { const b = mk('button', 'pl-cell'); b.type = 'button'; b.style.cssText = 'width:110px;border-radius:24px;flex-direction:column;gap:6px;font-size:.95rem;display:flex'; const s = svg('i-' + ic); s.style.cssText = 'width:36px;height:36px'; b.append(s, Object.assign(mk('span'), { textContent: n })); b.addEventListener('click', () => play(i)); row.append(b); });
      function predict() {
        const last = hist[hist.length - 1]; let guess;
        if (hist.length >= 2 && last != null && trans[last] && Math.random() < .75) { const t = trans[last]; guess = t.indexOf(Math.max(...t)); }
        else if (hist.length > 3 && Math.random() < .6) guess = freq.indexOf(Math.max(...freq)); else return rand(0, 2);
        return (guess + 1) % 3; /* what beats the guess */
      }
      function play(me) {
        if (over) return; const cp = predict(), r = (me - cp + 3) % 3; /* 0 draw, 1 win, 2 lose */
        const prev = hist[hist.length - 1]; if (prev != null) { trans[prev] = trans[prev] || [0, 0, 0]; trans[prev][me]++; } hist.push(me); freq[me]++;
        arena.replaceChildren(face(me, 'You'), face(cp, 'Computer'));
        if (r === 1) { wins++; a.score(wins); msg.textContent = 'You win this round'; a.beep('ok'); } else if (r === 2) { lives--; msg.textContent = 'The computer wins this round'; a.beep('lose'); } else msg.textContent = 'A draw';
        a.status('Lives ' + lives);
        if (lives <= 0) { over = true; a.after(() => a.finish(wins, { win: wins > 0, text: wins + ' round' + (wins === 1 ? '' : 's') + ' won' }), 800); }
      }
      a.keys(k => { const i = M.findIndex(m => m[2] === k); if (i >= 0) play(i); });
      msg.textContent = 'Make your pick'; a.score(0); a.status('Lives 3');
    }
  });

  /* ---------------- Pocket Mint (idle) ---------------- */
  Play.add({
    id: 'mint', name: 'Pocket Mint', cat: 'casual', icon: 'coins', desc: 'Click to mint coins, then buy machines that mint them for you.', how: 'Click the coin. Spend coins on upgrades that earn more per click or earn coins on their own. Your mint is saved in this browser and keeps its progress between visits (it only earns while this page is open).',
    goal: 5000, goalName: 'Small Fortune', goalText: 'Mint 5,000 coins in Pocket Mint.',
    play(root, a) {
      const KEY = 'district.pl.mint', U = [['Hand stamp', 'Earn +1 per click', 15, 0, 1.18, 'click'], ['Auto-minter', 'Mints 1 coin a second', 25, 1, 1.15], ['Coin press', 'Mints 5 a second', 150, 5, 1.15], ['Mini mint', 'Mints 25 a second', 900, 25, 1.15], ['District Bank', 'Mints 120 a second', 5200, 120, 1.15]];
      const st = Object.assign({ coins: 0, total: 0, own: [0, 0, 0, 0, 0] }, store.get(KEY, {})); if (!Array.isArray(st.own) || st.own.length !== 5) st.own = [0, 0, 0, 0, 0];
      const cost = i => Math.ceil(U[i][2] * Math.pow(U[i][4], st.own[i])), cps = () => U.reduce((s, u, i) => s + (u[5] ? 0 : u[3] * st.own[i]), 0), per = () => 1 + st.own[0];
      const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.floor(n).toLocaleString();
      const top = mk('div', 'pl-big'), sub = mk('p', 'pl-mid'), coin = mk('button', 'pl-cell'), list = mk('div'); luSym('coins');
      coin.type = 'button'; coin.setAttribute('aria-label', 'Mint a coin'); coin.style.cssText = 'width:150px;border-radius:50%;background:#e6cf5c;color:#6a5510;transition:transform .06s'; const ic = svg('i-coins'); ic.style.cssText = 'width:64px;height:64px'; coin.append(ic);
      list.style.cssText = 'display:grid;gap:8px;width:100%;max-width:460px'; root.append(top, sub, coin, list);
      const rows = U.map((u, i) => { const b = mk('button', 'pl-card'); b.type = 'button'; b.style.cssText = 'width:100%;justify-content:space-between'; const l = mk('span', 'pl-ct'), r = mk('b'); l.append(Object.assign(mk('b'), { textContent: u[0] }), Object.assign(mk('small'), { textContent: u[1] })); b.append(l, r); b.addEventListener('click', () => { const c = cost(i); if (st.coins >= c) { st.coins -= c; st.own[i]++; a.beep('ok'); paint(); save(); } else a.beep('lose'); }); list.append(b); return [b, r, l.lastChild]; });
      function paint() { top.textContent = fmt(st.coins) + ' coins'; sub.textContent = fmt(cps()) + ' a second · ' + per() + ' per click'; rows.forEach(([b, r], i) => { r.textContent = fmt(cost(i)) + ' · owned ' + st.own[i]; b.style.opacity = st.coins >= cost(i) ? '1' : '.55'; }); a.score(fmt(st.total)); }
      const save = () => store.set(KEY, st);
      coin.addEventListener('pointerdown', e => { e.preventDefault(); st.coins += per(); st.total += per(); coin.style.transform = 'scale(.93)'; a.after(() => { coin.style.transform = ''; }, 70); a.beep('tick'); paint(); });
      coin.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); coin.dispatchEvent(new Event('pointerdown')); } });
      let last = Date.now(), sv = 0, rp = 0;
      a.timer(() => { const now = Date.now(), dt = (now - last) / 1000; last = now; const g = cps() * dt; st.coins += g; st.total += g; paint(); if (++sv % 10 === 0) save(); if (++rp % 20 === 0) a.report(Math.floor(st.total), { quiet: true }); }, 250);
      paint(); a.report(Math.floor(st.total), { quiet: true });
      a.onLeave(save);
    }
  });

  /* ---------------- Higher or Lower ---------------- */
  Play.add({
    id: 'hilo', name: 'Higher or Lower', cat: 'casual', icon: 'spade', desc: 'Will the next card be higher or lower?', how: 'A card is showing. Guess whether the next one is higher or lower. Ace is low and King is high. A matching card is a push. One wrong guess ends the run. Keys: up arrow for higher, down arrow for lower.',
    goal: 8, goalName: 'Card Sense', goalText: 'Get 8 guesses right in a row in Higher or Lower.',
    play(root, a) {
      const RK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SU = [['spade', '#222'], ['heart', '#c4413a'], ['diamond', '#c4413a'], ['club', '#222']]; SU.forEach(s => luSym(s[0]));
      let deck = [], cur, streak = 0, over = false, busy = false;
      const mkDeck = () => shuffle(RK.flatMap((r, i) => SU.map(s => ({ r, v: i + 1, s }))));
      const card = c => { const d = mk('div'); d.style.cssText = `width:130px;height:184px;border-radius:14px;background:#f2f2ee;color:${c ? c.s[1] : '#222'};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:2.6rem;box-shadow:0 2px 0 rgba(0,0,0,.3)`; if (c) { d.append(Object.assign(mk('span'), { textContent: c.r })); const s = svg('i-' + c.s[0]); s.style.cssText = 'width:42px;height:42px;fill:currentColor'; d.append(s); } else d.textContent = '?'; return d; };
      const table = mk('div', 'pl-row'), msg = mk('p', 'pl-mid'), row = mk('div', 'pl-row'); table.style.gap = '24px'; root.append(table, msg, row);
      const hi = button('Higher', () => go(1), 'cta'), lo = button('Lower', () => go(-1), 'btn'); row.append(hi, lo);
      const draw = () => { if (deck.length < 3) deck = mkDeck(); return deck.pop(); };
      function go(dir) {
        if (over || busy) return; const nx = draw(); busy = true; table.replaceChildren(card(cur), card(nx));
        const cmp = Math.sign(nx.v - cur.v);
        if (cmp === 0) { msg.textContent = 'Same value: a push'; a.beep('tick'); }
        else if (cmp === dir) { streak++; a.score(streak); msg.textContent = 'Right'; a.beep('ok'); }
        else { over = true; msg.textContent = 'Wrong'; a.beep('lose'); hi.disabled = lo.disabled = true; a.after(() => a.finish(streak, { win: streak > 0, text: streak + ' right in a row' }), 900); return; }
        a.after(() => { cur = nx; table.replaceChildren(card(cur), card(null)); msg.textContent = 'Higher or lower?'; busy = false; }, 800);
      }
      a.keys(k => { if (k === 'ArrowUp') go(1); else if (k === 'ArrowDown') go(-1); });
      deck = mkDeck(); cur = draw(); table.replaceChildren(card(cur), card(null)); msg.textContent = 'Higher or lower?'; a.score(0);
    }
  });
})();
