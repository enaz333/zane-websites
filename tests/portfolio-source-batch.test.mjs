import test from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadLocal} from '../scripts/build_portfolio.mjs';
import {loadSource,prefix} from '../sites/personal/src/portfolio/lib/source.mjs';
const fixture=await loadLocal(),commit='c'.repeat(40);
function sourceAPI(transform=x=>x) {
 const blobs=new Map(),tree=[];
 for(const [p,text]of Object.entries(fixture.files)) {
  const size=Buffer.byteLength(text),sha=createHash('sha1').update('blob '+size+'\0').update(text).digest('hex');
  tree.push({path:prefix+p,type:'blob',mode:'100644',sha,size});blobs.set(sha,{oid:sha,byteSize:size,isBinary:false,isTruncated:false,text});
 }
 for(const [p,a]of Object.entries(fixture.assets))if(!a.key)tree.push({path:prefix+p,type:'blob',mode:'100644',sha:a.sha256.slice(0,40),size:a.size});
 let requests=0,batches=0;
 const fetcher=async(url,init)=>{
  assert(++requests<=5,'Cold source loading exceeded its external request budget');
  if(url.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:commit}});
  if(url.includes('/git/trees/'))return Response.json({tree,truncated:false});
  assert.equal(url,'https://api.github.com/graphql');batches++;
  const data={};for(const m of JSON.parse(init.body).query.matchAll(/(f\d+):object\(oid:"([a-f0-9]{40})"\)/g))data[m[1]]=transform({...blobs.get(m[2])});
  return Response.json({data:{repository:data}});
 };
 return {fetcher,counts:()=>({requests,batches})};
}
test('a fresh revision retrieves all 46 text files in one pinned batch and caches it',async()=>{
 const api=sourceAPI(),original=globalThis.fetch,cache=new Map();globalThis.fetch=api.fetcher;
 const env={PORTFOLIO_GITHUB_TOKEN:'synthetic-test-only',PORTFOLIO_DATA:{get:async k=>cache.has(k)?{json:async()=>JSON.parse(cache.get(k))}:null,put:async(k,v)=>cache.set(k,v)}};
 try{
  const source=await loadSource(env);assert.deepEqual(source.files,fixture.files);assert.equal(source.commit,commit);assert.deepEqual(api.counts(),{requests:3,batches:1});
  assert.deepEqual((await loadSource(env)).files,fixture.files);assert.deepEqual(api.counts(),{requests:4,batches:1});
 }finally{globalThis.fetch=original;}
});
test('incomplete, binary, changed or truncated source batches fail closed',async()=>{
 const original=globalThis.fetch;
 try{for(const transform of [b=>({...b,isTruncated:true}),b=>({...b,isBinary:true}),b=>({...b,oid:'d'.repeat(40)}),b=>({...b,text:b.text+'!'}),()=>null]) {
  const api=sourceAPI(transform);globalThis.fetch=api.fetcher;
  await assert.rejects(loadSource({PORTFOLIO_GITHUB_TOKEN:'synthetic-test-only'},commit),/source blob/);
 }}finally{globalThis.fetch=original;}
});

test('snapshots cached by an older loader are refreshed when a source type is introduced',async()=>{
 const api=sourceAPI(),original=globalThis.fetch,old=structuredClone(fixture);
 old.commit=commit;delete old.files['design-system/components/inline-text.mjs'];
 let cached=JSON.stringify(old);globalThis.fetch=api.fetcher;
 const env={PORTFOLIO_GITHUB_TOKEN:'synthetic-test-only',PORTFOLIO_DATA:{get:async()=>({json:async()=>JSON.parse(cached)}),put:async(k,v)=>{cached=v}}};
 try{
  const source=await loadSource(env);assert.equal(source.files['design-system/components/inline-text.mjs'],fixture.files['design-system/components/inline-text.mjs']);
  assert.equal(source.schemaVersion,2);assert.deepEqual(api.counts(),{requests:3,batches:1});
  await loadSource(env);assert.deepEqual(api.counts(),{requests:4,batches:1});
 }finally{globalThis.fetch=original;}
});


test('cold batching works in the deployed Workers compatibility runtime',async()=>{
 const tree=[],blobs={};
 for(const [p,text]of Object.entries(fixture.files)) {
  const size=Buffer.byteLength(text),sha=createHash('sha1').update('blob '+size+'\0').update(text).digest('hex');
  tree.push({path:prefix+p,type:'blob',mode:'100644',sha,size});blobs[sha]={oid:sha,byteSize:size,isBinary:false,isTruncated:false,text};
 }
 for(const [p,a]of Object.entries(fixture.assets))if(!a.key)tree.push({path:prefix+p,type:'blob',mode:'100644',sha:a.sha256.slice(0,40),size:a.size});
 const runtime=new Miniflare(convertV4MiniflareOptions({workers:[
  {name:'loader',compatibilityDate:'2026-11-12',outboundService:'github',bindings:{PORTFOLIO_GITHUB_TOKEN:'synthetic-test-only'},modules:[
   {type:'ESModule',path:'entry.mjs',contents:`import {loadSource} from './source.mjs';export default {async fetch(r,env){try{const s=await loadSource(env);return Response.json({files:Object.keys(s.files).length,commit:s.commit})}catch(e){return new Response(e.message,{status:500})}}}`},
   {type:'ESModule',path:'source.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/source.mjs',import.meta.url),'utf8')},
   {type:'ESModule',path:'video.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/video.mjs',import.meta.url),'utf8')},
   {type:'ESModule',path:'model.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/model.mjs',import.meta.url),'utf8')},
   {type:'ESModule',path:'alignment.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/alignment.mjs',import.meta.url),'utf8')},
   {type:'ESModule',path:'visual.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/visual.mjs',import.meta.url),'utf8')},
   {type:'ESModule',path:'text.mjs',contents:(await readFile(new URL('../sites/personal/src/portfolio/design-system/components/inline-text.mjs',import.meta.url),'utf8'))},
   {type:'ESModule',path:'features.mjs',contents:await readFile(new URL('../sites/personal/src/portfolio/lib/features.mjs',import.meta.url),'utf8')},
  ]},
  {name:'github',modules:true,bindings:{tree,blobs,commit},script:`let n=0;export default {async fetch(r,env){if(++n>3)return new Response('Request budget exceeded',{status:429});if(r.url.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:env.commit}});if(r.url.includes('/git/trees/'))return Response.json({tree:env.tree,truncated:false});if(r.url!=='https://api.github.com/graphql')return new Response(null,{status:404});const query=(await r.json()).query,data={};for(const m of query.matchAll(/(f\\d+):object\\(oid:"([a-f0-9]{40})"\\)/g))data[m[1]]=env.blobs[m[2]];return Response.json({data:{repository:data}})}}`},
 ]}));
 try{const response=await runtime.dispatchFetch('https://studio-test.invalid/');assert.equal(response.status,200,await response.clone().text());assert.deepEqual(await response.json(),{files:Object.keys(fixture.files).length,commit});}finally{await runtime.dispose();}
});
