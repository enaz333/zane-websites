import {editorSource} from './portfolio-editor.fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {portfolioRoot} from '../scripts/build_portfolio.mjs';
import {studioHandler} from '../workers/portfolio-studio.mjs';
import {merge,model} from '../sites/personal/src/portfolio/lib/model.mjs';
import {publicRegistry} from '../sites/personal/src/portfolio/lib/visual.mjs';
import {MemoryBucket} from './portfolio-bucket.fixture.mjs';
const origin='https://zanegiordano.com',handler=studioHandler(async()=>true);
const req=(path,data,canonical=true)=>new Request(origin+'/studio'+path,{headers:{'X-Portfolio-Canonical':canonical?'1':'0',...(data?{Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
const state=async env=>(await handler(req('/api/state?canonical=1'),env)).json();
const payload=s=>({revision:s.revision,sourceCommit:s.sourceCommit,projects:structuredClone(s.projects),order:s.order,opening:structuredClone(s.opening),layout:s.layout});
async function fixture(){const source=await editorSource();source.commit='a'.repeat(40);return {PORTFOLIO_DATA:new MemoryBucket(),PORTFOLIO_FIXTURE_SOURCE:source,PORTFOLIO_FIXTURE_HISTORY:{[source.commit]:structuredClone(source)},PORTFOLIO_GITHUB_TOKEN:'synthetic'};}
async function mockPublishing(run,{interrupt=false,failed=false,merged=false,validationFailure=false}={}){
 const old=globalThis.fetch,calls=[];let prCreated=false,fail=interrupt,prCount=0,commitCount=0;const refs=new Map();
 globalThis.fetch=async(url,options)=>{
  calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});
  if(url.includes('/git/commits/')&&options.method==='GET')return Response.json({tree:{sha:'b'.repeat(40)}});
  if(url.endsWith('/git/trees'))return Response.json({sha:'c'.repeat(40)});
  if(url.endsWith('/git/commits'))return Response.json({sha:(commitCount++?'e':'d').repeat(40)});
  if(url.endsWith('/git/refs')){const body=JSON.parse(options.body);if(refs.has(body.ref))return new Response('exists',{status:422});refs.set(body.ref,body.sha);return Response.json({})}
  if(url.includes('/git/ref/heads/'))return Response.json({object:{sha:refs.get('refs/heads/'+url.split('/git/ref/heads/')[1])}});
  if(url.includes('/pulls?head='))return Response.json(prCreated?[{number:123,html_url:'https://github.com/enaz333/zane-websites/pull/123',head:{sha:'d'.repeat(40)}}]:[]);
  if(url.endsWith('/pulls')){prCreated=true;prCount++;if(fail){fail=false;throw Error('Synthetic connection interrupted after PR creation')}return Response.json({number:122+prCount,html_url:'https://github.com/enaz333/zane-websites/pull/'+(122+prCount)})}
  if(/\/pulls\/\d+$/.test(url))return Response.json({state:merged?'closed':'open',merged,html_url:url.replace('api.github.com/repos/','github.com/').replace('/pulls/','/pull/')});
  if(url.includes('/actions/workflows/validate.yml/runs?')){
   const sha=new URL(url).searchParams.get('head_sha');
   return Response.json({workflow_runs:validationFailure&&sha==='d'.repeat(40)?[{head_sha:sha,event:'pull_request',status:'completed',conclusion:'failure'}]:[]});
  }
  if(url.includes('/actions/workflows/'))return Response.json({workflow_runs:failed?[{display_title:'Studio publish '+'d'.repeat(40),status:'completed',conclusion:'failure',html_url:'https://github.com/enaz333/zane-websites/actions/runs/1'}]:[]});
  throw Error('Unexpected request '+url);
 };
 try{await run(calls)}finally{globalThis.fetch=old}
}

test('canonical startup preserves existing unpublished work and skips all PDF reads',async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s);edit.opening.title+=' unpublished';
 assert.equal((await handler(req('/api/save',edit),env)).status,200);
 const b=env.PORTFOLIO_DATA,reads=[];for(const method of ['head','get']){const original=b[method].bind(b);b[method]=async key=>{reads.push(key);return original(key)}}
 const fresh=await state(env);assert.equal(fresh.opening.title,s.opening.title);assert(fresh.recovery.id);assert.equal(fresh.canonicalEditing,true);assert.equal(fresh.pdfEnabled,false);assert.equal(fresh.pdfStatus,undefined);assert(!reads.some(k=>k.startsWith('pdf/')));
 const recovered=await handler(req('/api/reconcile',{revision:fresh.revision}),env);assert.equal(recovered.status,200);assert.equal((await recovered.json()).opening.title,edit.opening.title);
});

test('one Publish snapshots all editors and preserves PDF settings without a manual Save',async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s),photo=edit.projects.find(p=>p.slug==='photography');
 photo.description='';
 photo.metadata=[{kind:'custom',label:'',text:'First paragraph.\n\nSecond paragraph.'}];
 photo.gallery.reverse();photo.photography.featured.reverse();photo.photography.showCaptions=!photo.photography.showCaptions;
 edit.opening.title+=' published';edit.projects[0].description+='\n**Updated** with *emphasis*.';
 const project=edit.projects[0];project.photography={featured:project.gallery.slice(0,2).map(i=>i.src),showCaptions:true,galleryEnabled:false,slideshowFit:'natural'};project.palette={...project.palette,accent:'#759B83',custom:true};
 const pdf=s.projects.map(p=>p.pdf),waits=[];
 await mockPublishing(async calls=>{
  const r=await handler(req('/api/publish',edit),env,{waitUntil:p=>waits.push(p)});assert.equal(r.status,200,await r.clone().text());const published=await r.json();assert.equal(published.pr,123);assert.equal(waits.length,1);await Promise.all(waits);
  assert.deepEqual(published.editor.projects.map(p=>p.pdf),pdf);
  const tree=calls.find(c=>c.url.endsWith('/git/trees')).body.tree;
  const savedPhoto=JSON.parse(tree.find(f=>f.path.endsWith('/photography/project.json')).content);assert.deepEqual(savedPhoto.photography,photo.photography);assert.deepEqual(savedPhoto.gallery,photo.gallery);
  assert.equal(savedPhoto.description,'');assert.deepEqual(savedPhoto.metadata,photo.metadata);
  const savedProject=JSON.parse(tree.find(f=>f.path.endsWith('/'+project.slug+'/project.json')).content);assert.deepEqual(savedProject.photography,project.photography);assert.deepEqual(savedProject.palette,project.palette);assert.equal(savedProject.description,project.description);
  assert(tree.some(f=>f.path.endsWith('/opening.json')&&JSON.parse(f.content).title===edit.opening.title));
  assert(env.PORTFOLIO_DATA.objects.has('drafts/current.json'));assert(env.PORTFOLIO_DATA.objects.has('deployments/latest.json'));
  const closedBrowser=await state(env);assert.equal(closedBrowser.opening.title,s.opening.title);assert(closedBrowser.recovery);
  const progress=await (await handler(req('/api/deployment'),env)).json();assert.equal(progress.state,'queued');
  const newer=payload(closedBrowser);newer.opening.title+=' overlap';assert.equal((await handler(req('/api/publish',newer),env)).status,409);
  assert.equal(calls.filter(c=>c.url.endsWith('/pulls')).length,1);
 });
});

