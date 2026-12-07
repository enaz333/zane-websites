export class MemoryBucket {
  objects=new Map();sequence=0;
  async put(key,value,options={}) {const old=this.objects.get(key),condition=options.onlyIf;
    if(condition?.etagMatches&&old?.etag!==condition.etagMatches||condition?.etagDoesNotMatch==='*'&&old)return null;
    if(value instanceof ReadableStream)value=await new Response(value).arrayBuffer();
    const bytes=typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value);
    if(options.sha256){const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(actual!==options.sha256)throw Error('R2 checksum mismatch.');}
    const object={key,bytes,etag:String(++this.sequence),httpEtag:'"'+this.sequence+'"',size:bytes.length,uploaded:new Date(),customMetadata:options.customMetadata??{}};this.objects.set(key,object);return object;
  }
  async delete(key){for(const k of Array.isArray(key)?key:[key])this.objects.delete(k);}
  async head(key) {return this.objects.get(key)??null;}
  async get(key,options={}) {const o=this.objects.get(key);if(!o)return null;const bytes=options.range?o.bytes.slice(options.range.offset,options.range.offset+options.range.length):o.bytes;
    return {...o,body:new Blob([bytes]).stream(),json:async()=>JSON.parse(new TextDecoder().decode(bytes))};}
  async list({prefix=''}) {return {objects:[...this.objects.values()].filter(x=>x.key.startsWith(prefix)),truncated:false};}
}
