// Plays one side (Elrich by default) of a midnight match against practice bots and films the page, HUD included.
// usage: npx tsx tests/e2e/record.ts out-dir [url] [seconds] [film|stills] [role]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { World } from '../../shared/world';
import { NavGrid } from '../../shared/nav';
const [dir, url = 'http://localhost:8899', secs = '90', mode = 'film', role = 'elrich'] = process.argv.slice(2), W = 1280, H = 720; mkdirSync(dir + '/frames', { recursive: true });
const world = new World(), nav = new NavGrid(world), dest = world.dests[0], home = nav.field(dest.doorX, dest.doorZ), sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set<string>();
p.on('pageerror', e => errs.add('PAGE ' + e.stack?.slice(0, 400))); p.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
await p.addInitScript(() => localStorage.setItem('elrich.prefs.v1', JSON.stringify({ name: 'Player', quality: 'high', autoQuality: false }))); await p.goto(url + '/?debug'); await p.waitForSelector('.status[data-s=online]', { timeout: 120000 }); await sleep(1200);
const list: { f: string; t: number }[] = [], cdp = await p.context().newCDPSession(p); let on = false;
cdp.on('Page.screencastFrame', e => { void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `frames/${String(list.length).padStart(5, '0')}.jpg`; writeFileSync(`${dir}/${f}`, Buffer.from(e.data, 'base64')); list.push({ f, t: e.metadata.timestamp! }); });
const still = async (n: string) => { if (mode === 'stills') await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 86 }); };
if (mode === 'film') await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: W, maxHeight: H, everyNthFrame: 2 }); on = true; await sleep(mode === 'film' ? 3500 : 0); await still('menu');
await p.click('.dep:has-text("CREATE ROOM")'); await p.waitForSelector('.lobby'); await p.click('button:has-text("Fill empty seats")'); await p.selectOption('.card select', role); await sleep(mode === 'film' ? 2500 : 900); await still('lobby'); await p.click('button:has-text("Start game")');
await p.waitForFunction('window.__app.game', undefined, { timeout: 40000 }); await p.waitForFunction(mode !== 'stills' ? '!window.__app.game.cinematic' : 'window.__app.game.now>7.5'); await still('platform'); if (mode === 'stills') await p.keyboard.press('Space');
await p.waitForFunction('!window.__app.game.cinematic', undefined, { timeout: 40000 }); if (role !== 'elrich') await sleep(1500); await p.keyboard.down('KeyW'); const t0 = Date.now(), end = +secs * 1000; let yaw = role === 'elrich' ? Math.PI : 1.35, n = 0, dark = false, last = { x: 0, z: 0 }, stuck = 0;
while (Date.now() - t0 < end) {
  const s = await p.evaluate(() => { const g = (window as any).__app.game; return g ? { x: g.position.x, z: g.position.z, res: !!g.result, alert: g.snap?.elrich?.alert ?? 0, fps: 1000 / g.s.engine.frameMs } : null; }); if (!s || s.res) { await sleep(6500); await still('end'); break; }
  const q = nav.steer(home, s.x, s.z), want = Math.atan2(q.x - s.x, q.z - s.z), T = (Date.now() - t0) / 1000; yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * 0.3; await p.evaluate(([y, k]) => { const i = (window as any).__app.input; i.yaw = y; i.pitch = k; }, [yaw, 0.03 + Math.sin(T * 0.4) * 0.04]);
  if (Math.hypot(s.x - last.x, s.z - last.z) < 0.05) { if (++stuck > 25) { stuck = 0; await p.keyboard.press('Space', { delay: 60 }); } } else stuck = 0; last = s;
  const run = s.alert > 25 || Math.floor(T / 6) % 2 === 1; await p.keyboard[run ? 'down' : 'up']('ShiftLeft'); const off = T > end / 1000 * 0.62 && T < end / 1000 * 0.62 + 5; if (off !== dark) { dark = off; await p.keyboard.press('KeyL'); }
  if (mode === 'stills' && T > n * (+secs / 6)) { await still('walk' + n++); console.log(n, s.x.toFixed(0), s.z.toFixed(0), s.fps.toFixed(0) + ' fps', dark ? 'torch off' : ''); } await sleep(45);
}
on = false; if (list.length) { writeFileSync(`${dir}/list.txt`, list.map((q, i) => `file '${q.f}'\nduration ${Math.max(0.001, (list[i + 1]?.t ?? q.t + 0.04) - q.t).toFixed(4)}`).join('\n')); console.log(`${list.length} frames over ${(list[list.length - 1].t - list[0].t).toFixed(1)} s`); }
console.log([...errs].join('\n') || 'no browser errors'); await b.close();
