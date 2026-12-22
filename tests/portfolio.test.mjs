import {editorSource} from './portfolio-editor.fixture.mjs';
import {PDF_ENABLED} from '../sites/personal/src/portfolio/lib/features.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {loadLocal,portfolioRoot} from '../scripts/build_portfolio.mjs';
import {model,merge,validateModel,gallerySettings} from '../sites/personal/src/portfolio/lib/model.mjs';
import {renderer,renderWebsite} from '../sites/personal/src/portfolio/lib/render.mjs';
import {studioHandler,context} from '../workers/portfolio-studio.mjs';
import {rangedObject,sanitizeJPEG,publicObject} from '../workers/portfolio-storage.mjs';
import personal from '../workers/personal.mjs';
import {validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';
import {inspectMP4} from '../sites/personal/src/portfolio/lib/video.mjs';

import {MemoryBucket} from './portfolio-bucket.fixture.mjs';
const origin='https://zanegiordano.com';
const req=(p,data,headers={})=>new Request(origin+'/studio'+p,data===undefined?{headers}:{method:'POST',headers:{Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'application/json',...headers},body:JSON.stringify(data)});
const handler=studioHandler(async()=> 'synthetic-owner');
async function fixture() {const source=await editorSource();source.commit='a'.repeat(40);const bucket=new MemoryBucket();return {PORTFOLIO_DATA:bucket,PORTFOLIO_FIXTURE_SOURCE:source,PORTFOLIO_FIXTURE_HISTORY:{[source.commit]:structuredClone(source)}};}
async function getState(env) {const r=await handler(req('/api/state'),env);assert.equal(r.status,200);return r.json();}
const payload=s=>({revision:s.revision,order:s.order,projects:s.projects,opening:s.opening,layout:s.layout});

test('Cicada process loop is physically silent while concert footage retains browser-compatible audio',async()=>{
  const media=path.join(portfolioRoot,'projects/cicadas/assets/web/story');
  const loop=inspectMP4(await readFile(path.join(media,'placement-loop.mp4')));
  const concert=inspectMP4(await readFile(path.join(media,'concert.mp4')));
  assert.equal(loop.audio,null);assert.equal(loop.width/loop.height,3/4);
  assert.equal(concert.audio,'mp4a.40.2');assert.equal(concert.width/concert.height,16/9);
});

test('shared renderer generates all nine project pages and excludes private inputs and editor controls',async()=>{
  const source=await loadLocal(),m=model(source),pages=renderWebsite(source);assert.deepEqual(Object.keys(pages).sort(),['index.html',...m.projects.filter(p=>p.status==='ready'&&!p.hidden).map(p=>p.slug+'/index.html')].sort());
  for(const html of Object.values(pages)){assert.ok(!html.includes('assets/originals'));assert.ok(!html.includes('X-Portfolio-Studio'));}
  const c=m.projects.find(c=>c.slug==='cicadas');c.chapters.forEach(ch=>delete ch.visible);assert.match(renderer(source).standalone(c),/archive-url="\/portfolio-media\//);
  if(PDF_ENABLED)assert.doesNotMatch(renderer(source).print(c),/<cicada-tree-map/);
  assert.match(renderer(source,{offline:true}).standalone(c),/requires an HTTP server with byte-range support/);
});
test('homepage link previews use the opening video poster without changing project or Studio previews',async()=>{
  const source=await loadLocal(),m=model(source),pages=renderWebsite(source,m);
  const html=pages['index.html'],head=html.slice(0,html.indexOf('</head>'));
  const poster=html.match(/<video\b[^>]*class="opening-video"[^>]*poster="([^"]+)"/)?.[1];
  assert.ok(poster,'Opening video still is present');
  const expected=new URL(poster,origin).href;
  assert.equal(head.match(/<meta property="og:image" content="([^"]+)">/)?.[1],expected);
  assert.equal(head.match(/<meta name="twitter:image" content="([^"]+)">/)?.[1],expected);
  for(const [path,html] of Object.entries(pages))if(path!=='index.html')assert.doesNotMatch(html,/<meta property="og:image"/);
  assert.doesNotMatch(renderer(source).home(m),/<meta property="og:image"/);
});
test('owner guard covers interface, HTML, media, recovery, PDF and every API before storage',async()=>{
  const guarded=studioHandler(async()=>null);
  for(const p of ['/video.mjs','/api/storage','/api/storage/cleanup','/api/import-video','/api/import-video-poster','','/','/api/state','/api/save','/api/import','/api/deploy','/media/projects/roses-of-the-rubble/assets/web/hero.jpg','/recovery/'+('a'.repeat(36))+'.json','/view/cicadas','/pdf/cicadas'])assert.equal((await guarded(req(p),{})).status,403);
  assert.equal((await personal.fetch(new Request(origin+'/studio/api/state'),{PORTFOLIO_STUDIO_ENABLED:'true'})).status,403);
  assert.equal((await personal.fetch(new Request(origin+'/__studio/index.html'),{})).status,404);
  for(const p of ['/%5f%5fstudio/index.html','/__studio%2findex.html','/%255f%255fstudio/index.html','/public%2f..%2f__studio/index.html'])assert.equal((await personal.fetch(new Request(origin+p),{ASSETS:{fetch(){throw Error('Private asset bypass.');}}})).status,404);
});
test('pinned Studio media and fresh uploads avoid GitHub, draft reads and upload listings',async()=>{
  const bucket=new MemoryBucket(),env={PORTFOLIO_DATA:bucket},commit='a'.repeat(40);
  const photo='projects/cicadas/assets/web/website-1.jpg',sha256='b'.repeat(64);
  const path=`projects/cicadas/assets/web/import-${sha256}.jpg`,key=`draft-media/cicadas/${sha256}.jpg`;
  await bucket.put('source-cache/'+commit+'.json',JSON.stringify({commit,schemaVersion:2,assets:{[photo]:{key:'fixture/photo',type:'image/jpeg'}}}));
  await bucket.put('fixture/photo','fixture');
  await bucket.put(key,'upload',{customMetadata:{path,sha256,type:'image/jpeg'}});
  const get=bucket.get.bind(bucket);
  bucket.get=async(k,options)=>{assert.notEqual(k,'drafts/current.json');return get(k,options)};
  bucket.list=async()=>assert.fail('One media read must never list the upload inventory');
  const media=(p,headers)=>handler(req('/media/'+p+'?commit='+commit,undefined,headers),env);
  const pinned=await media(photo);
  assert.equal(pinned.status,200);assert.equal(await pinned.text(),'fixture');
  assert.equal(pinned.headers.get('Cache-Control'),'private, no-store');
  const range=await media(path,{Range:'bytes=1-3'});
  assert.equal(range.status,206);assert.equal(await range.text(),'plo');
  assert.equal((await media('private/originals/'+sha256)).status,404);
  assert.equal((await media('constructor')).status,404);
  await bucket.put(key,'wrong',{customMetadata:{path:'other',sha256,type:'image/jpeg'}});
  assert.equal((await media(path)).status,404);
  await bucket.put(key,'wrong',{customMetadata:{path,sha256,type:'text/html'}});
  assert.equal((await media(path)).status,400);
});

test('Save is durable, private and independent of publication; stale browser saves cannot win',async()=>{
  const env=await fixture(),s=await getState(env),data=payload(s);data.projects[0].description='A synthetic saved description.';
  const r=await handler(req('/api/save',data),env);assert.equal(r.status,200);const saved=await r.json();assert.notEqual(saved.revision,s.revision);
  assert.equal((await getState(env)).projects[0].description,data.projects[0].description);
  assert.equal((await handler(req('/api/save',data),env)).status,409);
  assert.ok(env.PORTFOLIO_DATA.objects.has('drafts/current.json'));assert.equal([...env.PORTFOLIO_DATA.objects.keys()].filter(p=>p.startsWith('drafts/history/')).length,0);
  assert.ok(!env.PORTFOLIO_DATA.objects.has('deployments/latest.json'));
});
test('external GitHub edits are displayed, block stale drafts and reconcile distinct fields',async()=>{
  const env=await fixture(),s=await getState(env),data=payload(s);data.projects[0].description='Private owner draft.';assert.equal((await handler(req('/api/save',data),env)).status,200);
  const source=env.PORTFOLIO_FIXTURE_SOURCE=structuredClone(env.PORTFOLIO_FIXTURE_SOURCE);source.revision='new-source';source.commit='b'.repeat(40);
  const key='projects/'+data.projects[0].slug+'/project.json',c=JSON.parse(source.files[key]);c.title='External GitHub title';source.files[key]=JSON.stringify(c);
  const current=await getState(env);assert.equal(current.conflict,true);assert.equal(current.projects[0].title,c.title);assert.notEqual(current.projects[0].description,'Private owner draft.');
  assert.equal((await handler(req('/api/save',payload(current)),env)).status,409);
  const reconcile=await handler(req('/api/reconcile',{revision:current.revision}),env);assert.equal(reconcile.status,200,await reconcile.clone().text());const merged=await reconcile.json();assert.equal(merged.projects[0].title,c.title);assert.equal(merged.projects[0].description,'Private owner draft.');
});
test('same-field conflicts preserve both versions and provide recovery rather than overwriting',async()=>{
  const env=await fixture(),s=await getState(env),data=payload(s);data.projects[0].description='Owner copy';await handler(req('/api/save',data),env);
  const source=env.PORTFOLIO_FIXTURE_SOURCE=structuredClone(env.PORTFOLIO_FIXTURE_SOURCE);source.revision='external';const key='projects/'+data.projects[0].slug+'/project.json',c=JSON.parse(source.files[key]);c.description='External copy';source.files[key]=JSON.stringify(c);
  const state=await getState(env),r=await handler(req('/api/reconcile',{revision:state.revision}),env);assert.equal(r.status,409);assert.match((await r.json()).error,/description/);
  const history=await (await handler(req('/api/history'),env)).json();assert.equal(history.drafts.length,1);assert.equal((await handler(req('/recovery/'+history.drafts[0].id+'.json'),env)).status,200);
});
test('CSRF, private-path media and invalid rendering data are rejected',async()=>{
  const env=await fixture(),s=await getState(env);
  assert.equal((await handler(req('/api/save',payload(s),{Origin:'https://evil.invalid'}),env)).status,403);
  assert.equal((await handler(req('/media/projects/cicadas/assets/originals/private.jpg'),env)).status,404);
  const data=payload(s);data.projects[0].gallery[0].src='../../private/secret.jpg';assert.equal((await handler(req('/api/save',data),env)).status,400);
  assert.throws(()=>sanitizeJPEG(new TextEncoder().encode('<svg onload="alert(1)"></svg>')),/JPEG/);
});
test('range serving preserves exact bytes, HEAD, suffix ranges and rejects malformed ranges',async()=>{
  const bucket=new MemoryBucket(),bytes=Uint8Array.from({length:200},(_,i)=>i);await bucket.put('map',bytes);
  const read=async(range,method='GET')=>rangedObject(new Request(origin,{method,headers:range?{Range:range}:{}}),bucket,'map','application/octet-stream');
  const r=await read('bytes=0-126');assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 0-126/200');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes.slice(0,127));
  const suffix=await read('bytes=-5');assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()),bytes.slice(-5));
  assert.equal((await read('bytes=300-400')).status,416);assert.equal((await read('bytes=1-3,5-8')).status,416);assert.equal((await read('bytes=-0')).status,416);
  const head=await read(null,'HEAD');assert.equal(head.headers.get('Content-Length'),'200');assert.equal((await head.arrayBuffer()).byteLength,0);
});
test('public cache avoids repeated R2 reads without mixing ranges, tracking parameters or private requests',async()=>{
  const bucket=new MemoryBucket(),bytes=Uint8Array.from({length:200},(_,i)=>i);await bucket.put('map',bytes);
  let reads=0;const get=bucket.get.bind(bucket);bucket.get=async(...args)=>{reads++;return get(...args);};
  const entries=new Map(),cache={match:async key=>entries.get(key.url)?.clone(),put:async(key,response)=>{assert.equal(response.status,200);entries.set(key.url,response);}};
  const media={key:'map',type:'application/octet-stream'},url=origin+'/portfolio-media/synthetic.pmtiles';
  const read=(headers={},method='GET',query='')=>publicObject(new Request(url+query,{method,headers}),bucket,media,null,cache);
  const first=await read({Range:'bytes=0-9'});assert.equal(first.status,206);assert.deepEqual(new Uint8Array(await first.arrayBuffer()),bytes.slice(0,10));
  const second=await read({Range:'bytes=0-9'},'GET','?tracking=other');assert.equal(second.headers.get('Content-Range'),'bytes 0-9/200');assert.equal(second.headers.has('X-Portfolio-Content-Range'),false);assert.deepEqual(new Uint8Array(await second.arrayBuffer()),bytes.slice(0,10));assert.equal(reads,1);
  const next=await read({Range:'bytes=10-19'});assert.deepEqual(new Uint8Array(await next.arrayBuffer()),bytes.slice(10,20));assert.equal(reads,2);
  assert.equal((await read({Range:'bytes=0-9','If-None-Match':'"1"'})).status,304);assert.equal(reads,2);
  const head=await read({Range:'bytes=0-9'},'HEAD');assert.equal(head.status,206);assert.equal((await head.arrayBuffer()).byteLength,0);assert.equal(reads,2);
  const changed=await read({Range:'bytes=0-9','If-Range':'"stale"'});assert.equal(changed.status,200);assert.deepEqual(new Uint8Array(await changed.arrayBuffer()),bytes);assert.equal(reads,3);
  assert.equal((await read({Range:'bytes=300-400'})).status,416);assert.equal(entries.size,2);
  const privateResponse=await rangedObject(new Request(url),bucket,'map',media.type,true);assert.equal(privateResponse.headers.get('Cache-Control'),'private, no-store');assert.equal(entries.size,2);
  const brokenCache={match:async()=>{throw Error('unavailable');},put:async()=>{throw Error('unavailable');}};
  assert.equal((await publicObject(new Request(url),bucket,media,null,brokenCache)).status,200);
});
test('reimporting an image reuses private original and project derivative without rewriting either object',async()=>{
  const env=await fixture(),s=await getState(env),slug=s.projects[0].slug;
  const photo=await readFile(path.join(portfolioRoot,'projects/'+slug+'/'+s.projects[0].gallery[0].src));
  const upload=()=>{const form=new FormData();form.set('revision',s.revision);form.set('slug',slug);form.set('original',new Blob([photo]),'original.jpg');form.set('web',new Blob([photo]),'web.jpg');return handler(new Request(origin+'/studio/api/import',{method:'POST',headers:{Origin:origin,'X-Portfolio-Studio':'1'},body:form}),env);};
  const first=await upload();assert.equal(first.status,200,await first.clone().text());const result=await first.json(),writes=env.PORTFOLIO_DATA.sequence;
  const imported=[...env.PORTFOLIO_DATA.objects.values()].filter(o=>/^(private\/originals|draft-media)\//.test(o.key)).map(o=>[o.key,o.etag]);assert.equal(imported.length,2);const second=await upload();assert.equal(second.status,200,await second.clone().text());assert.equal((await second.json()).src,result.src);assert.deepEqual([...env.PORTFOLIO_DATA.objects.values()].filter(o=>/^(private\/originals|draft-media)\//.test(o.key)).map(o=>[o.key,o.etag]),imported);
  assert.equal([...env.PORTFOLIO_DATA.objects.keys()].filter(k=>k.startsWith('private/originals/')).length,1);
  assert.equal((await handler(req('/media/private/originals/example'),env)).status,404);
});
test('public media cannot reference private drafts, recovery, originals or PDFs',()=>{
  for(const key of ['drafts/current.json','drafts/history/example.json','private/originals/example.jpg','pdf/latest/roses-of-the-rubble.pdf'])assert.throws(()=>validateCloudMedia('projects/cicadas/assets/web/import-'+('a'.repeat(64))+'.jpg',{key,sha256:'a'.repeat(64),size:100,type:'image/jpeg'}),/namespace/);
});
test('publishing constructs a review branch from validated fields and leaves private drafts out of GitHub',async()=>{
  const env=await fixture(),s=await getState(env),data=payload(s);data.projects[0].description='A public, reviewed source update.';
  data.projects[0].untrustedScript='do not commit this field';await handler(req('/api/save',data),env);
  const saved=await getState(env);await handler(req('/api/new',{revision:saved.revision,slug:'private-unpublished'}),env);
  const withDraft=await getState(env);withDraft.projects.find(p=>p.slug==='private-unpublished').description='Private unpublished material';await handler(req('/api/save',payload(withDraft)),env);
  const current=await getState(env),calls=[],originalFetch=globalThis.fetch;env.PORTFOLIO_GITHUB_TOKEN='synthetic-test-token';
  globalThis.fetch=async(url,options)=>{
    calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});
    if(url.endsWith('/git/commits/'+('a'.repeat(40))))return Response.json({tree:{sha:'b'.repeat(40)}});
    if(url.endsWith('/git/trees'))return Response.json({sha:'c'.repeat(40)});
    if(url.endsWith('/git/commits'))return Response.json({sha:'d'.repeat(40)});
    if(url.endsWith('/git/refs'))return Response.json({});
    if(url.endsWith('/pulls'))return Response.json({number:123,html_url:'https://github.com/enaz333/zane-websites/pull/123'});
    if(url.endsWith('/pulls/123'))return Response.json({state:'open',merged:false});
    if(url.includes('/actions/workflows/'))return Response.json({workflow_runs:[]});
    throw Error('Unexpected publishing operation.');
  };
  try {const r=await handler(req('/api/deploy',{revision:current.revision}),env);assert.equal(r.status,200,await r.clone().text());
    const tree=calls.find(c=>c.url.endsWith('/git/trees')).body.tree;assert.ok(tree.every(x=>x.path.startsWith('sites/personal/src/portfolio/')));
    assert.ok(tree.some(x=>x.content.includes('A public, reviewed source update.')));assert.ok(!JSON.stringify(tree).includes('Private unpublished material'));assert.ok(!JSON.stringify(tree).includes('untrustedScript'));assert.ok(!JSON.stringify(tree).includes('private-unpublished'));
    assert.ok(calls.some(c=>c.url.endsWith('/git/refs')&&c.body.ref.startsWith('refs/heads/codex/portfolio-')));assert.ok(!calls.some(c=>/\/merge|\/dispatches|refs\/heads\/main$/.test(c.url)));
    const count=calls.length;assert.equal((await handler(req('/api/deploy',{revision:current.revision}),env)).status,200);assert(calls.slice(count).every(c=>c.method==='GET'),'Reusing an active request must not repeat GitHub mutations');
  }finally{globalThis.fetch=originalFetch;}
});
test('new project remains a private draft and survives later saves',async()=>{
  const env=await fixture(),s=await getState(env);const created=await handler(req('/api/new',{revision:s.revision,slug:'synthetic-example'}),env);assert.equal(created.status,200,await created.clone().text());const state=await created.json();assert.equal(state.projects.at(-1).status,'draft');
  const save=await handler(req('/api/save',payload(state)),env);assert.equal(save.status,200,await save.clone().text());const c=await context(env);assert.ok(c.source.files['projects/synthetic-example/content/editorial.html']);
});
test('downloaded project HTML includes unsaved state and never saves, commits or deploys',async()=>{
  const env=await fixture(),s=await getState(env),source=env.PORTFOLIO_FIXTURE_SOURCE,data=payload(s);data.projects[0].description='Unsaved export description.';
  const font='site/homepage/assets/AlloVariable.woff2';
  await env.PORTFOLIO_DATA.put('test/'+font,await readFile(path.join(portfolioRoot,font)));
  Object.assign(source.assets[font],{key:'test/'+font,type:'font/woff2'});
  data.layout.typography.weight=632;
  // Use real approved web bytes; only the private test bucket is involved.
  for(const [p,a]of Object.entries(source.assets))if(!a.key&&p.startsWith('projects/'+s.projects[0].slug+'/')){const key='test/'+p;await env.PORTFOLIO_DATA.put(key,await readFile(path.join(portfolioRoot,p)));source.assets[p]={...a,key,type:p.endsWith('.png')?'image/png':'image/jpeg'};}
  const r=await handler(req('/api/download',{...data,selected:s.projects[0].slug,scope:'project'}),env);assert.equal(r.status,200,await r.clone().text());const html=await r.text();assert.match(html,/Unsaved export description/);assert.ok(html.includes("data:font/woff2;base64,")&&html.includes("font-weight:632!important"));assert.match(html,/data:image\/jpeg;base64/);assert.doesNotMatch(html,/__PORTFOLIO_ASSET_|\/studio\/media\//);
  assert.equal(env.PORTFOLIO_DATA.objects.has('drafts/current.json'),false);assert.equal(env.PORTFOLIO_DATA.objects.has('deployments/latest.json'),false);
});
test('PDF exports use server credentials, preserve history and track print freshness',{skip:!PDF_ENABLED},async()=>{
  const env=await fixture(),s=await getState(env),source=env.PORTFOLIO_FIXTURE_SOURCE;
  for(const [p,a]of Object.entries(source.assets))if(!a.key&&p.startsWith('projects/'+s.projects[0].slug+'/')) {const key='test/'+p;await env.PORTFOLIO_DATA.put(key,await readFile(path.join(portfolioRoot,p)));Object.assign(a,{key,type:p.endsWith('.png')?'image/png':'image/jpeg'});}
  env.PORTFOLIO_BROWSER_TOKEN='synthetic-server-secret';env.PORTFOLIO_ACCOUNT_ID='a'.repeat(32);const previous=globalThis.fetch;let requestBody;
  globalThis.fetch=async(url,options)=>{assert.match(url,/browser-rendering\/pdf\?cacheTTL=0$/);assert.equal(options.headers.Authorization,'Bearer synthetic-server-secret');requestBody=JSON.parse(options.body);return new Response('%PDF-1.7\nsynthetic PDF test');};
  try {const r=await handler(req('/api/export',{revision:s.revision,slug:s.projects[0].slug}),env);assert.equal(r.status,200,await r.clone().text());const state=await r.json();assert.equal(state.pdfStatus[s.projects[0].slug],'Current');assert.equal(requestBody.emulateMediaType,'print');assert.match(requestBody.waitForSelector.selector,/portfolio-print-ready/);assert.ok(!JSON.stringify(state).includes('synthetic-server-secret'));
    const edited=payload(state);edited.projects[0].description='Changed cover copy makes the PDF stale.';await handler(req('/api/save',edited),env);assert.match((await getState(env)).pdfStatus[s.projects[0].slug],/out of date/);assert.ok(env.PORTFOLIO_DATA.objects.has('pdf/latest/'+s.projects[0].slug+'.pdf'));assert.equal([...env.PORTFOLIO_DATA.objects.keys()].filter(p=>p.startsWith('pdf/history/')).length,0);
    globalThis.fetch=async()=>new Response('unavailable',{status:503});const current=await getState(env);assert.equal((await handler(req('/api/export',{revision:current.revision,slug:s.projects[0].slug}),env)).status,400);assert.ok(env.PORTFOLIO_DATA.objects.has('pdf/latest/'+s.projects[0].slug+'.pdf'));
  }finally {globalThis.fetch=previous;}
});
test('streamed website ZIP has relative navigation and valid CRCs',async()=>{
  const env=await fixture(),s=await getState(env);
  for(const [p,a]of Object.entries(env.PORTFOLIO_FIXTURE_SOURCE.assets)){const key='fixture/'+p;await env.PORTFOLIO_DATA.put(key,new Uint8Array([1,2,3]));Object.assign(a,{key,type:a.type??'image/jpeg'});}
  for(const p of s.projects){p.hidden=false;p.chapters?.forEach(ch=>delete ch.visible)}
  const r=await handler(req('/api/download',{...payload(s),scope:'all'}),env);assert.equal(r.status,200);const dir=await mkdtemp(path.join(tmpdir(),'portfolio-zip-'));try{const file=path.join(dir,'site.zip');await writeFile(file,new Uint8Array(await r.arrayBuffer()));
    execFileSync('python3',['-c',"import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;assert 'index.html' in z.namelist();h=z.read('index.html').decode();assert 'roses-of-the-rubble.html' in h;assert 'byte-range' in h;assert '/studio/media/' not in h",file]);
  }finally{await rm(dir,{recursive:true,force:true});}
});

function syntheticPhotography(p){
  const gallery=['10','20','01'].map(id=>({src:'assets/web/photography/p'+id+'-large.webp',thumbSrc:'assets/web/photography/p'+id+'-thumb.webp',name:id+'.webp',alt:'Test photograph '+id,caption:'',width:1280,height:1920,fit:'contain'}));
  return {...p,photoPlacements:undefined,elementLayout:undefined,chapters:undefined,gallery,photography:{featured:[gallery[1].src,gallery[0].src],showCaptions:false}};
}
test('Photography renders the complete library separately from the featured order',async()=>{
  const source=await loadLocal(),m=model(source),live=m.projects.find(x=>x.slug==='photography'),p=syntheticPhotography(live);
  p.highlightsEnabled=true;
  for(const item of live.gallery){assert.ok(source.assets['projects/photography/'+item.src]);if(item.thumbSrc)assert.ok(source.assets['projects/photography/'+item.thumbSrc]);}
  const r=renderer(source),html=r.standalone(p),card=JSON.parse(r.card(p).match(/<script type="application\/json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(card.gallery.map(x=>x.src),p.photography.featured.map(x=>'/photography/'+x));
  assert.equal((html.match(/data-photo-open aria-label=/g)||[]).length,p.gallery.length);
  assert.match(html,/data-project-gallery><summary[^>]*>.*?Full Gallery<\/span>/);
  assert.doesNotMatch(r.editorial(p),/photo-thoughts|What makes it cool\?/);
  assert.deepEqual(card.highlights,p.highlights);
  assert.equal((r.editorial(p).match(/<figcaption>/g)||[]).length,0);
  const old=p.gallery.map(x=>x.src);p.photography.featured.reverse();
  assert.deepEqual(p.gallery.map(x=>x.src),old);
  const featured=p.photography.featured.slice();p.gallery.reverse();assert.deepEqual(p.photography.featured,featured);
  const moved=JSON.parse(r.card(p).match(/<script type="application\/json">(.*?)<\/script>/s)[1]);assert.deepEqual(moved.gallery.map(x=>x.src),featured.map(x=>'/photography/'+x));
  const defaults={...m.projects.find(project=>project.slug!=='photography')};delete defaults.photography;
  const defaultCard=JSON.parse(r.card(defaults).match(/<script type="application\/json">(.*?)<\/script>/s)[1]);
  assert.equal(defaultCard.gallery.length,defaults.gallery.length);
});
test('Photography Studio persists independent ordering, featuring, caption preference and rejects invalid references',async()=>{
  const env=await fixture(),state=await getState(env),data=payload(state),i=data.projects.findIndex(x=>x.slug==='photography'),p=data.projects[i]=syntheticPhotography(data.projects[i]);
  p.status='ready';p.gallery.reverse();p.photography.featured.reverse();p.photography.showCaptions=true;p.gallery[0].caption='A test caption';
  const desired=structuredClone(p);const saved=await handler(req('/api/save',data),env);assert.equal(saved.status,200,await saved.clone().text());
  const next=await getState(env),actual=next.projects.find(x=>x.slug==='photography');assert.deepEqual(actual.gallery,desired.gallery);assert.deepEqual(actual.photography,desired.photography);
  const preview=await handler(req('/api/preview',{...payload(next),section:'projects',selected:'photography'}),env);assert.equal(preview.status,200,await preview.clone().text());assert.match((await preview.json()).html,/<figcaption>A test caption<\/figcaption>/);
  const bad=payload(next),badPhoto=bad.projects.find(x=>x.slug==='photography');badPhoto.photography.featured.push('assets/web/unknown.jpg');assert.equal((await handler(req('/api/save',bad),env)).status,400);
  badPhoto.photography.featured.pop();badPhoto.gallery[0].thumbSrc='../../private/secret.jpg';assert.equal((await handler(req('/api/save',bad),env)).status,400);
});
test('Photography Studio script parses and exposes scoped photo controls',async()=>{
  const html=await readFile(path.join(portfolioRoot,'studio-hub/index.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(()=>new Function(script));assert.match(html,/function renderPhotoGallery\(/);assert.match(html,/function importPhotoBatch\(/);assert.match(html,/function movePhoto\(/);assert.match(html,/function travelHistory\(/);
});

test('Cicada chapters keep card curation independent from Studio-managed documentation',async()=>{
  const source=await loadLocal(),m=model(source),c=m.projects.find(p=>p.slug==='cicadas'),r=renderer(source);
  const card=JSON.parse(r.card(c).match(/<script type="application\/json">(.*?)<\/script>/s)[1]);
  c.photography=gallerySettings(c);assert.equal(card.gallery.length,c.photography.featured.length);
  c.chapters.forEach(ch=>delete ch.visible);c.photography.galleryEnabled=true;
  const galleryBody=html=>html.split('data-project-gallery')[1].split('</details>')[0];
  const story=r.editorial(c),docs=galleryBody(story);
  assert.equal((story.match(/<details class="cj-chapter"/g)||[]).length,4);
  assert.ok(story.includes('<cicada-tree-map archive-url='));
  assert.equal((docs.match(/data-photo-open/g)||[]).length,c.gallery.length);
  for(const image of c.gallery){const placement=c.photoPlacements?.['grid:'+image.src]??image;assert.ok(docs.includes(source.assets['projects/cicadas/'+placement.src].url));}
  const draft=structuredClone(c);draft.gallery.reverse();draft.photography.showCaptions=false;
  assert.equal(JSON.parse(r.card(draft).match(/<script type="application\/json">(.*?)<\/script>/s)[1]).gallery[0].src,card.gallery[0].src);
  assert.ok(!galleryBody(r.editorial(draft)).includes('data-caption='));
  const offline=renderer(source,{offline:true}).editorial(c);
  assert.ok(offline.includes('byte-range'));assert.ok(offline.includes("customElements.get('cicada-chapters')"));
  assert.ok(!offline.includes('type="module"'));
  const bad=structuredClone(m);bad.projects.find(p=>p.slug==='cicadas').gallery[0].thumbSrc='../../private/original.jpg';
  assert.throws(()=>validateModel(bad,source));
});

test('Cicada documentation order, captions and featured selection survive private Studio save',async()=>{
  const env=await fixture(),state=await getState(env),data=payload(state),p=data.projects.find(p=>p.slug==='cicadas');
  p.gallery.reverse();p.photography.featured.reverse();p.photography.showCaptions=false;
  const save=await handler(req('/api/save',data),env);assert.equal(save.status,200,await save.clone().text());
  const saved=(await getState(env)).projects.find(p=>p.slug==='cicadas');
  assert.deepEqual(saved.gallery,p.gallery);assert.deepEqual(saved.photography,p.photography);
});
