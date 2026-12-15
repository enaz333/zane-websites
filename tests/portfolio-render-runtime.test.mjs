import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {editorSource} from './portfolio-editor.fixture.mjs';

// Test the formatter actually delivered by the bundled Worker, in a fresh
// browser-like JavaScript scope with none of the Worker's bundler helpers.
function browserFormatter(html) {
 const start=html.indexOf('const formatText=')+'const formatText='.length;
 const end=html.indexOf('const CSS_TEXT=',start);
 assert(start>='const formatText='.length&&end>start,'Card formatter is present');
 return runInNewContext(html.slice(start,end).trim().replace(/;$/,'').replace(/^/,'(')+')');
}

test('production-bundled Studio previews and downloads deliver a self-contained text formatter',async()=>{
 const source=await editorSource();source.commit='a'.repeat(40);
 for(const [path,asset]of Object.entries(source.assets))Object.assign(asset,{key:'fixture/'+path,type:asset.type??'image/jpeg'});
 const previous=structuredClone(source);previous.commit='c'.repeat(40);delete previous.files['design-system/components/inline-text.mjs'];
 const bundle=await build({stdin:{contents:`import {studioHandler} from './workers/portfolio-studio.mjs';const studio=studioHandler(async()=>true);export default {fetch(r,env){return studio(r,env)}}`,resolveDir:process.cwd(),sourcefile:'render-runtime-fixture.mjs'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',keepNames:true});
 const runtime=new Miniflare(convertV4MiniflareOptions({workers:[{name:'studio',compatibilityDate:'2026-11-12',modules:true,script:bundle.outputFiles[0].text,r2Buckets:['PORTFOLIO_DATA'],bindings:{PORTFOLIO_FIXTURE_SOURCE:source,PORTFOLIO_FIXTURE_HISTORY:{[source.commit]:source,[previous.commit]:previous}}}]}));
 try {
  const origin='https://zanegiordano.com/studio';
  const state=await (await runtime.dispatchFetch(origin+'/api/state')).json();
  const payload={revision:state.revision,projects:state.projects,order:state.order,opening:state.opening,layout:state.layout};
  payload.projects[0].description='First line\n**Bold** and *italic*.';
  const post=(path,body)=>runtime.dispatchFetch(origin+path,{method:'POST',headers:{Origin:'https://zanegiordano.com','X-Portfolio-Studio':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
  const check=html=>{
   assert.doesNotMatch(html,/umami\.is|_exploration\/(?:banner|analytics)\.mjs/,'Studio previews and exports never load analytics');
   const format=browserFormatter(html);
   assert.equal(format('First line\n**Bold** and *italic*.'),'First line<br><strong>Bold</strong> and <em>italic</em>.');
   assert.equal(format('<script>alert(1)</script>'),'&lt;script&gt;alert(1)&lt;/script&gt;');
  };
  for(const project of state.projects){
   const response=await post('/api/preview',{...payload,section:'projects',selected:project.slug});
   assert.equal(response.status,200,await response.clone().text());check((await response.json()).html);
  }
  for(const section of ['projects','full']){
   const response=await post('/api/preview',{...payload,section});assert.equal(response.status,200);check((await response.json()).html);
  }
  const standalone=await runtime.dispatchFetch(origin+'/view/'+state.projects[0].slug);
  assert.equal(standalone.status,200);check(await standalone.text());
  const bucket=await runtime.getR2Bucket('PORTFOLIO_DATA');
  for(const asset of Object.values(source.assets))await bucket.put(asset.key,new Uint8Array([1,2,3]));
  const download=await post('/api/download',{...payload,scope:'project',selected:state.projects[0].slug});
  assert.equal(download.status,200,await download.clone().text());check(await download.text());
  const zip=await post('/api/download',{...payload,scope:'all'});
  assert.equal(zip.status,200,await zip.clone().text());
  const pages=JSON.parse(execFileSync('python3',['-c',"import io,json,sys,zipfile;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None;print(json.dumps([z.read(p).decode() for p in z.namelist() if p.endswith('.html')]))"],{input:Buffer.from(await zip.arrayBuffer()),maxBuffer:16*1024*1024}));
  assert.equal(pages.length,1+payload.projects.filter(p=>!p.hidden&&p.status!=='archived').length);pages.forEach(check);
  const pinned={...payload,revision:'older-browser-revision',sourceCommit:previous.commit};
  const oldPreview=await post('/api/preview',{...pinned,section:'projects',selected:state.projects[0].slug});
  assert.equal(oldPreview.status,200,await oldPreview.clone().text());check((await oldPreview.json()).html);
  const oldDownload=await post('/api/download',{...pinned,scope:'project',selected:state.projects[0].slug});
  assert.equal(oldDownload.status,200,await oldDownload.clone().text());check(await oldDownload.text());
  assert.equal((await post('/api/publish',pinned)).status,409,'Old browser state still cannot publish over newer source');
 }finally{await runtime.dispose()}
});
