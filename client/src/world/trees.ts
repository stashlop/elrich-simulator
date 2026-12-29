import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from '../assets/Assets';
import { Rng } from '../../../shared/rng';
import type { Part } from './GeoBuilder';
import { grain, GRAIN } from './grain';
import { weather } from './materials';
import { mirror } from './water';

/** How a kind of tree grows. `sheet` is the bunch of leaves it wears: broad, long, heart-shaped or feathery. */
interface Habit { h: number; fork: number; r: number; lean: number; limbs: number; spread: number; rise: number; sheet: number; card: number; round: [number, number]; tint: [number, number, number]; bunches: number }
const HABIT: Habit[] = [
  /* mango: a dense round crown */ { h: 8.5, fork: 0.27, r: 0.27, lean: 0.12, limbs: 5, spread: 0.85, rise: 0.75, sheet: 1, card: 2.1, round: [3.1, 2.5], tint: [0.95, 1, 0.9], bunches: 118 },
  /* peepal: tall, loose, on a fluted trunk */ { h: 9.5, fork: 0.32, r: 0.34, lean: 0.1, limbs: 5, spread: 0.72, rise: 1.0, sheet: 2, card: 2.0, round: [2.9, 3.1], tint: [1, 1, 0.92], bunches: 112 },
  /* rain tree: a wide, flat umbrella */ { h: 7.5, fork: 0.34, r: 0.25, lean: 0.2, limbs: 6, spread: 1.15, rise: 0.5, sheet: 3, card: 2.3, round: [3.7, 1.7], tint: [1.05, 1.05, 0.9], bunches: 124 },
  /* neem */ { h: 9, fork: 0.36, r: 0.22, lean: 0.16, limbs: 5, spread: 0.78, rise: 0.9, sheet: 0, card: 1.9, round: [2.7, 2.8], tint: [0.9, 0.98, 0.95], bunches: 110 },
];
/** Trees further away than this are drawn from the light version. */
export const TREE_FAR = 40;
export const isTree = (k: string) => /^(tree\d|palm|bushes)/.test(k);

