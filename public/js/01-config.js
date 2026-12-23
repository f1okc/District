/* The cloak opens a blank page that holds this site in one full-size frame. The new tab then shows the blank page, not the address. */
const DISTRICT_SRC = () => '<!doctype html>\n<html><head><meta charset="utf-8"><title>' + document.title.replace(/[<>&]/g, '') + '</title><style>html,body{margin:0;height:100%;background:#1d1e20}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe src="' + location.href.replace(/"/g, '%22') + '" allow="fullscreen; autoplay; clipboard-write; microphone; camera"></iframe></body></html>';
const IN_CLOAK = window.name === 'district-cloaked' || window.self !== window.top;

/* 5. SEARCH-ENGINE CONFIGURATION
   name: product name (change it here only). Search results open through the proxy like any other site.
   The engines are controlled by their providers and can change or show consent/CAPTCHA pages. */
const APP_VERSION = '1.1.0';
const CONFIG = { name: 'District', historyLimit: 8, maxTabs: 20, maxShortcuts: 10 };
/* a steady colour for a name, used behind pictures that have not loaded */
const hueOf = k => { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 360; return h; };
const enc = encodeURIComponent;
/* web: the results page. hint: the engine's own suggestion service (hintFrom reads its reply). Startpage shows Google's results, so it asks Google for hints.
   Every one of these requests goes through the proxy tunnel.
   host: where the engine's own icon is fetched from (see 03-ui.js, engineIcons). The letter badges in the sprite are only a stand-in until it arrives.
   ai: the engine's own AI. label is the button text, url(q) the address ({q} may be empty). Engines are named by what they call it themselves. */
const ENGINES = {
  google: { label: 'Google', sub: 'Most Results', logo: 'l-google', host: 'www.google.com', ai: { label: 'AI Mode', url: q => 'https://www.google.com/search?udm=50' + (q ? '&q=' + enc(q) : '') }, web: q => 'https://www.google.com/search?q=' + enc(q), hint: q => 'https://suggestqueries.google.com/complete/search?client=firefox&q=' + enc(q) },
  duckduckgo: { label: 'DuckDuckGo', sub: 'Private, Bing-Backed', logo: 'l-ddg', host: 'duckduckgo.com', ai: { label: 'Duck.ai', url: q => q ? 'https://duckduckgo.com/?q=' + enc(q) + '&ia=chat&duckai=1' : 'https://duck.ai/' }, web: q => 'https://duckduckgo.com/?q=' + enc(q), hint: q => 'https://duckduckgo.com/ac/?type=list&q=' + enc(q) },
  bing: { label: 'Bing', sub: 'Microsoft', logo: 'l-bing', host: 'www.bing.com', ai: { label: 'Copilot', url: q => 'https://www.bing.com/copilotsearch' + (q ? '?q=' + enc(q) + '&FORM=CSSCOP' : '') }, web: q => 'https://www.bing.com/search?q=' + enc(q), hint: q => 'https://api.bing.com/osjson.aspx?query=' + enc(q) },
  brave: { label: 'Brave', sub: 'Independent Index', logo: 'l-brave', host: 'search.brave.com', ai: { label: 'Ask Brave', url: q => 'https://search.brave.com/ask' + (q ? '?q=' + enc(q) : '') }, web: q => 'https://search.brave.com/search?q=' + enc(q), hint: q => 'https://search.brave.com/api/suggest?q=' + enc(q) },
  startpage: { label: 'Startpage', sub: 'Google Results, No Tracking', logo: 'l-startpage', host: 'www.startpage.com', ai: { label: 'Vanish', url: () => 'https://vanish.startpage.com/' }, web: q => 'https://www.startpage.com/sp/search?query=' + enc(q), hint: q => 'https://suggestqueries.google.com/complete/search?client=firefox&q=' + enc(q) },
  ecosia: { label: 'Ecosia', sub: 'Plants Trees', logo: 'l-ecosia', host: 'www.ecosia.org', ai: { label: 'Ecosia AI', url: q => q ? 'https://www.ecosia.org/search?q=' + enc(q) : 'https://www.ecosia.org/' }, web: q => 'https://www.ecosia.org/search?q=' + enc(q), hint: q => 'https://ac.ecosia.org/autocomplete?type=list&q=' + enc(q) }
};
const DEFAULT_SC = () => [
  { name: 'Music', url: 'district:music', icon: 's-music' },
  { name: 'YouTube', url: 'district:youtube', icon: 's-youtube' },
  { name: 'AI', url: 'district:ai', icon: 's-ai' },
  { name: 'Apps', url: 'district:apps', icon: 'i-layout-grid' }
];
const ICONS = [['s-ai', 'AI'], ['s-games', 'Games'], ['s-music', 'Music'], ['s-home', 'Home'], ['s-star', 'Star'], ['s-play', 'Play'], ['l-google', 'Google'], ['l-bing', 'Bing'], ['s-ext', 'Link'], ['s-globe', 'Globe'], ['s-bookopen', 'Book'], ['s-gradcap', 'School'], ['s-calc', 'Calculator'], ['s-flask', 'Science'], ['s-pencil', 'Write'], ['s-calendar', 'Calendar'], ['s-mail', 'Mail'], ['s-folder', 'Files'], ['s-message', 'Chat'], ['s-video', 'Video'], ['s-film', 'Movies'], ['s-camera', 'Camera'], ['s-headphones', 'Audio'], ['s-code', 'Code'], ['s-terminal', 'Terminal'], ['s-palette', 'Art'], ['s-rocket', 'Rocket'], ['s-bulb', 'Ideas'], ['s-shield', 'Shield'], ['s-zap', 'Fast'], ['s-trophy', 'Trophy'], ['s-heart', 'Heart'], ['s-clock', 'Clock'], ['s-cart', 'Shop'], ['s-bag', 'Bag'], ['s-wand', 'Magic'], ['s-tool', 'Tools'], ['s-puzzle', 'Puzzle'], ['s-gear', 'Gear'], ['s-account', 'Person']];

/* 6. STATE & HELPERS */
const el = Object.fromEntries([...document.querySelectorAll('[id]')].map(n => [n.id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), n]));
const $$ = s => document.querySelectorAll(s);
const NS = 'http://www.w3.org/2000/svg';
