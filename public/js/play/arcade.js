/* District Games: arcade (things that move). Each game calls Play.add({...}); see js/25-playables.js for what a game gets. */
(() => {
  const { rand, pick, clamp } = Play.util;
  const PAL = ['#e5736a', '#e8a65a', '#e6cf5c', '#6cc38a', '#5ab0e0', '#8f86e0', '#d97fc0'];
  const rr = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };

  /* ---------------- Snake ---------------- */
  Play.add({
    id: 'snake', name: 'Snake', cat: 'arcade', icon: 'worm', desc: 'Eat, grow, and don’t bite yourself.', how: 'Arrow keys or WASD to steer. On a touch screen, swipe on the board.',
    goal: 25, goalName: 'Snake Charmer', goalText: 'Eat 25 apples in one round of Snake.',
    play(root, a) {
      const N = 20, S = 24, cv = a.canvas(N * S, N * S), g = cv.g, T = a.theme, V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const KEY = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
      let sn = [[10, 10], [9, 10], [8, 10]], dir = 'right', q = [], food, score = 0, acc = 0, dead = false;
      const place = () => { do food = [rand(0, N - 1), rand(0, N - 1)]; while (sn.some(c => c[0] === food[0] && c[1] === food[1])); };
      const turn = m => { const l = q.length ? q[q.length - 1] : dir; if (V[m][0] + V[l][0] === 0 && V[m][1] + V[l][1] === 0) return; if (m !== l && q.length < 3) q.push(m); };
      a.keys(k => { if (KEY[k]) turn(KEY[k]); }); a.swipe(cv.c, turn); place();
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, N * S, N * S);
        g.fillStyle = 'rgba(255,255,255,.035)'; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + y) % 2) g.fillRect(x * S, y * S, S, S);
        g.fillStyle = '#e5736a'; g.beginPath(); g.arc(food[0] * S + S / 2, food[1] * S + S / 2, S * .36, 0, 7); g.fill();
        sn.forEach((c, i) => rr(g, c[0] * S + 1, c[1] * S + 1, S - 2, S - 2, i ? 6 : 9, i ? '#6cc38a' : '#9ae0b4'));
      }
      function tick() {
        if (q.length) dir = q.shift();
        const h = [sn[0][0] + V[dir][0], sn[0][1] + V[dir][1]];
        if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || sn.some((c, i) => i < sn.length - 1 && c[0] === h[0] && c[1] === h[1])) { dead = true; a.beep('lose'); a.finish(score, { win: score > 0, text: 'You ate ' + score + ' apple' + (score === 1 ? '' : 's') }); return; }
        sn.unshift(h);
        if (h[0] === food[0] && h[1] === food[1]) { score++; a.score(score); a.beep('ok'); place(); } else sn.pop();
      }
      draw();
      a.ready('Press an arrow key or tap to start', () => a.loop(dt => { if (dead) return; acc += dt; const iv = Math.max(.065, .15 - score * .003); while (acc >= iv && !dead) { acc -= iv; tick(); } draw(); }));
    }
  });

  /* ---------------- Breakout ---------------- */
  Play.add({
    id: 'breakout', name: 'Brick Breaker', cat: 'arcade', icon: 'brick-wall', desc: 'Bounce the ball and clear every brick.', how: 'Move the mouse or finger, or use the left and right arrow keys. Click, tap or press space to launch the ball.',
    goal: 600, goalName: 'Wall Crusher', goalText: 'Score 600 points in Brick Breaker.',
    play(root, a) {
      const W = 480, H = 520, cv = a.canvas(W, H), g = cv.g, T = a.theme, held = a.keys((k) => { if (k === ' ') launch(); });
      const cols = 10, rows = 6, bw = (W - 20) / cols, bh = 20, pw = 88;
      let px = W / 2, bricks = [], ball, lives = 3, score = 0, speed = 300, stuck = true, level = 1, over = false;
      const build = () => { bricks = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) bricks.push({ x: 12 + c * bw, y: 56 + r * (bh + 4), w: bw - 4, h: bh, c: PAL[r % PAL.length] }); };
      const reset = () => { stuck = true; ball = { x: px, y: H - 52, vx: 0, vy: 0, r: 7 }; };
      function launch() { if (!stuck || over) return; stuck = false; const an = (rand(-25, 25)) * Math.PI / 180; ball.vx = Math.sin(an) * speed; ball.vy = -Math.cos(an) * speed; }
      build(); reset(); a.status('Lives 3');
      a.on(cv.c, 'pointermove', e => { px = clamp(cv.pointer(e).x, pw / 2, W - pw / 2); });
      a.on(cv.c, 'pointerdown', e => { px = clamp(cv.pointer(e).x, pw / 2, W - pw / 2); launch(); });
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        bricks.forEach(b => rr(g, b.x, b.y, b.w, b.h, 5, b.c));
        rr(g, px - pw / 2, H - 34, pw, 12, 6, T.text);
        g.fillStyle = T.text; g.beginPath(); g.arc(ball.x, ball.y, ball.r, 0, 7); g.fill();
        if (stuck) { g.fillStyle = T.muted; g.font = '600 14px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('Click or press space to launch', W / 2, H - 72); }
      }
      a.loop(dt => {
        if (over) return;
        if (held.has('ArrowLeft') || held.has('a')) px -= 460 * dt; if (held.has('ArrowRight') || held.has('d')) px += 460 * dt; px = clamp(px, pw / 2, W - pw / 2);
        if (stuck) { ball.x = px; ball.y = H - 42; draw(); return; }
        const steps = Math.ceil(speed * dt / 5);
        for (let i = 0; i < steps; i++) {
          ball.x += ball.vx * dt / steps; ball.y += ball.vy * dt / steps;
          if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); } if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
          if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
          if (ball.vy > 0 && ball.y + ball.r >= H - 34 && ball.y < H - 20 && Math.abs(ball.x - px) <= pw / 2 + ball.r) {
            const an = clamp((ball.x - px) / (pw / 2), -1, 1) * 62 * Math.PI / 180; ball.vx = Math.sin(an) * speed; ball.vy = -Math.cos(an) * speed; ball.y = H - 34 - ball.r; a.beep('hit');
          }
          for (let j = 0; j < bricks.length; j++) {
            const b = bricks[j], cx = clamp(ball.x, b.x, b.x + b.w), cy = clamp(ball.y, b.y, b.y + b.h), dx = ball.x - cx, dy = ball.y - cy;
            if (dx * dx + dy * dy < ball.r * ball.r) {
              if (Math.abs(dx) > Math.abs(dy)) ball.vx = -ball.vx; else ball.vy = -ball.vy;
              bricks.splice(j, 1); score += 10; a.score(score); a.beep('pop'); speed = Math.min(560, speed + 3);
              const m = Math.hypot(ball.vx, ball.vy) || 1; ball.vx *= speed / m; ball.vy *= speed / m; break;
            }
          }
        }
        if (!bricks.length) { level++; build(); reset(); speed = Math.max(300, speed - 40); a.status('Lives ' + lives + ' · Level ' + level); a.beep('win'); }
        if (ball.y > H + 20) { lives--; a.status('Lives ' + lives + (level > 1 ? ' · Level ' + level : '')); a.beep('lose'); if (lives <= 0) { over = true; draw(); a.finish(score, { win: score > 0, text: score + ' points' + (level > 1 ? ' · reached level ' + level : '') }); return; } reset(); }
        draw();
      });
    }
  });

  /* ---------------- Pong ---------------- */
  Play.add({
    id: 'pong', name: 'Pong Rally', cat: 'arcade', icon: 'circle-dot', desc: 'Beat a computer that gets quicker with every point.', how: 'Move the mouse or finger up and down, or use W and S (or the arrow keys). You have 3 lives.',
    goal: 8, goalName: 'Rally Master', goalText: 'Win 8 points in Pong Rally.',
    play(root, a) {
      const W = 640, H = 400, cv = a.canvas(W, H), g = cv.g, T = a.theme, held = a.keys(), ph = 78;
      let py = H / 2, ay = H / 2, ball, score = 0, lives = 3, aiSp = 215, over = false, wait = 0;
      const serve = dir => { const an = rand(-30, 30) * Math.PI / 180; ball = { x: W / 2, y: H / 2, v: 330, vx: Math.cos(an) * dir, vy: Math.sin(an) }; wait = .8; };
      serve(1); a.status('Lives 3');
      a.on(cv.c, 'pointermove', e => { py = clamp(cv.pointer(e).y, ph / 2, H - ph / 2); });
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.12)'; for (let y = 8; y < H; y += 24) g.fillRect(W / 2 - 2, y, 4, 12);
        rr(g, 16, py - ph / 2, 10, ph, 5, T.text); rr(g, W - 26, ay - ph / 2, 10, ph, 5, '#e5736a');
        g.fillStyle = T.text; g.beginPath(); g.arc(ball.x, ball.y, 8, 0, 7); g.fill();
      }
      a.ready('Click, tap or press a key to start', () => a.loop(dt => {
        if (over) return;
        if (held.has('w') || held.has('ArrowUp')) py -= 380 * dt; if (held.has('s') || held.has('ArrowDown')) py += 380 * dt; py = clamp(py, ph / 2, H - ph / 2);
        const tgt = wait > 0 ? H / 2 : ball.y + (ball.vx > 0 ? 0 : (H / 2 - ball.y) * .6); const d = tgt - ay; ay += clamp(d, -aiSp * dt, aiSp * dt); ay = clamp(ay, ph / 2, H - ph / 2);
        if (wait > 0) { wait -= dt; draw(); return; }
        ball.x += ball.vx * ball.v * dt; ball.y += ball.vy * ball.v * dt;
        if (ball.y < 8) { ball.y = 8; ball.vy = Math.abs(ball.vy); } if (ball.y > H - 8) { ball.y = H - 8; ball.vy = -Math.abs(ball.vy); }
        if (ball.vx < 0 && ball.x - 8 <= 26 && ball.x > 10 && Math.abs(ball.y - py) <= ph / 2 + 6) { const r = clamp((ball.y - py) / (ph / 2), -1, 1) * 55 * Math.PI / 180; ball.v = Math.min(640, ball.v + 22); ball.vx = Math.cos(r); ball.vy = Math.sin(r); ball.x = 34; a.beep('hit'); }
        if (ball.vx > 0 && ball.x + 8 >= W - 26 && ball.x < W - 10 && Math.abs(ball.y - ay) <= ph / 2 + 6) { const r = clamp((ball.y - ay) / (ph / 2), -1, 1) * 55 * Math.PI / 180; ball.vx = -Math.cos(r); ball.vy = Math.sin(r); ball.x = W - 34; a.beep('hit'); }
        if (ball.x > W + 10) { score++; a.score(score); aiSp = Math.min(470, aiSp + 16); a.beep('ok'); serve(-1); }
        if (ball.x < -10) { lives--; a.status('Lives ' + lives); a.beep('lose'); if (lives <= 0) { over = true; draw(); a.finish(score, { win: score > 0, text: 'You won ' + score + ' point' + (score === 1 ? '' : 's') }); return; } serve(1); }
        draw();
      }));
      draw();
    }
  });

  /* ---------------- Flap ---------------- */
  Play.add({
    id: 'flap', name: 'Flap', cat: 'arcade', icon: 'bird', desc: 'Tap to flap through the gaps.', how: 'Click, tap or press space (or the up arrow) to flap.',
    goal: 15, goalName: 'High Flyer', goalText: 'Pass 15 gaps in Flap.',
    play(root, a) {
      const W = 360, H = 540, cv = a.canvas(W, H), g = cv.g, T = a.theme, G = H - 56;
      let y = H / 2, v = 0, pipes = [], t = 0, score = 0, dead = false, started = false, gap = 160;
      const flap = () => { if (dead) return; started = true; v = -400; a.beep('pop'); };
      a.keys(k => { if (k === ' ' || k === 'ArrowUp' || k === 'w') flap(); }); a.on(cv.c, 'pointerdown', flap);
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        pipes.forEach(p => { rr(g, p.x, -10, 54, p.top + 10, 8, '#6cc38a'); rr(g, p.x, p.top + gap, 54, G - p.top - gap + 10, 8, '#6cc38a'); });
        g.fillStyle = T.tile; g.fillRect(0, G, W, H - G);
        g.save(); g.translate(86, y); g.rotate(clamp(v / 700, -.5, .9)); rr(g, -15, -12, 30, 24, 9, '#e8a65a'); g.fillStyle = '#1d1e20'; g.beginPath(); g.arc(7, -4, 3, 0, 7); g.fill(); rr(g, 10, 2, 12, 6, 3, '#e5736a'); g.restore();
        g.fillStyle = T.text; g.font = '800 40px system-ui,sans-serif'; g.textAlign = 'center'; g.globalAlpha = .85; g.fillText(score, W / 2, 70); g.globalAlpha = 1;
        if (!started) { g.fillStyle = T.muted; g.font = '600 15px system-ui,sans-serif'; g.fillText('Tap, click or press space', W / 2, H / 2 + 70); }
      }
      a.loop(dt => {
        if (dead) return;
        if (started) {
          v += 1450 * dt; y += v * dt; t += dt;
          if (t > 1.45) { t = 0; pipes.push({ x: W + 10, top: rand(70, G - gap - 70), pass: false }); }
          pipes.forEach(p => { p.x -= 150 * dt; if (!p.pass && p.x + 54 < 86 - 15) { p.pass = true; score++; a.score(score); a.beep('ok'); gap = Math.max(128, gap - 2); } });
          pipes = pipes.filter(p => p.x > -70);
          const hit = pipes.some(p => 86 + 13 > p.x && 86 - 13 < p.x + 54 && (y - 11 < p.top || y + 11 > p.top + gap));
          if (hit || y + 12 > G || y < -20) { dead = true; draw(); a.beep('lose'); a.finish(score, { win: score > 0, text: 'You passed ' + score + ' gap' + (score === 1 ? '' : 's') }); return; }
        } else y = H / 2 + Math.sin(performance.now() / 260) * 8;
        draw();
      });
    }
  });

  /* ---------------- Hurdle (runner) ---------------- */
  Play.add({
    id: 'hurdle', name: 'Hurdle Run', cat: 'arcade', icon: 'footprints', desc: 'Jump the blocks and keep running.', how: 'Click, tap or press space or the up arrow to jump. Hold a little longer for a higher jump.',
    goal: 400, goalName: 'Marathoner', goalText: 'Run 400 in Hurdle Run.',
    play(root, a) {
      const W = 720, H = 260, GY = 200, cv = a.canvas(W, H), g = cv.g, T = a.theme;
      let y = GY, vy = 0, obs = [], dist = 0, speed = 300, next = 500, dead = false, started = false, held = false, tick = 0;
      const jump = () => { if (dead) return; started = true; if (y >= GY - 1) { vy = -640; held = true; a.beep('pop'); } };
      a.keys((k) => { if (k === ' ' || k === 'ArrowUp' || k === 'w') jump(); }, (k) => { if (k === ' ' || k === 'ArrowUp' || k === 'w') held = false; });
      a.on(cv.c, 'pointerdown', jump); a.on(window, 'pointerup', () => { held = false; });
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        g.fillStyle = T.tile; g.fillRect(0, GY + 1, W, H - GY); g.fillStyle = T.line; for (let x = -(dist % 60); x < W; x += 60) g.fillRect(x, GY + 14, 28, 3);
        obs.forEach(o => rr(g, o.x, GY - o.h, o.w, o.h, 4, '#e5736a'));
        rr(g, 80, y - 44, 34, 44, 9, T.text); g.fillStyle = '#1d1e20'; g.fillRect(100, y - 34, 5, 7);
        g.fillStyle = T.muted; g.font = '700 16px system-ui,sans-serif'; g.textAlign = 'right'; g.fillText(Math.floor(dist / 10), W - 16, 28);
        if (!started) { g.textAlign = 'center'; g.fillText('Click, tap or press space to run', W / 2, 90); }
      }
      a.loop(dt => {
        if (dead) return;
        if (started) {
          speed = Math.min(720, 300 + dist / 18); dist += speed * dt; tick += dt;
          vy += (held && vy < 0 ? 1100 : 2200) * dt; y = Math.min(GY, y + vy * dt); if (y >= GY) { y = GY; vy = 0; }
          next -= speed * dt; if (next <= 0) { const n = Math.random() < .3 ? 2 : 1; for (let i = 0; i < n; i++) obs.push({ x: W + 20 + i * 38, w: rand(20, 32), h: rand(32, 60) }); next = rand(300, 520) + speed * .45; }
          obs.forEach(o => { o.x -= speed * dt; }); obs = obs.filter(o => o.x > -60);
          if (obs.some(o => 84 < o.x + o.w - 3 && 110 > o.x + 3 && y > GY - o.h + 4)) { dead = true; draw(); a.beep('lose'); const s = Math.floor(dist / 10); a.score(s); a.finish(s, { win: s > 20, text: 'You ran ' + s }); return; }
          a.score(Math.floor(dist / 10));
        }
        draw();
      });
    }
  });

  /* ---------------- Stack ---------------- */
  Play.add({
    id: 'stack', name: 'Tower Stack', cat: 'arcade', icon: 'layers', desc: 'Drop each slab right on top of the last.', how: 'Click, tap or press space to drop the moving slab. Lining it up exactly keeps it full size.',
    goal: 20, goalName: 'Skyscraper', goalText: 'Stack 20 floors in Tower Stack.',
    play(root, a) {
      const W = 360, H = 560, FH = 26, cv = a.canvas(W, H), g = cv.g, T = a.theme;
      let floors = [{ x: 80, w: 200 }], cur, dir = 1, sp = 150, cam = 0, falls = [], dead = false, perfect = 0, msg = '', msgT = 0;
      const spawn = () => { const l = floors[floors.length - 1]; cur = { x: dir > 0 ? -l.w : W, w: l.w }; };
      spawn();
      function drop() {
        if (dead) return; const l = floors[floors.length - 1], ov = Math.min(cur.x + cur.w, l.x + l.w) - Math.max(cur.x, l.x);
        if (ov <= 2) { falls.push({ x: cur.x, w: cur.w, y: (floors.length + 1) * FH, v: 0 }); dead = true; a.beep('lose'); const s = floors.length - 1; a.after(() => a.finish(s, { win: s > 0, text: s + ' floor' + (s === 1 ? '' : 's') }), 600); return; }
        if (Math.abs(cur.x - l.x) < 4) { floors.push({ x: l.x, w: l.w }); perfect++; msg = perfect > 1 ? 'Perfect ×' + perfect : 'Perfect'; msgT = .8; if (perfect >= 3) { const nw = Math.min(200, l.w + 8); floors[floors.length - 1].w = nw; floors[floors.length - 1].x = l.x - (nw - l.w) / 2; } a.beep('win'); }
        else {
          perfect = 0; const nx = Math.max(cur.x, l.x);
          if (cur.x < l.x) falls.push({ x: cur.x, w: l.x - cur.x, y: (floors.length + 1) * FH, v: 0 }); else falls.push({ x: l.x + l.w, w: cur.x + cur.w - (l.x + l.w), y: (floors.length + 1) * FH, v: 0 });
          floors.push({ x: nx, w: ov }); a.beep('ok');
        }
        a.score(floors.length - 1); sp = Math.min(380, 150 + floors.length * 5); dir = -dir; spawn();
      }
      a.keys(k => { if (k === ' ' || k === 'ArrowDown') drop(); }); a.on(cv.c, 'pointerdown', drop);
      const col = i => `hsl(${(i * 14 + 200) % 360} 55% 62%)`;
      a.loop(dt => {
        if (!dead) { cur.x += dir * sp * dt; if (dir > 0 && cur.x > W) cur.x = -cur.w; if (dir < 0 && cur.x + cur.w < 0) cur.x = W; }
        const want = Math.max(0, (floors.length - 8) * FH); cam += (want - cam) * Math.min(1, dt * 4);
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        const by = i => H - 60 - (i + 1) * FH + cam;
        floors.forEach((f, i) => rr(g, f.x, by(i), f.w, FH - 2, 4, col(i)));
        if (!dead) rr(g, cur.x, by(floors.length), cur.w, FH - 2, 4, col(floors.length));
        falls.forEach(f => { f.v += 1400 * dt; f.dy = (f.dy || 0) + f.v * dt; rr(g, f.x, H - 60 - f.y + cam + f.dy, f.w, FH - 2, 4, 'rgba(255,255,255,.28)'); }); falls = falls.filter(f => f.dy < H + 100);
        if (msgT > 0) { msgT -= dt; g.fillStyle = T.text; g.globalAlpha = Math.min(1, msgT * 2); g.font = '700 18px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(msg, W / 2, 60); g.globalAlpha = 1; }
        g.fillStyle = T.text; g.globalAlpha = .8; g.font = '800 38px system-ui,sans-serif'; g.textAlign = 'left'; g.fillText(floors.length - 1, 16, 48); g.globalAlpha = 1;
      });
    }
  });

  /* ---------------- Meteor Dodge ---------------- */
  Play.add({
    id: 'dodge', name: 'Meteor Dodge', cat: 'arcade', icon: 'rocket', desc: 'Slip your ship between falling rocks.', how: 'Move the mouse or finger sideways, or use the left and right arrow keys or A and D.',
    lower: false, fmt: v => v + 's', goal: 40, goalName: 'Star Pilot', goalText: 'Survive 40 seconds in Meteor Dodge.',
    play(root, a) {
      const W = 480, H = 540, cv = a.canvas(W, H), g = cv.g, T = a.theme, held = a.keys();
      let x = W / 2, rocks = [], t = 0, spawn = 0, dead = false, stars = Array.from({ length: 40 }, () => [rand(0, W), rand(0, H), Math.random() * 1.6 + .4]);
      a.on(cv.c, 'pointermove', e => { x = clamp(cv.pointer(e).x, 18, W - 18); });
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.25)'; stars.forEach(s => g.fillRect(s[0], s[1], s[2], s[2]));
        rocks.forEach(r => { g.save(); g.translate(r.x, r.y); g.rotate(r.a); g.fillStyle = r.c; g.beginPath(); r.p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](Math.cos(q[0]) * r.r * q[1], Math.sin(q[0]) * r.r * q[1])); g.closePath(); g.fill(); g.restore(); });
        g.fillStyle = T.text; g.beginPath(); g.moveTo(x, H - 66); g.lineTo(x + 17, H - 30); g.lineTo(x, H - 40); g.lineTo(x - 17, H - 30); g.closePath(); g.fill();
        g.fillStyle = '#e8a65a'; g.beginPath(); g.moveTo(x - 6, H - 38); g.lineTo(x, H - 24 - Math.random() * 6); g.lineTo(x + 6, H - 38); g.fill();
      }
      a.ready('Click, tap or press a key to start', () => a.loop(dt => {
        if (dead) return;
        if (held.has('ArrowLeft') || held.has('a')) x -= 420 * dt; if (held.has('ArrowRight') || held.has('d')) x += 420 * dt; x = clamp(x, 18, W - 18);
        t += dt; spawn -= dt; stars.forEach(s => { s[1] += 30 * s[2] * dt; if (s[1] > H) { s[1] = 0; s[0] = rand(0, W); } });
        if (spawn <= 0) { spawn = Math.max(.16, .55 - t * .006); const r = rand(12, 30); rocks.push({ x: rand(r, W - r), y: -r, r, vy: rand(150, 230) + t * 3.2, a: 0, va: (Math.random() - .5) * 3, c: pick(['#8b8f99', '#7a7e88', '#9a8f86']), p: Array.from({ length: 9 }, (_, i) => [i / 9 * Math.PI * 2, .72 + Math.random() * .3]) }); }
        rocks.forEach(r => { r.y += r.vy * dt; r.a += r.va * dt; }); rocks = rocks.filter(r => r.y < H + 40);
        a.score(Math.floor(t));
        if (rocks.some(r => Math.hypot(r.x - x, r.y - (H - 46)) < r.r * .85 + 12)) { dead = true; draw(); a.beep('lose'); const s = Math.floor(t); a.finish(s, { win: s >= 5, text: 'You lasted ' + s + ' seconds' }); return; }
        draw();
      }));
      draw();
    }
  });

  /* ---------------- Aim ---------------- */
  Play.add({
    id: 'aim', name: 'Aim Trainer', cat: 'arcade', icon: 'crosshair', desc: 'Pop as many targets as you can in 30 seconds.', how: 'Click or tap each target before it shrinks away. Misses count against your accuracy.',
    goal: 45, goalName: 'Sharpshooter', goalText: 'Pop 45 targets in Aim Trainer.',
    play(root, a) {
      const W = 640, H = 400, cv = a.canvas(W, H), g = cv.g, T = a.theme;
      let tg, hits = 0, miss = 0, left = 30, over = false, pops = [];
      const spawn = () => { const r = 34; tg = { x: rand(r, W - r), y: rand(r + 20, H - r), r, life: 1.15, max: 1.15 }; };
      function draw() {
        g.fillStyle = T.surface; g.fillRect(0, 0, W, H);
        pops.forEach(p => { g.strokeStyle = '#6cc38a'; g.globalAlpha = p.t; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 34 + (1 - p.t) * 26, 0, 7); g.stroke(); g.globalAlpha = 1; });
        if (tg) { const k = tg.life / tg.max, r = tg.r * (.35 + .65 * k); g.fillStyle = '#e5736a'; g.beginPath(); g.arc(tg.x, tg.y, r, 0, 7); g.fill(); g.fillStyle = T.surface; g.beginPath(); g.arc(tg.x, tg.y, r * .6, 0, 7); g.fill(); g.fillStyle = '#e5736a'; g.beginPath(); g.arc(tg.x, tg.y, r * .25, 0, 7); g.fill(); }
        g.fillStyle = T.muted; g.font = '700 16px system-ui,sans-serif'; g.textAlign = 'left'; g.fillText(Math.ceil(left) + 's', 14, 26);
      }
      a.on(cv.c, 'pointerdown', e => {
        if (over || !tg) return; const p = cv.pointer(e), r = tg.r * (.35 + .65 * tg.life / tg.max);
        if (Math.hypot(p.x - tg.x, p.y - tg.y) <= r + 4) { hits++; a.score(hits); a.beep('pop'); pops.push({ x: tg.x, y: tg.y, t: 1 }); spawn(); } else { miss++; a.beep('tick'); }
        a.status('Accuracy ' + Math.round(hits / Math.max(1, hits + miss) * 100) + '%');
      });
      draw();
      a.ready('Click or tap to start', () => { spawn(); a.loop(dt => {
        if (over) return; left -= dt; tg.life -= dt; pops.forEach(p => { p.t -= dt * 3; }); pops = pops.filter(p => p.t > 0);
        if (tg.life <= 0) { miss++; spawn(); a.status('Accuracy ' + Math.round(hits / Math.max(1, hits + miss) * 100) + '%'); }
        if (left <= 0) { over = true; tg = null; draw(); const acc = Math.round(hits / Math.max(1, hits + miss) * 100); a.finish(hits, { win: hits >= 5, text: hits + ' targets · ' + acc + '% accuracy' }); return; }
        draw();
      }); });
    }
  });
})();
