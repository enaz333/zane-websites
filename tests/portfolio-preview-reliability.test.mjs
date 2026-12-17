import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editorSource} from './portfolio-editor.fixture.mjs';
import {MemoryBucket} from './portfolio-bucket.fixture.mjs';
import {studioHandler} from '../workers/portfolio-studio.mjs';
import {uploadAssets} from '../workers/portfolio-storage.mjs';
import {model} from '../sites/personal/src/portfolio/lib/model.mjs';
import {cachedSource} from '../sites/personal/src/portfolio/lib/source.mjs';

const origin='https://zanegiordano.com',commit='a'.repeat(40),other='b'.repeat(40);
const handler=studioHandler(async()=>true);
const request=(path,data)=>new Request(origin+'/studio/api/'+path,data?{method:'POST',headers:{
  Origin:origin,'X-Portfolio-Studio':'1','X-Portfolio-Canonical':'1','Content-Type':'application/json'
},body:JSON.stringify(data)}:{});
const source=await editorSource();
Object.assign(source,{schemaVersion:2,commit});
for(const a of Object.values(source.assets))if(!a.key)a.blob=a.sha256.slice(0,40);
async function fixture() {
  const bucket=new MemoryBucket(),reads=[],heads=[],key='source-cache/'+commit+'.json';
  await bucket.put(key,JSON.stringify(source));
  bucket.list=async()=>assert.fail('Hot previews and downloads must not scan uploads.');
  const get=bucket.get.bind(bucket),head=bucket.head.bind(bucket);
  bucket.get=(k,options)=>{reads.push(k);return get(k,options)};
  bucket.head=k=>{heads.push(k);return head(k)};
  const {site,projects,opening}=model(source);
  const data={revision:source.revision+':canonical',sourceCommit:commit,projects,opening,order:site.projectOrder,selected:projects[0].slug,section:'projects'};
  return {env:{PORTFOLIO_DATA:bucket},bucket,reads,heads,key,data};
}

test('a canonical text preview needs only its approved snapshot, including during an upstream outage',async()=>{
  const {env,reads,heads,key,data}=await fixture();
  data.projects[0].description='Unsaved local edits';
  const response=await handler(request('preview',data),env);
  assert.equal(response.status,200);assert.match((await response.json()).html,/Unsaved local edits/);
  assert.deepEqual(reads,[key]);assert.deepEqual(heads,[]);
  assert.equal((await handler(request('preview',{...data,revision:'mismatched'}),env)).status,409);
});

test('a preview resolves an uncommitted derivative by exact key and rejects invalid metadata',async()=>{
  const {env,bucket,data,heads}=await fixture();
  const hash='d'.repeat(64),src='assets/web/import-'+hash+'.jpg',slug=data.projects[0].slug;
  const path='projects/'+slug+'/'+src,key='draft-media/'+slug+'/'+hash+'.jpg';
  const customMetadata={path,sha256:hash,type:'image/jpeg'};
  await bucket.put(key,'web image',{customMetadata});
  data.projects[0].gallery.push({src,alt:'Uploaded image'});
  const response=await handler(request('preview',data),env);
  assert.equal(response.status,200,await response.clone().text());assert.deepEqual(heads,[key]);
  await bucket.put(key,'corrupt',{customMetadata:{...customMetadata,type:'text/html'}});
  assert.equal((await handler(request('preview',data),env)).status,400);
  assert.equal(source.assets[path],undefined);
});

test('an unrelated bad upload stays unavailable without blocking the entire editor',async()=>{
  const bucket=new MemoryBucket(),hash='e'.repeat(64),path='projects/example/assets/web/import-'+hash+'.jpg';
  await bucket.put('draft-media/example/'+hash+'.jpg','bad',{customMetadata:{path,sha256:hash,type:'text/html'}});
  const after=await uploadAssets({PORTFOLIO_DATA:bucket},source);
  assert.equal(after.assets[path],undefined);assert.deepEqual(after.assets,source.assets);
  bucket.list=async()=>({objects:[],truncated:true});
  await assert.rejects(uploadAssets({PORTFOLIO_DATA:bucket},source),{status:503});
});

