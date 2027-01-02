import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { Kit } from '../world/GeoBuilder';
import { GRAIN, grain } from '../world/grain';
import { coarse } from '../world/materials';
import { Avatar } from './Avatar';

const LOOK: Look = { who: 0, skin: 0, hair: 0, hairColor: '#060505', top: 0, topColor: '#cfccc2', topAccent: '#b9b5a8', pattern: 9, bottom: 2, bottomColor: '#cfccc2', shoeColor: '#3b2a1e', beard: 0, glasses: 0, bag: false, build: 0 };
const kept = new WeakMap<THREE.Material, THREE.Material>();
/** The same material with a few more lines of colour, worked out from the place on the resting body. With `relief` they read the noise sheet too, and the height they leave in `tall` (metres) shapes the surface. */
function touched(m: THREE.Material, key: string, glsl: string, relief = false) {
  let q = kept.get(m); if (!q) { const src = m as THREE.MeshStandardMaterial, c = src.clone(); c.onBeforeCompile = (s, r) => { src.onBeforeCompile(s, r); const had = s.vertexShader.includes('attribute vec3 rest'); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${had ? '' : 'attribute vec3 rest;'}varying vec3 vRest;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=rest;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;' + (relief ? GRAIN : '')).replace('#include <color_fragment>', '#include <color_fragment>\n' + glsl); if (relief) { s.uniforms.uNz = grain; if (!coarse.bare) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bumped(normal,-vViewPosition,tall);'); } }; const k = key + src.customProgramCacheKey(); c.customProgramCacheKey = () => relief ? k + coarse.bare : k; kept.set(m, q = c); } return q;
}

/** A wet lock of hair: flat, and drawn out to a point. */
function lock(pts: [number, number, number][], w: number) { const N = 14, S = 5, curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, N, w, S), P = g.attributes.position, c = new THREE.Vector3(); for (let i = 0; i <= N; i++) { const k = i / N, t = 1.15 * (1 - k ** 3) + 0.04; curve.getPointAt(k, c); for (let j = 0; j <= S; j++) { const v = i * (S + 1) + j; P.setXYZ(v, c.x + (P.getX(v) - c.x) * t, c.y + (P.getY(v) - c.y) * t, c.z + (P.getZ(v) - c.z) * t * 0.5); } } g.computeVertexNormals(); return g; }

/** The woman who cries: white saree, wet black hair hanging over a drained face, no pupils, and black tears. */
export class Lady extends Avatar {
  rage = 0; private t = 0; private eyes = new THREE.MeshBasicMaterial({ color: '#aeb6b8' }); private wet = new THREE.MeshStandardMaterial({ color: '#070606', roughness: 0.35 });
  constructor(a: Assets) {
    super(a, LOOK, { female: true, saree: true, face: 17.3 }); const b = this.brow, f = (v: number) => v.toFixed(4), P = this.meshes.find(m => m.name === 'Eyes')!.geometry.attributes.position; let ex = 0, en = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - b.y) < 0.03 && P.getZ(i) > 0.02) { ex += Math.abs(P.getX(i)); en++; } ex = en ? ex / en : 0.031;
    const face = `{ vec3 s=vRest; float g=dot(diffuseColor.rgb,vec3(.3,.59,.11)),x=abs(s.x),ahead=step(.02,s.z)*step(${f(b.y - 0.13)},s.y); vec3 c=vec3(.6,.68,.7)*g*.75; float n=sin(s.x*300.+sin(s.y*190.)*3.)*sin(s.y*240.);
      float hole=1.-smoothstep(.5,1.5,length(vec2((x-${f(ex)})/.026,(s.y-${f(b.y)})/.017))+n*.07); float run=(1.-smoothstep(.002,.0065,abs(x-${f(ex)}-sin(s.y*170.)*.003)))*smoothstep(${f(b.y - 0.085)},${f(b.y - 0.02)},s.y)*step(s.y,${f(b.y)}); float mouth=1.-smoothstep(.55,1.2,length(vec2(s.x/.023,(s.y-${f(b.y - 0.078)})/.012))+n*.06);
      c=mix(c,vec3(.006,.004,.005),clamp(max(max(hole*.93,run*.85),mouth*.92),0.,1.)*ahead); diffuseColor.rgb=c; }`;
    for (const m of this.meshes) if (m.name === 'Skin') m.material = touched(m.material as THREE.Material, 'lady', face); else if (m.name === 'Eyes') m.material = this.eyes; else if (/^Brow/.test(m.name)) m.visible = false; else if (/Saree|Shirt/.test(m.name)) m.material = touched(m.material as THREE.Material, 'shroud', '{ float d=smoothstep(.75,.05,vRest.y),n=sin(vRest.x*41.+sin(vRest.y*23.)*2.)*sin(vRest.y*31.+vRest.z*37.); float g=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=mix(vec3(g*.82),vec3(.05,.035,.025),clamp(d*.85+n*.16*d+smoothstep(.75,1.,n)*.3,0.,.95)); }');
    // strands that fell over the face and stuck there
    const k = new Kit(), n = 34; for (let i = 0; i < n; i++) { const r = (q: number) => { const v = Math.sin(i * 12.99 + q * 78.23) * 43758.5; return v - Math.floor(v); }, u = (i + r(1) * 0.8) / n * 2 - 1, x = Math.sign(u) * (0.012 + 0.058 * Math.abs(u) ** 0.75), a = Math.abs(x) / 0.07, l = (0.1 + 0.2 * a) * (0.75 + 0.5 * r(2)), z = 0.017 - 0.026 * a * a + 0.004 * r(3), c = (r(4) - 0.5) * 0.016;
      k.add(lock([[x * 0.35, b.y + 0.105, b.z - 0.055], [x * 0.8, b.y + 0.062, b.z - 0.004 + z], [x, b.y, b.z + 0.008 + z], [x * 1.04 + c, b.y - l * 0.5, b.z + 0.006 + z], [x * 0.98 + c * 0.4, b.y - l, b.z - 0.004 + z]], 0.0014 + 0.0024 * r(5)), '#070606'); }
    this.attach('Head', k.parts({ flat: this.wet })); this.detail(false);
  }
  override detail(_on: boolean) { for (const m of this.meshes) if (/^Brow/.test(m.name)) m.visible = false; }
  override update(dt: number) {
    this.face.on = false; super.update(dt); this.t += dt; const h = this.bones.get('Head'); if (!h) return; this.saved.push([h, h.quaternion.clone(), h.position.clone()]);
    // she sobs with her head down; once angry it hangs to one side and shakes
    const j = this.rage * 0.12; h.rotateX(this.rage ? 0.05 : 0.42 + Math.max(0, Math.sin(this.t * 6.1)) * 0.07 * Math.max(0, Math.sin(this.t * 0.9))); if (this.rage) { h.rotateZ(0.3 + (Math.random() - 0.5) * j); h.rotateY((Math.random() - 0.5) * j); }
  }
}

