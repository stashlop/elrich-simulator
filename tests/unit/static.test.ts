import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import type { AddressInfo } from 'node:net';
import { serveStatic } from '../../server/src/static';

test('files are served compressed, revalidated, in ranges and never from outside the folder', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'elrich-')), root = path.join(base, 'client'), js = 'let a=1;'.repeat(500), snd = Buffer.from('0123456789'); fs.mkdirSync(path.join(root, 'build'), { recursive: true }); fs.writeFileSync(path.join(base, 'secret.txt'), 'no'); fs.mkdirSync(path.join(base, 'client-old')); fs.writeFileSync(path.join(base, 'client-old/x.js'), 'no');
  fs.writeFileSync(path.join(root, 'index.html'), '<p>hi'); fs.writeFileSync(path.join(root, 'build/a.js'), js); fs.writeFileSync(path.join(root, 'build/a.js.br'), zlib.brotliCompressSync(js)); fs.writeFileSync(path.join(root, 's.ogg'), snd);
  const s = http.createServer((q, r) => void serveStatic(root, decodeURIComponent(q.url!), q, r)).listen(0, '127.0.0.1'); await new Promise(r => s.once('listening', r));
  const get = (p: string, headers: Record<string, string> = {}) => new Promise<{ s: number; h: http.IncomingHttpHeaders; b: Buffer }>((ok, no) => http.get({ port: (s.address() as AddressInfo).port, host: '127.0.0.1', path: p, headers }, r => { const c: Buffer[] = []; r.on('data', d => c.push(d)); r.on('end', () => ok({ s: r.statusCode!, h: r.headers, b: Buffer.concat(c) })); }).on('error', no));
  try {
    const z = await get('/build/a.js', { 'accept-encoding': 'gzip, br' }); assert.equal(z.h['content-encoding'], 'br'); assert.equal(zlib.brotliDecompressSync(z.b).toString(), js); assert.match(z.h['cache-control']!, /immutable/); const plain = await get('/build/a.js'); assert.equal(plain.h['content-encoding'], undefined); assert.equal(plain.b.toString(), js);
    const again = await get('/build/a.js', { 'if-none-match': 'W/' + z.h.etag! }); assert.equal(again.s, 304); assert.equal(again.b.length, 0); const part = await get('/s.ogg', { range: 'bytes=2-4' }); assert.equal(part.s, 206); assert.equal(part.b.toString(), '234'); assert.equal((await get('/s.ogg', { range: 'bytes=50-' })).s, 416);
    assert.equal((await get('/')).b.toString(), '<p>hi'); assert.equal((await get('/nope.js')).s, 404); for (const p of ['/%2e%2e/secret.txt', '/..%5csecret.txt', '/%2e%2e/client-old/x.js']) { const r = await get(p); assert.ok(r.s >= 400 && !r.b.includes('no') || r.s === 404, p + ' ' + r.s); }
  } finally { s.close(); fs.rmSync(base, { recursive: true, force: true }); }
});
