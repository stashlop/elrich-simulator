import * as THREE from 'three';
import type { Ground, World } from '../../../shared/world';
import { CREEK } from '../../../shared/world';

/** Height of every pond, pool and creek, so one mirrored picture serves them all. */
export const WATER_Y = 0.03;
/** Shared with the wet road surface, which uses the same mirrored picture for its puddles. */
export const mirror = { tex: { value: null as THREE.Texture | null }, mat: { value: new THREE.Matrix4() }, on: { value: 0 }, t: { value: 0 }, /** How bright the sky picture used for reflections may look in water: the sky that is drawn is darker than the one that lights the town. */ sky: { value: 1 } };

export const WAVES = /* glsl */`
  vec2 ripple(vec2 p,float t){vec2 g=vec2(0.);float f=1.1,a=.5;vec2 d=vec2(.8,.6);
    for(int i=0;i<6;i++){float w=dot(d,p)*f+t*(.7+f*.32);g+=d*cos(w+sin(dot(d.yx,p)*f*.7+t*.4)*1.3)*a;d=mat2(-.37,.93,-.93,-.37)*d;f*=1.73;a*=.72;}return g;}`;

/** Muddy, slightly restless water with organic banks. */
export class Water {
  readonly root = new THREE.Group(); private rects: Ground[];
  constructor(world: World, mud: THREE.Material) {
    this.rects = world.grounds.filter(q => q.kind === 'water'); const p: number[] = [], l: number[] = [], s: number[] = [], c: number[] = [], ix: number[] = [], mp: number[] = [], mu: number[] = [], mi: number[] = [];
    for (const q of this.rects) {
      const w = q.x1 - q.x0, d = q.z1 - q.z0, creek = q.x0 === CREEK.x0 && q.x1 === CREEK.x1, k = p.length / 3; for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { p.push(q.x0 + a * w, WATER_Y, q.z0 + b * d); l.push(a * w, creek ? 500 : b * d); s.push(w, creek ? 1000 : d); c.push(1, 1, 1); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const o = creek ? 0 : 0.9, m = mp.length / 3; for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { const x = q.x0 - 0.9 + a * (w + 1.8), z = q.z0 - o + b * (d + 2 * o); mp.push(x, 0.024, z); mu.push(x * 0.3, z * 0.3); } mi.push(m, m + 1, m + 2, m, m + 2, m + 3);
    }
    const geo = (pos: number[], idx: number[]) => { const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3)); g.setIndex(idx); return g; };
    const g = geo(p, ix); g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2)); const b = geo(mp, mi); b.setAttribute('uv', new THREE.Float32BufferAttribute(mu, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(mp.map((_, i) => [0.42, 0.37, 0.27][i % 3]), 3));
    const bank = new THREE.Mesh(b, mud), water = new THREE.Mesh(g, material()); bank.receiveShadow = water.receiveShadow = true; this.root.add(bank, water);
  }
  /** Distance to the nearest water, for deciding whether a mirrored picture is worth drawing. */
  near(x: number, z: number, sees: (x0: number, z0: number, x1: number, z1: number) => boolean, max: number) { for (const q of this.rects) if (Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)) < max && sees(q.x0, q.z0, q.x1, q.z1)) return true; return false; }
}

function material() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.13, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uMir: mirror.tex, uMirM: mirror.mat, uMirOn: mirror.on, uTime: mirror.t, uSkyK: mirror.sky });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aL,aS;varying vec2 vL,vS;varying vec3 vW;varying vec4 vM;uniform mat4 uMirM;').replace('#include <project_vertex>', '#include <project_vertex>\nvL=aL;vS=aS;vec4 wq=modelMatrix*vec4(transformed,1.);vW=wq.xyz;vM=uMirM*wq;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vL,vS;varying vec3 vW;varying vec4 vM;uniform sampler2D uMir;uniform float uMirOn,uTime,uSkyK;${WAVES}
      float hw(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float nw(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hw(i),hw(i+vec2(1,0)),f.x),mix(hw(i+vec2(0,1)),hw(i+1.),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bank=min(min(vL.x,vS.x-vL.x),min(vL.y,vS.y-vL.y)),edge=bank-.15-nw(vW.xz*.55)*1.15-nw(vW.xz*2.1)*.35;if(edge<0.)discard;
        float deep=smoothstep(0.,2.6,edge),silt=nw(vW.xz*.23+uTime*.02);diffuseColor.rgb=mix(vec3(.115,.088,.05),vec3(.018,.034,.027),deep)*(.8+.5*silt);
        float lap=smoothstep(.16,.0,abs(edge-.12-.07*sin(uTime*.9+vW.x*1.7+vW.z)));diffuseColor.rgb+=vec3(.10,.095,.075)*lap*.55;`)
      .replace('#include <normal_fragment_maps>', `float far=length(vW-cameraPosition);vec2 rp=ripple(vW.xz*1.9,uTime*1.25)*.034*(.35+.65*deep)/(1.+far*.035);normal=normalize((viewMatrix*vec4(-rp.x,1.,-rp.y,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `vec3 toEye=normalize(cameraPosition-vW);float fr=.03+.8*pow(1.-clamp(toEye.y+rp.x*toEye.x+rp.y*toEye.z,0.,1.),4.);
        if(uMirOn>.5){vec3 mi=texture2D(uMir,clamp(vM.xy/vM.w+rp*vec2(.55,.95),.002,.998)).rgb;outgoingLight=(outgoingLight-reflectedLight.indirectSpecular)*(1.-fr)+min(mi,vec3(6.))*fr;}else outgoingLight-=reflectedLight.indirectSpecular*(1.-uSkyK);
        #include <opaque_fragment>`);
  };
  return m;
}
