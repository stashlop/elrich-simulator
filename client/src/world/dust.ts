import * as THREE from 'three';
import type { Vehicle } from '../../../shared/ambient';
import type { TimeOfDay } from '../../../shared/types';
import { air, AIR } from './air';
import { sunk } from './holes';

const MAX = 110, BOX = [22, 9, 22];
/** Lit by sun, sky and the player's own torch, brightest when looking towards the light, as fine dust is. */
const LIGHT = /* glsl */`${AIR}
uniform vec3 uTP,uTD;uniform float uTI,uDry;
vec3 dustLight(vec3 w){vec3 v=normalize(w-cameraPosition),t=w-uTP;float d=length(t),m=max(dot(v,uSun),0.);return uAmb*.75+uSunCol*(.13+.5*pow(m,6.))+vec3(1.,.9,.72)*uTI*smoothstep(.86,.96,dot(t/max(d,.01),uTD))/(1.+d*d*.12);}`;
interface Puff { /** How far from the eye, squared. */ far: number; x: number; y: number; z: number; vx: number; vz: number; age: number; life: number; s0: number; s1: number; a: number; seed: number }

const farFirst = (a: Puff, b: Puff) => b.far - a.far;
/** Dusty air: specks drifting around the player, clouds thrown up by wheels and gusts crossing the road. Rain lays it. */
export class Dust {
  readonly root = new THREE.Group(); private u = { ...air, uTP: { value: new THREE.Vector3() }, uTD: { value: new THREE.Vector3(0, 0, 1) }, uTI: { value: 0 }, uDry: { value: 1 }, uPx: { value: 900 } }; private specks: THREE.Points; private quads: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private puffs: Puff[] = []; private pos = new Float32Array(MAX * 4); private more = new Float32Array(MAX * 2); private debt = new Map<number, number>(); private gust = 0;
  constructor() {
    const n = 1500, p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([Math.random() * BOX[0], Math.random() * BOX[1], Math.random() * BOX[2]], i * 3); k[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
    this.specks = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute float k;uniform float uPx;varying float vA;varying vec3 vC;${LIGHT}
      void main(){vec3 b=vec3(${BOX.map(v => v.toFixed(1)).join(',')}),q=position+vec3(uTime*(.35+k*.5)+sin(uTime*.7+k*40.)*.3,sin(uTime*(.3+k*.4)+k*90.)*.35-uTime*.03,uTime*.12+cos(uTime*.5+k*70.)*.3);vec3 w=mod(q-cameraPosition+b*.5,b)-b*.5+cameraPosition;vec4 m=viewMatrix*vec4(w,1.);float d=-m.z;vC=vec3(.62,.46,.28)*dustLight(w);vA=smoothstep(.35,1.1,d)*smoothstep(11.,6.,d)*step(.03,w.y)*uDry*(.4+.6*k)*min(1.,max(vC.r,max(vC.g,vC.b))*14.) /* unlit specks would be black dots on the sky */;gl_Position=projectionMatrix*m;gl_PointSize=clamp(uPx*(.005+.009*k*k)/max(d,.3),1.4,9.);}`,
      fragmentShader: 'varying float vA;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC,vA*smoothstep(.5,.12,d));}' }));
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('iP', new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage)); q.setAttribute('iA', new THREE.InstancedBufferAttribute(this.more, 2).setUsage(THREE.DynamicDrawUsage)); q.instanceCount = 0;
    this.quads = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute vec4 iP;attribute vec2 iA;varying vec2 vU,vI;varying float vY;varying vec3 vC;${LIGHT}
      void main(){vec4 m=viewMatrix*vec4(iP.xyz,1.);vec2 o=position.xy*iP.w*vec2(1.25,.8);m.xy+=o;vU=position.xy;vI=vec2(iA.x*smoothstep(.6,3.5,-m.z),iA.y);vY=iP.y+o.y;vC=vec3(.6,.45,.28)*dustLight(iP.xyz);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vU,vI;varying float vY;varying vec3 vC;${AIR}void main(){float d=length(vU),n=vnoise(vec3(vU*2.2,vI.y+uTime*.12))*.65+vnoise(vec3(vU*5.,vI.y*3.-uTime*.1))*.35,a=smoothstep(1.,.15,d+(n-.5)*.7)*smoothstep(0.,.5,vY)*vI.x*(.4+n);if(a<.004)discard;gl_FragColor=vec4(vC*(.8+.4*n),min(a,.8));}` }));
    for (const m of [this.specks, this.quads]) { m.frustumCulled = false; m.renderOrder = 5; this.root.add(m); } this.root.userData.own = true;
  }
  detail(n: number) { this.specks.geometry.setDrawRange(0, n); }
  private puff(p: Omit<Puff, 'age' | 'seed' | 'far'>) { if (this.puffs.length < MAX) this.puffs.push({ ...p, far: 0, age: 0, seed: Math.random() * 50 }); }
  update(dt: number, cam: THREE.PerspectiveCamera, list: Vehicle[], t: TimeOfDay, hand: THREE.SpotLight, px: number) {
    const dry = t !== 'monsoon', c = cam.position; this.root.visible = dry && c.y < 60; if (!this.root.visible) { this.puffs.length = 0; return; } dt = Math.min(dt, 0.1);
    this.u.uPx.value = px; this.u.uTP.value.copy(hand.position); this.u.uTD.value.copy(hand.target.position).sub(hand.position).normalize(); this.u.uTI.value = hand.visible ? hand.intensity / 72 * 3 : 0;
    for (const v of list) { const d = Math.hypot(v.x - c.x, v.z - c.z); if (d > 55 || v.v < 2) continue; const big = v.kind === 'bus' || v.kind === 'truck' ? 1.7 : /scooter|motor/.test(v.kind) ? 0.6 : 1, side = Math.abs(v.z) > 9 ? 1.6 : 1, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), jolt = Math.max(sunk(v.x + fz * 0.65, v.z - fx * 0.65), sunk(v.x - fz * 0.65, v.z + fx * 0.65)); let owe = (this.debt.get(v.id) ?? Math.random()) + dt * v.v * 0.3 * side * (1 + jolt * 5);
      if (owe >= 1) { owe = 0; const w = (Math.random() - 0.5) * 1.3; this.puff({ x: v.x - fx * 1.5 * big + fz * w, y: 0.25, z: v.z - fz * 1.5 * big - fx * w, vx: fx * v.v * 0.13 + 0.4, vz: fz * v.v * 0.13, life: 2.4 + Math.random() * 1.6, s0: 0.45 * big, s1: (1.7 + Math.random()) * big, a: 0.55 * side * (1 + jolt * 0.5) }); } this.debt.set(v.id, owe); }
    if (this.debt.size > 200) this.debt.clear();
    if ((this.gust -= dt) < 0) { this.gust = 1.1 + Math.random() * 2; const a = Math.random() * 6.283, r = 9 + Math.random() * 24; this.puff({ x: c.x + Math.cos(a) * r, y: 0.7, z: c.z + Math.sin(a) * r, vx: 1 + Math.random() * 0.9, vz: 0.35, life: 7 + Math.random() * 4, s0: 1.8, s1: 5 + Math.random() * 3, a: 0.3 }); }
    let n = 0; const L = this.puffs, P = this.pos, A = this.more, slow = Math.exp(-dt * 0.35); for (const p of L) if ((p.age += dt) < p.life) { p.far = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; L[n++] = p; } L.length = n; L.sort(farFirst); n = 0;
    for (const p of this.puffs) { const k = p.age / p.life, s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k), i = n * 4, j = n * 2; p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * 0.16; p.vx *= slow; p.vz *= slow; P[i] = p.x; P[i + 1] = p.y + s * 0.3; P[i + 2] = p.z; P[i + 3] = s; A[j] = p.a * Math.min(1, k * 7) * (1 - k) ** 1.4; A[j + 1] = p.seed; n++; }
    const g = this.quads.geometry; g.instanceCount = n; g.attributes.iP.needsUpdate = g.attributes.iA.needsUpdate = true;
  }
}
