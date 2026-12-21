/* The page a console game plays in (public/emu/play.html). District's Games page puts it in a frame.
   It only starts a game that is one of these two things, so it can't be used to load anything else:
     - a game from the server's homebrew list:   rom=/api/homebrew/rom/<console>/<file>
     - a game file from this browser:            rom=blob:<this site>/...   (a console file someone chose themselves)
   The emulator is EmulatorJS, served from /emulatorjs/ (see server/homebrew.js). */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), sys = q.get('sys') || '', rom = q.get('rom') || '', name = (q.get('name') || 'Game').slice(0, 80), file = q.get('file') || '';
  var SYSTEMS = ['nes', 'snes', 'gb', 'gba', 'segaMD', 'segaMS', 'segaGG', 'atari2600', 'c64', 'fuse', 'prboom'];
  var box = document.getElementById('game');
  function say(t) { box.className = 'emu-msg'; box.textContent = t; }
  var served = /^\/api\/homebrew\/rom\/[a-z0-9]+\/[^/?#]+$/.test(rom);
  var own = rom.indexOf('blob:' + location.origin + '/') === 0 && /^[\w .,'()+&!\-[\]]{1,150}\.(nes|fds|smc|sfc|gb|gbc|gba|md|smd|gen|sms|gg|a26|col|d64|prg|t64|crt|tap|tzx|z80|sna|wad)$/i.test(file);
  if (SYSTEMS.indexOf(sys) < 0 || !(served || own)) { say('This game can\u2019t be started.'); return; }
  var id = 0, s = sys + '|' + (served ? rom : file); for (var i = 0; i < s.length; i++) id = (id * 31 + s.charCodeAt(i)) | 0;

  /* Nothing here should ever talk to another website. (The page's security rules already forbid it; this also stops the
     emulator's own "is there a newer version?" check from raising an error, so a game never contacts anyone but this server.) */
  var realFetch = window.fetch.bind(window);
  window.fetch = function (u, o) {
    try { var a = new URL(typeof u === 'string' ? u : (u && u.url) || '', location.href); if (a.origin !== location.origin && a.protocol !== 'blob:' && a.protocol !== 'data:') return Promise.resolve(new Response('', { status: 404 })); } catch (e) { /* fall through */ }
    return realFetch(u, o);
  };

  function start(gameUrl) {
    window.EJS_player = '#game';
    window.EJS_core = sys;
    window.EJS_gameUrl = gameUrl;
    window.EJS_gameName = name;
    window.EJS_gameID = Math.abs(id);
    window.EJS_pathtodata = '/emulatorjs/';
    window.EJS_DEBUG_XX = true;          // use the plain script files (the "minified" ones are not in the download)
    window.EJS_threads = false;          // the threaded builds need special server headers, and these old consoles don't need them
    window.EJS_startOnLoaded = false;    // the Play button gives the browser the click it needs to allow sound
    window.EJS_color = /^#[0-9a-f]{6}$/i.test(q.get('c') || '') ? q.get('c') : '#4f5cec';
    var sc = document.createElement('script');
    sc.src = '/emulatorjs/loader.js';
    sc.onerror = function () { say('The emulator didn\u2019t load. On the server, run  npm run emulator:install  and restart District.'); };
    document.body.appendChild(sc);
  }

  if (served) { start(rom); return; }
  /* a file from this browser: read it here and hand the emulator a File, so it keeps its real name and ending */
  fetch(rom).then(function (r) { return r.blob(); }).then(function (b) { start(new File([b], file)); }).catch(function () { say('That file couldn\u2019t be read. Add it again and try once more.'); });
})();
