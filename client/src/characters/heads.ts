// The heads of the five friends: the earlier, sharper-cut faces with their own hair, brows and beards, worn on the newer bodies.
import * as THREE from 'three';
import type { Look } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { Kit, type Part } from '../world/GeoBuilder';
import type { People } from './body';
import { hairGeometry } from './hair';

/** Where these heads have the middle of their eyes. */
export const OLD_BROW = new THREE.Vector3(0, 1.697, 0.098);
const TINT = ['#ffffff', '#fff1e2', '#d9b79c', '#b58c70'];
const mats = new Map<string, THREE.Material>(); const once = (k: string, f: () => THREE.Material) => { let m = mats.get(k); if (!m) mats.set(k, m = f()); return m; };
const AM = { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 }) };
/** These pictures are laid out from the top left. */
function own(a: Assets, file: string, srgb = false) { const t = a.texture(file, { srgb, repeat: false }); if (t.flipY) { t.flipY = false; if (t.image) t.needsUpdate = true; } return t; }

/** Stubble (2), a light moustache (3) and a short full beard (4) are drawn on the skin. */
const full = (k: number, up: number) => `float ax=abs(vS.x),lip=smoothstep(.8,1.1,length(vec2(vS.x/.026,(vS.y-1.6225)/.0085))),top=mix(1.647,${up.toFixed(3)},smoothstep(.034,.062,ax)); fz=${k.toFixed(2)}*lip*smoothstep(1.556,1.572,vS.y)*(1.-smoothstep(top-.008,top+.004,vS.y))*smoothstep(-.004,.012,vS.z);`;
const FUZZ: Record<number, string> = { 2: full(0.5, 1.662), 4: full(0.94, 1.69), 3: 'fz=.55*(1.-smoothstep(.022,.034,abs(vS.x)))*smoothstep(1.628,1.632,vS.y)*(1.-smoothstep(1.641,1.649,vS.y))*step(.05,vS.z)+.22*(1.-smoothstep(.012,.024,abs(vS.x)))*(1.-smoothstep(1.592,1.602,vS.y))*step(1.572,vS.y)*step(.05,vS.z);' };
/** Body skin colour at the collar, per skin choice (linear). */
const NECK: [number, number, number][] = [[0.5, 0.29, 0.19], [0.4, 0.21, 0.125], [0.27, 0.135, 0.075], [0.16, 0.078, 0.042]];
/** Skin of the head. Down the neck it takes on the colour of the body it is joined to. */
function skin(a: Assets, tone: number, fuzz: number) {
  return once('skin' + tone + fuzz, () => {
    const m = new THREE.MeshStandardMaterial({ map: own(a, tone === 0 ? 'skin_male.webp' : 'skin_male_dark.webp', true), normalMap: own(a, 'skin_male_nor.webp'), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.62, color: TINT[tone] ?? TINT[1] }), neck = { value: new THREE.Color(...(NECK[tone] ?? NECK[1])) };
    m.onBeforeCompile = sh => { sh.uniforms.uNeck = neck; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=rest;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS; uniform vec3 uNeck;').replace('#include <map_fragment>', `#include <map_fragment>\n{ float fz=0.; ${FUZZ[fuzz] ?? ''} diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.013,.011),fz); diffuseColor.rgb=mix(uNeck,diffuseColor.rgb,smoothstep(-.007,.083,vS.y-1.472-.55*max(0.,abs(vS.x)-.065))); }`); };
    m.customProgramCacheKey = () => 'head' + fuzz; return m;
  });
}

let specs: Part[][] | null = null, studs: Part[] | null = null; const caps = new Map<string, Part[]>();
function glasses(kind: number) {
  specs ??= [false, true].map(dark => { const g = new Kit(); for (const s of [-1, 1]) { g.torus(s * 0.034, 1.697, 0.108, 0.023, dark ? 0.0018 : 0.0028, '#191919', [0, s * 0.2, 0], 'gloss'); g.cyl(s * 0.034, 1.697, 0.107, 0.022, 0.022, 0.002, dark ? '#1c1a1c' : '#3a464c', dark ? 'gloss' : 'glass', [Math.PI / 2, 0, -s * 0.2], 16); g.tube([[s * 0.057, 1.7, 0.1], [s * 0.076, 1.703, 0.05], [s * 0.078, 1.698, -0.005]], 0.0026, '#191919', 'gloss', 8); } g.box(0, 1.7, 0.112, 0.022, 0.004, 0.004, '#191919', 'gloss'); const p = g.parts(AM); if (dark) for (const q of p) q.geometry.translate(0, -1.697, 0).scale(1.04, 0.74, 1).translate(0, 1.694, 0); return p; }); return specs[kind === 2 ? 1 : 0];
}
/** Cotton cap with a stitched crown and curved brim, or the same one worn backwards with the buckle over the forehead. */
function cap(c: string, back: boolean) {
  const key = c + back; let p = caps.get(key); if (p) return p; const g = new Kit(), t = back ? new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -0.004) : new THREE.Matrix4(); g.add(new THREE.SphereGeometry(0.112, 28, 14, 0, 7, 0, 1.62), c, new THREE.Matrix4().makeScale(0.88, 0.98, 1.08).setPosition(0, 1.728, 0.004)); g.ball(0, 1.839, 0.004, 0.011, '#2a2622'); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.5; g.box(Math.sin(a) * 0.088, 1.722 - Math.abs(a) * 0.012, 0.115 + Math.cos(a) * 0.045, 0.026, 0.009, 0.085, c, 'flat', [0.16, a * 0.5, 0]); }
  p = g.parts(AM); for (const q of p) q.geometry.applyMatrix4(t); if (back) p.push(...new Kit().box(0, 1.748, 0.122, 0.022, 0.012, 0.005, '#c9ccd0', 'gloss', [-0.1, 0, 0]).parts(AM)); caps.set(key, p); return p;
}