class Mesh { p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
  /** A bent, tapering limb. Bark runs along it. */
  limb(pts: THREE.Vector3[], r0: number, r1: number, sides: number, dark: number, flare = 0) {
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), o = this.p.length / 3, n = pts.length - 1; let run = 0; A.set(1, 0, 0);
    for (let k = 0; k <= n; k++) { T.subVectors(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)]).normalize(); A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A); const t = k / n; if (k) run += pts[k].distanceTo(pts[k - 1]);
      for (let s = 0; s <= sides; s++) { const a = s / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), root = flare * Math.max(0, 1 - t * n * 0.8) ** 2, r = (r0 + (r1 - r0) * t) * (1 + root * (0.55 + 0.45 * Math.cos(a * 5 + 1))), d = pts[k]; this.p.push(d.x + (A.x * x + B.x * y) * r, d.y + (A.y * x + B.y * y) * r, d.z + (A.z * x + B.z * y) * r); this.n.push(A.x * x + B.x * y, A.y * x + B.y * y, A.z * x + B.z * y); this.u.push(s / sides * Math.max(1, Math.round(r0 * 7)), run * 0.42); const c = dark * (k === 0 && flare ? 0.55 : 1); this.c.push(c, c, c); } }
    for (let k = 0; k < n; k++) for (let s = 0; s < sides; s++) { const a = o + k * (sides + 1) + s, b = a + sides + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  /** One card with a bunch of leaves, stem at p, growing towards d. Its light comes from the shape of the whole crown, not from the card. */
  card(p: THREE.Vector3, d: THREE.Vector3, side: THREE.Vector3, w: number, l: number, sheet: number, heart: THREE.Vector3, tint: [number, number, number], shade: (y: THREE.Vector3) => number) {
    const o = this.p.length / 3, q = new THREE.Vector3(), n = new THREE.Vector3(), cx = sheet % 2, cy = sheet >> 1; for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { q.copy(p).addScaledVector(side, a * w).addScaledVector(d, b * l); if (b) q.y -= l * 0.1; n.subVectors(q, heart).normalize(); n.y += 0.25; n.normalize(); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push((cx + 0.5 + a * 0.992) / 2, 1 - (cy + 1 - b * 0.992 - 0.004) / 2); const s = shade(q); this.c.push(tint[0] * s, tint[1] * s, tint[2] * s); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

let bark: THREE.MeshStandardMaterial | null = null, leaf: THREE.MeshStandardMaterial | null = null, frond: THREE.MeshStandardMaterial | null = null;
function materials(a: Assets) {
  bark ??= weather(new THREE.MeshStandardMaterial({ map: a.texture('bark_diff.webp', { srgb: true }), normalMap: a.texture('bark_nor.webp'), roughnessMap: a.texture('bark_arm.webp'), roughness: 1, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(1.3, 1.3) }), { dirt: 0.3, arm: true });
  leaf ??= foliage(a.texture('leaves_diff.webp', { srgb: true, repeat: false }), 1024, 0.035); frond ??= foliage(a.texture('frond_diff.webp', { srgb: true, repeat: false }), 512, 0.05); return { bark, leaf, frond };
}
/** Leaves: cut out of their card, holding their thickness from far away, letting light through, and stirring in the night wind. */
function foliage(map: THREE.Texture, size: number, sway: number) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, metalness: 0, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, envMapIntensity: 0.6 });
  m.onBeforeCompile = s => { s.uniforms.uTime = mirror.t; s.uniforms.uNz = grain;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {vec2 at=instanceMatrix[3].xz;float k=smoothstep(1.,8.,transformed.y),w=sin(uTime*.9+at.x*.21+at.y*.17)+.5*sin(uTime*2.3+dot(transformed.xz,vec2(1.7,2.3))+at.x);transformed.xz+=vec2(.8,.6)*w*${sway.toFixed(3)}*(.25+k);transformed.y+=sin(uTime*3.1+dot(transformed.xz,vec2(3.1,2.7)))*.012;}
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GRAIN}`).replace('#include <map_fragment>', `#include <map_fragment>
      {vec2 q=vMapUv*${size}.;float mip=.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))));diffuseColor.a*=1.+max(0.,mip)*.32;}`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // the crown's rounded light would otherwise give every leaf at its rim a pale glaze
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor*=.35;material.specularColorBlended*=.35;material.specularF90=.06;')
      // light that comes through from behind
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/g, x => `${x}\nreflectedLight.directDiffuse+=directLight.color*material.diffuseColor*vec3(1.1,1.25,.45)*.09*saturate(.35-dot(geometryNormal,directLight.direction));`)); };
  m.customProgramCacheKey = () => 'leaf' + size; return m;
}

/** Grows a tree. The light version has the same outline from a tenth of the triangles. */
export function tree(a: Assets, kind: number, light: boolean): Part[] {
  const H = HABIT[kind], r = new Rng(900 + kind * 17), wood = new Mesh(), green = new Mesh(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), tips: { p: THREE.Vector3; d: THREE.Vector3 }[] = [], top = H.h - H.round[1] * 0.95, heart = V(H.lean * H.h * 0.35, top, 0);
  const path = (p: THREE.Vector3, d: THREE.Vector3, len: number, n: number, wob: number, up: number) => { const out = [p.clone()], q = p.clone(), e = d.clone(); for (let i = 0; i < n; i++) { e.x += r.range(-wob, wob); e.z += r.range(-wob, wob); e.y += up / n; e.normalize(); q.addScaledVector(e, len / n); out.push(q.clone()); } return { out, e }; };
  const fork = H.h * H.fork, trunk = path(V(0, -0.15, 0), V(H.lean, 1, r.range(-0.08, 0.08)).normalize(), fork + 0.15, 4, 0.09, 0.2); wood.limb(trunk.out, H.r * 1.12, H.r * 0.8, light ? 5 : 11, 1, 0.75);
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => { const { out, e } = path(p, d, len, depth ? 4 : 3, 0.2, H.rise * 0.35); if (!light || depth > 0) wood.limb(out, rad, rad * 0.55, light ? 3 : depth > 1 ? 7 : depth ? 5 : 4, 0.86); const end = out[out.length - 1]; tips.push({ p: end, d: e }); if (!depth) { tips.push({ p: out[1], d: e }); return; }
    const n = depth > 1 ? 3 : 2; for (let k = 0; k < n; k++) { const t = r.range(0.45, 1), i = Math.min(out.length - 2, Math.floor(t * (out.length - 1))), s = out[i].clone().lerp(out[i + 1], t * (out.length - 1) - i), q = e.clone().add(V(r.range(-1, 1), r.range(-0.15, 0.7), r.range(-1, 1)).multiplyScalar(0.95)).normalize(); grow(s, q, len * r.range(0.55, 0.78), rad * 0.52, depth - 1); } };
  const at = trunk.out[trunk.out.length - 1]; for (let k = 0; k < H.limbs; k++) { const an = k / H.limbs * Math.PI * 2 + r.range(-0.35, 0.35), up = k === 0 ? 2.2 : H.rise; grow(at.clone().add(V(0, r.range(-0.35, 0), 0)), V(Math.cos(an) * H.spread, up, Math.sin(an) * H.spread).normalize(), (H.h - fork) * r.range(0.42, 0.56), H.r * r.range(0.42, 0.6), 2); }
  // bunches of leaves: some on the twigs, the rest filling the outline of the crown
  const shade = (p: THREE.Vector3) => { const x = (p.x - heart.x) / H.round[0], y = (p.y - heart.y) / H.round[1], z = (p.z - heart.z) / H.round[0], d = Math.min(1, Math.hypot(x, y, z)); return (0.32 + 0.68 * d * d) * (0.74 + 0.26 * Math.max(-1, Math.min(1, y))); };
  const n = light ? 34 : H.bunches, big = light ? 1.75 : 1; for (let k = 0; k < n; k++) { let p: THREE.Vector3, d: THREE.Vector3; if (k < n * 0.45) { const t = tips[r.int(0, tips.length - 1)]; p = t.p.clone(); d = t.d.clone().add(V(r.range(-0.9, 0.9), r.range(-0.4, 0.5), r.range(-0.9, 0.9))).normalize(); } else { const an = k * 2.39996, y = 1 - 2 * ((k - n * 0.45) / (n * 0.55)), q = Math.sqrt(Math.max(0, 1 - y * y)), lump = 0.68 + 0.22 * Math.sin(an * 2 + kind) * Math.cos(y * 4 + kind); d = V(Math.cos(an) * q, y, Math.sin(an) * q); p = V(heart.x + d.x * H.round[0] * lump, heart.y + Math.max(-0.6, d.y) * H.round[1] * lump, heart.z + d.z * H.round[0] * lump); d.add(V(r.range(-0.5, 0.5), r.range(-0.1, 0.5), r.range(-0.5, 0.5))).normalize(); }
    const w = H.card * r.range(0.8, 1.2) * big, side = V(d.z, r.range(-0.4, 0.4), -d.x); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.addScaledVector(d, -side.dot(d)).normalize(); const hue = r.range(0.84, 1.16), tint: [number, number, number] = [H.tint[0] * hue * r.range(0.94, 1.12), H.tint[1] * hue, H.tint[2] * hue], start = p.clone().addScaledVector(d, -w * 0.38); green.card(start, d, side, w, w, H.sheet, heart, tint, shade); if (!light) { const s2 = new THREE.Vector3().crossVectors(d, side).normalize(); green.card(start, d, s2, w, w, H.sheet, heart, tint, shade); } }
  const M = materials(a); return [{ geometry: wood.geo(), material: M.bark }, { geometry: green.geo(), material: M.leaf }];
}

/** A coconut palm: a leaning, ringed trunk, some eighteen leaves arching under their own weight, and a bunch of nuts. */
export function palm(a: Assets, light: boolean): Part[] {
  const r = new Rng(77), wood = new Mesh(), green = new Mesh(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), H = 7.4, n = light ? 4 : 9, pts: THREE.Vector3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(0.95 * t * t + 0.12 * Math.sin(t * 5), -0.1 + H * t, 0.22 * Math.sin(t * 3))); } wood.limb(pts, 0.165, 0.1, light ? 5 : 9, 0.92, 0.7);
  const top = pts[n], N = light ? 12 : 21, seg = light ? 3 : 6, heart = top.clone().add(V(0, -0.4, 0)); for (let k = 0; k < N; k++) { const an = k * 2.39996, t0 = k / N, rise = 1.25 - t0 * 1.75, L = r.range(2.7, 3.35) * (t0 < 0.12 ? 0.75 : 1), wd = 0.86 * (light ? 1.25 : 1), dir = V(Math.cos(an), 0, Math.sin(an)), side = V(-dir.z, 0, dir.x), p = top.clone().add(V(0, 0.06 - t0 * 0.16, 0)); let ang = rise; const row: THREE.Vector3[][] = [], old = t0 > 0.86;
    for (let s = 0; s <= seg; s++) { const e = dir.clone().multiplyScalar(Math.cos(ang)).add(V(0, Math.sin(ang), 0)), up = dir.clone().multiplyScalar(-Math.sin(ang)).add(V(0, Math.cos(ang), 0)), fold = 0.2 + 0.25 * s / seg; if (s) p.addScaledVector(e, L / seg); row.push([p.clone().addScaledVector(side, -wd / 2).addScaledVector(up, -wd * fold), p.clone(), p.clone().addScaledVector(side, wd / 2).addScaledVector(up, -wd * fold)]); ang -= (1.55 + 0.35 * t0 + r.range(-0.1, 0.1)) / seg; }
    const o = green.p.length / 3, nm = new THREE.Vector3(); row.forEach((q, s) => q.forEach((c, j) => { green.p.push(c.x, c.y, c.z); nm.subVectors(c, heart).normalize(); nm.y += 0.55; nm.normalize(); green.n.push(nm.x, nm.y, nm.z); green.u.push(j / 2 * 0.98 + 0.01, s / seg * 0.99 + 0.005); const h = (old ? 0.7 : 0.92) * (0.62 + 0.38 * s / seg) * r.range(0.95, 1.05); green.c.push(h * (old ? 1.5 : 1), h * (old ? 1.02 : 1), h * (old ? 0.7 : 0.9)); })); for (let s = 0; s < seg; s++) for (let j = 0; j < 2; j++) { const q = o + s * 3 + j; green.i.push(q, q + 1, q + 4, q, q + 4, q + 3); } }
  const M = materials(a), trunk = wood.geo(); if (light) return [{ geometry: trunk, material: M.bark }, { geometry: green.geo(), material: M.frond }];
  const nuts: THREE.BufferGeometry[] = []; for (let k = 0; k < 7; k++) { const an = k * 2.4, g = new THREE.SphereGeometry(0.115, 7, 5).scale(1, 1.2, 1).translate(top.x + Math.cos(an) * 0.2, top.y - 0.16 - (k % 3) * 0.12, top.z + Math.sin(an) * 0.2), c = new Float32Array(g.attributes.position.count * 3), q = k % 3 ? [0.5, 0.62, 0.22] : [0.75, 0.5, 0.22]; for (let i = 0; i < c.length; i++) c[i] = q[i % 3]; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); nuts.push(g); } return [{ geometry: mergeGeometries([trunk, ...nuts])!, material: M.bark }, { geometry: green.geo(), material: M.frond }];
}

/** Scrub that a person can crouch behind: leaves from the ground up. */
export function bush(a: Assets, light: boolean): Part[] {
  const r = new Rng(55), g = new Mesh(), heart = new THREE.Vector3(0, 0.15, 0), n = light ? 14 : 46, tint: [number, number, number] = [1, 1.04, 0.85], shade = (p: THREE.Vector3) => 0.3 + 0.7 * Math.min(1, Math.max(0, p.y) / 0.95);
  for (let k = 0; k < n; k++) { const x = r.range(-0.85, 0.85), z = r.range(-0.36, 0.36), y = r.range(-0.08, 0.32) * (1 - Math.abs(x) * 0.5), d = new THREE.Vector3(x * 0.55 + r.range(-0.4, 0.4), 1, z * 1.1 + r.range(-0.5, 0.5)).normalize(), w = r.range(0.62, 0.95) * (light ? 1.5 : 1), side = new THREE.Vector3(Math.cos(k * 2.4), 0, Math.sin(k * 2.4)); side.addScaledVector(d, -side.dot(d)).normalize(); g.card(new THREE.Vector3(x, y, z), d, side, w, w, k % 3 ? 0 : 3, heart, tint, shade); }
  return [{ geometry: g.geo(), material: materials(a).leaf }];
}
