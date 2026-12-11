/* V16 — one coordinated scroll, gradient and shelf collapse. */
(()=>{
 for(const slot of document.querySelectorAll('.project-shelf')){
 const card=slot.querySelector('portfolio-card'),panel=slot.querySelector('.inline-details');if(!card||!panel)continue;
 const gradientThrough=panel.querySelector('[data-shelf-gradient-through]');
 function measureGradientThrough(){if(gradientThrough)slot.style.setProperty('--shelf-gradient-through',gradientThrough.getBoundingClientRect().bottom-panel.getBoundingClientRect().top+'px');}
 let open=false,closing=false;const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function updateButtons(){
   for(const control of card.shadowRoot.querySelectorAll('.details')){
     const label=open?'Hide project details':'Full project details';
     control.setAttribute('role','button');
     control.setAttribute('aria-expanded',String(open));
     control.setAttribute('aria-label',label+' for '+card.shadowRoot.querySelector('.card').getAttribute('aria-label'));
     // Element references can target an ancestor tree. String IDs cannot cross this shadow boundary.
     if('ariaControlsElements' in control)control.ariaControlsElements=[panel];
     control.firstChild.textContent=label;
     control.querySelector('.arrow').textContent=open?'↑':'↓';
   }
 }
 // Keep the real href for modified clicks and opening the project in a new tab.
 card.addEventListener('keydown',event=>{
   const control=event.composedPath()[0];
   if(event.key===' ' && control.matches?.('a.details[role="button"]') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey){
     event.preventDefault();
     if(!event.repeat)control.click();
   }
 });
 function measure(){const h=card.getBoundingClientRect(),body=card.shadowRoot.querySelector('.card').getBoundingClientRect(),photo=card.shadowRoot.querySelector('.media').getBoundingClientRect();slot.style.setProperty('--base-height',h.height+'px');slot.style.setProperty('--card-height',body.height+'px');slot.style.setProperty('--photo-start',Math.max(0,photo.top-h.top-3)+'px');slot.style.setProperty('--photo-end',Math.max(0,photo.bottom-h.top+3)+'px');const desk=body.width>760,head=card.shadowRoot.querySelector('.copy').getBoundingClientRect(),mh=card.shadowRoot.querySelector('.mobile-title').getBoundingClientRect(),foot=card.shadowRoot.querySelector('.mobile-footer')?.getBoundingClientRect(),start=desk?body.height*.025:0,full=Math.max(start+1,Math.min(h.height-2,(desk?Math.max(0,photo.top-h.top-3):Math.max(0,mh.top-h.top-3))+(desk?-.035*body.height:0))),end=Math.max(full+1,Math.min(h.height-1,desk?photo.bottom-h.top+3+.03*body.height:Math.max(photo.bottom,foot?.height?foot.bottom:0)-h.top+3));slot.style.setProperty('--mobile-title-end',Math.max(0,mh.bottom-h.top)+'px');slot.style.setProperty('--header-end',Math.max(0,head.bottom-h.top)+'px');for(const [k,n] of [['--tune-top-start',start],['--tune-top-full',full],['--tune-bottom-start',end],['--tune-pull-target',desk?320*body.width/1440:520*body.width/390]])slot.style.setProperty(k,n+'px');}
 function ready(){if(!card.shadowRoot){requestAnimationFrame(ready);return}measure();slot.classList.add('shared-shelf');card.setAttribute('shared-field','');const obs=new ResizeObserver(measure);obs.observe(card);obs.observe(card.shadowRoot.querySelector('.media'));if(gradientThrough){measureGradientThrough();new ResizeObserver(measureGradientThrough).observe(gradientThrough);}updateButtons();slot.setExpanded=toggle;slot.dispatchEvent(new CustomEvent('portfolio-shelf-ready',{bubbles:true}))}ready();
 function toggle(value){if(value===open)return;open=value;slot.classList.toggle('expanded',open);card.toggleAttribute('inline-expanded',open);panel.classList.toggle('is-open',open);panel.inert=!open;panel.setAttribute('aria-hidden',String(!open));updateButtons();}
 function headerInset(){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--portfolio-header-inset'))||0}
 function restingTop(){const rect=card.shadowRoot.querySelector('.card').getBoundingClientRect(),vh=window.innerHeight;const sticky=[...document.querySelectorAll('.bar,.tester')].filter(el=>getComputedStyle(el).position==='sticky').reduce((h,el)=>Math.max(h,el.getBoundingClientRect().height),0);if(rect.width>760){const photo=card.shadowRoot.querySelector('.media').getBoundingClientRect();const offset=Math.max(sticky,headerInset())+12;return Math.max(0,photo.top+scrollY-offset)}const offset=Math.max(sticky+12,headerInset()+12,(vh-rect.height)/2-vh*.085);return Math.max(0,rect.top+scrollY-offset)}
 // Match the CSS cubic-bezier(.4,0,.2,1) curve exactly.
 function ease(t){let lo=0,hi=1;for(let i=0;i<16;i++){const u=(lo+hi)/2,v=1-u;const x=3*v*v*u*.4+3*v*u*u*.2+u*u*u;if(x<t)lo=u;else hi=u}const u=(lo+hi)/2;return 3*(1-u)*u*u+u*u*u}
 function glide(target,duration,start){const delta=target-start;if(reduced()||duration===0){window.scrollTo({top:target,behavior:'instant'});return Promise.resolve(true)}return new Promise(resolve=>{let began=null,id,done=false;const inputs=['wheel','touchstart','pointerdown','keydown'];function finish(ok){if(done)return;done=true;cancelAnimationFrame(id);for(const type of inputs)window.removeEventListener(type,interrupt,true);resolve(ok)}function interrupt(e){if(e.type==='keydown'&&!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))return;finish(false)}for(const type of inputs)window.addEventListener(type,interrupt,{capture:true,passive:true});function frame(now){if(began===null)began=now;const p=Math.min(1,(now-began)/duration);window.scrollTo({top:start+delta*ease(p),behavior:'instant'});if(p<1)id=requestAnimationFrame(frame);else{window.scrollTo({top:target,behavior:'instant'});finish(true)}}id=requestAnimationFrame(frame)})}
 async function collapse(){if(!open||closing)return;closing=true;const target=restingTop(),start=scrollY,duration=reduced()?0:Math.min(950,Math.max(630,630+Math.abs(target-start)*.18));slot.style.setProperty('--collapse-ms',duration+'ms');slot.classList.add('is-closing');const active=card.shadowRoot.querySelector(card.getBoundingClientRect().width<=760?'.mobile-footer .details':'.copy-panels[data-expanded] .insights-panel .details,.copy-panels:not([data-expanded]) .summary-panel .details');active?.focus({preventScroll:true}); // move focus before the shelf becomes inert
 // Flush the timing override, then start both animations in the same frame.
 getComputedStyle(slot).transitionDuration;toggle(false);const completed=await glide(target,duration,start);if(completed)window.scrollTo({top:target,behavior:'instant'});if(!completed&&!reduced())await new Promise(r=>setTimeout(r,duration));slot.classList.remove('is-closing');closing=false}
 document.addEventListener('click',e=>{const path=e.composedPath();const a=path.find(n=>n instanceof HTMLAnchorElement);if(a?.classList.contains('details')&&path.includes(card)&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){e.preventDefault();if(open)collapse();else if(!closing){if(card.hasAttribute('mobile-insights-open'))card.resetSummary?.();toggle(true);slot.dispatchEvent(new CustomEvent('portfolio:explore',{bubbles:true,detail:{project:slot.dataset.project}}));}return}if(path.includes(slot)&&path.some(n=>n instanceof HTMLElement&&n.hasAttribute('data-collapse-project'))){e.preventDefault();collapse()}});
 }
})();
