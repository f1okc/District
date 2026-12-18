/* District's service worker. It only touches requests that belong to a proxied page or a browser extension; everything else goes straight to the network. */
importScripts("/controller/controller.sw.js");
try { importScripts("/vendor/sapphire-sw-router.js"); } catch { /* the extension engine was not built: proxying still works, extensions are off */ }

addEventListener("install", () => self.skipWaiting());
addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
addEventListener("fetch", (event) => {
  if (self.$sapphireRouter && $sapphireRouter.shouldRoute(event)) {
    event.respondWith($sapphireRouter.route(event));
    return;
  }
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event));
  }
});
