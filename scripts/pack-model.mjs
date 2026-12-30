// Packs the vertices of a model with the "meshopt" extension, which the game's loader unpacks to exactly the same bytes.
// Only the built copy is packed; the files in public/ stay as they are. Pictures inside a model are left alone.
import { MeshoptEncoder } from 'meshoptimizer/encoder'; import { MeshoptDecoder } from 'meshoptimizer/decoder';
const EXT = 'EXT_meshopt_compression', four = n => (n + 3) & ~3;

/** Returns the packed file, or the same one if there is nothing to gain. */
export async function packModel(file) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]); if (file.readUInt32LE(0) !== 0x46546c67) return file; const n = file.readUInt32LE(12), j = JSON.parse(file.subarray(20, 20 + n)); if (j.extensionsUsed?.includes(EXT) || !j.bufferViews || j.buffers?.length !== 1) return file;
  const old = file.subarray(28 + n), wide = new Map(); for (const m of j.meshes ?? []) for (const p of m.primitives) if (p.indices !== undefined) { const a = j.accessors[p.indices]; if (a.bufferView !== undefined) wide.set(a.bufferView, a.componentType === 5125 ? 4 : 2); }
  const bin = []; let at = 0, gone = 0; const put = b => { const o = at; bin.push(b, Buffer.alloc(four(b.length) - b.length)); at += four(b.length); return o; };
  j.bufferViews = j.bufferViews.map((v, i) => {
    const from = v.byteOffset ?? 0, d = new Uint8Array(old.subarray(from, from + v.byteLength)), index = wide.get(i), size = index ?? v.byteStride, plain = () => ({ ...v, byteOffset: put(d) }); if (!size || size % (index ? 2 : 4) || d.length % size || d.length < 512) return plain();
    const count = d.length / size, e = index ? MeshoptEncoder.encodeIndexSequence(d, count, size) : MeshoptEncoder.encodeVertexBuffer(d, count, size), back = new Uint8Array(d.length); if (index) MeshoptDecoder.decodeIndexSequence(back, count, size, e); else MeshoptDecoder.decodeVertexBuffer(back, count, size, e); if (Buffer.compare(back, d)) throw new Error('A model does not unpack to what it was'); if (e.length > d.length * 0.95) return plain();
    const out = { ...v, buffer: 1, byteOffset: gone, extensions: { ...v.extensions, [EXT]: { buffer: 0, byteOffset: put(e), byteLength: e.length, byteStride: size, count, mode: index ? 'INDICES' : 'ATTRIBUTES' } } }; gone += four(d.length); return out;
  });
  if (!gone) return file; j.buffers = [{ byteLength: at }, { byteLength: gone, extensions: { [EXT]: { fallback: true } } }]; for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...(j[k] ?? []), EXT];
  const t = Buffer.from(JSON.stringify(j)), json = Buffer.concat([t, Buffer.alloc(four(t.length) - t.length, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); mid.writeUInt32LE(at, 0); mid.writeUInt32LE(0x004e4942, 4); return Buffer.concat([head, json, mid, ...bin]);
}
