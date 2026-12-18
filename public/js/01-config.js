/* The cloak opens a blank page that holds this site in one full-size frame. The new tab then shows the blank page, not the address. */
const DISTRICT_SRC = () => '<!doctype html>\n<html><head><meta charset="utf-8"><title>' + document.title.replace(/[<>&]/g, '') + '</title><style>html,body{margin:0;height:100%;background:#1d1e20}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe src="' + location.href.replace(/"/g, '%22') + '" allow="fullscreen; autoplay; clipboard-write; microphone; camera"></iframe></body></html>';
const IN_CLOAK = window.name === 'district-cloaked' || window.self !== window.top;

/* 5. SEARCH-ENGINE CONFIGURATION
   name: product name (change it here only). Google’s igu=1 asks Google for a framable page; Bing is framed as-is.
   Both are controlled by the providers and can change or show consent/CAPTCHA pages. */
const CONFIG = { name: 'District', historyLimit: 8, maxTabs: 20, maxShortcuts: 10, proxyUrl: 'https://district-search-proxy.nineloavesstudios.workers.dev/' };
const enc = encodeURIComponent;
const ENGINES = {
  google: { label: 'Google', sub: 'Google Search', logo: 'l-google', web: q => 'https://www.google.com/search?q=' + enc(q) },
  bing: { label: 'Bing', sub: 'Microsoft Bing', logo: 'l-bing', web: q => 'https://www.bing.com/search?q=' + enc(q) }
};
const DEFAULT_SC = () => [
  { name: 'Games', url: 'district:games', icon: 's-games' },
  { name: 'Music', url: 'district:music', icon: 's-music' },
  { name: 'YouTube', url: 'district:youtube', icon: 's-youtube' },
  { name: 'AI', url: 'district:ai', icon: 's-ai' },
  { name: 'Chat', url: 'https://www.google.com/search?q=Chat', icon: 's-message' }
];
const ICONS = [['s-ai', 'AI'], ['s-games', 'Games'], ['s-music', 'Music'], ['s-home', 'Home'], ['s-star', 'Star'], ['s-play', 'Play'], ['l-google', 'Google'], ['l-bing', 'Bing'], ['s-ext', 'Link'], ['s-globe', 'Globe'], ['s-bookopen', 'Book'], ['s-gradcap', 'School'], ['s-calc', 'Calculator'], ['s-flask', 'Science'], ['s-pencil', 'Write'], ['s-calendar', 'Calendar'], ['s-mail', 'Mail'], ['s-folder', 'Files'], ['s-message', 'Chat'], ['s-video', 'Video'], ['s-film', 'Movies'], ['s-camera', 'Camera'], ['s-headphones', 'Audio'], ['s-code', 'Code'], ['s-terminal', 'Terminal'], ['s-palette', 'Art'], ['s-rocket', 'Rocket'], ['s-bulb', 'Ideas'], ['s-shield', 'Shield'], ['s-zap', 'Fast'], ['s-trophy', 'Trophy'], ['s-heart', 'Heart'], ['s-clock', 'Clock'], ['s-cart', 'Shop'], ['s-bag', 'Bag'], ['s-wand', 'Magic'], ['s-tool', 'Tools'], ['s-puzzle', 'Puzzle'], ['s-gear', 'Gear'], ['s-account', 'Person']];

/* 6. STATE & HELPERS */
const el = Object.fromEntries([...document.querySelectorAll('[id]')].map(n => [n.id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), n]));
const $$ = s => document.querySelectorAll(s);
const NS = 'http://www.w3.org/2000/svg';
