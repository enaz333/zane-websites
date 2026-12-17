import {publicMediaURL,validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';

// Only the generated public allowlist calls this helper. Studio never uses shared cache.
export async function publicObject(request,bucket,media,ctx,cache=globalThis.caches?.default) {
  const range=request.headers.get('Range'),url=new URL(request.url);
  url.search=''; // Tracking parameters must not multiply cached copies.
  if(range)url.searchParams.set('portfolio-range',range);
  const key=new Request(url,{method:'GET'});
  let hit;
  try {hit=await cache?.match(key);}catch{} // Cache failures must not break the portfolio.
  if(hit&&(!request.headers.has('If-Range')||request.headers.get('If-Range')===hit.headers.get('ETag'))) {
    const headers=new Headers(hit.headers),contentRange=headers.get('X-Portfolio-Content-Range');
    headers.delete('X-Portfolio-Content-Range');
    if(request.headers.get('If-None-Match')===headers.get('ETag'))return new Response(null,{status:304,headers});
    if(contentRange)headers.set('Content-Range',contentRange);
    return new Response(request.method==='HEAD'?null:hit.body,{status:contentRange?206:200,headers});
  }
  const response=await rangedObject(request,bucket,media.key,media.type);
  // Cache bounded full images or exact byte-range bodies; never fetch the whole map to warm cache.
  // Cloudflare cannot cache a 206 response, so store its bytes as 200 under a range-specific key.
  if(cache&&request.method==='GET'&&(range?response.status===206:response.status===200)&&Number(response.headers.get('Content-Length'))<=10*1024*1024) {
    const headers=new Headers(response.headers),contentRange=headers.get('Content-Range');
    if(contentRange){headers.set('X-Portfolio-Content-Range',contentRange);headers.delete('Content-Range');}
    const pending=cache.put(key,new Response(response.clone().body,{headers})).catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(pending);else await pending;
  }
  return response;
}

export async function rangedObject(request,bucket,key,type,privateResponse=false) {
  const head=await bucket?.head(key);
  if(!head)return new Response('Media unavailable.',{status:404});
  const headers=new Headers({'Content-Type':type,'Accept-Ranges':'bytes','ETag':head.httpEtag,'Cache-Control':privateResponse?'private, no-store':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'});
  if(request.headers.get('If-None-Match')===head.httpEtag)return new Response(null,{status:304,headers});
  let range,status=200,length=head.size;
  const raw=request.headers.get('Range');
  if(raw&&(!request.headers.get('If-Range')||request.headers.get('If-Range')===head.httpEtag)) {
    const m=/^bytes=(\d*)-(\d*)$/.exec(raw);
    let start,end;
    if(m&&(m[1]||m[2])) {start=m[1]?Number(m[1]):Math.max(0,head.size-Number(m[2]));end=m[1]&&m[2]?Math.min(Number(m[2]),head.size-1):head.size-1;}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=head.size||end<start) {headers.set('Content-Range',`bytes */${head.size}`);return new Response(null,{status:416,headers});}
    range={offset:start,length:end-start+1};status=206;length=range.length;headers.set('Content-Range',`bytes ${start}-${end}/${head.size}`);
  }
  headers.set('Content-Length',String(length));
  if(request.method==='HEAD')return new Response(null,{status,headers});
  const object=await bucket.get(key,range?{range}:undefined);
  if(!object||!('body' in object))return new Response('Media unavailable.',{status:404});
  return new Response(object.body,{status,headers});
}

// Static Assets can return a whole MP4 for a range request. Browsers then
// treat the video as a non-seekable stream. Do not buffer the film per viewer.
export function seekableVideo(request, response, assetSize) {
  const size = Number(response.headers.get('Content-Length') ?? assetSize);
  if (response.status !== 200 || !Number.isSafeInteger(size) || size <= 0 ||
      response.headers.get('Content-Encoding') ||
      response.headers.get('Content-Type')?.split(';')[0] !== 'video/mp4') return response;

  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  const range = request.headers.get('Range');
  const validator = request.headers.get('If-Range');
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range || '');
  if (request.method === 'HEAD' || !match || (!match[1] && !match[2]) ||
      (validator && validator !== headers.get('ETag'))) {
    return new Response(response.body, {headers});
  }

  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || start >= size) {
    response.body?.cancel().catch(() => {});
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    return new Response(null, {status: 416, headers});
  }

  const length = end - start + 1;
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(length));
  // Forward the usual bytes=0- request without copying any chunks.
  let body = response.body;
  if (length !== size) {
    let offset = 0;
    body = body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        const next = offset + chunk.byteLength;
        if (next > start) controller.enqueue(chunk.subarray(Math.max(0, start - offset), end + 1 - offset));
        offset = next;
        if (offset > end) controller.terminate();
      },
    })).pipeThrough(new FixedLengthStream(length));
  }
  return new Response(body, {status: 206, headers});
}

