import * as THREE from 'three';
import { AIR, air } from './air';

/** The land around the town, invented: wooded basalt hills behind the station in the east, fields, and a shore in the west. */
const X0 = -2700, X1 = 1620, Z0 = -2300, Z1 = 2300, C = 14, NX = Math.floor((X1 - X0) / C) + 1, NZ = Math.floor((Z1 - Z0) / C) + 1;
export const SEA_Y = -1.4;
export const coast = (z: number) => 1410 + 40 * Math.sin(z * 0.004) + 18 * Math.sin(z * 0.013 + 1);
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
function hash(x: number, z: number) { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Value noise with its slope. */
function noise(x: number, z: number): [number, number, number] { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), du = 30 * f * f * (f * (f - 2) + 1), dv = 30 * g * g * (g * (g - 2) + 1), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), k = a - b - c + d; return [a + (b - a) * u + (c - a) * v + k * u * v, du * (b - a + k * v), dv * (c - a + k * u)]; }
/** Erosion noise: detail fades where the slope is already steep, which leaves sharp ridges and smooth valley floors. */
function eroded(x: number, z: number) { let h = 0, a = 1, dx = 0, dz = 0, sum = 0; for (let i = 0; i < 9; i++) { const [n, nx, nz] = noise(x, z); dx += nx * a; dz += nz * a; h += a * n / (1 + (dx * dx + dz * dz) * 0.55); sum += a; a *= 0.5; const q = 1.6 * x - 1.2 * z; z = 1.2 * x + 1.6 * z; x = q; } return h / sum; }

/** Heights on the grid. Rain then runs over the hills, digging gullies and leaving fans of silt at their feet. */
function shape(): Float32Array {
  const H = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * C, z = Z0 + j * C, wob = 130 * Math.sin(z * 0.0021 + 0.6) + 60 * Math.sin(z * 0.0057), hill = smooth(-300 + wob, -900 + wob, x) * (1 - 0.35 * smooth(-1900, -2700, x)), north = smooth(1100, 2000, Math.abs(z)) * smooth(900, 100, x) * 0.35, k = Math.max(hill, north), sea = coast(z); let h = -1.1 + noise(x * 0.004, z * 0.004)[0] * 0.8; if (k > 0) h += k * (14 + 372 * Math.pow(eroded(x * 0.0017 + 7.3, z * 0.0017 + 2.1), 1.45));
    if (x > 1290) h = x < sea ? mix(-0.6, SEA_Y, smooth(1290, sea, x)) : Math.max(-9, SEA_Y - (x - sea) * 0.045); H[j * NX + i] = h; }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, W = Math.floor((-150 - X0) / C);
  for (let n = 0; n < 42000; n++) { let x = 1 + rnd() * (W - 3), z = 1 + rnd() * (NZ - 4), dx = 0, dz = 0, v = 1, water = 1, silt = 0;
    for (let s = 0; s < 36; s++) { const i = Math.floor(x), j = Math.floor(z); if (i < 1 || j < 1 || i > W || j > NZ - 3) break; const u = x - i, w = z - j, q = j * NX + i, a = H[q], b = H[q + 1], c = H[q + NX], d = H[q + NX + 1], h = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w, gx = (b - a) * (1 - w) + (d - c) * w, gz = (c - a) * (1 - u) + (d - b) * u; dx = dx * 0.1 - gx * 0.9; dz = dz * 0.1 - gz * 0.9; const l = Math.hypot(dx, dz); if (l < 1e-5) break; dx /= l; dz /= l; x += dx; z += dz;
      const i2 = Math.floor(x), j2 = Math.floor(z), u2 = x - i2, w2 = z - j2, p = j2 * NX + i2, h2 = H[p] * (1 - u2) * (1 - w2) + H[p + 1] * u2 * (1 - w2) + H[p + NX] * (1 - u2) * w2 + H[p + NX + 1] * u2 * w2, fall = h2 - h, cap = Math.max(-fall * 0.35, 0.02) * v * water * 3; let put: number; if (silt > cap || fall > 0) { put = fall > 0 ? Math.min(fall, silt) : (silt - cap) * 0.3; silt -= put; } else { const dig = Math.min((cap - silt) * 0.3, -fall * 0.5); put = -dig; silt += dig; }
      H[q] += put * (1 - u) * (1 - w); H[q + 1] += put * u * (1 - w); H[q + NX] += put * (1 - u) * w; H[q + NX + 1] += put * u * w; v = Math.sqrt(Math.max(0, v * v - fall * 0.4)); water *= 0.97; } }
  return H;
}

