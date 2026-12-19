/* The Contact form. It has no server part and needs no account.
   The button opens the visitor's own email app with the message already written, and they press send there.
   "Copy message" copies the same text, in case their email app doesn't open. */
const ContactForm = (() => {
  ['mail', 'copy'].forEach(luSym);
  const input = (ph, max) => { const i = mk('input', 'txt'); i.type = 'text'; i.placeholder = ph; i.autocomplete = 'off'; if (max) i.maxLength = max; return i; };
  const field = (label, inp) => { const l = mk('label', 'ct-field'), s = mk('span'); s.textContent = label; l.append(s, inp); return l; };
  const note = t => { const p = mk('p', 'ct-note'); p.textContent = t; return p; };
  const KIND_LABEL = Object.fromEntries(CT_KINDS.map(k => [k[0], k[1]]));

  function build(ctx) {
    const root = mk('div'), form = mk('form', 'ct-form'), kinds = mk('div', 'ct-kinds');
    const subject = input('Subject, in a few words', 100), text = mk('textarea', 'txt'), err = mk('p', 'ct-err'), acts = mk('div', 'ct-acts');
    const techBox = chk('Include technical details (browser, window size, proxy engine). No history or personal data.', false), tech = techBox.input, prev = mk('pre', 'ct-prev'); techBox.classList.add('ct-check');
    let kind = 'question';

    const kb = ctx.kinds.map(([id, label, ic]) => { const b = mk('button', 'exa-chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.append(svg(ic), label); b.dataset.k = id; b.addEventListener('click', () => setKind(id)); kinds.append(b); return b; });
    kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'What is this about?');
    const paintPrev = () => { prev.hidden = !tech.checked; prev.textContent = ctx.tech().join('\n'); };
    const setKind = id => { kind = id; kb.forEach(b => { const on = b.dataset.k === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); if (id === 'bug') tech.checked = true; paintPrev(); };
    tech.addEventListener('change', paintPrev);
    text.placeholder = 'What would you like to tell us? For a bug, say what you did and what happened.'; text.maxLength = 4000; text.rows = 8; text.setAttribute('aria-label', 'Your message');

    const send = mk('button', 'cta'); send.type = 'submit'; send.append(svg('i-mail'), 'Open in my email app');
    const copyBtn = mk('button', 'btn'); copyBtn.type = 'button'; copyBtn.append(svg('i-copy'), 'Copy message');
    acts.append(send, copyBtn);
    form.append(kinds, field('Subject', subject), field('Message', text), techBox, prev, err, acts,
      note('This opens your own email app with your message already written. Press send there. If nothing opens, use Copy message and paste it into an email. Please don’t put passwords or other private details in it.'));
    root.append(form);

    /* what the email will say */
    const compose = () => {
      const msg = text.value.trim(), d = tech.checked ? '\n\n--- Technical details ---\n' + ctx.tech().join('\n') : '';
      return { msg, all: msg + d, subject: '[District] ' + KIND_LABEL[kind] + ': ' + subject.value.trim() };
    };
    const problem = c => (subject.value.trim().length < 3 ? ['Add a short subject (at least 3 characters).', subject] : c.msg.length < 10 ? ['Write a little more (at least 10 characters).', text] : null);

    form.addEventListener('submit', e => {
      e.preventDefault(); err.textContent = '';
      const c = compose(), p = problem(c); if (p) { err.textContent = p[0]; p[1].focus(); return; }
      const base = (typeof CONTACT_WAYS !== 'undefined' && CONTACT_WAYS.find(w => w.href.startsWith('mailto:'))) || null;
      if (!base) { err.textContent = 'No email address is set up for this site.'; return; }
      let body = c.all;
      /* very long messages don't fit in an email link, so the full text is copied too */
      if (encodeURIComponent(body).length > 1500) { copyText(c.all, () => {}); body = body.slice(0, 900) + '\n\n[Your message was long, so it was cut here. The full text was copied for you: paste it into this email.]'; toast('Your message is long, so it was copied too. Paste it into the email if it looks cut.'); }
      const a = mk('a'); a.href = base.href + '?subject=' + encodeURIComponent(c.subject) + '&body=' + encodeURIComponent(body); a.rel = 'noopener'; a.style.display = 'none'; document.body.append(a); a.click(); a.remove();
      toast('Opening your email app. Press send there.', 'ok');
    });
    copyBtn.addEventListener('click', () => {
      err.textContent = ''; const c = compose(), p = problem(c); if (p) { err.textContent = p[0]; p[1].focus(); return; }
      copyText('Subject: ' + c.subject + '\n\n' + c.all, () => toast('Message copied.', 'ok'));
    });

    setKind('question');
    return {
      el: root,
      show: () => {},
      prefill: o => { setKind(o.kind || 'question'); text.value = o.text || ''; if (o.subject) subject.value = o.subject; paintPrev(); text.focus(); }
    };
  }
  return { build };
})();
