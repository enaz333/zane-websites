export function attachContact(button, getEmail) {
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
    <label>Your name<input type="text" name="visitorName" autocomplete="name" maxlength="100"></label>
    <label>Your email<input type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"></label>
    <label>Message<textarea required rows="4" maxlength="2000"></textarea></label>
    <div class="contact-foot"><small></small><button class="contact-primary" type="submit">Preview message</button></div>
    </form><section class="contact-review" hidden><h3 tabindex="-1">Message preview</h3>
    <p>Reply to <strong></strong></p><blockquote></blockquote><div class="contact-actions"><a class="contact-draft" hidden>Open email draft ↗</a><button type="button" class="contact-edit">Edit message</button></div></section>`;
  document.body.append(dialog);
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls',dialog.id);
  button.setAttribute('aria-expanded','false');

  const form = dialog.querySelector('form'), review = dialog.querySelector('.contact-review');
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
  function compose() {
    form.hidden=false; review.hidden=true;
    place();
  }
  button.addEventListener('click',()=>{
    const address=getEmail(), link=dialog.querySelector('.contact-email');
    link.hidden=!address; link.textContent=address;
    if (address) link.href='mailto:'+address; else link.removeAttribute('href');
    form.querySelector('small').textContent=address?'Preview here, then send from your email app.':'Local preview. Your message stays in this tab.';
    compose(); dialog.showModal(); place();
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
  message.addEventListener('input',()=>message.setCustomValidity(''));
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if (!message.value.trim()) {
      message.setCustomValidity('Enter a message.'); message.reportValidity(); return;
    }
    const sender=[name.value.trim(),email.value.trim()].filter(Boolean).join(' · ');
    review.querySelector('strong').textContent=sender;
    review.querySelector('blockquote').textContent=message.value.trim();
    const to=getEmail(), draft=review.querySelector('.contact-draft');
    draft.hidden=!to;
    if (to) {
      const body=message.value.trim()+'\n\nReply to: '+sender;
      draft.href='mailto:'+to+'?subject='+encodeURIComponent('Message from your portfolio')+'&body='+encodeURIComponent(body);
    } else draft.removeAttribute('href');
    form.hidden=true; review.hidden=false; place(); review.querySelector('h3').focus({preventScroll:true});
  });
  review.querySelector('button').onclick=()=>{compose();message.focus({preventScroll:true});};
  addEventListener('resize',place); window.visualViewport?.addEventListener('resize',place);
}
