import {attachContact} from './contact.mjs';

function attachProjects(banner, previewOnly) {
  const menu = banner.querySelector('.project-picker');
  if (!menu) return;
  const summary = menu.querySelector('summary');
  const message = banner.querySelector('[role=status]');
  const dismiss = event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  };
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('focusin', dismiss);
  document.addEventListener('keydown', event => {
    if (menu.open && event.key === 'Escape') {
      menu.open = false;
      summary.focus({preventScroll:true});
    }
  });

  for (const row of menu.querySelectorAll('li')) {
    const link = row.querySelector('a');
    const copy = row.querySelector('button');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      menu.open = false;
      // A Studio srcdoc frame has the editor's base URL. Keep navigation inside it.
      if (previewOnly) {
        event.preventDefault();
        const shelf = document.getElementById(link.hash.slice(1));
        window.scrollTo({top:scrollY + shelf.getBoundingClientRect().top - banner.offsetHeight - 8});
      }
    });
    let reset;
    copy.addEventListener('click', async () => {
      // Build from the project anchor so the current page and campaign parameters never carry over.
      const share = new URL('/' + link.hash, link.href);
      if (!previewOnly) share.searchParams.set('via', 'project');
      const url = share.href;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        window.prompt('Copy the link to ' + link.textContent, url);
        return;
      }
      clearTimeout(reset);
      const confirmation = 'Link copied for ' + link.textContent;
      message.textContent = confirmation;
      copy.classList.add('copied');
      reset = setTimeout(() => {
        copy.classList.remove('copied');
        if (message.textContent === confirmation) message.textContent = '';
      }, 1800);
    });
  }
}

// Only the public entry point supplies contact settings and tracks discoveries.
export function attachNavigation({getEmail = () => '', previewOnly}) {
  const banner = document.querySelector('.name-banner');
  const heading = document.querySelector('#about-heading');
  const root = document.documentElement;
  const status = banner.querySelector('.name-status');
  const actions = banner.querySelector('.name-actions');
  attachContact(banner.querySelector('.name-contact'), getEmail, {previewOnly});
  attachProjects(banner, previewOnly);
  const home = banner.querySelector('.name-home');
  const line = banner.querySelector('.name-line');
  const part = key => line.querySelector('[data-part="'+key+'"]');
  const prefix = part('prefix'), first = part('first'), last = part('last'), stop = part('stop');
  function sizeBanner(row) {
    const stacked=matchMedia('(max-width:520px)').matches && !status.hidden;
    const height=stacked ? row+status.offsetHeight+7 : Math.max(row,status.offsetHeight+8);
    root.style.setProperty('--name-row',row+'px');
    root.style.setProperty('--name-height',height+'px');
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!heading) {
    root.classList.add('name-project','name-pinned');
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
      if (!previewOnly && document.querySelector('.project-shelf:target')) {
        history.replaceState(history.state, '', location.pathname + location.search);
      }
      const top=document.querySelector('main');
      top.setAttribute('tabindex','-1'); top.focus({preventScroll:true});
      window.scrollTo({top:0, behavior:reduced.matches?'instant':'smooth'});
    });
    // The source heading stays in normal flow. Its measured text becomes the fixed
    // lettering on the crossing frame, even with the opening's per-device tuning.
    banner.classList.add('is-morphing');
    let startY, startX, lineHeight, startSize, endSize, prefixWidth, firstWidth, fullWidth, gutter, height;
    let frame=0, lastPosition=null;
    const intro = document.querySelector('.opening-screen:not(.bio-first) .intro');
    let videoEnd, available, startWidth;
    const split = /^(.*?)(\bZane\b)(.*)$/i.exec(heading.textContent);
    prefix.textContent = split?.[1] || '';
    first.textContent = split?.[2] || 'Zane';
    stop.textContent = split?.[3] || '';
    function measure() {
      const rect=heading.getBoundingClientRect(), style=getComputedStyle(heading);
      startX=rect.left; startY=rect.top+scrollY;
      startSize=parseFloat(style.fontSize); lineHeight=parseFloat(style.lineHeight)||rect.height;
      // Measure at the exact source size, outside the visual clipping window.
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
      videoEnd=intro ? intro.getBoundingClientRect().bottom+scrollY-height/2 : 0;
      available=actions.offsetLeft-8;
      startWidth=prefixWidth+firstWidth+stop.offsetWidth;
      lastPosition=null; draw();
    }
    function draw() {
      frame=0;
      const delta=scrollY-startY;
      banner.classList.toggle('over-video',scrollY<videoEnd);
      if (delta<0) {
        // Narrow phones need the greeting to fit beside both actions as it arrives.
        const fit=Math.min(1,(available-startX)/startWidth);
        if (fit<1 || heading.style.scale) {
          heading.style.scale=String(1-(1-fit)*Math.max(0,Math.min(1,(delta+height*2)/height)));
        }
        if (home.contains(document.activeElement)||status.contains(document.activeElement)) document.activeElement.blur();
        root.classList.remove('name-pinned'); lastPosition=null; return;
      }
      const raw=Math.min(1,delta/Math.max(145,Math.min(230,startSize*3.7)));
      const p=reduced.matches || !split ? 1 : raw*raw*(3-2*raw);
      if (lastPosition===p) return;
      lastPosition=p;
      banner.style.setProperty('--name-paper',String(Math.min(1,raw*6 + (reduced.matches?1:0))));
      root.classList.add('name-pinned');
      const left=startX+(gutter-startX)*p;
      const width=(1-p)*prefixWidth+firstWidth+Math.max(stop.offsetWidth,(fullWidth-firstWidth)*p);
      const scale=Math.min(1+(endSize/startSize-1)*p,(available-left)/width);
      home.style.left=left+'px';
      home.style.width=(scale*width+2)+'px';
      line.style.transform='translate('+(-prefixWidth*p*scale)+'px,'+(height-lineHeight*scale)*p/2+'px) scale('+scale+')';
      prefix.style.opacity=String(1-p);
      last.style.opacity=String(p); last.style.transform='translateX('+((1-p)*startSize*.68)+'px)';
      stop.style.position='absolute'; stop.style.left=(prefixWidth+firstWidth)+'px'; stop.style.opacity=String(1-p);
      status.style.opacity=String(Math.max(0,(p-.65)/.35)); status.inert=p<.95;
    }
    function schedule() { if (!frame) frame=requestAnimationFrame(draw); }
    measure();
    new ResizeObserver(measure).observe(heading);
    new ResizeObserver(measure).observe(status);
    new ResizeObserver(measure).observe(document.querySelector('.opening-screen'));
    addEventListener('scroll',schedule,{passive:true});
    addEventListener('resize',measure);
    addEventListener('pageshow',measure);
    reduced.addEventListener('change',measure); document.fonts?.ready.then(measure);
  }
}
