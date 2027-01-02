import * as THREE from 'three';
import { Ambient, blink, mainGreen, type Vehicle } from '../../../shared/ambient';
import { ANIM, SEATS, type RoleId } from '../../../shared/constants';
import type { Look, TimeOfDay } from '../../../shared/types';
import { RURAL_X, World } from '../../../shared/world';
import type { Assets } from '../assets/Assets';
import type { AudioEngine, Loop } from '../audio/AudioEngine';
import { Avatar } from '../characters/Avatar';
import { Ghost } from '../characters/Ghost';
import { Crowd } from '../characters/Crowd';
import { Soles } from '../characters/Soles';
import { FACES, resolveLook, ROLE_LOOK } from '../characters/looks';
import { City } from '../world/City';
import { Dust } from '../world/dust';
import { groundAt, roofed } from '../world/ground';
import { Flood } from '../world/Flood';
import { wade } from '../../../shared/flood';
import { makeMaterials } from '../world/materials';
import { PropLibrary } from '../world/props';
import { StandDogs } from '../world/StandDogs';
import { Traffic } from '../world/Traffic';
import { Engine } from './Engine';
import { firstQuality, gpuOf, type Gpu } from './gpu';
import { handheld } from './touch';
import { prefs, savePrefs } from './prefs';


/** The one persistent 3D world. Menu, lobby and match are just different cameras and actors on it. */
export class Stage {
  readonly engine: Engine; readonly world = new World(); readonly amb = new Ambient(this.world); readonly mats; readonly lib: PropLibrary; readonly city: City; readonly traffic: Traffic; readonly crowd: Crowd; readonly dogs: StandDogs; readonly dust = new Dust(); readonly flood = new Flood(); private soles = new Soles(this.world); readonly amps: Ambience; private lamps; left = 1;
  readonly gpu: Gpu; /** A weak card the game has not met on this computer before. */ readonly newGpu: boolean;
  constructor(canvas: HTMLCanvasElement, readonly assets: Assets, readonly audio: AudioEngine) {
    this.engine = new Engine(canvas, assets); this.gpu = gpuOf(this.engine.renderer.getContext()); const first = firstQuality(this.gpu, prefs, handheld); if (first) savePrefs(first); this.newGpu = !!first?.gpuTold; assets.meet(this.engine.renderer, this.gpu.power !== 'none' || new URLSearchParams(location.search).has('press') /* tests only */, prefs.quality !== 'lowest' && prefs.quality !== 'low'); this.engine.setQuality(prefs.quality); this.engine.autoScale = prefs.autoQuality; this.mats = makeMaterials(assets); this.lib = new PropLibrary(assets, this.mats); this.city = new City(this.world, this.mats, this.lib);
    this.traffic = new Traffic(this.amb, this.lib, this.mats as unknown as Record<string, THREE.Material>, assets); this.crowd = new Crowd(assets, this.amb); this.dogs = new StandDogs(assets, audio); this.engine.scene.add(this.soles.mesh, this.flood.mesh, this.dust.root, this.dogs.root, this.city.root, this.traffic.root, this.crowd.root); this.lamps = this.world.props.filter(p => p.k === 'lamp'); this.engine.street.solid = (x, z, r) => this.city.solid(x, z, r); this.engine.reach = (p, d) => Math.min(d.y < -0.01 ? p.y / -d.y : 40, 40 * this.world.raycast(p.x, p.y, p.z, p.x + d.x * 40, p.y + d.y * 40, p.z + d.z * 40, false)); this.amps = new Ambience(this); this.quality();
  }
  /** Looking down from the air, the whole town has to be there. */ high = false;
  quality() { const q = this.engine.quality; this.dust.detail({ lowest: 180, low: 500, medium: 1500, high: 1500, ultra: 1500 }[q]); this.city.nearR = { ultra: 120, high: 92, medium: 74, low: 52, lowest: 38 }[q]; this.city.farR = { ultra: 360, high: 270, medium: 220, low: 160, lowest: 130 }[q]; this.city.grass.radius = { ultra: 30, high: 21, medium: 13, low: 0, lowest: 0 }[q]; if (this.traffic.night) this.city.farR = Math.min(this.city.farR, 190); if (this.high) this.city.farR = { ultra: 1500, high: 1300, medium: 800, low: 450, lowest: 320 }[q]; this.crowd.max = { ultra: 30, high: 22, medium: 16, low: 10, lowest: 5 }[q]; }
  setTime(t: TimeOfDay) { this.crowd.night = this.traffic.night = true; this.city.sight.keep = 0; this.flood.mesh.visible = t === 'monsoon'; this.quality(); return this.engine.setTime(t, this.mats); }
  /** Moves the ambient world to time t and keeps detail centred on (x, z). */
  update(t: number, dt: number, x: number, z: number, budget = 1) {
    this.now = t; this.flood.update(t); const S = this.city.sight; S.set(this.engine.camera); this.left = this.city.update(x, z, budget); this.city.setSignal(this.traffic.night ? blink(t) : mainGreen(t)); this.traffic.update(t, x, z, this.engine.quality === 'lowest' ? 85 : this.engine.quality === 'low' ? 110 : 170, S); this.crowd.update(t, dt, x, z, S); this.dogs.update(t, dt, x, z, S); this.engine.focus(this.engine.camera.position, this.lamps, this.city.fronts); const c = this.engine.camera.position; this.engine.mirrorOut = this.engine.time === 'monsoon' || this.city.water.near(c.x, c.z, (a, b, d, e) => S.sees(a, b, d, e, 0, 0.2), 85) ? this.city.flat : null; this.audio.listen(this.engine.camera); this.amps.update(t, dt);
  }
  /** Lightning, and the thunder as long after it as it is far away. */
  bolt(near: number) { this.engine.bolt(near); const wait = (1 - near) * 3.4; if (near > 0.6) this.audio.play('crack', { gain: 0.25 + 0.5 * near, rate: 0.9 + Math.random() * 0.2, wait }); this.audio.play('thunder', { gain: 0.3 + 0.6 * near, rate: 0.75 + Math.random() * 0.4, wait: wait + 0.08 }); }
  private now = 0;
  /** How deep somebody stands in the water. */
  wade(x: number, y: number, z: number) { return this.engine.time === 'monsoon' && y < 0.5 ? wade(x, z, this.now) : 0; }
  /** How a foot sounds that comes down here: the recording, how fast it plays and how loud it is. */
  tread(x: number, z: number): [name: string, rate: number, gain: number] { const k = groundAt(this.world, x, z, RURAL_X), wet = this.engine.time === 'monsoon' && !roofed(x, z); return wet ? ['wet', k === 'earth' ? 0.8 : 1, 1] : k === 'earth' ? ['grit', 0.9, 1] : k === 'tile' ? ['step', 1.14, 1.15] : ['step', 1, 1]; }
  /** Streams everything around a point before revealing it. */
  async settle(x: number, z: number, onP: (p: number) => void = () => {}) { let first = 0; for (let i = 0; i < 400; i++) { this.city.sight.around(x, 1.65, z); const l = this.city.update(x, z, 3); first ||= Math.max(1, l); onP(1 - l / first); if (!l) return; if (i % 2) await new Promise(r => setTimeout(r)); } }
  render(dt: number) { const e = this.engine; this.soles.update(!e.street.shaded, e.camera.position, [e.scene, this.crowd.root, this.dogs.root]); this.dust.update(dt, e.camera, this.traffic.list, e.time, e.hand, e.renderer.domElement.height / (2 * Math.tan(e.camera.fov * Math.PI / 360))); e.render(dt); }
  avatar(role: RoleId | null, look: Look, slot = 0) { const l = resolveLook(role, look, slot); return new Avatar(this.assets, l, { face: FACES[l.who] }); }
}

