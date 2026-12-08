// Canonical HTML owns structure and identity. Browser edits can only supply escaped
// text, approved photo references and bounded layout data against these source slots.
import {alignmentKeyframes,alignmentProperties,validateVisual} from './alignment.mjs';
import {inlineText} from './text.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode=s=>s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|rdquo|ldquo|mdash|ndash);/gi,(_,x)=>x[0]==='#'?String.fromCodePoint(parseInt(x.slice(x[1]==='x'?2:1),x[1]==='x'?16:10)):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',mdash:'—',ndash:'–'}[x]??_));
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],decode(m[2])]));
const voids=new Set(['img','br','hr','source','meta','link','input','wbr']);
function nodes(html){
 const root={tag:'root',children:[],start:0,end:html.length},stack=[root];
 const re=/<!--[\s\S]*?-->|<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>|<\/?[a-z][a-z0-9-]*(?:"[^"]*"|'[^']*'|[^'">])*>/gi;let end=0;
 for(const m of html.matchAll(re)){
  const parent=stack.at(-1);if(m.index>end)parent.children.push({tag:'#text',start:end,end:m.index});
  const raw=m[0],tag=raw.match(/^<\/?([\w-]+)/)?.[1].toLowerCase();
  if(raw.startsWith('</')){const index=stack.findLastIndex(n=>n.tag===tag);if(index>0){stack[index].close=m.index;stack[index].end=m.index+raw.length;stack.length=index;}}
  else if(tag){const n={tag,start:m.index,open:m.index+raw.length,end:m.index+raw.length,close:m.index+raw.length,attrs:attrs(raw),children:[],parent};parent.children.push(n);if(!voids.has(tag)&&!['script','style'].includes(tag))stack.push(n);}
  end=m.index+raw.length;
 }
 if(end<html.length)stack.at(-1).children.push({tag:'#text',start:end,end:html.length});return root;
}
// Return only explicitly registered story disclosures, retaining nested transcripts verbatim.
export function chapterNodes(html) {
 const chapters=[];
 function visit(node) {
  if(node.tag==='details' && node.attrs['data-chapter-id']) chapters.push(node);
  else node.children?.forEach(visit);
 }
 if(html.includes('data-chapter-id=')) visit(nodes(html));
 return chapters;
}
const formatting=n=>n.tag==='#text'||n.tag==='br'||['strong','em','b','i'].includes(n.tag)&&!Object.keys(n.attrs).length&&n.children.every(formatting);
const markdown=s=>decode(s.replace(/<(strong|b)>/g,'**').replace(/<\/(strong|b)>/g,'**').replace(/<(em|i)>/g,'*').replace(/<\/(em|i)>/g,'*').replace(/<br\s*\/?>/g,'\n'));
function alignmentRole(node,html,image){
 if(image)return 'photograph';
 if(['figure','li'].includes(node.tag)||node.tag==='div'&&node.attrs['data-studio-align']==='group'){
  if(/<(?:video|iframe|cicada-tree-map)\b/i.test(html.slice(node.open,node.close)))return null;
  return 'group';
 }
 if(node.tag==='figcaption')return 'caption';
 if(['h1','h2','h3','h4','p','span'].includes(node.tag))return 'text';
 if((node.tag==='a'||node.tag==='div')&&node.children.every(formatting)&&markdown(html.slice(node.open,node.close)).trim())return 'text';
 return null;
}
export function editorialRegistry(html=''){
 const entries={},tree=nodes(html);
 function walk(n,parent){
  const key=n.attrs?.['data-studio-key'];if(key){
   if(!/^v-[a-z0-9-]{1,60}$/.test(key)||entries[key])throw Error('Invalid or duplicate editorial identity.');
   const image=n.tag==='img'&&/^assets\/web\/.+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(n.attrs.src??'');
   entries[key]={kind:image?'image':'group',alignmentRole:alignmentRole(n,html,image),base:html.slice(n.start,n.open),node:n,parent,src:image?n.attrs.src:undefined};
   let run=[],slot=0;
   function flush(){if(!run.length)return;const start=run[0].start,end=run.at(-1).end,raw=html.slice(start,end);if(markdown(raw).trim()){const id=key+'-t'+slot++;entries[id]={kind:'text',base:html.slice(n.start,n.end)+'\n@'+id,raw,text:markdown(raw),start,end,owner:key};}run=[];}
   for(const child of n.children){if(formatting(child))run.push(child);else flush();}flush();
  }
  for(const child of n.children??[])walk(child,n);
 }walk(tree,null);return entries;
}
export function publicRegistry(html){return Object.fromEntries(Object.entries(editorialRegistry(html)).map(([id,{node,parent,start,end,raw,...v}])=>[id,v]));}
const check=(v,msg)=>{if(!v)throw Error(msg);};
export function validateLayout(value){
 check(value&&typeof value==='object'&&!Array.isArray(value),'Invalid element layout.');
 for(const [device,values]of Object.entries(value)){
  check(['desktop','mobile'].includes(device)&&values&&typeof values==='object'&&!Array.isArray(values),'Invalid layout device.');
  for(const [key,n]of Object.entries(values)){if(key==='visual'){check(validateVisual(n),'Invalid visual alignment.');continue}const r={x:[-10,10],y:[-48,48],scale:[85,115]}[key];check(r&&Number.isFinite(n)&&n>=r[0]&&n<=r[1],'Invalid element alignment.');}
 }
}
export function validateEditorial(c,source){
 if(c.editorialEdits===undefined)return;
 const edits=c.editorialEdits;check(edits&&typeof edits==='object'&&!Array.isArray(edits)&&Object.keys(edits).length<=800,'Invalid editorial edits.');
 const registry=editorialRegistry(source.files[`projects/${c.slug}/content/editorial.html`]);
 for(const [id,v]of Object.entries(edits)){
  const entry=registry[id];check(Object.hasOwn(registry,id)&&entry&&v&&Object.keys(v).every(k=>['base','text','image','layout'].includes(k))&&v.base===entry.base,'Editorial source changed or unknown element.');
  if('text'in v)check(entry.kind==='text'&&typeof v.text==='string'&&v.text.length<=6000,'Invalid editorial text.');
  if('image'in v){const image=v.image;check(entry.kind==='image'&&image&&Object.keys(image).every(k=>['src','alt','caption'].includes(k))&&typeof image.alt==='string'&&image.alt.trim()&&image.alt.length<=1000&&typeof image.caption==='string'&&image.caption.length<=1000,'Invalid editorial photograph.');check(/^assets\/web\/.+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(image.src??'')&&source.assets[`projects/${c.slug}/${image.src}`],'Select an approved project photograph.');}
  if('layout'in v){check(entry.kind!=='text','Align the containing element.');validateLayout(v.layout);if(Object.values(v.layout).some(d=>d.visual))check(entry.alignmentRole,'Select a content element for alignment.');}
 }
}
// A historical empty device entry also emitted all four legacy declarations.
export function layoutDeclarations(v){
 const {visual,...legacy}=v;
 let css='';
 if(!visual || Object.keys(legacy).length){
  const x=v.x??0;
  css=`margin-inline-start:${x}%!important;max-inline-size:${100-Math.abs(x)}%!important;margin-block-start:${v.y??0}px!important;zoom:${(v.scale??100)/100};`;
 }
 if(visual)for(const [key,value] of Object.entries(alignmentProperties(visual)))css+=key+':'+value+';';
 return css;
}
export function layoutCSS(selector,layout){
 const entries=Object.entries(layout??{});
 return (entries.some(([,v])=>v.visual)?alignmentKeyframes:'')+entries.map(([d,v])=>`@media ${d==='desktop'?'(min-width:761px)':'(max-width:760px)'}{${selector}{${layoutDeclarations(v)}}}`).join('');
}
export const cardElements={'card-title':'.title,.mobile-title','card-subtitle':'.deck','card-photo':'.gallery','card-meta':'.meta','card-highlights':'.insight-list'};
export function projectElements(c){
 const elements={...cardElements,...Object.fromEntries(c.gallery.map(i=>['grid:'+i.src,`[data-photo-placement="${i.src}"]`]))};
 const rows=c.metadata??['role','award'].filter(k=>c[k]).map(k=>({kind:k}));
 rows.forEach((_,i)=>{elements['card-meta-'+i]=`.meta-line[data-meta-index="${i}"]`;for(const key of ['label','text'])elements[`card-meta-${i}-${key}`]=`.meta-line[data-meta-index="${i}"] .meta-${key}`;});
 c.highlights.forEach((_,i)=>{for(const key of ['title','text'])elements[`card-highlight-${i}-${key}`]=`.insight-list>li:nth-child(${i+1}) .insight-${key}`;});return elements;
}
export const openingElements={'opening-title':'.bio-copy h2','opening-body':'.bio-copy','opening-credentials':'.bio-credentials','opening-photo':'.philosophy-photo','opening-heading':'.philosophy-copy h2','opening-intro':'.philosophy-origin','opening-steps':'.philosophy-steps','opening-bridge':'.philosophy-bridge'};
export function validateElementLayout(value,elements){if(value===undefined)return;check(value&&typeof value==='object'&&!Array.isArray(value),'Invalid element layouts.');for(const [id,layout]of Object.entries(value)){check(Object.hasOwn(elements,id),'Unknown layout element.');validateLayout(layout);}}
export function applyEditorial(html,c,preview=false){
 const registry=editorialRegistry(html),patches=[],styles=[];
 for(const [id,entry]of Object.entries(registry)){
  const edit=c.editorialEdits?.[id];if(edit&&edit.base!==entry.base)throw Error('Editorial source changed. Reload canonical source.');
  if(entry.kind==='text'){
   let content=edit&&'text'in edit?inlineText(edit.text):entry.raw;
   if(preview)content=`<span data-visual-text="${id}" data-visual-project="${c.slug}" style="display:inline">${content}</span>`;
   if(preview||edit&&'text'in edit)patches.push([entry.start,entry.end,content]);
  }
  if(edit?.image){
   const {node}=entry,image=edit.image;
   let tag=html.slice(node.start,node.open).replace(/\s(?:src|alt|srcset|width|height)="[^"]*"/g,'').replace(/\/?>$/,` src="${escape(image.src)}" alt="${escape(image.alt)}">`);
   patches.push([node.start,node.open,tag]);
   // Follow only this placement's ancestors. Responsive sources and viewer links
   // must describe the replacement rather than the old photograph.
   let ancestor=node.parent,figure;
   while(ancestor&&ancestor.tag!=='root'){
    if(ancestor.tag==='picture')for(const child of ancestor.children)if(child.tag==='source')patches.push([child.start,child.end,'']);
    if(ancestor.tag==='a'&&(/\bdata-photo-open\b/.test(html.slice(ancestor.start,ancestor.open))||/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(ancestor.attrs.href??''))){
     const link=html.slice(ancestor.start,ancestor.open).replace(/\s(?:href|data-caption|aria-label)="[^"]*"/g,'').replace(/>$/,` href="${escape(image.src)}" data-caption="${escape(image.caption)}" aria-label="Enlarge photograph: ${escape(image.alt)}">`);
     patches.push([ancestor.start,ancestor.open,link]);
    }
    if(ancestor.tag==='figure'){figure=ancestor;break;}ancestor=ancestor.parent;
   }
   const caption=figure?.children.find(n=>n.tag==='figcaption');
   if(caption){const content=inlineText(image.caption);patches.push([caption.open,caption.close,preview?`<span data-visual-photo-caption="${id}" data-visual-project="${c.slug}">${content}</span>`:content,1]);}

  }
  if(edit?.layout)styles.push(layoutCSS(`[data-visual-project="${c.slug}"][data-studio-key="${id}"]`,edit.layout));
 }
 // Parent caption replacement supersedes child text runs.
 const unique=[...new Map(patches.sort((a,b)=>(a[3]??0)-(b[3]??0)).map(p=>[p[0]+':'+p[1],p])).values()];
 const ordered=unique.filter((p,i)=>!unique.some((q,j)=>i!==j&&q[0]<=p[0]&&q[1]>=p[1]&&(q[0]<p[0]||q[1]>p[1]))).sort((a,b)=>b[0]-a[0]);
 for(const [start,end,value]of ordered)html=html.slice(0,start)+value+html.slice(end);
 return html.replace(/data-studio-key="/g,`data-visual-project="${c.slug}" data-studio-key="`)+(styles.length?`<style>${styles.join('')}</style>`:'');
}