/** Small differences between faces, by a seed per person. */
function sculpt(p: THREE.Vector3, f: number[]) { const y = p.y; if (y <= 1.5) return; const S = THREE.MathUtils.smoothstep, jaw = 1 - S(y, 1.6, 1.69), top = S(y, 1.6, 1.7); p.x *= 1 + f[0] * 0.09 * jaw + f[1] * 0.045 * top; p.y += (y - 1.6) * f[2] * 0.05; p.z += f[3] * 0.007 * jaw * S(p.z, 0.04, 0.09) + Math.exp(-(((y - 1.665) / 0.022) ** 2) - (p.x / 0.02) ** 2) * f[4] * 0.008 * (p.z > 0.05 ? 1 : 0); }

const geos = new Map<string, THREE.BufferGeometry>();
export interface Head { meshes: [string, THREE.BufferGeometry, THREE.Material][]; pinned: Part[] }
/** The body's own head is cut off at this height of the resting person, rising over the shoulders; the lower edge of the neck lies just over it. */
const seam = (x: number) => 1.472 + 0.55 * Math.max(0, Math.abs(x) - 0.065);
/** The body without its own head. */
export function bodyOnly(g: THREE.BufferGeometry, key: string): THREE.BufferGeometry {
  const k = 'body' + key; let q = geos.get(k); if (q) return q; const R = g.attributes.rest, I = g.index!, keep: number[] = [], up = (i: number) => R.getY(i) > seam(R.getX(i)) + 0.004 && Math.abs(R.getX(i)) < 0.2;
  for (let i = 0; i < I.count; i += 3) { const x = I.getX(i), y = I.getX(i + 1), z = I.getX(i + 2); if (!(up(x) && up(y) && up(z))) keep.push(x, y, z); } q = new THREE.BufferGeometry(); for (const n of Object.keys(g.attributes)) q.setAttribute(n, g.attributes[n]); q.setIndex(keep); geos.set(k, q); return q;
}

