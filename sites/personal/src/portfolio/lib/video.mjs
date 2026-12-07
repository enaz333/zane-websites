// Shared browser/server validation. This parses metadata; the browser also decodes
// an actual frame before upload. No transcoding and no browser-supplied codec trust.
export const MAX_VIDEO_BYTES=32*1024*1024;
export const MAX_POSTER_BYTES=1024*1024;
const fail=message=>{throw Error(message);};
const type=(b,p)=>String.fromCharCode(...b.subarray(p,p+4));
export function inspectMP4(input) {
 const b=input instanceof Uint8Array?input:new Uint8Array(input),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length<32||b.length>MAX_VIDEO_BYTES)fail('Choose an MP4 no larger than 32 MiB.');
 let count=0;
 function boxes(start,end) {
  const out=[];for(let p=start;p<end;) {
   if(++count>20000||end-p<8)fail('Invalid or overly complex MP4 structure.');
   let size=v.getUint32(p),header=8;if(size===1){if(end-p<16)fail('Invalid MP4 box.');size=Number(v.getBigUint64(p+8));header=16;}else if(size===0)size=end-p;
   if(!Number.isSafeInteger(size)||size<header||p+size>end)fail('The MP4 is incomplete or damaged.');
   out.push({type:type(b,p+4),start:p+header,end:p+size});p+=size;
  }return out;
 }
 const child=(x,name)=>boxes(x.start,x.end).find(x=>x.type===name);
 const top=boxes(0,b.length),ftyp=top.find(x=>x.type==='ftyp'),moov=top.find(x=>x.type==='moov');
 if(!ftyp||ftyp.end-ftyp.start<8||!moov||!top.some(x=>x.type==='mdat'&&x.end>x.start))fail('Use an MP4 file, not MOV, WebM or another container.');
 const brands=[];for(let p=ftyp.start;p+4<=ftyp.end;p+=4)if(p!==ftyp.start+4)brands.push(type(b,p));
 if(brands.includes('qt  ')||!brands.some(x=>['isom','iso2','iso3','iso4','iso5','iso6','mp41','mp42','avc1','M4V '].includes(x)))fail('Export a standard MP4 with H.264 video and optional AAC-LC audio.');
 let video=null,audio=null;
 function aac(esds) {
  if(!esds)fail('AAC audio configuration is missing.');let objectType=null,aot=null;
  function descriptors(start,end,depth=0) {
   if(depth>5)fail('Invalid audio configuration.');
   for(let p=start;p<end;) {
    const tag=b[p++];let n=0,k=0,z;do{if(p>=end||++k>4)fail('Invalid audio descriptor.');z=b[p++];n=n*128+(z&127);}while(z&128);
    const stop=p+n;if(stop>end)fail('Invalid audio descriptor length.');
    if(tag===3){if(n<3)fail('Invalid AAC stream.');const flags=b[p+2];let q=p+3;if(flags&128)q+=2;if(flags&64){if(q>=stop)fail('Invalid AAC stream.');q+=1+b[q];}if(flags&32)q+=2;if(q>stop)fail('Invalid AAC stream.');descriptors(q,stop,depth+1);}
    if(tag===4){if(n<13)fail('Invalid AAC decoder.');objectType=b[p];descriptors(p+13,stop,depth+1);}
    if(tag===5){if(n<2)fail('Invalid AAC configuration.');aot=b[p]>>3;}
    p=stop;
   }
  }
  descriptors(esds.start+4,esds.end);
  if(objectType!==0x40||aot!==2)fail('Use AAC-LC audio, or export the MP4 without audio.');
  return 'mp4a.40.2';
 }
 for(const trak of boxes(moov.start,moov.end).filter(x=>x.type==='trak')) {
  const mdia=child(trak,'mdia');if(!mdia)fail('Invalid MP4 track.');const handler=child(mdia,'hdlr');if(!handler||handler.end-handler.start<12)fail('Invalid MP4 handler.');const kind=type(b,handler.start+8);
  if(!['vide','soun'].includes(kind))continue;
  const minf=child(mdia,'minf'),stbl=minf&&child(minf,'stbl'),stsd=stbl&&child(stbl,'stsd');
  if(!stsd||stsd.end-stsd.start<8||v.getUint32(stsd.start+4)!==1)fail('Use one codec per MP4 track.');
  const entries=boxes(stsd.start+8,stsd.end);if(entries.length!==1)fail('Invalid MP4 codec table.');const e=entries[0];
  if(kind==='vide') {
   if(video||!['avc1','avc3'].includes(e.type)||e.end-e.start<78)fail('Use one H.264 video track. HEVC/H.265, AV1 and other codecs need an H.264 export.');
   const config=boxes(e.start+78,e.end).find(x=>x.type==='avcC');
   if(!config||config.end-config.start<7||b[config.start]!==1||![66,77,100].includes(b[config.start+1])||b[config.start+3]>52)fail('Use 8-bit H.264 Baseline, Main or High profile, up to level 5.2.');
   const width=v.getUint16(e.start+24),height=v.getUint16(e.start+26);
   if(!width||!height||width>4096||height>2160||width*height>4096*2160)fail('Export the video at 4K or smaller.');
   const codec=e.type+'.'+Array.from(b.subarray(config.start+1,config.start+4),x=>x.toString(16).padStart(2,'0')).join('');video={width,height,codec};
  } else {
   if(audio||e.type!=='mp4a'||e.end-e.start<28)fail('Use one AAC-LC audio track or no audio.');
   if(v.getUint16(e.start+8)!==0)fail('Export standard AAC-LC audio.');
   audio=aac(boxes(e.start+28,e.end).find(x=>x.type==='esds'));
  }
 }
 if(!video)fail('The MP4 has no supported H.264 video track.');
 return {...video,audio,mime:`video/mp4; codecs="${video.codec}${audio?', '+audio:''}"`};
}