/** City sound bed: engines of the nearest vehicles, station crowd, train, rain, crickets, dogs and impatient horns. */
class Ambience {
  /** 0 to 1: everything alive goes quiet when it is near. */ hush = 0; private l: Record<string, Loop> = {}; private motors: { of: RegExp; loops: Loop[]; gain: number; rate: number; per: number; kinds: Map<string, boolean>; near: Vehicle[]; /** Which vehicle each recording belongs to. */ whose: number[] }[] = []; private nextBark = 6; private nextHorn = 4; private T = 0; private horned = false;
  constructor(private s: Stage) {
    const a = s.audio, set = (name: string, n: number, of: RegExp, gain: number, rate: number, per: number) => this.motors.push({ of, loops: Array.from({ length: n }, () => a.loop(name, true, 4)), gain, rate, per, kinds: new Map(), near: [], whose: Array(n).fill(-1) }); this.l.crowd = a.loop('crowd', true, 14); this.l.traffic = a.loop('traffic', true, 12); this.l.train = a.loop('engine', true, 16); this.l.rain = a.loop('rain', false, 6, true); this.l.patter = a.loop('patter', false); this.l.wind = a.loop('wind', false); a.behind = (x, y, z) => { const c = s.engine.camera.position; return Math.abs(x - c.x) + Math.abs(z - c.z) > 4 && s.world.raycast(c.x, c.y, c.z, x, Math.max(y, 1.5), z) < 0.97; }; this.l.crickets = a.loop('crickets', false);
    set('auto', 3, /^auto/, 0.42, 0.75, 0.05); set('car', 3, /^car/, 0.34, 0.8, 0.045); set('heavy', 2, /bus|truck/, 0.3, 0.7, 0.05); set('auto', 2, /scooter|motor/, 0.24, 1.25, 0.07);
  }
  /** Sitting in a vehicle, with its roof overhead. */ inside = false; private nextFrog = 5;
  /** Rain, wind and how much the place echoes. Under a roof the rain turns dull and drums on the tin instead. */
  private air(x: number, y: number, z: number) {
    const a = this.s.audio, rain = this.s.engine.time === 'monsoon', cover = this.inside || roofed(x, z), out = Math.max(0, Math.min(1, (x - 420) / 260)), up = Math.max(0, Math.min(1, (y - 6) / 20)); this.l.rain.set(0, 0, 0, rain ? cover ? 0.24 : 0.42 : 0); this.l.rain.tone(cover ? 1100 : 18000); this.l.patter.set(0, 0, 0, rain && cover ? this.inside ? 0.3 : 0.22 : 0, this.inside ? 1.25 : 1); this.l.wind.set(0, 0, 0, 0.1 + 0.3 * Math.max(out, up) + (rain ? 0.1 : 0) + 0.12 * this.hush); a.space(prefs.quality === 'lowest' || this.inside ? 0 : cover ? x > -8 && x < 6 && Math.abs(z) < 8 ? 0.55 : 0.3 : up ? 0.05 : 0.2 - 0.16 * out);
    if (rain && this.T > this.nextFrog && this.hush < 0.2) { this.nextFrog = this.T + 0.5 + Math.random() * (out > 0.5 ? 2.5 : 9); const q = Math.random() * 7, d = 9 + Math.random() * 20; a.play('frog' + (Math.random() * 2 | 0), { at: { x: x + Math.cos(q) * d, y: 0.1, z: z + Math.sin(q) * d }, ref: 5, gain: 0.16 + 0.14 * out, rate: 0.85 + Math.random() * 0.35 }); }
  }
  /** Until when each car has honked enough at whoever is in its way. */ private angry = new Map<number, number>();
  honk(v: Vehicle, loud = 1) { const big = /bus|truck/.test(v.kind), small = /auto|scooter|motor/.test(v.kind), o = { at: { x: v.x, z: v.z }, ref: big ? 12 : 9, gain: (small ? 0.3 : 0.42) * loud, rate: (big ? 0.68 : small ? 1.5 : 1) * (0.94 + (v.id * 37 % 12) / 100) }; this.s.audio.play('horn', o); if (loud > 1 || Math.random() < 0.45) setTimeout(() => this.s.audio.play('horn', o), small ? 300 : 480); }
  private D(v: Vehicle, c: THREE.Vector3) { return Math.sqrt((v.x - c.x) ** 2 + (v.z - c.z) ** 2); }
  update(t: number, dt: number) {
    this.T += dt; const c = this.s.engine.camera.position, tr = this.s.traffic, late = tr.night;
    this.l.crowd.set(c.x < 60 ? Math.min(c.x, 20) : 20, 2, Math.max(-60, Math.min(60, c.z)), late ? 0.07 : 0.5); this.l.traffic.set(Math.max(70, c.x), 1, 0, late ? 0.12 : 0.4); this.air(c.x, c.y, c.z); this.l.crickets.set(0, 0, 0, (late ? 0.4 + 0.7 * Math.max(0, Math.min(1, (c.x - 60) / 700)) : 0) * Math.max(0, 1 - this.hush * 2.2));
    const st = tr.trainState; this.l.train.set(-26, 1, st ? Math.max(st.z - 90, Math.min(st.z + 90, c.z)) : 0, st && st.moving > 0 && c.x < 160 ? 0.55 : 0, 0.55 + (st?.moving ?? 0) * 0.5); if (st && st.moving > 0.8 && !this.horned) { this.horned = true; if (c.x < 200) this.s.audio.play('trainhorn', { at: { x: -26, z: -60 }, ref: 22, gain: 0.6 }); } if (!st) this.horned = false;
    for (const m of this.motors) {
      // each recording stays with its vehicle for as long as that is among the nearest, so that nothing jumps from one side to the other
      const near = m.near; near.length = 0; for (const v of tr.list) { let is = m.kinds.get(v.kind); if (is === undefined) m.kinds.set(v.kind, is = m.of.test(v.kind)); if (!is) continue; const d = Math.sqrt((v.x - c.x) ** 2 + (v.z - c.z) ** 2); if (d > 55) continue; let i = near.length < m.loops.length ? near.length : m.loops.length; if (i === m.loops.length && d >= this.D(near[i - 1], c)) continue; if (i === m.loops.length) i--; while (i > 0 && this.D(near[i - 1], c) > d) { near[i] = near[i - 1]; i--; } near[i] = v; }
      for (let i = 0; i < m.loops.length; i++) { let v = near.find(q => q.id === m.whose[i]); if (!v) { v = near.find(q => !m.whose.includes(q.id)); m.whose[i] = v ? v.id : -1; } const l = m.loops[i]; if (!v) { l.set(0, 0, 0, 0); continue; } const d = this.D(v, c), away = v.v * (Math.sin(v.yaw) * (v.x - c.x) + Math.cos(v.yaw) * (v.z - c.z)) / Math.max(d, 1); /* the note drops as it drives past */ l.set(v.x, 0.6, v.z, m.gain, (m.rate + v.v * m.per) * (1 - Math.max(-0.12, Math.min(0.12, away * 0.006)))); }
    }
    /* somebody is in their way */ for (const id of tr.cross.splice(0)) { const v = tr.list.find(q => q.id === id); if (v && this.D(v, c) < 45 && !(this.angry.get(id)! > this.T)) { this.angry.set(id, this.T + 9); this.honk(v, 1.25); } }
    if (this.T > this.nextHorn) { this.nextHorn = this.T + (late ? 14 : 3) + Math.random() * (late ? 26 : 8); const v = tr.list[Math.floor(Math.random() * tr.list.length)]; if (v && Math.hypot(v.x - c.x, v.z - c.z) < 90) this.honk(v); }
    if (this.T > this.nextBark && this.hush < 0.2) { this.nextBark = this.T + 14 + Math.random() * 22; const a = Math.random() * 7; this.s.audio.play('dog', { at: { x: c.x + Math.cos(a) * 32, z: c.z + Math.sin(a) * 32 }, ref: 6, gain: 0.6 }); } void t;
  }
}

