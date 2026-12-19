/* Mirror: a game source made from three public lists of browser ports and unofficial PC ports.
   District doesn't host any of these games. When the Games page loads, it reads the lists (README files on GitHub), turns each
   entry into a card, and opens the real site in a District tab so it loads through the proxy.
   - Ultimate Catalog of Web Game Ports (Carter54git): playable browser ports
   - Browser Games Directory (HarshitWaldia): a short list of big-name ports
   - Awesome Unofficial PC Ports (Sebastrion): project pages for PC ports you download (these open the project's page, not a game) */
const MIRROR_LISTS = {
  catalog: 'https://raw.githubusercontent.com/Carter54git/Ultimate-Catalog-Of-Web-Game-Ports/main/README.md',
  dir: 'https://raw.githubusercontent.com/HarshitWaldia/Browser-Games-Directory/main/games.txt',
  pc: 'https://raw.githubusercontent.com/Sebastrion/awesome-unofficial-pc-ports/main/README.md'
};
/* adult titles are left out */
const MIRROR_BAD = /(porn|xxx|hentai|nsfw|erotic|sexy|\bsex\b|lewd|nude|naked|fetish|bdsm|18\+|\badult\b|\bgore\b)/i;
const mirrorText = s => String(s || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*`]|⭐|▶|📦/g, '').replace(/\s+/g, ' ').trim();
const mirrorUrl = u => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } };
const mirrorFirstLink = cell => { const m = /\]\((https?:[^)\s]+)\)/.exec(cell || ''); return m ? mirrorUrl(m[1]) : ''; };
/* the lists are read through the proxy tunnel like everything else */
const mirrorGet = async u => { const r = await DP.fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
const mirrorParse = {
  /* | Game | Play | Source |  (only rows that have a Play link) */
  catalog(t) {
    const out = [];
    t.split('\n').forEach(line => {
      if (line[0] !== '|') return; const c = line.split('|'); if (c.length < 4) return;
      const name = mirrorText(c[1]), url = mirrorFirstLink(c[2]);
      if (!name || !url || /^(game|---)/i.test(name) || /^:?-+:?$/.test(name)) return;
      out.push({ name, url, genre: 'Web ports', mirror: true });
    });
    return out;
  },
  /* | 1 | Game name | [label](url) | */
  dir(t) {
    const out = [];
    t.split('\n').forEach(line => {
      if (line[0] !== '|') return; const c = line.split('|'); if (c.length < 4) return;
      const name = mirrorText(c[2]), url = mirrorFirstLink(c[3]); if (!name || !url) return;
      out.push({ name, url, genre: 'Web ports', mirror: true });
    });
    return out;
  },
  /* <summary><strong>Game</strong></summary> followed by ### [Port name](url) lines. The Utilities section is skipped. */
  pc(t) {
    const out = []; let game = '', skip = false;
    t.split('\n').forEach(line => {
      if (/^## /.test(line)) { skip = /utilit/i.test(line); game = ''; return; }
      if (skip) return;
      const s = /<summary>\s*<strong>(.*?)<\/strong>\s*<\/summary>/i.exec(line); if (s) { game = mirrorText(s[1]); return; }
      const m = /^###\s+(?:⭐\s*)?\[([^\]]+)\]\((https?:[^)\s]+)\)/.exec(line); if (!m) return;
      const port = mirrorText(m[1]), url = mirrorUrl(m[2]); if (!port || !url) return;
      const name = game && game.toLowerCase() !== port.toLowerCase() ? game + ' (' + port + ')' : port;
      out.push({ name, url, genre: 'PC Ports', mirror: true });
    });
    return out;
  }
};
const mirrorClean = list => { const seen = new Set(), out = []; list.forEach(g => { const k = g.name.toLowerCase() + '|' + g.url; if (seen.has(k) || MIRROR_BAD.test(g.name) || MIRROR_BAD.test(g.url)) return; seen.add(k); out.push(g); }); return out; };

/* opens a Mirror entry in a District tab, so the real site loads through the proxy */
function mirrorOpen(G, v, same) {
  Ach.flag('mirrorOpen');
  if (prefs.gamesRecent) { gmRecent = [G.k, ...gmRecent.filter(k => k !== G.k)].slice(0, 12); store.set('district.games.recent', gmRecent); }
  toast('Opening ' + G.name + ' through the proxy', 'info');
  if (same) goTo({ url: v.url, label: G.name }); else openLinkInTab(v.url);
}

if (typeof GSRC !== 'undefined') {
  GSRC.mirror = 'Mirror';
  GLOAD.mirror = () => gmCached('mirror', async () => {
    const got = await Promise.allSettled(Object.entries(MIRROR_LISTS).map(async ([k, u]) => mirrorParse[k](await mirrorGet(u))));
    const list = mirrorClean(got.flatMap(r => r.status === 'fulfilled' ? r.value : []));
    if (!list.length) throw new Error('No Mirror lists could be read');
    return list;
  });
}