const LIT = /* glsl */`
uniform float uLow;
vec3 shade(vec3 alb,vec3 n,vec3 w,float rough,float metal,float vis,float ao){vec3 v=normalize(cameraPosition-w),h=normalize(v+uSun);float nl=max(dot(n,uSun),0.),nh=max(dot(n,h),0.),nv=max(dot(n,v),.05),a=rough*rough,a2=a*a,d=nh*nh*(a2-1.)+1.,D=a2/(3.14159*d*d),k=(rough+1.)*(rough+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k))*.25;vec3 F=mix(vec3(.04),alb,metal)+(1.-mix(vec3(.04),alb,metal))*pow(1.-max(dot(h,v),0.),5.);
  vec3 sky=uAmb*(.62+.38*n.y)*ao;return (alb*(1.-metal)/3.14159+D*G*F)*uSunCol*nl*vis+alb*sky*.55+skyAt(reflect(-v,n))*F*(1.-rough)*.35*ao;}`;

const GROUND_V = 'attribute vec2 aVis;varying vec3 vW,vN;varying vec2 vVis;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;vVis=aVis;gl_Position=projectionMatrix*viewMatrix*w;}';
const GROUND_F = /* glsl */`varying vec3 vW,vN;varying vec2 vVis;${AIR}${LIT}
void main(){vec3 n=normalize(vN);float far=length(vW-cameraPosition),near=1.-smoothstep(500.,2200.,far),steep=1.-n.y,big=fbm3(vW*.011),fine=fbm3(vW*.09);
  // rock shows where the soil slid off: layered basalt with cracks
  float rock=smoothstep(.17,.3,steep+(big-.47)*.35)*smoothstep(4.,22.,vW.y),strata=vnoise(vec3(vW.x*.012,vW.y*.42+big*5.,vW.z*.012)),crack=smoothstep(.5,.42,abs(vnoise(vW*.16)-.5)*2.+.35);
  vec3 b=vec3(vnoise(vW*.21+9.)-vnoise(vW*.21+vec3(.6,0.,0.)+9.),0.,vnoise(vW*.21+4.)-vnoise(vW*.21+vec3(0.,0.,.6)+4.));float sand=smoothstep(1330.,1372.,vW.x+18.*big);n=normalize(n+b*near*mix(.3*(1.-.85*sand),2.6,rock));
  vec3 wood=mix(vec3(.028,.05,.014),vec3(.075,.092,.026),fine*1.5)*(.35+1.3*big)*mix(1.,.55+.9*vnoise(vW*.9),near),field=mix(vec3(.13,.13,.05),vec3(.075,.105,.03),smoothstep(.35,.6,vnoise(floor(vec3(vW.x/46.,0.,vW.z/31.))+.5)))*(.75+.6*fine),stone=mix(vec3(.12,.1,.085),vec3(.24,.2,.165),strata)*(.7+.6*fine)*(1.-.45*crack*near);
  float hill=smoothstep(2.,16.,vW.y);vec3 alb=mix(mix(field,wood,hill),stone,rock);float rough=mix(.95,.72,rock);
  float wet=smoothstep(-1.05,-1.45,vW.y);alb=mix(alb,vec3(.46,.36,.24)*(.85+.3*vnoise(vW*vec3(2.1,1.,.5)))*(1.-.5*wet),sand);rough=mix(rough,.35,sand*wet);
  vec3 c=shade(alb,n,vW,rough,0.,vVis.x,vVis.y);gl_FragColor=vec4(haze(c,vW),1.);}`;
