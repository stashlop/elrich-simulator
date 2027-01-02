import * as THREE from 'three';
import { WALLS } from '../world/draw';
import type { Quality } from './Engine';

/** A lamp somewhere in town: where it stands and which way it faces. */
export type Post = { x: number; z: number; r: number; d?: number };
/** An open shop, a food stall or a little temple: where its tube hangs, which way it shines out, and its colour. */
export interface Front extends Post { y: number; c: THREE.Color; k: number; /** Hangs under a roof and shines straight down. */ down?: boolean }
interface Slot<T> { l: T | null; k: number }
/** What moves, or may be gone in the next picture: everything in view except houses and walls. */
class Movers extends THREE.Frustum { intersectsObject(o: THREE.Object3D) { return !o.layers.isEnabled(WALLS) && super.intersectsObject(o); } }

/** How many lights and shadows each setting pays for. Every light is looked at by every pixel; a shadow is drawn once more, but read only where its lamp shines. */
const LAMPS: Record<Quality, number> = { lowest: 2, low: 2, medium: 3, high: 4, ultra: 5 }, FRONTS: Record<Quality, number> = { lowest: 0, low: 0, medium: 1, high: 2, ultra: 3 }, SHADES: Record<Quality, number> = { lowest: 0, low: 0, medium: 1024, high: 1024, ultra: 2048 };
/** Height of the lamp over the road. The part behind the point says how far below it the light lands, which the shaders turn into light thrown back from there (see `bounce` in draw.ts). */
const HIGH = 7.2, landing = (reach: number, hit: number) => reach + Math.min(0.4, hit / 100);

/**
 * The lights of the street. There are only a few real ones: they move to whatever stands nearest, and each fades out before it leaves. Street lamps
 * throw real shadows, which is what keeps people, dogs, stalls and cars on the ground instead of floating over it. Houses never move, and they are most
 * of the work: their part of a shadow is drawn once for every lamp and kept, and only what moves is drawn over a copy of it from then on.
 */
