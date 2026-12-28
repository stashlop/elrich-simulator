// Keeps the heads of the five friends from the earlier character model (Quaternius, CC0): head, eyes, brows, short hair and beard.
// Run: node scripts/heads.mjs   (reads the old model out of the project's own history)
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(execFileSync('git', ['show', '5974fc7:public/assets/models/char_male.glb'], { maxBuffer: 1 << 26 })));
for (const n of doc.getRoot().listNodes()) if (n.getMesh() && !/^(Skin_Head|Eyes|Eyebrows|Hair_Buzzed|Hair_SimpleParted|Hair_Beard)$/.test(n.getName())) n.dispose();
for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt/i.test(e.extensionName)) e.dispose();
await doc.transform(prune({ keepAttributes: true }), dequantize()); await io.write('public/assets/models/heads.glb', doc);