const THING_V = 'varying vec3 vW,vN,vL,vC;varying float vId;void main(){mat4 m=modelMatrix*instanceMatrix;vec4 w=m*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(m)*normal);vL=position*vec3(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz));vC=instanceColor;vId=fract(m[3].x*.137+m[3].z*.311);gl_Position=projectionMatrix*viewMatrix*w;}';
const BLOCK_F = /* glsl */`varying vec3 vW,vN,vL,vC;varying float vId;${AIR}${LIT}
void main(){vec3 n=normalize(vN),alb=vC;float side=step(abs(n.y),.5),u=abs(n.x)>abs(n.z)?vL.z:vL.x;vec2 g=vec2(u/3.4,vL.y/3.1),f=abs(fract(g)-.5);float fade=1.-smoothstep(260.,900.,length(vW-cameraPosition)),win=side*smoothstep(.27,.23,f.x)*smoothstep(.25,.21,f.y),stain=vnoise(vec3(vW.xz*.7,vW.y*.09));alb*=1.-.4*smoothstep(.45,.9,stain);alb=mix(alb,vec3(.03,.035,.04),win*.85*mix(.4,1.,fade));if(n.y>.5){vec2 e=abs(fract(vL.xz/6.)-.5);alb=mix(vec3(.17,.16,.15),vec3(.3,.27,.24),stain)*(.8+.5*vId)*(.75+.25*step(.04,min(e.x,e.y)));}
  vec3 c=shade(alb,n,vW,mix(.9,.25,win),0.,1.,.8);float lit=step(.8,hash3(vec3(floor(g),vId*97.)));c+=vec3(1.,.66,.3)*win*lit*uNight*.55;gl_FragColor=vec4(haze(c,vW),1.);}`;
const TREE_F = /* glsl */`varying vec3 vW,vN,vL,vC;varying float vId;${AIR}${LIT}
void main(){float f=vnoise(vW*1.1);vec3 n=normalize(vN+(f-.5)*.9),alb=vC*(.5+f);gl_FragColor=vec4(haze(shade(alb,n,vW,.95,0.,1.,.55+.45*n.y),vW),1.);}`;