test('blank copy, credits and labels alone do not replace a card description',async()=>{
 const env=await fixture(),edit=payload(await state(env)),photo=edit.projects.find(p=>p.slug==='photography');
 photo.description='   ';
 photo.metadata=[{kind:'custom',label:'',text:' \n '},{kind:'role',text:'Photographer'},{kind:'award',text:'Prize'},{kind:'custom',label:'Year',text:'2026'}];
 await mockPublishing(async calls=>{
  const response=await handler(req('/api/publish',edit),env);
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/photography: add a subtitle/);
  assert.equal(calls.length,0);
 });
});

test('unchanged publication creates no snapshot, Git commit or request',async()=>{
 const env=await fixture(),s=await state(env);await mockPublishing(async calls=>{const r=await handler(req('/api/publish',payload(s)),env);assert.equal(r.status,200);assert.equal((await r.json()).state,'unchanged');assert.equal(calls.length,0);assert(!env.PORTFOLIO_DATA.objects.has('drafts/current.json'))});
});

test('interrupted preparation recovers the exact PR and snapshot without duplicate publication',async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s);edit.opening.title+=' recovered';
 await mockPublishing(async calls=>{
  const first=await handler(req('/api/publish',edit),env);assert.equal(first.status,400);
  const current=await state(env);assert(current.recovery);const id=current.recovery.id;
  const recovered=await (await handler(req('/api/reconcile',{revision:current.revision}),env)).json();
  assert.equal(recovered.opening.title,edit.opening.title);assert.equal(recovered.recovery.id,id);
  const pending=JSON.parse(new TextDecoder().decode(env.PORTFOLIO_DATA.objects.get('deployments/latest.json').bytes));
  const active=await (await handler(req('/api/deployment'),env)).json();assert.equal(active.state,'queued');assert.equal(active.pr,123);
  const overlap=payload(recovered);overlap.opening.title+=' overlapping request';assert.equal((await handler(req('/api/publish',overlap),env)).status,409);
  const next=payload(recovered);
  const r=await handler(req('/api/publish',next),env);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).pr,123);
  assert.equal(calls.filter(c=>c.url.endsWith('/pulls')).length,1);assert.equal(calls.filter(c=>c.url.endsWith('/git/commits')).length,1);assert.equal(pending.draftId,id);
 },{interrupt:true});
});

