import { sunk } from '../world/holes';
import * as THREE from 'three';
import type { Loop } from '../audio/AudioEngine';
import { ANIM, BTN, DT, HEAD_START, ROLES, type RoleId } from '../../../shared/constants';
import { stepPlayer } from '../../../shared/physics';
import { BUS_STAND } from '../../../shared/world';
import { gatePush } from '../../../shared/rules';
import { TWIN, type GameEvent, type InputCmd, type LocationSnapshot, type MatchResult, type MatchStart, type SelfState, type Snapshot } from '../../../shared/types';
import type { Net } from '../multiplayer/Net';
import type { Input } from './Input';
import { prefs } from './prefs';
import type { Stage } from './Stage';
import { FACES, resolveLook } from '../characters/looks';
import { Actor } from './Actor';
import { Bedroom } from './Bedroom';
import { Hud, type Label } from '../ui/Hud';
import type { MapItem, MapView } from '../ui/MapView';

const HOLD = new Set<number>([ANIM.grab, ANIM.search, ANIM.stumble, ANIM.throw, ANIM.interact, ANIM.caught, ANIM.celebrate, ANIM.sitting]);
const MATE = { runner: '#1f9e8c', tracker: '#d5484f', expert: '#4f77c9', elrich: '#d39a2d' } as const;
const V = new THREE.Vector3(), TP = new THREE.Vector3();
interface Mark { x: number; z: number; kind: MapItem['kind'] | 'cam'; by: string; until: number }

/** Never reset within a tab, so inputs from before a reconnect can never outrank newer ones. */
let seq = 0;

/** One running match on this client: prediction, interpolation, camera, story beats and event handling. */
export class GameSession {
  readonly role: RoleId; readonly hud: Hud; private me: Actor; private actors = new Map<string, Actor>(); private st: SelfState; private prev = new THREE.Vector3(); private err = new THREE.Vector3(); private pending: InputCmd[] = []; private acc = 0; private lastB = 0; private dead = false;
  private off = NaN; private late = 0; /** How far in the past the others are drawn: more when snapshots arrive unevenly. */ private delay = 0.13; now = 0; private snap: Snapshot | null = null; private loc: LocationSnapshot | null = null; private trail: { x: number; z: number }[] = []; private marks = new Map<string, Mark>(); private strode = 0; private lean = 0.1; private kick = 0; private fov = 75; private lookAt = new THREE.Vector3(); private puffs: { g: THREE.Group; m: THREE.MeshBasicMaterial; t: number }[] = []; private stones: { m: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; t: number }[] = [];
  private confusedUntil = 0; private callUntil = 0; private offerUntil = 0; private ringT = 0; private heartT = 0; private seenT = 0; private intro: number; private skipped = false; private cue = -1; result: MatchResult | null = null; private endT = 0; private finale: Actor | null = null; private snapCount = 0; private corr = 0; private gone = false; reconnected: boolean;
  private bed: Bedroom | null = null; private bedLen: number; private sleeper = '';
  onFinale: () => void = () => {};

  constructor(private s: Stage, private net: Net, private input: Input, readonly m: MatchStart, ui: HTMLElement, map: MapView) {
    this.role = m.role; const E = this.isE; const mine = m.players.find(p => p.id === m.you)!; m.players.forEach((p, i) => { const a = new Actor(s, p.id, s.avatar(p.role, p.look, i)); this.actors.set(p.id, a); }); this.me = this.actors.get(m.you)!; s.crowd.elrichLook = resolveLook('elrich', (m.players.find(p => p.role === 'elrich') ?? mine).look);
    const sp = E ? s.world.spawns.elrich : s.world.spawns.friends[m.players.filter(p => p.role !== 'elrich').indexOf(mine)] ?? s.world.spawns.friends[0]; this.st = { x: sp.x, y: E ? 0.9 : 0, z: sp.z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: !E, hidden: -1, ride: 0, anim: 0 }; this.prev.set(sp.x, this.st.y, sp.z);
    input.reset(); input.yaw = E ? Math.PI : 1.35; this.st.yaw = sp.yaw || (E ? Math.PI : 0); input.pitch = 0.03; this.reconnected = m.elapsed > 3; this.bedLen = E ? 6 : 8.5; this.intro = E ? 11.5 : HEAD_START; this.skipped = this.reconnected && (E || m.elapsed > HEAD_START); this.now = m.elapsed;
    if (!this.skipped && m.elapsed < this.bedLen) { const i = E ? m.players.findIndex(p => p.role !== 'elrich') : m.players.indexOf(mine), q = m.players[i]; this.sleeper = q.name; const l = resolveLook(q.role, q.look, i); this.bed = new Bedroom(s.assets, l, FACES[l.who], s.audio); s.engine.show(this.bed, 1.25); }
    const hud = this.hud = new Hud(ui, m.role, map); hud.onMark = (x, z) => this.net.action({ a: 'mark', x, z }); hud.onChat = i => { this.net.chat(i); hud.toggleChat(false); }; hud.onAnswer = () => this.answer(); hud.onRide = () => this.ride(); hud.onCloseMap = () => this.toggleMap(false);
    hud.torchKey(m.settings.time === 'night');
    if (this.reconnected) hud.toast('WELCOME BACK', 'Your seat was kept. Carry on.', 'good');
  }
  get isE() { return this.role === 'elrich'; }
  get cinematic() { return !this.skipped && this.now < this.intro && !this.result; }
  get position() { return this.me.pos; }

