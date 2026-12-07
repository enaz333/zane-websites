import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {loadLocal,portfolioRoot} from '../scripts/build_portfolio.mjs';
import {digest} from '../sites/personal/src/portfolio/lib/source.mjs';
test('MP4 upload, R2 SHA256 checksums, range playback and stale writes work in the deployed Workers runtime',async()=>{
 const source=await loadLocal();source.commit='a'.repeat(40);
 const bundle=await build({stdin:{contents:`import {studioHandler} from './workers/portfolio-studio.mjs';const studio=studioHandler(async()=>true);export default {fetch(r,env){return studio(r,env)}}`,resolveDir:process.cwd(),sourcefile:'runtime-fixture.mjs'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
 const runtime=new Miniflare(convertV4MiniflareOptions({workers:[{name:'studio',compatibilityDate:'2026-11-12',modules:true,script:bundle.outputFiles[0].text,r2Buckets:['PORTFOLIO_DATA'],bindings:{PORTFOLIO_FIXTURE_SOURCE:source,PORTFOLIO_FIXTURE_HISTORY:{[source.commit]:source}}}]}));
 try{
 const origin='https://zanegiordano.com/studio',s=await (await runtime.dispatchFetch(origin+'/api/state')).json(),bytes=await readFile(portfolioRoot+'/site/homepage/assets/intro.mp4'),hash=await digest(bytes);
 const upload=(sha,revision=s.revision,body=bytes)=>runtime.dispatchFetch(origin+'/api/import-video',{method:'POST',headers:{Origin:'https://zanegiordano.com','X-Portfolio-Studio':'1','Content-Type':'video/mp4','X-Portfolio-Revision':revision,'X-Portfolio-SHA256':sha},body});
 assert.equal((await upload('b'.repeat(64))).status,400);const r=await upload(hash);assert.equal(r.status,200,await r.clone().text());const video=(await r.json()).video;
 const padded=Buffer.alloc(32*1024*1024);bytes.copy(padded);padded.writeUInt32BE(padded.length-bytes.length,bytes.length);padded.write('free',bytes.length+4);const paddedHash=await digest(padded),maxUpload=await upload(paddedHash,s.revision,padded);assert.equal(maxUpload.status,200,await maxUpload.clone().text());
 assert.equal((await upload(hash,'stale')).status,409);assert.equal((await upload(hash)).status,200);
 const media=await runtime.dispatchFetch(origin+'/media/site/homepage/'+video,{headers:{Range:'bytes=0-127'}});assert.equal(media.status,206);assert.equal(media.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(new Uint8Array(await media.arrayBuffer()),new Uint8Array(bytes.subarray(0,128)));
 const save=await runtime.dispatchFetch(origin+'/api/save',{method:'POST',headers:{Origin:'https://zanegiordano.com','X-Portfolio-Studio':'1','Content-Type':'application/json'},body:JSON.stringify({...s,opening:{...s.opening,video}})});assert.equal(save.status,200,await save.clone().text());
 }finally{await runtime.dispose();}
});
