import {publicMediaURL,validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';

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
export async function uploadAssets(env,source) {
  if(!env.PORTFOLIO_DATA)return source;
  const assets={...source.assets};let cursor;
  do {const page=await env.PORTFOLIO_DATA.list({prefix:'draft-media/',include:['customMetadata'],limit:500,cursor});
    for(const x of page.objects) {const m=x.customMetadata;if(m?.path&&m.sha256) {const a={key:x.key,sha256:m.sha256,type:m.type,size:x.size};validateCloudMedia(m.path,a);assets[m.path]={...a,url:publicMediaURL(a)};}}
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  return {...source,assets};
}
