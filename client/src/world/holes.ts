import * as THREE from 'three';
import { Rng } from '../../../shared/rng';
import { CROSS, CROSS_W, LONG, LONG_W, MAIN_X0, MAIN_X1, RURAL_X } from '../../../shared/world';

/** Potholes. At most one per 4 m square and never across its edge, so the road shader needs a single lookup. For looks and a small jolt only: they change nobody's speed. */
export const CELL = 4, X0 = 64, Z0 = -160, NX = 298, NZ = 80;
export interface Hole { x: number; z: number; r: number; seed: number }
export const holes: Hole[] = []; const grid = new Float32Array(NX * NZ * 4);
{ const r = new Rng(77), add = (cx: number, cz: number, ok: (x: number, z: number, q: number) => boolean, p: number) => {
    const i = (cz * NX + cx) * 4; if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ || grid[i + 2]) return; const worn = 0.55 + 0.45 * Math.sin(cx * 0.31 + cz * 0.5) * Math.sin(cx * 0.083 + 1); if (!r.chance(p * worn)) return;
    for (let k = 0; k < 8; k++) { const q = r.range(0.32, 0.95), m = q * 1.4, x = X0 + cx * CELL + r.range(m, CELL - m), z = Z0 + cz * CELL + r.range(m, CELL - m); if (!ok(x, z, q)) continue; const seed = r.range(1, 60); grid.set([x, z, q, seed], i); holes.push({ x, z, r: q, seed }); return; } };
  // kept clear of kerbs, painted lines and the divider, which lie on top of the tar
  LONG.forEach((lz, j) => { const h = LONG_W[j] / 2, main = j === 2; for (let cx = 0; cx < NX; cx++) for (let cz = Math.floor((lz - h - Z0) / CELL); cz <= Math.floor((lz + h - Z0) / CELL); cz++) add(cx, cz, (x, z, q) => x > MAIN_X0 + 2 && x < MAIN_X1 - 2 && Math.abs(z - lz) < h - q * 1.25 - 0.25 && (!main || (Math.abs(z) > q * 1.25 + 0.6 && Math.abs(Math.abs(z) - 4.65) > q * 1.25 + 0.1 && !CROSS.some(c => Math.abs(x - c) < 7.2 + q * 1.3))), main ? 0.5 : x4(cx) ? 0.62 : 0.52); });
  for (const c of CROSS) for (let cz = 0; cz < NZ; cz++) for (const cx of [Math.floor((c - 2 - X0) / CELL), Math.floor((c + 2 - X0) / CELL)]) add(cx, cz, (x, z, q) => Math.abs(z) < 152 && Math.abs(x - c) < CROSS_W / 2 - q * 1.25 - 0.2 && !LONG.some((l, j) => Math.abs(z - l) < LONG_W[j] / 2 + q * 1.3 + 0.2), 0.42); }
/** Country roads are in the worst shape. */
function x4(cx: number) { return X0 + cx * CELL > RURAL_X; }

export const holeTex = { value: new THREE.DataTexture(grid, NX, NZ, THREE.RGBAFormat, THREE.FloatType) }; holeTex.value.needsUpdate = true;

/** How far the road has sunk here, 0 to 1. */
export function sunk(x: number, z: number): number {
  const a = Math.floor((x - X0) / CELL), b = Math.floor((z - Z0) / CELL); if (a < 0 || b < 0 || a >= NX || b >= NZ) return 0; const i = (b * NX + a) * 4, r = grid[i + 2]; if (!r) return 0; const t = Math.min(1, Math.max(0, (Math.hypot(x - grid[i], z - grid[i + 1]) / r - 0.45) / 0.5)); return 1 - t * t * (3 - 2 * t);
}

