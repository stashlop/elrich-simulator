import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { Kit } from '../world/GeoBuilder';
import { Avatar } from './Avatar';

const LOOK: Look = { who: 0, skin: 0, hair: 0, hairColor: '#060505', top: 0, topColor: '#cfccc2', topAccent: '#b9b5a8', pattern: 9, bottom: 2, bottomColor: '#cfccc2', shoeColor: '#3b2a1e', beard: 0, glasses: 0, bag: false, build: 0 };
const kept = new WeakMap<THREE.Material, THREE.Material>();
/** The same material with a few more lines of colour, worked out from the place on the resting body. */
function touched(m: THREE.Material, key: string, glsl: string) {
  let q = kept.get(m); if (!q) { const src = m as THREE.MeshStandardMaterial, c = src.clone(); c.onBeforeCompile = (s, r) => { src.onBeforeCompile(s, r); const had = s.vertexShader.includes('attribute vec3 rest'); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${had ? '' : 'attribute vec3 rest;'}varying vec3 vRest;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=rest;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <color_fragment>', '#include <color_fragment>\n' + glsl); }; const k = key + src.customProgramCacheKey(); c.customProgramCacheKey = () => k; kept.set(m, q = c); } return q;
}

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
    const k = new Kit(); for (const [x, w, l, z] of [[-0.052, 0.008, 0.2, 0.004], [-0.038, 0.0065, 0.26, 0.012], [-0.017, 0.004, 0.17, 0.016], [0.044, 0.0085, 0.27, 0.008], [0.058, 0.007, 0.22, 0], [0.022, 0.0035, 0.13, 0.016], [-0.063, 0.008, 0.3, -0.006], [0.067, 0.008, 0.31, -0.008]]) k.tube([[x * 0.35, b.y + 0.105, b.z - 0.055], [x * 0.8, b.y + 0.062, b.z - 0.004 + z], [x, b.y, b.z + 0.008 + z], [x * 1.05, b.y - l * 0.45, b.z + 0.008 + z], [x * 1.1, b.y - l, b.z - 0.002 + z]], w * 0.55, '#070606', 'flat', 12); this.attach('Head', k.parts({ flat: this.wet })); this.detail(false);
  }
  override detail(_on: boolean) { for (const m of this.meshes) if (/^Brow/.test(m.name)) m.visible = false; }
  override update(dt: number) {
    this.face.on = false; super.update(dt); this.t += dt; const h = this.bones.get('Head'); if (!h) return; this.saved.push([h, h.quaternion.clone(), h.position.clone()]);
    // she sobs with her head down; once angry it hangs to one side and shakes
    const j = this.rage * 0.12; h.rotateX(this.rage ? 0.05 : 0.42 + Math.max(0, Math.sin(this.t * 6.1)) * 0.07 * Math.max(0, Math.sin(this.t * 0.9))); if (this.rage) { h.rotateZ(0.3 + (Math.random() - 0.5) * j); h.rotateY((Math.random() - 0.5) * j); }
  }
}

const PLASTER = 'float n=sin(vRest.x*61.+sin(vRest.y*37.)*2.6)*sin(vRest.y*53.+sin(vRest.z*41.)*2.),crack=smoothstep(.965,1.,1.-abs(sin(vRest.x*23.+sin(vRest.y*17.)*2.4+sin(vRest.y*61.)*.5+vRest.z*19.))); diffuseColor.rgb*=(.84+.16*n)*(1.-.88*crack); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.075,.06),smoothstep(.5,0.,vRest.y)*.6);';
const POSES: [number, number][] = [[ANIM.idle, 0.4], [ANIM.creep, 0.5], [ANIM.interact, 0.55], [ANIM.creep, 1.3], [ANIM.grab, 0.42], [ANIM.talk, 1.1]];
let plaster: THREE.Material | null = null, hollow: THREE.Material | null = null;

/** Somebody made of plaster, with holes where the eyes were. It stands differently every time you look, and never moves while you do. */
export class Still extends Avatar {
  rage = 0; private at = new THREE.Vector3(1e9, 0, 0); private pose = 0;
  constructor(a: Assets) {
    super(a, { ...LOOK, hair: 1, top: 1, topColor: '#a8a296' }, { face: 41 }); plaster ??= touched(new THREE.MeshStandardMaterial({ color: '#9d978a', roughness: 0.94 }), 'plaster', PLASTER); hollow ??= new THREE.MeshBasicMaterial({ color: '#000000' });
    for (const m of this.meshes) { m.material = m.name === 'Eyes' ? hollow : plaster; if (/^Brow/.test(m.name)) m.visible = false; } this.root.scale.set(1.05, 1.08, 1.05); this.strike();
  }
  override detail(_on: boolean) { for (const m of this.meshes) if (/^Brow/.test(m.name)) m.visible = false; }
  private strike() { const [id, t] = POSES[this.pose]; super.play(id, 0, 0); this.mixer.setTime(t); }
  /** Whatever the network says, it holds its pose. */
  override play() { /* see update */ }
  override update() {
    this.face.on = false; if (this.at.distanceTo(this.root.position) > (this.rage ? 0.04 : 0.9)) { this.at.copy(this.root.position); this.pose = this.rage ? 4 : (this.pose + 1 + Math.floor(Math.random() * (POSES.length - 1))) % POSES.length; this.strike(); } super.update(0);
  }
}
