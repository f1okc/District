/* District Games: words (letters and typing). */
(() => {
  const { rand, pick, shuffle, clamp } = Play.util;
  const button = (label, fn, cls) => { const b = mk('button', cls || 'btn'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };
  /* A small list kept only in case the big dictionary (play/words5.js) did not load. */
  const FIVE_FALLBACK = ('about above actor adult after again agree ahead alarm album alive alone along angle angry apple apply arena argue armor arrow aside asset avoid awake award aware badge baker basic beach beard begin being below bench berry black blade blame blank blind block blood bloom board boast bonus boost booth brain brake brand brave bread break brick bride brief bring broad brown brush build bunch burst cabin cable camel candy carry catch cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child chill choir chose civil claim class clean clear clerk click cliff climb clock close cloth cloud coach coast color couch count court cover craft crane crash crawl crazy cream crest crowd crown crush curve cycle daily dairy dance death delay depth diary dirty dizzy doubt dozen draft drain drama dream dress drift drink drive eager early earth eight elbow elder empty enemy enjoy enter equal error event every exact exist extra faint fairy faith false fancy fault feast fence fever fiber field fifth fifty fight final first flame flash fleet flesh float flood floor flour fluid flute focus force forge forth forty frame fresh front frost fruit funny ghost giant glass globe glory glove grace grade grain grand grape graph grass great green greet grill group grown guard guess guest guide habit happy harsh heart heavy hedge hobby honey honor horse hotel house human humor ideal image inbox index inner input issue ivory jelly jewel joint judge juice jumbo kayak knife knock label labor large laser later laugh layer learn lemon level light limit linen liver lobby local lodge logic loose lucky lunch magic major maple march match mayor meant medal media melon mercy merge merit metal meter might minor mixed model money month moral motor mount mouse mouth movie music naive nerve never newly night noble noise north novel nurse ocean offer often olive onion opera orbit order other otter ought outer owner paint panel paper party pasta patch pause peace pearl pedal phase phone photo piano piece pilot pitch pizza place plain plane plant plate plaza point polar pound power press price pride prime print prize proof proud pulse punch pupil queen quest quick quiet quote radar radio raise rally ranch range rapid ratio reach react ready realm rebel refer relax reply rider ridge rifle right risky rival river roast robot rocky rough round route royal rural salad sandy scale scarf scene scent scope score scout sense serve seven shade shake shall shape share shark sharp sheep sheet shelf shell shift shine shirt shock shore short shout sight sigma silly since skill skirt skull sleep slice slide small smart smile smoke snack snake solar solid solve sound south space spare speak speed spell spend spice spike spine spoon sport spray squad stack staff stage stair stamp stand stare start state steam steel steep steer stick still stock stone stool store storm story stove strip study stuff style sugar suite sunny super sweet swift swing sword table taste teach tempo thank theme thick thing think third three throw thumb tiger tight timer title toast today token tooth topic torch total touch tough towel tower trace track trade trail train treat trend trial tribe trick truck truly trust truth tulip twice uncle under union unity until upper upset urban usual valid value vapor vegan video viola visit vital vivid vocal voice voter wagon waist waste watch water wheat wheel where which while white whole whose widow width wings witch woman world worry worth would wrist write wrong yield young youth zebra').split(' ');
  const dict = (() => { let d = null; return () => { const W = Play.words5; if (!W) return null; if (!d) d = { valid: new Set(W.valid.split(' ')), answers: W.answers.split(' ') }; return d; }; })();
  const HANG = {
    Animal: 'elephant giraffe penguin dolphin octopus kangaroo cheetah hedgehog squirrel butterfly crocodile flamingo gorilla hamster leopard panda rabbit walrus zebra turtle falcon',
    Food: 'pancake spaghetti sandwich pineapple broccoli chocolate popcorn burrito dumpling pretzel avocado cucumber strawberry lemonade omelette noodles pumpkin cinnamon waffle yogurt',
    Space: 'asteroid galaxy gravity meteor planet rocket satellite telescope eclipse comet orbit nebula universe astronaut mercury saturn jupiter cosmos lunar solar',
    Tech: 'keyboard browser internet password website battery program network wireless pixel software download laptop monitor server cursor bandwidth firewall database',
    Places: 'mountain volcano desert island canyon glacier harbor jungle lighthouse museum library stadium bridge castle village airport meadow waterfall tunnel',
    School: 'geometry notebook calendar protractor chemistry history biology teacher homework locker algebra scissors eraser backpack library lecture science theory'
  };
  const SCR = 'planet rocket castle bridge garden silver window yellow orange purple jungle forest button pocket basket candle dragon frozen guitar hammer island jacket kitten ladder magnet nature oyster pencil rabbit shadow tablet window wonder anchor breeze cactus dinner engine flavor goblin harbor insect jigsaw kernel lantern marble nectar orchid puzzle quartz ribbon saddle thunder velvet walnut zipper bubble cobweb donkey eleven finger gadget helmet kidney lizard mirror napkin office parrot rocket sunset turtle valley wizard'.split(' ');
  const TYPE = 'the of and to in is you that it he was for on are as with his they at be this from have or by one had not but what all were when we there can an your which their said if do will each about how up out them then she many some so these would other into has more her two like him see time could no make than first been its who now people my made over did down only way find use may water long little very after words called just where most know get through back much before go good new write our me man too any day same right look think also around another came come work three word must because does part even place well such here take why help put different away again off went old number great tell men say small every found still between name should home big give air line set own under read last never us left end along while might next sound below saw something thought both few those always looked show large often together asked house don world going want school important until form food keep children feet land side without boy once animals life enough took sometimes four head above kind began almost live page got earth need far hand high year mother light country father let night picture being study second soon story since white ever paper hard near sentence better best across during today however sure knew try told young sun thing whole hear example heard several change answer room sea against top turned learn point city play toward five using himself usually'.split(' ').filter((w, i, a) => a.indexOf(w) === i && w.length > 1);

  /* ---------------- Word Guess ---------------- */
  Play.add({
    id: 'wordguess', name: 'Word Guess', cat: 'word', icon: 'spell-check', desc: 'Find the hidden five-letter word in six tries.', how: 'Type a five-letter word and press Enter. Green: right letter, right place. Yellow: right letter, wrong place. Grey: not in the word. Any five letters are accepted; there is no dictionary check.',
    lower: true, fmt: v => v + ' tries',
    play(root, a) {
      const D = dict(), ans = D ? pick(D.answers) : pick(FIVE_FALLBACK); let row = 0, cur = '', done = false; const key = {};
      const board = mk('div', 'pl-cells'); board.style.cssText = 'grid-template-columns:repeat(5,1fr);max-width:300px;gap:6px'; root.append(board);
      const cells = Array.from({ length: 30 }, () => { const c = mk('div', 'pl-cell'); c.style.cssText = 'aspect-ratio:1;font-size:1.6rem;text-transform:uppercase;border:2px solid transparent'; board.append(c); return c; });
      const msg = mk('p', 'pl-mid'); msg.style.minHeight = '1.4em'; msg.textContent = 'Type a word'; root.append(msg);
      const kb = mk('div'); kb.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:center'; root.append(kb);
      const keyEls = {};
      ['qwertyuiop', 'asdfghjkl', '⏎zxcvbnm⌫'].forEach(r => { const d = mk('div', 'pl-row'); d.style.gap = '5px'; [...r].forEach(ch => { const b = mk('button', 'pl-key'); b.type = 'button'; b.textContent = ch === '⏎' ? 'Enter' : ch; b.setAttribute('aria-label', ch === '⏎' ? 'Enter' : ch === '⌫' ? 'Backspace' : ch); if (ch === '⏎' || ch === '⌫') b.style.minWidth = '52px'; b.addEventListener('click', () => press(ch === '⏎' ? 'Enter' : ch === '⌫' ? 'Backspace' : ch)); d.append(b); keyEls[ch] = b; }); kb.append(d); });
      const show = () => { for (let i = 0; i < 5; i++) cells[row * 5 + i].textContent = cur[i] || ''; };
      const COL = { g: '#3f8f5a', y: '#b3962f', x: '#5a5f69' };
      function press(k) {
        if (done) return;
        if (k === 'Enter') {
          if (cur.length < 5) { msg.textContent = 'Not enough letters'; a.beep('lose'); return; }
          if (D && !D.valid.has(cur)) { msg.textContent = '“' + cur.toUpperCase() + '” is not in the word list'; a.beep('lose'); for (let i = 0; i < 5; i++) { const c = cells[row * 5 + i]; c.style.transition = 'transform .08s'; c.style.transform = 'translateX(' + (i % 2 ? 5 : -5) + 'px)'; setTimeout(() => { c.style.transform = ''; }, 120); } return; }
          const res = Array(5).fill('x'), left = {}; [...ans].forEach((c, i) => { if (cur[i] === c) res[i] = 'g'; else left[c] = (left[c] || 0) + 1; });
          [...cur].forEach((c, i) => { if (res[i] !== 'g' && left[c] > 0) { res[i] = 'y'; left[c]--; } });
          res.forEach((r, i) => { cells[row * 5 + i].style.background = COL[r]; cells[row * 5 + i].style.color = '#fff'; const k2 = cur[i]; const rank = { x: 1, y: 2, g: 3 }; if (!key[k2] || rank[r] > rank[key[k2]]) { key[k2] = r; keyEls[k2].style.background = COL[r]; keyEls[k2].style.color = '#fff'; } });
          const guess = cur; cur = ''; row++; a.score(row + '/6');
          if (guess === ans) { done = true; msg.textContent = 'You got it'; a.beep('win'); a.after(() => a.finish(row, { title: 'Solved', text: 'Found “' + ans.toUpperCase() + '” in ' + row + ' ' + (row === 1 ? 'try' : 'tries') }), 600); }
          else if (row >= 6) { done = true; msg.textContent = 'The word was ' + ans.toUpperCase(); a.beep('lose'); a.after(() => a.finish(6, { win: false, title: 'Out of tries', text: 'The word was “' + ans.toUpperCase() + '”' }), 900); }
          else { msg.textContent = ''; a.beep('ok'); }
          return;
        }
        if (k === 'Backspace') { cur = cur.slice(0, -1); show(); return; }
        if (/^[a-z]$/.test(k) && cur.length < 5) { cur += k; msg.textContent = ''; a.beep('tick'); show(); }
      }
      a.keys(k => press(k)); a.score('0/6');
    }
  });

  /* ---------------- Hangman ---------------- */
  Play.add({
    id: 'hangman', name: 'Hangman', cat: 'word', icon: 'type', desc: 'Guess the word before the drawing is finished.', how: 'Type or tap letters. Six wrong guesses and the round is lost. Your score is how many words in a row you solve.',
    play(root, a) {
      const cv = a.canvas(240, 200), g = cv.g, T = a.theme; let streak = 0, word = '', cat = '', got = new Set(), bad = new Set(), done = false;
      const hint = mk('p', 'pl-mid'), wEl = mk('div', 'pl-big'); wEl.style.cssText = 'letter-spacing:.16em;font-variant-numeric:tabular-nums;word-break:break-all';
      const kb = mk('div', 'pl-row'); kb.style.cssText = 'max-width:480px;gap:5px'; const keys = {};
      [...'abcdefghijklmnopqrstuvwxyz'].forEach(ch => { const b = mk('button', 'pl-key'); b.type = 'button'; b.textContent = ch; b.addEventListener('click', () => guess(ch)); kb.append(b); keys[ch] = b; });
      root.append(hint, wEl, kb);
      const used = new Set();
      function draw() {
        g.clearRect(0, 0, 240, 200); g.strokeStyle = T.muted; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(30, 185); g.lineTo(150, 185); g.moveTo(60, 185); g.lineTo(60, 20); g.lineTo(150, 20); g.lineTo(150, 42); g.stroke();
        g.strokeStyle = T.text; const n = bad.size;
        if (n > 0) { g.beginPath(); g.arc(150, 58, 16, 0, 7); g.stroke(); }
        g.beginPath(); if (n > 1) { g.moveTo(150, 74); g.lineTo(150, 124); } if (n > 2) { g.moveTo(150, 84); g.lineTo(128, 106); } if (n > 3) { g.moveTo(150, 84); g.lineTo(172, 106); } if (n > 4) { g.moveTo(150, 124); g.lineTo(130, 156); } if (n > 5) { g.moveTo(150, 124); g.lineTo(170, 156); } g.stroke();
      }
      function next() {
        const pool = Object.entries(HANG).flatMap(([c, w]) => w.split(' ').map(x => [c, x])).filter(([, x]) => !used.has(x)); const [c, w] = pick(pool.length ? pool : Object.entries(HANG).flatMap(([c2, w2]) => w2.split(' ').map(x => [c2, x])));
        used.add(w); word = w; cat = c; got = new Set(); bad = new Set(); Object.values(keys).forEach(b => { b.disabled = false; b.style.background = ''; b.style.opacity = ''; }); paint();
      }
      function paint() { hint.textContent = 'Category: ' + cat + ' · ' + word.length + ' letters'; wEl.textContent = [...word].map(c => got.has(c) || done ? c : '_').join(' ').toUpperCase(); draw(); }
      function guess(ch) {
        if (done || got.has(ch) || bad.has(ch)) return;
        if (word.includes(ch)) { got.add(ch); keys[ch].style.background = '#3f8f5a'; a.beep('ok'); } else { bad.add(ch); keys[ch].style.opacity = '.35'; a.beep('hit'); }
        keys[ch].disabled = true;
        if ([...word].every(c => got.has(c))) { streak++; a.score(streak); a.status('Solved: ' + word); a.beep('win'); done = true; paint(); a.after(() => { done = false; next(); a.status(''); }, 1100); }
        else if (bad.size >= 6) { done = true; paint(); a.beep('lose'); a.after(() => a.finish(streak, { win: streak > 0, title: 'Hanged', text: 'The word was “' + word + '”. You solved ' + streak + ' in a row.' }), 900); }
        else paint();
      }
      a.keys(k => { if (/^[a-z]$/.test(k)) guess(k); }); a.score(0); next();
    }
  });

  /* ---------------- Word Scramble ---------------- */
  Play.add({
    id: 'scramble', name: 'Word Scramble', cat: 'word', icon: 'shuffle', desc: 'Unscramble as many words as you can in 60 seconds.', how: 'Type the word that the jumbled letters make and press Enter. Skip a word if you’re stuck.',
    play(root, a) {
      let word = '', left = 60, score = 0, over = false, last = ''; const pool = shuffle([...new Set(SCR)]);
      const tiles = mk('div', 'pl-row'), inp = mk('input', 'pl-input'), msg = mk('p', 'pl-mid'); inp.autocomplete = 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Your answer'); inp.placeholder = 'Type the word';
      const clock = mk('div', 'pl-big'); clock.textContent = '60';
      const skip = button('Skip', () => next(), 'btn'), shf = button('Shuffle letters', () => { tiles.replaceChildren(...mix(word).map(tile)); }, 'btn');
      root.append(clock, tiles, inp, msg, mk('div', 'pl-row')); root.lastChild.append(skip, shf);
      const tile = ch => { const t = mk('span', 'pl-cell'); t.style.cssText = 'width:46px;height:54px;aspect-ratio:auto;font-size:1.5rem;text-transform:uppercase;display:grid;place-items:center'; t.textContent = ch; return t; };
      const mix = w => { let s; do s = shuffle([...w]); while (s.join('') === w); return s; };
      function next() { word = pool.pop() || pick(SCR); tiles.replaceChildren(...mix(word).map(tile)); inp.value = ''; }
      inp.addEventListener('keydown', e => { if (e.key !== 'Enter' || over) return; const v = inp.value.trim().toLowerCase(); if (v === word) { score++; a.score(score); msg.textContent = 'Yes: ' + word; a.beep('ok'); next(); } else { msg.textContent = 'Not quite'; a.beep('lose'); inp.select(); } });
      next(); a.score(0); a.after(() => inp.focus(), 50);
      a.timer(() => {
        if (over) return; left -= .25; clock.textContent = Math.ceil(left);
        if (left <= 0) { over = true; inp.disabled = true; a.finish(score, { win: score > 0, title: 'Time', text: score + ' word' + (score === 1 ? '' : 's') }); }
      }, 250);
    }
  });

  /* ---------------- Typing Sprint ---------------- */
  Play.add({
    id: 'typing', name: 'Typing Sprint', cat: 'word', icon: 'keyboard', desc: 'Type common words as fast as you can for 30 seconds.', how: 'Start typing the highlighted word. Press space to move on. The clock starts with your first key. Score is words per minute.',
    fmt: v => v + ' WPM',
    play(root, a) {
      const words = Array.from({ length: 120 }, () => pick(TYPE)); let i = 0, ok = 0, chars = 0, wrong = 0, t0 = 0, over = false;
      const clock = mk('div', 'pl-big'), box = mk('div'), inp = mk('input', 'pl-input'); clock.textContent = '30';
      box.style.cssText = 'max-width:620px;font-size:1.3rem;line-height:2;text-align:left;padding:8px 10px;max-height:5.6em;overflow:hidden;word-spacing:.15em';
      inp.autocomplete = 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Type here'); inp.placeholder = 'Start typing…'; root.append(clock, box, inp);
      const spans = words.map((w, k) => { const s = mk('span'); s.textContent = w + ' '; s.style.cssText = 'padding:1px 3px;border-radius:6px;color:var(--muted)'; return s; }); box.append(...spans);
      const mark = () => { spans.forEach((s, k) => { if (k === i) { s.style.background = 'var(--on)'; s.style.color = 'var(--text)'; } }); const cur = spans[i]; if (cur) { cur.style.color = inp.value && !words[i].startsWith(inp.value.trim()) ? '#e5736a' : 'var(--text)'; box.scrollTop = Math.max(0, cur.offsetTop - box.offsetTop - 30); } };
      inp.addEventListener('input', () => {
        if (over) return; if (!t0) { t0 = Date.now(); a.timer(tick, 200); }
        if (/\s$/.test(inp.value)) { const v = inp.value.trim(); if (v === words[i]) { ok++; chars += v.length + 1; spans[i].style.color = '#6cc38a'; spans[i].style.background = ''; a.beep('tick'); } else { wrong++; spans[i].style.color = '#e5736a'; spans[i].style.background = ''; a.beep('hit'); } i++; inp.value = ''; a.score(Math.round(chars / 5 / Math.max(.1, (Date.now() - t0) / 60000))); a.status(ok + ' words'); }
        mark();
      });
      function tick() { const l = 30 - (Date.now() - t0) / 1000; clock.textContent = Math.max(0, Math.ceil(l)); if (l <= 0 && !over) { over = true; inp.disabled = true; const wpm = Math.round(chars / 5 * 2), acc = Math.round(ok / Math.max(1, ok + wrong) * 100); a.score(wpm); a.finish(wpm, { win: wpm >= 10, title: 'Time', text: wpm + ' WPM · ' + acc + '% of words right' }); } }
      mark(); a.score(0); a.after(() => inp.focus(), 50);
    }
  });
})();
