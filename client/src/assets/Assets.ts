import * as THREE from 'three';
import { relaxStance } from '../animations/clips';
import { gaits } from '../animations/gait';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { meanOf, packable, Press, type Pic } from './press';

const BASE = '/assets/', PLAIN: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, halfOf = (i: { width: number; height: number }) => ({ resizeWidth: Math.max(1, i.width >> 1), resizeHeight: Math.max(1, i.height >> 1), resizeQuality: 'high' as const });
const NONE = new Uint8Array(0), PROPS = ['plastic_monobloc_chair_01', 'wooden_crate_02', 'covered_car', 'metal_trash_can', 'painted_wooden_bench', 'trashbag', 'concrete_road_barrier', 'small_lpg_tank', 'utility_box_01', 'cardboard_box_01',
  'dog_a', 'dog_b', 'cow', 'cat'];
/** Strands of hair and the three separate masks of some shoes lose too much when packed. Brows have a shape that cannot be packed. */
const RAW = /^(hair_|shoe_sneaker|shoe_kicks|brows)/;

/** Loads everything from /public/assets. No third-party URL is ever contacted while playing. */
export class Assets {
  readonly manager = new THREE.LoadingManager();
  private gl = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder); private tl = new THREE.TextureLoader(this.manager); private hl = new HDRLoader(this.manager);
  readonly models = new Map<string, GLTF>(); clips: THREE.AnimationClip[] = []; private tex = new Map<string, THREE.Texture>(); private hdr = new Map<string, Promise<THREE.DataTexture>>();
  anisotropy = 8; failed: string[] = []; /** For phones: every picture at half its width and height, which takes a quarter of the memory. */ half = false; /** Packed pictures leave room for signs and shop shelves drawn twice as sharp. */ fine = false;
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
    const rest = this.models.get('people_m')!.scene; relaxStance(this.clips, rest); this.clips.push(...gaits(rest, this.clips));
  }
  texture(file: string, opts: { srgb?: boolean; repeat?: boolean } = {}): THREE.Texture {
    const k = file + (opts.srgb ? 's' : ''); let t = this.tex.get(k);
    if (!t) { const url = BASE + 'textures/' + file; t = this.half ? this.shrunk(url) : this.press && !RAW.test(file) ? this.packed(url, /_nor\b/.test(file)) : this.tl.load(url); if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace; if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.anisotropy; this.tex.set(k, t); } return t;
  }
  private press: Press | null = null; private r: THREE.WebGLRenderer | null = null; private sheets: THREE.Texture[] = [];
  /** The card that will draw the game. From here on pictures are packed for it, starting with those inside the models. Nothing may have been drawn yet. */
  meet(r: THREE.WebGLRenderer, pack: boolean, fine: boolean) {
    this.r = r; if (this.half || !pack || !(this.press = Press.make(r))) return; this.fine = fine; const all = new Map<THREE.Texture['source'], { t: Set<THREE.Texture>; relief: Set<boolean> }>();
    for (const g of this.models.values()) g.scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const k of m ? Array.isArray(m) ? m : [m] : []) for (const [slot, v] of Object.entries(k)) if (v instanceof THREE.Texture && v.image && packable(v.image as Pic)) { let q = all.get(v.source); if (!q) all.set(v.source, q = { t: new Set(), relief: new Set() }); q.t.add(v); q.relief.add(slot === 'normalMap'); } });
    let n = 0; for (const [s, q] of all) { if (q.relief.size > 1) continue; const [relief] = q.relief, ts = [...q.t], pic = s.data as Pic, name = 'model picture ' + ++n; for (const t of ts) { (t as { version: number }).version = 0; t.format = this.press.format(relief); } this.manager.itemStart(name); void this.turn(async () => { await this.pack(ts, pic, relief, false); this.manager.itemEnd(name); }); }
  }
  /** Fills textures with the packed picture, or with the plain one if packing fails. */
  private async pack(ts: THREE.Texture[], pic: Pic, relief: boolean, flip: boolean) {
    const t = ts[0], srgb = t.colorSpace === THREE.SRGBColorSpace;
    try {
      if (!packable(pic)) throw new Error('not a power of two'); const q = await this.press!.squeeze(pic, { srgb, flip, relief }), mean = srgb ? meanOf(q.mipmaps) : null, size = { width: pic.width, height: pic.height }; t.image = size;
      for (const k of ts) { Object.assign(k, { isCompressedTexture: true, format: q.format, mipmaps: q.mipmaps, generateMipmaps: false, flipY: false }); if (mean) k.userData.mean = mean; /* a lost card reloads the page, so nothing needs the data after it has reached the card */ if (ts.length === 1) k.onUpdate = () => { k.mipmaps = q.mipmaps.map(m => ({ ...m, data: NONE })) as typeof k.mipmaps; k.onUpdate = null; }; }
      if ('close' in pic) pic.close();
    } catch (e) { console.warn('[assets] picture stays unpacked:', e instanceof Error ? e.message : e); if (flip && 'close' in pic) { t.image = await createImageBitmap(pic, { ...PLAIN, imageOrientation: 'flipY' }); pic.close(); t.flipY = false; } else t.image = pic; for (const k of ts) k.format = relief ? THREE.RGFormat : THREE.RGBAFormat; /* shaders already expect two channels */ }
    for (const k of ts) k.needsUpdate = true;
  }
  private packed(url: string, relief: boolean) {
    const t = new THREE.Texture(); t.format = this.press!.format(relief); this.manager.itemStart(url); const file = this.file(url); void this.turn(async () => {
      try { await this.pack([t], await createImageBitmap(await file(), PLAIN), relief, t.flipY); } catch { this.manager.itemError(url); } finally { this.manager.itemEnd(url); }
    }); return t;
  }
  /** A sheet of colours painted by the game itself, such as shop signs. */
  sheet(paint: HTMLCanvasElement | Promise<HTMLCanvasElement>): THREE.Texture {
    const t = new THREE.Texture(), name = 'sheet ' + this.sheets.length; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.anisotropy; this.sheets.push(t); if (this.press) t.format = this.press.format(false); const plain = (c: HTMLCanvasElement) => { t.image = c; t.needsUpdate = true; }; if (!this.press && paint instanceof HTMLCanvasElement) { plain(paint); return t; }
    this.manager.itemStart(name); void (async () => { const c = await paint; if (this.press) await this.turn(() => this.pack([t], c, false, true)); else plain(c); })().catch(e => console.error('[assets] failed', name, e)).finally(() => this.manager.itemEnd(name)); return t;
  }
  /** How sharp surfaces stay that are seen at a slant, such as the road ahead: 1 to 16. */
  slant(n: number) {
    const r = this.r, gl = r?.getContext(), x = gl?.getExtension('EXT_texture_filter_anisotropic'); this.anisotropy = Math.min(n, r?.capabilities.getMaxAnisotropy() ?? 1); if (!r || !gl || !x) return;
    for (const t of [...this.tex.values(), ...this.sheets]) { t.anisotropy = this.anisotropy; const g = (r.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!g) continue; r.state.bindTexture(gl.TEXTURE_2D, g); gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, this.anisotropy); } r.state.unbindTexture();
  }
  private busy = 0; private queue: (() => Promise<void>)[] = [];
  /** Starts a download at once. Only unpacking waits for its turn, because that takes memory: far from the server, four downloads at a time would take many times as long. */
  private file(url: string) { const b = fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }); b.catch(() => {}); /* whoever asks for it hears of the failure */ return () => b; }
  /** A few at a time: all of them unpacked at once would need more memory than some phones have. */
  private turn(job: () => Promise<void>) { return new Promise<void>((done, fail) => { this.queue.push(() => job().then(done, fail)); this.next(); }); }
  private next() { if (this.busy > 3) return; const job = this.queue.shift(); if (!job) return; this.busy++; void job().finally(() => { this.busy--; this.next(); }); }
  private shrunk(url: string) {
    const t = new THREE.Texture(); this.manager.itemStart(url); const file = this.file(url); void this.turn(async () => {
      try { const full = await createImageBitmap(await file(), PLAIN), flip = t.flipY; t.image = await createImageBitmap(full, { ...PLAIN, ...halfOf(full), ...(flip ? { imageOrientation: 'flipY' as const } : {}) }); full.close(); /* the graphics chip cannot turn these over by itself */ t.flipY = false; t.needsUpdate = true; } catch { this.manager.itemError(url); } finally { this.manager.itemEnd(url); }
    }); return t;
  }
  /** The same for pictures that come inside a model. */
  private async small(g: GLTF) {
    if (!this.half) return; const all = new Map<THREE.Texture["source"], THREE.Texture[]>(); g.scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const k of m ? Array.isArray(m) ? m : [m] : []) for (const v of Object.values(k)) if (v instanceof THREE.Texture && v.image?.width > 512) { const l = all.get(v.source) ?? []; if (!l.includes(v)) l.push(v); all.set(v.source, l); } });
    for (const [s, l] of all) { const full = s.data as ImageBitmap; s.data = await createImageBitmap(full, { ...PLAIN, ...halfOf(full) }); full.close?.(); for (const t of l) t.needsUpdate = true; }
  }
  hdri(name: string) { let p = this.hdr.get(name); if (!p) { p = this.hl.loadAsync(BASE + 'textures/' + name + '.hdr').then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }); this.hdr.set(name, p); } return p; }
}