/** The town's ground is laid in layers, each pushed back a little in depth. What lies under the town goes behind all of them. */
export const FAR_BACK = { polygonOffset: true, polygonOffsetFactor: 12, polygonOffsetUnits: 64 };
export class Land {
  readonly root = new THREE.Group(); private H = shape(); private vis!: THREE.BufferAttribute; private full: THREE.BufferAttribute; private half: THREE.BufferAttribute; private rough: THREE.BufferAttribute; private low = false; private down = false; private geo = new THREE.BufferGeometry(); private things: THREE.Mesh[] = [];
  constructor() {
    const H = this.H, n = NX * NZ, p = new Float32Array(n * 3), nr = new Float32Array(n * 3), v = new THREE.Vector3(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = j * NX + i, l = H[j * NX + Math.max(0, i - 1)], r = H[j * NX + Math.min(NX - 1, i + 1)], a = H[Math.max(0, j - 1) * NX + i], b = H[Math.min(NZ - 1, j + 1) * NX + i]; p.set([X0 + i * C, H[q], Z0 + j * C], q * 3); v.set(l - r, 2 * C, a - b).normalize().toArray(nr, q * 3); }
    const index = (s: number) => { const ix: number[] = []; for (let j = 0; j + s < NZ; j += s) for (let i = 0; i + s < NX; i += s) { const a = j * NX + i, b = a + s, c = a + s * NX, d = c + s; ix.push(a, c, b, b, c, d); } return new THREE.BufferAttribute(new Uint32Array(ix), 1); }; this.full = index(1); this.half = index(2); this.rough = index(4);
    this.geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); this.geo.setAttribute('aVis', this.vis = new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2)); this.geo.setIndex(this.full);
    const uniforms = { ...air, uLow: { value: 0 } }, ground = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms, vertexShader: GROUND_V, fragmentShader: GROUND_F, ...FAR_BACK })); ground.renderOrder = 2; this.root.add(ground);
    // the rest of Virar, seen over the walls and from the air
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, blocks: number[][] = [], trees: number[][] = []; for (let k = 0; k < 9000 && blocks.length < 1500; k++) { const x = -260 + rnd() * 1530, z = (rnd() < 0.5 ? -1 : 1) * (215 + rnd() * 900), d = Math.abs(z) / 1100; if (rnd() < d * 0.8 || (x > -75 && x < -5) || (x > 840 && x < 896) || rnd() < smooth(700, 1250, x) * 0.7) continue; const gx = Math.round(x / 27) * 27, gz = Math.round(z / 31) * 31; if (Math.abs(gz) < 212 || blocks.some(b => b[0] === gx && b[1] === gz)) continue; const tall = rnd() < 0.12; blocks.push([gx, gz, 11 + rnd() * 9, (tall ? 27 : 8) + rnd() * (tall ? 20 : 13), 12 + rnd() * 10, rnd()]); }
    for (let k = 0; k < 60000 && trees.length < 7600; k++) { const x = X0 + 60 + rnd() * 3950, z = Z0 + 60 + rnd() * (Z1 - Z0 - 120), h = this.height(x, z); if ((x > -90 && x < 1300 && Math.abs(z) < 205) || x > coast(z) - 60 || (x > -80 && x < 0 && h < 2) || (h < 4 && rnd() < 0.72) || h > 190) continue; trees.push([x, z, 4.5 + rnd() * 6, h]); }
    const inst = (list: number[][], geo: THREE.BufferGeometry, frag: string, put: (o: THREE.Object3D, c: THREE.Color, q: number[]) => void) => { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: THING_V, fragmentShader: frag }), list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach((q, i) => { o.rotation.set(0, 0, 0); put(o, c, q); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); }); m.frustumCulled = false; m.renderOrder = 1; this.things.push(m); this.root.add(m); };
    const PAINT = ['#b7a27f', '#a88f76', '#93a08f', '#b0a9a0', '#8f9caa', '#ab8a78', '#c0b28d']; inst(blocks, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), BLOCK_F, (o, c, q) => { o.position.set(q[0], this.height(q[0], q[1]) - 0.5, q[1]); o.scale.set(q[2], q[3], q[4]); c.set(PAINT[Math.floor(q[5] * PAINT.length)]).multiplyScalar(0.62); });
    inst(trees, new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.42, 0), TREE_F, (o, c, q) => { o.position.set(q[0], q[3] - 0.4, q[1]); o.scale.set(q[2] * 1.15, q[2], q[2] * 1.15); o.rotation.y = q[0]; c.setRGB(0.045 + (q[2] % 1) * 0.04, 0.085 + (q[2] % 0.7) * 0.05, 0.022); }); this.root.traverse(o => { o.matrixAutoUpdate = false; });
  }
  height(x: number, z: number) { const a = Math.max(0, Math.min(NX - 1.001, (x - X0) / C)), b = Math.max(0, Math.min(NZ - 1.001, (z - Z0) / C)), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, q = j * NX + i, H = this.H; return mix(mix(H[q], H[q + 1], u), mix(H[q + NX], H[q + NX + 1], u), w); }
  /** From the street, the dark hides everything about the hills but their outline: a coarse shape will do, without its 7600 trees. */
  street(y: number) { const down = y < 26; if (down !== this.down) { this.down = down; this.pick(); } }
  private pick() { this.geo.setIndex(this.down ? this.rough : this.low ? this.half : this.full); this.things[1].visible = !this.down; }
  detail(low: boolean) { this.low = low; this.pick(); for (const m of this.things) (m as THREE.InstancedMesh).count = Math.floor((m as THREE.InstancedMesh).instanceMatrix.count * (low ? 0.4 : 1)); }
  /** Which slopes the sun reaches, and how open the sky is above them. */
  light(sun: THREE.Vector3) {
    const H = this.H, V = this.vis.array as Float32Array, h = Math.hypot(sun.x, sun.z), sx = sun.x / h, sz = sun.z / h, rise = sun.y / h, end = Math.floor((-150 - X0) / C); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = j * NX + i; if (i > end) { V[q * 2] = V[q * 2 + 1] = 1; continue; } let v = 1; for (let s = 1.5; s < 60 && v > 0; s *= 1.22) { const a = Math.round(i + sx * s), b = Math.round(j + sz * s); if (a < 0 || b < 0 || a >= NX || b >= NZ) break; v = Math.min(v, 0.5 + (H[q] + 1 + rise * s * C - H[b * NX + a]) / (s * C * 0.09)); }
      let o = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const c = Math.max(0, Math.min(NX - 1, i + a)), d = Math.max(0, Math.min(NZ - 1, j + b)); o += Math.max(0, (H[d * NX + c] - H[q]) / (4 * C)); } V[q * 2] = Math.max(0, v); V[q * 2 + 1] = Math.max(0.35, 1 - o * 0.55); } this.vis.needsUpdate = true;
  }
}
