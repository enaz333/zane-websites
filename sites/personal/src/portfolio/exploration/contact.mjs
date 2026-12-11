export function attachContact(button, getEmail, {previewOnly = false} = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'portfolio-contact';
  dialog.id = 'portfolio-contact-panel';
  dialog.setAttribute('aria-labelledby','portfolio-contact-title');
  dialog.innerHTML = `<div class="contact-heading"><h2 id="portfolio-contact-title" tabindex="-1">Get in touch</h2>
    <button type="button" class="contact-close" aria-label="Close contact panel">×</button></div>
    <div class="contact-links"><a class="contact-email" hidden></a>
    <a href="https://www.instagram.com/zane_giordano/" target="_blank" rel="noopener noreferrer" class="contact-social"><b>Instagram</b><span>@zane_giordano</span></a>
    <a href="https://www.linkedin.com/in/zane-gio/" target="_blank" rel="noopener noreferrer" class="contact-social"><b>LinkedIn</b><span>Zane Giordano</span></a></div>
    <form method="dialog" class="contact-form">
    <label>Your name<input type="text" required name="visitorName" autocomplete="name" maxlength="100"></label>
    <label>Your email<input type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"></label>
    <label>Message<textarea required rows="4" maxlength="2000"></textarea></label>
    <div class="contact-foot"><small>Your message goes to my inbox so I can reply.</small><button class="contact-primary" type="submit">Send message</button></div>
    <p class="contact-status" role="status" aria-live="polite"></p></form>`;
  document.body.append(dialog);
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls',dialog.id);
  button.setAttribute('aria-expanded','false');

  const form = dialog.querySelector('form');
  const submit = form.querySelector('[type=submit]');
  const status = form.querySelector('[role=status]');
  if (previewOnly) {
    form.querySelector('small').textContent = 'Studio preview. Your message stays in this tab.';
    submit.textContent = 'Preview message';
  }
  const name = form.elements.visitorName, email = form.querySelector('[type=email]'), message = form.querySelector('textarea');
  function place() {
    if (!dialog.open) return;
    const anchor=button.getBoundingClientRect(), edge=10;
    const view=window.visualViewport;
    const top=view?.offsetTop || 0, height=view?.height || innerHeight;
    dialog.style.maxHeight=Math.max(80,height-edge*2)+'px';
    dialog.style.top=Math.max(top+edge,Math.min(anchor.bottom+8,top+height-dialog.offsetHeight-edge))+'px';
    dialog.style.left=Math.max(edge,Math.min(anchor.right-dialog.offsetWidth,document.documentElement.clientWidth-dialog.offsetWidth-edge))+'px';
  }
  button.addEventListener('click',()=>{
    const address=getEmail(), link=dialog.querySelector('.contact-email');
    link.hidden=!address; link.textContent=address;
    if (address) link.href='mailto:'+address; else link.removeAttribute('href');
    dialog.showModal(); place();
    dialog.querySelector('h2').focus({preventScroll:true});
    button.setAttribute('aria-expanded','true');
  });
  dialog.querySelector('.contact-close').onclick=()=>dialog.close();
  let outside=false;
  const onBackdrop=e=>{
    const rect=dialog.getBoundingClientRect();
    return e.target===dialog && (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom);
  };
  dialog.addEventListener('pointerdown',e=>{outside=onBackdrop(e);});
  dialog.addEventListener('click',e=>{if (outside && onBackdrop(e)) dialog.close();outside=false;});
  dialog.addEventListener('close',()=>{
    button.setAttribute('aria-expanded','false'); button.focus({preventScroll:true});
  });
  form.addEventListener('input', event => {
    event.target.setCustomValidity('');
    status.textContent = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    for (const field of [name, message]) {
      if (!field.value.trim()) {
        field.setCustomValidity(field === name ? 'Enter your name.' : 'Enter a message.');
        field.reportValidity();
        return;
      }
    }
    if (previewOnly) {
      status.textContent = 'Preview complete. Your message stays in this tab.';
      place();
      return;
    }
    const payload = {name: name.value.trim(), email: email.value.trim(), message: message.value.trim()};
    const fields = [name, email, message, submit];
    for (const field of fields) field.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        credentials: 'omit',
        body: JSON.stringify(payload),
      });
      if (response.ok && (await response.json()).status === 'sent') {
        form.reset();
        status.textContent = 'Thanks for reaching out. Your message was sent.';
      } else if (response.status === 429) {
        status.textContent = 'Please wait a minute, then try again.';
      } else if (response.status === 422) {
        status.textContent = 'Check your name, email address and message, then try again.';
      } else {
        throw new Error('Delivery unavailable');
      }
    } catch {
      status.textContent = 'We couldn’t confirm delivery. Try again or use the email link above.';
    } finally {
      for (const field of fields) field.disabled = false;
      place();
    }
  });
  addEventListener('resize',place); window.visualViewport?.addEventListener('resize',place);
}
