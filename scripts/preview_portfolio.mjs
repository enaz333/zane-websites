// Loopback-only QA harness. No credentials, production data, remote writes or production auth bypass.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadLocal,portfolioRoot,root} from './build_portfolio.mjs';
import {mediaType} from '../sites/personal/src/portfolio/lib/source.mjs';
import {build as bundle} from 'esbuild';
import {rangedObject} from '../workers/portfolio-storage.mjs';
export class LocalBucket {
  objects=new Map();sequence=0;
  async put(key,value,options={}) {const old=this.objects.get(key),c=options.onlyIf;if(c?.etagMatches&&old?.etag!==c.etagMatches||c?.etagDoesNotMatch==='*'&&old)return null;const bytes=typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value);const obj={key,bytes,size:bytes.length,etag:String(++this.sequence),httpEtag:'"'+this.sequence+'"',uploaded:new Date(),customMetadata:options.customMetadata};this.objects.set(key,obj);return obj;}
  async head(key) {return this.objects.get(key)??null;}
  async get(key,options={}) {const o=this.objects.get(key);if(!o)return null;const bytes=options.range?o.bytes.slice(options.range.offset,options.range.offset+options.range.length):o.bytes;return {...o,body:new Blob([bytes]).stream(),json:async()=>JSON.parse(new TextDecoder().decode(bytes))};}
  async list({prefix=''}) {return {objects:[...this.objects.values()].filter(x=>x.key.startsWith(prefix)),truncated:false};}
}
export async function startPreview(port=8877) {
  const source=await loadLocal(),bucket=new LocalBucket();source.commit='a'.repeat(40);
  for(const [p,a]of Object.entries(source.assets)) {
    if(a.key)continue;const key='fixture/'+p;await bucket.put(key,await readFile(path.join(portfolioRoot,p)));Object.assign(a,{key,type:mediaType(p)});
  }
  const map=source.assets['projects/cicadas/assets/web/tree-map/chicago-naip.pmtiles'];
  if(process.env.PORTFOLIO_TEST_ARCHIVE)await bucket.put(map.key,await readFile(process.env.PORTFOLIO_TEST_ARCHIVE));
  const env={PORTFOLIO_DATA:bucket,PORTFOLIO_FIXTURE_SOURCE:source,PORTFOLIO_FIXTURE_HISTORY:{[source.commit]:structuredClone(source)},ASSETS:{fetch:async request=>new Response(await readFile(path.join(portfolioRoot,({'/__studio/alignment.mjs':'lib/alignment.mjs','/__studio/video.mjs':'lib/video.mjs','/__studio/exploration.html':'../../public/__studio/exploration.html'})[new URL(request.url).pathname]??'studio-hub/index.html')),{headers:{'Content-Type':'text/html'}})}};
  // Match Wrangler's default keepNames transform; unbundled previews can hide
  // production-only errors in JavaScript emitted by the Worker. This remains
  // a local synthetic fixture, never a deployable authentication bypass.
  const compiled=await bundle({stdin:{contents:"import {studioHandler} from './workers/portfolio-studio.mjs';export default studioHandler(async()=> 'synthetic-loopback-owner');",resolveDir:root,sourcefile:'loopback-studio.mjs'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',keepNames:true});
  const studio=(await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'))).default;
  const server=createServer(async(req,res)=>{
    try {
      if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)) {res.writeHead(403);res.end();return;}
      const url=new URL(req.url,'http://'+req.headers.host),headers=new Headers(req.headers);
      // Production rejects cross-origin requests. Only this fixture adapter translates the local test origin.
      if(req.method==='POST')headers.set('Origin','https://zanegiordano.com');
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=chunks.length?Buffer.concat(chunks):undefined;
      const request=new Request('https://zanegiordano.com'+url.pathname+url.search,{method:req.method,headers,body});let response;
      if(url.pathname==='/studio'||url.pathname.startsWith('/studio/'))response=await studio(request,env);
      else if(url.pathname.startsWith('/portfolio-media/'))response=await rangedObject(request,bucket,map.key,'application/octet-stream');
      else {
        const base=url.pathname.startsWith('/original/')?'/private/tmp/portfolio-original/website':path.join(root,'sites/personal/public');
        let rel=url.pathname.startsWith('/original/')?url.pathname.slice('/original'.length):url.pathname;
        // The reference build uses root-relative assets; rewrite them beneath its isolated prefix.
        const absolute=path.resolve(base,'.'+rel);if(absolute!==base&&!absolute.startsWith(base+'/'))throw Error('Unknown path.');let file=absolute;const info=await stat(file);if(info.isDirectory())file=path.join(file,'index.html');
        if(file.endsWith('.pmtiles')) {response=await rangedObject(request,bucket,map.key,'application/octet-stream');res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)for await(const chunk of response.body)res.write(chunk);res.end();return;}
        let bytes=await readFile(file);if(file.endsWith('.html')) {let html=bytes.toString();if(url.pathname.startsWith('/original/'))html=html.replaceAll('="/','="/original/');bytes=Buffer.from(html);}
        response=new Response(req.method==='HEAD'?null:bytes,{headers:{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':file.endsWith('.mjs')?'text/javascript':mediaType(file)}});
      }
      res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)for await(const chunk of response.body)res.write(chunk);res.end();
    }catch(error) {res.writeHead(404,{'Content-Type':'text/plain'});res.end('Local fixture: '+error.message);}
  });
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));console.log('Loopback QA only: http://127.0.0.1:'+port+'/studio');return {server,env};
}
if(process.argv[1]===fileURLToPath(import.meta.url))await startPreview();
