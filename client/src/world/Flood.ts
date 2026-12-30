import * as THREE from 'three';
import { POOLS, tide } from '../../../shared/flood';
import { mirror, WAVES } from './water';
import { coarse } from './materials';
/** What the sky throws back from the water where there is no mirrored picture: nearly nothing at night, and a lot for a moment when lightning strikes. */
export const glow = { value: new THREE.Color(0.012, 0.014, 0.018) };

/** Brown water standing in the low streets during the monsoon. It rises through the night; how deep it is follows shared/flood.ts exactly, so what looks deep is slow to walk through. */
export class Flood {
  readonly mesh: THREE.Mesh; private uTide = { value: 0.5 };
  constructor() {
    const NX = 26, NZ = 18, p: number[] = [], q: number[] = [], ix: number[] = [];
    for (const w of POOLS) { const k = p.length / 3; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, v = j / NZ * 2 - 1; p.push(w.x + u * w.a, 0, w.z + v * w.b); q.push(u * u + v * v, w.deep); } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = k + j * (NX + 1) + i, b = a + NX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, material(this.uTide)); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.userData.own = true; // left out of the mirrored picture that it shows
  }
  update(t: number) { this.uTide.value = tide(t); }
}
/** Height of the surface over the street, in metres. The street itself is level, so the water stands flat and only its rim slopes. */
const RISE = 0.13;

function material(uTide: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSky: glow, uMir: mirror.tex, uMirM: mirror.mat, uMirOn: mirror.on, uTime: mirror.t, uSkyK: mirror.sky, uTide });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aQ;varying float vD;varying vec3 vW;varying vec4 vM;uniform mat4 uMirM;uniform float uTide;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat lk=uTide-aQ.x;vD=min(1.,lk*1.7)*uTide*aQ.y;transformed.y=.016+${RISE.toFixed(2)}*smoothstep(0.,.26,vD)*uTide;`).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=modelMatrix*vec4(transformed,1.);vW=wq.xyz;vM=uMirM*vec4(wq.x,.03,wq.z,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vD;varying vec3 vW;varying vec4 vM;uniform sampler2D uMir;uniform vec3 uSky;uniform float uMirOn,uTime,uSkyK;${WAVES}
      float hw(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float nw(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hw(i),hw(i+vec2(1,0)),f.x),mix(hw(i+vec2(0,1)),hw(i+1.),f.x),f.y);}
      vec2 drops(vec2 p,float t){vec2 g=vec2(0.);for(int i=0;i<${coarse.bare ? 1 : 4};i++){vec2 q=p*(1.5+float(i)*.55)+float(i)*17.3,c=floor(q);float h=hw(c+float(i)),a=fract(t*1.35+h*9.);vec2 f=fract(q)-.5-(vec2(h,fract(h*57.))-.5)*.5;float r=length(f)+1e-4,e=r-a*.42;g+=f/r*sin(e*52.)*smoothstep(.1,0.,abs(e))*(1.-a);}return g;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ragged=vD-.035-nw(vW.xz*.7)*.07-nw(vW.xz*2.9)*.03;if(ragged<0.)discard;float deep=smoothstep(0.,.55,ragged),silt=nw(vW.xz*.3+uTime*.03)*.6+nw(vW.xz*1.3-uTime*.05)*.4;
        diffuseColor.rgb=mix(vec3(.026,.021,.0145),vec3(.0125,.0115,.0085),deep)*(.8+.4*silt);float foam=smoothstep(.07,.0,abs(ragged-.03-.02*nw(vW.xz*3.+uTime*.2)))*nw(vW.xz*5.);diffuseColor.rgb+=vec3(.03,.028,.024)*foam;`)
      .replace('#include <normal_fragment_maps>', `float far=length(vW-cameraPosition);vec2 rp=(ripple(vW.xz*1.6,uTime*1.1)*.03+drops(vW.xz,uTime)*.16*smoothstep(26.,4.,far))*(.4+.6*deep)/(1.+far*.03);normal=normalize((viewMatrix*vec4(-rp.x,1.,-rp.y,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `vec3 toEye=normalize(cameraPosition-vW);float fr=.05+.85*pow(1.-clamp(toEye.y+rp.x*toEye.x+rp.y*toEye.z,0.,1.),3.2);
        if(uMirOn>.5){vec3 mi=texture2D(uMir,clamp(vM.xy/vM.w+rp*vec2(.4,.7),.002,.998)).rgb;outgoingLight=(outgoingLight-reflectedLight.indirectSpecular)*(1.-fr)+min(mi,vec3(6.))*fr;}else outgoingLight+=reflectedLight.indirectSpecular*(uSkyK*3.-1.)+uSky*fr;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'flood' + coarse.bare; return m;
}