const LAMP = new THREE.Vector3(), RAY = new THREE.Vector3();
/** Main menu: Elrich leaves Virar station on foot while two cameras take turns filming him. In the first of them a lamp comes on behind him, and he is not alone. */
export class MenuScene {
  private e: Avatar; private g: Ghost; private t = 0; private W = 1.42; private shot = 0;
  constructor(private s: Stage) { this.e = s.avatar('elrich', ROLE_LOOK.elrich); s.engine.scene.add(this.e.root); this.e.play(ANIM.walk, this.W * 0.78, 0); this.g = new Ghost(s.assets); this.g.root.visible = false; s.engine.scene.add(this.g.root); this.g.play(ANIM.idle, 0, 0); }
  update(dt: number, clock: number) {
    this.t += dt; const D = 17, n = Math.floor(this.t / D), k = (this.t % D) / D, cam = this.s.engine.camera, x = 15 + (this.t % (D * 2)) * this.W * 0.78, z = -3.5; this.e.root.position.set(x, 0, z); this.e.root.rotation.y = Math.PI / 2; this.e.torch = this.s.traffic.night ? { yaw: 0, pitch: 0.14 } : null; this.e.update(dt); if (this.e.torch) this.s.engine.torch(0, this.e.tip, this.e.beam); this.shot = n % 2; const wide = innerWidth > 900;
    if (this.shot === 0) { cam.position.set(x + 4.4 + k * 1.4, 1.25 + k * 0.5, z - 2.4 + k * 1.2); cam.lookAt(x - 3, 2.05, z + (wide ? 2.9 : 0)); cam.fov = 46; } else { cam.position.set(x - 4.2, 1.75, z + 1.6 - k * 0.8); cam.lookAt(x + 6, 1.7, z - (wide ? 3.4 : 0)); cam.fov = 48; } cam.updateProjectionMatrix();
    const E = this.s.engine, lit = (i: number, px: number, py: number, pz: number, ax: number, ay: number, az: number, p: number) => E.torch(i, LAMP.set(px, py, pz), RAY.set(ax - px, ay - py, az - pz).normalize(), p, false);
    /* one lamp on his face, one on his shoulders */ lit(1, cam.position.x + 1.5, 3.6, cam.position.z - 2.5, x, 1.2, z, 0.5); lit(2, x - 5, 4.2, z + 3.5, x, 1.4, z, 0.6);
    const gx = 15 + D * this.W * 0.78 * 0.62 - 7, gz = z + 3.4, on = this.shot === 0 && k > 0.45 ? Math.min(1, (k - 0.45) * 9) * (Math.sin(this.t * 31) * Math.sin(this.t * 13.7) > 0.55 ? 0.15 : 1) : 0; this.g.root.visible = on > 0; if (on) { this.g.root.position.set(gx, 0, gz); this.g.root.rotation.y = Math.atan2(cam.position.x - gx, cam.position.z - gz); this.g.update(dt); lit(3, gx + 2.5, 4.6, gz - 1, gx, 1.2, gz, 0.5 * on); }
    this.s.engine.grade.uniforms.uV.value = 0.5; this.s.update(clock, dt, x, z);
  }
  dispose() { this.e.dispose(); this.g.dispose(); this.s.engine.grade.uniforms.uV.value = 0.32; }
}

