const END_SIGNATURE = 0x06054b50;
const END_SIZE = 22;
const DEFLATED = 8;

function endRecord(view: DataView): number {
  for (let at = view.byteLength - END_SIZE; at >= 0; at--) if (view.getUint32(at, true) === END_SIGNATURE) return at;
  throw new Error("not a zip file");
}

async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const plain = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(plain).arrayBuffer());
}

export async function readZip(data: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const view = new DataView(data);
  const end = endRecord(view);
  const files = new Map<string, Uint8Array>();
  let entry = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const [method, size] = [view.getUint16(entry + 10, true), view.getUint32(entry + 20, true)];
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((at) => view.getUint16(entry + at, true));
    const header = view.getUint32(entry + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(data, entry + 46, nameLength));
    const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
    const bytes = new Uint8Array(data, start, size);
    files.set(name, method === DEFLATED ? await inflated(bytes) : bytes);
    entry += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}
