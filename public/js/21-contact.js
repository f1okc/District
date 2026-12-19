/* The Contact form. No account is needed.
   If the server can send email (see GUIDE.md, Part 6), the message is emailed straight to the team.
   If not, the form opens the visitor's own email app with the message already filled in, so it still works. */
const ContactForm = (() => {
  ['send', 'mail', 'check', 'copy', 'circle-check', 'triangle-alert', 'external-link'].forEach(luSym);
  const S = { email: null, reason: '' };   // null = not asked yet, true = the server sends the email, false = use the visitor's own email app
  let asking = null;
  const ask = () => asking || (asking = fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(j => { S.email = !!(j && j.contact && j.contact.email); S.reason = (j && j.contact && j.contact.reason) || ''; }).catch(() => { S.email = false; }).finally(() => { asking = null; }));
  const input = (type, ph, auto, max) => { const i = mk('input', 'txt'); i.type = type; i.placeholder = ph; i.autocomplete = auto || 'off'; if (max) i.maxLength = max; i.spellcheck = type === 'text'; return i; };
  const field = (label, inp, hint) => { const l = mk('label', 'ct-field'), s = mk('span'); s.textContent = label; l.append(s, inp); if (hint) { const h = mk('small', 'ct-hint'); h.textContent = hint; l.append(h); } return l; };
  const note = t => { const p = mk('p', 'ct-note'); p.textContent = t; return p; };
  const btn = (text, cls, fn, icon) => { const b = mk('button', cls); b.type = 'button'; if (icon) b.append(svg('i-' + icon)); b.append(text); b.addEventListener('click', fn); return b; };
  const KIND_LABEL = Object.fromEntries(CT_KINDS.map(k => [k[0], k[1]]));

  function build(ctx) {
    const root = mk('div'), form = mk('form', 'ct-form'), kinds = mk('div', 'ct-kinds'), row = mk('div', 'ct-row2'), sent = mk('section', 'ct-card ct-sent');
    const subject = input('text', 'Subject, in a few words', 'off', 100), text = mk('textarea', 'txt'), reply = input('email', 'you@example.com', 'email', 120), spam = input('text', '', 'off', 60);
    const err = mk('p', 'ct-err'), acts = mk('div', 'ct-acts'), mode = mk('p', 'ct-mode');
    const techBox = chk('Include technical details (browser, window size, proxy engine). No history or personal data.', false), tech = techBox.input, prev = mk('pre', 'ct-prev'); techBox.classList.add('ct-check');
    let kind = 'question', sending = false, useMail = false;

    /* a box people never see. Robots fill in every box, so a filled-in one means "not a person". */
    spam.name = 'website'; spam.tabIndex = -1; spam.setAttribute('aria-hidden', 'true'); const trap = field('Leave this empty', spam); trap.className = 'ct-trap'; trap.setAttribute('aria-hidden', 'true');

    const kb = ctx.kinds.map(([id, label, ic]) => { const b = mk('button', 'exa-chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.append(svg(ic), label); b.dataset.k = id; b.addEventListener('click', () => setKind(id)); kinds.append(b); return b; });
    kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'What is this about?');
    const paintPrev = () => { prev.hidden = !tech.checked; prev.textContent = ctx.tech().join('\n'); };
    const setKind = id => { kind = id; kb.forEach(b => { const on = b.dataset.k === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); if (id === 'bug') tech.checked = true; paintPrev(); };
    tech.addEventListener('change', paintPrev);
    text.placeholder = 'What would you like to tell us? For a bug, say what you did and what happened.'; text.maxLength = 4000; text.rows = 8; text.setAttribute('aria-label', 'Your message');

    const send = mk('button', 'cta'); send.type = 'submit';
    const paintMode = () => {
      useMail = S.email === false;
      const rf = reply.closest('.ct-field'); rf.hidden = useMail;
      send.replaceChildren(svg(useMail ? 'i-mail' : 'i-send'), useMail ? 'Open in my email app' : 'Send message');
      mode.textContent = useMail ? 'This site can’t send email by itself, so the button opens your own email app with your message filled in. Press send there.' : '';
      mode.hidden = !useMail;
    };
    const copyBtn = btn('Copy message', 'btn', () => copyText(compose().all, () => toast('Message copied.', 'ok')), 'copy');
    acts.append(send, copyBtn);
    row.append(field('Subject', subject), field('Your email (optional)', reply, 'Only so we can answer you. Leave it empty if you don’t want an answer.'));
    form.append(kinds, row, field('Message', text), techBox, prev, trap, mode, err, acts, note('Your message goes to the team by email. Please don’t put passwords or other private details in it.'));

    const sh = mk('h3'), sp = mk('p', 'ct-lead'); sh.textContent = 'Message sent'; sp.textContent = 'Thank you. The team will read it. If you left an email address, the answer comes there.';
    sent.hidden = true; sent.append(sh, sp, btn('Send another', 'btn sm', () => { sent.hidden = true; form.hidden = false; subject.focus(); }));
    root.append(form, sent);

    const compose = () => {
      const msg = text.value.trim(), d = tech.checked ? '\n\n--- Technical details ---\n' + ctx.tech().join('\n') : '';
      return { msg, details: tech.checked ? ctx.tech().join('\n') : '', all: msg + d };
    };
    /* the fallback: open the visitor's own email app. The address comes from the "Find us online" list. */
    const openMail = (sub, c) => {
      const base = (typeof CONTACT_WAYS !== 'undefined' && CONTACT_WAYS.find(w => w.href.startsWith('mailto:'))) || null;
      if (!base) { err.textContent = 'No email address is set up for this site.'; return; }
      let body = c.all; const subj = '[District] ' + KIND_LABEL[kind] + ': ' + sub;
      if (encodeURIComponent(body).length > 1500) { copyText(c.all, () => {}); body = body.slice(0, 900) + '\n\n[Your message was long, so it was cut here. It was copied for you: paste it into this email.]'; toast('Your message is long, so it was copied too. Paste it into the email if it looks cut.'); }
      const a = mk('a'); a.href = base.href + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body); a.rel = 'noopener'; a.style.display = 'none'; document.body.append(a); a.click(); a.remove();
      toast('Opening your email app. Press send there.', 'ok');
    };
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (sending) return; err.textContent = '';
      const sub = subject.value.trim(), c = compose();
      if (sub.length < 3) { err.textContent = 'Add a short subject (at least 3 characters).'; subject.focus(); return; }
      if (c.msg.length < 10) { err.textContent = 'Write a little more (at least 10 characters).'; text.focus(); return; }
      if (S.email == null) await ask();
      paintMode();
      if (useMail) { openMail(sub, c); return; }
      sending = true; send.disabled = true; send.classList.add('busy');
      let j; try {
        const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ category: kind, subject: sub, message: c.msg, details: c.details, reply: reply.value.trim(), website: spam.value }) });
        j = await r.json().catch(() => null) || { ok: false, error: 'server', message: 'The server gave an answer District didn’t understand.' };
      } catch { j = { ok: false, error: 'offline', message: 'Couldn’t reach the server. Check your connection and try again.' }; }
      sending = false; send.disabled = false; send.classList.remove('busy');
      if (j.ok) { subject.value = text.value = reply.value = ''; tech.checked = false; setKind('question'); form.hidden = true; sent.hidden = false; toast('Message sent.', 'ok'); return; }
      if (j.error === 'email_off') { S.email = false; paintMode(); err.textContent = 'This site can’t send email by itself. Press the button again to open your email app instead.'; return; }
      if (j.error === 'send_failed') { S.email = false; paintMode(); err.textContent = (j.message || 'The message couldn’t be sent.') + ' Press the button again to open your email app instead.'; return; }
      err.textContent = j.message || 'That didn’t send. Try again.';
    });

    setKind('question'); paintMode();
    ask().then(paintMode);
    return {
      el: root,
      show: () => { ask().then(paintMode); },
      prefill: o => { setKind(o.kind || 'question'); text.value = o.text || ''; if (o.subject) subject.value = o.subject; sent.hidden = true; form.hidden = false; paintPrev(); text.focus(); }
    };
  }
  return { build };
})();
