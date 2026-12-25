// GPU+CPU frame cost at a few spots and settings (needs `npm run dev`). usage: npx tsx tests/e2e/perf.ts
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto('http://localhost:5173/?view'); await p.waitForFunction('window.__v?.ready', undefined, { timeout: 45000 });
for (const [n, c] of [['main', '80,3,2,160,3,-4'], ['lane', '300,2,75,360,2,75']]) {
  await p.evaluate(`__v.cam(${c})`); await p.waitForTimeout(300); await p.waitForFunction('window.__v.ready', undefined, { timeout: 15000 });
  console.log(n, JSON.stringify(await p.evaluate(`(async()=>{const e=__v.e,gl=e.renderer.getContext(),px=new Uint8Array(4),out={};e.autoScale=false;
    const m=(k)=>{const cpu=[];const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);for(let i=0;i<25;i++){e.render(.016);sync();}const t=performance.now();for(let i=0;i<20;i++){const a=performance.now();e.render(.016);cpu.push(performance.now()-a);sync();}out[k]=+((performance.now()-t)/20).toFixed(1)+'ms (cpu '+(cpu.reduce((a,b)=>a+b)/20).toFixed(1)+') calls '+e.renderer.info.render.calls;};
    m('warmup');m('high');for(const q of ['medium','low']){e.setQuality(q);m(q);}e.setQuality('high');return out;})()`)));
}
console.log(await p.evaluate(`JSON.stringify([...__v.a.models].filter(q=>/tree|palm|bush/.test(q[0])).map(([k,g])=>{const l=[];g.scene.traverse(o=>{if(o.isMesh){const m=o.material;l.push([m.name,!!m.map,m.metalness,m.color.getHexString(),Object.keys(o.geometry.attributes).join('/'),m.alphaTest,m.transparent].join(' '))}});return k+': '+l.join(' | ')}),null,1)`));
await b.close();
