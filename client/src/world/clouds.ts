import * as THREE from 'three';
import type { TimeOfDay } from '../../../shared/types';
import { AIR, air } from './air';

/** Bottom and top of the cloud layer. Everything solid stays below it. */
export const CLOUD0 = 340, CLOUD1 = 640;
const COVER: Record<TimeOfDay, number> = { night: 0.38, monsoon: 0.74 };
/** The lamps of a whole suburb, thrown back by the underside of the clouds. It hangs lower in some places than in others, so the glow is uneven. */
const TOWN: Record<TimeOfDay, string> = { night: '#1c150c', monsoon: '#d0a878' };

/** A small block of repeating noise: billows in red, wisps in green. */
function volume() {
  const N = 64, d = new Uint8Array(N * N * N * 2); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cells = (n: number) => { const p = new Float32Array(n * n * n * 3).map(rnd); return (x: number, y: number, z: number) => { x *= n; y *= n; z *= n; const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = (((c + k + n) % n) * n * n + ((b + j + n) % n) * n + (a + i + n) % n) * 3, X = a + i + p[q] - x, Y = b + j + p[q + 1] - y, Z = c + k + p[q + 2] - z, e = X * X + Y * Y + Z * Z; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = cells(4), b = cells(8), c = cells(16); for (let k = 0, q = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, q += 2) { const x = i / N, y = j / N, z = k / N, B = b(x, y, z), W = c(x, y, z); d[q] = 255 * Math.min(1, a(x, y, z) * 0.68 + B * 0.32); d[q + 1] = 255 * (B * 0.55 + W * 0.45); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const MARCH = /* glsl */`
precision highp sampler3D;varying vec2 vUv;uniform sampler3D uVol;uniform sampler2D uOld;uniform mat4 uInv,uPrev;uniform float uCover,uFrame,uKeep,uSteps;uniform vec3 uTown;${AIR}
float dens(vec3 p,bool fine){float h=(p.y-${CLOUD0}.)/${CLOUD1 - CLOUD0}.;if(h<0.||h>1.)return 0.;p.x-=uTime*5.;float c=textureLod(uVol,vec3(p.x,40.,p.z)*.00021,0.).r*.75+textureLod(uVol,vec3(p.x,170.,p.z)*.00063,0.).r*.25,shape=smoothstep(0.,.14,h)*smoothstep(1.,.35,h),b=textureLod(uVol,p*vec3(.0013,.0021,.0013),0.).r;float d=(c+uCover-1.)*2.3+(b-.55)*1.25;d=d*shape-(1.-shape)*.22;if(d<=0.)return 0.;if(fine){float w=textureLod(uVol,p*.0072+uTime*.002,0.).g;d-=(1.-w)*.3*(1.-min(1.,d*1.6));}return clamp(d,0.,1.);}
float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){vec4 q=uInv*vec4(vUv*2.-1.,1.,1.);vec3 o=cameraPosition,rd=normalize(q.xyz/q.w-o);float a=(${CLOUD0}.-o.y)/rd.y,b=(${CLOUD1}.-o.y)/rd.y,t0=max(0.,min(a,b)),t1=max(a,b);
  if(abs(rd.y)<1e-4){t0=0.;t1=o.y>${CLOUD0}.&&o.y<${CLOUD1}.?6000.:-1.;}if(t1<=t0||t0>9000.){gl_FragColor=vec4(0.);return;}t1=min(t1,t0+2400.);
  float dt=(t1-t0)/uSteps,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803),t=t0+dt*j,T=1.,mu=dot(rd,uSun),ph=mix(hg(mu,.72),hg(mu,-.18),.45)*3.4+.32,at=0.,aw=0.;vec3 L=vec3(0.),up=mix(skyAt(vec3(0.,1.,0.)),uAmb,.6);
  for(float i=0.;i<uSteps;i++){vec3 p=o+rd*t;float d=dens(p,true);if(d>.004){float s=0.,l=26.;for(int k=0;k<4;k++){s+=dens(p+uSun*l+vec3(0.,l*.12,0.),false)*l;l*=1.9;}
      float h=(p.y-${CLOUD0}.)/${CLOUD1 - CLOUD0}.,ex=d*.026,lit=max(exp(-s*.02),.42*exp(-s*.005))*(1.-.55*exp(-d*7.)),k=exp(-ex*dt);vec3 c=uSunCol*lit*ph*.62+up*(.45+.75*h)+uTown*(1.-h)*(1.-h)*(.35+.65*lit)*(.12+2.3*pow(textureLod(uVol,vec3(p.x-uTime*5.,p.y*1.6,p.z)*.00115+.37,0.).r,2.6));L+=T*(1.-k)*c;at+=t*T*(1.-k);aw+=T*(1.-k);T*=k;if(T<.015)break;}t+=dt;}
  float al=1.-T;at=aw>0.?at/aw:t0+300.;vec3 w=o+rd*at;if(al>0.){L=haze(L/al,w)*al;float gone=smoothstep(9000.,4200.,t0);L*=gone;al*=gone;}
  vec4 c=vec4(L,al),e=uPrev*vec4(w,1.);vec2 uv=e.xy/e.w*.5+.5;if(e.w>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.)c=mix(c,textureLod(uOld,uv,0.),uKeep);gl_FragColor=c;}`;

/** Clouds are marched into a small picture first, reusing the previous frame, and then laid over the sky at full size. */
export class Clouds {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null; private rt: THREE.WebGLRenderTarget[] = []; private frame = 0; private prev = new THREE.Matrix4(); private cover = 0.5; private size = 0; private steps = 24; private fresh = true; private town = { value: new THREE.Color() };
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uTex: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uMode: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uMode;void main(){if(uMode<.5){gl_Position=vec4(position.xy,0.,1.);return;}vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition.x+position.x*9000.,uMode<1.5?${CLOUD0}.:${CLOUD1}.,cameraPosition.z+position.y*9000.,1.);p.z=min(p.z,p.w*.999999);gl_Position=p;}`, fragmentShader: 'uniform sampler2D uTex;uniform vec2 uRes;void main(){gl_FragColor=texture2D(uTex,gl_FragCoord.xy/uRes);}' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.userData.own = true; this.mesh.visible = false;
  }
  detail(q: 'lowest' | 'low' | 'medium' | 'high' | 'ultra') { this.size = { lowest: 0, low: 0, medium: 0.22, high: 0.3, ultra: 0.5 }[q]; this.steps = { lowest: 0, low: 0, medium: 18, high: 26, ultra: 40 }[q]; this.fresh = true; }
  setTime(t: TimeOfDay) { this.cover = COVER[t]; this.town.value.set(TOWN[t]); this.fresh = true; }
  render(r: THREE.WebGLRenderer, c: THREE.PerspectiveCamera) {
    if (!this.size) { this.mesh.visible = false; return; } const full = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(32, Math.round(full.x * this.size)), h = Math.max(32, Math.round(full.y * this.size));
    if (!this.quad) { this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...air, uVol: { value: volume() }, uOld: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: this.prev }, uCover: { value: 0 }, uFrame: { value: 0 }, uKeep: { value: 0 }, uSteps: { value: 0 }, uTown: this.town }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: MARCH, depthTest: false, depthWrite: false })); this.quad.frustumCulled = false; this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })); }
    if (this.rt[0].width !== w || this.rt[0].height !== h) { for (const t of this.rt) t.setSize(w, h); this.fresh = true; }
    const u = this.quad.material.uniforms, [a, b] = this.frame++ % 2 ? [this.rt[0], this.rt[1]] : [this.rt[1], this.rt[0]], vp = new THREE.Matrix4(); c.updateMatrixWorld(); vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u.uInv.value.copy(vp).invert(); u.uOld.value = a.texture; u.uCover.value = this.cover; u.uFrame.value = this.frame % 64; u.uKeep.value = this.fresh ? 0 : 0.88; u.uSteps.value = this.steps; this.fresh = false;
    // the quad is drawn with the player's camera so that the shader knows where the eye is; its own corners fill the picture anyway
    const old = r.getRenderTarget(); r.setRenderTarget(b); r.render(this.quad, c); r.setRenderTarget(old); this.prev.copy(vp);
    const m = this.mesh.material; m.uniforms.uTex.value = b.texture; m.uniforms.uRes.value.copy(full); const y = c.position.y; m.uniforms.uMode.value = y < CLOUD0 - 1 ? 1 : y > CLOUD1 + 1 ? 2 : 0; this.mesh.visible = true;
  }
}
