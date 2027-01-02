import { sunk } from '../world/holes';
import * as THREE from 'three';
import { ANIM, BTN, DT, RAIN } from '../../../shared/constants';
import { stepPlayer, type MoveState } from '../../../shared/physics';
import { bump, Road } from '../../../shared/road';
import type { TimeOfDay } from '../../../shared/types';
import { BOUNDS, routeKm } from '../../../shared/world';
import { h, text } from '../ui/dom';
import type { MapItem, MapView } from '../ui/MapView';
import { Pad } from '../ui/Pad';
import { Actor } from './Actor';
import { Leap } from './Leap';
import type { Input } from './Input';
import { prefs } from './prefs';
import type { Stage } from './Stage';
import { press, words } from './touch';

const TIMES: [TimeOfDay, string][] = [['night', 'Midnight'], ['monsoon', 'Monsoon']];
const V = new THREE.Vector3(), START = { x: 40, z: -3.5 };

/** Walking around the whole map alone: no match, no timer, no chase and no server. */
export class Explore {
  readonly root: HTMLElement; mapOpen = false; private me: Actor; private st: MoveState; private prev = new THREE.Vector3(START.x, 0, START.z); private acc = 0; private now = 60; private lastB = 0; private torch: boolean; private eye = 1.64; private fov = 75; private sore = 0; private time: number; private busy = false; private dead = false; flying = false; private air = new THREE.Vector3(); private vel = new THREE.Vector3(); private bank = 0;
  private mini = h('canvas.mini', { width: 420, height: 420 }); private big = h('canvas.big'); private north = h('div.north', null, 'N'); private area = h('strong'); private km = h('strong'); private clock = h('strong'); private mapw: HTMLElement; private pad: Pad;
  constructor(private s: Stage, private input: Input, ui: HTMLElement, private map: MapView) {
    this.time = Math.max(0, TIMES.findIndex(t => t[0] === s.engine.time)); this.torch = true; this.me = new Actor(s, 'me', s.avatar(null, prefs.look)); this.st = { ...START, y: 0, vx: 0, vy: 0, vz: 0, yaw: Math.PI / 2, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: false, hidden: -1, ride: 0 };
    this.road = new Road(s.amb); input.reset(); input.yaw = Math.PI / 2; input.pitch = 0;
    this.mapw = h('div.mapw', null, h('header', null, h('h2', null, 'Virar West'), h('p', null, words('Click anywhere to go there.')), h('button.x', { onclick: () => this.toggleMap(false), 'aria-label': 'Close map' }, 'Close', h('span.pc', null, '  M'))), this.big); this.big.onclick = e => { const p = map.pick(this.big, e); this.go(p.x, p.z); this.toggleMap(false); };
    const key = (k: string, n: string) => h('div.key', null, h('kbd', null, k), n);
    this.root = h('div.hud.explore', null, h('i.aim'), h('div.route.led', null, h('div', null, h('small', null, 'YOU ARE AT'), this.area), h('div.age', null, this.km, h('small', null, 'KM BY REAL ROAD'))), h('div.clock', null, this.clock, h('small', null, 'EXPLORING ALONE')), h('div.corner', null, h('div.disc', { onclick: () => press('KeyM') }, this.mini, this.north)), h('div.skill', null, key('M', 'Map'), key('N', 'Midnight or monsoon'), key('F', 'Fly'), key('LMB', 'Torch'), key('Shift', 'Faster'), key('P', 'Pause')), this.mapw); this.pad = new Pad(input, ['torch', 'jump', 'crouch', 'down', 'fly', 'rain', 'pause']); this.root.prepend(this.pad.root); ui.append(this.root);
  }
  key(c: string) { if (c === 'KeyM' || c === 'Tab') this.toggleMap(); else if (c === 'KeyF') this.fly(!this.flying); else if (c === 'KeyL') { this.torch = !this.torch; this.s.audio.play('hover', { gain: 0.9, rate: 0.7 }); } else if (c === 'KeyN') void this.nextTime(); }
  click(b: number) { if (b === 0 && !this.mapOpen) this.key('KeyL'); }
  toggleMap(v = !this.mapOpen) { this.mapOpen = v; this.mapw.classList.toggle('on', v); if (v) this.input.unlock(); else if (this.input.enabled) this.input.lock(); }
  private async nextTime() { if (this.busy) return; this.busy = true; this.time = (this.time + 1) % TIMES.length; const t = TIMES[this.time][0]; try { await this.s.setTime(t); this.map.wet = t === 'monsoon'; } finally { this.busy = false; } if (this.dead && t !== 'night') await this.s.setTime('night'); }
  /** Leaves the ground, or comes down on the nearest open spot below. */
  fly(on: boolean) { const c = this.s.engine.camera.position; this.flying = this.s.high = on; this.s.quality(); this.bank = 0; this.s.traffic.forget(); if (on) { this.air.copy(c); this.vel.set(0, 9, 0); this.me.hide(); } else this.go(c.x, c.z); }
  private soar(dt: number) {
    const s = this.s, b = this.mapOpen ? 0 : this.input.sample(), { yaw, pitch: p } = this.input, c = s.engine.camera, sn = Math.sin(yaw), cs = Math.cos(yaw), f = (b & BTN.fwd ? 1 : 0) - (b & BTN.back ? 1 : 0), r = (b & BTN.right ? 1 : 0) - (b & BTN.left ? 1 : 0), u = (b & BTN.jump ? 1 : 0) - (b & BTN.stroll ? 1 : 0), top = (b & BTN.sprint ? 110 : 32), k = Math.min(1, dt * 2.2), a = this.air;
    V.set(sn * Math.cos(p) * f - cs * r, -Math.sin(p) * f + u * 0.8, cs * Math.cos(p) * f + sn * r); if (V.lengthSq() > 1) V.normalize(); V.multiplyScalar(top); this.vel.lerp(V, k); a.addScaledVector(this.vel, Math.min(dt, 0.1)); a.x = Math.max(-2400, Math.min(2600, a.x)); a.z = Math.max(-2000, Math.min(2000, a.z)); let roof = 3; s.world.near(a.x, a.z, 2, q => { roof = Math.max(roof, q.y1 + 2); }); a.y = Math.max(Math.max(roof, s.engine.land.height(a.x, a.z) + 5), Math.min(1100, a.y));
    this.bank += ((-(this.vel.x * -cs + this.vel.z * sn) / 110) * 0.28 - this.bank) * k; c.position.copy(a); V.set(a.x + sn * Math.cos(p), a.y - Math.sin(p), a.z + cs * Math.cos(p)); c.up.set(0, 1, 0); c.lookAt(V); c.rotateZ(this.bank); this.fov += (prefs.fov + this.vel.length() * 0.09 - this.fov) * Math.min(1, dt * 4); c.fov = this.fov; c.updateProjectionMatrix(); this.now += dt; s.update(this.now, dt, a.x, a.z, 2); this.overlay(a.x, a.z, yaw);
  }
  /** Puts the player on the nearest open ground to a point. */
  go(x: number, z: number) {
    x = Math.max(8, Math.min(BOUNDS.x1 - 2, x)); z = Math.max(BOUNDS.z0 + 2, Math.min(BOUNDS.z1 - 2, z)); const open = (a: number, b: number) => { let ok = a > 7 && a < BOUNDS.x1 - 1 && Math.abs(b) < BOUNDS.z1 - 1; this.s.world.near(a, b, 0.5, q => { if (q.y1 > 0.3) ok = false; }); return ok; };
    for (let r = 0; r < 60; r += 0.75) for (let i = 0, n = Math.max(1, Math.ceil(r * 5)); i < n; i++) { const a = x + Math.cos(i / n * 6.283) * r, b = z + Math.sin(i / n * 6.283) * r; if (!open(a, b)) continue; Object.assign(this.st, { x: a, y: 0, z: b, vx: 0, vy: 0, vz: 0, ground: true }); this.prev.set(a, 0, b); void this.s.settle(a, b); return; }
  }
  private storm = 8; private early = new Leap(); private road: Road;
  update(dt: number) {
    if (this.s.engine.time === 'monsoon' && this.now > this.storm) { this.s.bolt(Math.random()); this.storm = this.now + RAIN.bolt[0] + Math.random() * (RAIN.bolt[1] - RAIN.bolt[0]); }
    if (this.flying) return this.soar(dt); const s = this.s, st = this.st; this.now += dt; this.acc += Math.min(dt, 0.25); while (this.acc >= DT) { this.acc -= DT; this.lastB = this.early.add(this.mapOpen ? 0 : this.input.sample()); const up = !st.ground; this.prev.set(st.x, st.y, st.z); st.stamina = 100; st.tired = false; stepPlayer(st, this.lastB, this.input.yaw, DT, s.world, 'runner', s.wade(st.x, st.y, st.z)); this.road.step(this.now, DT, [{ x: st.x, z: st.z, r: 0.4 }]); s.traffic.heed(this.road.near(st.x, st.z)); const car = bump(st, s.traffic.list, DT); if (car && this.now > this.sore) { this.sore = this.now + 1.5; s.audio.play('thump', { gain: 0.6, rate: 0.9 }); s.amps.honk(car, 1.25); } this.early.done(up, !st.ground, this.lastB); }
    const k = this.acc / DT, x = this.prev.x + (st.x - this.prev.x) * k, y = this.prev.y + (st.y - this.prev.y) * k, z = this.prev.z + (st.z - this.prev.z) * k, v = Math.hypot(st.vx, st.vz), low = !!(this.lastB & BTN.crouch), { yaw, pitch: p } = this.input, sn = Math.sin(yaw), cs = Math.cos(yaw), c = s.engine.camera, av = this.me.av;
    av.first(true); this.me.torch = this.torch; this.me.aim = { yaw, pitch: p + 0.03 }; this.me.yaw = yaw; this.me.place(x, y, z, yaw, !st.ground ? ANIM.jump : low ? (v > 0.4 ? ANIM.crouchWalk : ANIM.crouchIdle) : v < 0.4 ? ANIM.idle : v < 2.3 ? ANIM.walk : v < 5.4 ? ANIM.jog : ANIM.sprint, v, dt);
    this.eye += ((low ? 1.02 : 1.64) - (prefs.shake && st.ground ? 0.09 * sunk(x, z) : 0) - this.eye) * Math.min(1, dt * 14); const f = 0.1 + Math.min(0.12, v * 0.018), bob = prefs.shake && st.ground ? Math.min(0.03, v * 0.006) : 0, ph = av.motion.phase, side = -Math.cos((ph - 0.3) * 6.283) * bob * 0.7;
    c.position.set(x + sn * f - cs * side, y + this.eye - Math.cos((ph - 0.12) * 12.566) * bob, z + cs * f + sn * side); V.set(c.position.x + sn * Math.cos(p), c.position.y - Math.sin(p), c.position.z + cs * Math.cos(p)); c.lookAt(V); av.eye.set(c.position.x - x, c.position.y - y, c.position.z - z); this.fov += (prefs.fov + (v > 5 ? 7 : 0) - this.fov) * Math.min(1, dt * 6); c.fov = this.fov; c.updateProjectionMatrix(); av.grip(dt, ph * 6.283, bob);
    s.update(this.now, dt, x, z, 1); if (this.me.lit) this.me.shine(s.engine); this.overlay(x, z, yaw);
  }
  private overlay(x: number, z: number, yaw: number) {
    this.pad.update({ on: !this.mapOpen, mode: this.flying ? 'fly' : 'walk', torch: this.torch, crouch: this.input.crouch });
    text(this.area, this.s.world.areaName(x, z).toUpperCase()); text(this.km, routeKm(x).toFixed(1)); text(this.clock, this.flying ? `${Math.round(this.air.y)} m up` : TIMES[this.time][1]); const items: MapItem[] = [{ x: 4, z: 0, kind: 'station' }, ...this.s.world.shrines.map(q => ({ x: q.x, z: q.z, kind: 'shrine' as const })), { x, z, kind: 'me', yaw, label: 'You' }]; this.map.mini(this.mini, x, z, yaw, items); this.north.style.transform = `rotate(${(yaw + Math.PI - this.map.turn(x)).toFixed(2)}rad)`;
    if (this.mapOpen) { const b = this.big, d = Math.min(devicePixelRatio, 2), w = Math.round(b.clientWidth * d), q = Math.round(b.clientHeight * d); if (b.width !== w || b.height !== q) { b.width = w; b.height = q; } this.map.full(b, items); }
  }
  dispose() { this.dead = true; if (this.flying) { this.s.high = false; this.s.quality(); } this.s.traffic.forget(); this.me.dispose(); this.pad.dispose(); this.root.remove(); this.s.audio.hush(); }
}
