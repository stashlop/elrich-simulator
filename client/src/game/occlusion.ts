import * as THREE from 'three';
// @ts-ignore n8ao ships without type declarations
import { N8AOPass } from 'n8ao';

interface Pass { scene: THREE.Scene; camera: THREE.Camera; beautyRenderTarget: THREE.WebGLRenderTarget; depthCopyPass: { material: THREE.ShaderMaterial; render(r: THREE.WebGLRenderer): void }; transparencyRenderTargetDWFalse: THREE.WebGLRenderTarget; transparencyRenderTargetDWTrue: THREE.WebGLRenderTarget; renderTransparency(r: THREE.WebGLRenderer): void }
const BLACK = new THREE.Color(0, 0, 0), was = new THREE.Color(), lamps = new WeakMap<THREE.Scene, THREE.Object3D[]>();
/** Every light of a scene, wherever it hangs. Leaving one out would make three.js build new shaders. */
function lightsOf(s: THREE.Scene) { let l = lamps.get(s); if (!l) { const a: THREE.Object3D[] = l = []; s.traverse(o => { if ((o as THREE.Light).isLight) a.push(o); }); lamps.set(s, l); } return l; }
function shown(o: THREE.Object3D | null) { for (; o; o = o.parent) if (!o.visible) return false; return true; }

/**
 * Soft shade in corners and under things. Smoke, glass and light beams must not be shaded, so the library draws them a second time. To find them it
 * walks through every object in town four times a frame; this version draws just the ones that the first picture contained.
 */
export function makeOcclusion(scene: THREE.Scene, camera: THREE.Camera, setup: Record<string, unknown>, mode: 'Medium' | 'Performance') {
  const p = new N8AOPass(scene, camera, 4, 4); p.setQualityMode(mode); Object.assign(p.configuration, setup, { transparencyAware: true }); p.beautyRenderTarget.samples = 4;
  const clear: THREE.Object3D[] = [], solid: THREE.Object3D[] = []; let empty = false;
  (p as Pass).renderTransparency = function (this: Pass, r: THREE.WebGLRenderer) {
    const s = this.scene, list = r.renderLists.get(s, 0).transparent; clear.length = solid.length = 0;
    for (const q of list) { const o = q.object as THREE.Mesh, m = o?.material as THREE.Material; if (!o || Array.isArray(m)) continue; const to = m.depthWrite ? solid : clear; if (to[to.length - 1] !== o) to.push(o); }
    const back = s.background, kids = s.children, auto = r.autoClearDepth, matrices = s.matrixWorldAutoUpdate, alpha = r.getClearAlpha(); r.getClearColor(was); const lights = lightsOf(s).filter(shown), depth = this.depthCopyPass; depth.material.uniforms.depthTexture.value = this.beautyRenderTarget.depthTexture; depth.material.uniforms.reverseDepthBuffer.value = false;
    s.background = null; s.matrixWorldAutoUpdate = false; r.autoClearDepth = false; r.setClearColor(BLACK, 0);
    const draw = (to: THREE.WebGLRenderTarget, what: THREE.Object3D[]) => { r.setRenderTarget(to); r.clear(true, true, true); if (!what.length) return; depth.render(r); s.children = [...lights, ...what]; r.render(s, this.camera); };
    draw(this.transparencyRenderTargetDWFalse, clear); if (solid.length || !empty) draw(this.transparencyRenderTargetDWTrue, solid); empty = !solid.length;
    s.children = kids; s.background = back; s.matrixWorldAutoUpdate = matrices; r.autoClearDepth = auto; r.setClearColor(was, alpha);
  };
  return p;
}
