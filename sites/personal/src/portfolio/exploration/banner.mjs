import {attachContact} from './contact.mjs';
import {invitationHref, settings, progress, record, onChange} from './state.mjs';

const catalog = JSON.parse(document.getElementById('exploration-catalog').textContent);
const heading = document.querySelector('#about-heading');
const standalone = document.querySelector('main.project[data-project]')?.dataset.project;
const root = document.documentElement;
const banner = document.createElement('header');
banner.className='name-banner';
banner.hidden=true;
banner.setAttribute('aria-label','Portfolio');
banner.innerHTML = `<a class="name-home" href="/" aria-label="Zane Giordano, back to portfolio">
  <span class="name-line" aria-hidden="true"><span data-part="prefix"></span><span data-part="first">Zane</span><span data-part="last"> Giordano</span><span data-part="stop"></span></span></a>
  <div class="name-status" hidden><div class="meter" hidden><progress aria-label="Exploration progress"></progress><span class="hint"></span></div>
  <a class="invitation-link" href="${invitationHref()}" hidden></a></div><button class="name-contact" type="button">Contact</button><span class="name-reader" role="status"></span>`;
document.body.prepend(banner);
const home = banner.querySelector('.name-home');
const line = banner.querySelector('.name-line');
const part = key => line.querySelector('[data-part="'+key+'"]');
const prefix = part('prefix'), first = part('first'), last = part('last'), stop = part('stop');
const status = banner.querySelector('.name-status'), meter=status.querySelector('.meter'), bar=meter.querySelector('progress');
const hint = meter.querySelector('.hint'), reward = status.querySelector('a'), announcer=banner.querySelector('[role=status]');
let config, score, lastUnlocked;
attachContact(banner.querySelector('.name-contact'),()=>config.contactEmail);
function sizeBanner(row) {
  const stacked=matchMedia('(max-width:520px)').matches && !status.hidden;
  const height=stacked ? row+status.offsetHeight+7 : Math.max(row,status.offsetHeight+8);
  root.style.setProperty('--name-row',row+'px');
  root.style.setProperty('--name-height',height+'px');
}
function paintProgress() {
  config = settings(catalog); score = progress(catalog, config);
  meter.hidden = !score.revealed || score.unlocked;
  reward.hidden = !score.unlocked;
  hint.textContent = config.hint; reward.textContent = config.unlock;
  bar.max = config.goal; bar.value = score.points;
  bar.setAttribute('aria-valuetext', score.points+' of '+config.goal+' discoveries');
  if (lastUnlocked === false && score.unlocked) announcer.textContent=config.unlock;
  lastUnlocked=score.unlocked;
  status.hidden=!score.revealed;
}
// Load independently so a missing analytics module never breaks navigation.
const analytics = import('./analytics.mjs')
  .then(module => module.startAnalytics(catalog, standalone))
  .catch(() => null);
function visit(project, photo) {
  if (!record(catalog, project, photo)) return;
  const wasLocked = !score.unlocked;
  paintProgress();
  if (wasLocked && score.unlocked) analytics.then(onUnlock => onUnlock?.());
}
paintProgress();
onChange(paintProgress);
document.addEventListener('portfolio:explore', e => visit(e.detail?.project,e.detail?.photo));
if (standalone) visit(standalone);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (!heading) {
  root.classList.add('name-project','name-pinned');
  banner.hidden=false;
  const fitStatus=()=>{
    const normal=Math.max(48,Math.min(68,innerWidth*.0455));
    sizeBanner(Math.ceil(normal));
  };
  fitStatus();new ResizeObserver(fitStatus).observe(status);addEventListener('resize',fitStatus);
} else {
  home.setAttribute('aria-label','Zane Giordano, back to top');
  home.href='#home';
  home.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const top=document.querySelector('main');
    top.setAttribute('tabindex','-1'); top.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:reduced.matches?'instant':'smooth'});
  });
  // The source heading stays in normal flow. Its measured text becomes the fixed
  // lettering on the crossing frame, even with the opening's per-device tuning.
  banner.classList.add('is-morphing');
  let startY, startX, lineHeight, startSize, endSize, prefixWidth, firstWidth, fullWidth, gutter, height;
  let frame=0, lastPosition=null;
  const split = /^(.*?)(\bZane\b)(.*)$/i.exec(heading.textContent);
  prefix.textContent = split?.[1] || '';
  first.textContent = split?.[2] || 'Zane';
  stop.textContent = split?.[3] || '';
  function measure() {
    const rect=heading.getBoundingClientRect(), style=getComputedStyle(heading);
    startX=rect.left; startY=rect.top+scrollY;
    startSize=parseFloat(style.fontSize); lineHeight=parseFloat(style.lineHeight)||rect.height;
    // Measure at the exact source size, outside the visual clipping window.
    const wasHidden=banner.hidden; banner.hidden=false;
    banner.style.visibility='hidden';
    home.style.left='var(--name-gutter)';
    gutter=parseFloat(getComputedStyle(home).left);
    endSize=parseFloat(getComputedStyle(home).fontSize);
    height=Math.max(48, Math.min(76, Math.ceil(lineHeight)));
    sizeBanner(height);
    Object.assign(line.style,{fontFamily:style.fontFamily,fontWeight:style.fontWeight,fontSize:style.fontSize,
      lineHeight:style.lineHeight,letterSpacing:style.letterSpacing,transform:'none'});
    prefixWidth=prefix.getBoundingClientRect().width;
    firstWidth=first.getBoundingClientRect().width;
    fullWidth=firstWidth+last.getBoundingClientRect().width;
    banner.hidden=wasHidden; banner.style.visibility='';
    lastPosition=null; draw();
  }
  function draw() {
    frame=0;
    const delta=scrollY-startY;
    if (delta<0) {
      if (!banner.hidden && banner.contains(document.activeElement)) document.activeElement.blur();
      banner.hidden=true; root.classList.remove('name-pinned'); lastPosition=null; return;
    }
    const raw=Math.min(1,delta/Math.max(145,Math.min(230,startSize*3.7)));
    const p=reduced.matches || !split ? 1 : raw*raw*(3-2*raw);
    if (lastPosition===p) return;
    lastPosition=p;
    banner.style.setProperty('--name-paper',String(Math.min(1,raw*6 + (reduced.matches?1:0))));
    root.classList.add('name-pinned'); banner.hidden=false;
    const scale=1+(endSize/startSize-1)*p;
    home.style.left=(startX+(gutter-startX)*p)+'px';
    home.style.width=(scale*((1-p)*prefixWidth+firstWidth+Math.max(stop.offsetWidth, (fullWidth-firstWidth)*p))+2)+'px';
    line.style.transform='translate('+(-prefixWidth*p*scale)+'px,'+(height-lineHeight*scale)*p/2+'px) scale('+scale+')';
    prefix.style.opacity=String(1-p);
    last.style.opacity=String(p); last.style.transform='translateX('+((1-p)*startSize*.68)+'px)';
    stop.style.position='absolute'; stop.style.left=(prefixWidth+firstWidth)+'px'; stop.style.opacity=String(1-p);
    status.style.opacity=String(Math.max(0,(p-.65)/.35)); status.inert=p<.95;
  }
  function schedule() { if (!frame) frame=requestAnimationFrame(draw); }
  measure();
  new ResizeObserver(measure).observe(heading);
  new ResizeObserver(() => { if (!banner.hidden) measure(); }).observe(status);
  new ResizeObserver(measure).observe(document.querySelector('.opening-screen'));
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',measure);
  addEventListener('pageshow',measure);
  reduced.addEventListener('change',measure); document.fonts?.ready.then(measure);
}
