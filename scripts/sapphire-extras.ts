/*
  District additions to the Sapphire extension engine.
  This file is bundled in by scripts/build-sapphire.mjs. It is not loaded by itself.

  Tab audio capture (chrome.tabCapture). Volume boosters, equalizers, bass boosters and audio recorders all work the same way:
  they ask the browser for the sound of a tab, change it, and play it back. A website page cannot do that for another page,
  so District does it here: the sound of a proxied tab is taken out of the page, handed to the extension, and the page's own
  speakers go quiet until the extension stops (just like real Chrome).

    1. Every proxied page that an extension might capture gets a light "listener" (hookWindow). It only notes which <audio> and
       <video> elements and which Web Audio nodes feed the speakers. It is only added when an installed extension asks for the
       tabCapture permission, so other pages are untouched.
    2. chrome.tabCapture.getMediaStreamId / capture hand the extension a stream of that tab's sound.
    3. While an extension holds the stream, the page's sound goes to it instead of the speakers. When the extension lets go, the
       sound goes back to the speakers.
*/

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

interface PageHook {
  win: Any;
  media: Set<Any>;          // <audio>/<video> elements the page has played
  nodes: Set<Any>;          // Web Audio nodes connected straight to a speaker output
  capturing: boolean;
  tap: TabTap | null;
  mediaDest: Map<Any, Any>; // Web Audio context -> its capture output
}

const hooks = new WeakMap<object, PageHook>();
const taps = new Map<number, TabTap>();
const streamIds = new Map<string, number>();
try {
  (globalThis as Any).__districtTaps = taps; // read-only peek for testing and diagnostics
} catch {
  // ignore
}

function wantsCapture(s: Any): boolean {
  try {
    return s.registry.list().some((e: Any) => e.enabled && e.grantedPermissions && e.grantedPermissions.has("tabCapture"));
  } catch {
    return false;
  }
}

/** Light listener on a proxied page. Safe to call more than once. */
function hookWindow(win: Any): PageHook | null {
  if (!win) return null;
  const known = hooks.get(win);
  if (known) return known;
  const hook: PageHook = { win, media: new Set(), nodes: new Set(), capturing: false, tap: null, mediaDest: new Map() };
  try {
    const mediaProto = win.HTMLMediaElement.prototype;
    const play = mediaProto.play;
    Object.defineProperty(mediaProto, "play", {
      configurable: true,
      writable: true,
      value: new Proxy(play, {
        apply(target, self, args) {
          try {
            hook.media.add(self);
            if (hook.capturing && hook.tap) hook.tap.takeMedia(self);
          } catch {
            // never get in the page's way
          }
          return Reflect.apply(target, self, args);
        },
      }),
    });
  } catch {
    // a page that locked its prototypes
  }
  try {
    const nodeProto = win.AudioNode.prototype;
    const connect = nodeProto.connect;
    const disconnect = nodeProto.disconnect;
    const isOutput = (d: Any) => {
      try {
        return d instanceof win.AudioDestinationNode;
      } catch {
        return false;
      }
    };
    Object.defineProperty(nodeProto, "connect", {
      configurable: true,
      writable: true,
      value: new Proxy(connect, {
        apply(target, self, args) {
          try {
            if (isOutput(args[0])) {
              hook.nodes.add(self);
              if (hook.capturing && hook.tap) {
                args = [hook.tap.outputFor(hook, self.context), ...args.slice(1)];
              }
            }
          } catch {
            // never get in the page's way
          }
          return Reflect.apply(target, self, args);
        },
      }),
    });
    Object.defineProperty(nodeProto, "disconnect", {
      configurable: true,
      writable: true,
      value: new Proxy(disconnect, {
        apply(target, self, args) {
          try {
            if (hook.capturing && hook.tap && isOutput(args[0])) args = [hook.tap.outputFor(hook, self.context), ...args.slice(1)];
          } catch {
            // never get in the page's way
          }
          return Reflect.apply(target, self, args);
        },
      }),
    });
  } catch {
    // ignore
  }
  hooks.set(win, hook);
  return hook;
}

/** Runs when a proxied page starts (called from the engine, before the page's own scripts). */
export function districtTapWindow(s: Any, win: Any, tabId: number | null): void {
  if (tabId === null || !wantsCapture(s)) return;
  hookWindow(win);
}

