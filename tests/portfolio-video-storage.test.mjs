import {PDF_ENABLED} from '../sites/personal/src/portfolio/lib/features.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {uploadAssets} from '../workers/portfolio-storage.mjs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {loadLocal,portfolioRoot} from '../scripts/build_portfolio.mjs';
import {studioHandler} from '../workers/portfolio-studio.mjs';
import {inspectMP4,MAX_VIDEO_BYTES} from '../sites/personal/src/portfolio/lib/video.mjs';
import {digest,prefix,validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';
import {eligible} from '../scripts/studio_auto_publish.mjs';
import {withStorageLock,storagePlan,cleanupStorage,syncDeployments} from '../workers/portfolio-retention.mjs';
import personal from '../workers/personal.mjs';
import {MemoryBucket} from './portfolio-bucket.fixture.mjs';
const origin='https://zanegiordano.com',handler=studioHandler(async()=>true);
const request=(path,data)=>new Request(origin+'/studio'+path,data===undefined?{}:{method:'POST',headers:{Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
async function fixture(){const s=await loadLocal();s.commit='a'.repeat(40);return {PORTFOLIO_DATA:new MemoryBucket(),PORTFOLIO_FIXTURE_SOURCE:s,PORTFOLIO_FIXTURE_HISTORY:{[s.commit]:structuredClone(s)}};}
const state=async env=>(await handler(request('/api/state'),env)).json();
const payload=s=>({revision:s.revision,order:s.order,projects:s.projects,opening:s.opening,layout:s.layout});
// A harmless free box makes this a new upload even after the original clip is published in R2.
const fixtureTag=Buffer.concat([Buffer.alloc(8),Buffer.from('studio-test')]);fixtureTag.writeUInt32BE(fixtureTag.length,0);fixtureTag.write('free',4);
const video=Buffer.concat([await readFile(portfolioRoot+'/site/homepage/assets/intro.mp4'),fixtureTag]);
const hash=await digest(video);
const upload=(env,revision,bytes=video,checksum=hash)=>handler(new Request(origin+'/studio/api/import-video',{method:'POST',headers:{Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'video/mp4','X-Portfolio-Revision':revision,'X-Portfolio-SHA256':checksum},body:bytes}),env);

test('MP4 parser accepts the actual published H.264 clip and rejects damaged, oversized and incompatible containers/codecs',()=>{
 assert.equal(inspectMP4(video).width,1440);assert.equal(inspectMP4(video).audio,null);
 for(const bytes of [new Uint8Array(31),new Uint8Array(MAX_VIDEO_BYTES+1),video.subarray(0,100)])assert.throws(()=>inspectMP4(bytes));
 for(const [from,to]of [['avc1','hvc1'],['isom','qt  ']]){const b=Buffer.from(video);let at=b.indexOf(from);while(at!==-1){b.write(to,at);at=b.indexOf(from,at+4);}assert.throws(()=>inspectMP4(b),/H.264|standard MP4/);}
 const b=Buffer.from(video);b.writeUInt32BE(0xffffffff,0);assert.throws(()=>inspectMP4(b),/incomplete|damaged/);
});
test('private MP4 upload verifies checksum, deduplicates, enforces stale revision, CSRF, type and streaming size limits',async()=>{
 const env=await fixture(),s=await state(env);const r=await upload(env,s.revision);assert.equal(r.status,200,await r.clone().text());const j=await r.json(),key='draft-video/'+hash+'.mp4',etag=(await env.PORTFOLIO_DATA.head(key)).etag;
 assert.equal((await personal.fetch(new Request('https://zanegiordano.com/portfolio-media/'+hash+'.mp4'),env)).status,404);
 assert.equal(j.video,'assets/import-'+hash+'.mp4');assert.equal((await upload(env,s.revision)).status,200);assert.equal((await env.PORTFOLIO_DATA.head(key)).etag,etag);
 assert.equal((await upload(env,'stale')).status,409);assert.equal((await upload(env,s.revision,video,'b'.repeat(64))).status,400);
 assert.equal((await upload(env,s.revision,new Uint8Array(MAX_VIDEO_BYTES+1))).status,413);
 const bad=new Request(origin+'/studio/api/import-video',{method:'POST',headers:{Origin:'https://evil.invalid','X-Portfolio-Studio':'1'},body:video});assert.equal((await handler(bad,env)).status,403);
 const media=await handler(request('/media/site/homepage/'+j.video),env);assert.equal(media.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(new Uint8Array(await media.arrayBuffer()),new Uint8Array(video));
 assert.equal((await handler(request('/media/private/originals/'+hash),env)).status,404);
});
test('video plus poster can preview, save privately, recover and publish only selected approved namespaces',async()=>{
 const env=await fixture(),s=await state(env),v=await (await upload(env,s.revision)).json(),photo=await readFile(portfolioRoot+'/site/homepage/assets/intro-poster.jpg').catch(()=>null);
 // Use an existing small publication JPEG as the browser-generated poster fixture.
 const assets=Object.entries(env.PORTFOLIO_FIXTURE_SOURCE.assets).filter(([p,a])=>p.endsWith('.jpg')&&a.size<1024*1024);
 const jpeg=photo&&photo.length<1024*1024?photo:await readFile(portfolioRoot+'/'+assets[0][0]);
 const r=await handler(request('/api/import-video-poster',{revision:s.revision,video:v.video,poster:jpeg.toString('base64')}),env);assert.equal(r.status,200,await r.clone().text());const result=await r.json();
 const data=payload(s);Object.assign(data.opening,result);
 const preview=await handler(request('/api/preview',{...data,section:'opening'}),env);assert.equal(preview.status,200);assert.match((await preview.json()).html,new RegExp(hash));
 const save=await handler(request('/api/save',data),env);assert.equal(save.status,200,await save.clone().text());const saved=await save.json();assert.equal(saved.opening.video,v.video);assert.equal(env.PORTFOLIO_DATA.objects.has('deployments/latest.json'),false);
 const before=env.PORTFOLIO_FIXTURE_SOURCE,after=structuredClone(before);after.files['site/homepage/opening.json']=JSON.stringify(saved.opening);
 const media=JSON.parse(after.files['media.json']);for(const [p,a]of Object.entries((await uploadAssets(env,before)).assets))if(a.key){const {key,sha256,size,type}=a;media[p]={key,sha256,size,type};after.assets[p]=a;}
 after.files['media.json']=JSON.stringify(media);assert(eligible(before,after,[prefix+'media.json',prefix+'site/homepage/opening.json']));
 const unselected=structuredClone(after);unselected.files['site/homepage/opening.json']=before.files['site/homepage/opening.json'];assert.throws(()=>eligible(before,unselected,[prefix+'media.json']));
 for(const key of ['private/originals/'+hash,'drafts/current.json','pdf/latest/test.pdf'])assert.throws(()=>validateCloudMedia('site/homepage/'+v.video,{key,sha256:hash,size:video.length,type:'video/mp4'}));
 const previousFetch=globalThis.fetch;let proposedTree;env.PORTFOLIO_GITHUB_TOKEN='synthetic';
 try{globalThis.fetch=async(url,options)=>{
  if(url.includes('/git/commits/'))return Response.json({tree:{sha:'tree'}});
  if(url.endsWith('/git/trees')){proposedTree=JSON.parse(options.body);return Response.json({sha:'new-tree'});}
  if(url.endsWith('/git/commits'))return Response.json({sha:'b'.repeat(40)});
  if(url.endsWith('/git/refs'))return Response.json({});
  if(url.endsWith('/pulls'))return Response.json({number:99,html_url:'https://github.com/enaz333/zane-websites/pull/99'});
  throw Error('Unexpected publish test request');
 };
 const proposed=await handler(request('/api/deploy',{revision:saved.revision}),env);assert.equal(proposed.status,200,await proposed.clone().text());
 const publishedMedia=JSON.parse(proposedTree.tree.find(x=>x.path===prefix+'media.json').content);
 const original=JSON.parse(before.files['media.json']);
 const retained=Object.keys(original).filter(path=>original[path].key.startsWith('published/')||
  Object.entries(after.files).some(([file,text])=>file!=='media.json'&&text.includes(path.replace(/^projects\/[^/]+\/|^site\/homepage\//,''))));
 const expected=new Set([...retained,'site/homepage/'+saved.opening.video,'site/homepage/'+saved.opening.poster]);
 assert.deepEqual(new Set(Object.keys(publishedMedia)),expected);assert(publishedMedia['site/homepage/'+saved.opening.video]);assert(publishedMedia['site/homepage/'+saved.opening.poster]);
 assert(!JSON.stringify(proposedTree).includes('private/originals/'));
 }finally{globalThis.fetch=previousFetch;}
 const second=payload(saved);second.opening.title+=' · recovery test';await handler(request('/api/save',second),env);
 const history=await (await handler(request('/api/history'),env)).json();assert.equal(history.drafts.length,2);for(const d of history.drafts)assert.equal((await handler(request('/recovery/'+d.id+'.json'),env)).status,200);
 const smallExport=await handler(request('/api/download',{...payload(await state(env)),scope:'opening'}),env);assert.equal(smallExport.status,400);assert.match((await smallExport.json()).error,/Entire portfolio/);
});
test('retention keeps two drafts without accumulating successful snapshots',async()=>{
 const env=await fixture();for(let i=0;i<6;i++){const s=await state(env),d=payload(s);d.opening.title='Saved revision '+i;assert.equal((await handler(request('/api/save',d),env)).status,200);}
 const keys=[...env.PORTFOLIO_DATA.objects.keys()];assert.equal(keys.filter(k=>k.startsWith('drafts/')).length,2);assert.equal(JSON.parse(new TextDecoder().decode(env.PORTFOLIO_DATA.objects.get('drafts/previous.json').bytes)).files['site/homepage/opening.json'].includes('Saved revision 4'),true);
});
test('retention keeps two PDFs without accumulating exports',{skip:!PDF_ENABLED},async()=>{
 const env=await fixture(),s=await state(env);env.PORTFOLIO_BROWSER_TOKEN='fixture';env.PORTFOLIO_ACCOUNT_ID='a'.repeat(32);const prior=globalThis.fetch;let n=0;
 try{globalThis.fetch=async url=>url.includes('/browser-rendering/pdf')?new Response('%PDF-1.7 fixture '+ ++n):new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/jpeg'}});for(let i=0;i<4;i++)assert.equal((await handler(request('/api/export',{revision:s.revision,slug:s.projects[0].slug}),env)).status,200);}finally{globalThis.fetch=prior;}
 assert.equal([...env.PORTFOLIO_DATA.objects.keys()].filter(k=>k.endsWith('.pdf')).length,2);
 assert.match(new TextDecoder().decode(env.PORTFOLIO_DATA.objects.get('pdf/previous/'+s.projects[0].slug+'.pdf').bytes),/fixture 3/);
});
test('cleanup requires initial exact-plan approval and preserves live, previous, current draft, recovery, grace and migration objects',async()=>{
 const env=await fixture(),b=env.PORTFOLIO_DATA,old=Date.now()-3*86400000;
 const add=async(key,metadata={})=>{await b.put(key,'fixture',{customMetadata:metadata});b.objects.get(key).uploaded=new Date(old);};
 for(const key of ['draft-video/live.mp4','draft-video/previous.mp4','draft-video/unused.mp4','private/imports/migration.zip','private/originals/legacy','private/originals/unused','draft-video/grace.mp4'])await add(key,key==='private/originals/unused'?{managed:'true'}:{});
 b.objects.get('draft-video/grace.mp4').uploaded=new Date();
 await b.put('storage/deployments.json',JSON.stringify({current:{commit:'a'.repeat(40),keys:['draft-video/live.mp4']},previous:{commit:'b'.repeat(40),keys:['draft-video/previous.mp4']}}));
 const report=await withStorageLock(env,()=>storagePlan(env,{fresh:true}));assert.deepEqual(report.candidates.map(x=>x.key).sort(),['draft-video/unused.mp4','private/originals/unused']);
 await assert.rejects(()=>withStorageLock(env,()=>cleanupStorage(env,{plan:report.plan})),/initial/);
 await assert.rejects(()=>withStorageLock(env,()=>cleanupStorage(env,{plan:'stale',approveInitial:true})),/changed/);
 const result=await withStorageLock(env,assertLease=>cleanupStorage(env,{plan:report.plan,approveInitial:true,assertLease}));assert.equal(result.deleted,2);
 for(const k of ['draft-video/live.mp4','draft-video/previous.mp4','draft-video/grace.mp4','private/imports/migration.zip','private/originals/legacy'])assert(b.objects.has(k));
 await assert.rejects(()=>withStorageLock(env,()=>withStorageLock(env,()=>{})),/busy/);
});
test('cleanup fails closed without two verified deployments and protects draft media and original associations',async()=>{
 const env=await fixture(),b=env.PORTFOLIO_DATA,h='c'.repeat(64),p='site/homepage/assets/import-'+h+'.mp4',key='draft-video/'+h+'.mp4';
 await b.put(key,'fixture',{customMetadata:{path:p,sha256:h,type:'video/mp4',originalKey:'private/originals/protected'}});await b.put('private/originals/protected','original',{customMetadata:{managed:'true'}});
 for(const o of b.objects.values())o.uploaded=new Date(Date.now()-3*86400000);
 assert.equal((await storagePlan(env,{fresh:true})).candidates.length,0);
 await b.put('storage/deployments.json',JSON.stringify({current:{commit:'a'.repeat(40),keys:[]},previous:{commit:'b'.repeat(40),keys:[]}}));
 const source=env.PORTFOLIO_FIXTURE_SOURCE,opening=JSON.parse(source.files['site/homepage/opening.json']);opening.video=p.replace('site/homepage/','');
 await b.put('drafts/current.json',JSON.stringify({id:crypto.randomUUID(),baseCommit:source.commit,files:{'site/homepage/opening.json':JSON.stringify(opening)}}));
 const report=await storagePlan(env,{fresh:true});assert(!report.candidates.some(o=>o.key===key||o.key==='private/originals/protected'));
});

test('deployment recovery advances only after successful live checks, and open PRs suspend media deletion',async()=>{
 const fixtureEnv=await fixture(),source=fixtureEnv.PORTFOLIO_FIXTURE_SOURCE,b=fixtureEnv.PORTFOLIO_DATA,A='a'.repeat(40),B='b'.repeat(40);let live=A,success=true,open=false;
 const env={PORTFOLIO_DATA:b,PORTFOLIO_GITHUB_TOKEN:'synthetic',ASSETS:{fetch:async()=>Response.json({commit:live})}};
 for(const commit of [A,B])await b.put('source-cache/'+commit+'.json',JSON.stringify({...source,commit,schemaVersion:2}));
 const original=globalThis.fetch;globalThis.fetch=async url=>{
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[{path:'.github/workflows/portfolio-release.yml',conclusion:success?'success':'failure',event:'push',head_branch:'main'}]});
  if(url.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:live}});
  if(url.includes('/pulls?state=open'))return Response.json(open?[{number:99}]:[]);
  throw Error('Unexpected test request '+url);
 };
 try{
  assert.equal((await syncDeployments(env)).current.commit,A);live=B;success=false;await assert.rejects(()=>syncDeployments(env),/verification/);assert.equal((await (await b.get('storage/deployments.json')).json()).current.commit,A);
  success=true;const ledger=await syncDeployments(env);assert.equal(ledger.current.commit,B);assert.equal(ledger.previous.commit,A);
  await b.put('draft-video/abandoned.mp4','fixture');b.objects.get('draft-video/abandoned.mp4').uploaded=new Date(Date.now()-3*86400000);
  open=true;const paused=await storagePlan(env,{fresh:true});assert(paused.blocked.some(t=>t.includes('open')));assert(!paused.candidates.some(o=>o.key==='draft-video/abandoned.mp4'));
  open=false;assert((await storagePlan(env,{fresh:true})).candidates.some(o=>o.key==='draft-video/abandoned.mp4'));
 }finally{globalThis.fetch=original;}
});
test('legacy recovery migrates to bounded slots before redundant snapshots and PDFs are eligible',async()=>{
 const env=await fixture(),b=env.PORTFOLIO_DATA,commit=env.PORTFOLIO_FIXTURE_SOURCE.commit,now=Date.now(),current=crypto.randomUUID(),previous=crypto.randomUUID();
 const put=async(key,value,age)=>{await b.put(key,typeof value==='string'?value:JSON.stringify(value));b.objects.get(key).uploaded=new Date(now-age);};
 await put('drafts/current.json',{id:current,baseCommit:commit,files:{}},2*86400000);
 await put('drafts/history/'+current+'.json',{id:current,baseCommit:commit,files:{}},2*86400000);
 await put('drafts/history/'+previous+'.json',{id:previous,baseCommit:commit,files:{}},3*86400000);
 await put('pdf/latest/test.pdf','current PDF',2*86400000);
 await put('pdf/history/test/'+crypto.randomUUID()+'.pdf','current PDF',2*86400000);
 await put('pdf/history/test/'+crypto.randomUUID()+'.pdf','previous PDF',3*86400000);
 await put('pdf/history/test/test.pdf','original migration PDF',5*86400000);
 const plan=await storagePlan(env,{fresh:true});assert.equal((await (await b.get('drafts/previous.json')).json()).id,previous);
 assert.equal(new TextDecoder().decode(b.objects.get('pdf/previous/test.pdf').bytes),'previous PDF');
 assert(!plan.candidates.some(o=>o.key==='pdf/history/test/test.pdf'));
 assert(plan.candidates.some(o=>o.key==='drafts/history/'+previous+'.json'));
});