  // ---------- network ----------
  /** Back after a dropped connection. False if this is some other match, which needs a session of its own. */
  resume(m: MatchStart) { if (m.you !== this.m.you || m.role !== this.role || m.dest !== this.m.dest || m.elapsed < this.now - 5) return false; this.pending = []; this.off = NaN; this.hud.toast('BACK ONLINE', 'Your seat was kept. Carry on.', 'good'); return true; }
  onSnap(s: Snapshot) {
    const local = performance.now() / 1000, o = s.t - local; this.off = Number.isNaN(this.off) || Math.abs(o - this.off) > 1.5 ? o : o > this.off ? this.off + (o - this.off) * 0.25 : this.off + (o - this.off) * 0.02; this.late = Math.max(Math.min(0.4, this.off - o), this.late * 0.988); this.snap = s; this.snapCount++;
    if (!this.result) for (const e of s.ents) this.body(e.id)?.push(s.t, e); if (this.result) return;
    // reconcile: take the server's word, then replay the inputs it has not processed yet
    const x = this.st.x, y = this.st.y, z = this.st.z, hid = this.st.hidden; this.pending = this.pending.filter(c => c.seq > s.ack); Object.assign(this.st, s.self); for (const c of this.pending) this.sim(c);
    const dx = x - this.st.x, dy = y - this.st.y, dz = z - this.st.z, d = Math.hypot(dx, dy, dz); this.corr = this.corr * 0.95 + d * 0.05; if (d > 4 || hid !== this.st.hidden) { this.err.set(0, 0, 0); this.prev.set(this.st.x, this.st.y, this.st.z); } else if (d > 0.001) { this.err.x += dx; this.err.y += dy; this.err.z += dz; this.prev.x -= dx; this.prev.y -= dy; this.prev.z -= dz; }
  }
  /** The avatar for an id. The second Elrich gets his the first time one is seen. */
  private body(id: string) { const a = this.actors.get(id); if (a || !id.endsWith(TWIN)) return a; const i = this.m.players.findIndex(p => p.role === 'elrich'), q = this.m.players[i]; if (q.id + TWIN !== id) return; const b = new Actor(this.s, id, this.s.avatar('elrich', q.look, i)); this.actors.set(id, b); return b; }
  /** Every Elrich there is an avatar for: himself and perhaps a clone. */
  private elrichs() { const id = this.m.players.find(p => p.role === 'elrich')!.id; return [this.actors.get(id)!, this.actors.get(id + TWIN)].filter((a): a is Actor => !!a); }
  /** A clone appears or bursts in a cloud of dust. */
  private poof(e: { x: number; y: number; z: number }, gone: boolean) {
    if (gone) { const near = this.elrichs().filter(a => a !== this.me && a.visible).sort((a, b) => Math.hypot(a.pos.x - e.x, a.pos.z - e.z) - Math.hypot(b.pos.x - e.x, b.pos.z - e.z))[0]; if (near && Math.hypot(near.pos.x - e.x, near.pos.z - e.z) < 5) near.drop(); }
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: this.m.settings.time === 'night' ? '#6f6a60' : '#e9e2d2', transparent: true, opacity: 0.6, depthWrite: false }), ball = new THREE.SphereGeometry(0.3, 10, 8); for (let i = 0; i < 11; i++) { const o = new THREE.Mesh(ball, m), a = i * 2.4; o.position.set(Math.sin(a) * 0.3, 0.25 + i * 0.14, Math.cos(a) * 0.3); g.add(o); } g.position.set(e.x, e.y, e.z); this.s.engine.scene.add(g); this.puffs.push({ g, m, t: 0 }); this.s.audio.play('whoosh', { gain: 0.8, rate: 0.7, at: { x: e.x, z: e.z }, ref: 8 });
  }
  private flyPuffs(dt: number) { for (const q of [...this.puffs]) { q.t += dt; const k = q.t / 0.75; q.m.opacity = 0.6 * Math.max(0, 1 - k); for (const o of q.g.children) { o.position.x *= 1 + dt * 2.4; o.position.z *= 1 + dt * 2.4; o.position.y += dt * 0.5; o.scale.setScalar(1 + k * 1.3); } if (k >= 1) this.unpuff(q); } }
  private unpuff(q: { g: THREE.Group; m: THREE.MeshBasicMaterial }) { q.g.removeFromParent(); (q.g.children[0] as THREE.Mesh).geometry.dispose(); q.m.dispose(); this.puffs = this.puffs.filter(p => p.g !== q.g); }
  private sim(c: InputCmd) { stepPlayer(this.st, c.b, c.yaw, DT, this.s.world, this.role); if (!this.isE) gatePush(this.st, this.s.world.dests[this.m.dest], this.snap?.friend?.gateOpen ?? false); }
  onEvent(e: GameEvent) {
    const h = this.hud, a = this.s.audio, t = this.now;
    switch (e.k) {
      case 'toast': h.toast(e.title, e.text, e.tone); a.play(e.tone === 'bad' ? 'error' : 'notify', { gain: e.tone === 'bad' ? 0.35 : 0.45 }); if (e.title === 'SPOTTED!') { h.banner('SPOTTED!', 'Break their line of sight, then hide.', 2.4, 'bad'); this.kick = 1; } if (e.title === 'ELRICH SPOTTED!') h.banner('ELRICH SPOTTED!', e.text, 2.4, 'good'); break;
      case 'call': this.callUntil = t + e.ms / 1000; this.ringT = 0; h.call(true); break;
      case 'callEnd': if (this.callUntil) { this.callUntil = 0; h.call(false); a.play('close', { gain: 0.5 }); this.dad(); } break;
      case 'location': { if (this.loc && e.loc.n < this.loc.n) break; const fresh = !this.loc || e.loc.n !== this.loc.n; this.loc = e.loc; if (e.loc.trail) this.trail = e.loc.trail; if (fresh && t > HEAD_START) a.play('chirp', { gain: 0.5 }); break; }
      case 'mark': this.marks.set(e.id, { x: e.x, z: e.z, kind: e.kind, by: e.by, until: t + e.ttl }); a.play('mark', { gain: 0.5 }); break;
      case 'chat': h.chat(e.from, e.text); a.play('hover', { gain: 0.6 }); break;
      case 'mistake': this.s.crowd.mistake(e.npc, e.ms); h.toast('IS THAT ELRICH?', 'Tall. Backpack. Walking. Could be anyone.', 'funny'); a.play('spotted', { gain: 0.35, rate: 0.8 }); break;
      case 'confused': this.confusedUntil = t + e.ms / 1000; break;
      case 'jam': for (let i = 0; i < 5; i++) setTimeout(() => a.play(i % 2 ? 'horn' : 'peep', { gain: 0.35, rate: 0.85 + Math.random() * 0.3 }), i * 420); break;
      case 'announce': a.announce(e.text); h.caption('STATION ANNOUNCEMENT: ' + e.text, 9); break;
      case 'offer': this.offerUntil = t + e.ms / 1000; h.offer(true); a.play('peep', { gain: 0.6 }); break;
      case 'sfx': { const map: Record<string, [string, number]> = { horn: ['horn', 0.6], spotted: ['spotted', 0.9], doorbell: ['doorbell', 1], dog: ['dog', 0.9], auto: ['auto', 0.6], stone: ['stone', 1], trainhorn: ['trainhorn', 0.3] }; const [n, g] = map[e.s] ?? [e.s, 0.7]; a.play(n, { gain: g, at: e.x !== undefined ? { x: e.x, z: e.z! } : undefined, ref: 10 }); if (e.s === 'horn') { this.kick = 1.4; a.play('thump', { gain: 0.9 }); } break; }
      case 'fx': this.throwStone(e); break;
      case 'poof': this.poof(e, !this.isE || (this.snap?.elrich?.clone.left ?? 0) > 0); break;
      case 'phase': h.banner(this.isE ? 'THEY ARE COMING' : 'FIND ELRICH', this.isE ? 'Your friends just left the bus stand.' : 'All you have is an old location from his dad.', 3.2); a.play('open', { gain: 0.8 }); break;
    }
  }
  private dad() { const t = 'Beta, Elrich station varun nighala aahe. Location share karto. Tyala shodha!'; this.hud.caption('ELRICH’S DAD: “' + t + '”', 6); this.s.audio.say(t, 150, 0.95, 0.7); }
  private throwStone(e: { x: number; z: number; tx: number; tz: number }) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07), new THREE.MeshStandardMaterial({ color: '#77716a', roughness: 1 })); m.castShadow = true; this.s.engine.scene.add(m); this.stones.push({ m, a: new THREE.Vector3(e.x, this.me.pos.y + 1.5, e.z), b: new THREE.Vector3(e.tx, 0.05, e.tz), t: -0.25 }); this.s.audio.play('whoosh', { gain: 0.8 }); }
  onResult(r: MatchResult) { this.result = r; this.endT = 0; this.input.enabled = false; this.input.unlock(); const h = this.hud; h.call(false); h.offer(false); h.toggleMap(false); h.toggleChat(false); h.cinema(true); this.s.audio.hush(); this.s.audio.music(null); const won = r.winner === 'elrich'; if (won) this.s.audio.play('victory', { gain: 0.8 }); else { this.s.audio.play('thump', { gain: 1 }); setTimeout(() => this.s.audio.play('victory', { gain: this.isE ? 0.15 : 0.7, rate: 0.94 }), 500); }
    const e = this.actors.get(this.m.players.find(p => p.role === 'elrich')!.id)!; this.finale = e; this.input.yaw = 0; const c = this.actors.get(e.id + TWIN); if (c) { c.dispose(); this.actors.delete(c.id); } }

  // ---------- player actions ----------
  key(c: string) {
    if (this.result) return; const h = this.hud; if (this.cinematic) { if (this.isE && (c === 'Space' || c === 'Enter') && this.now > 1) { this.skipped = true; h.caption('', 0); } return; }
    if (h.chatOpen && /^Digit[1-8]$/.test(c)) { this.net.chat(+c[5] - 1); h.toggleChat(false); return; }
    switch (c) { case 'KeyL': if (this.m.settings.time === 'night') { this.net.action({ a: 'torch' }); this.s.audio.play('hover', { gain: 0.9, rate: 0.7 }); } break; case 'KeyM': case 'Tab': this.toggleMap(); break; case 'KeyT': h.toggleChat(); break; case 'KeyF': if (this.callUntil) this.answer(); else if (this.offerUntil) this.ride(); else if (!this.isE) this.grab(); break; case 'KeyH': if (this.isE) this.net.action({ a: 'swap' }); break; case 'KeyX': if (this.isE) this.net.action({ a: 'clone' }); break; case 'KeyG': if (this.isE) this.net.action({ a: 'throw' }); break; case 'KeyV': if (!this.isE) this.markAhead(); break; }
  }
  click(b: number) { if (this.result || this.cinematic || this.hud.mapOpen) return; if (this.isE) { if (b === 2) this.net.action({ a: 'throw' }); } else if (b === 0) this.grab(); else this.markAhead(); }
  private grab() { this.net.action({ a: 'catch' }); if ((this.snap?.friend?.catchCd ?? 0) <= 0) this.s.audio.play('whoosh', { gain: 0.7 }); }
  private answer() { if (this.callUntil) this.net.action({ a: 'answer' }); }
  private ride() { if (this.offerUntil) { this.net.action({ a: 'acceptRide' }); this.offerUntil = 0; this.hud.offer(false); } }
  /** Marks the wall or road under the crosshair. */
  private markAhead() { const p = this.me.pos, y = this.input.yaw, R = 60, k = this.s.world.raycast(p.x, 1.6, p.z, p.x + Math.sin(y) * R, 1.4, p.z + Math.cos(y) * R); this.net.action({ a: 'mark', x: p.x + Math.sin(y) * R * k, z: p.z + Math.cos(y) * R * k }); }
  toggleMap(v?: boolean) { this.hud.toggleMap(v); if (this.hud.mapOpen) this.input.unlock(); else if (this.input.enabled) this.input.lock(); }

  // ---------- frame ----------
  private tick() {
    const cine = this.cinematic; let b = cine || this.hud.mapOpen ? 0 : this.input.sample(); if (this.st.frozen) b = 0; const c: InputCmd = { seq: ++seq, b, yaw: this.input.yaw }; this.lastB = b; this.prev.set(this.st.x, this.st.y, this.st.z); this.sim(c); this.pending.push(c); if (this.pending.length > 90) this.pending.shift(); this.net.input([c]);
  }
  private localAnim(): number { const s = this.st, sv = this.snap?.self.anim ?? 0; if (HOLD.has(sv)) return sv; if (s.hidden >= 0) return ANIM.hide; if (s.frozen) return this.isE ? ANIM.sitting : ANIM.folded; if (s.ride > 0) return ANIM.ride; if (!s.ground) return ANIM.jump; const v = Math.hypot(s.vx, s.vz); if (this.lastB & BTN.crouch) return v > 0.4 ? ANIM.crouchWalk : ANIM.crouchIdle; return v < 0.4 ? ANIM.idle : s.tired ? ANIM.tired : v < 2.3 ? ANIM.walk : v < 4.9 ? ANIM.jog : ANIM.sprint; }

  update(dt: number) {
    if (this.dead) return; const s = this.s, w = s.world; if (!Number.isNaN(this.off)) this.now = Math.max(this.now, performance.now() / 1000 + this.off); else this.now += dt; if (this.now - (this.snap?.t ?? this.now) > 2 && !this.result) this.now = (this.snap?.t ?? 0) + 2; // freeze gracefully when offline
    if (!this.result) { this.acc += Math.min(dt, 0.25); while (this.acc >= DT) { this.acc -= DT; this.tick(); } }
    this.delay += (Math.max(0.13, Math.min(0.36, 0.08 + this.late)) - this.delay) * Math.min(1, dt * 1.5); const k = this.acc / DT, st = this.st, fp = !this.cinematic && !this.result; this.me.av.first(fp); this.err.multiplyScalar(Math.exp(-dt * 11)); const x = this.prev.x + (st.x - this.prev.x) * k + this.err.x, y = this.prev.y + (st.y - this.prev.y) * k + this.err.y, z = this.prev.z + (st.z - this.prev.z) * k + this.err.z; const hs = st.hidden >= 0 ? w.hides[st.hidden] : null;
    this.me.torch = this.snap?.torch ?? this.m.settings.time === 'night'; this.me.aim = this.cinematic || this.result ? null : { yaw: this.input.yaw, pitch: this.input.pitch + 0.03 };
    const body = fp && st.ride <= 0; if (body) this.me.yaw = this.input.yaw; if (!this.result) this.me.place(x, y, z, body ? this.input.yaw : st.yaw, this.localAnim(), Math.hypot(st.vx, st.vz), dt, !hs);
    for (const a of this.actors.values()) if (a !== this.me) a.sample(this.now - this.delay, dt, this.snap?.t ?? 0);
    s.crowd.setDog(this.snap?.dog, dt); this.flyStones(dt); this.flyPuffs(dt); this.kick = Math.max(0, this.kick - dt * 2.2);
    if (this.result) this.ending(dt); else if (this.cinematic) this.opening(dt); else this.follow(dt, x, y, z, hs);
    s.update(this.now, dt, this.result || (this.cinematic && !this.bed) ? s.engine.camera.position.x : x, this.result || this.cinematic ? s.engine.camera.position.z : z, 1); this.torches(); for (const a of this.actors.values()) if (a !== this.me) a.cull(); this.faces(); this.mood(dt); this.drawHud(dt);
  }
  /** People look at whoever stands closest, move their lips when they say something, and show what is going on. */
  private faces() { const L = [...this.actors.values()].filter(a => a.visible), E = new Set(this.elrichs()); for (const a of L) { const f = a.av.face; let d = 9, n: Actor | null = null; for (const b of L) if (b !== a) { const q = a.pos.distanceTo(b.pos); if (q < d) { d = q; n = b; } } f.target = n ? n.av.gaze : null; f.talking = !!a.bubble; f.mood = a.bubble ? 'smile' : this.result || a.anim === ANIM.stumble ? null : E.has(a) && (a.spotted || d < 6) ? 'fear' : a === this.me && this.now < this.confusedUntil ? 'confused' : null; } }
  private torches() { const e = this.s.engine; if (this.result) { const c = e.camera; c.getWorldDirection(V); e.torch(0, TP.copy(c.position).setY(c.position.y + 0.5), V, 0.55, false); return; } let i = 1; for (const a of this.actors.values()) if (a.lit) { if (a === this.me && !this.cinematic) a.shine(e); else e.torch(a === this.me ? 0 : i++, a.av.tip, a.av.beam); } }
  /** Through the player's own eyes. */
  private follow(dt: number, x: number, y: number, z: number, hs: { ox: number; oz: number } | null) {
    this.leaveBed(); const c = this.s.engine.camera, { yaw, pitch: p } = this.input, st = this.st, ride = st.ride > 0, v = ride || hs || !st.ground ? 0 : Math.hypot(st.vx, st.vz); this.hud.cinema(false);
    const ty = y + (hs ? 1 : ride ? 1.3 : this.lastB & BTN.crouch ? 1.02 : 1.64) - (prefs.shake && st.ground && !hs ? 0.09 * sunk(x, z) : 0); this.lookAt.y += (ty - this.lookAt.y) * Math.min(1, dt * 14); if (Math.abs(this.lookAt.y - ty) > 2) this.lookAt.y = ty;
    this.strode += v * dt; this.lean += (0.1 + Math.min(0.12, v * 0.018) - this.lean) * Math.min(1, dt * 6); const f = hs || ride ? 0 : this.lean, bob = prefs.shake ? Math.min(0.03, v * 0.006) : 0, side = Math.cos(this.strode * 2.1) * bob * 0.7, sn = Math.sin(yaw), cs = Math.cos(yaw), bx = hs ? hs.ox : ride ? x - Math.sin(st.yaw) * 0.7 : x, bz = hs ? hs.oz : ride ? z - Math.cos(st.yaw) * 0.7 : z;
    c.position.set(bx + sn * f - cs * side, this.lookAt.y + Math.sin(this.strode * 4.2) * bob, bz + cs * f + sn * side); if (this.kick > 0 && prefs.shake) { c.position.x += Math.sin(this.now * 61) * this.kick * 0.05; c.position.y += Math.sin(this.now * 47) * this.kick * 0.05; }
    V.set(c.position.x + sn * Math.cos(p), c.position.y - Math.sin(p), c.position.z + cs * Math.cos(p)); c.lookAt(V); this.me.av.eye.set(c.position.x - x, c.position.y - y, c.position.z - z); this.me.av.grip(dt, this.strode * 2.1, bob);
    const run = Math.hypot(this.st.vx, this.st.vz) > 5; this.fov += (prefs.fov + (run ? 7 : 0) - this.fov) * Math.min(1, dt * 6); if (Math.abs(c.fov - this.fov) > 0.05) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
  private say(i: number, t: string, secs: number) { if (this.cue < i) { this.cue = i; this.hud.caption(t, secs); } }
  /** Opening scenes. Friends never see where Elrich went, only the station he left behind. */
  private opening(dt: number) {
    const c = this.s.engine.camera, p = this.me.pos; let t = this.now; this.hud.cinema(true); c.fov = 48;
    if (this.bed && t < this.bedLen) { this.bed.update(t, this.bedLen, dt); c.position.set(p.x, 260, p.z); c.lookAt(p.x, 0, p.z + 1); this.say(0, this.isE ? `12:00 AM. ${this.sleeper} is fast asleep.` : '12:00 AM. You are fast asleep.', 3); if (t > this.bedLen * 0.6) this.say(1, '18 missed calls from Elrich’s dad.', 3); if (this.isE && t > 1.2) this.hud.banner('', 'SPACE to skip', 0.3, 'hint'); return; }
    this.leaveBed(); const T = t; t -= this.bedLen;
    if (this.isE) { const k = Math.max(0, t) / (this.intro - this.bedLen); c.position.set(p.x + 5.5 - k * 4.2, p.y + 2.6 - k * 1.1, p.z + 7 - k * 3.4); c.lookAt(p.x - 0.4, p.y + 1.25, p.z - 1 - k * 2); this.say(2, 'Meanwhile, at Virar station. The last train is gone. Elrich’s phone is at 0%.', 2.8); if (t > 2.9) this.say(3, 'His friend’s house is 7 km away. He decides to walk.', 3); }
    else if (t < 6) { c.position.set(30 - t * 0.7, 2.2 + t * 0.12, 13 - t * 0.6); c.lookAt(6, 4.6, 1); this.say(2, 'Virar station. Elrich got off the last train and just started walking.', 5); }
    else if (t < 13) { const q = (t - 6) / 7; c.position.set(75 + q * 16, 3.4 + q, -2 + q * 2.4); c.lookAt(140, 2.2, 0); this.say(3, 'His phone is dead. His dad shares a location, but it is always out of date.', 6); }
    else { const k = Math.min(1, (t - 13) / 8.5), B = BUS_STAND; c.position.set(B.x - 3.6 + k * 2.4, 1.9 - k * 0.3, B.z + 11.6 - k * 1.6); c.lookAt(B.x + 0.6 - k * 0.6, 1.35, B.z + 1); if (t < 16.6) this.say(4, 'The bus stand is empty. No bus till morning, only street dogs.', 3.4); else this.say(5, `You are the ${ROLES[this.role].tag}. ${ROLES[this.role].ability}`, 10); }
    c.updateProjectionMatrix(); void dt; if (this.isE && T > 1.2) this.hud.banner('', 'SPACE to skip', 0.3, 'hint');
  }
  private leaveBed() { if (!this.bed) return; this.s.engine.show(null); this.bed.dispose(); this.bed = null; }
  private ending(dt: number) {
    this.leaveBed();
    this.endT += dt; const r = this.result!, c = this.s.engine.camera, d = this.s.world.dests[this.m.dest], t = this.endT, f = this.s.world.buildings[d.building].front === 0 ? 1 : -1; c.fov = 45; const e = this.finale!;
    if (r.winner === 'elrich' && r.reason.includes('bell')) { e.place(d.doorX, 0, d.doorZ + f * 0.4, f > 0 ? 0 : Math.PI, t < 1.6 ? ANIM.interact : ANIM.celebrate, 0, dt); for (const a of this.actors.values()) if (a !== e) a.hide(); const q = Math.min(1, t / 7), z = 11 - q * 5.2; c.position.set(d.doorX - 3 + q * 3.8, 3.4 - q * 1.9, d.doorZ + f * z); c.lookAt(d.doorX, 1.5, d.doorZ); }
    else { e.place(r.at.x, 0, r.at.z, this.finale === this.me ? this.st.yaw : e.yaw, r.winner === 'friends' ? ANIM.caught : ANIM.celebrate, 0, dt); let i = 0; for (const a of this.actors.values()) if (a !== e) { const g = i++ * 2.09 + 0.6, x = r.at.x + Math.sin(g) * 1.35, z = r.at.z + Math.cos(g) * 1.35; const clear = this.s.world.raycast(r.at.x, 1, r.at.z, x, 1, z, false) >= 1; if (clear) a.place(x, 0, z, g + Math.PI, r.winner === 'friends' ? ANIM.celebrate : ANIM.idle, 0, dt); else a.hide(); } const g = 0.5 + t * 0.22, R = 5.2, k = this.s.world.raycast(r.at.x, 1.4, r.at.z, r.at.x + Math.sin(g) * R, 2, r.at.z + Math.cos(g) * R); c.position.set(r.at.x + Math.sin(g) * Math.max(1.6, R * k - 0.4), 2, r.at.z + Math.cos(g) * Math.max(1.6, R * k - 0.4)); c.lookAt(r.at.x, 1.15, r.at.z); }
    c.updateProjectionMatrix(); if (t > 4.2 && !this.gone) { this.gone = true; this.onFinale(); }
  }
  private flyStones(dt: number) { for (const q of [...this.stones]) { q.t += dt; const k = Math.max(0, q.t / 0.85); q.m.visible = q.t > 0; q.m.position.lerpVectors(q.a, q.b, Math.min(1, k)); q.m.position.y += Math.sin(Math.min(1, k) * Math.PI) * 3; q.m.rotation.x += dt * 9; if (k >= 1 && !q.m.userData.hit) { q.m.userData.hit = 1; if (this.isE) this.s.audio.play('stone', { at: { x: q.b.x, z: q.b.z }, ref: 9, gain: 1 }); } if (k > 8) { q.m.removeFromParent(); this.stones.splice(this.stones.indexOf(q), 1); } } }
  /** Music, heartbeat, danger vignette and the ringing phone. */
  private puff: Loop | null = null; private riding = false;
  private mood(dt: number) {
    this.puff ??= this.s.audio.loop('breath', false); this.puff.set(0, 0, 0, this.result || this.st.ride > 0 ? 0 : Math.max(0, Math.min(1, (45 - this.st.stamina) / 35)) * 0.4); const ride = this.st.ride > 0; if (ride !== this.riding) { this.riding = ride; this.s.audio.play('door', { gain: 0.35 }); if (ride) this.s.audio.play('start', { gain: 0.35, rate: 1.15 }); }
    const a = this.s.audio, g = this.s.engine.grade.uniforms, sn = this.snap; if (this.result) { g.uDanger.value *= Math.exp(-dt * 3); return; } const el = [...this.actors.values()].find(q => q.id !== this.me.id && q.spotted && q.visible); if ((sn?.elrich?.alert ?? 0) >= 100 || el) this.seenT = this.now; const hot = this.now - this.seenT < 6 && this.seenT > 0, danger = (sn?.elrich?.alert ?? 0) / 100;
    g.uDanger.value += ((this.isE ? danger * 0.9 : 0) - g.uDanger.value) * Math.min(1, dt * 4); a.music(hot ? 'chase' : 'calm', hot ? 0.8 : 0.7); if (this.isE && danger > 0.35) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1.15 - danger * 0.55; a.play('heart', { gain: danger * 0.7 }); } }
    if (this.callUntil) { this.ringT -= dt; if (this.ringT <= 0) { this.ringT = 4.2; a.play('ring', { gain: 0.45 }); } if (this.now > this.callUntil + 1) { this.callUntil = 0; this.hud.call(false); } } if (this.offerUntil && this.now > this.offerUntil) { this.offerUntil = 0; this.hud.offer(false); }
  }

  // ---------- overlay ----------
  private project(x: number, y: number, z: number, edge: boolean) { const c = this.s.engine.camera, W = innerWidth, H = innerHeight; V.set(x, y, z).project(c); const behind = V.z > 1; let X = (V.x * 0.5 + 0.5) * W, Y = (-V.y * 0.5 + 0.5) * H; if (!edge) return behind || X < -40 || X > W + 40 || Y < 0 || Y > H + 40 ? null : { x: X, y: Y, edge: false }; if (behind) { X = W - X; Y = H; } const m = 70, out = behind || X < m || X > W - m || Y < 130 || Y > H - 210; return { x: Math.max(m, Math.min(W - m, X)), y: Math.max(130, Math.min(H - 210, Y)), edge: out }; }
  private drawHud(dt: number) {
    const sn = this.snap, L: Label[] = [], items: MapItem[] = [], p = this.me.pos, dest = this.s.world.dests[this.m.dest], cine = this.cinematic || !!this.result, W = this.s.world; const add = (id: string, x: number, y: number, z: number, text: string, kind: string, sub?: string, bubble?: string, edge = false) => { if (cine) return; const q = this.project(x, y, z, edge); if (q) L.push({ id, x: q.x, y: q.y, text, kind, sub, bubble, edge: q.edge }); };
    for (const [id, m] of this.marks) if (m.until < this.now) this.marks.delete(id);
    items.push({ x: 4, z: 0, kind: 'station' }); for (const c of W.cctv) items.push({ x: c.x, z: c.z, kind: 'cctv' }); const confused = this.confusedUntil > this.now;
    for (const a of W.autos) items.push({ ...a, kind: 'auto' });
    const eh = sn?.elrich; if (eh?.bank) { items.push({ ...eh.bank, kind: 'bank', label: 'Power bank' }); if (Math.hypot(eh.bank.x - p.x, eh.bank.z - p.z) < 60) add('bank', eh.bank.x, 2.5, eh.bank.z, 'POWER BANK', 'bank'); } for (const f of eh?.radar ?? []) { const q = this.m.players.find(o => o.id === f.id); items.push({ x: f.x, z: f.z, yaw: f.yaw, kind: 'mate', color: MATE[q?.role ?? 'runner'], label: q?.name }); }
    if (this.isE) { for (const a of W.stalls) if (Math.abs(a.z) < 20) items.push({ x: a.x, z: a.z, kind: 'stall' }); if (!confused) { items.push({ x: dest.doorX, z: dest.doorZ, kind: 'home', label: dest.name }); add('home', dest.doorX, 3.4, dest.doorZ, 'HOME', 'home', (sn?.elrich?.dist ?? 7).toFixed(1) + ' km', undefined, true); } }
    else {
      items.push({ x: dest.doorX, z: dest.doorZ, kind: 'home', label: 'Home (gate shut)' }); if (this.role === 'tracker') for (const t of this.trail) items.push({ x: t.x, z: t.z, kind: 'trail' });
      if (this.loc) { const l = this.loc, age = this.now - l.at; items.push({ x: l.x, z: l.z, kind: 'last', label: l.area, r: Math.max(18, Math.min(260, age * 2.1)), yaw: l.heading }); add('last', l.x, 2.6, l.z, 'LAST SEEN', 'last', `${Math.round(age)}s old · ${Math.round(Math.hypot(l.x - p.x, l.z - p.z))} m`, undefined, true); }
      for (const [id, m] of this.marks) { items.push({ x: m.x, z: m.z, kind: m.kind === 'cam' ? 'sus' : m.kind }); add(id, m.x, 2.2, m.z, m.kind === 'cam' ? 'SEEN ON CCTV' : m.kind === 'noise' ? 'NOISE' : m.kind === 'npc' ? 'UNCLE SAYS' : 'SUSPICIOUS', m.kind, `${m.by === '?' ? '' : m.by + ' · '}${Math.round(Math.hypot(m.x - p.x, m.z - p.z))} m`, undefined, true); }
    }
    const team = []; for (const q of this.m.players) { const a = this.actors.get(q.id)!, mine = a === this.me; if (q.role === 'elrich' && mine) { items.push({ x: p.x, z: p.z, kind: 'me', yaw: this.input.yaw }); const c = this.elrichs()[1]; if (c?.visible) { items.push({ x: c.pos.x, z: c.pos.z, kind: 'elrich', yaw: c.yaw, color: MATE.elrich, label: 'Your clone' }); add(c.id, c.pos.x, c.pos.y + 2.05, c.pos.z, 'CLONE', 'mate'); } continue; } if (mine) { items.push({ x: p.x, z: p.z, kind: 'me', yaw: this.input.yaw }); if (q.role !== 'elrich') team.push({ p: q, status: this.statusOf(this.localAnim()), dist: null }); continue; }
      if (q.role === 'elrich') { for (const b of this.elrichs()) if (b.visible) { items.push({ x: b.pos.x, z: b.pos.z, kind: 'elrich', yaw: b.yaw, color: MATE.elrich, label: q.name }); add(b.id, b.pos.x, b.pos.y + 2.05, b.pos.z, b.spotted ? q.name : '?', b.spotted ? 'elrich' : 'unknown', undefined, b.bubble); } continue; }
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); const clear = a.visible && (!this.isE || W.raycast(p.x, p.y + 1.6, p.z, a.pos.x, a.pos.y + 1.5, a.pos.z) >= 1);
      if (!this.isE) team.push({ p: q, status: a.visible ? this.statusOf(a.anim) : 'disconnected', dist: d }); if (clear && (!this.isE || d < 70)) { if (!eh?.radar) items.push({ x: a.pos.x, z: a.pos.z, kind: 'mate', yaw: a.yaw, color: MATE[q.role!], label: q.name }); add(q.id, a.pos.x, a.pos.y + 2.05, a.pos.z, q.name, 'mate', undefined, a.bubble); } }
    this.hud.setLabels(L); this.hud.update({ stamina: this.st.stamina, tired: this.st.tired, crouch: this.input.crouch, late: this.m.settings.time === 'night' ? `12:${String(Math.min(59, Math.floor(this.now / 60))).padStart(2, '0')} AM` : undefined, clock: sn?.clock ?? this.m.settings.minutes * 60, head: sn ? Math.max(0, HEAD_START - this.now) : HEAD_START, prompt: cine ? undefined : sn?.friend?.gateBlocked ? 'The watchman stops you. Elrich is not being chased, so no entry.' : sn?.prompt, elrich: sn?.elrich, friend: sn?.friend, loc: this.loc ? { area: this.loc.area, age: this.now - this.loc.at } : null, team, me: { x: p.x, z: p.z, yaw: this.input.yaw }, items, confused }, dt);
    const g = this.s.engine; this.hud.debug(prefs.debug ? `${(1000 / g.frameMs).toFixed(0)} fps  ${g.frameMs.toFixed(1)} ms  ${g.quality}\ncalls ${g.renderer.info.render.calls}  tris ${(g.renderer.info.render.triangles / 1000).toFixed(0)}k\nrtt ${this.net.rtt.toFixed(0)} ms  unacked ${this.pending.length}  corr ${(this.corr * 100).toFixed(1)} cm\npos ${p.x.toFixed(1)}, ${p.z.toFixed(1)}  ${W.areaName(p.x, p.z)}\nt ${this.now.toFixed(1)}  snaps ${this.snapCount}` : '');
  }
  private statusOf(a: number) { return a === ANIM.search ? 'searching' : a === ANIM.sprint ? 'running' : a === ANIM.idle || a === ANIM.folded ? 'standing' : a === ANIM.tired ? 'exhausted' : a === ANIM.grab ? 'grabbing' : 'moving'; }
  dispose() { this.dead = true; this.puff?.stop(); this.leaveBed(); for (const a of this.actors.values()) a.dispose(); for (const q of this.stones) q.m.removeFromParent(); for (const q of [...this.puffs]) this.unpuff(q); this.hud.dispose(); this.s.crowd.setDog(undefined, 0); this.s.engine.grade.uniforms.uDanger.value = 0; this.s.audio.hush(); }
}