/** Eight ragged pothole shapes side by side: depth, slope along x and z, and rubble. Drawn once, so the road shader only has to look them up. */
const N = 128, R = 1.7;
function shapes(): THREE.DataTexture {
  const d = new Float32Array(8 * N * N), out = new Uint8Array(8 * N * N * 4), hash = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }, S = (v: number) => v * v * (3 - 2 * v);
  const noise = (x: number, y: number, s: number) => { const a = Math.floor(x), b = Math.floor(y), u = S(x - a), v = S(y - b); return (hash(a, b, s) * (1 - u) + hash(a + 1, b, s) * u) * (1 - v) + (hash(a, b + 1, s) * (1 - u) + hash(a + 1, b + 1, s) * u) * v; };
  const at = (k: number, x: number, y: number) => d[Math.max(0, Math.min(N - 1, y)) * N * 8 + k * N + Math.max(0, Math.min(N - 1, x))], byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < 8; k++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = (x / (N - 1) * 2 - 1) * R, q = (y / (N - 1) * 2 - 1) * R, l = Math.hypot(p, q) + (noise(p * 1.5 + 9, q * 1.5 + 9, k) - 0.5) * 0.75 + (noise(p * 6 + 30, q * 6 + 30, k) - 0.5) * 0.2; d[y * N * 8 + k * N + x] = 1 - S(Math.max(0, Math.min(1, (l - 0.6) / 0.32))); }
  for (let k = 0; k < 8; k++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const px = 2 * R / (N - 1), n = noise(x * 0.45, y * 0.45, k + 20) * 0.6 + noise(x * 0.17, y * 0.17, k + 40) * 0.4; out.set([byte(at(k, x, y)), byte((at(k, x + 1, y) - at(k, x - 1, y)) / (2 * px) / 12 + 0.5), byte((at(k, x, y + 1) - at(k, x, y - 1)) / (2 * px) / 12 + 0.5), byte(n)], (y * N * 8 + k * N + x) * 4); }
  const t = new THREE.DataTexture(out, 8 * N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export const pitTex = { value: shapes() };

/** Road shader: looks down into the hole along the line of sight, so its walls and bottom shift as they should. Needs vn() and vWP. */
export const PIT_HEAD = /* glsl */`
uniform highp sampler2D uHole;uniform sampler2D uPit;const float PD=.17;
vec4 pit(vec2 p,vec4 h){vec2 q=clamp((p-h.xy)/h.z*${(0.5 / R).toFixed(4)}+.5,.01,.99);return textureLod(uPit,vec2((q.x+floor(mod(h.w,8.)))/8.,q.y),0.);}`;
export const PIT = /* glsl */`
float pd=0.,crumb=0.;vec3 pn=vec3(0.,1.,0.);{vec2 pc=floor((vWP.xz-vec2(${X0}.,${Z0}.))/${CELL}.);vec3 pe=cameraPosition-vWP;float pl=length(pe);
  if(pl<75.&&pc.x>=0.&&pc.y>=0.&&pc.x<${NX}.&&pc.y<${NZ}.){vec4 ph=texelFetch(uHole,ivec2(pc),0);float pr=ph.z>0.?length(vWP.xz-ph.xy)/ph.z:9.;
    if(pr<1.65){vec2 st=-pe.xz/max(pe.y,.2*pl)*PD/7.,pp=vWP.xz;vec4 s=pit(pp,ph);float lay=0.,go=step(.02,s.r);for(int i=0;i<7;i++){go*=step(lay,s.r);lay+=go/7.;pp+=st*go;s=pit(pp,ph);}
      float hs=.5*step(.001,lay);for(int i=0;i<6;i++){float up=s.r<lay?1.:-1.;pp-=st*hs*up;lay-=hs*up/7.;hs*=.5;s=pit(pp,ph);} /* closes in on the wall, or it shows as steps */
      pd=s.r;vec2 sl=(s.gb-.502)*12.*PD/ph.z;pn=normalize(vec3(sl.x+(s.a-.5)*.7*pd,1.,sl.y+(fract(s.a*7.)-.5)*.35*pd));
      float wall=4.*pd*(1.-pd);vec3 bed=mix(vec3(.06,.05,.041),vec3(.165,.138,.108),s.a);diffuseColor.rgb=mix(diffuseColor.rgb,mix(bed,vec3(.045,.042,.04),wall*.75),smoothstep(.02,.3,pd))*(1.-.42*smoothstep(.1,.9,pd)*(1.-smoothstep(.5,1.1,pr)*.4));
      float loose=smoothstep(1.65,.9,pr)*(1.-smoothstep(.0,.25,pd));float gritty=vn(vec3(vWP.xz*41.,9.))*.6+vn(vec3(vWP.xz*97.,3.))*.4,few=mix(.86,.56,loose);crumb=(1.-smoothstep(4.,12.,pl))*smoothstep(few,few+.05,gritty)*step(.01,loose);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.153,.122),loose*(.12+.14*s.a)+crumb*.3);}}}`;
