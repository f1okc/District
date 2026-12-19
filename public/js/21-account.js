/* Accounts and the contact inbox, the browser side. The server side is server/accounts.js.
   You need an account to send a contact message. The owner reads and answers them on the Inbox tab of the Contact page.
   Everything that comes from the server or from people is put on the page as plain text (textContent), never as HTML. */
const Acct = (() => {
  const HINT = 'district.acct.hint', KINDS = { question: 'Question', bug: 'Bug report', idea: 'Idea', account: 'Account', other: 'Something else' };
  const S = { ready: null, user: null, unread: 0, inbox: 0, reason: '' }, subs = new Set();
  const emit = () => { subs.forEach(f => { try { f(S); } catch (e) { console.error(e); } }); setTimeout(() => { try { tagNav(); } catch { /* page not built yet */ } }, 0); };

  async function api(method, url, body) {
    try {
      const r = await fetch(url, { method, credentials: 'same-origin', headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      let j = null; try { j = await r.json(); } catch { /* not JSON */ }
      if (!j || typeof j !== 'object' || (j.ok !== true && j.ok !== false)) return { ok: false, error: 'server', message: 'Accounts need District’s own server. This copy of the site doesn’t have one.' };
      return j;
    } catch { return { ok: false, error: 'offline', message: 'Couldn’t reach the server. Check your connection and try again.' }; }
  }
  async function refresh() {
    const j = await api('GET', '/api/account/me');
    if (j.ok === false) { S.ready = false; S.reason = j.message || ''; S.user = null; S.unread = S.inbox = 0; }
    else { S.ready = j.ready !== false; S.reason = j.reason || ''; S.user = j.user || null; S.unread = j.unread || 0; S.inbox = j.inboxUnread || 0; }
    store.set(HINT, S.user ? S.user.name : ''); emit(); return S;
  }
  const watch = f => { subs.add(f); f(S); setTimeout(() => { try { tagNav(); } catch { /* ignore */ } }, 50); return () => subs.delete(f); };

  /* ---------- small helpers ---------- */
  const when = ts => {
    const d = Date.now() - ts; if (d < 60e3) return 'just now'; if (d < 3600e3) return Math.floor(d / 60e3) + ' min ago'; if (d < 86400e3) return Math.floor(d / 3600e3) + ' h ago';
    const dt = new Date(ts); return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  };
  const full = ts => new Date(ts).toLocaleString();
  const field = (label, input, hint) => { const l = mk('label', 'ct-field'), s = mk('span'); s.textContent = label; l.append(s, input); if (hint) { const h = mk('small', 'ac-hint'); h.textContent = hint; l.append(h); } return l; };
  const input = (type, ph, ac, max) => { const i = mk('input', 'txt'); i.type = type; i.placeholder = ph; i.setAttribute('aria-label', ph); i.autocomplete = ac || 'off'; if (max) i.maxLength = max; if (type === 'text') { i.autocapitalize = 'none'; i.spellcheck = false; } return i; };
  const btn = (text, cls, fn, icon) => { const b = mk('button', cls || 'btn'); b.type = 'button'; if (icon) { luSym(icon); b.append(svg('i-' + icon)); } b.append(text); if (fn) b.addEventListener('click', fn); return b; };
  const ownerTag = () => { const t = mk('span', 'ac-ownertag'); t.append(svg('i-shield-check'), 'Owner'); t.title = 'You are signed in as the site owner'; return t; };
  /* a small "Owner" tag on the Account tab of the Contact page's sidebar, so it is always visible who you are signed in as */
  const tagNav = () => document.querySelectorAll('#contact-page .exa-nav[data-id=account]').forEach(n => {
    let t = n.querySelector('.ac-navtag'); const o = !!(S.user && S.user.owner);
    if (o && !t) { t = mk('span', 'ac-navtag'); t.textContent = 'Owner'; n.insertBefore(t, n.querySelector('.ct-badge')); } else if (!o && t) t.remove();
  });
  const pill = (text, cls) => { const s = mk('span', 'ac-pill' + (cls ? ' ' + cls : '')); s.textContent = text; return s; };
  const busy = async (b, fn) => { b.disabled = true; try { return await fn(); } finally { b.disabled = false; } };
  const note = (t, cls) => { const p = mk('p', cls || 'ct-note'); p.textContent = t; return p; };
  ['inbox', 'user-round', 'log-out', 'lock', 'trash-2', 'send', 'arrow-left', 'refresh-cw', 'circle-check', 'users', 'shield-check', 'mail-open', 'rotate-ccw', 'x'].forEach(luSym);

  /* ---------- sign in / create account ---------- */
  function authCard(title, lead) {
    const card = mk('section', 'ac-card'), h = mk('h3'), p = mk('p', 'ac-lead'), form = mk('form', 'ac-form'), err = mk('p', 'ct-err'); let mode = 'in';
    h.textContent = title; p.textContent = lead;
    const tabs = seg([['in', 'Sign in'], ['up', 'Create account']], 'in', v => { mode = v; paint(); }, 'Sign in or create an account');
    const u = input('text', 'Username', 'username', 20), pw = input('password', 'Password', 'current-password', 128), pw2 = input('password', 'Type the password again', 'new-password', 128), code = input('password', 'Owner setup code', 'off', 200);
    const uF = field('Username', u, '3 to 20 letters, numbers or underscores.'), pF = field('Password', pw, ''), p2F = field('Password again', pw2), own = mk('details', 'ac-owner'), os = mk('summary');
    os.textContent = 'Are you the site owner?'; own.append(os, note('Creating the owner account needs the setup code from your .env file. Everyone else can leave this empty.'), field('Setup code', code));
    const go = mk('button', 'cta'); go.type = 'submit';
    const paint = () => {
      const up = mode === 'up'; p2F.hidden = !up; own.hidden = !up; go.textContent = up ? 'Create account' : 'Sign in'; err.textContent = '';
      pw.autocomplete = up ? 'new-password' : 'current-password'; uF.querySelector('.ac-hint').hidden = !up;
      pF.querySelector('.ac-hint')?.remove(); if (up) { const h2 = mk('small', 'ac-hint'); h2.textContent = 'At least 8 characters. Pick one you don’t use anywhere else.'; pF.append(h2); }
    };
    form.append(uF, pF, p2F, own, err, go);
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = '';
      const name = u.value.trim(), pass = pw.value; if (!name || !pass) { err.textContent = 'Type a username and a password.'; return; }
      if (mode === 'up' && pass !== pw2.value) { err.textContent = 'The two passwords don’t match.'; return; }
      const j = await busy(go, () => api('POST', mode === 'up' ? '/api/account/signup' : '/api/account/login', mode === 'up' ? { username: name, password: pass, ...(code.value.trim() ? { code: code.value.trim() } : {}) } : { username: name, password: pass }));
      if (!j.ok) { err.textContent = j.message || 'That didn’t work. Try again.'; return; }
      pw.value = pw2.value = code.value = ''; const up = mode === 'up'; await refresh(); toast(up ? 'Account created. You’re signed in.' : 'Signed in.', 'ok');
    });
    card.append(h, p, tabs, form, note('No email needed. District stores your username, a scrambled (hashed) copy of your password, and the messages you send. You can delete all of it any time on the Account tab.'));
    paint(); return card;
  }
  const unavailable = go => {
    const c = mk('section', 'ac-card'), h = mk('h3'), p = mk('p', 'ac-lead');
    h.textContent = 'Messages aren’t available here'; p.textContent = (S.reason ? S.reason + ' ' : '') + 'Accounts need District’s own server with a data folder it can write to. You can still reach the team on the Find us online tab.';
    c.append(h, p, btn('Find us online', 'btn', () => go('online'))); return c;
  };

  /* ---------- a conversation ---------- */
  function thread(t, o) {
    const root = mk('div', 'ac-thread'), top = mk('div', 'ac-ttop'), ttl = mk('div', 'ac-tt'), h = mk('h3'), meta = mk('p', 'ac-meta'), msgs = mk('div', 'ac-msgs'), form = mk('form', 'ac-reply'), ta = mk('textarea', 'txt'), err = mk('p', 'ct-err'), acts = mk('div', 'ct-acts');
    top.append(btn('Back', 'btn sm', o.back, 'arrow-left')); h.textContent = t.subject; ttl.append(h, meta); top.append(ttl);
    const paint = () => {
      meta.replaceChildren(pill(KINDS[t.category] || 'Message'), pill(t.status === 'closed' ? 'Closed' : 'Open', t.status === 'closed' ? 'off' : 'on'), ...(o.owner ? [Object.assign(mk('span'), { textContent: 'from ' + t.user + ' · ' + when(t.created) })] : [Object.assign(mk('span'), { textContent: 'started ' + when(t.created) })]));
      msgs.replaceChildren(...t.messages.map(m => {
        const mine = o.owner ? m.from === 'owner' : m.from === 'user', b = mk('article', 'ac-msg ' + (mine ? 'me' : 'them')), who = mk('b'), tx = mk('p'), ts = mk('time');
        who.textContent = m.from === 'owner' ? (o.owner ? 'You' : 'District team') : (o.owner ? m.by : 'You'); tx.textContent = m.text; ts.textContent = when(m.at); ts.title = full(m.at);
        const hd = mk('div', 'ac-mh'); hd.append(who, ts); b.append(hd, tx); return b;
      }));
    };
    ta.placeholder = o.owner ? 'Write a reply. They’ll see it under Your messages.' : 'Write a reply…'; ta.rows = 4; ta.maxLength = 4000; ta.setAttribute('aria-label', 'Your reply');
    const send = mk('button', 'cta sm'); send.type = 'submit'; send.append(svg('i-send'), 'Send reply');
    const closeBtn = () => btn(t.status === 'closed' ? 'Reopen' : 'Close', 'btn sm', async e => {
      const j = await busy(e.currentTarget, () => api('POST', '/api/inbox/' + t.id + '/status', { status: t.status === 'closed' ? 'open' : 'closed' }));
      if (j.ok) { t.status = j.ticket.status; paint(); acts.replaceChildren(send, closeBtn(), delBtn()); o.changed && o.changed(); } else toast(j.message);
    }, t.status === 'closed' ? 'rotate-ccw' : 'circle-check');
    const delBtn = () => btn('Delete', 'btn sm danger', async () => {
      if (!(await ask({ title: 'Delete this conversation?', text: o.owner ? 'It is removed for you and for ' + t.user + '. This can’t be undone.' : 'It is removed for good, including any replies. This can’t be undone.', ok: 'Delete', danger: true }))) return;
      const j = await api('POST', (o.owner ? '/api/inbox/' : '/api/contact/') + t.id + '/delete', {}); if (j.ok) { toast('Conversation deleted.', 'ok'); o.deleted(); } else toast(j.message);
    }, 'trash-2');
    acts.replaceChildren(send, ...(o.owner ? [closeBtn()] : []), delBtn());
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = ''; const text = ta.value.trim(); if (!text) { err.textContent = 'Write something first.'; return; }
      const j = await busy(send, () => api('POST', (o.owner ? '/api/inbox/' : '/api/contact/') + t.id + '/reply', { message: text }));
      if (!j.ok) { err.textContent = j.message || 'That didn’t send.'; return; }
      Object.assign(t, j.ticket); ta.value = ''; paint(); msgs.lastElementChild && msgs.lastElementChild.scrollIntoView({ block: 'nearest' }); toast(o.owner ? 'Reply sent.' : 'Sent.', 'ok'); o.changed && o.changed();
    });
    form.append(ta, err, acts); root.append(top, msgs, form); paint(); return root;
  }

  /* ---------- Send a message ---------- */
  function compose(ctx) {
    const root = mk('div'), gate = mk('div'), who = mk('div', 'ac-who'), form = mk('form', 'ct-form'), kinds = mk('div', 'ct-kinds'), subject = input('text', 'Subject, in a few words', 'off', 100), text = mk('textarea', 'txt'), err = mk('p', 'ct-err'), acts = mk('div', 'ct-acts'), sent = mk('section', 'ac-card ac-sent');
    const techBox = chk('Include technical details (browser, window size, proxy engine). No history or personal data.', false), tech = techBox.input, prev = mk('pre', 'ct-prev'); techBox.classList.add('ct-check');
    let kind = 'question';
    const kb = ctx.kinds.map(([id, label, ic]) => { const b = mk('button', 'exa-chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.append(svg(ic), label); b.dataset.k = id; b.addEventListener('click', () => setKind(id)); kinds.append(b); return b; });
    kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'What is this about?');
    const paintPrev = () => { prev.hidden = !tech.checked; prev.textContent = ctx.tech().join('\n'); };
    const setKind = id => { kind = id; kb.forEach(b => { const on = b.dataset.k === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); if (id === 'bug') tech.checked = true; paintPrev(); };
    tech.addEventListener('change', paintPrev);
    text.placeholder = 'What would you like to tell us? For a bug, say what you did and what happened.'; text.maxLength = 3000; text.rows = 7; text.setAttribute('aria-label', 'Your message');
    const send = mk('button', 'cta'); send.type = 'submit'; send.append(svg('i-send'), 'Send message'); acts.append(send);
    form.append(kinds, field('Subject', subject), field('Message', text), techBox, prev, err, acts, note('Your message goes to the District owner, and you’ll see the answer under Your messages. Don’t put passwords or private details in it.'));
    const bar = mk('div', 'ac-whoin'), nm = mk('span');
    const bt = ownerTag(); bt.hidden = true; bar.append(svg('i-user-round'), nm, bt, btn('Sign out', 'btn sm', async () => { await api('POST', '/api/account/logout', {}); await refresh(); toast('Signed out.'); }, 'log-out')); who.append(bar);
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = '';
      const sub = subject.value.trim(), msg = text.value.trim();
      if (sub.length < 3) { err.textContent = 'Add a short subject (at least 3 characters).'; subject.focus(); return; }
      if (msg.length < 10) { err.textContent = 'Write a little more (at least 10 characters).'; text.focus(); return; }
      const body = msg + (tech.checked ? '\n\n--- Technical details ---\n' + ctx.tech().join('\n') : '');
      const j = await busy(send, () => api('POST', '/api/contact', { category: kind, subject: sub, message: body }));
      if (!j.ok) { err.textContent = j.message || 'That didn’t send. Try again.'; if (j.error === 'signed_out') refresh(); return; }
      subject.value = text.value = ''; tech.checked = false; setKind('question'); form.hidden = true; who.hidden = true; sent.hidden = false; toast('Message sent.', 'ok'); refresh();
    });
    const sh = mk('h3'), sp = mk('p', 'ac-lead'); sh.textContent = 'Message sent'; sp.textContent = 'Thank you. The owner will see it in their inbox. Come back to Your messages to read the reply.';
    sent.hidden = true; sent.append(sh, sp, btn('View your messages', 'cta sm', () => ctx.go('mine')), btn('Send another', 'btn sm', () => { sent.hidden = true; paint(); }));
    root.append(gate, who, form, sent);
    const paint = () => {
      gate.replaceChildren(); const signed = !!S.user; who.hidden = !signed || !sent.hidden; form.hidden = !signed || !sent.hidden; nm.textContent = signed ? 'Signed in as ' + S.user.name : ''; bt.hidden = !(signed && S.user.owner);
      if (S.ready === false) gate.append(unavailable(ctx.go)); else if (!signed) gate.append(authCard('Create an account to send a message', 'Pick a username and password. It takes a few seconds, and it lets you read the reply.'));
    };
    watch(paint); setKind('question');
    return {
      el: root, show: () => { refresh(); },
      prefill: o => { setKind(o.kind || 'question'); text.value = o.text || ''; if (o.subject) subject.value = o.subject; sent.hidden = true; paint(); (S.user ? text : root.querySelector('input'))?.focus(); }
    };
  }

  /* ---------- Your messages ---------- */
  function mine(ctx) {
    const root = mk('div'), list = mk('div', 'ac-list'), view = mk('div'), top = mk('div', 'ac-ltop'); let items = [], open = null, gate = mk('div');
    const refreshBtn = btn('Refresh', 'btn sm', () => load(), 'refresh-cw'); top.append(refreshBtn);
    async function load(openId) {
      if (!S.user) return; const j = await api('GET', '/api/contact/mine'); if (!j.ok) { list.replaceChildren(note(j.message || 'Couldn’t load your messages.', 'ct-err')); return; }
      items = j.tickets; if (openId) open = items.find(t => t.id === openId) || null; paint();
    }
    function paint() {
      const signed = !!S.user; gate.replaceChildren(); top.hidden = !signed || !!open; list.hidden = !signed || !!open; view.hidden = !signed || !open;
      if (S.ready === false) { gate.append(unavailable(ctx.go)); return; } if (!signed) { gate.append(authCard('Sign in to see your messages', 'Messages you sent and the replies show up here.')); return; }
      if (open) { view.replaceChildren(thread(open, { back: () => { open = null; load(); }, deleted: () => { open = null; load(); refresh(); }, changed: () => refresh() })); if (open.unread) { open.unread = false; api('POST', '/api/contact/' + open.id + '/read', {}).then(refresh); } return; }
      if (!items.length) { list.replaceChildren(note('You haven’t sent any messages yet.'), btn('Send a message', 'cta sm', () => ctx.go('message'))); return; }
      list.replaceChildren(...items.map(t => {
        const b = mk('button', 'ac-row'), a = mk('div', 'ac-rt'), s = mk('b'), p = mk('span', 'ac-rp'), m = mk('div', 'ac-rm'), last = t.messages[t.messages.length - 1];
        b.type = 'button'; s.textContent = t.subject; p.textContent = (last.from === 'owner' ? 'District team: ' : 'You: ') + last.text.replace(/\s+/g, ' ').slice(0, 120); a.append(s, p);
        m.append(...(t.unread ? [pill('New reply', 'new')] : []), pill(t.status === 'closed' ? 'Closed' : KINDS[t.category] || 'Open', t.status === 'closed' ? 'off' : ''), Object.assign(mk('time'), { textContent: when(t.updated), title: full(t.updated) }));
        b.append(a, m); b.addEventListener('click', () => { open = t; paint(); }); return b;
      }));
    }
    root.append(gate, top, list, view); watch(paint);
    return { el: root, show: () => { open = null; refresh().then(() => load()); paint(); }, go: id => { refresh().then(() => load(id)); } };
  }

  /* ---------- Account ---------- */
  function account(ctx) {
    const root = mk('div'), gate = mk('div'), box = mk('div', 'ac-acct');
    function paint() {
      gate.replaceChildren(); box.replaceChildren(); box.hidden = !S.user;
      if (S.ready === false) { gate.append(unavailable(ctx.go)); return; } if (!S.user) { gate.append(authCard('Sign in or create an account', 'An account lets you send messages and read the replies.')); return; }
      const c1 = mk('section', 'ac-card' + (S.user.owner ? ' ac-ownercard' : '')), h1 = mk('h3'), p1 = mk('p', 'ac-lead');
      h1.textContent = S.user.name; p1.textContent = 'Member since ' + new Date(S.user.created).toLocaleDateString() + '.';
      if (S.user.owner) {
        const ob = mk('div', 'ac-ownerbar'), ot = mk('div'), ob1 = mk('b'), ob2 = mk('span');
        ob1.textContent = 'You are signed in as the site owner'; ob2.textContent = 'This is the owner account. You can read and answer everyone’s messages on the Inbox tab, and manage people there.';
        ot.append(ob1, ob2); ob.append(svg('i-shield-check'), ot); c1.append(ob); h1.append(ownerTag());
      }
      c1.append(h1, p1, btn('Sign out', 'btn', async () => { await api('POST', '/api/account/logout', {}); await refresh(); toast('Signed out.'); }, 'log-out'));
      const c2 = mk('form', 'ac-card ac-form'), h2 = mk('h3'), cur = input('password', 'Current password', 'current-password', 128), nw = input('password', 'New password', 'new-password', 128), nw2 = input('password', 'New password again', 'new-password', 128), e2 = mk('p', 'ct-err'), go2 = mk('button', 'cta sm');
      h2.textContent = 'Change password'; go2.type = 'submit'; go2.textContent = 'Change password';
      c2.append(h2, field('Current password', cur), field('New password', nw, 'At least 8 characters.'), field('New password again', nw2), e2, go2);
      c2.addEventListener('submit', async e => {
        e.preventDefault(); e2.textContent = ''; if (nw.value !== nw2.value) { e2.textContent = 'The two new passwords don’t match.'; return; }
        const j = await busy(go2, () => api('POST', '/api/account/password', { current: cur.value, next: nw.value })); if (!j.ok) { e2.textContent = j.message || 'That didn’t work.'; return; }
        cur.value = nw.value = nw2.value = ''; toast('Password changed. Other devices were signed out.', 'ok');
      });
      const c3 = mk('form', 'ac-card ac-form ac-danger'), h3 = mk('h3'), p3 = mk('p', 'ac-lead'), pw = input('password', 'Your password', 'current-password', 128), e3 = mk('p', 'ct-err'), go3 = mk('button', 'cta sm danger');
      h3.textContent = 'Delete my account'; p3.textContent = S.user.owner ? 'Owner accounts can’t be deleted here. The server owner can remove one with the accounts tool.' : 'This removes your account and every message you sent, for good.'; go3.type = 'submit'; go3.textContent = 'Delete my account';
      c3.append(h3, p3); if (!S.user.owner) c3.append(field('Your password', pw), e3, go3);
      c3.addEventListener('submit', async e => {
        e.preventDefault(); e3.textContent = ''; if (!pw.value) { e3.textContent = 'Type your password to confirm.'; return; }
        if (!(await ask({ title: 'Delete your account?', text: 'Your account and all your messages are removed for good.', ok: 'Delete', danger: true }))) return;
        const j = await busy(go3, () => api('POST', '/api/account/delete', { password: pw.value })); if (!j.ok) { e3.textContent = j.message || 'That didn’t work.'; return; }
        pw.value = ''; await refresh(); toast('Your account was deleted.', 'ok');
      });
      box.append(c1, c2, c3);
    }
    root.append(gate, box); watch(paint); return { el: root, show: () => refresh() };
  }

  /* ---------- Inbox (owner only) ---------- */
  function inbox(ctx) {
    const root = mk('div'), bar = mk('div', 'ac-ltop'), list = mk('div', 'ac-list'), view = mk('div'), people = mk('div', 'ac-list'); let filter = 'open', items = [], open = null, mode = 'inbox';
    const filt = seg([['open', 'Open'], ['closed', 'Closed'], ['all', 'All']], 'open', v => { filter = v; load(); }, 'Show');
    const tabs = seg([['inbox', 'Messages'], ['people', 'People']], 'inbox', v => { mode = v; open = null; mode === 'people' ? loadPeople() : load(); paint(); }, 'Inbox view');
    bar.append(tabs, filt, btn('Refresh', 'btn sm', () => (mode === 'people' ? loadPeople() : load()), 'refresh-cw'));
    async function load(id) {
      const j = await api('GET', '/api/inbox?status=' + filter); if (!j.ok) { list.replaceChildren(note(j.message || 'Couldn’t load the inbox.', 'ct-err')); return; }
      items = j.tickets; if (id) open = items.find(t => t.id === id) || null; paint();
    }
    async function openTicket(t) {
      const j = await api('GET', '/api/inbox/' + t.id); if (!j.ok) { toast(j.message); return; }
      open = j.ticket; paint(); if (t.unread) { await api('POST', '/api/inbox/' + t.id + '/read', {}); refresh(); }
    }
    async function loadPeople() {
      const j = await api('GET', '/api/inbox/users'); if (!j.ok) { people.replaceChildren(note(j.message || 'Couldn’t load accounts.', 'ct-err')); return; }
      people.replaceChildren(...(j.users.length ? j.users.map(u => {
        const r = mk('div', 'ac-row ac-person'), a = mk('div', 'ac-rt'), n = mk('b'), p = mk('span', 'ac-rp'), m = mk('div', 'ac-rm');
        n.textContent = u.name; p.textContent = 'Joined ' + new Date(u.created).toLocaleDateString() + ' · ' + u.messages + ' conversation' + (u.messages === 1 ? '' : 's'); a.append(n, p);
        if (u.owner) m.append(pill('Owner', 'on')); else m.append(btn('Delete', 'btn sm danger', async () => {
          if (!(await ask({ title: 'Delete ' + u.name + '?', text: 'Their account and every message they sent are removed for good.', ok: 'Delete', danger: true }))) return;
          const k = await api('POST', '/api/inbox/users/' + encodeURIComponent(u.name) + '/delete', {}); if (k.ok) { toast('Account deleted.', 'ok'); loadPeople(); } else toast(k.message);
        }, 'trash-2'));
        r.append(a, m); return r;
      }) : [note('No accounts yet.')]));
    }
    function paint() {
      const owner = !!(S.user && S.user.owner); bar.hidden = !owner || !!open; list.hidden = !owner || !!open || mode !== 'inbox'; people.hidden = !owner || mode !== 'people' || !!open; view.hidden = !owner || !open; filt.hidden = mode !== 'inbox';
      if (!owner) return;
      if (open) { view.replaceChildren(thread(open, { owner: true, back: () => { open = null; load(); refresh(); }, deleted: () => { open = null; load(); refresh(); }, changed: () => refresh() })); return; }
      if (!items.length) { list.replaceChildren(note(filter === 'open' ? 'No open messages. Nothing is waiting for you.' : 'Nothing here.')); return; }
      list.replaceChildren(...items.map(t => {
        const b = mk('button', 'ac-row'), a = mk('div', 'ac-rt'), s = mk('b'), p = mk('span', 'ac-rp'), m = mk('div', 'ac-rm');
        b.type = 'button'; s.textContent = t.subject; p.textContent = t.user + ': ' + t.preview.replace(/\s+/g, ' '); a.append(s, p);
        m.append(...(t.unread ? [pill('New', 'new')] : []), pill(KINDS[t.category] || 'Message'), ...(t.status === 'closed' ? [pill('Closed', 'off')] : []), Object.assign(mk('time'), { textContent: when(t.updated), title: full(t.updated) }));
        b.append(a, m); b.addEventListener('click', () => openTicket(t)); return b;
      }));
    }
    root.append(bar, list, people, view); watch(paint);
    return { el: root, show: () => { open = null; refresh().then(() => { mode === 'people' ? loadPeople() : load(); paint(); }); } };
  }

  /* ---------- tell people about replies and new messages when District opens ---------- */
  function announce() {
    if (!S.user) return;
    if (S.user.owner && S.inbox > 0) toast('You have ' + S.inbox + ' open message' + (S.inbox === 1 ? '' : 's') + ' in your inbox. Contact → Inbox.');
    else if (!S.user.owner && S.unread > 0) toast('You have ' + S.unread + ' new repl' + (S.unread === 1 ? 'y' : 'ies') + ' from the District team. Contact → Your messages.');
  }
  setTimeout(() => { if (store.get(HINT, '')) refresh().then(announce); }, 2500);
  setInterval(() => { if (S.user && el.ctApp && el.ctApp.offsetParent) refresh(); }, 60000);

  return { state: S, refresh, watch, compose, mine, account, inbox, api };
})();
