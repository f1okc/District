/*
  Ad blocker, browser half.

  The server refuses connections to ad and tracker servers (server/adblock.js). This file does the rest:
    1. tells the server this person's switch and "let these through" list,
    2. hides the empty boxes ads leave behind, on every page opened through District,
    3. on YouTube, skips video ads (best effort: YouTube changes its page often, so this can stop working),
    4. draws the Ad blocker part of Settings → Privacy.
*/
const AD_CSS = [
  'ins.adsbygoogle', '.adsbygoogle', '[id^="google_ads_iframe"]', '[id^="div-gpt-ad"]', '[data-ad-slot]', '[data-ad-client]', '[data-google-query-id]',
  'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication.com"]', 'iframe[src*="amazon-adsystem.com"]', 'iframe[src*="adnxs.com"]', 'iframe[src*="taboola.com"]', 'iframe[src*="outbrain.com"]',
  '.ad-slot', '.ad-unit', '.advertisement', '#ad-banner', '[aria-label="Advertisement"]', '[aria-label="advertisement"]', '.taboola', '.OUTBRAIN', '#taboola-below-article-thumbnails'
].join(',') + '{display:none!important}';

/* runs inside youtube.com pages */
const AD_YT = '(function(){if(window.__districtYT)return;window.__districtYT=1;'
  + 'var s=document.createElement("style");s.textContent="#masthead-ad,ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-banner-promo-renderer,ytd-promoted-sparkles-web-renderer,ytd-display-ad-renderer,ytd-companion-slot-renderer,#player-ads,.ytp-ad-overlay-container,.ytp-ad-text-overlay{display:none!important}";(document.head||document.documentElement).appendChild(s);'
  + 'var saved=null;setInterval(function(){try{'
  + 'var p=document.querySelector(".html5-video-player"),v=document.querySelector("video.html5-main-video")||document.querySelector("video");if(!p||!v)return;'
  + 'var ad=p.classList.contains("ad-showing")||p.classList.contains("ad-interrupting");'
  + 'var k=document.querySelector(".ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-ad-skip-button-container button");if(k)k.click();'
  + 'if(ad){if(!saved)saved={m:v.muted,r:v.playbackRate};v.muted=true;v.playbackRate=16;if(isFinite(v.duration)&&v.duration>0&&v.currentTime<v.duration-0.3){v.currentTime=v.duration-0.1}}'
  + 'else if(saved){v.muted=saved.m;v.playbackRate=saved.r;saved=null}'
  + '}catch(e){}},250)})();';

const adOn = () => prefs.adblock !== false;
const adAllow = () => (Array.isArray(prefs.adAllow) ? prefs.adAllow : []);
let adState = { available: true, on: true, allow: [], blocked: 0, recent: [], listed: 0 }, adSig = null, adPaint = null, adWasOn = null;

