import * as THREE from 'three';
import { relaxStance } from '../animations/clips';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = '/assets/';
const PROPS = ['plastic_monobloc_chair_01', 'wooden_crate_02', 'street_lamp_01', 'covered_car', 'metal_trash_can', 'painted_wooden_bench', 'exterior_aircon_unit', 'trashbag', 'concrete_road_barrier', 'potted_plant_04', 'plastic_crate_01', 'small_lpg_tank', 'utility_box_01', 'cardboard_box_01', 'shrub_02',
  'car_hatch', 'car_sedan', 'car_suv', 'car_taxi', 'truck', 'dog_a', 'dog_b', 'cow', 'cat', 'tree_a', 'tree_b', 'tree_c', 'tree_d', 'bush_a', 'bush_b', 'palm', 'scooter', 'scooter_b', 'motorcycle', 'bus', 'vending'];

/** Loads everything from /public/assets. No third-party URL is ever contacted while playing. */
export class Assets {
  readonly manager = new THREE.LoadingManager();
  private gl = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder); private tl = new THREE.TextureLoader(this.manager); private hl = new HDRLoader(this.manager);
  readonly models = new Map<string, GLTF>(); clips: THREE.AnimationClip[] = []; private tex = new Map<string, THREE.Texture>(); private hdr = new Map<string, Promise<THREE.DataTexture>>();
  anisotropy = 8; failed: string[] = [];
  onProgress: (p: number, what: string) => void = () => {};

  constructor() { let max = 0; this.manager.onProgress = (url, a, b) => { max = Math.max(max, a / Math.max(b, 60)); this.onProgress(max, url.split('/').pop()!); }; this.manager.onError = u => { this.failed.push(u); console.error('[assets] failed', u); }; }

  async loadAll() {
    const model = async (n: string) => { try { this.models.set(n, await this.gl.loadAsync(BASE + 'models/' + n + '.glb')); } catch (e) { console.error('[assets] model', n, e); } };
    await Promise.all([...PROPS, 'people_m', 'people_f', 'people_m_lod', 'people_f_lod'].map(model).concat([this.gl.loadAsync(BASE + 'animations/humanoid.glb').then(g => { this.clips = g.animations; })]));
    if (!['people_m', 'people_f', 'people_m_lod', 'people_f_lod'].every(n => this.models.has(n)) || !this.clips.length) throw new Error('Character files did not load. Check your connection and reload.');
    relaxStance(this.clips, this.models.get('people_m')!.scene);
  }
  texture(file: string, opts: { srgb?: boolean; repeat?: boolean } = {}): THREE.Texture {
    const k = file + (opts.srgb ? 's' : ''); let t = this.tex.get(k);
    if (!t) { t = this.tl.load(BASE + 'textures/' + file); if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace; if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.anisotropy; this.tex.set(k, t); } return t;
  }
  hdri(name: string) { let p = this.hdr.get(name); if (!p) { p = this.hl.loadAsync(BASE + 'textures/' + name + '.hdr').then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }); this.hdr.set(name, p); } return p; }
}
