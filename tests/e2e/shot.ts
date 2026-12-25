// Screenshots of the debug viewer. usage: npx tsx tests/e2e/shot.ts out-dir "name:x,y,z,tx,ty,tz[:time]" ...
import { chromium } from 'playwright-core';
const [dir, ...shots] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = new Set<string>();
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) errs.add(m.text().slice(0, 500)); });
p.on('pageerror', e => errs.add('PAGE ' + e.stack?.slice(0, 500)));
await p.goto('http://localhost:5173/?view');
await p.waitForFunction('window.__v?.ready', undefined, { timeout: 45000 }).catch(() => console.log('not ready'));
for (const s of shots) {
  const [n, c, t] = s.split(':'); if (t) await p.evaluate(`__v.time('${t}')`).catch(e => console.log(String(e).slice(0, 200)));
  await p.evaluate(`__v.cam(${c})`).catch(e => console.log(String(e).slice(0, 200))); await p.waitForTimeout(150);
  await p.waitForFunction('window.__v.ready', undefined, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(900);
  await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 82 }); console.log(n, JSON.stringify(await p.evaluate('__v.info()').catch(() => null)));
}
console.log(await p.evaluate('__v.stats()'), await p.evaluate("(()=>{const g=__v.e.renderer.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(x.UNMASKED_RENDERER_WEBGL)})()"));
console.log([...errs].join('\n')); await b.close();