/* a name typed by a person to a clean "example.com" ('' if it isn't a site name) */
function adHost(s) {
  s = String(s || '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\*\./, '').replace(/^www\./, '').split(/[/?#:\s]/)[0].replace(/\.$/, '');
  return /^(?=.{1,253}$)([a-z0-9_-]{1,63}\.)+[a-z0-9_-]{1,63}$/.test(s) ? s : '';
}

/* send this person's switch and list to the server; the server remembers them for the proxy connections */
async function adblockSync(force) {
  const sig = adOn() + '|' + adAllow().join(',');
  if (sig === adSig && !force) return;
  const flipped = adWasOn !== null && adWasOn !== adOn(); adWasOn = adOn(); adSig = sig;
  try {
    const r = await fetch('/api/adblock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on: adOn(), allow: adAllow() }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    adState = await r.json();
    if (flipped && adState.available) toast('Ad blocker ' + (adOn() ? 'on' : 'off') + '. Reload an open page to see the change.');
  } catch { adSig = null; }
  if (adPaint) adPaint();
}
/* if the server forgot (it was restarted), tell it again; then refresh the numbers */
async function adblockPull() {
  try {
    const r = await fetch('/api/adblock', { cache: 'no-store' }); if (!r.ok) return;
    const s = await r.json();
    if (s.available && (s.on !== adOn() || s.allow.join(',') !== adAllow().join(','))) return adblockSync(true);
    adState = s; if (adPaint) adPaint();
  } catch { /* offline: keep what we have */ }
}

/* called for every page frame once it has loaded (see addons.js) */
function adblockApply(doc, url, root) {
  if (!adOn() || !adState.available) return;
  if (!doc.querySelector('[data-district-adblock]')) {
    const st = doc.createElement('style'); st.dataset.districtAdblock = '1'; st.textContent = AD_CSS; root.append(st);
  }
  if (/^https?:\/\/([a-z0-9-]+\.)*youtube\.com\//i.test(url) && !doc.querySelector('[data-district-adblock-yt]')) {
    const sc = doc.createElement('script'); sc.dataset.districtAdblockYt = '1'; sc.textContent = AD_YT; root.append(sc);
  }
}

/* ---- Settings → Privacy ---- */
function adblockRows() {
  const note = mk('p', 'sdesc'), box = mk('div', 'adbox sg-card'), recentUl = mk('ul', 'exl'), allowUl = mk('ul', 'exl');
  const saveAllow = list => { prefs.adAllow = [...new Set(list.map(adHost).filter(Boolean))]; store.set('district.prefs', prefs); adblockSync(); adPaintNow(); };
  const allowIt = h => { saveAllow([...adAllow(), h]); toast(h + ' will be let through. Reload the page to try again.'); };

  /* the list of what was blocked, with a button to let a name through */
  const adPaintNow = () => {
    const s = adState;
    note.textContent = !s.available ? 'The ad blocker is turned off on this District server (ADBLOCK=0 in its settings).'
      : s.blocked ? s.blocked.toLocaleString() + ' ad and tracker ' + (s.blocked === 1 ? 'request' : 'requests') + ' blocked for you since the server started. District knows about ' + s.listed.toLocaleString() + ' ad and tracker names.'
        : 'Nothing blocked yet. District knows about ' + s.listed.toLocaleString() + ' ad and tracker names. Open a site and come back to see what it blocked.';
    recentUl.replaceChildren(...s.recent.filter(r => !adAllow().some(a => r.host === a || r.host.endsWith('.' + a))).slice(0, 12).map(r => {
      const li = mk('li'), sp = mk('span'), end = mk('div', 'xact'), n = mk('span', 'adn');
      sp.textContent = r.host; n.textContent = r.n + '×'; end.append(n, btn('Let through', () => allowIt(r.host))); li.append(sp, end); return li;
    }));
    allowUl.replaceChildren(...adAllow().map(h => {
      const li = mk('li'), sp = mk('span'), end = mk('div', 'xact'); sp.textContent = h;
      end.append(btn('Remove', () => saveAllow(adAllow().filter(x => x !== h)))); li.append(sp, end); return li;
    }));
    recentUl.hidden = !recentUl.children.length; allowUl.hidden = !allowUl.children.length;
  };
  adPaint = adPaintNow;

  const refresh = btn('Refresh', () => { adblockPull(); });
  const add = mk('div', 'adadd'), inp = mk('input', 'txt'), addBtn = mk('button', 'btn');
  inp.type = 'text'; inp.placeholder = 'ads.example.com'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Ad server name to let through');
  addBtn.type = 'button'; addBtn.textContent = 'Add';
  const submit = () => { const h = adHost(inp.value); if (!h) { toast('Type a name like ads.example.com.'); return; } inp.value = ''; allowIt(h); };
  addBtn.addEventListener('click', submit); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  add.append(inp, addBtn);

  box.append(note, recentUl, allowUl);
  adPaintNow(); adblockPull();
  const r1 = row('Blocked Requests', 'What the ad blocker stopped, newest first. Some games and sites wait for an ad before they start. If one gets stuck, press Let through next to the ad server it was waiting for, then reload it.', refresh);
  const r2 = row('Let These Through', 'Ad servers the blocker should leave alone. Type a name like ads.example.com. It covers every address under that name too.', add);
  [r1, r2].forEach(r => { r.dataset.s += ' ad blocker ads block tracker allow whitelist'; });
  return [r1, r2, box];
}

adblockSync();
