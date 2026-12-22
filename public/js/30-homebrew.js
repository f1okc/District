/* The emulator games: free Game Boy, Game Boy Advance and NES games (server/homebrew-games.js), Freedoom (two free Doom-style games), and console game
   files people add themselves (NES, SNES, Game Boy, Genesis, Atari 2600, Commodore 64 and more).
   The server (server/homebrew.js) says whether the emulator is installed. If it isn't, nothing here shows up at all.
   When it is, two things appear on the Games page: a source called "Console Games", and the option to add a console
   game file of your own in Settings, under Games (it stays in this browser and is never sent to the server). */
const HB = (() => {
  const GENRE = { nes: 'nes', snes: 'snes', gb: 'game-boy', gba: 'game-boy-advance', genesis: 'genesis', sms: 'master-system', gg: 'game-gear', atari: 'atari-2600', c64: 'commodore-64', zx: 'zx-spectrum', doom: 'shooter' };
  let info = null; const waiting = [];
  const systems = () => (info && info.ok ? info.systems : []);
  const bySys = id => systems().find(s => s.id === id) || null;
  /* a console file's ending says which console it is for */
  const forFile = name => { const m = /\.([a-z0-9]+)$/i.exec(String(name)), e = m ? m[1].toLowerCase() : ''; return systems().find(s => s.ext.includes(e)) || null; };
  const accent = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim(); return /^#[0-9a-f]{6}$/i.test(c) ? c : ''; };
  const playUrl = (ejs, rom, name, file) => { const q = new URLSearchParams({ sys: ejs, rom, name: name || '' }); if (file) q.set('file', file); const c = accent(); if (c) q.set('c', c); return '/emu/play.html?' + q; };

  async function load() {
    const r = await fetch('/api/homebrew/catalog'); if (!r.ok) throw new Error('The game list is not available.');
    const d = await r.json(); if (!d || !d.ok || !Array.isArray(d.games)) throw new Error('The game list is not available.');
    return d.games.map(([sys, file, name, image, by, kind]) => {
      const s = bySys(sys); if (!s) return null;
      return { name, url: playUrl(s.ejs, '/api/homebrew/rom/' + sys + '/' + encodeURIComponent(file), name, file), thumb: image ? '/api/homebrew/img/' + sys + '/' + encodeURIComponent(image) : sys === 'doom' ? '/data/covers/' + file.replace(/\.wad$/, '.jpg') : '', direct: true, emu: true, file: sys + '-' + file, genre: kind || GENRE[sys] || '', by: by || '' };
    }).filter(Boolean);
  }
  function enable(i) {
    info = i; GSRC.homebrew = 'Console Games'; GLOAD.homebrew = load; if (typeof docRefreshStats === 'function') docRefreshStats();
    waiting.splice(0).forEach(f => { try { f(); } catch { /* a screen that went away */ } });
    if (typeof gmReady !== 'undefined' && gmReady) { gmBuildSrc(); if (gmOn('homebrew')) gmLoadSource('homebrew'); }   // the Games page was already open; otherwise it loads the source itself
  }
  DP.detect().then(s => { if (s && s.homebrew && s.homebrew.ok && s.homebrew.systems && s.homebrew.systems.length) enable(s.homebrew); }).catch(() => {});
  const ready = () => systems().length > 0;
  return { systems, forFile, playUrl, accepts: () => systems().flatMap(s => s.ext), ready, whenReady: f => { if (ready()) f(); else waiting.push(f); } };
})();