export class Lights {
  readonly lamps: THREE.SpotLight[] = []; readonly fronts: THREE.SpotLight[] = []; private at: Slot<Post>[] = []; private by: Slot<Front>[] = []; private last = 0; private turn = 0; private other = 0; /** Whether street lamps throw shadows at this setting. */ shaded = false; private walls: { l: THREE.SpotLight; key: number; stale: boolean }[] = [];
  /** The stage says which houses stand near a lamp. */ solid: (x: number, z: number, r: number) => THREE.Object3D[] = () => [];
  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, /** How many lamps may throw shadows at most: every one of them needs room in the shaders. */ private most: number) {
    for (let i = 0; i < 5; i++) { const l = new THREE.SpotLight('#ffd49a', 0, landing(22, HIGH), 1.05, 0.7, 1.4), s = l.shadow; s.bias = -0.0012; s.normalBias = 0.035; s.radius = 2.2; s.camera.near = 0.55; /* below its own head */ s.autoUpdate = false; l.visible = false; scene.add(l, l.target); this.lamps.push(l); this.at.push({ l: null, k: 0 });
      const w = l.clone(false); w.target = new THREE.Object3D(); w.shadow.autoUpdate = false; w.shadow.camera.layers.set(WALLS); const q = { l: w, key: NaN, stale: true }; this.walls.push(q); Object.assign(s, { _frustum: new Movers() }); const port = s.getViewport.bind(s); s.getViewport = n => { /* three.js asks for this when the picture is empty and nothing has been drawn into it yet */ this.build(q, l); return port(n); }; }
    for (let i = 0; i < 3; i++) { const l = new THREE.SpotLight('#ffffff', 0, landing(10, 2.6), 1.12, 0.85, 1.5); l.visible = false; scene.add(l, l.target); this.fronts.push(l); this.by.push({ l: null, k: 0 }); }
  }
  setQuality(q: Quality, phone: boolean) {
    const size = phone && q === 'medium' ? 0 : SHADES[q]; this.shaded = size > 0;
    this.lamps.forEach((l, i) => { l.visible = i < LAMPS[q]; l.castShadow = size > 0 && i < this.most; const s = l.shadow; if (size && s.mapSize.x !== size || !l.castShadow) { s.map?.dispose(); s.map = null; } if (size) s.mapSize.set(size, size); s.needsUpdate = true; const w = this.walls[i], k = w.l.shadow; k.map?.dispose(); k.map = null; k.mapSize.copy(s.mapSize); w.key = NaN; }); this.fronts.forEach((l, i) => { l.visible = i < FRONTS[q]; });
  }
  /** Moves the lights to the lamps and shops around a point on the ground. `power` is the town's electricity. */
  serve(x: number, z: number, lamps: Post[], fronts: Front[], power: number) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    hand(this.lamps, this.at, lamps, x, z, 70, dt, (q, l, k, fresh) => { const a = l.x + Math.sin(l.r) * 2.1, b = l.z + Math.cos(l.r) * 2.1; q.position.set(a, HIGH, b); q.target.position.set(a, 0, b); q.intensity = 95 * power * k; if (fresh) q.shadow.needsUpdate = true; });
    hand(this.fronts, this.by, fronts, x, z, 34, dt, (q, l, k) => { const s = Math.sin(l.r), c = Math.cos(l.r); q.position.set(l.x, l.y, l.z); if (l.down) q.target.position.set(l.x, 0, l.z); else q.target.position.set(l.x + s * 2, l.y - 1.15, l.z + c * 2); q.distance = landing(10, l.down ? l.y : 2.6); q.angle = l.down ? 1.34 : 1.12; q.color.copy(l.c); q.intensity = l.k * power * k; });
  }
  /** Starts a shadow with the houses around its lamp: drawn now if they have changed, copied otherwise. */
  private build(q: { l: THREE.SpotLight; stale: boolean }, lamp: THREE.SpotLight) {
    const r = this.renderer, w = q.l, s = w.shadow, into = lamp.shadow.map as THREE.WebGLRenderTarget; if (q.stale || !s.map) {
      q.stale = false; w.position.copy(lamp.position); w.target.position.copy(lamp.target.position); w.updateMatrixWorld(); w.target.updateMatrixWorld(); const near = this.solid(w.position.x, w.position.z, 16), was = near.map(o => o.visible); near.forEach(o => { o.visible = true; /* also what the player does not look at just now */ });
      s.needsUpdate = r.shadowMap.needsUpdate = true; (r.shadowMap as unknown as { render(l: THREE.Light[], s: THREE.Scene, c: THREE.Camera): void }).render([w], this.scene, s.camera); near.forEach((o, i) => { o.visible = was[i]; }); }
    r.copyTextureToTexture(s.map!.depthTexture!, into.depthTexture!); r.setRenderTarget(into);
  }
  /** Says which shadows are drawn anew with this picture: the lamp nearest to the player twice as often as all others together. Returns whether there is anything to do. */
  shade(eye: THREE.Vector3): boolean {
    if (!this.shaded) return false; let near = -1, d = 1e9, any = false; let spare = 1; const lit = (i: number) => this.lamps[i].visible && this.lamps[i].castShadow && !!this.at[i].l;
    for (let i = 0; i < 5; i++) if (lit(i)) { const p = this.lamps[i].position, q = this.walls[i]; let key = p.x * 31 + p.z; for (const o of this.solid(p.x, p.z, 16)) key += o.id * 7919; if (key === q.key) continue; /* one at a time, unless it has just been moved here */ if (q.l.position.x === p.x && q.l.position.z === p.z && !spare--) continue; q.key = key; q.stale = this.lamps[i].shadow.needsUpdate = true; }
    for (let i = 0; i < 5; i++) if (lit(i)) { const p = this.lamps[i].position, e = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2; if (e < d) { d = e; near = i; } }
    if (near >= 0) { this.lamps[near].shadow.needsUpdate = true; if (this.turn++ % 2) for (let n = 1; n < 5; n++) { const i = (this.other + n) % 5; if (i !== near && lit(i)) { this.lamps[i].shadow.needsUpdate = true; this.other = i; break; } } }
    for (let i = 0; i < 5; i++) any ||= lit(i) && this.lamps[i].shadow.needsUpdate; return any;
  }
}

/** Gives the nearest places the lights there are. A light stays where it is as long as its place is among the nearest, and fades out before it goes. */
function hand<T extends Post>(lights: THREE.SpotLight[], S: Slot<T>[], all: T[], x: number, z: number, far: number, dt: number, put: (q: THREE.SpotLight, l: T, k: number, fresh: boolean) => void) {
  let n = 0; while (n < lights.length && lights[n].visible) n++; const C: T[] = [];
  if (n) for (const l of all) { l.d = (l.x - x) ** 2 + (l.z - z) ** 2; if (l.d > far * far || (C.length === n && l.d >= C[n - 1].d!)) continue; let i = C.length < n ? C.length : n - 1; while (i > 0 && C[i - 1].d! > l.d) { C[i] = C[i - 1]; i--; } C[i] = l; }
  const cut = !S.some(s => s.l && C.includes(s.l)); /* somewhere else altogether */
  for (let i = 0; i < n; i++) { const s = S[i], q = lights[i], stay = !!s.l && C.includes(s.l); let fresh = false; if (!stay && (s.k <= 0 || cut || !s.l)) { s.l = null; for (const l of C) if (!S.some(o => o.l === l)) { s.l = l; fresh = true; break; } s.k = cut ? 1 : 0; } else s.k = Math.max(0, Math.min(1, s.k + (stay ? dt : -dt) * 3)); if (!s.l) { q.intensity = 0; continue; } put(q, s.l, s.k, fresh); }
  for (let i = n; i < S.length; i++) S[i].l = null;
}