/** Head, eyes, brows, hair and whatever is worn on the head, moved so that the eyes sit where this body has them. */
export function headFor(a: Assets, lib: People, look: Look, face: number, body: THREE.BufferGeometry, brow: THREE.Vector3, worn = ''): Head {
  const src = a.models.get('heads')!, f = [0, 1, 2, 3, 4].map(i => Math.sin(face * 12.9898 + i * 78.233) * 0.95), D = brow.clone().sub(OLD_BROW), ix = new Map(lib.bones.map((b, i) => [b.name, i] as const)), out: Head['meshes'] = [];
  const get = (name: string, layer = 0) => {
    const key = [name, look.who, face, layer, name === 'Skin_Head' ? worn : ''].join(); let g = geos.get(key); if (g) return g; const m = src.scene.getObjectByName(name) as THREE.SkinnedMesh; src.scene.updateMatrixWorld(true);
    const s = m.geometry, n = s.attributes.position.count, pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = new THREE.Vector3(), w = new THREE.Vector3(), B = body.attributes.position, BN = body.attributes.normal, BI = body.attributes.skinIndex, BW = body.attributes.skinWeight, near: number[] = [], bare = new Set<number>(name === 'Skin_Head' ? body.index!.array : []), under = new Uint8Array(n);
    if (name === 'Skin_Head') for (let i = 0; i < B.count; i++) if (B.getY(i) > 1.3 + D.y && B.getY(i) < 1.66 + D.y && Math.abs(B.getX(i)) < 0.3) near.push(i); const joint = m.skeleton.bones.map(b => ix.get(b.name) ?? 0);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(s.attributes.position, i); v.toArray(rest, i * 3); const y = v.y - seam(v.x); sculpt(v, f); if (layer) { const c = Math.sign(v.x) * 0.0325; v.x = c + (v.x - c) * 1.06; v.y = 1.699 + (v.y - 1.699) * 1.06; v.z += 0.0022; } v.add(D); w.fromBufferAttribute(s.attributes.normal, i);
      const nape = 1 - THREE.MathUtils.smoothstep(rest[i * 3 + 2], -0.07, 0.01) /* these necks are thicker behind than the body's, and would lie over the collar */, k = near.length ? 1 - THREE.MathUtils.smoothstep(y, 0.045 + 0.04 * nape, 0.1 + 0.07 * nape) : 0; let on = -1;
      if (k > 0) { /* onto the body's skin, a hair's breadth outside it; three steps, as each lands on the plane of the nearest bit only */ const u = v.clone(), N = new THREE.Vector3(), t = new THREE.Vector3(); for (let step = 0; step < 3; step++) { let best = 9; for (const q of near) { const d = (B.getX(q) - u.x) ** 2 + (B.getY(q) - u.y) ** 2 + (B.getZ(q) - u.z) ** 2; if (d < best) { best = d; on = q; } } N.fromBufferAttribute(BN, on); u.addScaledVector(N, t.fromBufferAttribute(B, on).sub(u).dot(N)); }
        if (y < 0.05 && !bare.has(on)) under[i] = 1; u.addScaledVector(N, 0.0012 - 0.008 * (1 - THREE.MathUtils.smoothstep(y, -0.012, 0.002)) /* the ragged edge dips under the body's skin */); v.lerp(u, k); w.lerp(N, k).normalize(); }
      v.toArray(pos, i * 3); w.toArray(nor, i * 3); if (s.attributes.uv) { uv[i * 2] = s.attributes.uv.getX(i); uv[i * 2 + 1] = s.attributes.uv.getY(i); } let t = 0; for (let q = 0; q < 4; q++) { si[i * 4 + q] = joint[s.attributes.skinIndex.getComponent(i, q)]; t += sw[i * 4 + q] = s.attributes.skinWeight.getComponent(i, q); } for (let q = 0; q < 4; q++) sw[i * 4 + q] /= t || 1;
      if (on >= 0) { /* and it bends the way the body does there */ const W = new Map<number, number>(); for (let q = 0; q < 4; q++) { const h = si[i * 4 + q], o = BI.getComponent(on, q); W.set(h, (W.get(h) ?? 0) + sw[i * 4 + q] * (1 - k)); W.set(o, (W.get(o) ?? 0) + BW.getComponent(on, q) * k); } const top = [...W].sort((l, r) => r[1] - l[1]).slice(0, 4), sum = top.reduce((l, r) => l + r[1], 0) || 1; for (let q = 0; q < 4; q++) { si[i * 4 + q] = top[q]?.[0] ?? 0; sw[i * 4 + q] = (top[q]?.[1] ?? 0) / sum; } }
    }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const I = s.index!, keep: number[] = []; for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (name !== 'Skin_Head' || t.some(q => rest[q * 3 + 1] > seam(rest[q * 3]) - 0.012) && !t.every(q => under[q]) /* covered by clothes */) keep.push(...t); } g.setIndex(keep); geos.set(key, g); return g;
  };
  const short = look.hair > 5, hairs = once('hair' + look.hairColor + short, () => new THREE.MeshStandardMaterial({ color: look.hairColor, roughness: short ? 0.95 : 0.5, normalMap: a.texture('hair_1_normal.webp'), side: THREE.DoubleSide }));
  out.push(['Head', get('Skin_Head'), skin(a, look.skin, look.beard)], ['Eyes', get('Eyes'), once('eye', () => new THREE.MeshStandardMaterial({ map: own(a, 'eye.webp', true), roughness: 0.18 }))], ['Lids', get('Eyes', 1), once('lid' + look.skin, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(...(NECK[look.skin] ?? NECK[1])).multiplyScalar(0.8), roughness: 0.6 }))], ['Brows', get('Eyebrows'), hairs], ['Hair', get(look.hair === 0 ? 'Hair_SimpleParted' : 'Hair_Buzzed'), hairs]); if (look.beard === 1) out.push(['Beard', get('Hair_Beard'), hairs]);
  const pinned: Part[] = [], grown = hairGeometry(look.hair); if (grown) pinned.push({ geometry: grown, material: once('locks' + look.hairColor, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hairColor).multiplyScalar(1.5), vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })) });
  if (look.glasses) pinned.push(...glasses(look.glasses)); if (look.hair === 2 || look.hair === 7) pinned.push(...cap(look.topAccent, look.hair === 7)); if (look.who === 2) { if (!studs) { const k = new Kit(); for (const s of [-1, 1]) k.ball(s * 0.087, 1.662, -0.006, 0.0042, '#e8ecf0', 'gloss'); studs = k.parts(AM); } pinned.push(...studs); }
  return { meshes: out, pinned: pinned.map(p => ({ ...p, geometry: p.geometry.clone().translate(D.x, D.y, D.z) })) };
}
