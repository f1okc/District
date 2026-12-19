/* Achievements: small goals for using District and for playing the District mini-games.
   Everything is counted on this device only (localStorage). Other code calls Ach.track / flag / max / uniq with an event name,
   and any achievement waiting on that event unlocks when its goal is reached. */
const ACH_KEY = 'district.ach';
const ACH_BASE = [
  /* getting around */
  { id: 'first-steps', name: 'First Steps', desc: 'Open Settings.', icon: 'i-settings', cat: 'Explore', ev: 'openSettings', goal: 1, pts: 5 },
  { id: 'tour-guide', name: 'Tour Guide', desc: 'Visit 8 different District pages.', icon: 'i-compass', cat: 'Explore', ev: 'pages', goal: 8, pts: 15 },
  { id: 'open-road', name: 'Open Road', desc: 'Open a website in a tab.', icon: 'i-globe', cat: 'Explore', ev: 'sites', goal: 1, pts: 5 },
  { id: 'globetrotter', name: 'Globetrotter', desc: 'Visit 10 different websites.', icon: 'i-map', cat: 'Explore', ev: 'sites', goal: 10, pts: 20 },
  { id: 'tab-juggler', name: 'Tab Juggler', desc: 'Have 5 tabs open at once.', icon: 'i-layers', cat: 'Explore', ev: 'tabsOpen', goal: 5, pts: 10, max: true },
  { id: 'bookmarker', name: 'Bookmarker', desc: 'Save a bookmark.', icon: 'i-bookmark', cat: 'Explore', ev: 'bookmark', goal: 1, pts: 5 },
  { id: 'split-decision', name: 'Split Decision', desc: 'Open two pages side by side in split view.', icon: 'i-columns-2', cat: 'Explore', ev: 'split', goal: 1, pts: 10 },
  { id: 'under-the-hood', name: 'Under the Hood', desc: 'Open the Task Manager.', icon: 'i-activity', cat: 'Explore', ev: 'openTasks', goal: 1, pts: 10 },
  { id: 'spring-cleaning', name: 'Spring Cleaning', desc: 'End or sleep a tab from the Task Manager.', icon: 'i-trash-2', cat: 'Explore', ev: 'tabEnd', goal: 1, pts: 10, also: ['tabSleep'] },
  /* make it yours */
  { id: 'make-it-yours', name: 'Make It Yours', desc: 'Change a look setting such as the theme, accent or font.', icon: 'i-palette', cat: 'Make it yours', ev: 'customize', goal: 1, pts: 5 },
  { id: 'palette-swapper', name: 'Palette Swapper', desc: 'Try 4 different themes.', icon: 'i-swatch-book', cat: 'Make it yours', ev: 'themes', goal: 4, pts: 15 },
  { id: 'skin-deep', name: 'Skin Deep', desc: 'Switch to a different browser skin.', icon: 'i-layout-panel-left', cat: 'Make it yours', ev: 'skin', goal: 1, pts: 10 },
  { id: 'new-look', name: 'New Look', desc: 'Try 3 different skins.', icon: 'i-layout-dashboard', cat: 'Make it yours', ev: 'skins', goal: 3, pts: 20 },
  { id: 'in-disguise', name: 'In Disguise', desc: 'Turn on Tab Disguise or Study Page First.', icon: 'i-venetian-mask', cat: 'Make it yours', ev: 'disguise', goal: 1, pts: 10 },
  { id: 'lights', name: 'Lights On', desc: 'Try the experimental light mode.', icon: 'i-sun', cat: 'Make it yours', ev: 'lightMode', goal: 1, pts: 10 },
  { id: 'toolbar-tinkerer', name: 'Toolbar Tinkerer', desc: 'Add or change a toolbar button.', icon: 'i-panel-top', cat: 'Make it yours', ev: 'toolbar', goal: 1, pts: 10 },
  /* tools */
  { id: 'voice-activated', name: 'Voice Activated', desc: 'Search or chat using the microphone button.', icon: 'i-mic', cat: 'Tools', ev: 'voice', goal: 1, pts: 10 },
  { id: 'say-hello', name: 'Say Hello', desc: 'Send a message in AI chat.', icon: 'i-message-circle', cat: 'Tools', ev: 'aiSend', goal: 1, pts: 5 },
  { id: 'picture-this', name: 'Picture This', desc: 'Attach an image with the + button.', icon: 'i-image-plus', cat: 'Tools', ev: 'attachImg', goal: 1, pts: 10 },
  { id: 'beat-boxer', name: 'Beat Boxer', desc: 'Play a sound on the Soundboard.', icon: 'i-audio-lines', cat: 'Tools', ev: 'sbPlay', goal: 1, pts: 5 },
  { id: 'sound-effects', name: 'Sound Effects', desc: 'Play 25 sounds on the Soundboard.', icon: 'i-volume-2', cat: 'Tools', ev: 'sbPlay', goal: 25, pts: 15 },
  { id: 'now-playing', name: 'Now Playing', desc: 'Play a song on the Music page.', icon: 'i-music', cat: 'Tools', ev: 'songPlay', goal: 1, pts: 5 },
  { id: 'extensionist', name: 'Extensionist', desc: 'Add an extension.', icon: 'i-puzzle', cat: 'Tools', ev: 'extInstall', goal: 1, pts: 10 },
  /* games */
  { id: 'player-one', name: 'Player One', desc: 'Play a District mini-game.', icon: 'i-gamepad-2', cat: 'Mini-games', ev: 'mgPlay', goal: 1, pts: 5 },
  { id: 'sampler', name: 'Sampler', desc: 'Play 5 different mini-games.', icon: 'i-dices', cat: 'Mini-games', ev: 'mgGames', goal: 5, pts: 15 },
  { id: 'arcade-regular', name: 'Arcade Regular', desc: 'Play 12 different mini-games.', icon: 'i-joystick', cat: 'Mini-games', ev: 'mgGames', goal: 12, pts: 30 },
  { id: 'winners-circle', name: 'Winner’s Circle', desc: 'Win or finish 10 mini-game rounds.', icon: 'i-trophy', cat: 'Mini-games', ev: 'mgWins', goal: 10, pts: 20 },
  { id: 'hot-streak', name: 'Hot Streak', desc: 'Win 3 rounds in a row in any mini-game.', icon: 'i-flame', cat: 'Mini-games', ev: 'mgStreak', goal: 3, pts: 20, max: true },
  { id: 'marathon', name: 'Marathon', desc: 'Spend 30 minutes in the mini-games.', icon: 'i-timer', cat: 'Mini-games', ev: 'mgMinutes', goal: 30, pts: 25 },
  { id: 'regular', name: 'Regular', desc: 'Play the mini-games on 3 different days.', icon: 'i-calendar-check', cat: 'Mini-games', ev: 'mgDays', goal: 3, pts: 20 },
  { id: 'cross-the-mirror', name: 'Cross the Mirror', desc: 'Open a game from the Mirror source.', icon: 'i-flip-horizontal-2', cat: 'Games', ev: 'mirrorOpen', goal: 1, pts: 10 },
  { id: 'game-on', name: 'Game On', desc: 'Open a game from the Games page.', icon: 'i-gamepad-2', cat: 'Games', ev: 'gameOpen', goal: 1, pts: 5 }
];
const Ach = (() => {
  let st = store.get(ACH_KEY, null); if (!st || typeof st !== 'object') st = {};
  st.c = st.c && typeof st.c === 'object' ? st.c : {}; st.s = st.s && typeof st.s === 'object' ? st.s : {}; st.got = st.got && typeof st.got === 'object' ? st.got : {};
  const defs = ACH_BASE.map(d => ({ ...d })), subs = [], queue = [];
  let quiet = false;
  const save = () => store.set(ACH_KEY, st);
  const find = id => defs.find(d => d.id === id);
  const prog = d => Math.min(d.goal, st.c[d.ev] || 0);
  function unlock(id) {
    const d = find(id); if (!d || st.got[id]) return false;
    st.got[id] = Date.now(); save();
    if (!quiet) { toast('Achievement unlocked: ' + d.name, 'ach'); }
    subs.forEach(f => { try { f(d); } catch { /* a listener failed */ } });
    check('all'); return true;
  }
  function check(ev) {
    defs.forEach(d => {
      if (st.got[d.id]) return;
      if (d.ev === 'all') { if (defs.filter(x => x.ev !== 'all').every(x => st.got[x.id])) unlock(d.id); return; }
      if (d.ev === ev || (d.also && d.also.includes(ev))) { if ((st.c[d.ev] || 0) >= d.goal || (d.also && d.also.includes(ev))) unlock(d.id); }
    });
  }
  const api = {
    track(ev, n = 1) { st.c[ev] = (st.c[ev] || 0) + n; save(); check(ev); },
    flag(ev) { if (st.c[ev]) return; st.c[ev] = 1; save(); check(ev); },
    max(ev, v) { if (v > (st.c[ev] || 0)) { st.c[ev] = v; save(); check(ev); } },
    uniq(ev, key) { const a = st.s[ev] || (st.s[ev] = []); if (a.includes(key)) return; a.push(key); if (a.length > 400) a.shift(); st.c[ev] = a.length; save(); check(ev); },
    unlock,
    /* a game or feature can add its own achievements; they keep their saved progress */
    add(list) { list.forEach(d => { if (!find(d.id)) defs.push({ cat: 'Mini-games', pts: 10, goal: 1, icon: 'i-trophy', ...d }); }); },
    all: () => defs,
    got: id => st.got[id] || 0,
    progress: prog,
    count: () => ({ done: defs.filter(d => st.got[d.id]).length, total: defs.length, pts: defs.reduce((a, d) => a + (st.got[d.id] ? d.pts || 0 : 0), 0), max: defs.reduce((a, d) => a + (d.pts || 0), 0) }),
    on: f => subs.push(f),
    reset() { st = { c: {}, s: {}, got: {} }; save(); subs.forEach(f => { try { f(null); } catch { /* ignore */ } }); },
    /* a game's best score, so a mastery goal can be checked and shown */
    get: ev => st.c[ev] || 0
  };
  defs.push({ id: 'completionist', name: 'Completionist', desc: 'Unlock every other achievement.', icon: 'i-crown', cat: 'Special', ev: 'all', goal: 1, pts: 100 });
  return api;
})();