test('stale publication cannot overwrite GitHub; current browser HTML can still download',async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s);edit.projects[0].description='Browser adjustments retained in preview.';
 const newer=structuredClone(env.PORTFOLIO_FIXTURE_SOURCE);newer.commit='b'.repeat(40);newer.revision='new-source';const key='projects/'+edit.projects[0].slug+'/project.json',p=JSON.parse(newer.files[key]);p.description='Newer canonical copy';newer.files[key]=JSON.stringify(p);env.PORTFOLIO_FIXTURE_SOURCE=newer;
 assert.equal((await handler(req('/api/publish',edit),env)).status,409);
 // Embed a synthetic approved asset so the download is independent of remote media.
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/jpeg'}});
 try{const r=await handler(req('/api/download',{...edit,scope:'project',selected:edit.projects[0].slug}),env);assert.equal(r.status,200,await r.clone().text());assert.match(await r.text(),/Browser adjustments retained/)}finally{globalThis.fetch=old}
 assert(!env.PORTFOLIO_DATA.objects.has('deployments/latest.json'));
});

test('PDF pause rejects generating or downloading exports and ignores PDF layout problems',async()=>{
 const env=await fixture(),s=await state(env),before=structuredClone(s.projects[0].pdf);
 for(const path of ['/api/export','/api/print'])assert.equal((await handler(req(path,{revision:s.revision,slug:s.projects[0].slug}),env)).status,404);
 assert.equal((await handler(req('/pdf/'+s.projects[0].slug),env)).status,404);
 const source=structuredClone(env.PORTFOLIO_FIXTURE_SOURCE),key='projects/'+s.projects[0].slug+'/project.json',p=JSON.parse(source.files[key]);p.pdf.coverImages=['assets/web/missing-print-only.jpg'];source.files[key]=JSON.stringify(p);
 const m=model(source);assert.doesNotThrow(()=>merge(source,{...payload(s),projects:m.projects}));assert.deepEqual(s.projects[0].pdf,before);
});

