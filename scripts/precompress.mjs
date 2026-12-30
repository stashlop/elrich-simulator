// Packs the models and compresses the built client once, so the game server never has to do it while a match is running.
import fs from 'node:fs/promises'; import path from 'node:path'; import { promisify } from 'node:util'; import zlib from 'node:zlib'; import { packModel } from './pack-model.mjs';
const br = promisify(zlib.brotliCompress), gz = promisify(zlib.gzip), root = 'dist/client';
const files = (await fs.readdir(root, { recursive: true, withFileTypes: true })).filter(f => f.isFile() && /\.(js|css|html|json|svg|glb|hdr|wav)$/.test(f.name)).map(f => path.join(f.parentPath, f.name));
let a = 0, b = 0; const one = async f => { let d = await fs.readFile(f); if (f.endsWith('.glb')) { const p = await packModel(d); if (p !== d) await fs.writeFile(f, d = p); } const z = await br(d, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: d.length > 3e5 && !/\.js$/.test(f) ? 7 : 10, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: d.length } }); a += d.length; b += Math.min(z.length, d.length); if (z.length < d.length * 0.95) { await fs.writeFile(f + '.br', z); await fs.writeFile(f + '.gz', await gz(d, { level: 9 })); } };
await Promise.all([0, 1, 2, 3].map(async () => { for (let f; (f = files.pop());) await one(f); }));
console.log(`precompressed ${(a / 1e6).toFixed(1)} MB to ${(b / 1e6).toFixed(1)} MB`);