const KEY = new THREE.Vector3(), AIM = new THREE.Vector3();
type Waiting = { role: RoleId | null; look: Look; ready: boolean; connected?: boolean };
/** Lobby: up to five avatars line up in front of the station, each standing above their own card. */
export class LobbyScene {
  private slots = Array.from({ length: SEATS }, () => ({ key: '', av: null as Avatar | null, /** Seconds since they came. */ here: 9, /** Seconds since they gave the sign. */ sign: 9, ready: false, x: NaN })); private t = 0; private lit = 0;
  constructor(private s: Stage) {}
  set(list: Waiting[]) {
    this.slots.forEach((q, i) => {
      const p = list[i], key = p ? JSON.stringify([p.role, p.look]) : ''; if (q.key !== key) { if (!q.key) q.here = 0; q.av?.dispose(); q.av = null; q.key = key; if (p) { q.av = p.role === 'shifter' ? new Ghost(this.s.assets) : this.s.avatar(p.role, p.look, i); this.s.engine.scene.add(q.av.root); } else q.x = NaN; } if (!q.av || !p) { q.ready = false; return; }
      if (p.ready && !q.ready) { q.sign = 0; this.lit = i; } q.ready = p.ready; q.av.play(p.ready ? 23 : p.role === 'medic' ? ANIM.talk : p.role === 'tracker' ? ANIM.folded : p.role === 'expert' ? ANIM.phone : ANIM.idle, 0, 0.35);
    });
  }
  update(dt: number, clock: number, centres: number[]) {
    this.t += dt; const e = this.s.engine, cam = e.camera, d = 8.6, x = 27, tall = innerHeight > innerWidth, y = tall ? 1.5 : 1.14, t = this.t; cam.fov = tall ? 27 : 22.5;
    /* the camera breathes: it drifts sideways and turns back to them, so the station behind moves and they stay above their cards */ const side = Math.sin(t * 0.11) * 0.42, come = Math.max(0, 1 - t / 2.6) ** 3; cam.position.set(x + d + come * 1.6, 1.35 + Math.sin(t * 0.25) * 0.05 + come * 0.35, -9 + side); cam.lookAt(x, y - 0.42, -9); cam.updateProjectionMatrix(); const half = Math.tan(cam.fov * Math.PI / 360) * d * cam.aspect, row = centres.length && centres.every((c, i) => !i || c > centres[i - 1] + 40);
    this.slots.forEach((q, i) => {
      if (!q.av) return; q.here += dt; q.sign += dt; const ndc = row ? centres[i] / innerWidth * 2 - 1 : (i - (SEATS - 1) / 2) * 0.36, r = q.av.root; /* newcomers step out of the station */ const k = Math.min(1, q.here / 0.9), step = (1 - k) ** 3; q.x = Number.isNaN(q.x) ? ndc : q.x + (ndc - q.x) * Math.min(1, dt * 7);
      r.position.set(x - step * 1.5, 0, -9 - q.x * half); r.rotation.y = Math.PI / 2 - q.x * 0.35; q.av.face.target = cam.position; q.av.face.mood = q.ready ? 'smile' : 'fear'; q.av.update(dt);
    });
    /* one lamp for all of them, and a second one for whoever has just said yes */ e.torch(0, KEY.set(x + d, 3.4, -6), AIM.set(-d, -2.3, -3).normalize(), 0.75 * (0.25 + 0.75 * Math.min(1, t / 1.4)), false); const w = this.slots[this.lit], glow = w.av && w.sign < 1.6 ? Math.min(1, w.sign * 8) * (1 - w.sign / 1.6) : 0; if (glow > 0) e.torch(1, KEY.set(x + 3.2, 3.6, w.av!.root.position.z), AIM.set(-3.2, -2.5, 0).normalize(), 0.55 * glow, false);
    this.s.update(clock, dt, x, -9);
  }
  dispose() { for (const q of this.slots) q.av?.dispose(); }
}
