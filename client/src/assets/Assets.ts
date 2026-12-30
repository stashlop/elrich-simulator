import * as THREE from 'three';
import { relaxStance } from '../animations/clips';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = '/assets/', PLAIN: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, halfOf = (i: { width: number; height: number }) => ({ resizeWidth: Math.max(1, i.width >> 1), resizeHeight: Math.max(1, i.height >> 1), resizeQuality: 'high' as const });
const PROPS = ['plastic_monobloc_chair_01', 'wooden_crate_02', 'covered_car', 'metal_trash_can', 'painted_wooden_bench', 'trashbag', 'concrete_road_barrier', 'small_lpg_tank', 'utility_box_01', 'cardboard_box_01', 'shrub_02',
  'dog_a', 'dog_b', 'cow', 'cat', 'vending'];

/** Loads everything from /public/assets. No third-party URL is ever contacted while playing. */
export class Assets {
  readonly manager = new THREE.LoadingManager();
  private gl = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder); private tl = new THREE.TextureLoader(this.manager); private hl = new HDRLoader(this.manager);
  readonly models = new Map<string, GLTF>(); clips: THREE.AnimationClip[] = []; private tex = new Map<string, THREE.Texture>(); private hdr = new Map<string, Promise<THREE.DataTexture>>();
  anisotropy = 8; failed: string[] = []; /** For phones: every picture at half its width and height, which takes a quarter of the memory. */ half = false;
  onProgress: (p: number, what: string) => void = () => {};

  private loading = false; private waiting: (() => void)[] = [];
  /** Waits until everything asked for so far has come, but no longer than that. */
  idle(ms: number) { return new Promise<void>(go => { if (!this.loading) return go(); this.waiting.push(go); setTimeout(go, ms); }); }
  constructor() { let max = 0; this.manager.onStart = () => { this.loading = true; }; this.manager.onLoad = () => { this.loading = false; for (const f of this.waiting.splice(0)) f(); }; this.manager.onProgress = (url, a, b) => { max = Math.max(max, a / Math.max(b, 50)); this.onProgress(max, url.split('/').pop()!); }; this.manager.onError = u => { this.failed.push(u); console.error('[assets] failed', u); }; }

  /** Everything the menu cannot do without, and that sky. */
  async loadAll(sky: string) {
    const model = async (n: string) => { try { this.models.set(n, await this.gl.loadAsync(BASE + 'models/' + n + '.glb')); await this.small(this.models.get(n)!); } catch (e) { console.error('[assets] model', n, e); } };
    await Promise.all([...PROPS, 'people_m', 'people_f', 'people_m_lod', 'people_f_lod', 'heads'].map(model).concat([this.gl.loadAsync(BASE + 'animations/humanoid.glb').then(g => { this.clips = g.animations; }), this.hdri(sky).then(() => {})]));
    if (!['people_m', 'people_f', 'people_m_lod', 'people_f_lod', 'heads'].every(n => this.models.has(n)) || !this.clips.length) throw new Error('Character files did not load. Check your connection and reload.');
    relaxStance(this.clips, this.models.get('people_m')!.scene);
  }
  texture(file: string, opts: { srgb?: boolean; repeat?: boolean } = {}): THREE.Texture {
    const k = file + (opts.srgb ? 's' : ''); let t = this.tex.get(k);
    if (!t) { t = this.half ? this.shrunk(BASE + 'textures/' + file) : this.tl.load(BASE + 'textures/' + file); if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace; if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.anisotropy; this.tex.set(k, t); } return t;
  }
  private busy = 0; private queue: (() => Promise<void>)[] = [];
  /** A few at a time: all of them unpacked at once would need more memory than some phones have. */
  private async turn(job?: () => Promise<void>) { if (job) this.queue.push(job); if (this.busy > 3) return; const next = this.queue.shift(); if (!next) return; this.busy++; await next(); this.busy--; void this.turn(); }
  private shrunk(url: string) {
    const t = new THREE.Texture(); this.manager.itemStart(url); void this.turn(async () => {
      try { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); const full = await createImageBitmap(await r.blob(), PLAIN), flip = t.flipY; t.image = await createImageBitmap(full, { ...PLAIN, ...halfOf(full), ...(flip ? { imageOrientation: 'flipY' as const } : {}) }); full.close(); /* the graphics chip cannot turn these over by itself */ t.flipY = false; t.needsUpdate = true; } catch { this.manager.itemError(url); } finally { this.manager.itemEnd(url); }
    }); return t;
  }
  /** The same for pictures that come inside a model. */
  private async small(g: GLTF) {
    if (!this.half) return; const all = new Map<THREE.Texture["source"], THREE.Texture[]>(); g.scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const k of m ? Array.isArray(m) ? m : [m] : []) for (const v of Object.values(k)) if (v instanceof THREE.Texture && v.image?.width > 512) { const l = all.get(v.source) ?? []; if (!l.includes(v)) l.push(v); all.set(v.source, l); } });
    for (const [s, l] of all) { const full = s.data as ImageBitmap; s.data = await createImageBitmap(full, { ...PLAIN, ...halfOf(full) }); full.close?.(); for (const t of l) t.needsUpdate = true; }
  }
  hdri(name: string) { let p = this.hdr.get(name); if (!p) { p = this.hl.loadAsync(BASE + 'textures/' + name + '.hdr').then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }); this.hdr.set(name, p); } return p; }
}
