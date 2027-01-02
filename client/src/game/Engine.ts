import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { TimeOfDay } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { coarse, mains, wetness } from '../world/materials';
import { mirror, WATER_Y } from '../world/water';
import { glow } from '../world/Flood';
import { Lightning } from '../world/Lightning';
import { lite } from '../world/lite';
import { Air, air } from '../world/air';
import { Clouds } from '../world/clouds';
import { Land } from '../world/land';
import { Sea } from '../world/sea';
import { Rain } from '../world/Rain';
import { reachOnly } from '../world/draw';
import { Grade, look, MotionBlur } from './film';
import { makeOcclusion } from './occlusion';
import { prefs } from './prefs';
import { handheld } from './touch';
import type { Mat } from '../world/materials';

export const QUALITIES = ['lowest', 'low', 'medium', 'high', 'ultra'] as const;
/** `lowest` is made for graphics built into the processor. */
export type Quality = typeof QUALITIES[number];
export const QUALITY_NAME: Record<Quality, string> = { lowest: 'Very low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const DOWN: Record<Quality, Quality> = { ultra: 'high', high: 'medium', medium: 'low', low: 'lowest', lowest: 'lowest' };
const SKY: Record<TimeOfDay, { hdr: string; sun: string; si: number; env: number; exp: number; fog: string; fogD: number; bg: number; lit: number; hemi: number; elev?: number; /** Colour of the sky where there is no picture of it. */ back?: string }> = {
  night: { hdr: 'qwantani_night_puresky', sun: '#8fa9e0', si: 0.2, env: 0.07, exp: 1.05, fog: '#0a0907', fogD: 0.0135, bg: 0.045, lit: 1.3, hemi: 0.08, elev: 0.9 },
  monsoon: { hdr: 'qwantani_night_puresky', sun: '#8fa9e0', si: 0.14, env: 0.08, exp: 1.08, fog: '#171914', fogD: 0.017, bg: 0.045, lit: 1.3, hemi: 0.13, elev: 0.9, back: '#1b1d19' },
};
/** The sky the game opens with. */
export const NIGHT_SKY = SKY.night.hdr;
/** Compass bearing of the sun: low over the rooftops to the walker's right, lighting the station front, never straight in the walker's eyes. */
const SUN_AZ = 1.12;
reachOnly();
type Lamp = { x: number; z: number; r: number; d?: number };
export class Engine {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); /** Updates places itself, once a frame. */ readonly camera = new THREE.PerspectiveCamera(62, 1, 0.08, 6500); readonly sun = new THREE.DirectionalLight(); private hemi = new THREE.HemisphereLight(0xcfe0ee, 0x8a7354, 0.3);
  private composer!: EffectComposer; private bloom!: UnrealBloomPass; readonly grade = new ShaderPass(Grade); private pmrem: THREE.PMREMGenerator; private envs = new Map<string, { env: THREE.Texture; dir: THREE.Vector3 }>(); private sunDir = new THREE.Vector3(0.5, 0.6, 0.3); quality: Quality = 'high'; time: TimeOfDay = 'night'; private lamps: THREE.SpotLight[] = []; private torches: { l: THREE.SpotLight; beam: THREE.Mesh }[] = []; private rain = new Rain(); frameMs = 16; private frame = 0; private scale = 1; private win = { n: 0, sum: 0, skip: true, slow: 0 }; private before = 0; private capped = false; readonly air = new Air(); readonly land = new Land(); readonly sea = new Sea(); readonly clouds = new Clouds(); private blur: MotionBlur | null = null; private fogD = 0.003; autoScale = true; onDowngrade: ((q: Quality) => void) | null = null;
  constructor(canvas: HTMLCanvasElement, private assets: Assets) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); const r = this.renderer; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false; r.setOpaqueSort(nearFirst);
    this.scene.matrixWorldAutoUpdate = false; this.pmrem = new THREE.PMREMGenerator(r); const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.camera.near = 1; s.shadow.camera.far = 260; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.045; this.scene.add(s, s.target, this.hemi);
    for (let i = 0; i < 5; i++) { const l = new THREE.SpotLight('#ffd49a', 0, 22, 1.05, 0.7, 1.4); l.visible = false; this.scene.add(l, l.target); this.lamps.push(l); }
    for (let i = 0; i < 5; i++) { const l = new THREE.SpotLight('#ffefcf', 0, 75, 0.5, 0.75, 0.8), beam = makeBeam(); l.visible = beam.visible = false; if (!i) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0015; l.shadow.normalBias = 0.03; l.shadow.camera.near = 0.2; } this.scene.add(l, l.target, beam); this.torches.push({ l, beam }); }
    this.scene.add(this.rain.root, this.fork.mesh, this.air.dome, this.land.root, this.sea.mesh, this.clouds.mesh); this.buildComposer(); this.resize(); addEventListener('resize', () => this.resize());
  }
  /** Lights a hand torch for this frame only. Slot 0, the player's own, casts shadows. */
  torch(i: number, p: THREE.Vector3, d: THREE.Vector3, k = 1, beam = true) { const q = this.torches[i]; k *= this.shaky; if (!q) return; q.l.position.copy(p); q.l.target.position.copy(p).addScaledVector(d, 10); q.l.intensity = 78 * k; q.beam.visible = beam; q.beam.position.copy(p); q.beam.quaternion.setFromUnitVectors(FWD, d); }
  /** How well the torches work right now. */ shaky = 1;
  private sky = { t: 9, k: 0 }; private dark = { hemi: 0.1, sun: 0.1, fog: new THREE.Color(), back: new THREE.Color(), amb: new THREE.Color() }; private bright = false; private fork = new Lightning();
  /** Lightning: two beats and a slow fade, never more. The bolt itself stands somewhere over the roofs ahead. */
  bolt(near: number) { this.sky = { t: 0, k: 0.45 + 0.55 * near }; this.fork.strike(this.camera, near); }
  private strike(dt: number) {
    const s = this.sky, t = s.t += dt, f = t > 1.1 || this.time !== 'monsoon' ? 0 : s.k * (t < 0.07 ? 1 : t < 0.2 ? 0.25 : t < 0.3 ? 0.95 : 0.95 * Math.exp(-(t - 0.3) * 5.5)), d = this.dark, fog = this.scene.fog as THREE.FogExp2 | null, back = this.scene.background; if (!f && !this.bright) return; this.bright = f > 0;
    this.hemi.intensity = d.hemi + 2.3 * f; this.sun.intensity = d.sun + 2.6 * f; fog?.color.copy(d.fog).lerp(BOLT, 0.5 * f); if (back instanceof THREE.Color) back.copy(d.back).lerp(BOLT, 0.32 * f); air.uAmb.value.copy(d.amb).lerp(BOLT, 0.9 * f); glow.value.copy(NIGHT).lerp(BOLT, 0.17 * f); this.fork.mesh.visible = f > 0.03; this.fork.light.value = f;
  }
  get hand() { return this.torches[0].l; }
  /** The town's electricity: 1 on, 0 out, anything in between while the lamps flicker. */
  power = 1; private lit: { m: THREE.MeshStandardMaterial; k: number }[] = [];
  private current() { mains.value = this.power; for (const q of this.lit) q.m.emissiveIntensity = q.k * (0.06 + 0.94 * this.power); }
  private view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null; private exposure = 1;
  /** Renders another set (such as the bedroom) through the same post-processing. Pass null to return to the town. */
  show(v: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null, exposure = 1) { if (v && !this.view) this.exposure = this.renderer.toneMappingExposure; if (!v && !this.view) return; this.view = v; this.renderer.toneMappingExposure = v ? exposure : this.exposure; Object.assign(this.composer.passes[0], { scene: v?.scene ?? this.scene, camera: v?.camera ?? this.camera }); this.renderer.shadowMap.needsUpdate = true; }
  buildComposer() { this.blur = null;
    const scene = this.view?.scene ?? this.scene, camera = this.view?.camera ?? this.camera;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.plain && !handheld ? 0 : 4 /* a phone's chip smooths edges almost for free */ }); this.composer?.dispose(); this.composer = new EffectComposer(this.renderer, rt); 
    if (this.quality === 'high' || this.quality === 'ultra') { const g = makeOcclusion(scene, camera, { aoRadius: 1.6, distanceFalloff: 0.6, intensity: 2.4, halfRes: true, gammaCorrection: false }, this.quality === 'ultra' ? 'Medium' : 'Performance'); this.composer.addPass(g); this.blur = this.view || !prefs.blur ? null : new MotionBlur(this.camera, g.beautyRenderTarget.depthTexture); if (this.blur) this.composer.addPass(this.blur); } else this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.45, 2.2); if (!this.plain) this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.composer.addPass(this.grade);
  }
  /** No smoothed edges and no glow. */ private get plain() { return this.quality === 'low' || this.quality === 'lowest'; }
  setQuality(q: Quality) { this.quality = q; const bare = q === 'lowest'; if (coarse.on !== this.plain || coarse.bare !== bare) { coarse.on = this.plain; coarse.bare = bare; lite(bare, handheld); this.scene.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) k.needsUpdate = true; }); } this.capped = false; this.before = 0; this.win = { n: 0, sum: 0, skip: true, slow: 0 }; const n = { lowest: 512, low: 1024, medium: 2048, high: 3072, ultra: 4096 }[q]; this.sun.shadow.mapSize.set(n, n); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; { const l = this.torches[0].l.shadow, t = q === 'high' || q === 'ultra' ? 2048 : 1024; if (l.mapSize.x !== t) { l.mapSize.set(t, t); l.map?.dispose(); l.map = null; } l.radius = 1.6; } this.assets.slant({ lowest: 2, low: 4, medium: 8, high: 8, ultra: 16 }[q]); this.lampCount(); this.ambient(); this.clouds.detail(q); this.land.detail(this.plain); this.buildComposer(); this.resize(); }
  resize() { const w = innerWidth, h = innerHeight, cap = handheld ? Math.sqrt({ lowest: 0.52, low: 0.72, medium: 0.95, high: 1.4, ultra: 2.1 }[this.quality] * 1e6 / (w * h)) /* millions of dots, however many a phone calls one pixel */ : { lowest: 0.6, low: 0.8, medium: 1, high: 1.35, ultra: 2 }[this.quality], pr = Math.min(devicePixelRatio, cap) * this.scale; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.grade.uniforms.uPx.value.set(1 / (w * pr), 1 / (h * pr), { lowest: 0.1, low: 0.12, medium: 0.15, high: 0.14, ultra: 0.1 }[this.quality]); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  /** The sky as it is after `setTime(t)`, not lightened by a morning. */ is(t: TimeOfDay) { return this.time === t && !this.light; } private light = 0;
  async setTime(t: TimeOfDay, mats?: Record<Mat, THREE.MeshStandardMaterial>) {
    this.time = t; this.light = 0; const k = SKY[t], tex = await this.assets.hdri(k.hdr); let e = this.envs.get(k.hdr); if (!e) { e = { env: this.pmrem.fromEquirectangular(tex).texture, dir: brightest(tex) }; this.envs.set(k.hdr, e); dimSun(tex); } if (this.time !== t) return;
    this.scene.background = t === 'monsoon' ? new THREE.Color(k.back) : tex; this.scene.environmentIntensity = k.env; this.scene.backgroundIntensity = k.bg; this.scene.fog = new THREE.FogExp2(k.fog, k.fogD); this.renderer.toneMappingExposure = k.exp;
    const az = -Math.atan2(e.dir.z, e.dir.x) + SUN_AZ, ry = -az; this.scene.backgroundRotation.y = this.scene.environmentRotation.y = ry; this.sunDir.copy(e.dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); this.sunDir.y = Math.max(this.sunDir.y, k.elev ?? 0.36); this.sunDir.normalize(); this.sun.color.set(k.sun); this.sun.intensity = k.si; this.hemi.intensity = k.hemi; this.air.set(this.renderer, t, this.sunDir); this.dark = { hemi: k.hemi, sun: k.si, fog: new THREE.Color(k.fog), back: new THREE.Color(k.back), amb: air.uAmb.value.clone() }; this.bright = false; this.fogD = k.fogD; this.land.light(air.uSun.value); this.clouds.setTime(t); look(this.grade, t); wetness.value = t === 'monsoon' ? 1 : 0; mirror.sky.value = t === 'monsoon' ? 0.1 : 0.45; this.rain.root.visible = t === 'monsoon'; if (mats) { mats.lit.emissiveIntensity = k.lit; mats.sign.emissiveIntensity = 0.3; mats.goods.emissiveIntensity = 0.28; mats.pane.emissiveIntensity = 0.62; mats.craft.emissiveIntensity = mats.stall.emissiveIntensity = 1; this.lit = [mats.lit, mats.sign, mats.goods, mats.pane, mats.craft, mats.stall].map(m => ({ m, k: m.emissiveIntensity })); } this.sun.castShadow = false; /* the moon is too weak for shadows */ this.ambient(); this.lampCount(); if (this.frame) { this.hold = true; try { await this.warm(); } finally { this.hold = false; } }
  }
  /** The black goes out of the sky, 0 to 1, before the sun is up. */
  twilight(k: number) { if (this.light > 1 || (!k && !this.light)) return; const d = this.dark; this.light = Math.max(k, 1e-3); if (this.time === 'monsoon' && this.bright) return; this.hemi.intensity = d.hemi + 0.34 * k; (this.scene.fog as THREE.FogExp2).color.copy(d.fog).lerp(TWILIGHT, 0.75 * k); const b = this.scene.background; if (b instanceof THREE.Color) b.copy(d.back).lerp(TWILIGHT, 0.75 * k); else this.scene.backgroundIntensity = SKY[this.time].bg * (1 + 3.5 * k); }
  /** Sunrise. It stays until the time of day is set again. */
  morning() {
    this.light = 2; const wet = this.time === 'monsoon', far = this.air.set(this.renderer, 'dawn', this.sunDir); this.sunDir.copy(air.uSun.value); this.sunDir.y = Math.max(0.16, this.sunDir.y); this.sunDir.normalize(); this.sun.color.set('#ffae78'); this.sun.intensity = wet ? 1.1 : 2.6; this.hemi.intensity = 1.25; const fog = far.clone().lerp(new THREE.Color('#b98a72'), 0.35); this.fogD = wet ? 0.006 : 0.0034; this.scene.fog = new THREE.FogExp2(fog.getHex(), this.fogD); this.renderer.toneMappingExposure = 0.95; this.scene.environmentIntensity = 0.3;
    this.dark = { hemi: this.hemi.intensity, sun: this.sun.intensity, fog: fog.clone(), back: fog.clone(), amb: air.uAmb.value.clone() }; this.bright = false; for (const q of this.lit) q.k *= 0.6; this.land.light(air.uSun.value);
  }
  /** Builds every shader the scene needs side by side while the loading screen shows, instead of one by one inside the first frame. */
  async warm() { const r = this.renderer, rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); r.setRenderTarget(rt); const done = r.compileAsync(this.scene, this.camera); r.setRenderTarget(null); await Promise.race([done, new Promise(f => setTimeout(f, 30000))]); rt.dispose(); }
  /** Every lamp is paid for by every pixel, lit or not, so slower settings use fewer. */
  private lampCount() { const bare = this.quality === 'lowest', n = { lowest: 2, low: 2, medium: 3, high: 4, ultra: 5 }[this.quality]; this.lamps.forEach((l, i) => { l.visible = i < n; }); this.torches.forEach((q, i) => { q.l.visible = i < (bare ? 2 : 4); /* the friend furthest away has a beam, but does not light the street */ }); this.torches[0].l.castShadow = !bare; }
  /** Light from the sky as a whole. The simplest setting replaces the picture of the sky, looked up for every pixel, by a little more light from above. */
  private ambient() { const bare = this.quality === 'lowest', k = SKY[this.time], e = this.envs.get(k.hdr); if (!e) return; this.scene.environment = bare ? null : e.env; this.hemi.intensity = this.dark.hemi = k.hemi + (bare ? 0.62 : 0); }
  /** Keeps shadows, street lights and rain centred on what the player is looking at. */
  focus(p: THREE.Vector3, lampPos: Lamp[]) {
    const s = this.sun, R = this.quality === 'high' || this.quality === 'ultra' ? 62 : 48, c = s.shadow.camera; if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); } const fwd = this.ahead; this.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); const step = (2 * R) / s.shadow.mapSize.x * 8, x = Math.round((p.x + fwd.x * R * 0.55) / step) * step, z = Math.round((p.z + fwd.z * R * 0.55) / step) * step; s.target.position.set(x, 0, z); s.position.set(x, 0, z).addScaledVector(this.sunDir, 120);
    this.shine(p.x + fwd.x * 14, p.z + fwd.z * 14, lampPos); this.current();
  }
  private ahead = new THREE.Vector3(); private slots: { l: Lamp | null; k: number }[] = Array.from({ length: 5 }, () => ({ l: null, k: 0 })); private chosen: Lamp[] = []; private lampT = 0;
  /** Lights the road under the nearest street lamps. The few lights there are move from lamp to lamp, and each one fades out before it leaves. */
  private shine(x: number, z: number, all: Lamp[]) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.lampT) / 1000), S = this.slots, C = this.chosen; this.lampT = now; let n = 0; while (n < 5 && this.lamps[n].visible) n++;
    C.length = 0; for (const l of all) { l.d = (l.x - x) ** 2 + (l.z - z) ** 2; if (l.d > 70 * 70 || (C.length === n && l.d >= C[n - 1].d!)) continue; let i = C.length < n ? C.length : n - 1; while (i > 0 && C[i - 1].d! > l.d) { C[i] = C[i - 1]; i--; } C[i] = l; }
    const cut = !S.some(s => s.l && C.includes(s.l)); /* somewhere else altogether */ for (let i = 0; i < n; i++) { const s = S[i], q = this.lamps[i], stay = !!s.l && C.includes(s.l); if (!stay && (s.k <= 0 || cut || !s.l)) { s.l = null; for (const l of C) if (!S.some(o => o.l === l)) { s.l = l; break; } s.k = cut ? 1 : 0; } else s.k = Math.max(0, Math.min(1, s.k + (stay ? dt : -dt) * 3)); if (!s.l) { q.intensity = 0; continue; }
      const lx = s.l.x + Math.sin(s.l.r) * 2.1, lz = s.l.z + Math.cos(s.l.r) * 2.1; q.position.set(lx, 7.2, lz); q.target.position.set(lx, 0, lz); q.intensity = 95 * this.power * s.k; }
    for (let i = n; i < 5; i++) S[i].l = null;
  }
  /** Set every frame by the stage: draw the mirrored town for water and puddles, leaving these objects out. */
  mirrorOut: THREE.Object3D[] | null = null; private mirrorRt: THREE.WebGLRenderTarget | null = null; private eye2 = new THREE.PerspectiveCamera();
  private reflect() {
    const k = { lowest: 0, low: 0, medium: 0, high: 0.42, ultra: 0.7 }[this.quality], out = this.mirrorOut, had = mirror.on.value > 0; mirror.on.value = 0; if (!k || !out || this.view) return; const r = this.renderer, size = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(64, Math.round(size.x * k)), h = Math.max(64, Math.round(size.y * k));
    // on High it takes turns with the shadows; the picture is looked up through the matrix it was drawn with, so it stays in place in between
    if (had && this.quality !== 'ultra' && this.frame % 2 === 0 && this.mirrorRt?.width === w && this.mirrorRt.height === h) { mirror.on.value = 1; return; }
    this.mirrorRt ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); if (this.mirrorRt.width !== w || this.mirrorRt.height !== h) this.mirrorRt.setSize(w, h);
    const c = this.camera, v = this.eye2, d = new THREE.Vector3(); c.updateMatrixWorld(); c.getWorldDirection(d); v.position.set(c.position.x, 2 * WATER_Y - c.position.y, c.position.z); d.y *= -1; v.up.set(0, 1, 0).applyQuaternion(c.quaternion); v.up.y *= -1; v.lookAt(v.position.x + d.x, v.position.y + d.y, v.position.z + d.z); v.projectionMatrix.copy(c.projectionMatrix); v.projectionMatrixInverse.copy(c.projectionMatrixInverse); v.updateMatrixWorld();
    mirror.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // the near plane is tilted onto the water, so nothing below the surface gets in
    const p = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y).applyMatrix4(v.matrixWorldInverse), cp = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    const hid = [...out, this.rain.root, ...this.torches.map(t => t.beam), ...this.scene.children.filter(o => o.userData.own)].filter(o => o.visible), fresh = r.shadowMap.needsUpdate; for (const o of hid) o.visible = false; r.shadowMap.needsUpdate = false; /* wet roads read this picture, and nothing may be read while it is being drawn: they would be missing from it */ mirror.tex.value = null; r.setRenderTarget(this.mirrorRt); r.clear(); r.render(this.scene, v); r.setRenderTarget(null); r.shadowMap.needsUpdate = fresh; for (const o of hid) o.visible = true; mirror.tex.value = this.mirrorRt.texture; mirror.on.value = 1;
  }
  /** Takes a photo with the next frame: the camera turns to `at` and zooms in for one picture that never reaches the screen. Blood, shaking and `own`, the photographer's own hands, stay out of it. */
  photo(at: THREE.Vector3 | null, fov: number, own: THREE.Object3D, w = 640, h = 480) { return new Promise<HTMLCanvasElement>(done => { this.film = { at: at?.clone() ?? null, fov, own, w, h, done }; }); }
  private film: { at: THREE.Vector3 | null; fov: number; own: THREE.Object3D; w: number; h: number; done: (c: HTMLCanvasElement) => void } | null = null;
  private develop() {
    const f = this.film!, c = this.camera, q = c.quaternion.clone(), v = c.fov, g = this.grade.uniforms, keep = [g.uBlood, g.uDanger, g.uFear].map(u => [u, u.value] as const), blur = this.blur?.enabled, src = this.renderer.domElement, seen = f.own.visible; this.film = null; f.own.visible = false;
    for (const [u] of keep) u.value = 0; if (this.blur) this.blur.enabled = false; if (f.at) c.lookAt(f.at); c.fov = f.fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.composer.render(0);
    const out = document.createElement('canvas'), a = f.w / f.h, W = Math.min(src.width, src.height * a), H = W / a; out.width = f.w; out.height = f.h; const x = out.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(src, (src.width - W) / 2, (src.height - H) / 2, W, H, 0, 0, f.w, f.h);
    f.own.visible = seen; for (const [u, k] of keep) u.value = k; if (this.blur) this.blur.enabled = blur!; c.quaternion.copy(q); c.fov = v; c.updateProjectionMatrix(); c.updateMatrixWorld(); f.done(out);
  }
  /** While shaders for another time of day are being built the last picture stays up. */
  private hold = false;
  render(dt: number) { if (this.hold && !this.view) return;
    mirror.t.value += dt; this.strike(dt); if (!this.view) { air.uTime.value += dt; const y = this.camera.position.y; (this.scene.fog as THREE.FogExp2 | null)?.color && ((this.scene.fog as THREE.FogExp2).density = this.fogD / (1 + Math.max(0, y - 12) * 0.035)); this.sea.update(this.camera.position); this.land.street(y); this.clouds.render(this.renderer, this.camera); this.blur?.step(dt); } this.rain.update(dt, this.camera, this.renderer.domElement.height, this.torches[0].l, this.lamps, this.bright ? this.fork.light.value * 0.6 : 0); this.grade.uniforms.uT.value += dt; this.renderer.info.reset(); /* the reflection, the picture and the shading see the same places */ this.scene.updateMatrixWorld(); this.reflect(); if (this.frame++ % 2 === 0) this.renderer.shadowMap.needsUpdate = true; if (this.film && !this.view) this.develop(); this.composer.render(dt); for (const q of this.torches) { q.l.intensity = 0; q.beam.visible = false; } this.frameMs += (Math.min(dt, 0.2) * 1000 - this.frameMs) * 0.03;
    if (this.autoScale && !this.capped && document.visibilityState === 'visible') this.adapt(dt);
  }
  /** Lowers resolution, then quality, but only while that really buys time. Browsers cap pages at 30 FPS on a low battery, and no setting can fix that. */
  private adapt(dt: number) {
    const w = this.win; if (dt > 0.12) { /* one long frame is a hiccup, a row of them is a picture this computer cannot draw */ if (++w.slow > 11) { if (this.quality !== 'lowest') { this.scale = 1; this.setQuality(DOWN[this.quality]); this.onDowngrade?.(this.quality); } else if (this.scale > 0.52) { /* the simplest picture is still too much: fewer dots */ w.slow = 0; this.scale = Math.max(0.5, this.scale - 0.15); this.resize(); } } return; } w.slow = 0; w.n++; w.sum += dt * 1000; if (w.n < 75) return; const avg = w.sum / w.n; w.n = w.sum = 0; if (w.skip) { w.skip = false; return; }
    if (avg > (handheld ? 27 : 20.5)) { const least = handheld ? 0.6 : 0.7; if (this.scale > least + 0.02) { this.before ||= avg; this.scale = Math.max(least, this.scale - 0.15); this.resize(); w.skip = true; return; } const helped = avg < this.before * 0.93; this.before = 0; if (!helped && avg > 32 && avg < 35) { this.scale = 1; this.resize(); this.capped = true; return; } if (this.quality !== 'lowest') { this.scale = 1; this.setQuality(DOWN[this.quality]); this.onDowngrade?.(this.quality); } }
    else { this.before = 0; if (avg < 11 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); this.resize(); w.skip = true; } }
  }
}
/** The sun's disc is thousands of times brighter than the sky and would flood the picture with glow. Lighting is taken from the sky before this. */
function dimSun(t: THREE.DataTexture) { const d = t.image.data as unknown as Uint16Array | Float32Array, half = d instanceof Uint16Array, top = half ? THREE.DataUtils.toHalfFloat(9) : 9; for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > top) d[i] = top; t.needsUpdate = true; }
function brightest(t: THREE.DataTexture): THREE.Vector3 { const { data, width: w, height: h } = t.image as { data: Uint16Array | Float32Array; width: number; height: number }, half = data instanceof Uint16Array; let best = -1, bx = 0, by = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, v = half ? THREE.DataUtils.fromHalfFloat((data as Uint16Array)[i + 1]) : (data as Float32Array)[i + 1]; if (v > best) { best = v; bx = x; by = y; } } const u = bx / w, v = t.flipY ? 1 - by / h : 1 - by / h, th = (u - 0.5) * Math.PI * 2, ph = (v - 0.5) * Math.PI; return new THREE.Vector3(Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)); }
const FWD = new THREE.Vector3(0, 0, 1), BOLT = new THREE.Color('#a9bcd6'), TWILIGHT = new THREE.Color('#1c2433'), NIGHT = glow.value.clone();
/** Dust in the torch light: a soft additive cone that fades along its length and towards its edges. */
type Item = { groupOrder: number; renderOrder: number; z: number; id: number; object: THREE.Object3D; material: THREE.Material };
/** Rough distance of something to draw: near walls first, then props, then the next streets, and the ground after everything that stands on it. */
const depth = (q: Item) => q.material.userData.ground ? 20 : (q.object as THREE.InstancedMesh).isInstancedMesh ? 1 : q.z >= 1 ? 0 : 0.16 / (1 - q.z) < 34 ? 0 : 0.16 / (1 - q.z) < 90 ? 2 : 3;
/** Drawing order. Whatever hides the most comes first, so that the graphics card can skip surfaces nobody will see. Within a distance, equal materials stay together. */
function nearFirst(a: Item, b: Item) { return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || depth(a) - depth(b) || a.material.id - b.material.id || a.z - b.z || a.id - b.id; }
function makeBeam() { const L = 7, g = new THREE.CylinderGeometry(L * 0.3, 0.03, L, 72, 1, true).translate(0, L / 2, 0).rotateX(Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float k;varying vec3 n,v;void main(){k=position.z/7.;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float k;varying vec3 n,v;void main(){float e=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(1.,.93,.78)*.075*pow(max(1.-k,0.),1.8)*e*e*smoothstep(0.,.02,k),1.);}' })); m.frustumCulled = false; m.renderOrder = 5; return m; }
