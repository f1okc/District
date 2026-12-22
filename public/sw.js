/* District's service worker. It only touches requests that belong to a proxied page or a browser extension; everything else goes straight to the network. */
importScripts("/controller/controller.sw.js");
try { importScripts("/vendor/sapphire-sw-router.js"); } catch { /* the extension engine was not built: proxying still works, extensions are off */ }

/* The browser puts a service worker to sleep when it has been quiet for a while, and a worker that wakes up has forgotten which open
   pages it serves. This id changes every time the worker starts, so a page can tell that it has to introduce itself again. */
const AWAKE = Math.random().toString(36).slice(2) + Date.now().toString(36);
const SCRAMJET_PREFIX = "/~/sj/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastNudge = 0;

async function nudgePages() {
  const now = Date.now();
  if (now - lastNudge < 400) return;   // many requests can arrive at once: one reminder is enough
  lastNudge = now;
  for (const c of await clients.matchAll({ includeUncontrolled: true })) c.postMessage({ $district$awake: AWAKE });
}

addEventListener("install", () => self.skipWaiting());
addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
addEventListener("message", (event) => {
  const d = event.data;
  if (d && d.$district$hello && event.ports && event.ports[0]) event.ports[0].postMessage(AWAKE);   // also keeps the worker awake
});
setTimeout(() => { nudgePages().catch(() => {}); }, 150);   // right after every (re)start

/* A proxied request that arrives while no page has introduced itself yet (the worker was just woken up) waits for the page to do so, then goes through. */
async function routeWhenReady(event) {
  nudgePages().catch(() => {});
  for (let n = 0; n < 20; n++) {
    await sleep(n ? 120 : 50);
    if ($scramjetController.shouldRoute(event)) return $scramjetController.route(event);
  }
  return fetch(event.request);   // the page never came back (an old address from an earlier visit): the server answers 503
}

addEventListener("fetch", (event) => {
  if (self.$sapphireRouter && $sapphireRouter.shouldRoute(event)) {
    event.respondWith($sapphireRouter.route(event));
    return;
  }
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event));
    return;
  }
  const u = new URL(event.request.url);
  if (u.origin === location.origin && u.pathname.startsWith(SCRAMJET_PREFIX)) event.respondWith(routeWhenReady(event));
});