/** The sound of one browser tab, cut out of the page and offered as a stream. */
class TabTap {
  readonly tabId: number;
  private readonly s: Any;
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private out: MediaStreamAudioDestinationNode | null = null;
  private readonly taken = new WeakSet<object>();
  private readonly pageOut = new WeakMap<object, Any>();
  private users = 0;
  readonly notes: string[] = [];
  private scan: ReturnType<typeof setInterval> | null = null;

  constructor(s: Any, tabId: number) {
    this.s = s;
    this.tabId = tabId;
  }

  private audio(): { ctx: AudioContext; bus: GainNode; out: MediaStreamAudioDestinationNode } {
    if (!this.ctx) {
      const Ctx = (window as Any).AudioContext || (window as Any).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: "interactive" }) as AudioContext;
      this.bus = this.ctx.createGain();
      this.out = this.ctx.createMediaStreamDestination();
      this.bus.connect(this.out);
      this.bus.connect(this.ctx.destination);
    }
    return { ctx: this.ctx, bus: this.bus as GainNode, out: this.out as MediaStreamAudioDestinationNode };
  }

  private hookRef: PageHook | null = null;

  private hook(): PageHook | null {
    const win = pageOf(this.s, this.tabId);
    const hook = hookWindow(win);
    if (hook) hook.tap = this;
    this.hookRef = hook;
    return hook;
  }

  /** Pull one <audio>/<video> element into the tap (its sound now flows through here). */
  takeMedia(el: Any): void {
    if (!el || this.taken.has(el)) return;
    const { ctx, bus } = this.audio();
    try {
      const node = ctx.createMediaElementSource(el);
      node.connect(bus);
      this.taken.add(el);
      this.notes.push("media tapped " + (el.currentSrc || el.src || "").slice(0, 60) + " paused=" + el.paused + " ctx=" + ctx.state);
    } catch (e) {
      // the page already routed this element itself; its sound is picked up through the Web Audio path instead
      this.notes.push("media: " + String((e as Error)?.message || e).slice(0, 120));
      this.taken.add(el);
    }
  }

  /** Where a page's Web Audio node should send its sound while captured. */
  outputFor(hook: PageHook, pageCtx: Any): Any {
    let dest = hook.mediaDest.get(pageCtx);
    if (!dest) {
      dest = pageCtx.createMediaStreamDestination();
      hook.mediaDest.set(pageCtx, dest);
      try {
        const { ctx, bus } = this.audio();
        ctx.createMediaStreamSource(dest.stream).connect(bus);
      } catch {
        // ignore
      }
    }
    return dest;
  }

  private scanPage(hook: PageHook): void {
    try {
      for (const el of hook.win.document.querySelectorAll("audio,video")) hook.media.add(el);
    } catch {
      // the page is gone
    }
    // District's own pages (Music, YouTube) keep their players outside the page, so the site lists them
    if (hook.win === window) {
      try {
        for (const el of this.s.host.getPageMedia?.() ?? []) if (el) hook.media.add(el);
      } catch {
        // ignore
      }
    }
    for (const el of hook.media) this.takeMedia(el);
  }

  /** An extension asked for this tab's sound: start taking it from the page. */
  acquire(): MediaStream {
    const hook = this.hook();
    if (!hook) throw new Error("Cannot capture a tab with an internal or protected page.");
    const { ctx, bus, out } = this.audio();
    void ctx.resume().catch(() => {});
    if (this.users === 0) {
      // the page's sound goes to the extension, not the speakers
      try {
        bus.disconnect(ctx.destination);
      } catch {
        // already disconnected
      }
      for (const node of hook.nodes) {
        try {
          node.disconnect(node.context.destination);
          node.connect(this.outputFor(hook, node.context));
        } catch {
          // node already gone
        }
      }
      hook.capturing = true; // from here on the page's new connections to the speakers are sent to the extension too
      this.scanPage(hook);
      this.scan = setInterval(() => this.scanPage(hook), 700);
      this.s.registry.dispatchAll("tabCapture.onStatusChanged", [{ tabId: this.tabId, status: "active", fullscreen: false }]);
    }
    this.users++;
    const stream = out.stream.clone();
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      this.release();
    };
    for (const track of stream.getTracks()) {
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        release();
      };
      track.addEventListener("ended", release);
    }
    return stream;
  }

  private release(): void {
    this.users = Math.max(0, this.users - 1);
    if (this.users > 0) return;
    const hook = this.hookRef;
    if (this.scan) clearInterval(this.scan);
    this.scan = null;
    if (hook) {
      hook.capturing = false;
      for (const node of hook.nodes) {
        try {
          const own = hook.mediaDest.get(node.context);
          if (own) node.disconnect(own);
          node.connect(node.context.destination);
        } catch {
          // node already gone
        }
      }
    }
    if (this.ctx && this.bus) {
      try {
        this.bus.connect(this.ctx.destination);
      } catch {
        // already connected
      }
    }
    this.s.registry.dispatchAll("tabCapture.onStatusChanged", [{ tabId: this.tabId, status: "stopped", fullscreen: false }]);
  }

  get active(): boolean {
    return this.users > 0;
  }
}

