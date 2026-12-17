import {MAX_VIDEO_BYTES,MAX_POSTER_BYTES} from './video.mjs';
import {json,model,validateModel,safePath} from './model.mjs';
export const prefix='sites/personal/src/portfolio/';
export const repo='enaz333/zane-websites';
const sourceSchemaVersion=2;
export function sourceTextPath(p) {
  return p==='design-system/components/inline-text.mjs' || /^(?:site\/site-config\.json|site\/homepage\/(?:opening\.(?:json|html|css|js)|tuning\.css|work-heading\.html|footer\.html)|design-system\/(?:styles\/[^/]+\.css|components\/[^/]+\.js)|projects\/[a-z0-9-]+\/(?:project\.json|content\/[^/]+\.(?:html|css|json))|templates\/new-project\/(?:project\.json|editorial\.html|blocks\.json)|media\.json)$/.test(p);
}
export function sourceAssetPath(p) {return safePath(p)&&/^(?:projects\/[a-z0-9-]+\/assets\/web\/|site\/homepage\/assets\/)/.test(p)&&/\.(?:jpg|jpeg|png|webp|gif|avif|svg|mp4|js)$/.test(p);}
export const publicMediaURL = a => '/portfolio-media/'+a.sha256+(a.type==='application/octet-stream'?'.pmtiles':a.type==='image/jpeg'?'.jpg':a.type==='video/mp4'?'.mp4':'.bin');
export const mediaType = path => ({js:'application/javascript; charset=utf-8',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',gif:'image/gif',avif:'image/avif',mp4:'video/mp4'})[path.split('.').at(-1)]??'application/octet-stream';
export function validateCloudMedia(path,a) {
  if(!a||Object.keys(a).some(k=>!['key','sha256','size','type'].includes(k))||!Number.isSafeInteger(a.size)||a.size<1||a.size>100*1024*1024||!/^[a-f0-9]{64}$/.test(a.sha256))throw Error('Invalid cloud media metadata.');
  const match=/^projects\/([a-z0-9-]+)\/assets\/web\/import-([a-f0-9]{64})\.jpg$/.exec(path);
  const mapPath='projects/cicadas/assets/web/tree-map/chicago-naip.pmtiles',mapHash='9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7';
  if(path===mapPath&&a.key==='published/cicadas/'+mapHash+'.pmtiles'&&a.sha256===mapHash&&a.size===37455625&&a.type==='application/octet-stream')return;
  if(match&&a.sha256===match[2]&&a.key===`draft-media/${match[1]}/${match[2]}.jpg`&&a.type==='image/jpeg'&&a.size<=10*1024*1024)return;
  const opening=/^site\/homepage\/assets\/import-([a-f0-9]{64})\.(mp4|jpg)$/.exec(path);
  if(opening&&a.sha256===opening[1]&&a.key===`${opening[2]==='mp4'?'draft-video':'draft-posters'}/${opening[1]}.${opening[2]}`&&a.type===(opening[2]==='mp4'?'video/mp4':'image/jpeg')&&a.size<=(opening[2]==='mp4'?MAX_VIDEO_BYTES:MAX_POSTER_BYTES))return;
  // Other namespaces include drafts, recovery files, originals and PDFs and can never become public media.
  throw Error('Cloud media must reference an approved web derivative namespace.');
}
export async function digest(bytes) {return [...new Uint8Array(await crypto.subtle.digest('SHA-256',typeof bytes==='string'?new TextEncoder().encode(bytes):bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const upstreamError=(message,status=502)=>Object.assign(Error(message),{status});
function connectionError(error) {
  if(['AbortError','TimeoutError'].includes(error.name))return upstreamError('GitHub did not respond in time.',504);
  if(error instanceof TypeError)return upstreamError('The GitHub connection was interrupted.',503);
  if(error instanceof SyntaxError)return upstreamError('GitHub returned an unreadable response.');
  return error;
}
// The deadline covers response bodies too. A timed-out write must never be
// replayed automatically: publication reconciles it with the saved operation.
async function githubJSON(env,url,method,body) {
  if(!env.PORTFOLIO_GITHUB_TOKEN)throw upstreamError('GitHub publishing connection is not configured.');
  try {
    const response=await fetch(url,{method,redirect:'manual',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+env.PORTFOLIO_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Portfolio-Studio','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    if(!response.ok) {
      const limited=response.status===429||response.status===403&&(response.headers.get('X-RateLimit-Remaining')==='0'||response.headers.has('Retry-After'));
      if(limited||response.status>=500)throw upstreamError('GitHub is temporarily unavailable. Please try again shortly.',503);
      throw Object.assign(upstreamError(`GitHub request failed (${response.status}). Check the server connection and repository permissions.`),{upstreamStatus:response.status});
    }
    return response.status===204?null:await response.json();
  } catch(error) {throw connectionError(error);}
}
export function github(env,path,method='GET',body) {return githubJSON(env,'https://api.github.com/repos/'+repo+path,method,body);}
export async function head(env) {
  const commit=(await github(env,'/git/ref/heads/main'))?.object?.sha;
  if(!/^[a-f0-9]{40}$/.test(commit??''))throw upstreamError('GitHub returned an invalid source revision.');
  return commit;
}
async function textBlobs(env,entries) {
  const files={};
  // Bounded GraphQL batches avoid one external request per canonical file.
  for(let start=0;start<entries.length;start+=80) {
    const batch=entries.slice(start,start+80);
    const fields=batch.map((x,i)=>`f${i}:object(oid:${JSON.stringify(x.sha)}){... on Blob{oid byteSize isBinary isTruncated text}}`).join(' ');
    const query=`query{repository(owner:"enaz333",name:"zane-websites"){${fields}}}`;
    const result=await githubJSON(env,'https://api.github.com/graphql','POST',{query});
    if(result?.errors?.length||!result?.data?.repository)throw upstreamError('GitHub source batch could not be read completely.');
    for(const [i,x]of batch.entries()) {
      const blob=result.data.repository['f'+i];
      if(!blob||blob.oid!==x.sha||blob.byteSize!==x.size||blob.isBinary||blob.isTruncated||typeof blob.text!=='string'||new TextEncoder().encode(blob.text).length!==x.size)throw upstreamError('GitHub source blob was missing, truncated or changed.');
      files[x.path]=blob.text;
    }
  }
  return files;
}
// A media URL can reuse an already validated snapshot, never trigger a GitHub
// lookup of an arbitrary client-supplied ref.
export async function cachedSource(env,commit,mediaOnly=false) {
  if(!/^[a-f0-9]{40}$/.test(commit??''))return;
  const cached=await env.PORTFOLIO_DATA?.get('source-cache/'+commit+'.json');
  if(!cached)return;
  let source;
  try {source=await cached.json();} catch(error) {if(error instanceof SyntaxError)return;throw error;}
  // Older Workers can cache a new commit before its new source types are deployed.
  if(source?.schemaVersion!==sourceSchemaVersion||source.commit!==commit||!source.assets||typeof source.assets!=='object'||Array.isArray(source.assets))return;
  // Never let a damaged cache entry authorize an original, backup or draft.
  for(const path in source.assets) {
    const asset=source.assets[path];
    if(!asset||typeof asset!=='object')return;
    if(asset.key) {
      const {key,size,type,sha256}=asset;
      try {validateCloudMedia(path,{key,size,type,sha256});} catch {return;}
    }
  }
  if(mediaOnly)return source;
  if(!source.files?.['site/homepage/opening.json']||!source.revision)return;
  try {
    const order=JSON.parse(source.files['site/site-config.json']).projectOrder;
    if(!Array.isArray(order)||!order.every(slug=>source.files[`projects/${slug}/project.json`]))return;
  } catch {return;}
  return source;
}
export async function pinnedSource(env,commit,mediaOnly=false) {
  if(!commit)return loadSource(env);
  if(/^[a-f0-9]{40}$/.test(commit)) {
    if(env.PORTFOLIO_FIXTURE_SOURCE?.commit===commit)return env.PORTFOLIO_FIXTURE_SOURCE;
    const source=env.PORTFOLIO_FIXTURE_HISTORY?.[commit]??await cachedSource(env,commit,mediaOnly);
    if(source)return source;
    if(!env.PORTFOLIO_FIXTURE_SOURCE&&await head(env)===commit)return loadSource(env,commit);
  }
  throw Object.assign(Error('This preview version is unavailable. Reload to review the latest version.'),{status:409});
}
export async function loadSource(env,commit=undefined) {
  if(env.PORTFOLIO_FIXTURE_SOURCE)return env.PORTFOLIO_FIXTURE_HISTORY?.[commit]??env.PORTFOLIO_FIXTURE_SOURCE;
  commit??=await head(env);
  if(!/^[a-f0-9]{40}$/.test(commit))throw Error('Invalid source revision.');
  const cached=await cachedSource(env,commit);
  if(cached)return cached;
  const tree=await github(env,'/git/trees/'+commit+'?recursive=1');
  if(tree?.truncated||!Array.isArray(tree?.tree))throw upstreamError('GitHub source inventory is incomplete.');
  const assets={},entries=tree.tree.filter(x=>x.type==='blob'&&x.mode==='100644'&&x.path.startsWith(prefix)).map(x=>({...x,path:x.path.slice(prefix.length)}));
  const textEntries=entries.filter(x=>sourceTextPath(x.path));
  if(textEntries.length>300||textEntries.some(x=>x.size>1024*1024)||textEntries.reduce((n,x)=>n+x.size,0)>8*1024*1024)throw Error('Portfolio source exceeds safe limits.');
  const files=await textBlobs(env,textEntries);
  for(const x of entries.filter(x=>sourceAssetPath(x.path)))assets[x.path]={blob:x.sha,size:x.size,path:x.path,url:'/'+x.path.replace(/^projects\//,'').replace(/^site\/homepage\//,'shared/homepage/')};
  const media=JSON.parse(files['media.json']??'{}');
  for(const [path,a] of Object.entries(media)) {validateCloudMedia(path,a);assets[path]={...a,url:publicMediaURL(a)};}
  const revision=await digest(JSON.stringify(entries.filter(x=>sourceTextPath(x.path)||sourceAssetPath(x.path)||x.path.startsWith('lib/')).map(x=>[x.path,x.sha]).sort()));
  const source={files,assets,revision,commit,schemaVersion:sourceSchemaVersion};validateModel(model(source),source);
  // A cache fill is optional. The current request already has validated source.
  try {await env.PORTFOLIO_DATA?.put('source-cache/'+commit+'.json',json(source),{httpMetadata:{contentType:'application/json'}});}
  catch { /* Future reads can rebuild from the same GitHub commit. */ }
  return source;
}
// Reuse the Worker's own static files only when they are the exact pinned
// bytes. Check the deployment once per export, even for a many-file ZIP.
const deployed = Symbol('deployed assets');
export async function withDeployedAssets(env,source) {
  if(!env.ASSETS||env.PORTFOLIO_FIXTURE_SOURCE)return source;
  try {
    const version=await env.ASSETS.fetch(new Request('https://zanegiordano.com/portfolio-version.json',{signal:AbortSignal.timeout(3000)}));
    if(version.ok) {
      const {commit}=await version.json();
      const live=commit===source.commit?source:await cachedSource(env,commit,true);
      if(live)return {...source,[deployed]:live.assets};
    }
  } catch {} // Missing deployment metadata should only cost a cache miss.
  return source;
}
export async function sourceAsset(env,source,path,headers=undefined) {
  const a=source.assets[path];if(!a)throw Error('Unknown approved media.');
  if(a.key) {const object=await env.PORTFOLIO_DATA.get(a.key);if(!object||!('body' in object))throw Error('Cloud media is not available.');return new Response(object.body,{headers:{'Content-Type':a.type}});}
  if(!sourceAssetPath(path))throw Error('Unknown approved media.');
  let response;
  if(a.blob&&source[deployed]?.[path]?.blob===a.blob) {
    const url='https://zanegiordano.com/'+path.replace(/^projects\//,'').replace(/^site\/homepage\//,'shared/homepage/');
    try {
      const asset=await env.ASSETS.fetch(new Request(url,{headers,redirect:'manual',signal:AbortSignal.timeout(30000)}));
      if((asset.status===200||asset.status===206)&&asset.body&&!asset.headers.get('Content-Type')?.startsWith('text/html'))response=asset;
      else await asset.body?.cancel();
    } catch {} // A missing static file can still be fetched at its pinned commit.
  }
  if(!response)try {
    response=await fetch(`https://raw.githubusercontent.com/${repo}/${source.commit}/${prefix}${path}`,{redirect:'manual',headers,signal:AbortSignal.timeout(30000)});
  } catch(error) {throw connectionError(error);}
  if(!response.ok)throw upstreamError('Approved source media could not be retrieved.',response.status>=500||response.status===429?503:502);
  const responseHeaders=new Headers(response.headers);responseHeaders.set('Content-Type',mediaType(path));responseHeaders.set('X-Content-Type-Options','nosniff');return new Response(response.body,{status:response.status,headers:responseHeaders});
}
