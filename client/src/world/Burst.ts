import * as THREE from 'three';
import { air, AIR } from './air';

const MAX = 320, DUST = 0, SMOKE = 0.3, MIST = 0.4, FIRE = 1, SPARK = 2;
interface Bit { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; seed: number }
const byKind = (a: Bit, b: Bit) => a.kind - b.kind, R = (a: number, b: number) => a + Math.random() * (b - a);

/** Flames, smoke and sparks when light burns something away, and black dust when it leaves by itself. One draw call for all of it. */
export class Burst {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private bits: Bit[] = []; private pos = new Float32Array(MAX * 4); private more = new Float32Array(MAX * 3); /** How brightly it lights the street, 0 to 1, and from where. */ glow = 0; readonly at = new THREE.Vector3();
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.more, 3).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, uGlow: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 iP;attribute vec3 iA;varying vec2 vU;varying vec3 vA;varying float vY;void main(){vec4 m=viewMatrix*vec4(iP.xyz,1.);float tall=iA.z>.5&&iA.z<1.5?1.55:1.;vec2 o=position.xy*iP.w*vec2(1.,tall);m.xy+=o;vU=position.xy;vA=iA;vY=iP.y+o.y;gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec2 vU;varying vec3 vA;varying float vY;uniform float uGlow;${AIR}
      void main(){float d=length(vU),k=vA.x,s=vA.y;
        if(vA.z>1.5){float c=smoothstep(1.,.1,d);gl_FragColor=vec4(mix(vec3(5.,2.6,.8),vec3(2.4,.5,.05),k)*c*(1.-k),0.);return;}
        if(vA.z>.5){vec2 q=vU*vec2(1.6,1.);float n=vnoise(vec3(q.x*2.1,q.y*1.5-uTime*3.4,s))*.6+vnoise(vec3(q*4.6-vec2(0.,uTime*5.6),s+9.))*.4,body=1.-length(vec2(vU.x*(1.05+.75*vU.y),vU.y*.92)),f=body+(n-.52)*1.15-k*k*.75;f=clamp(f*1.7,0.,1.)*smoothstep(0.,.12,k+.04);if(f<.01)discard;
          vec3 c=mix(vec3(.75,.05,.005),vec3(1.5,.33,.03),smoothstep(.05,.5,f));c=mix(c,vec3(2.1,1.05,.26),smoothstep(.55,1.,f));gl_FragColor=vec4(c*f*.62,f*.62);return;}
        float n=vnoise(vec3(vU*1.9+vec2(0.,-uTime*.7),s))*.62+vnoise(vec3(vU*4.4+vec2(uTime*.3,-uTime*1.1),s*3.))*.38,a=smoothstep(1.,.25,d+(n-.5)*1.1)*smoothstep(0.,.1,k)*pow(1.-k,1.3)*smoothstep(-.05,.4,vY)*.72;if(a<.004)discard;
        vec3 c=mix(vec3(.011,.01,.0095),vec3(.05,.046,.042),n)*(1.+vA.z*17.)+vec3(.55,.16,.03)*uGlow*(1.-k)*(1.-n)*.5;gl_FragColor=vec4(c*a,a);}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.userData.own = true;
  }
  private add(b: Omit<Bit, 't'>, delay = 0) { if (this.bits.length < MAX) this.bits.push({ ...b, t: -delay }); }
  /** A body's worth of flames, sparks flying up and smoke that hangs around for a while. */
  fire(x: number, y: number, z: number) {
    this.at.set(x, y, z); this.glow = 1; for (let i = 0; i < 58; i++) { const h = Math.random(), a = R(0, 6.28), r = R(0, 0.24); this.add({ kind: FIRE, x: x + Math.sin(a) * r, y: y + 0.12 + h * 1.75, z: z + Math.cos(a) * r, vx: Math.sin(a) * 0.12, vy: R(0.7, 1.7), vz: Math.cos(a) * 0.12, life: R(0.45, 0.95), s0: R(0.2, 0.34) * (1.25 - h * 0.45), s1: R(0.12, 0.3), seed: R(0, 50) }, i < 16 ? 0 : R(0, 0.95)); }
    for (let i = 0; i < 30; i++) { const a = R(0, 6.28); this.add({ kind: SMOKE, x: x + Math.sin(a) * 0.2, y: y + R(0.4, 2), z: z + Math.cos(a) * 0.2, vx: Math.sin(a) * 0.3 + 0.25, vy: R(0.7, 1.5), vz: Math.cos(a) * 0.3, life: R(1.6, 3.2), s0: R(0.2, 0.35), s1: R(0.8, 1.5), seed: R(0, 50) }, R(0.1, 1.3)); }
    for (let i = 0; i < 80; i++) { const a = R(0, 6.28), v = R(0.4, 2.4); this.add({ kind: SPARK, x, y: y + R(0.2, 1.9), z, vx: Math.sin(a) * v, vy: R(1, 4.2), vz: Math.cos(a) * v, life: R(0.6, 1.9), s0: R(0.009, 0.02), s1: 0.004, seed: 0 }, R(0, 0.8)); }
  }
  /** The shapeshifter without a shape, as only its own player sees it: smoke that keeps up with it. */
  mist(x: number, y: number, z: number, vx: number, vz: number, dt: number) { for (this.due += dt * 46; this.due > 1; this.due--) { const a = R(0, 6.28), r = R(0, 0.34), h = R(0.1, 1.75); this.add({ kind: MIST, x: x + Math.sin(a) * r, y: y + h, z: z + Math.cos(a) * r, vx: vx * 0.55 + Math.sin(a + 1.3) * 0.5, vy: R(-0.1, 0.5), vz: vz * 0.55 + Math.cos(a + 1.3) * 0.5, life: R(0.5, 1.15), s0: R(0.2, 0.34), s1: R(0.5, 0.85), seed: R(0, 50) }); } } private due = 0;
  /** It simply stops being there. */
  dust(x: number, y: number, z: number) { for (let i = 0; i < 34; i++) { const a = R(0, 6.28), v = R(0.2, 1.1); this.add({ kind: DUST, x: x + Math.sin(a) * 0.15, y: y + R(0.15, 2.05), z: z + Math.cos(a) * 0.15, vx: Math.sin(a) * v, vy: R(-0.15, 0.6), vz: Math.cos(a) * v, life: R(0.7, 1.7), s0: R(0.2, 0.36), s1: R(0.55, 1.05), seed: R(0, 50) }); } }
  update(dt: number) {
    this.glow = Math.max(0, this.glow - dt / 1.5); this.mesh.material.uniforms.uGlow.value = this.glow; const g = this.mesh.geometry; if (!this.bits.length) { g.instanceCount = 0; return; } let n = 0; const L = this.bits, P = this.pos, A = this.more; for (const b of L) if ((b.t += dt) < b.life) L[n++] = b; L.length = n; L.sort(byKind); n = 0;
    for (const b of this.bits) { if (b.t < 0) continue; const k = b.t / b.life, slow = Math.exp(-dt * (b.kind === SPARK ? 0.9 : 1.5)); b.vx *= slow; b.vz *= slow; if (b.kind === SPARK) { b.vy -= 2.6 * dt; b.vx += (Math.random() - 0.5) * dt * 9; b.vz += (Math.random() - 0.5) * dt * 9; } b.x += b.vx * dt; b.y = Math.max(0.02, b.y + b.vy * dt); b.z += b.vz * dt; const i = n * 4, j = n * 3; P[i] = b.x; P[i + 1] = b.y; P[i + 2] = b.z; P[i + 3] = b.s0 + (b.s1 - b.s0) * Math.sqrt(k); A[j] = k; A[j + 1] = b.seed; A[j + 2] = b.kind; n++; }
    g.instanceCount = n; g.attributes.iP.needsUpdate = g.attributes.iA.needsUpdate = true;
  }
  clear() { this.bits = []; this.glow = 0; this.mesh.geometry.instanceCount = 0; }
}
