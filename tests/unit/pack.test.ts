import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
// @ts-expect-error a plain script without types
import { packModel } from '../../scripts/pack-model.mjs';

const EXT = 'EXT_meshopt_compression'; type View = { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; extensions?: Record<string, { byteOffset: number; byteLength: number; byteStride: number; count: number; mode: string }> };
const read = (b: Buffer) => { const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()) as { bufferViews: View[]; buffers: { byteLength: number }[]; accessors: unknown; meshes: unknown; extensionsRequired: string[] }; return { j, bin: b.subarray(28 + n) }; };

test('a packed model is much smaller and unpacks to the same bytes', async () => {
  await MeshoptDecoder.ready; const file = fs.readFileSync('public/assets/models/people_f_lod.glb'), small: Buffer = await packModel(file), a = read(file), b = read(small); assert.ok(small.length < file.length * 0.6, `${small.length} of ${file.length}`); assert.equal(small.readUInt32LE(8), small.length); assert.equal(b.bin.length, b.j.buffers[0].byteLength); assert.deepEqual(b.j.accessors, a.j.accessors); assert.deepEqual(b.j.meshes, a.j.meshes); assert.ok(b.j.extensionsRequired.includes(EXT));
  a.j.bufferViews.forEach((v, i) => { const w = b.j.bufferViews[i], e = w.extensions?.[EXT], was = a.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); let now: Buffer = b.bin.subarray(w.byteOffset ?? 0, (w.byteOffset ?? 0) + w.byteLength); if (e) { assert.equal(e.byteOffset % 4, 0); assert.equal(w.buffer, 1); const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, b.bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode); now = Buffer.from(out); } assert.equal(Buffer.compare(was, now), 0, `part ${i}`); });
  assert.equal(await packModel(small), small, 'packing it again changes nothing');
});