/** Old plaster over a clay core: folds where a wet sheet was laid on, a net of cracks, pieces that fell off, damp from below. `brow` is the height of its eyebrows. */
const PLASTER = (brow: number) => { const f = (v: number) => v.toFixed(3); return `vec3 fn=abs(cross(dFdx(vRest),dFdy(vRest)));vec2 rp=fn.y>fn.x+fn.z?vRest.xz:fn.x>fn.z?vRest.zy:vRest.xy;vec4 s1=nz(rp*1.55),s2=nz(rp*4.3+s1.rb*.12),s3=nz(rp*.62+.31);float mm=.5*length(vec2(length(dFdx(vRest)),length(dFdy(vRest)))),cloth=1.-smoothstep(${f(brow - 0.2)},${f(brow - 0.15)},vRest.y);
  // around the left eye a whole piece of the face is missing
  float gone=1.-length((vRest.xy-vec2(.036,${f(brow - 0.012)}))/vec2(.034,.046))+(s2.r-.5)*.7;gone=vRest.z>.02?gone*.16:-1.;
  float fall=max(s3.b*.72+s1.r*.28-.79,gone),lost=smoothstep(0.,.012+mm*1.6,fall),rim=smoothstep(-.03,-.004,fall)*(1.-lost);
  float w=.0032*smoothstep(.22,.85,s3.r+rim*.5),line=(1.-smoothstep(w*.35,w+max(mm*1.5,.0009),s1.a*.045))*smoothstep(.0002,.0012,w),thin=(1.-smoothstep(.0004,.0012+mm,s2.a*.016))*smoothstep(.55,.8,s3.g+s3.b*.4-.2)*.6,crack=max(line,thin)*(1.-lost);
  float damp=smoothstep(.62,.0,vRest.y+(s3.r-.5)*.5),run=smoothstep(.6,.95,nz(vec2(rp.x*5.,rp.y*.22)).r)*.3;
  diffuseColor.rgb*=(.78+.3*s1.b+.05*s2.g)*(1.-run*cloth);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.05,.93,.74),smoothstep(.45,.9,s3.g));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.062,.045)*(.6+.8*s2.g),damp*.8);
  diffuseColor.rgb*=1.+rim*.35;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.066,.046,.036)*(.5+.9*s2.b),lost);diffuseColor.rgb*=1.-.9*crack;
  float sag=rp.x*34.+sin(rp.y*9.+rp.x*7.)*1.7+(s3.r-.5)*5.,tall=-.0032*crack-.0042*lost+.0022*s1.b+.0009*s2.b*(1.+lost)+.0005*s2.g+cloth*(1.-lost)*(.0045*sin(sag)+.0022*sin(sag*1.9+rp.y*16.+1.3));`; };
const POSES: [number, number][] = [[ANIM.idle, 0.4], [ANIM.creep, 0.5], [ANIM.interact, 0.55], [ANIM.creep, 1.3], [ANIM.grab, 0.42], [ANIM.talk, 1.1]];
let plaster: THREE.Material | null = null, hollow: THREE.Material | null = null;

/** Somebody made of plaster, with holes where the eyes were. It stands differently every time you look, and never moves while you do. */
export class Still extends Avatar {
  rage = 0; private at = new THREE.Vector3(1e9, 0, 0); private pose = 0;
  constructor(a: Assets) {
    super(a, { ...LOOK, hair: 1, top: 1, topColor: '#a8a296' }, { face: 41 }); plaster ??= touched(new THREE.MeshStandardMaterial({ color: '#9d978a', roughness: 0.94 }), 'plaster', PLASTER(this.brow.y), true); hollow ??= new THREE.MeshBasicMaterial({ color: '#000000' });
    for (const m of this.meshes) { m.material = m.name === 'Eyes' ? hollow : plaster; if (/^Brow/.test(m.name)) m.visible = false; } this.root.scale.set(1.05, 1.08, 1.05); this.strike();
  }
  override detail(_on: boolean) { for (const m of this.meshes) if (/^Brow/.test(m.name)) m.visible = false; }
  private strike() { const [id, t] = POSES[this.pose]; this.motion.pose(id, t); }
  /** Whatever the network says, it holds its pose. */
  override play() { /* see update */ }
  override update() {
    this.face.on = false; if (this.at.distanceTo(this.root.position) > (this.rage ? 0.04 : 0.9)) { this.at.copy(this.root.position); this.pose = this.rage ? 4 : (this.pose + 1 + Math.floor(Math.random() * (POSES.length - 1))) % POSES.length; this.strike(); } super.update(0);
  }
}