test('browser publication refresh rebases newer adjustments and identifies competing edits',async()=>{
 const html=await readFile(portfolioRoot+'/studio-hub/index.html','utf8');
 const helper=html.slice(html.indexOf('function rebaseBrowser('),html.indexOf('function startPublishingPoll('));
 const run=(base,ours,theirs)=>{const conflicts=[],ctx={clone:structuredClone,base,ours,theirs,conflicts};runInNewContext(helper+';result=rebaseBrowser(base,ours,theirs,"",conflicts)',ctx);return ctx};
 const base={opening:{title:'Published',paragraphs:['Original']},projects:[{slug:'photography',photography:{featured:['one','two']}}]};
 const ours=structuredClone(base);ours.opening.paragraphs=['New browser copy'];ours.projects[0].photography.featured.reverse();
 const theirs=structuredClone(base);theirs.opening.title='New GitHub title';
 const merged=run(base,ours,theirs);assert.equal(merged.conflicts.length,0);assert.equal(merged.result.opening.title,'New GitHub title');assert.deepEqual(merged.result.projects,ours.projects);assert.deepEqual(merged.result.opening.paragraphs,ours.opening.paragraphs);
 theirs.opening.paragraphs=['Concurrent GitHub copy'];const collision=run(base,ours,theirs);assert.deepEqual(collision.conflicts,['opening.paragraphs']);assert.deepEqual(collision.result.opening.paragraphs,ours.opening.paragraphs);
 assert.doesNotMatch(html,/<button[^>]*id="save"/);assert.match(html,/if\(!confirm\('Discard unpublished adjustments/);
});

test('Reset confirms before discarding and closing warns about unpublished browser work',async()=>{
 const html=await readFile(portfolioRoot+'/studio-hub/index.html','utf8');
 const reset=html.slice(html.indexOf('async function resetCanonical('),html.indexOf("$('#new').onclick="));
 for(const approved of [false,true]){
  const calls=[],ctx={busy:false,undoStack:[],redoStack:[],confirm:()=>approved,setBusy:v=>calls.push(v),request:async path=>{calls.push(path);return {revision:'latest'}},reset:s=>calls.push(s.revision),status:()=>{}};
  await runInNewContext(reset+';resetCanonical()',ctx);
  assert.deepEqual(calls,approved?[true,'/api/state?canonical=1','latest',false]:[]);
 }
 const unload=html.match(/window.addEventListener\('beforeunload',e=>\{([\s\S]*?)\}\);/)[1];
 for(const [dirty,data,publishing,warns]of [[true,{},false,true],[false,{hasDraft:true,canonicalEditing:false},false,true],[false,{hasDraft:true,canonicalEditing:true},false,false],[false,{hasDraft:true},true,false]]){
  let prevented=false;const e={preventDefault:()=>{prevented=true}};runInNewContext(unload,{dirty,data,publishing,e});assert.equal(prevented,warns);
 }
});

test('completion refresh retains edits arriving while canonical source is loading',async()=>{
 const html=await readFile(portfolioRoot+'/studio-hub/index.html','utf8'),helper=html.slice(html.indexOf('async function refreshPublishing('),html.indexOf('function rebaseBrowser('));
 const elements=new Map(),ctx={lastPublished:undefined,busy:false,dirty:false,dragging:false,continuousField:null,document:{querySelector:()=>null},working:{opening:{title:'Published'}},data:{opening:{title:'Published'}},clone:structuredClone,showDeployment:()=>{},$:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id)},reset:()=>assert.fail('Must not reset newly edited browser state'),status:()=>{}};
 ctx.request=async path=>{if(path==='/api/deployment')return {state:'success',id:'operation'};ctx.working.opening.title='Typed while refresh was loading';ctx.dirty=true;return {opening:{title:'Canonical'}}};
 assert.equal(await runInNewContext(helper+';refreshPublishing()',ctx),true);assert.equal(ctx.working.opening.title,'Typed while refresh was loading');
});

for(const failure of ['failed','validationFailure'])test(`an unmerged request can retry its snapshot after ${failure}`,async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s);edit.projects[0].description+=' retry fixture';const p=edit.projects.find(p=>p.slug==='cicadas'),registry=publicRegistry(env.PORTFOLIO_FIXTURE_SOURCE.files['projects/cicadas/content/editorial.html']),[id,entry]=Object.entries(registry).find(([,v])=>v.kind==='text');p.editorialEdits={...(p.editorialEdits??{}),[id]:{base:entry.base,text:'Synthetic retry of a custom story edit'}};
 await mockPublishing(async calls=>{
  const firstResponse=await handler(req('/api/publish',edit),env);assert.equal(firstResponse.status,200,await firstResponse.clone().text());const first=await firstResponse.json();
  const oldSnapshot=await env.PORTFOLIO_DATA.get('drafts/current.json'),oldDraft=await oldSnapshot.json();
  const stopped=await (await handler(req('/api/deployment'),env)).json();assert.equal(stopped.state,'failure');assert.equal(stopped.retryable,true);assert.match(stopped.message,/No deployment was attempted/);
  env.PORTFOLIO_FIXTURE_SOURCE.commit='b'.repeat(40);env.PORTFOLIO_FIXTURE_HISTORY['b'.repeat(40)]=structuredClone(env.PORTFOLIO_FIXTURE_SOURCE);
  const retryResponse=await handler(req('/api/publish',payload(first.editor)),env);assert.equal(retryResponse.status,200,await retryResponse.clone().text());const retry=await retryResponse.json();
  assert.notEqual(retry.id,first.id);assert.notEqual(retry.pr,first.pr);assert.notEqual(retry.head,first.head);assert.equal(retry.draftId,first.draftId);const progress=await (await handler(req('/api/deployment'),env)).json();assert.equal(progress.state,'queued');assert.equal(progress.pr,retry.pr);
  assert.equal((await (await env.PORTFOLIO_DATA.get('drafts/current.json')).json()).id,oldDraft.id);assert.equal((await env.PORTFOLIO_DATA.get('drafts/current.json')).etag,oldSnapshot.etag);
  assert(env.PORTFOLIO_DATA.objects.has('deployments/operations/'+first.id+'.json'));assert(env.PORTFOLIO_DATA.objects.has('deployments/operations/'+retry.id+'.json'));
  const commits=calls.filter(c=>c.url.endsWith('/git/commits')&&c.method==='POST');assert.equal(commits.length,2);assert.deepEqual(commits[1].body.parents,['b'.repeat(40)]);const trees=calls.filter(c=>c.url.endsWith('/git/trees')&&c.method==='POST');const story=JSON.parse(trees[1].body.tree.find(f=>f.path.endsWith('/cicadas/project.json')).content);assert.equal(story.editorialEdits[id].text,'Synthetic retry of a custom story edit');
 },{[failure]:true});
});

test('a merged failed release cannot silently create a new publication request',async()=>{
 const env=await fixture(),s=await state(env),edit=payload(s);edit.projects[0].description+=' merged fixture';
 await mockPublishing(async calls=>{
  const first=await (await handler(req('/api/publish',edit),env)).json();
  const stopped=await (await handler(req('/api/deployment'),env)).json();assert.equal(stopped.retryable,false);
  const retry=await (await handler(req('/api/publish',payload(first.editor)),env)).json();assert.equal(retry.id,first.id);assert.equal(calls.filter(c=>c.url.endsWith('/pulls')&&c.method==='POST').length,1);
 },{failed:true,merged:true});
});
