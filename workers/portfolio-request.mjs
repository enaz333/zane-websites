export async function readBytes(request, max) {
  function tooLarge() {
    return Object.assign(new Error('Upload exceeds the size limit.'), {status: 413});
  }
  if (Number(request.headers.get('Content-Length')) > max) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new Error('A request body is required.');
  const chunks = [];
  let length = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJSON(request, max = 2 * 1024 * 1024) {
  const bytes = await readBytes(request, max);
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
}
