// Turns the frames from record.ts into an MP4 with Chrome's own encoder, in real time.
// usage: npx tsx tests/e2e/encode.ts frames-dir out.mp4
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [dir, out] = process.argv.slice(2); let t = 0;
const list = [...readFileSync(dir + '/list.txt', 'utf8').matchAll(/file '(.+)'\nduration ([\d.]+)/g)].map(m => { const q = { f: m[1], t }; t += Math.min(1, +m[2]); return q; });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.route('http://frames.localhost/**', r => { const u = new URL(r.request().url()).pathname.slice(1); return u ? r.fulfill({ contentType: 'image/jpeg', body: readFileSync(`${dir}/${u}`) }) : r.fulfill({ contentType: 'text/html', body: '<canvas width=1280 height=720></canvas>' }); });
await p.goto('http://frames.localhost/'); const down = p.waitForEvent('download', { timeout: (t + 60) * 1000 });
await p.evaluate(`(async () => { const list = ${JSON.stringify(list)}, total = ${t}, c = document.querySelector('canvas'), g = c.getContext('2d'), type = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4'].find(q => MediaRecorder.isTypeSupported(q)); if (!type) throw new Error('no MP4 encoder'); const cache = new Map(), load = i => { if (i < list.length && !cache.has(i)) cache.set(i, fetch('/' + list[i].f).then(r => r.blob()).then(createImageBitmap)); return cache.get(i); }; for (let i = 0; i < 60; i++) load(i); await load(0); await load(Math.min(59, list.length - 1));
  const m = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 5e6 }), parts = []; m.ondataavailable = e => parts.push(e.data); const done = new Promise(r => m.onstop = r); g.drawImage(await load(0), 0, 0, 1280, 720); m.start(1000); const t0 = performance.now(); let i = 0, shown = -1;
  await new Promise(res => { const step = async () => { const now = (performance.now() - t0) / 1000; while (i + 1 < list.length && list[i + 1].t <= now) i++; for (let k = i; k < i + 60; k++) load(k); if (i !== shown) { const im = await load(i); g.drawImage(im, 0, 0, 1280, 720); shown = i; for (const k of cache.keys()) if (k < i) { cache.get(k).then(q => q.close()); cache.delete(k); } } if (now >= total) res(); else setTimeout(step, 12); }; step(); });
  m.stop(); await done; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' })); a.download = 'v.mp4'; a.click(); })()`);
await (await down).saveAs(out); console.log(`${list.length} frames, ${t.toFixed(1)} s, ${(list.length / t).toFixed(1)} fps, ${(readFileSync(out).length / 1048576).toFixed(1)} MB`); await b.close();