test('an export checks the deployed version once and never forwards private headers',async t=>{
  const {env,reads,key,data}=await fixture(),paths=[];
  const remote=t.mock.method(globalThis,'fetch',async()=>assert.fail('Unexpected external media read'));
  env.ASSETS={fetch:async request=>{
    const path=new URL(request.url).pathname;
    assert.equal(request.headers.has('Authorization'),false);
    assert.equal(request.headers.has('X-Portfolio-Studio'),false);
    paths.push(path);
    return path==='/portfolio-version.json'?Response.json({commit}):new Response('pinned asset');
  }};
  const response=await handler(request('download',{...data,scope:'project'}),env);
  assert.equal(response.status,200);assert.match(await response.text(),/data:image\/jpeg;base64,/);
  assert.deepEqual(reads,[key]);assert.equal(remote.mock.callCount(),0);
  assert.equal(paths[0],'/portfolio-version.json');assert(paths.length>2);
  assert(paths.slice(1).every(p=>p.startsWith('/'+data.selected+'/assets/web/')));
});

test('a different deployment serves static media only for an identical Git blob',async t=>{
  const {env,bucket,data}=await fixture();
  const path='projects/'+data.selected+'/'+data.projects[0].gallery[0].src;
  const media=()=>handler(new Request(origin+'/studio/media/'+path+'?commit='+commit),env);
  const remote=t.mock.method(globalThis,'fetch',async url=>{
    assert(url.includes('/'+commit+'/'));return new Response('pinned');
  });
  env.ASSETS={fetch:async request=>request.url.endsWith('/portfolio-version.json')?Response.json({commit:other}):new Response('identical')};
  const cache=blob=>bucket.put('source-cache/'+other+'.json',JSON.stringify({schemaVersion:2,commit:other,assets:{[path]:{blob}}}));
  await cache(other);assert.equal(await (await media()).text(),'pinned');
  await cache(source.assets[path].blob);const response=await media();
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(await response.text(),'identical');
  assert.equal(remote.mock.callCount(),1);
});

test('a corrupt cache cannot authorize a client-specified commit or silently serve another revision',async t=>{
  const {env,bucket,key,data}=await fixture();
  env.PORTFOLIO_GITHUB_TOKEN='synthetic';
  const remote=t.mock.method(globalThis,'fetch',async url=>{
    assert(url.endsWith('/git/ref/heads/main'));return Response.json({object:{sha:other}});
  });
  const partial=structuredClone(source);
  delete partial.files['projects/'+data.selected+'/project.json'];
  await bucket.put(key,JSON.stringify(partial));
  assert.equal(await cachedSource(env,commit),undefined);
  await bucket.put(key,'{broken');
  assert.equal(await cachedSource(env,commit),undefined);
  assert.equal((await handler(request('preview',data),env)).status,409);
  const privateAsset={key:'private/originals/example',type:'image/jpeg',size:7,sha256:'c'.repeat(64)};
  await bucket.put(key,JSON.stringify({schemaVersion:2,commit,assets:{example:privateAsset}}));
  assert.equal(await cachedSource(env,commit,true),undefined);
  assert.equal((await handler(new Request(origin+'/studio/media/example?commit='+commit),env)).status,409);
  assert.equal(remote.mock.callCount(),2);
});

test('upstream failures remain distinguishable from editor input errors and are bounded',async t=>{
  const env={PORTFOLIO_DATA:new MemoryBucket(),PORTFOLIO_GITHUB_TOKEN:'synthetic'};
  const cases=[
    [()=>new Response(null,{status:403,headers:{'X-RateLimit-Remaining':'0'}}),503],
    [()=>new Response(null,{status:401}),502],
    [()=>new Response(null,{status:503}),503],
    [()=>new Response('<html>bad gateway'),502],
    [()=>{throw new DOMException('Timed out','TimeoutError')},504],
    [()=>{throw new TypeError('Network interrupted')},503]
  ];
  let pending;
  const remote=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert(options.signal instanceof AbortSignal);return pending();
  });
  for(const [run,status] of cases) {
    pending=run;const r=await handler(request('state'),env);
    assert.equal(r.status,status);assert.equal((await r.json()).code,'temporary');
  }
  assert.equal(remote.mock.callCount(),cases.length);
});
