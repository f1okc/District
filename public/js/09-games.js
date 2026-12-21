const GPFX = { a: 'https://cdn.jsdelivr.net/gh/AlexDuyNguyen/gamesiteallprojects@main/games/', e: 'https://cdn.jsdelivr.net/gh/NoahsAmazingTutoringHelp/', s: 'https://cdn.jsdelivr.net/gh/BradleyLikesCoding/thingy@main/semag/', u: 'https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile/UGS-Files/' };
const APP_VERSION = '1.0.0';
const GSRC = { alpha: 'Alpha', nth: 'NTH', selenite: 'Selenite', ugs: 'UGS', dominum: 'Dominum', gnmath: 'GN Math', lumin: 'Lumin', nebula: 'Nebula CDN', seraph: 'Seraph', ckv: 'CKV', truffled: 'Truffled', ugcdn: 'UG-CDN', x3kh0: '3kh0 Assets', x8rr: 'X8rr', gfiles: 'gfiles', scratch: 'Scratch Views', chili: 'ChiliBowl', fgd: 'FGD (Flash)', offline: 'Offline HTML', archive: 'Internet Archive' };
/* experimental sources: off until switched on in Settings > Experiments */
const GEXP = {};
const gmOn = id => !GEXP[id] || !!(prefs.exp && prefs.exp[id]);
const gmVs = G => { const vs = G.v.filter(v => gmOn(v.src)); return vs.some(v => v.mirror) ? vs.filter(v => !v.mirror).concat(vs.filter(v => v.mirror)) : vs; };
const GPOP = ['Slope', 'Minecraft', 'Subway Surfers', 'Cookie Clicker', '2048', 'Tetris', 'Geometry Dash', 'Retro Bowl', 'Drift Hunters', 'Run 3', 'Crossy Road', 'Fireboy and Watergirl', 'Flappy Bird', 'Basketball Stars', 'Snow Rider 3D', 'Moto X3M', 'Among Us', 'Paper io 2'];
const GM_PAGE = 48;
const gmNorm = t => t.toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]/g, '');
const gmFull = (x, p) => /^https?:/.test(x) ? x : p + x;
const gmPretty = t => t.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Nes|Snes|Gba|Zx)\b/g, m => m.toUpperCase());
const gmHue = k => { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 360; return h; };
const GM_TOTAL = GD.a.length + GD.e.length + GD.s.length + GD.u.split('|').length;
function fmtUGS(file) {
  let n = file.toLowerCase().startsWith('cl') ? file.slice(2) : file;
  n = n.replace(/(ifnoaboutblank|noaboutblank|maybeidk|imprettysureitsexactlythesameidk)/gi, '');
  n = n.replace(/[_\-]+/g, ' ').replace(/\(.*?\)/g, ' ').replace(/\[.*?\]/g, ' ').replace(/\./g, ' ');
  n = n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2');
  n = n.replace(/\s+/g, ' ').trim();
  n = n.replace(/\b(\d+)\s*[vV]\s*(\d+)\b/g, '$1v$2');
  n = n.replace(/\b(2|3)\s*[dD]\b/g, (_, d) => d + 'D');
  n = n.replace(/\b[vV][sS]\b/g, 'vs');
  n = n.replace(/\b[xX]\s*(\d+)\b/g, (m, x) => 'x' + x);
  const AC = new Set(['LOL', 'FIFA', 'NBA', 'NFL', 'NHL', 'MLB', 'IO', 'HD', 'VR', 'AR', 'GBA', 'GBC', 'NES', 'SNES', 'N64', 'RPG', 'FPS', 'TD', '3D', '2D', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'X', 'FNF', 'GTA', 'BTD', 'PC']);
  const LC = new Set(['of', 'the', 'and', 'a', 'an', 'in', 'on', 'to', 'for', 'at', 'by', 'from', 'or']);
  const words = n.split(' ').map(w => { const u = w.toUpperCase(), l = w.toLowerCase(); if (AC.has(u)) return u; if (LC.has(l)) return l; return l.charAt(0).toUpperCase() + l.slice(1); });
  if (words.length) words[0] = words[0].charAt(0).toUpperCase() + words[0].slice(1);
  return words.join(' ').replace(/\s+/g, ' ').trim();
}
let gmReady = false, gmList = [], gmView = [], gmShown = 0, gmSrcSel = 'all', gmGenre = 'all', gmSort = 'rnd', gmSeen = false, gmCur = null, gmVer = 0, gmRun = 0, gmBlob = '', gmHtml = '', gmTimer = 0, gmAfterT = 0, gmIO = null;
const gmMap = new Map(), gmStat = {};
let gmFav = new Set(store.get('district.games.fav', []).filter(k => typeof k === 'string')), gmRecent = store.get('district.games.recent', []).filter(k => typeof k === 'string');
function gmAdd(items, src) {
  items.forEach(g => {
    const k = gmNorm(g.name || '') || (g.keep && g.name ? 'u' + [...g.name].map(c => c.codePointAt(0).toString(36)).join('').slice(0, 48) : ''); if (!k || /\$\{|undefined/.test(g.name)) return;
    let G = gmMap.get(k);
    if (!G) { G = { k, name: g.name.trim(), v: [], genre: '', thumb: '', tok: '', r: Math.random() }; gmMap.set(k, G); gmList.push(G); }
    G.v.push({ url: g.url, src, base: !!g.base, direct: !!g.direct, swf: !!g.swf, px: !!g.px, mirror: !!g.mirror, emu: !!g.emu, file: g.file || '', id: g.id || '' });
    if (g.genre && !G.genre) G.genre = g.genre; if (g.thumb && !G.thumb) G.thumb = g.thumb; if (g.tok && !G.tok) G.tok = g.tok;
  });
}
function gmEmbedded() {
  gmAdd(GD.a.map(([n, p]) => ({ name: n, url: gmFull(p, GPFX.a), genre: /^https?:/.test(p) ? '' : p.split('/')[0] })), 'alpha');
  gmAdd(GD.e.map(([n, p, t]) => ({ name: n, url: gmFull(p, GPFX.e), thumb: t ? gmFull(t, GPFX.e) : '' })), 'nth');
  gmAdd(GD.s.map(([n, id]) => ({ name: n, url: GPFX.s + id + '/index.html', thumb: GPFX.s + id + '/cover.png' })), 'selenite');
  gmAdd(GD.u.split('|').map(id => ({ name: fmtUGS(id), url: GPFX.u + encodeURIComponent(id + '.html') })), 'ugs');
  ['alpha', 'nth', 'selenite', 'ugs'].forEach(k => { gmStat[k] = 'ok'; });
}

/* ---- remote sources ---- */
const jget = async (u, tries = 2) => {
  let err;
  for (let i = 0; i < tries; i++) {
    try { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000), r = await fetch(u, { signal: ac.signal }); clearTimeout(tm); if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
    catch (e) { err = e; await new Promise(r => setTimeout(r, 500)); }
  }
  throw err;
};
const jjson = async u => (await jget(u)).json(), jtext = async u => (await jget(u)).text();
const IMG_RE = /\.(png|jpe?g|webp|gif|svg|ico)$/i, IMG_KEY = /(icon|cover|thumb|logo|poster|preview|banner|splash|tile|image|og)/i;
async function treeFiles(repo) {
  for (const br of ['main', 'master']) for (const u of ['https://data.jsdelivr.com/v1/packages/gh/' + repo + '@' + br + '?structure=flat', 'https://data.jsdelivr.com/v1/package/gh/' + repo + '@' + br + '/flat']) {
    try { const j = await jjson(u), f = j.files || j; if (Array.isArray(f) && f.length) return { br, files: f.map(x => ({ p: String(x.name).replace(/^\//, ''), size: x.size || 0 })) }; } catch { /* try the next listing */ }
  }
  throw new Error('No file listing for ' + repo);
}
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
function treeGames(files, base) {
  const idx = imgIndex(files), roots = new Map();
  files.forEach(f => { if (/(^|\/)index\.html?$/i.test(f.p)) { const i = f.p.lastIndexOf('/'); if (i > 0) roots.set(f.p.slice(0, i), f.p); } });
  const out = [];
  roots.forEach((file, dir) => {
    if (dir.split('/').some((_, n, a) => n < a.length - 1 && roots.has(a.slice(0, n + 1).join('/')))) return; // nested page of another game
    const img = bestImg(idx, dir), name = gmPretty(dir.split('/').pop());
    out.push({ name, url: base + file, thumb: img ? base + img : '', base: true });
  });
  return out;
}
async function loadTree(repo) {
  const { br, files } = await treeFiles(repo);
  return treeGames(files, 'https://cdn.jsdelivr.net/gh/' + repo + '@' + br + '/');
}
async function loadGmshelf(repo) {
  const root = 'https://cdn.jsdelivr.net/gh/gmshelf/' + repo + '/';
  let list = [], files = null;
  try { files = await treeFiles('gmshelf/' + repo); } catch { /* images and fallback listing unavailable */ }
  try {
    const j = await jjson(root + repo + '.json'); const arr = Array.isArray(j) ? j : j.games || j.list || Object.values(j);
    const idx = files ? imgIndex(files.files) : null;
    list = arr.filter(g => g && (g.name || g.title)).map(g => {
      const path = String(g.url || g.path || g.file || g.link || g.href || ''), url = /^https?:/.test(path) ? path : root + path.replace(/^\.?\//, '');
      let img = g.img || g.image || g.thumb || g.thumbnail || g.icon || g.cover || ''; img = img ? (/^https?:/.test(img) ? img : root + String(img).replace(/^\.?\//, '')) : '';
      if (!img && idx) { const rel = url.slice(root.length), dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''; const f = dir ? bestImg(idx, dir) : ''; if (f) img = root + f; }
      return { name: g.name || g.title, url, thumb: img, base: true };
    }).filter(g => /\.html?(\?|$)/i.test(g.url) || !/\.[a-z0-9]{2,5}(\?|$)/i.test(g.url));
  } catch { /* fall back to the folder listing */ }
  if (!list.length && files) list = treeGames(files.files, 'https://cdn.jsdelivr.net/gh/gmshelf/' + repo + '@' + files.br + '/');
  if (!list.length) throw new Error('Empty library');
  return list;
}
let luminP = null;
function luminInit() {
  return luminP || (luminP = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/gh/luminsdk/script@latest/lumin.min.js';
    sc.onload = async () => { try { await Lumin.init({ headless: true }); res(); } catch (e) { rej(e); } };
    sc.onerror = () => rej(new Error('Lumin SDK failed to load')); document.head.append(sc);
  }).catch(e => { luminP = null; throw e; }));
}
async function loadLumin() {
  await luminInit();
  let page = 1, pages = 1;
  do {
    const r = await Lumin.getGames({ page, limit: 100 }); pages = r.pages || 1;
    gmAdd((r.games || []).map(g => ({ name: g.name, url: 'lumin:' + g.id, tok: g.image_token })), 'lumin');
    clearTimeout(gmAfterT); gmAfterT = setTimeout(gmAfter, 600); page++;
  } while (page <= pages && page <= 60);
  return [];
}
const NEBULA = 'https://cdn.jsdelivr.net/gh/GoatTech-42/NEBULACDN@main';
const SERAPH = 'https://cdn.jsdelivr.net/gh/a456pur/seraph@main/';

/* ---- big GitHub libraries: every game is found from the repository's full file list ---- */
const gmEnc = p => p.split('/').map(enc).join('/');
const gmCacheKey = id => 'district.games.c.' + id;
async function gmCached(id, fn) {
  const c = store.get(gmCacheKey(id), null), un = l => l.map(([name, url, thumb, f, genre]) => ({ name, url, thumb, genre: genre || '', direct: !!(f & 1), swf: !!(f & 2), base: !!(f & 4), mirror: !!(f & 8) }));
  if (c && Array.isArray(c.l) && c.l.length && Date.now() - c.t < 6 * 3600e3) return un(c.l);
  try {
    const list = await fn();
    if (list.length) { try { store.set(gmCacheKey(id), { t: Date.now(), l: list.map(g => [g.name, g.url, g.thumb || '', (g.direct ? 1 : 0) | (g.swf ? 2 : 0) | (g.base ? 4 : 0) | (g.mirror ? 8 : 0), g.genre || '']) }); } catch { /* storage full */ } }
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
const FSRC = {
  x8rr: { repo: 'x8rr/games', branch: 'main', base: 'https://raw.githack.com/x8rr/games/main/', containers: ['atlas-games'] },
  x3kh0: { repo: 'GalacticNetwork/3kh0-assets', branch: 'main', base: 'https://raw.githack.com/GalacticNetwork/3kh0-assets/main/', excluded: ['js', 'img'] },
  gfiles: { repo: 'HTML5GameArchive/gfiles', branch: 'master', base: 'https://raw.githack.com/HTML5GameArchive/gfiles/master/', prefix: 'games/' }
};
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
/* Flash and HTML packs (ChiliBowl, FGD, Offline HTML) */
const PACKS = {
  chili: { repo: 'CBGamesdev/chilibowlflash', branch: 'main', pages: 'https://cbgamesdev.github.io/chilibowlflash/', cdn: 'https://cdn.jsdelivr.net/gh/CBGamesdev/chilibowlflash@main/' },
  fgd: { repo: 'AmmarSAA/Flash-Games-Directory', branch: 'main', cdn: 'https://cdn.jsdelivr.net/gh/AmmarSAA/Flash-Games-Directory@main/' },
  offline: { repo: 'CoolDude2349/Offline-HTML-Games-Pack', branch: 'master', cdn: 'https://raw.githack.com/CoolDude2349/Offline-HTML-Games-Pack/master/' }
};
function packName(path) {
  const parts = path.split('/'); let f = parts[parts.length - 1] || '';
  if (/^index\.html?$/i.test(f)) f = parts[parts.length - 2] || f;
  return gmPretty(f.replace(/\.(html?|swf)$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim()) || 'Untitled game';
}
function packKeep(id, path) {
  const l = path.toLowerCase(); if (BAD_DIR.test(path)) return false;
  if (id === 'fgd') return l.endsWith('.swf');
  if (id === 'chili') return l.endsWith('.swf') || (/\.html?$/.test(l) && l !== 'index.html' && l !== '404.html' && !l.startsWith('example/'));
  return /\.html?$/.test(l) && (l.startsWith('offline/') || l.startsWith('other/'));
}
async function ghWalk(repo, branch, keep) {
  const out = [], q = [['', branch]]; let n = 0;
  while (q.length && n++ < 400) {
    const [dir, sha] = q.shift(); let t;
    try { t = (await jjson('https://api.github.com/repos/' + repo + '/git/trees/' + enc(sha))).tree || []; } catch { if (!out.length && n === 1) throw new Error('GitHub unavailable'); continue; }
    t.forEach(e => { const path = (dir ? dir + '/' : '') + e.path; if (e.type === 'tree') q.push([path, e.sha]); else if (keep(path)) out.push({ p: path, size: e.size || 0 }); });
  }
  return out;
}
async function loadPack(id) {
  const spec = PACKS[id];
  let files = await repoFiles(spec.repo, spec.branch);
  files = files ? files.filter(f => packKeep(id, f.p)) : await ghWalk(spec.repo, spec.branch, p => packKeep(id, p));
  const seen = new Set(), out = [];
  files.forEach(({ p }) => {
    const swf = /\.swf$/i.test(p), url = (id === 'chili' && !swf ? spec.pages : spec.cdn) + gmEnc(p);
    if (seen.has(url)) return; seen.add(url);
    out.push({ name: packName(p), url, direct: !swf, swf });
  });
  if (!out.length) throw new Error('No games found');
  return out;
}
const swfDoc = (url, name) => '<!doctype html><html><head><meta charset="utf-8"><title>' + escH(name) + '</title><style>html,body{margin:0;height:100%;background:#000}ruffle-player{display:block;width:100%;height:100%}</style><script>window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config={autoplay:"on",unmuteOverlay:"visible",splashScreen:false,letterbox:"on",allowScriptAccess:false};<\/script><script src="https://unpkg.com/@ruffle-rs/ruffle"><\/script></head><body><script>addEventListener("load",function(){try{var p=window.RufflePlayer.newest().createPlayer();document.body.append(p);p.ruffle().load(' + JSON.stringify(url) + ')}catch(e){document.body.innerHTML="<p style=\\"color:#ccc;font:16px sans-serif;padding:24px\\">Flash player could not start: "+e.message+"</p>"}});<\/script></body></html>';
function gmDropSource(id) { for (let i = gmList.length - 1; i >= 0; i--) { const G = gmList[i]; G.v = G.v.filter(v => v.src !== id); if (!G.v.length) { gmMap.delete(G.k); gmList.splice(i, 1); } } }
async function gmRefresh() {
  Object.keys(GLOAD).forEach(id => { try { localStorage.removeItem(gmCacheKey(id)); } catch { /* ignore */ } gmDropSource(id); gmStat[id] = ''; });
  if (gmReady) { gmCount(); gmAfter(); } gmRemote();
}
/* ---- Scratch Views: a CDN of Scratch games (github.com/nineloavesstudios-hash/Scratch-Views-CDN).
   The list is built in (data/scratch-games.js). Game files and cover pictures are always fetched through the
   District tunnel, never straight from the CDN. Each game is one big HTML file (10 to 20 MB). ---- */
const SCRATCH = { repo: 'nineloavesstudios-hash/Scratch-Views-CDN', branch: 'main' };
function scratchBases() {
  const own = store.get('district.scratch.base', '');   // advanced: point this at your own copy of the CDN
  if (typeof own === 'string' && /^https?:\/\//.test(own)) return [own.replace(/\/?$/, '/')];
  const at = SCRATCH.repo + '@' + SCRATCH.branch + '/';
  return ['https://cdn.jsdelivr.net/gh/' + at, 'https://fastly.jsdelivr.net/gh/' + at, 'https://raw.githubusercontent.com/' + SCRATCH.repo + '/' + SCRATCH.branch + '/'];
}
const scratchPath = (dir, name) => dir + '/' + enc(name);
const scratchCovers = stem => scratchBases().map(b => b + scratchPath('covers', 'Cover ' + stem + '.png'));
function scratchTitle(t) {
  const c = t.replace(/[\u3164\u2800\u200b-\u200f\ufe0f]/g, ' ').replace(/#\w+/g, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}[(]+/u, '').replace(/[^\p{L}\p{N})\]!?.]+$/u, '').trim();
  return c || t.trim();
}
function scratchItem([title, id, cover]) {
  const stem = title + ' - (' + id + ')';
  return { name: scratchTitle(title), url: 'scratch:' + id, file: 'gfiles/' + stem + '.html', id, px: true, keep: true, thumb: cover ? 'scratch:' + stem : '' };
}
function scratchRows(paths) {
  const covers = new Set(paths.filter(p => p.startsWith('covers/'))), rows = [];
  for (const p of paths) { const m = /^gfiles\/(.*) - \((\d+)\)\.html$/.exec(p); if (m) rows.push([m[1], m[2], covers.has('covers/Cover ' + p.slice(7, -5) + '.png') ? 1 : 0]); }
  return rows;
}
/* games that were added to the repo after this copy of District was built (asked once every 6 hours) */
async function scratchMore() {
  if (store.get('district.scratch.base', '')) return [];
  const have = new Set(SCRATCH_GAMES.map(r => r[1] + '|' + r[0])), c = store.get('district.scratch.more', null);
  if (c && Array.isArray(c.rows) && Date.now() - c.t < 6 * 3600e3) return c.rows.filter(r => !have.has(r[1] + '|' + r[0]));
  let paths = null;
  try { const r = await DP.fetch('https://data.jsdelivr.com/v1/packages/gh/' + SCRATCH.repo + '@' + SCRATCH.branch + '?structure=flat'); if (r.ok) { const f = (await r.json()).files; if (Array.isArray(f) && f.length) paths = f.map(x => String(x.name).replace(/^\//, '')); } } catch { /* try GitHub */ }
  if (!paths) { try { const r = await DP.fetch('https://api.github.com/repos/' + SCRATCH.repo + '/git/trees/' + SCRATCH.branch + '?recursive=1'); if (r.ok) { const d = await r.json(); if (Array.isArray(d.tree) && !d.truncated) paths = d.tree.filter(x => x.type === 'blob').map(x => x.path); } } catch { /* offline */ } }
  if (!paths) return [];
  const fresh = scratchRows(paths).filter(r => !have.has(r[1] + '|' + r[0]));
  try { store.set('district.scratch.more', { t: Date.now(), rows: fresh }); } catch { /* storage full */ }
  return fresh;
}
/* downloads one game file through the tunnel, trying each CDN in turn; calls onProgress(bytesSoFar, totalBytes) */
async function scratchGet(v, onProgress) {
  const path = v.file.split('/').map(enc).join('/'); let err;
  for (const b of scratchBases()) {
    const ac = new AbortController(); let idle = setTimeout(() => ac.abort(), 60000);
    const poke = () => { clearTimeout(idle); idle = setTimeout(() => ac.abort(), 30000); };
    try {
      const r = await DP.fetch(b + path, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      poke(); const total = +r.headers.get('content-length') || 0, parts = []; let got = 0;
      if (r.body && r.body.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; poke(); onProgress(got, total); } }
      else { const buf = await r.arrayBuffer(); parts.push(new Uint8Array(buf)); got = buf.byteLength; }
      clearTimeout(idle);
      if (got < 1000) throw new Error('empty');
      return new Blob(parts, { type: 'text/html' });
    } catch (e) { clearTimeout(idle); err = e; }
  }
  throw err || new Error('No CDN answered');
}
const GLOAD = {
  dominum: async () => (await jjson('https://cdn.jsdelivr.net/gh/dominum-ubg/assets@main/games.json')).map(g => ({ name: g.name || g.title || '', url: 'https://cdn.jsdelivr.net/gh/dominum-ubg/games@main/' + g.id + '.html', thumb: 'https://cdn.jsdelivr.net/gh/dominum-ubg/game-covers@main/' + (typeof g.id === 'number' ? g.id : g.cover || g.id) + '.png' })).filter(g => g.name),
  gnmath: async () => {
    const cBase = 'https://cdn.jsdelivr.net/gh/freebuisness/covers@main', hBase = 'https://cdn.jsdelivr.net/gh/freebuisness/html@main';
    let zones = 'https://cdn.jsdelivr.net/gh/freebuisness/assets@latest/zones.json';
    try { const sr = await fetch('https://api.github.com/repos/freebuisness/assets/commits'); if (sr.ok) { const sha = (await sr.json())[0]?.sha; if (sha) zones = 'https://cdn.jsdelivr.net/gh/freebuisness/assets@' + sha + '/zones.json'; } } catch { /* use latest */ }
    const d = await jjson(zones), arr = Array.isArray(d) ? d : Object.values(d), fix = u => u.replace('{COVER_URL}', cBase).replace('{HTML_URL}', hBase);
    return arr.filter(g => g && g.name && g.url).map(g => ({ name: g.name, url: fix(g.url), thumb: g.cover ? fix(g.cover) : '' }));
  },
  lumin: loadLumin,
  nebula: async () => ((await jjson(NEBULA + '/games.json')).games || []).filter(g => g && g.name && g.file).map(g => ({ name: g.name, url: NEBULA + '/' + g.file, base: true })),
  seraph: async () => {
    const doc = new DOMParser().parseFromString(await jtext(SERAPH + 'games/index.html'), 'text/html'), out = [], cat = SERAPH + 'games/index.html';
    doc.querySelectorAll('.button-container a[href], a[href]').forEach(a => {
      let url; try { url = new URL(a.getAttribute('href'), cat).href; } catch { return; }
      if (!url.startsWith(SERAPH + 'games/') || url === cat) return;
      const h = a.querySelector('h2, h3'), name = (h ? h.textContent : a.textContent).replace(/\s+/g, ' ').trim(); if (!name) return;
      const st = [...a.querySelectorAll('[style]'), a].map(n => n.getAttribute('style') || '').join(' '), m = st.match(/url\(['"]?([^'")]+)['"]?\)/);
      let thumb = ''; if (m) { try { thumb = new URL(m[1], cat).href; } catch { /* ignore */ } }
      const gEl = a.closest('[data-genre]') || a.querySelector('[data-genre]');
      out.push({ name, url, thumb, genre: gEl ? gEl.getAttribute('data-genre').toLowerCase() : '', base: true });
    });
    return out;
  },
  ckv: () => loadGmshelf('ckv'),
  truffled: () => loadGmshelf('truffled'),
  ugcdn: () => gmCached('ugcdn', async () => {
    let d; try { d = await jjson('https://raw.githubusercontent.com/swarmintelli/Unblocked-Games-CDN/main/games.json'); } catch { d = await jjson('https://cdn.jsdelivr.net/gh/swarmintelli/Unblocked-Games-CDN@main/games.json'); }
    const arr = Array.isArray(d) ? d : d.games || [];
    return arr.map(e => ({ name: String(e.name || e.title || '').trim(), url: String(e.game_url || e.url || '').trim(), thumb: String(e.game_image_icon || e.image || '').trim(), direct: true })).filter(g => g.name && /^https:\/\//.test(g.url));
  }),
  x3kh0: () => gmCached('x3kh0', () => loadFolderSource('x3kh0')),
  x8rr: () => gmCached('x8rr', () => loadFolderSource('x8rr')),
  gfiles: () => gmCached('gfiles', () => loadFolderSource('gfiles')),
  scratch: async () => {
    scratchMore().then(rows => { if (rows.length) { gmAdd(rows.map(scratchItem), 'scratch'); clearTimeout(gmAfterT); gmAfterT = setTimeout(gmAfter, 250); } }).catch(() => {});
    return SCRATCH_GAMES.map(scratchItem);
  },
  chili: () => gmCached('chili', () => loadPack('chili')),
  fgd: () => gmCached('fgd', () => loadPack('fgd')),
  offline: () => gmCached('offline', () => loadPack('offline')),
  /* Internet Archive: its free "Software Library" of old DOS and Windows 3.x games and its arcade collection. Each one plays in the Archive's own in-browser emulator. */
  archive: () => gmCached('archive', async () => {
    const q = (col, page, rows) => 'https://archive.org/advancedsearch.php?q=' + enc('collection:' + col) + '&fl[]=identifier&fl[]=title&sort[]=' + enc('downloads desc') + '&rows=' + rows + '&page=' + page + '&output=json';
    const get = u => jjson(u).catch(() => fjson(u, 20000));
    const sets = await Promise.all([[ 'softwarelibrary_msdos_games', 1, 1000, 'DOS' ], [ 'softwarelibrary_msdos_games', 2, 1000, 'DOS' ], [ 'softwarelibrary_win3_games', 1, 600, 'Windows' ], [ 'internetarcade', 1, 700, 'Arcade' ]].map(([c, pg, n, kind]) => get(q(c, pg, n)).then(d => ((d.response && d.response.docs) || []).map(x => ({ x, kind }))).catch(() => [])));
    const out = [];
    sets.flat().forEach(({ x, kind }) => {
      if (!x.identifier || !x.title) return;
      const name = String(x.title).replace(/^(?:MS-DOS|Windows 3\.x):\s*/i, '').replace(/\s*\((?:19|20)\d\d\)\s*$/, '').replace(/^(.+?),\s*(The|A|An)$/i, '$2 $1').replace(/\s+/g, ' ').trim(); if (!name) return;
      out.push({ name, url: 'https://archive.org/embed/' + encodeURIComponent(x.identifier), thumb: 'https://archive.org/services/img/' + encodeURIComponent(x.identifier), direct: true, genre: kind === 'Arcade' ? 'arcade' : kind === 'Windows' ? 'windows' : 'classic' });
    });
    if (!out.length) throw new Error('none');
    return out;
  })
};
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
function gmBuildChips() {
  const gc = {}; gmList.forEach(G => { if (G.genre) gc[G.genre] = (gc[G.genre] || 0) + 1; });
  const items = [['all', 'All', gmList.length], ['fav', '★ Saved', gmFav.size], ...Object.entries(gc).sort((a, b) => b[1] - a[1]).map(([g, n]) => [g, gmPretty(g), n])];
  el.gmChips.replaceChildren(...items.map(([id, label, n]) => {
    const b = mk('button', 'gchip'), s = mk('small'); b.type = 'button'; b.dataset.g = id; b.setAttribute('aria-pressed', id === gmGenre); b.append(label); s.textContent = n.toLocaleString(); b.append(s);
    b.addEventListener('click', () => { gmGenre = id; el.gmChips.querySelectorAll('.gchip').forEach(c => c.setAttribute('aria-pressed', c.dataset.g === id)); gmApply(); });
    return b;
  }));
}
async function luminThumb(tok) { try { await luminInit(); return await Lumin.getImageUrl(tok); } catch { return ''; } }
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
  if (G.thumb && G.thumb.startsWith('scratch:')) {
    const list = scratchCovers(G.thumb.slice(8)); let n = 0;
    im.onerror = () => { if (++n < list.length) DP.src(im, list[n]); else { im.remove(); box.classList.add('nothumb'); } };
    DP.src(im, list[0]);
  } else if (G.thumb) start(G.thumb);
  else if (G.tok) luminThumb(G.tok).then(u => { if (u) { G.thumb = u; start(u); } else { im.remove(); box.classList.add('nothumb'); } });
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
  sm.textContent = srcs.slice(0, 2).join(' · ') + (srcs.length > 2 ? ' +' + (srcs.length - 2) : ''); meta.append(n, sm); b.append(img, meta);
  b.addEventListener('click', () => gmGo(G, gmVerFor(G)));
  f.type = 'button'; f.setAttribute('aria-label', 'Save ' + G.name + ' to favorites'); f.setAttribute('aria-pressed', gmFav.has(G.k)); f.append(svg('s-star'));
  f.addEventListener('click', () => { gmToggleFav(G); f.setAttribute('aria-pressed', gmFav.has(G.k)); });
  c.append(b, f); return c;
}
/* each game has its own address: district://games/<source>/<game file> */
function gmSlug(v, G) {
  if (v.emu && v.file) return v.file.replace(/\s+/g, '-').replace(/[^\w.\-]+/g, '');   // every console game is played from the same page, so the file name is what tells them apart
  if (v.src === 'scratch' && v.id) { const t = (v.file || '').replace(/^gfiles\//, '').replace(/ - \(\d+\)\.html$/, ''); return (t.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) + '-' + v.id).replace(/^-/, ''); }
  let p = (v.url || '').replace(/^lumin:/, '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/[?#].*$/, '');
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
function gmGo(G, ver) {
  const mv = gmVs(G)[ver || 0] || gmVs(G)[0];
  const url = gmLink(G, ver);
  if (entry().url === url && !el.gmPlay.hidden) return;
  gmPending = { url, G, i: ver || 0 };
  if (entry().url === url) { gmWant = ''; gmSync(url); return; }
  openInternal(url);
}
function gmSync(url) {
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
  const chip = el.gmChips.querySelector('[data-g=fav] small'); if (chip) chip.textContent = gmFav.size;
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
  else if (gmSort === 'multi') L.sort((a, b) => b.v.length - a.v.length || a.name.localeCompare(b.name));
  else { const rank = G => !q ? 0 : G.name.toLowerCase().startsWith(q) ? 0 : 1; L.sort((a, b) => rank(a) - rank(b) || a.r - b.r); }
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
function gmInit() {
  gmReady = true;
  const ws = dropdown({ k: 'gmsort', t: 'Sort', o: [['rnd', 'Random'], ['az', 'A to Z'], ['za', 'Z to A'], ['multi', 'Most sources']], onPick: v => { gmSort = v; gmApply(); } });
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
