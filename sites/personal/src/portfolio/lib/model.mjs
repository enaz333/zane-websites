import {chapterNodes,validateEditorial,validateElementLayout,projectElements,openingElements} from './visual.mjs';
import {PDF_ENABLED} from './features.mjs';
// Editable data only. Templates, scripts, routes and credentials never come from Studio requests.
export const tuning = {
  desktop: { titleScale:[85,115,100], bodyScale:[85,115,100], titleY:[-40,40,0], subtitleY:[-40,40,0], roleY:[-30,30,0], awardY:[-30,30,0] },
  mobile: { titleScale:[85,115,100], bodyScale:[85,115,100], titleGap:[6,36,17], subtitleGap:[6,40,16], metaGap:[8,60,37], actionsGap:[12,60,30] },
};
const base = {};
for (const g of ['bio','title','body','credentials','philosophy','photo','phTitle','phIntro','steps','bridge']) for (const a of ['X','Y']) base[g+a]=[-70,70,0];
for (const g of ['bio','title','body','credentials','phTitle','phIntro','steps','photo','bridge']) base[g+'Scale']=[80,120,100];
Object.assign(base,{paragraphGap:[0,32,10],stepGap:[0,30,9],phGap:[-15,30,0]});
export const openingTuning = {desktop:base,mobile:Object.fromEntries(Object.entries(base).map(([k,v])=>[k,/[XY]$/.test(k)?[-30,30,0]:v]))};
export const editable = ['title','titleLines','description','role','award','metadata','gallery','cardTuning','highlights','highlightsEnabled','status','photography','palette','editorialEdits','elementLayout','photoPlacements','chapters','hidden'];
export function gallerySettings(c) {
  return {featured:c.gallery.map(i=>i.src),showCaptions:c.slug!=='photography',galleryEnabled:true,slideshowFit:c.slug==='photography'?'natural':'auto',...c.photography};
}
export const clone = x => structuredClone(x);
export const json = x => JSON.stringify(x,null,2)+'\n';
export const text = (s,n=3000) => { if(typeof s!=='string'||s.length>n) throw Error('Invalid text or text is too long.'); return s; };
export const assert = (ok,message) => { if(!ok) throw Error(message); };
export const safePath = p => typeof p==='string' && /^[a-zA-Z0-9_./-]+$/.test(p) && !p.split('/').some(x=>x==='..'||x==='.'||!x);
export const validSlug = s => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length<=57 && !['secret-page','calendar','studio','portfolio','portfolio-media','portfolio-version','admin','api','assets','shared','projects','index','site','pdf','hub','asset','opening-asset','photonotes','photo-notes','acl','coachella','club','buildfest','buildfest-gallery','thanks','cdn-cgi','login','logout','health','healthz','signup','oauth','callback'].includes(s);
export function metadata(c) { return c.metadata ?? ['role','award'].filter(k=>c[k]).map(k=>({label:k==='role'?'Role':'Award',text:c[k],bold:true,kind:k})); }
function bounded(values,ranges) {
  assert(values && typeof values==='object' && !Array.isArray(values),'Invalid layout settings.');
  for(const [k,v] of Object.entries(values)) assert(ranges[k] && Number.isFinite(v) && v>=ranges[k][0] && v<=ranges[k][1],`Invalid layout setting: ${k}`);
}
function devices(values,ranges) { for(const [d,v] of Object.entries(values??{})) { assert(ranges[d],'Invalid device.');bounded(v,ranges[d]); } }
export function assetExists(source,path) { assert(safePath(path) && source.assets[path],`Missing approved media: ${path}`); }
export function validateOpening(c,source) {
  text(c.title,150);assert(['above','below'].includes(c.bioPosition??'below'),'Invalid biography position.');
  assert(Array.isArray(c.paragraphs)&&c.paragraphs.length>=1&&c.paragraphs.length<=6,'Use 1–6 biography paragraphs.'); c.paragraphs.forEach(x=>text(x));
  assert(Array.isArray(c.credentials)&&c.credentials.length===2,'Use two credential columns.');
  for(const col of c.credentials) {
    assert(Array.isArray(col)&&col.length<=8,'Invalid credential groups.');
    for(const g of col) { text(g.heading,100);assert(Array.isArray(g.items)&&g.items.length<=30,'Too many credentials.');
      for(const i of g.items) { text(i.text,400);text(i.url??'',2000); if(i.url) { const u=new URL(i.url);assert(['https:','http:'].includes(u.protocol),'Links must use HTTP or HTTPS.'); } }
    }
  }
  const ph=c.philosophy;for(const k of ['title','intro','bridge','alt']) text(ph[k]);
  assert(Array.isArray(ph.steps)&&ph.steps.length===4,'Keep four philosophy principles.');for(const step of ph.steps) {text(step.label,60);text(step.text);}
  assert(typeof c.video==='string'&&c.video.endsWith('.mp4'),'The opening video must be an MP4.');
  assert(typeof c.poster==='string'&&/\.(jpg|jpeg|png|webp)$/.test(c.poster),'The video poster must be a supported image.');
  for(const p of [c.video,c.poster,ph.photo]) { assert(typeof p==='string'&&p.startsWith('assets/'),'Invalid opening asset.');assetExists(source,'site/homepage/'+p); }
  devices(c.tuning,openingTuning);validateElementLayout(c.elementLayout,openingElements);return c;
}
export function validateProject(c,source,preview=false) {
  assert(validSlug(c.slug)&&c.route==='/'+c.slug,'Invalid or reserved project route.');
  assert(['ready','draft','archived'].includes(c.status),'Invalid project visibility.');
  assert(c.hidden===undefined||typeof c.hidden==='boolean','Invalid project visibility.');
  const chapterSource=source.files[`projects/${c.slug}/content/editorial.html`]??'';
  const nodes=chapterNodes(chapterSource);
  if(nodes.length){
    const siblings=nodes[0].parent.children.filter(n=>n.tag!=='#text'||chapterSource.slice(n.start,n.end).trim());
    const first=siblings.indexOf(nodes[0]);
    assert(nodes.every((n,i)=>siblings[first+i]===n&&n.children.find(c=>c.tag==='summary')),'Chapter bodies must be adjacent disclosures with summaries.');
    assert(new Set(nodes.map(n=>n.attrs['data-chapter-id'])).size===nodes.length,'Duplicate chapter source ID.');
  }
  const ids=new Set(['gallery',...nodes.map(n=>n.attrs['data-chapter-id'])]);
  const chapters=c.chapters??[{id:'gallery',title:'Gallery'}];
  assert(Array.isArray(chapters)&&chapters.length===ids.size&&chapters.length<=40,'Include every registered chapter exactly once.');
  for(const ch of chapters){
    assert(ch && Object.keys(ch).every(k=>['id','title','subtitle','showSubtitle','visible'].includes(k))&&ids.delete(ch.id),'Unknown or duplicate chapter.');
    text(ch.title,200);assert(preview||ch.title.trim(),'Give each chapter a title.');text(ch.subtitle??'',500);
    assert(typeof(ch.showSubtitle??true)==='boolean'&&typeof(ch.visible??true)==='boolean'&&(ch.id!=='gallery'||ch.visible===undefined),'Invalid chapter visibility.');
  }
  text(c.title,150);assert(c.title.trim(),'A title is required.');for(const k of ['description','role','award']) if(k in c) text(c[k],1000);
  if(c.titleLines!=null) {assert(Array.isArray(c.titleLines)&&c.titleLines.length<=3,'Use up to three title lines.');c.titleLines.forEach(x=>text(x,150));}
  const rows=metadata(c);assert(Array.isArray(rows)&&rows.length<=8,'Use up to eight metadata lines.');
  for(const row of rows) { assert(row&&Object.keys(row).every(k=>['label','text','bold','kind'].includes(k)),'Invalid metadata.');text(row.label??'',80);text(row.text??'',1000);assert(typeof(row.bold??true)==='boolean'&&['role','award','custom'].includes(row.kind??'custom'),'Invalid metadata style.'); }
  // All projects share one bounded library and independent featured ordering.
  assert(Array.isArray(c.gallery)&&c.gallery.length<=(c.slug==='photography'?120:40),c.slug==='photography'?'Use up to 120 photographs.':'Use up to 40 gallery images.');
  if(c.photography!==undefined){
    assert(c.photography&&Object.keys(c.photography).every(k=>['featured','showCaptions','galleryEnabled','slideshowFit'].includes(k)),'Invalid photography settings.');
    const f=c.photography.featured;
    assert(Array.isArray(f)&&new Set(f).size===f.length&&f.every(x=>c.gallery.some(a=>a.src===x)),'Featured photographs must be unique members of the gallery.');
    assert(typeof c.photography.showCaptions==='boolean','Invalid caption visibility.');
    assert(typeof(c.photography.galleryEnabled??true)==='boolean','Invalid gallery visibility.');
    assert(['auto','cover','natural'].includes(c.photography.slideshowFit??'auto'),'Invalid slideshow fit.');
    assert(new Set(c.gallery.map(a=>a.src)).size===c.gallery.length,'Duplicate photographs are not allowed.');
    if(!preview&&c.status==='ready')assert(f.length>0,'Feature at least one photograph before saving or publishing.');
  }
  if(c.photoPlacements!==undefined){
    assert(c.photoPlacements&&typeof c.photoPlacements==='object'&&!Array.isArray(c.photoPlacements)&&Object.keys(c.photoPlacements).length<=240,'Invalid photo placements.');
    for(const [id,image]of Object.entries(c.photoPlacements))assert(/^(card|grid):/.test(id)&&c.gallery.some(i=>i.src===id.slice(5))&&image,'Unknown photo placement.');
  }
  for(const i of [...c.gallery,...Object.values(c.photoPlacements??{})]) {
    assert(i&&Object.keys(i).every(k=>['src','alt','caption','position','fit','mobileSrc','thumbSrc','name','width','height'].includes(k)),'Invalid gallery fields.');text(i.alt,1000);assert(i.alt.trim(),'Add alternative text for every image.');
    for(const k of ['src','mobileSrc','thumbSrc']) if(i[k]) {assert(i[k].startsWith('assets/web/'),'Use web derivatives in galleries.');assetExists(source,'projects/'+c.slug+'/'+i[k]);}
    assert(i.src,'Select a gallery image.');if('name' in i)text(i.name,255);if('width' in i||'height' in i)assert([i.width,i.height].every(n=>Number.isInteger(n)&&n>0&&n<=10000),'Invalid photograph dimensions.');if('caption' in i)text(i.caption,1000);
    assert(!i.position||/^(?:\d{1,3}% \d{1,3}%|center)$/.test(i.position),'Invalid crop position.');assert(['cover','contain'].includes(i.fit??'cover'),'Invalid image fit.');
  }
  assert(c.highlightsEnabled===undefined||typeof c.highlightsEnabled==='boolean','Invalid highlight visibility.');
  assert(Array.isArray(c.highlights)&&c.highlights.length<=8,'Use up to eight highlights.');
  for(const h of c.highlights) { assert(h&&(Object.keys(h).sort().join(',')==='text,title'||c.slug==='photography'&&Object.keys(h).sort().join(',')==='text,title,url'&&h.url==='https://zanegiordano.com/PhotoNotes'),'Invalid highlight.');text(h.title,600);text(h.text,600); }
  devices(c.cardTuning,tuning);validateEditorial(c,source);validateElementLayout(c.elementLayout,projectElements(c));
  assert(c.palette&&Object.keys(c.palette).every(k=>['start','accent','textShade','middle','end','mobileBase','custom'].includes(k)),'Invalid project palette.');
  for(const k of ['start','accent','textShade','middle','end','mobileBase'])if(k in c.palette||['accent','textShade','middle','mobileBase'].includes(k))assert(/^#[0-9a-fA-F]{6}$/.test(c.palette[k]),'Invalid project palette.');
  assert(typeof(c.palette.custom??false)==='boolean','Invalid project palette.');
  if(c.displayFont)assert(/^[A-Za-z0-9 ,"'_-]{1,150}$/.test(c.displayFont),'Invalid display font.');
  if(!preview&&c.status==='ready'){
    const hasDescription=c.description?.trim()||rows.some(row=>(row.kind??'custom')==='custom'&&!row.label?.trim()&&row.text?.trim());
    assert(hasDescription,`${c.slug}: add a subtitle or an unlabeled description in Additional text before publishing.`);
    assert(c.gallery.length,`${c.slug}: complete the gallery before publishing.`);
    if(c.highlightsEnabled)assert(c.highlights.length>=3&&c.highlights.every(h=>h.title.trim()&&h.text.trim()),`${c.slug}: complete 3–8 highlights or turn off “What makes it cool?” before publishing.`);
  }
  if(c.status==='ready') {
    if(PDF_ENABLED){
      assert(c.pdf?.include&&Array.isArray(c.pdf.coverImages)&&c.pdf.coverImages.length>=1&&c.pdf.coverImages.length<=2,`${c.slug}: prepare an individual PDF cover before approving a new project for publication.`);
      for(const p of [...c.pdf.coverImages,...Object.keys(c.pdf.assetOverrides??{}),...Object.values(c.pdf.assetOverrides??{})])assetExists(source,'projects/'+c.slug+'/'+p);
    }
    assert(source.files[`projects/${c.slug}/content/editorial.html`]||source.files[`projects/${c.slug}/content/blocks.json`],`${c.slug}: add the project story before publishing.`);
  }
}
export function model(source) {
  const site=JSON.parse(source.files['site/site-config.json']);
  const projects=Object.entries(source.files).filter(([p])=>/^projects\/[^/]+\/project\.json$/.test(p)).map(([,v])=>JSON.parse(v));
  const opening=JSON.parse(source.files['site/homepage/opening.json']);
  const ordered=site.projectOrder.map(slug=>projects.find(c=>c.slug===slug));
  return {site,projects:ordered.every(Boolean)&&ordered.length===projects.length?ordered:projects,opening};
}
export const approvedType={mode:'allo',roundness:0,letterSpacing:1.4,wordSpacing:1.5,weight:700};
export const originalType={...approvedType,mode:'original'};
export function validateType(t) {
  assert(t && ['original','body','allo'].includes(t.mode) && Object.keys(t).every(k=>Object.hasOwn(approvedType,k)),'Invalid typography settings.');
  for(const [key,min,max,scale] of [['roundness',0,100,1],['letterSpacing',-8,10,10],['wordSpacing',-10,40,2],['weight',100,900,1]]){
    const n=t[key];
    assert(Number.isFinite(n)&&n>=min&&n<=max&&Number.isInteger(n*scale),'Invalid typography setting: '+key);
  }
  return t;
}
export function validateModel(m,source,preview=false) {
  assert(Array.isArray(m.site.projectOrder)&&new Set(m.site.projectOrder).size===m.projects.length&&m.site.projectOrder.length===m.projects.length&&m.projects.every(p=>m.site.projectOrder.includes(p.slug)),'Invalid project order.');
  if(Object.hasOwn(m.site,'typography'))validateType(m.site.typography);
  const gap=m.site.expandedContentGap??32;assert(Number.isFinite(gap)&&gap>=-240&&gap<=240,'Expanded content gap must be -240–240px.');
  validateOpening(m.opening,source);for(const c of m.projects) validateProject(c,source,preview);return m;
}
export function merge(source,data,preview=false) {
  const m=model(source);assert(Array.isArray(data.projects)&&data.projects.length===m.projects.length&&new Set(data.projects.map(p=>p.slug)).size===m.projects.length,'Invalid project list.');
  m.projects=m.projects.map(original=>{const p=data.projects.find(c=>c.slug===original.slug);assert(p,'Missing project.');const c=clone(original);for(const k of editable)if(k in p)c[k]=clone(p[k]);else if(['editorialEdits','elementLayout','photoPlacements','highlightsEnabled'].includes(k))delete c[k];return c;});
  if(data.layout?.typography!==undefined){
    const t=clone(validateType(data.layout.typography));
    if(m.site.typography||t.mode!=='original')m.site.typography=t;
  }
  m.site.projectOrder=clone(data.order);if(data.layout)m.site.expandedContentGap=data.layout.expandedContentGap; if(data.opening)m.opening=clone(data.opening);
  return validateModel(m,source,preview);
}
export function changedFiles(m,source) {
  const entries={'site/site-config.json':json(m.site),'site/homepage/opening.json':json(m.opening)};
  for(const c of m.projects)entries[`projects/${c.slug}/project.json`]=json(c);
  return Object.fromEntries(Object.entries(entries).filter(([p,v])=>v!==source.files[p]));
}
