// Gathers what the Windows app needs: the built client, a self-contained server and an icon. Run "npm run build" in the main folder first.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), need = createRequire(path.join(root, 'package.json')), { build } = need('esbuild'), sharp = need('sharp'), out = path.join(here, 'app');
if (!fs.existsSync(path.join(root, 'dist/client/index.html'))) throw new Error('Run "npm run build" in the main folder first.');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'dist/client'), path.join(out, 'client'), { recursive: true, filter: f => !/\.(gz|br|map)$|[\\/](welcome|welcome\.html|share\.jpg)$/.test(f) }); // compressed copies only help over the internet, and the landing page is only for the website
await build({ absWorkingDir: root, entryPoints: ['server/src/index.ts'], outfile: path.join(out, 'server/index.mjs'), bundle: true, minify: true, platform: 'node', target: 'node20', format: 'esm', external: ['bufferutil', 'utf-8-validate'], banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" } });
fs.mkdirSync(path.join(here, 'build'), { recursive: true }); await sharp(path.join(root, 'public/favicon.svg'), { density: 600 }).resize(512, 512, { fit: 'contain', background: '#0000' }).png().toFile(path.join(here, 'build/icon.png'));
console.log('desktop files ready');
