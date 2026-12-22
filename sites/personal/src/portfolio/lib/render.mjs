import {chapterNodes,applyEditorial,layoutCSS,projectElements,openingElements} from './visual.mjs';
// Shared production, Studio, HTML download and PDF renderer. Ported from the supplied Python renderer.
import {inlineText} from './text.mjs';
import {validateType,gallerySettings,metadata,model,validateModel} from './model.mjs';
export const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#x27;'}[c]));
const surface='#F7FAF9';
const portfolioURL='https://zanegiordano.com/';
const treeFiles=['assets/web/tree-map/cicada-tree-map.js','assets/web/tree-map/chicago-naip.pmtiles'];
const treeTag=/<cicada-tree-map\b[^>]*>\s*<\/cicada-tree-map>/g;
export function renderer(source, options={}) {
  const read=p=>{if(!(p in source.files))throw Error('Missing renderer source: '+p);return source.files[p];};
  const optional=p=>source.files[p]??'';
  const media=options.media??(path=>{if(!source.assets[path])throw Error('Missing media: '+path);return source.assets[path].url;});
  const projectURL=(c,p)=>media(`projects/${c.slug}/${p}`);
  const css=name=>read('design-system/styles/'+name+'.css');
  // Emit original source; serializing a bundled function can leak Worker-only helpers into browser code.
  function typography(site,card=false) {
    if(!site.typography)return '';
    const t=validateType(site.typography);
    if(t.mode==='original')return '';
    const titles=card?'.title,.mobile-title,.insight-heading':'h1,h2,.chapter-title,.ed-story h3,.ar-section-title';
    const body=card?'.card *:not(.title,.mobile-title,.insight-heading,.title *,.mobile-title *,.insight-heading *)':
      ':is(p,li,dd,dt,figcaption,small,button,input,textarea,.bio-credentials a,.chapter-subtitle,.chapter-number,.ed-story td,.ed-story th,.ed-story blockquote,.ed-story a,footer a)';
    const family='font-family:Allo,Arial,sans-serif!important;';
    const face=card?'':`@font-face{font-family:Allo;src:url("${media('site/homepage/assets/AlloVariable.woff2')}") format("woff2");font-weight:100 900;font-display:swap}`;
    const heading=t.mode==='body'?'':`:is(${titles}),:is(${titles}) *{${family}font-weight:${t.weight}!important;font-kerning:normal!important;font-variation-settings:"ROND" ${t.roundness}!important;letter-spacing:${t.letterSpacing/100}em!important;word-spacing:${t.wordSpacing/100}em!important}`;
    // The pinned name is a link, separate from the greeting it replaces.
    const name=card||t.mode!=='allo'?'':`.name-banner .name-line{${family}font-variation-settings:"ROND" ${t.roundness}!important}`;
    return face+body+'{'+family+'}'+heading+name;
  }
  const component=site=>read('design-system/components/portfolio-card.js').replace('__CARD_CSS_JSON__',JSON.stringify(css('card')+typography(site,true))).replace('__TEXT_FORMATTER__',()=>read('design-system/components/inline-text.mjs').replace('export function inlineText','function inlineText'));
  const shelfJS=()=>read('design-system/components/project-shelf.js');
  const localCSS=(c,print=false)=>optional(`projects/${c.slug}/content/project.css`)+(print?'\n'+optional(`projects/${c.slug}/content/print.css`)+(c.displayFont?'\n.cover-copy .poster-title{font-family:'+c.displayFont+'}':''):'');
  const palette=c=>{const p=c.palette;return `--start:${c.slug==='roses-of-the-rubble'?(p.start??p.accent):(p.textShade??p.accent)};--blue:${p.accent};--middle:${p.middle};--end:${p.end??surface};--ink:#12363A;`;};
  const rewrite=(markup,c,print=false)=>markup.replace(/\b(src|href|poster)="(assets\/[^"<>]+)"/g,(_,key,path)=>`${key}="${esc(projectURL(c,print?(c.pdf?.assetOverrides?.[path]??path):path))}"`);
  function card(c,href=null,standalone=false) {
    c=structuredClone(c);c.visualCSS=Object.entries(c.elementLayout??{}).filter(([id])=>!id.startsWith('grid:')).map(([id,v])=>layoutCSS(projectElements(c)[id],v)).join('');delete c.chapters;delete c.href;if(href)c.href=href;
    // The editor keeps every highlight. Only opted-in homepage cards receive the text.
    if(c.highlightsEnabled!==true || standalone)c.highlights=[];
    // Review markers live in canonical source only. Keep them out of card JSON.
    for(const layout of [...Object.values(c.elementLayout??{}),...Object.values(c.editorialEdits??{}).map(e=>e.layout)])
      for(const settings of Object.values(layout??{}))if(settings.visual)delete settings.visual.review;
    c.photography=gallerySettings(c);
    c.gallery=c.photography.featured.map(src=>{const image=c.gallery.find(i=>i.src===src);return image?{...(c.photoPlacements?.['card:'+src]??image),placement:src}:null}).filter(Boolean);
    if(c.slug==='photography'&&!c.photography.showCaptions)c.gallery.forEach(i=>delete i.caption);
    for(const image of c.gallery)for(const k of ['src','mobileSrc','thumbSrc'])if(image[k])image[k]=projectURL(c,image[k]);
    return `<portfolio-card heading-level="${standalone?1:2}" mobile-variant="b"${standalone?' project-page':''}><script type="application/json">${JSON.stringify(c).replaceAll('<','\\u003c')}</script></portfolio-card>`;
  }
  function blocks(c) {
    const pages=JSON.parse(read(`projects/${c.slug}/content/blocks.json`));
    const figure=b=>`<figure class="poster-card"><img src="${esc(b.src)}" alt="${esc(b.alt??'')}"><figcaption>${esc(b.caption??'')}</figcaption></figure>`;
    const block=b=>{const title=esc(b.heading??''),paras=(b.paragraphs??[]).map(x=>`<p>${esc(x)}</p>`).join('');const text=`<div class="opening-copy"><h2>${title}</h2>${paras}</div>`;
      switch(b.type) {case 'text':return text;case 'text-image':return `<div class="opening-band">${text}${figure(b)}</div>`;case 'image':return figure(b);case 'image-pair':return '<div class="feature-media media-pair">'+b.images.map(figure).join('')+'</div>';case 'reflection':return `<section class="reflection editorial-reflection"><div><h3>${title}</h3></div><div class="reflection-body">${paras}</div></section>`;default:throw Error('Unsupported editorial block: '+b.type);}
    };
    return pages.map((group,i)=>`<section class="project-page overview" id="${i===0?'project-overview':'editorial-page-'+(i+1)}"><div class="content">${group.blocks.map(block).join('')}</div></section>`).join('');
  }
  const photoGrid=(c,images,showCaptions)=>`<div class="photography-grid" data-photo-gallery>${images.map(original=>{const i=c.photoPlacements?.['grid:'+original.src]??original;return `<figure style="--photo-ratio:${i.width&&i.height?i.width/i.height:1.5}"><a href="${esc(i.src)}" data-photo-open${showCaptions&&i.caption?` data-caption="${esc(i.caption)}"`:''} aria-label="Enlarge photograph: ${esc(i.alt)}"><img data-photo-placement="${esc(original.src)}" data-visual-project="${c.slug}" src="${esc(i.thumbSrc||i.src)}" alt="${esc(i.alt)}" loading="lazy" decoding="async"${i.width&&i.height?` width="${i.width}" height="${i.height}"`:''}></a>${showCaptions&&i.caption?`<figcaption>${inlineText(i.caption)}</figcaption>`:''}</figure>`}).join('')}</div>`;
  function editorial(c,print=false) {
    const p=`projects/${c.slug}/content/`;
    let markup=print&&c.pdf?.editorialOverride?read(p+'print-layout.html'):(c.editorialMode==='blocks'||!source.files[p+'editorial.html']?blocks(c):read(p+'editorial.html'));
    if(source.files[p+'editorial.html']&&c.editorialMode!=='blocks'&&!(print&&c.pdf?.editorialOverride))markup=applyEditorial(markup,c,options.studio===true);
    if(!print) {
      const settings=gallerySettings(c);
      const grid=photoGrid(c,c.gallery,settings.showCaptions);
      const nodes=chapterNodes(markup);
      const byId=new Map(nodes.map(node=>[node.attrs['data-chapter-id'],node]));
      const chapters=c.chapters??[{id:'gallery',title:c.slug==='photography'?'Full Gallery':'Gallery'}];
      const visible=chapters.filter(ch=>ch.id==='gallery'?settings.galleryEnabled&&c.gallery.length:ch.visible!==false);
      const group=visible.map((ch,index)=>{
        const node=byId.get(ch.id);
        const gallery=ch.id==='gallery';
        const summary=node?.children.find(child=>child.tag==='summary');
        const body=gallery?(node?`<div class="cj-body">${grid}</div>`:grid):markup.slice(summary.end,node.close);
        const cls=node?.attrs.class??(gallery?'project-gallery-disclosure':'portfolio-chapter');
        const open=node && /\sopen(?:\s|>)/.test(markup.slice(node.start,node.open));
        const subtitle=ch.showSubtitle!==false&&ch.subtitle?`<span class="chapter-subtitle">${esc(ch.subtitle)}</span>`:'';
        return `<details class="${esc(cls)}" data-chapter-id="${esc(ch.id)}"${gallery?' data-project-gallery':''}${open?' open':''}><summary class="chapter-heading"><span class="chapter-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span><span class="chapter-title">${esc(ch.title)}${subtitle}</span><span class="chapter-state cj-state" aria-hidden="true"></span></summary>${body}</details>`;
      }).join('');
      if(nodes.length){
        // Source chapters are adjacent siblings. Replace the group at its original story position.
        markup=markup.slice(0,nodes[0].start)+group+markup.slice(nodes.at(-1).end);
      }else{
        const gallery=group?`<section class="project-page ed-story project-gallery"><div class="ed-inner">${group}</div></section>`:'';
        markup=c.editorialMode==='gallery'?gallery:markup+gallery;
      }
      if(c.slug==='cicadas')markup+='<script>'+read('design-system/components/cicada-chapters.js')+'</script>';
    } else if(c.editorialMode==='gallery'&&!(c.slug==='photography'&&c.photography))markup=`<section class="project-page ed-story" id="project-overview" data-editorial="${esc(c.slug)}"><div class="ed-inner"><p class="ed-kicker">Photography</p><h2>A few moments worth keeping.</h2><div class="photography-grid">${c.gallery.map(i=>`<figure><img src="${esc(i.src)}" alt="${esc(i.alt)}" loading="lazy">${i.caption?`<figcaption>${esc(i.caption)}</figcaption>`:''}</figure>`).join('')}</div></div></section>`;
    if(c.slug==='cicadas'&&markup.match(treeTag)) {
      if(print)markup=markup.replace(treeTag,'');
      else if(options.offline)markup=markup.replace(treeTag,`<aside class="map-download-fallback" style="padding:24px;border:1px solid currentColor"><strong>Populous - Interactive Tree Map</strong><p>The interactive imagery requires an HTTP server with byte-range support. Local HTML previews preserve this space; the map is available on the published website after deployment.</p><a href="https://zanegiordano.com/cicadas/#project-overview" target="_blank" rel="noopener">Open the published map</a></aside>`);
      else {
        const [module,archive]=treeFiles.map(p=>projectURL(c,p));
        markup=markup.replace(treeTag,m=>m.replace('<cicada-tree-map',`<cicada-tree-map archive-url="${esc(archive)}"`).replace('</cicada-tree-map>','<span>Populous - Interactive Tree Map · imagery loading.</span></cicada-tree-map>'))+`<script type="module" src="${esc(module)}"></script>`;
      }
    }
    if(print)markup=markup.replace(/\sloading="lazy"/g,' loading="eager"');
    markup+=Object.entries(c.elementLayout??{}).filter(([id])=>id.startsWith('grid:')).map(([id,v])=>'<style>'+layoutCSS(`[data-visual-project="${c.slug}"][data-photo-placement="${id.slice(5)}"]`,v)+'</style>').join('');
    return rewrite(markup,c,print);
  }
  function shelf(c) {
    if(c.status!=='ready')return card(c).replace('<portfolio-card ',`<portfolio-card id="${esc(c.slug)}" `);
    const slug=c.slug,p=c.palette;let overview=editorial(c);
    const ids=new Map([...overview.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],`${slug}-${m[1]}`]));ids.set('project-overview',`${slug}-overview`);
    overview=overview.replace(/\bid="([^"]+)"/g,(_,id)=>`id="${ids.get(id)??id}"`).replace(/\bhref="#([^"]+)"/g,(_,id)=>`href="#${ids.get(id)??id}"`);
    return `<div class="project-shelf" data-project="${esc(slug)}" id="${esc(slug)}"${slug==='roses-of-the-rubble'&&!p.custom?' data-rose-field':''} style="--shelf-accent:${p.accent};--project-strong:${p.textShade};--shelf-mobile:${p.mobileBase}">${card(c,options.links?.(c.route)??c.route)}<section aria-hidden="true" aria-label="${esc(c.title)} project details" class="inline-details project" id="${esc(slug)}-details" inert style="${palette(c)}"><div class="inline-details-inner">${overview}<div class="collapse-dock"><button type="button" class="collapse-pill" data-collapse-project>↑  Collapse overview</button></div><div class="collapse-end" aria-hidden="true"></div></div></section></div>`;
  }
  function opening(c) {
    const ph=c.philosophy;
    const credentials=c.credentials.map(col=>'<div class="credential-column">'+col.map(g=>`<section class="credential-group"><h3>${inlineText(g.heading)}</h3><ul>${g.items.filter(i=>i.text).map(i=>'<li>'+(i.url?`<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${inlineText(i.text)}</a>`:inlineText(i.text))+'</li>').join('')}</ul></section>`).join('')+'</div>').join('');
    const values={TITLE:inlineText(c.title),PARAGRAPHS:c.paragraphs.map(p=>`<p>${inlineText(p)}</p>`).join(''),CREDENTIALS:credentials,VIDEO:esc(c.video),POSTER:esc(c.poster),PHOTO:esc(ph.photo),PHOTO_ALT:esc(ph.alt),PH_TITLE:inlineText(ph.title),PH_INTRO:inlineText(ph.intro),STEPS:ph.steps.map(x=>`<div><dt>${inlineText(x.label)}</dt><dd>${inlineText(x.text)}</dd></div>`).join(''),BRIDGE:inlineText(ph.bridge)};
    let template=read('site/homepage/opening.html');
    if(c.bioPosition==='above') {const start=template.indexOf('<section aria-label="Opening video"'),bio=template.indexOf('<section aria-labelledby="about-heading"'),end=template.indexOf('</section></div>',bio)+10;template=(template.slice(0,start)+template.slice(bio,end)+template.slice(start,bio)+template.slice(end)).replace('class="opening-screen"','class="opening-screen bio-first"');}
    const markup=template.replace(/\{\{([A-Z_]+)\}\}/g,(_,k)=>values[k]).replace(/\b(src|href|poster)="(assets\/[^"<>]+)"/g,(_,key,path)=>`${key}="${esc(media('site/homepage/'+path))}"`);
    const tuning=Object.entries(c.tuning??{}).map(([device,vals])=>'@media '+(device==='desktop'?'(min-width:761px)':'(max-width:760px)')+'{.home{'+Object.entries(vals).map(([k,v])=>'--op-'+k+':'+(k.endsWith('Scale')?v/100:/[XY]$/.test(k)?(v*100/(device==='desktop'?1440:390)).toFixed(6)+'vw':v+'px')).join(';')+'}}').join('\n');
    return [markup+'<script>'+read('site/homepage/opening.js')+'</script>',read('site/homepage/opening.css')+'\n'+read('site/homepage/tuning.css')+'\n'+tuning+'\n'+Object.entries(c.elementLayout??{}).map(([id,v])=>layoutCSS(openingElements[id],v)).join('')];
  }
  const sharedLayout=site=>{const gap=site.expandedContentGap??32;return `:root{--expanded-content-gap:${gap}px;--expanded-panel-offset:calc(clamp(-64px,-4.444444vw,-34px) + min(0px,var(--expanded-content-gap)))}.project-shelf .inline-details-inner>.project-page{padding-top:max(0px,var(--expanded-content-gap))!important}.project-shelf .inline-details.is-open{margin-top:var(--expanded-panel-offset)!important}`;};
  function page(title,styles,body,scripts='',head='') {return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${head}<style>${styles}</style></head><body>${body}${scripts?'<script>'+scripts+'</script>':''}</body></html>`;}
  function standalone(c,site=JSON.parse(read('site/site-config.json'))) {
    const href=options.links?.('/')??'/';const ret=`<a href="${href}#${esc(c.slug)}">← Return to projects</a>`;
    return page(c.title,css('detail')+css('gallery')+localCSS(c)+typography(site),`<main class="project" data-project="${esc(c.slug)}"${c.slug==='roses-of-the-rubble'&&!c.palette.custom?'':' data-generic-palette'} style="${palette(c)}"><div class="project-return top">${ret}</div>${card(c,null,true)}${editorial(c)}<div class="project-return">${ret}</div></main>`,component(site));
  }
  function home(m,{section='full',includeDrafts=false,selected=null,shareURL=null}={}) {
    const active=orderedProjects(m,{includeDrafts,selected});
    const [intro,introCSS]=section==='projects'||selected?['','']:opening(m.opening);
    const body=selected?shelf(m.projects.find(c=>c.slug===selected)):`<main class="home" id="home">${intro}${section==='opening'?'':read('site/homepage/work-heading.html')+active.map(shelf).join('')+read('site/homepage/footer.html')}</main>`;
    const image=shareURL&&esc(new URL(media('site/homepage/'+m.opening.poster),shareURL).href);
    const head=image?`<meta property="og:type" content="website"><meta property="og:title" content="${esc(m.site.title)}"><meta property="og:url" content="${esc(shareURL)}"><meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}">`:'';
    const html=page(m.site.title,css('home')+css('gallery')+active.map(c=>localCSS(c)).join('\n')+'\n'+introCSS+'\n'+sharedLayout(m.site)+typography(m.site),body,component(m.site)+'\n'+shelfJS(),head);
    if(options.studio && section==='full' && !selected) {
      return withBanner(html,active.filter(c=>c.status==='ready'),{preview:true,videoFirst:m.opening.bioPosition!=='above'});
    }
    return html;
  }
  function print(c) {
    const cover=c.pdf.coverImages;const meta=metadata(c).filter(row=>row.text).map(row=>(row.label?(row.bold!==false?`<strong>${esc(row.label)}:</strong> `:esc(row.label)+': '):'')+esc(row.text)).join('<br>');
    const coverMarkup=`<section class="project-page hero portfolio-cover cover-v10 ${cover.length===2?'two-photo':'one-photo'}" id="project-hero" aria-label="Project title card"><div class="cover-composition"><div class="cover-copy"><h1 class="poster-title">${esc(c.title)}</h1><p class="deck">${esc(c.description)}</p>${meta?`<p class="hero-line">${meta}</p>`:''}</div><div class="cover-images">${cover.map((a,i)=>`<img alt="Project cover photograph ${i+1}" src="${esc(projectURL(c,a))}">`).join('')}</div></div></section>`;
    const fit="document.fonts.ready.then(()=>{const el=document.querySelector('.cover-copy h1');let fs=parseFloat(getComputedStyle(el).fontSize);while(el.scrollWidth>el.clientWidth+1&&fs>32){el.style.fontSize=(fs-=1)+'px'}});";
    const flow=c.pdf.pagination==='flow';
    return page(c.title,(flow?css('detail'):'')+css('print')+localCSS(c,true)+(flow?css('print-flow'):''),`<main class="project" data-project="${esc(c.slug)}"${c.slug==='roses-of-the-rubble'?'':' data-generic-palette'}${flow?' data-print-flow':''} style="${palette(c)}">${coverMarkup}${editorial(c,true)}</main>`,fit);
  }
  return {home,standalone,print,card,shelf,editorial,component,opening};
}
function orderedProjects(m,{includeDrafts=false,selected=null}={}) {
  const bySlug = new Map(m.projects.map(c => [c.slug,c]));
  return m.site.projectOrder.map(slug => bySlug.get(slug)).filter(c =>
    (c.status==='ready' && (!c.hidden || c.slug===selected)) || (includeDrafts && c.status==='draft')
  );
}