// Strip metadata and reject executable/unsupported uploads. Decoding/resizing is performed in the browser.
export function sanitizeJPEG(input) {
  const bytes=new Uint8Array(input);if(bytes.length<4||bytes.length>10*1024*1024||bytes[0]!==255||bytes[1]!==216)throw Error('Upload a JPEG web derivative smaller than 10 MB.');
  const segments=[bytes.slice(0,2)];let i=2,dimensions,sawScan=false;
  while(i<bytes.length) {
    if(bytes[i]!==255)throw Error('Invalid JPEG.');const marker=bytes[i+1];
    if(marker===0xda) {if(!dimensions)throw Error('JPEG dimensions missing.');segments.push(bytes.slice(i));sawScan=true;break;}
    if(marker===0xd9)throw Error('JPEG image data missing.');
    const n=(bytes[i+2]<<8)|bytes[i+3];if(n<2||i+2+n>bytes.length)throw Error('Invalid JPEG segment.');
    if([0xc0,0xc1,0xc2].includes(marker)) {const height=(bytes[i+5]<<8)|bytes[i+6],width=(bytes[i+7]<<8)|bytes[i+8];if(!width||!height||width*height>50_000_000||width>2400||height>2400)throw Error('Resize the web image to at most 2400 pixels.');dimensions={width,height};}
    if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)segments.push(bytes.slice(i,i+2+n));i+=2+n;
  }
  if(!dimensions||!sawScan||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Invalid JPEG image.');
  const out=new Uint8Array(segments.reduce((n,s)=>n+s.length,0));let offset=0;for(const s of segments){out.set(s,offset);offset+=s.length;}return out;
}
// A newly imported derivative may not be in the pinned GitHub manifest yet.
// Check only its exact object, with the same path and metadata rules as the inventory.
export async function uploadedAsset(bucket,path) {
  const photo=/^projects\/([a-z0-9-]+)\/assets\/web\/import-([a-f0-9]{64})\.jpg$/.exec(path);
  const opening=/^site\/homepage\/assets\/import-([a-f0-9]{64})\.(mp4|jpg)$/.exec(path);
  if(!photo&&!opening)return;
  const key=photo?`draft-media/${photo[1]}/${photo[2]}.jpg`:
    `${opening[2]==='mp4'?'draft-video':'draft-posters'}/${opening[1]}.${opening[2]}`;
  const object=await bucket.head(key),meta=object?.customMetadata;
  if(meta?.path!==path)return;
  const asset={key,size:object.size,sha256:meta.sha256,type:meta.type};
  validateCloudMedia(path,asset);
  return asset;
}

export async function uploadAssets(env,source) {
  if(!env.PORTFOLIO_DATA)return source;
  const assets={...source.assets};let cursor;
  for(const namespace of ['draft-media/','draft-video/','draft-posters/']) {do {const page=await env.PORTFOLIO_DATA.list({prefix:namespace,include:['customMetadata'],limit:500,cursor});
    for(const x of page.objects) {
      const m=x.customMetadata;if(!m?.path||!m.sha256)continue;
      const a={key:x.key,sha256:m.sha256,type:m.type,size:x.size};
      // An unrelated incomplete upload must never disable the editor. Missing
      // references still fail model validation before preview, save or publish.
      try {validateCloudMedia(m.path,a);} catch {continue;}
      assets[m.path]={...a,url:publicMediaURL(a)};
    }
    if(page.truncated&&(!page.cursor||page.cursor===cursor))throw Object.assign(Error('The upload inventory was incomplete. Please try again.'),{status:503});
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);}
  return {...source,assets};
}

// A text edit needs no upload inventory. Only check uncommitted derivatives
// referenced by this preview, using the media route's exact metadata checks.
export async function previewAssets(env,source,data) {
  const paths=new Set();
  function add(prefix,value) {
    if(typeof value!=='string'||!/^assets\/(?:web\/)?import-/.test(value))return;
    const path=prefix+value;
    if(!Object.hasOwn(source.assets,path))paths.add(path);
  }
  const opening=data.opening??JSON.parse(source.files['site/homepage/opening.json']);
  for(const path of [opening.video,opening.poster,opening.philosophy?.photo])add('site/homepage/',path);
  for(const project of data.projects??[]) {
    const prefix='projects/'+project.slug+'/';
    for(const photo of [...(project.gallery??[]),...Object.values(project.photoPlacements??{})]) {
      for(const path of [photo.src,photo.mobileSrc,photo.thumbSrc])add(prefix,path);
    }
    for(const edit of Object.values(project.editorialEdits??{}))add(prefix,edit.image?.src);
  }
  if(!paths.size)return source;
  // A batch import can name hundreds of photos. Limit parallel requests and
  // use the ordinary paginated inventory for these large selections.
  if(paths.size>6)return uploadAssets(env,source);
  const assets={...source.assets};
  await Promise.all([...paths].map(async path=>{
    const asset=await uploadedAsset(env.PORTFOLIO_DATA,path);
    if(asset)assets[path]={...asset,url:publicMediaURL(asset)};
  }));
  return {...source,assets};
}