/** The page whose sound a tab makes: its proxied window, or District's own window for District's own pages (Music, YouTube...). */
function pageOf(s: Any, tabId: number): Any {
  const win = s.host.getTabWindow?.(tabId);
  if (win) return win;
  const tab = s.host.getTab?.(tabId);
  return tab && /^chrome:\/\/newtab/.test(String(tab.url || "")) && s.host.getPageMedia ? window : null;
}

function tapFor(s: Any, tabId: number): TabTap {
  let tap = taps.get(tabId);
  if (!tap) {
    tap = new TabTap(s, tabId);
    taps.set(tabId, tap);
  }
  return tap;
}

/** Which tab an extension means: the one it names, else the one the person is looking at. */
function targetTab(s: Any, requested: unknown, ApiErr: Any): number {
  const id = requested === undefined || requested === null ? s.host.getActiveTabId?.() : Number(requested);
  if (id === null || id === undefined || !pageOf(s, id)) {
    throw new ApiErr("Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.");
  }
  return id;
}

/** chrome.tabCapture, backed by the tap above. `fallback` is the engine's "not supported" version; `eng` is its async-API helper. */
export function districtTabCapture(env: Any, fallback: () => Any, eng: Any): Any {
  const { s, ctx } = env;
  const { asyncApi, ApiError } = eng;
  return {
    ...fallback(),
    getMediaStreamId: asyncApi(ctx, (options?: Any) => {
      const tabId = targetTab(s, options?.targetTabId, ApiError);
      const id = `district-tab-${tabId}-${Math.random().toString(36).slice(2, 12)}`;
      if (streamIds.size > 60) streamIds.delete(streamIds.keys().next().value as string);
      streamIds.set(id, tabId);
      return id;
    }),
    capture: asyncApi(
      ctx,
      (options?: Any) => {
        if (!options?.audio) throw new ApiError("Error parsing capture options: only audio capture is available in District.");
        return tapFor(s, targetTab(s, undefined, ApiError)).acquire();
      },
      { raw: true },
    ),
    getCapturedTabs: asyncApi(ctx, () => [...taps.values()].filter((t) => t.active).map((t) => ({ tabId: t.tabId, status: "active", fullscreen: false }))),
  };
}

/**
  Runs for every extension page and content script. Extension pages (the background, a popup, an offscreen page) get their
  tab-capture stream through navigator.mediaDevices.getUserMedia, so that call is answered here when it asks for a tab.
*/
export function districtRealmExtras(s: Any, ctx: Any): void {
  if (!ctx || ctx.kind === "content") return;
  const win = ctx.window;
  const md = win?.navigator?.mediaDevices;
  if (!md || md.__districtTab) return;
  const real = md.getUserMedia ? md.getUserMedia.bind(md) : null;
  const wrapped = (constraints: Any) => {
    const wants = constraints && (constraints.audio?.mandatory || constraints.video?.mandatory);
    const source = wants && wants.chromeMediaSource;
    if (source === "tab" || (wants && String(wants.chromeMediaSourceId || "").startsWith("district-tab-"))) {
      const tabId = streamIds.get(String(wants.chromeMediaSourceId));
      const P = win.Promise || Promise;
      if (tabId === undefined) return P.reject(new win.DOMException("Invalid state: the tab capture id was not found or has expired.", "NotAllowedError"));
      if (!constraints.audio) return P.reject(new win.DOMException("Only the sound of a tab can be captured in District.", "NotSupportedError"));
      try {
        return P.resolve(tapFor(s, tabId).acquire());
      } catch (e) {
        return P.reject(new win.DOMException(String((e as Error).message || e), "NotAllowedError"));
      }
    }
    return real ? real(constraints) : (win.Promise || Promise).reject(new win.DOMException("No microphone is available.", "NotFoundError"));
  };
  try {
    Object.defineProperty(md, "getUserMedia", { configurable: true, writable: true, value: wrapped });
    Object.defineProperty(md, "__districtTab", { value: true });
  } catch {
    // locked down
  }
}