function withBanner(html,projects,{preview=false,videoFirst=false,standalone=false,catalog=''}={}) {
  const script=preview
    ? '<script type="module">import {attachNavigation} from "/_exploration/navigation.mjs"; attachNavigation({previewOnly:true});</script>'
    : '<script type="module" src="/_exploration/banner.mjs"></script>';
  const head=catalog+'<link rel="stylesheet" href="/_exploration/banner.css"><link rel="stylesheet" href="/_exploration/contact.css">'+script;
  const rows=projects.map(c=>{
    const title=c.title.replace(/\s+/g,' ').trim();
    const href=(preview?portfolioURL:standalone?'/':'')+'#'+c.slug;
    return `<li><a href="${esc(href)}">${inlineText(title)}</a>
      <button class="project-copy" type="button" aria-label="Copy link to ${esc(title)}" title="Copy link">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.75 1.75M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.75-1.75"/>
          <path class="copy-check" d="m5 12 4 4 10-10"/>
        </svg>
      </button></li>`;
  }).join('');
  // Render the actions in the initial document, even while the reel and modules load.
  const banner=`<header class="name-banner${videoFirst?' over-video':''}" aria-label="Portfolio">
    <a class="name-home" href="/" aria-label="Zane Giordano, back to portfolio">
      <span class="name-line" aria-hidden="true"><span data-part="prefix"></span><span data-part="first">Zane</span><span data-part="last"> Giordano</span><span data-part="stop"></span></span></a>
    <div class="name-status" hidden><div class="meter" hidden><progress aria-label="Exploration progress"></progress><span class="hint"></span></div>
      <a class="invitation-link" hidden></a></div>
    <nav class="name-actions" aria-label="Portfolio">
      <button class="name-contact" type="button">Contact</button>
      ${rows?`<details class="project-picker"><summary>Projects</summary><ul class="project-links">${rows}</ul></details>`:''}
    </nav>
    <span class="name-reader" role="status"></span>
  </header>`;
  return html.replace('</head>',()=>head+'</head>').replace('<body>',()=>'<body>'+banner);
}

export function explorationCatalog(m) {
  const projects=orderedProjects(m);
  const catalog=Object.fromEntries(projects.map(p=>[p.slug,p.gallery.length]));
  return '<script type="application/json" id="exploration-catalog">'+JSON.stringify(catalog)+'</script>';
}
export function renderWebsite(source,m=model(source),options={}) {
  validateModel(m,source);
  const r=renderer(source,options),projects=orderedProjects(m),catalog=explorationCatalog(m);
  const home=r.home(m,{shareURL:portfolioURL});
  const out={'index.html':withBanner(home,projects,{catalog,videoFirst:m.opening.bioPosition!=='above'})};
  for(const c of projects)out[c.slug+'/index.html']=withBanner(r.standalone(c,m.site),projects,{catalog,standalone:true});
  return out;
}
