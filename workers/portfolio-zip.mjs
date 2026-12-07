// Streaming ZIP (stored entries, UTF-8, data descriptors). No archive or image is buffered in full.
const enc=new TextEncoder();
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
const header=(size,fn)=>{const a=new Uint8Array(size);fn(new DataView(a.buffer));return a;};
export function zipResponse(entries) {
  async function* zip() {
    const central=[];let offset=0;
    for await(const entry of entries) {
      const name=enc.encode(entry.name);if(entry.name.startsWith('/')||entry.name.split('/').includes('..')||name.length>65535)throw Error('Invalid export path.');
      const start=offset;const local=header(30,d=>{d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x808,true);d.setUint16(26,name.length,true);});
      yield local;yield name;offset+=local.length+name.length;
      const value=await entry.body();let stream;
      if(typeof value==='string')stream=new Blob([value]).stream();else if(value instanceof Uint8Array)stream=new Blob([value]).stream();else stream=value;
      let crc=0xffffffff,size=0;const reader=stream.getReader();try{for(;;){const {value:chunk,done}=await reader.read();if(done)break;size+=chunk.length;if(size>0xffffffff)throw Error('Export file is too large.');for(const b of chunk)crc=table[(crc^b)&255]^(crc>>>8);yield chunk;offset+=chunk.length;}}finally{reader.releaseLock();}
      crc=(crc^0xffffffff)>>>0;const descriptor=header(16,d=>{d.setUint32(0,0x08074b50,true);d.setUint32(4,crc,true);d.setUint32(8,size,true);d.setUint32(12,size,true);});yield descriptor;offset+=16;
      const record=header(46,d=>{d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x808,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,start,true);});central.push(record,name);
    }
    const centralStart=offset;for(const b of central){yield b;offset+=b.length;}
    yield header(22,d=>{d.setUint32(0,0x06054b50,true);d.setUint16(8,central.length/2,true);d.setUint16(10,central.length/2,true);d.setUint32(12,offset-centralStart,true);d.setUint32(16,centralStart,true);});
  }
  const it=zip();return new Response(new ReadableStream({async pull(controller){try{const {value,done}=await it.next();if(done)controller.close();else controller.enqueue(value);}catch(e){controller.error(e);}},async cancel(){await it.return();}}),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="portfolio-preview.zip"','Cache-Control':'private, no-store'}});
}
