const APP_VERSION = '1.0.0';
const GSRC = { official: 'Official Sites', open: 'Open Source', puzzles: 'Puzzles', jam: 'js13k Game Jam' };   // your own games and the console games add themselves
/* experimental sources: off until switched on in Settings > Experiments */
const GEXP = {};
const gmOn = id => !GEXP[id] || !!(prefs.exp && prefs.exp[id]);
const gmVs = G => G.v.filter(v => gmOn(v.src));
const GPOP = ['Cookie Clicker', 'Slither.io', 'Minecraft Classic', 'Paper.io 2', '2048', 'Happy Wheels', 'Krunker', 'Tetris', 'Shell Shockers', 'Smash Karts', 'Bloxd.io', 'Infinite Craft', 'QWOP', 'uCity'];
/* the order of the "Featured" sort: smaller comes first */
const GM_TIER = { official: 0, open: 1, homebrew: 1, puzzles: 2, jam: 4 };
const GM_PAGE = 48;
const gmNorm = t => t.toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]/g, '');
const gmFull = (x, p) => /^https?:/.test(x) ? x : p + x;
const gmPretty = t => t.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Nes|Snes|Gba|Zx|Rpg)\b/g, m => m.toUpperCase());
const gmHue = k => { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 360; return h; };
const GM_TOTAL = OFFICIAL_GAMES.length + OPEN_GAMES.length + PUZZLE_GAMES.length + JAM_GAMES.length;
let gmReady = false, gmList = [], gmView = [], gmShown = 0, gmSrcSel = 'all', gmGenre = 'all', gmSort = 'rnd', gmSeen = false, gmCur = null, gmVer = 0, gmRun = 0, gmBlob = '', gmHtml = '', gmTimer = 0, gmAfterT = 0, gmIO = null;
const gmMap = new Map(), gmStat = {};
let gmFav = new Set(store.get('district.games.fav', []).filter(k => typeof k === 'string')), gmRecent = store.get('district.games.recent', []).filter(k => typeof k === 'string');
function gmAdd(items, src) {
  items.forEach(g => {
    const k = g.key || gmNorm(g.name || '') || (g.keep && g.name ? 'u' + [...g.name].map(c => c.codePointAt(0).toString(36)).join('').slice(0, 48) : ''); if (!k || /\$\{|undefined/.test(g.name)) return;
    let G = gmMap.get(k);
    if (!G) { G = { k, name: g.name.trim(), v: [], genre: '', thumb: '', r: Math.random(), t: 9 }; gmMap.set(k, G); gmList.push(G); }
    G.t = Math.min(G.t, g.tier !== undefined ? g.tier : GM_TIER[src] !== undefined ? GM_TIER[src] : 0);
    G.v.push({ url: g.url, src, base: !!g.base, direct: !!g.direct, own: !!g.own, emu: !!g.emu, tab: !!g.tab, file: g.file || '', id: g.id || '' });
    if (g.genre && !G.genre) G.genre = g.genre; if (g.thumb && !G.thumb) G.thumb = g.thumb; if (g.by && !G.by) G.by = g.by;
  });
}
/* the built-in lists (data/official-games.js, open-games.js and jam-games.js) */
const gmSlugOf = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function gmEmbedded() {
  gmAdd(OFFICIAL_GAMES.map(([name, url, genre, by]) => ({ name, url, genre, by, thumb: '/data/covers/' + gmSlugOf(name) + '.jpg', tab: true })), 'official');
  gmAdd(OPEN_GAMES.map(([name, url, genre, by]) => ({ name, url, genre, by, thumb: '/data/covers/' + gmSlugOf(name) + '.jpg', direct: true })), 'open');
  gmAdd(PUZZLE_GAMES.map(([name, id]) => ({ name, url: '/puzzles/' + id + '.html', genre: 'puzzle', by: 'Simon Tatham', thumb: '/data/covers/puzzle-' + id + '.jpg', direct: true, own: true })), 'puzzles');
  // games made for the js13kGames contest, played on the contest's own site. Their names can repeat, so each is keyed by its address.
  gmAdd(JAM_GAMES.map(([slug, name, ext, top]) => ({ name, key: 'jam:' + slug, url: JAM_BASE + slug + '/', thumb: JAM_BASE + slug + '/.t.' + ext, tab: true, tier: top ? 3 : undefined })), 'jam');
  gmStat.official = gmStat.open = gmStat.puzzles = gmStat.jam = 'ok';
}
/* lists that earlier versions saved in this browser, for libraries District no longer has */
try { Object.keys(localStorage).filter(k => k === 'district.scratch.more' || (k.startsWith('district.games.c.') && !k.startsWith('district.games.c.c-'))).forEach(k => localStorage.removeItem(k)); } catch { /* storage is off */ }

/* ---- fetching ---- */
const jget = async (u, tries = 2) => {
  let err;
  for (let i = 0; i < tries; i++) {
    try { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000), r = await fetch(u, { signal: ac.signal }); clearTimeout(tm); if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
    catch (e) { err = e; await new Promise(r => setTimeout(r, 500)); }
  }
  throw err;
};
const jjson = async u => (await jget(u)).json();
const IMG_RE = /\.(png|jpe?g|webp|gif|svg|ico)$/i, IMG_KEY = /(icon|cover|thumb|logo|poster|preview|banner|splash|tile|image|og)/i;
function imgIndex(files) {
  const idx = new Map();
  files.forEach(f => { if (!IMG_RE.test(f.p)) return; const i = f.p.lastIndexOf('/'), d = i < 0 ? '' : f.p.slice(0, i); (idx.get(d) || idx.set(d, []).get(d)).push(f); });
  return idx;
}
function bestImg(idx, dir) {
  for (const sub of ['', 'images', 'img', 'assets', 'assets/images', 'assets/img', 'icons', 'media', 'thumb', 'thumbs']) {
    const list = idx.get(sub ? dir + '/' + sub : dir); if (!list) continue;
    const keyed = list.find(f => IMG_KEY.test(f.p.split('/').pop())) || list.filter(f => f.size > 3000 && f.size < 700000).sort((a, b) => a.p.length - b.p.length)[0] || list[0];
    if (keyed) return keyed.p;
  }
  return '';
}
/* ---- a GitHub repository you added as a source (18-custom.js): every game is found from its full file list ---- */
const gmEnc = p => p.split('/').map(enc).join('/');
const gmCacheKey = id => 'district.games.c.' + id;
async function gmCached(id, fn) {
  const c = store.get(gmCacheKey(id), null), un = l => l.map(([name, url, thumb, f, genre]) => ({ name, url, thumb, genre: genre || '', direct: !!(f & 1), base: !!(f & 4) }));
  if (c && Array.isArray(c.l) && c.l.length && Date.now() - c.t < 6 * 3600e3) return un(c.l);
  try {
    const list = await fn();
    if (list.length) { try { store.set(gmCacheKey(id), { t: Date.now(), l: list.map(g => [g.name, g.url, g.thumb || '', (g.direct ? 1 : 0) | (g.base ? 4 : 0), g.genre || '']) }); } catch { /* storage full */ } }
    return list;
  } catch (e) { if (c && Array.isArray(c.l) && c.l.length) return un(c.l); throw e; }
}
async function repoFiles(repo, branch) {
  try { const j = await jjson('https://data.jsdelivr.com/v1/packages/gh/' + repo + '@' + branch + '?structure=flat'), f = j.files || j; if (Array.isArray(f) && f.length) return f.map(x => ({ p: String(x.name).replace(/^\//, ''), size: x.size || 0 })); } catch { /* too big or unavailable */ }
  try { const d = await jjson('https://api.github.com/repos/' + repo + '/git/trees/' + enc(branch) + '?recursive=1'); if (Array.isArray(d.tree) && !d.truncated) return d.tree.filter(x => x.type === 'blob').map(x => ({ p: x.path, size: x.size || 0 })); } catch { /* try walking */ }
  return null;
}
async function ghDir(repo, branch, path) {
  let sha = branch;
  for (const seg of String(path || '').split('/').filter(Boolean)) {
    const t = await jjson('https://api.github.com/repos/' + repo + '/git/trees/' + enc(sha)), e = (t.tree || []).find(x => x.path === seg && x.type === 'tree');
    if (!e) return []; sha = e.sha;
  }
  return (await jjson('https://api.github.com/repos/' + repo + '/git/trees/' + enc(sha))).tree || [];
}
const BAD_DIR = /(^|\/)(\.github|\.gitlab|methods|inline-tools|node_modules|\.vscode)(\/|$)/i;
const NOT_GAME = /^(readme|license|about|credits|privacy|terms|404|error|help|support|changelog|contributing)\.(html?|xhtml)$/i;
const FSRC = {};   // filled in by 18-custom.js
function folderEntries(spec, files) {
  const prefix = spec.prefix || '', excluded = new Set((spec.excluded || []).map(x => x.toLowerCase())), containers = new Set((spec.containers || []).map(x => x.toLowerCase()));
  const rank = f => { f = f.toLowerCase(); const i = ['index.html', 'index.htm', 'game.html', 'game.htm', 'play.html', 'play.htm', 'start.html', 'start.htm', 'main.html', 'main.htm', 'launch.html', 'launch.htm'].indexOf(f); return i < 0 ? 99 : i; };
  const idx = imgIndex(files), groups = new Map(), roots = [], out = [];
  for (const { p: path } of files) {
    if (!/\.html?$/i.test(path) || BAD_DIR.test(path) || (prefix && !path.startsWith(prefix))) continue;
    const parts = (prefix ? path.slice(prefix.length) : path).split('/').filter(Boolean); if (!parts.length) continue;
    const file = parts[parts.length - 1];
    if (parts.length === 1) { if (/^index\.html?$/i.test(file) || NOT_GAME.test(file)) continue; roots.push({ path, name: gmPretty(file.replace(/\.html?$/i, '')) }); continue; }
    const first = parts[0]; if (first.startsWith('.') || excluded.has(first.toLowerCase()) || NOT_GAME.test(file)) continue;
    const isC = containers.has(first.toLowerCase()) && parts.length >= 3, folder = isC ? first + '/' + parts[1] : first, title = isC ? parts[1] : first;
    (groups.get(folder) || groups.set(folder, []).get(folder)).push({ path, title, rank: rank(file), depth: parts.length });
  }
  const add = (path, name, dir) => { const img = dir ? bestImg(idx, prefix + dir) || bestImg(idx, dir) : ''; out.push({ name, url: spec.base + gmEnc(path), thumb: img ? spec.base + gmEnc(img) : '', direct: true }); };
  groups.forEach((list, folder) => { list.sort((a, b) => a.rank - b.rank || a.depth - b.depth || a.path.localeCompare(b.path)); add(list[0].path, gmPretty(list[0].title.replace(/([a-z0-9])([A-Z])/g, '$1 $2')), folder); });
  roots.forEach(r => add(r.path, r.name, ''));
  return out;
}
async function folderShallow(spec) {
  const out = [], pre = (spec.prefix || '').replace(/\/$/, ''), ex = new Set((spec.excluded || []).map(x => x.toLowerCase())), co = new Set((spec.containers || []).map(x => x.toLowerCase()));
  (await ghDir(spec.repo, spec.branch, pre)).forEach(e => {
    const path = (pre ? pre + '/' : '') + e.path;
    if (e.type === 'tree' && !e.path.startsWith('.') && !ex.has(e.path.toLowerCase()) && !co.has(e.path.toLowerCase())) out.push({ name: gmPretty(e.path.replace(/([a-z0-9])([A-Z])/g, '$1 $2')), url: spec.base + gmEnc(path) + '/index.html', direct: true });
    else if (e.type === 'blob' && /\.html?$/i.test(e.path) && !/^index\.html?$/i.test(e.path) && !NOT_GAME.test(e.path)) out.push({ name: gmPretty(e.path.replace(/\.html?$/i, '')), url: spec.base + gmEnc(path), direct: true });
  });
  for (const c of spec.containers || []) { try { (await ghDir(spec.repo, spec.branch, c)).forEach(e => { if (e.type === 'tree') out.push({ name: gmPretty(e.path), url: spec.base + gmEnc(c + '/' + e.path) + '/index.html', direct: true }); }); } catch { /* container missing */ } }
  return out;
}
async function loadFolderSource(id) {
  const spec = FSRC[id];
  const files = await repoFiles(spec.repo, spec.branch);
  const list = files ? folderEntries(spec, files) : await folderShallow(spec);
  if (!list.length) throw new Error('No games found');
  return list;
}
/* a .swf file you added yourself plays through Ruffle */
const swfDoc = (url, name) => '<!doctype html><html><head><meta charset="utf-8"><title>' + escH(name) + '</title><style>html,body{margin:0;height:100%;background:#000}ruffle-player{display:block;width:100%;height:100%}</style><script>window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config={autoplay:"on",unmuteOverlay:"visible",splashScreen:false,letterbox:"on",allowScriptAccess:false};<\/script><script src="https://unpkg.com/@ruffle-rs/ruffle"><\/script></head><body><script>addEventListener("load",function(){try{var p=window.RufflePlayer.newest().createPlayer();document.body.append(p);p.ruffle().load(' + JSON.stringify(url) + ')}catch(e){document.body.innerHTML="<p style=\\"color:#ccc;font:16px sans-serif;padding:24px\\">Flash player could not start: "+e.message+"</p>"}});<\/script></body></html>';
function gmDropSource(id) { for (let i = gmList.length - 1; i >= 0; i--) { const G = gmList[i]; G.v = G.v.filter(v => v.src !== id); if (!G.v.length) { gmMap.delete(G.k); gmList.splice(i, 1); } } }
async function gmRefresh() {
  Object.keys(GLOAD).forEach(id => { try { localStorage.removeItem(gmCacheKey(id)); } catch { /* ignore */ } gmDropSource(id); gmStat[id] = ''; });
  if (gmReady) { gmCount(); gmAfter(); } gmRemote();
}
const GLOAD = {};   // sources that are loaded when the page opens: the Game Boy list (30-homebrew.js) and your own
async function gmLoadSource(id) {
  if (!GLOAD[id] || gmStat[id] === 'ld' || gmStat[id] === 'ok') return;
  gmStat[id] = 'ld'; gmCount();
  try { gmAdd(await GLOAD[id](), id); gmStat[id] = 'ok'; } catch { gmStat[id] = 'er'; }
  clearTimeout(gmAfterT); gmAfterT = setTimeout(gmAfter, 250);
}
function gmRemote() { Object.keys(GLOAD).filter(gmOn).forEach(gmLoadSource); }
function gmAfter() {
  gmCount(); gmBuildSrc(); gmBuildChips(); gmRows();
  if (gmShown <= GM_PAGE && gmReady) gmApply(true);
}
function gmCount() {
  const keys = Object.keys(gmStat).filter(gmOn), ok = keys.filter(k => gmStat[k] === 'ok').length;
  const shown = gmList.filter(G => G.v.some(v => gmOn(v.src))).length;
  el.gmCount.textContent = shown.toLocaleString() + ' games from ' + ok + ' of ' + keys.length + ' sources' + (keys.some(k => gmStat[k] === 'ld') ? ' · loading more…' : '');
}
function gmBuildSrc() {
  const counts = {}; gmList.forEach(G => new Set(G.v.map(v => v.src)).forEach(s => { counts[s] = (counts[s] || 0) + 1; }));
  const o = [['all', 'All sources'], ...Object.keys(GSRC).filter(gmOn).map(k => [k, GSRC[k] + (gmStat[k] === 'er' ? ' (offline)' : counts[k] ? ' (' + counts[k].toLocaleString() + ')' : gmStat[k] === 'ld' ? ' (loading)' : '')])];
  const w = dropdown({ k: 'gmsrc', t: 'Source', o, onPick: v => { gmSrcSel = v; gmApply(); } }); w.paint(gmSrcSel); el.gmSrcWrap.replaceChildren(w);
}
const gmFavCount = () => gmList.filter(G => gmFav.has(G.k)).length;
function gmBuildChips() {
  const gc = {}; gmList.forEach(G => { if (G.genre) gc[G.genre] = (gc[G.genre] || 0) + 1; });
  const items = [['all', 'All', gmList.length], ['fav', '★ Saved', gmFavCount()], ...Object.entries(gc).sort((a, b) => b[1] - a[1]).map(([g, n]) => [g, gmPretty(g), n])];
  el.gmChips.replaceChildren(...items.map(([id, label, n]) => {
    const b = mk('button', 'gchip'), s = mk('small'); b.type = 'button'; b.dataset.g = id; b.setAttribute('aria-pressed', id === gmGenre); b.append(label); s.textContent = n.toLocaleString(); b.append(s);
    b.addEventListener('click', () => { gmGenre = id; el.gmChips.querySelectorAll('.gchip').forEach(c => c.setAttribute('aria-pressed', c.dataset.g === id)); gmApply(); });
    return b;
  }));
}
function gmImage(box, G) {
  const im = mk('img'); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.referrerPolicy = 'no-referrer';
  let tries = [];
  const start = u => {
    const m = u.match(/^(.*)\.(png|jpe?g|webp|gif)(\?.*)?$/i);
    tries = m ? ['png', 'jpg', 'webp', 'jpeg'].filter(x => x !== m[2].toLowerCase()).map(x => m[1] + '.' + x + (m[3] || '')) : [];
    im.src = u;
  };
  im.onerror = () => { const n = tries.shift(); if (n) im.src = n; else { im.remove(); box.classList.add('nothumb'); } };
  box.append(im);
  if (G.thumb) start(G.thumb);
  else { im.remove(); box.classList.add('nothumb'); }
}
/* which version to open: when the list is filtered by a source, the game opens from that source and not the default one */
const gmVerFor = G => { if (gmSrcSel === 'all') return 0; const i = gmVs(G).findIndex(v => v.src === gmSrcSel); return i < 0 ? 0 : i; };
const gmShuffle = () => gmList.forEach(G => { G.r = Math.random(); });
function gmCard(G, i, small) {
  const c = mk('div', 'gcard'), b = mk('button', 'gplay'), img = mk('div', 'gimg'), ov = mk('div', 'gov'), meta = mk('div', 'gmeta'), n = mk('b'), sm = mk('small'), f = mk('button', 'gfav');
  c.style.setProperty('--i', small ? 0 : i % 14);
  b.type = 'button'; b.setAttribute('aria-label', 'Play ' + G.name);
  img.style.setProperty('--h', gmHue(G.k)); img.dataset.i = G.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  gmImage(img, G);
  ov.append(svg('s-play')); img.append(ov);
  n.textContent = G.name; const srcs = [...new Set(gmVs(G).map(v => v.src))].sort((a, b) => (b === gmSrcSel) - (a === gmSrcSel)).map(k => GSRC[k] || k);
  sm.textContent = G.by ? 'By ' + G.by : srcs.slice(0, 2).join(' · ') + (srcs.length > 2 ? ' +' + (srcs.length - 2) : ''); meta.append(n, sm); b.append(img, meta);
  b.addEventListener('click', () => gmGo(G, gmVerFor(G)));
  f.type = 'button'; f.setAttribute('aria-label', 'Save ' + G.name + ' to favorites'); f.setAttribute('aria-pressed', gmFav.has(G.k)); f.append(svg('s-star'));
  f.addEventListener('click', () => { gmToggleFav(G); f.setAttribute('aria-pressed', gmFav.has(G.k)); });
  c.append(b, f); return c;
}
/* each game has its own address: district://games/<source>/<game file> */
function gmSlug(v, G) {
  if (v.emu && v.file) return v.file.replace(/\s+/g, '-').replace(/[^\w.\-]+/g, '');   // every console game is played from the same page, so the file name is what tells them apart
  if (v.src === 'official' || v.src === 'open' || v.src === 'puzzles') return gmSlugOf(G.name);
  let p = (v.url || '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/[?#].*$/, '');
  try { p = decodeURIComponent(p); } catch { /* keep the raw path */ }
  const seg = p.split('/').filter(Boolean); let last = seg.pop() || '';
  if (/^index\.html?$/i.test(last) && seg.length) last = seg.pop();
  return (last || G.name).trim().replace(/\s+/g, '-').replace(/[^\w.\-]+/g, '') || gmNorm(G.name) || 'game';
}
const gmLink = (G, ver) => { const v = gmVs(G)[ver || 0] || gmVs(G)[0]; return v ? GAMES_PFX + v.src + '/' + gmSlug(v, G) : GAMES_URL; };
function gmFindLink(src, slug) {
  const want = slug.toLowerCase();
  for (const G of gmList) { const vs = gmVs(G); for (let i = 0; i < vs.length; i++) if (vs[i].src === src && gmSlug(vs[i], G).toLowerCase() === want) return { G, i }; }
  return null;
}
let gmWant = '', gmPending = null, gmLinkRun = 0;
function gmRemember(G) { if (prefs.gamesRecent) { gmRecent = [G.k, ...gmRecent.filter(k => k !== G.k)].slice(0, 12); store.set('district.games.recent', gmRecent); } }
/* a game that lives on its own website (tab: true) opens there, in a District tab, like any other page */
function gmOpenSite(G, v) {
  gmRemember(G);
  if (entry().url && prefs.tabsBar) newTab(true);
  goTo({ url: v.url, label: G.name });
  gmRows();
}
function gmGo(G, ver) {
  const mv = gmVs(G)[ver || 0] || gmVs(G)[0];
  if (mv.tab) { gmOpenSite(G, mv); return; }
  const url = gmLink(G, ver);
  if (entry().url === url && !el.gmPlay.hidden) return;
  gmPending = { url, G, i: ver || 0 };
  if (entry().url === url) { gmWant = ''; gmSync(url); return; }
  openInternal(url);
}
function gmSync(url) {
  if (CONFIG.gamesOff) return;
  if (url === GAMES_URL) { gmWant = ''; if (!el.gmPlay.hidden) gmClose(false); return; }
  if (gmWant === url && !el.gmPlay.hidden) return;
  gmWant = url; gmOpenLink(url);
}
async function gmOpenLink(url) {
  const m = /^district:games\/([^/]+)\/(.+)$/.exec(url), my = ++gmLinkRun; if (!m) return;
  let src = m[1].toLowerCase(), slug = m[2]; try { slug = decodeURIComponent(slug); } catch { /* use as typed */ }
  let hit = gmPending && gmPending.url === url ? gmPending : null; gmPending = null;
  if (!hit) hit = gmFindLink(src, slug);
  if (!hit && GLOAD[src] && gmOn(src)) {
    gmCur = null; el.gmPtitle.textContent = 'Finding game…'; el.gmVers.replaceChildren(); el.gmPlay.hidden = false; gmLoadUi(true, 'Finding the game…', 15);
    gmLoadSource(src);
    for (let k = 0; k < 160 && gmStat[src] === 'ld'; k++) await new Promise(r => setTimeout(r, 250));
    hit = gmFindLink(src, slug);
  }
  if (my !== gmLinkRun || entry().url !== url) return;
  if (!hit) { gmCur = null; el.gmPtitle.textContent = 'Game not found'; el.gmPlay.hidden = false; gmLoadUi(true, 'This game link doesn’t match a game right now. The game may have moved, or its source is offline.'); el.gmFrame.src = 'about:blank'; return; }
  const site = gmVs(hit.G)[hit.i];
  if (site && site.tab) {   // a typed or saved game address: this tab goes to the game's site, in place of the game address
    gmWant = ''; gmRemember(hit.G); const e = entry(); e.url = site.url; e.label = hit.G.name; delete e.icon; render(); return;
  }
  gmPlay(hit.G, hit.i);
  const e = entry(); if (e.url === url && e.label !== hit.G.name) { e.label = hit.G.name; render(); }
}
function gmLeave() {
  const e = entry();
  if (isGameUrl(e.url)) { const p = cur.entries[cur.i - 1]; if (p && p.url === GAMES_URL) step(-1); else goTo({ url: GAMES_URL, label: 'Games', icon: 's-games' }); }
  else gmClose(false);
}
function gmToggleFav(G) {
  if (gmFav.has(G.k)) gmFav.delete(G.k); else gmFav.add(G.k);
  store.set('district.games.fav', [...gmFav]);
  const chip = el.gmChips.querySelector('[data-g=fav] small'); if (chip) chip.textContent = gmFavCount();
  if (gmCur === G) paintFav();
  if (gmGenre === 'fav' && !gmFav.has(G.k)) gmApply(true);
}
function gmMoreCards() {
  const next = gmView.slice(gmShown, gmShown + GM_PAGE);
  el.gmGrid.append(...next.map((G, i) => gmCard(G, i))); gmShown += next.length;
}
function gmApply(keepScroll) {
  const q = el.gmQ.value.trim().toLowerCase(), qk = gmNorm(q);
  const L = gmList.filter(G => (!q || G.name.toLowerCase().includes(q) || (qk && G.k.includes(qk))) && G.v.some(v => gmOn(v.src)) && (gmSrcSel === 'all' || G.v.some(v => v.src === gmSrcSel)) && (gmGenre === 'all' || (gmGenre === 'fav' ? gmFav.has(G.k) : G.genre === gmGenre)));
  if (gmSort === 'az') L.sort((a, b) => a.name.localeCompare(b.name)); else if (gmSort === 'za') L.sort((a, b) => b.name.localeCompare(a.name));
  else { const rank = G => !q ? 0 : G.name.toLowerCase().startsWith(q) ? 0 : 1; L.sort((a, b) => rank(a) - rank(b) || a.t - b.t || a.r - b.r); }
  gmView = L; gmShown = 0; el.gmGrid.replaceChildren(); gmMoreCards();
  el.gmEmpty.hidden = !!L.length;
  const filtered = !!q || gmSrcSel !== 'all' || gmGenre !== 'all';
  el.gmGridTitle.textContent = filtered ? L.length.toLocaleString() + ' result' + (L.length === 1 ? '' : 's') : 'All games';
  gmRows(filtered);
  if (!keepScroll) el.gmScroll.scrollTop = 0;
}
function gmRows(hide) {
  const filtered = hide !== undefined ? hide : !!el.gmQ.value.trim() || gmSrcSel !== 'all' || gmGenre !== 'all';
  const rec = prefs.gamesRecent ? gmRecent.map(k => gmMap.get(k)).filter(Boolean) : [];
  el.gmRecentSec.hidden = filtered || !rec.length; el.gmRecent.replaceChildren(...rec.map(G => gmCard(G, 0, true)));
  const pop = []; GPOP.forEach(n => { const k = gmNorm(n), G = gmMap.get(k) || gmList.find(x => x.k.startsWith(k)); if (G && !pop.includes(G)) pop.push(G); });
  pop.sort((a, b) => !!b.thumb - !!a.thumb);
  el.gmPopSec.hidden = filtered || !pop.length; el.gmPop.replaceChildren(...pop.slice(0, 14).map(G => gmCard(G, 0, true)));
}
if (CONFIG.gamesOff) el.gamesPage.classList.add('off');   // maintenance: the page shows only the notice
function gmInit() {
  gmReady = true;
  const ws = dropdown({ k: 'gmsort', t: 'Sort', o: [['rnd', 'Featured'], ['az', 'A to Z'], ['za', 'Z to A']], onPick: v => { gmSort = v; gmApply(); } });
  ws.paint(gmSort); el.gmSortWrap.append(ws);
  gmEmbedded(); gmCount(); gmBuildSrc(); gmBuildChips(); gmApply(true);
  let qt = 0; el.gmQ.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => gmApply(), 140); });
  el.gmRand.addEventListener('click', () => { const L = gmView.length ? gmView : gmList; if (L.length) { const G = L[Math.random() * L.length | 0]; gmGo(G, gmVerFor(G)); } });
  gmIO = new IntersectionObserver(es => { if (es[0].isIntersecting && gmShown < gmView.length) gmMoreCards(); }, { root: el.gmScroll, rootMargin: '500px' });
  gmIO.observe(el.gmMore);
  el.gmBack.addEventListener('click', gmLeave);
  el.gmPlink.addEventListener('click', () => { if (gmCur) copyText('district://' + gmLink(gmCur, gmVer).slice(9), () => toast('Game link copied.')); });
  el.gmPrel.addEventListener('click', () => gmLoad());
  el.gmPfull.addEventListener('click', () => { if (el.gmFrame.requestFullscreen) el.gmFrame.requestFullscreen().catch(() => {}); });
  el.gmPcloak.addEventListener('click', gmOpenCloaked);
  el.gmPfav.addEventListener('click', () => { if (gmCur) gmToggleFav(gmCur); });
  luSym('globe'); el.gmPprox.append(svg('i-globe'));
  el.gmPprox.addEventListener('click', () => { if (!gmCur) return; gmProx = !gmProx; el.gmPprox.setAttribute('aria-pressed', gmProx); gmLoad(); toast(gmProx ? 'Loading this game through the proxy.' : 'Loading this game directly.', 'info'); });
  el.gmPsave.addEventListener('click', () => { setv('gamesSaves', !prefs.gamesSaves); syncSettings(); paintSave(); gmLoad(); toast(prefs.gamesSaves ? 'Game saves on. Games can keep their progress.' : 'Game saves off. Games run in a sandbox.'); });
  gmRemote();
}
