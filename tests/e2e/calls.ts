// Which objects cost draw calls? Counts real draws per category, split into camera and shadow passes (needs `npm run dev`).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto('http://localhost:5173/?view'); await p.waitForFunction('window.__v?.ready', undefined, { timeout: 45000 });
for (const [n, c] of [['main', '80,3,2,160,3,-4'], ['lane', '300,2,75,360,2,75']]) {
  await p.evaluate(`__v.cam(${c})`); await p.waitForTimeout(400); await p.waitForFunction('window.__v.ready');
  console.log(n, await p.evaluate(`(()=>{const e=__v.e,r=e.renderer,m={},g=r.getContext();const orig=r.renderBufferDirect;r.renderBufferDirect=function(cam,scene,geo,mat,o,grp){let q=o;while(q.parent&&q.parent.parent)q=q.parent;const k=(cam.isOrthographicCamera?'shadow ':'camera ')+(o.isSkinnedMesh?'skinned':o.isInstancedMesh?'inst '+(q.children.length)+':'+(o.userData.k||mat.name||'?'):(mat.name||mat.type)+' '+(o.name||''));m[k]=(m[k]||0)+1;return orig.call(this,cam,scene,geo,mat,o,grp)};r.shadowMap.needsUpdate=true;e.render(.016);e.render(.016);r.renderBufferDirect=orig;const t=Object.entries(m).sort((a,b)=>b[1]-a[1]);return t.reduce((a,b)=>a+b[1],0)+' over 2 frames\\n'+t.slice(0,32).map(q=>q[1]+' '+q[0]).join('\\n')})()`));
}
await b.close();
