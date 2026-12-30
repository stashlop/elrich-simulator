import { sunk } from '../world/holes';
import * as THREE from 'three';
import type { Loop } from '../audio/AudioEngine';
import { TROUBLE, type Voice } from '../audio/Voice';
import type { Mate } from '../ui/voice';
import { REACH_RAIN } from '../../../shared/speech';
import { ANIM, BIKE, BTN, DOWN, DT, FLASH, HEAD_START, PHASE, QUICK_CHAT, ROLES, type RoleId } from '../../../shared/constants';
import { stepPlayer } from '../../../shared/physics';
import { BUS_STAND } from '../../../shared/world';
import { gatePush } from '../../../shared/rules';
import { wade } from '../../../shared/flood';
import { PHOTO, TASKS, total } from '../../../shared/photos';
import { ANOMALY, ELRICH, LADY, STILL, TWIN, type GameEvent, type InputCmd, type LocationSnapshot, type MatchResult, type MatchStart, type SelfState, type Snapshot, type Spectator } from '../../../shared/types';
import type { Net } from '../multiplayer/Net';
import type { Input } from './Input';
import { Leap } from './Leap';
import { album, type Photo } from './photos';
import { prefs } from './prefs';
import type { Stage } from './Stage';
import { FACES, resolveLook } from '../characters/looks';
import type { Avatar } from '../characters/Avatar';
import { Ghost } from '../characters/Ghost';
import { Lady, Still } from '../characters/Others';
import { Bikes } from '../world/Bikes';
import { Burst } from '../world/Burst';
import { Things } from '../world/Things';
import { Actor } from './Actor';
import { Bedroom } from './Bedroom';
import { Hud, type Goal, type Label } from '../ui/Hud';
import { Pad } from '../ui/Pad';
import { forPad, words } from './touch';
import { MATE_COLOR, type MapItem, type MapView } from '../ui/MapView';

const HOLD = new Set<number>([ANIM.grab, ANIM.search, ANIM.interact, ANIM.phone]);
const V = new THREE.Vector3(), TP = new THREE.Vector3(), clamp = (v: number) => Math.max(0, Math.min(1, v)), ease = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
interface Mark { x: number; z: number; kind: 'sus' | 'npc' | 'cam' | 'clue'; by: string; until: number }

/** Never reset within a tab, so inputs from before a reconnect can never outrank newer ones. */
let seq = 0;

/** One running match on this client: prediction, interpolation, camera, story beats, scares and event handling. */
export class GameSession {
  readonly role: RoleId; /** Only watching: this person has no body in the match. */ readonly guest: boolean; /** Whoever watches this match, this person included. */ crowd: Spectator[] = []; /** Everybody else in the room who is a person. */ folk: Mate[] = []; /** Whose shoulder the camera looks over, for spectators and people who were taken. */ private eye = ''; readonly hud: Hud; private pad: Pad; private me: Actor; private actors = new Map<string, Actor>(); private st: SelfState; private prev = new THREE.Vector3(); private err = new THREE.Vector3(); private pending: InputCmd[] = []; private acc = 0; private lastB = 0; private dead = false;
  private off = NaN; private late = 0; /** How far in the past the others are drawn: more when snapshots arrive unevenly. */ private delay = 0.13; now = 0; private snap: Snapshot | null = null; private loc: LocationSnapshot | null = null; private trail: { x: number; z: number }[] = []; private marks = new Map<string, Mark>(); private strode = 0; private lean = 0.1; private kick = 0; private fov = 75; private lookAt = new THREE.Vector3(); private burstFx = new Burst(); private lost: Things; private seenClue = false; private early = new Leap(); /** The knees giving way after a jump, and how fast. */ private dip = 0; private dipV = 0; private asked = false; private bikes: Bikes; /** Everything that is not a person. */ private things = new Set<Actor>(); private swing = 0; /** Which way the bike this player sits on the back of was pointing. */ private turned = NaN; private pace = 0;
  private callUntil = 0; private ringT = 0; private heartT = 0; private intro = HEAD_START; private skipped: boolean; private cue = -1; result: MatchResult | null = null; private endT = 0; private snapCount = 0; private corr = 0; private gone = false; reconnected: boolean;
  private bed: Bedroom | null = null; private bedLen = 8.5;
  private ghost: Actor; /** A second copy for things only this player sees: in your face, or at the end of the street for a moment. */ private mask: Ghost; /** Whose face jumps at you. */ private grin: Avatar & { rage: number }; private lunge = 9; private glimpseUntil = 0; private darkUntil = 0; private fear = 0; private jolt = 0; private burst = 0; private roll = 0; private fallen = 0; private lying = { x: 0, z: 0, yaw: 0 }; private open = NaN; private eyeAt = new THREE.Vector3(); private warm = 10;
  onFinale: () => void = () => {}; /** The player wants to look at the photo book, or something happens that needs their eyes. */ onBook: (open: boolean) => void = () => {}; /** Looking at the photo book: the legs stand still. */ reading = false;
  /** This match began at this time by this computer's clock: photos after it are tonight's. */ readonly since: number; private shotAt = -9; private flashing = 0; private focus: Actor | null = null; private taken: { pic: Promise<HTMLCanvasElement>; area: string; clock: string } | null = null;

  constructor(private s: Stage, private net: Net, private input: Input, readonly m: MatchStart, ui: HTMLElement, map: MapView, private voice: Voice) {
    this.since = Date.now() - m.elapsed * 1000 - 3000; this.role = m.role; this.guest = !!m.watch; const team = m.players.filter(p => p.id !== ELRICH), mine = team.find(p => p.id === m.you) ?? team[0], i = team.indexOf(mine); for (const p of m.players) this.actors.set(p.id, new Actor(s, p.id, s.avatar(p.role, p.look, team.indexOf(p)))); /* a spectator has a body that nobody ever sees */ if (this.guest) this.actors.set(m.you, new Actor(s, m.you, s.avatar(mine.role, mine.look, i))); this.me = this.actors.get(m.you)!; s.crowd.elrichLook = this.elrichLook;
    this.ghost = new Actor(s, ANOMALY, new Ghost(s.assets)); this.ghost.heavy = true; this.actors.set(ANOMALY, this.ghost); this.mask = new Ghost(s.assets); this.mask.root.visible = false; this.grin = this.mask; for (const [id, av] of [[LADY, new Lady(s.assets)], [STILL, new Still(s.assets)]] as const) { const a = new Actor(s, id, av); a.heavy = id === STILL; this.actors.set(id, a); this.things.add(a); } this.things.add(this.ghost); for (const a of this.actors.values()) a.crowd = [...this.actors.values()]; this.bikes = new Bikes(s.lib); this.me.chrome = this.bikes.list; this.lost = new Things(s.lib); s.engine.scene.add(this.lost.root); s.engine.scene.add(this.mask.root, this.bikes.root, this.burstFx.mesh);
    const sp = s.world.spawns.friends[i] ?? s.world.spawns.friends[0]; this.st = { x: sp.x, y: 0, z: sp.z, vx: 0, vy: 0, vz: 0, yaw: sp.yaw, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: true, hidden: -1, ride: 0, bike: -1, back: false, fuel: 0, anim: 0, down: this.guest ? 2 : 0 }; this.prev.set(sp.x, 0, sp.z);
    input.reset(); input.yaw = 1.35; input.pitch = 0.03; this.reconnected = m.elapsed > 3; this.skipped = this.reconnected && m.elapsed > HEAD_START; this.now = m.elapsed;
    if (!this.skipped && m.elapsed < this.bedLen) { const l = resolveLook(mine.role, mine.look, i); this.bed = new Bedroom(s.assets, l, FACES[l.who], s.audio); s.engine.show(this.bed, 1.25); }
    const hud = this.hud = new Hud(ui, map, this.guest); hud.onMark = (x, z) => { if (!this.guest) this.net.action({ a: 'mark', x, z }); }; hud.onChat = i => { this.net.chat(i); hud.toggleChat(false); }; hud.onAnswer = () => this.answer(); hud.onCloseMap = () => this.toggleMap(false); hud.onSkip = () => this.skip(); this.pad = new Pad(input, ['use', 'photo', 'torch', 'jump', 'crouch', 'hide', 'talk', 'next', 'mark', 'chat', 'book', 'pause']); hud.root.prepend(this.pad.root);
    if (this.reconnected && !this.guest) hud.toast('WELCOME BACK', 'Your seat was kept. Carry on.', 'good'); if (this.reconnected && this.guest) this.welcome();
  }
  private get elrichLook() { return resolveLook('elrich', this.m.players.find(p => p.id === ELRICH)!.look); }
  get cinematic() { return !this.skipped && this.now < this.intro && !this.result; }
  get position() { return this.me.pos; }
  get film() { return this.snap?.film ?? { got: 0, pts: 0 }; }
  private get rain() { return this.m.settings.time === 'monsoon'; }
  /** How deep this player stands in the water, worked out just as the server does. */
  private wet() { const s = this.st; return this.rain && s.y < 0.5 && s.hidden < 0 ? wade(s.x, s.z, this.now) : 0; }
  private welcome() { this.hud.caption('', 0); this.hud.banner('YOU ARE WATCHING', 'They can hear you, and you hear them. The anomaly cannot hear you.', 4.5); }
  private name(id: string) { return this.m.players.find(p => p.id === id)?.name ?? 'Somebody'; }

  // ---------- network ----------
  /** Back after a dropped connection. False if this is some other match, which needs a session of its own. */
  resume(m: MatchStart) { if (m.you !== this.m.you || m.role !== this.role || m.dest !== this.m.dest || m.elapsed < this.now - 5) return false; this.pending = []; this.off = NaN; this.hud.toast('BACK ONLINE', this.guest ? 'You are watching again.' : 'Your seat was kept. Carry on.', 'good'); return true; }
  onSnap(s: Snapshot) {
    const local = performance.now() / 1000, o = s.t - local; this.off = Number.isNaN(this.off) || Math.abs(o - this.off) > 1.5 ? o : o > this.off ? this.off + (o - this.off) * 0.25 : this.off + (o - this.off) * 0.02; this.late = Math.max(Math.min(0.4, this.off - o), this.late * 0.988); this.snap = s; this.snapCount++;
    if (!this.result) for (const e of s.ents) this.body(e.id)?.push(s.t, e); if (this.result) return; this.eye = s.eye ?? '';
    if (this.guest) { Object.assign(this.st, s.self); this.prev.set(this.st.x, this.st.y, this.st.z); return; }
    // reconcile: take the server's word, then replay the inputs it has not processed yet
    const x = this.st.x, y = this.st.y, z = this.st.z, hid = this.st.hidden, was = this.st.down; this.pending = this.pending.filter(c => c.seq > s.ack); Object.assign(this.st, s.self); for (const c of this.pending) this.sim(c); if (this.st.down !== was && this.st.down === 1) this.lying = { x: this.st.x, z: this.st.z, yaw: this.input.yaw };
    const dx = x - this.st.x, dy = y - this.st.y, dz = z - this.st.z, d = Math.hypot(dx, dy, dz); this.corr = this.corr * 0.95 + d * 0.05; if (d > 4 || hid !== this.st.hidden) { this.err.set(0, 0, 0); this.prev.set(this.st.x, this.st.y, this.st.z); } else if (d > 0.001) { this.err.x += dx; this.err.y += dy; this.err.z += dz; this.prev.x -= dx; this.prev.y -= dy; this.prev.z -= dz; }
  }
  /** The avatar for an id. The second Elrich gets his the first time one is seen. */
  private body(id: string) { const a = this.actors.get(id); if (a || id !== ELRICH + TWIN) return a; const b = new Actor(this.s, id, this.s.avatar('elrich', this.elrichLook)); this.actors.set(id, b); for (const q of this.actors.values()) q.crowd = [...this.actors.values()]; return b; }
  /** Every Elrich there is an avatar for. Only one of them is him. */
  private elrichs() { return [this.actors.get(ELRICH)!, this.actors.get(ELRICH + TWIN)].filter((a): a is Actor => !!a); }
  /** It bursts into black dust, or into sparks when light drove it off. */
  private poof(e: { x: number; y: number; z: number; burned: boolean }) {
    for (const a of [...this.things, ...this.elrichs()]) if (a.visible && Math.hypot(a.pos.x - e.x, a.pos.z - e.z) < 3) a.drop();
    if (e.burned) this.burstFx.fire(e.x, e.y, e.z); else this.burstFx.dust(e.x, e.y, e.z); this.s.audio.play(e.burned ? 'burn' : 'whoosh', { gain: 1, rate: e.burned ? 1 : 0.6, at: { x: e.x, z: e.z }, ref: 10 });
  }
  private sim(c: InputCmd) { stepPlayer(this.st, c.b, c.yaw, DT, this.s.world, this.role, this.wet(), this.rain); if (this.st.hidden < 0) gatePush(this.st, this.s.world.dests[this.m.dest], this.snap?.friend.gateOpen ?? false); }
  onEvent(e: GameEvent) {
    const h = this.hud, a = this.s.audio, t = this.now;
    switch (e.k) {
      case 'toast': h.toast(e.title, e.text, e.tone); a.play(e.tone === 'bad' ? 'error' : 'notify', { gain: e.tone === 'bad' ? 0.3 : 0.4 }); break;
      case 'call': if (this.guest) { h.toast('DAD CALLING', `Elrich’s dad is calling ${this.name(this.eye)}...`, 'dad'); break; } this.callUntil = t + e.ms / 1000; this.ringT = 0; h.call(true); break;
      case 'callEnd': if (this.callUntil) { this.callUntil = 0; h.call(false); a.play('close', { gain: 0.5 }); this.dad(); } break;
      case 'location': { if (this.loc && e.loc.n < this.loc.n) break; const fresh = !this.loc || e.loc.n !== this.loc.n; this.loc = e.loc; if (e.loc.trail) this.trail = e.loc.trail; if (fresh && t > HEAD_START) a.play('chirp', { gain: 0.4 }); break; }
      case 'mark': this.marks.set(e.id, { x: e.x, z: e.z, kind: e.kind, by: e.by, until: t + e.ttl }); a.play('mark', { gain: 0.4 }); break;
      case 'chat': { h.chat(e.from, e.text); const o = this.actors.get(e.id), p = o?.pos, me = this.me.pos; if (!a.voice(e.id, e.text, e.id === this.m.you ? undefined : p && Math.hypot(p.x - me.x, p.z - me.z) < 45 ? { x: p.x, y: p.y + 1.6, z: p.z } : null)) a.play('hover', { gain: 0.6 }); break; }
      case 'announce': a.announce(e.text); h.caption('STATION ANNOUNCEMENT: ' + e.text, 9); break;
      case 'sfx': { const at = e.x !== undefined ? { x: e.x, z: e.z! } : undefined; if (e.s === 'steps') { for (let i = 0; i < 6; i++) setTimeout(() => { if (!this.dead) a.play('step' + i, { at, ref: 4, gain: 0.75, rate: 0.7 }); }, i * 330); break; } const map: Record<string, [string, number, number]> = { doorbell: ['doorbell', 1, 10], auto: ['auto', 0.6, 10], scream: ['scream', 1, 16], whisper: ['whisper', 1.1, 3], crying: ['crying', 0.9, 12], howl: ['howl', 0.5, 10], choke: ['choke', 0.8, 10], phone: ['ring', 0.85, 7], bark: ['dog', 0.8, 13], temple: ['temple', 1, 14], shutter: ['shutter', 0.8, 9], stone: ['stone', 0.7, 6] }, [n, g, ref] = map[e.s] ?? [e.s, 0.7, 10]; a.play(n, { gain: g, at, ref }); if (at && (e.s === 'phone' || e.s === 'bark')) h.caption(`${e.s === 'phone' ? 'A phone is ringing' : 'A dog is barking'} ${this.side(at)}.`, 4); if (e.s === 'scream') this.jolt = Math.max(this.jolt, 0.45); break; }
      case 'bike': { this.bikes.set(e.i, { x: e.x, z: e.z, yaw: e.yaw, by: e.by, back: e.back }); if (e.by === this.m.you && this.st.bike !== e.i || e.back === this.m.you) this.swing = 0.45; break; }
      case 'phase': if (e.p !== 'go') { h.toast(`ANOMALY LEVEL ${e.p}`, PHASE.says[e.p] ?? '', 'bad'); a.play('swell', { gain: 0.45, rate: 0.8 }); break; } a.play('open', { gain: 0.6 }); if (this.guest) { this.welcome(); break; } setTimeout(() => { if (this.dead || this.result || this.st.down || this.st.bike >= 0) return; h.toast('BIKES', 'Two are parked beside the bus stand. Press E to ride. There is room for one more behind you. Everything out here can hear the engine.', 'info'); }, 6000); h.banner('FIND ELRICH', 'Stay close together. Something else is looking for you.', 3.6); setTimeout(() => { if (!this.dead && !this.result) h.toast('PHOTO MISSION', `Photograph what walks here with the right mouse button. ${TASKS.length} pictures to get tonight. Press B for your photo book.`, 'dad'); }, 17000); break;
      case 'scare': { if (this.guest) { this.shiver(e.s); break; } const a = e.by ? this.actors.get(e.by) : undefined; this.grin = a && this.things.has(a) ? a.av as Lady | Still : this.mask; this.scare(e.s); break; }
      case 'down': a.play('scream', { gain: 0.45, rate: 0.8 }); h.banner(`${this.name(e.id).toUpperCase()} IS DOWN`, 'Get to them and hold E.', 2.4, 'bad'); break;
      case 'up': h.toast('BACK ON THEIR FEET', e.id === this.m.you ? `${this.name(e.by) === e.by ? e.by : e.by} got you up. Move.` : `${e.by} got ${this.name(e.id)} up.`, 'good'); a.play('spotted', { gain: 0.4 }); if (e.id === this.m.you) this.fallen = 0; break;
      case 'taken': if (e.id !== this.m.you) a.play('howl', { gain: 0.5, rate: 0.7 }); break;
      case 'found': h.banner(this.guest ? 'THEY FOUND HIM' : 'YOU FOUND HIM', this.guest ? 'Now they have to take him home, all of them.' : e.by ? `${e.by} has Elrich by the hand. Take him home, all of you.` : 'Take him home, all of you.', 4, 'good'); a.play('spotted', { gain: 0.8 }); break;
      case 'ran': h.banner('ELRICH RAN OFF', 'He was alone for too long. Find him again.', 3.4, 'bad'); a.play('crying', { gain: 0.5 }); break;
      case 'flash': { const mine = e.by === this.m.you, d = Math.hypot(e.x - this.me.pos.x, e.z - this.me.pos.z); if (!mine) a.play('camera', { gain: 0.9, at: { x: e.x, z: e.z }, ref: 8 }); if (mine) { if (t - this.shotAt > 2) this.shutter(); } else if (d < 25) h.white(0.25); if (e.hit) a.play('scream', { gain: 0.7, rate: 1.4, at: mine ? undefined : { x: e.x, z: e.z }, ref: 12 }); break; }
      case 'photo': if (this.guest) { if (e.tasks.length) h.toast('PHOTO MISSION', `${this.name(this.eye)} got “${TASKS[e.tasks[e.tasks.length - 1]].name}”. ${total(e.parts)} points for the team.`, 'good'); break; } void this.keep(e); break;
      case 'poof': this.poof(e); break;
      case 'blackout': this.darkUntil = t + e.ms / 1000; a.play('choke', { gain: 0.8 }); a.play('thump', { gain: 0.9, rate: 0.7 }); break;
      case 'glimpse': this.show(e.x, e.z, Math.atan2(this.me.pos.x - e.x, this.me.pos.z - e.z)); this.glimpseUntil = t + e.ms / 1000; a.play('sting', { gain: 0.12, rate: 0.6 }); break;
      case 'heard': if (this.guest) h.toast(`IT HEARD ${this.name(this.eye).toUpperCase()}`, 'Their voice gave them away.', 'bad'); else h.toast('IT HEARD YOU', 'Your voice gave you away. Move, and keep quiet.', 'bad'); a.play('whisper', { gain: 0.9, rate: 0.7 }); this.jolt = Math.max(this.jolt, 0.25); break;
      case 'parrot': a.parrot(this.voice.clip(e.of) ?? QUICK_CHAT[e.say] ?? QUICK_CHAT[0], { x: e.x, z: e.z }); break;
      case 'bolt': this.s.bolt(e.near); if (e.near > 0.8) this.kick = Math.max(this.kick, 0.4); break;
      case 'clue': if (e.kind < 0) { this.lost.take(e.i); a.play('page', { gain: 0.8, at: { x: e.x, z: e.z }, ref: 6 }); break; } this.lost.add(e.i, e.kind, e.x, e.z); if (!this.seenClue && !this.guest) { this.seenClue = true; h.toast('SOMETHING LIES HERE', 'Elrich lost something close by. Look for a glint on the ground.', 'dad'); a.play('mark', { gain: 0.4 }); } break;
      case 'skip': h.skipping(e.n, e.of); break;
      case 'whisper': h.whisper(e.text); a.say(e.text, 200, 0.62, 0.1); break;
    }
  }
  /** In words, on which side of this player something is. */
  private side(p: { x: number; z: number }) { const q = Math.atan2(p.x - this.me.pos.x, p.z - this.me.pos.z) - this.input.yaw, a = Math.atan2(Math.sin(q), Math.cos(q)), b = Math.abs(a); return b < 0.6 ? 'ahead of you' : b > 2.5 ? 'behind you' : a > 0 ? 'to your left' : 'to your right'; }
  /** Enough of the opening. The night begins as soon as everybody says so. */
  private skip() { if (this.guest || !this.cinematic || this.asked || this.now < 1.2 || this.net.status !== 'online') return; this.asked = true; this.net.action({ a: 'skip' }); this.hud.skipping(1, 0); this.s.audio.play('click', { gain: 0.5 }); }
  private show(x: number, z: number, yaw: number) { const r = this.mask.root; r.position.set(x, 0, z); r.rotation.y = yaw; r.visible = true; this.mask.play(ANIM.idle, 0, 0); }
  /** The things that make you jump. With camera shake switched off they stay, but without the shaking. */
  private scare(s: 'down' | 'reveal' | 'taken') {
    const a = this.s.audio; a.hush(); a.play('hit', { gain: s === 'reveal' ? 0.6 : 0.9 }); if (s === 'reveal') { a.play('sting', { gain: 0.8, rate: 1.1 }); this.jolt = 1; this.kick = 1; return; }
    a.play('sting', { gain: 1 }); a.play('scream', { gain: 0.8, rate: 1.15 }); this.lunge = 0; this.kick = 2; this.jolt = 1; this.fallen = 0; this.onBook(false); this.hud.toggleMap(false); this.hud.toggleChat(false); if (this.input.enabled) this.input.lock(); if (s === 'taken') { this.hud.black(2.6); this.eyeAt.copy(this.s.engine.camera.position); }
  }
  /** What a spectator gets of it when something happens to the player they watch: the sound and the shock, but no face in front of theirs. */
  private shiver(s: 'down' | 'reveal' | 'taken') { const a = this.s.audio, n = this.name(this.eye).toUpperCase(); a.hush(); a.play('hit', { gain: 0.6 }); a.play('sting', { gain: 0.7, rate: 1.1 }); this.jolt = 1; if (s === 'reveal') return; a.play('scream', { gain: 0.6, rate: 1.05 }); this.hud.banner(s === 'down' ? `${n} IS DOWN` : `${n} WAS TAKEN`, s === 'down' ? 'Somebody has to get to them.' : '', 2.6, 'bad'); }
  private dad() { const t = 'Beta, Elrich station varun nighala aahe. Phone uchalat nahi. Tyala shodha!'; this.hud.caption('ELRICH’S DAD: “' + t + '”', 6); this.s.audio.say(t, 150, 0.95, 0.7); }
  onResult(r: MatchResult) { this.onBook(false); this.result = r; this.endT = 0; this.input.enabled = false; this.input.unlock(); const h = this.hud; h.call(false); h.toggleMap(false); h.toggleChat(false); h.cinema(true); this.s.audio.hush(); this.s.audio.music(null); if (r.winner === 'friends') setTimeout(() => this.s.audio.play('victory', { gain: 0.35, rate: 0.8 }), 900); else if (r.winner === 'anomaly') { this.s.audio.play('sting', { gain: 0.9, rate: 0.7 }); } this.input.yaw = 0; this.mask.root.visible = false; this.lunge = 9; this.pace = 0; this.grin = this.mask; const c = this.actors.get(ELRICH + TWIN); if (c) { c.dispose(); this.actors.delete(c.id); } for (const a of this.actors.values()) a.torch = a.rage = false; }

  // ---------- player actions ----------
  key(c: string) {
    if (this.cinematic && (c === 'Space' || c === 'Enter')) return this.skip(); if (this.result || this.cinematic) return; const h = this.hud; if (this.guest && !['KeyM', 'Tab', 'KeyB'].includes(c)) return;
    if (h.chatOpen && /^Digit[1-8]$/.test(c)) { this.net.chat(+c[5] - 1); h.toggleChat(false); return; }
    switch (c) { case 'KeyL': this.net.action({ a: 'torch' }); this.s.audio.play('hover', { gain: 0.9, rate: 0.7 }); break; case 'KeyM': case 'Tab': this.toggleMap(); break; case 'KeyT': h.toggleChat(); break; case 'KeyF': if (this.callUntil) this.answer(); else this.shoot(); break; case 'KeyH': this.net.action({ a: 'hide' }); break; case 'KeyB': this.onBook(true); break; case 'KeyV': this.markAhead(); break; }
  }
  click(b: number) { if (this.result || this.cinematic || this.hud.mapOpen || this.reading) return; if (this.st.down === 2) this.net.action({ a: 'next', x: b === 2 ? -1 : 1 }); else if (b === 0) this.key('KeyL'); else if (b === 2) this.shoot(); else if (b === 1) this.markAhead(); }
  /** The camera flash: stops the anomaly for a moment, if it is in front of you and close. */
  private shoot() {
    const s = this.st, c = this.s.engine.camera; if (s.down || s.hidden >= 0 || s.frozen || this.net.status !== 'online' || this.now - this.shotAt < 1.5 || (this.snap?.friend.flashCd ?? 0) > 0) return; this.net.action({ a: 'flash' }); this.shotAt = this.now; this.shutter();
    // the phone focuses on whatever stands nearest to the middle of the picture. The server decides afterwards whether that counts
    let best = 9; this.focus = null; for (const a of [...this.things, ...this.elrichs()]) { if (!a.visible) continue; const x = a.pos.x - c.position.x, z = a.pos.z - c.position.z, d = Math.hypot(x, z), q = Math.atan2(x, z) - this.input.yaw, k = Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) + d * 0.004, r = this.things.has(a) ? k : k + 1; /* somebody who looks like Elrich only if nothing else is there */ if (d < PHOTO.range + 3 && k < PHOTO.view + 0.12 && r < best) { best = r; this.focus = a; } }
    const f = this.focus as Actor | null, d = f ? f.pos.distanceTo(c.position) : 0, fov = f ? Math.max(9, Math.min(62, 2 * Math.atan(1.75 / d) * 180 / Math.PI)) : 55, p = this.me.pos; let at: THREE.Vector3 | null = null;
    if (f) { /* a badly aimed picture has it off to one side */ const q = Math.atan2(f.pos.x - c.position.x, f.pos.z - c.position.z), off = Math.atan2(Math.sin(this.input.yaw - q), Math.cos(this.input.yaw - q)), y = q + Math.max(-0.2, Math.min(0.2, off * 0.6)) * fov * Math.PI / 180; at = new THREE.Vector3(c.position.x + Math.sin(y) * d, f.pos.y + 1.12, c.position.z + Math.cos(y) * d); }
    this.flashing = 2; this.taken = { pic: this.s.engine.photo(at, fov, this.me.av.root), area: this.s.world.areaName(p.x, p.z), clock: this.late12() };
  }
  /** The click, the light and the white in your eyes. */
  private shutter() { this.burst = 1; this.s.audio.play('camera', { gain: 0.9 }); this.hud.white(0.85); }
  private late12() { return `12:${String(Math.min(59, Math.floor(this.now / 60))).padStart(2, '0')} AM`; }
  /** The server says the last photo shows something: into the book with it. */
  private async keep(e: Extract<GameEvent, { k: 'photo' }>) {
    const t = this.taken; this.taken = null; if (!t) return; const pic = await new Promise<Blob | null>(r => void t.pic.then(c => c.toBlob(r, 'image/jpeg', 0.88))); if (!pic) return; const p: Photo = { at: Date.now(), of: e.of, d: e.d, hunt: e.hunt, parts: e.parts, area: t.area, clock: t.clock, pic };
    void album.add(p).then(ok => { if (!ok && !this.dead) this.hud.toast('PHOTO NOT SAVED', 'This browser keeps it only until you close the game.', 'bad'); }); if (this.dead) return; this.hud.print(p, total(e.parts)); this.s.audio.play(e.tasks.length ? 'spotted' : 'notify', { gain: 0.45 });
  }
  private answer() { if (this.callUntil) this.net.action({ a: 'answer' }); }
  /** Marks the wall or road under the crosshair. */
  private markAhead() { const p = this.me.pos, y = this.input.yaw, R = 60, k = this.s.world.raycast(p.x, 1.6, p.z, p.x + Math.sin(y) * R, 1.4, p.z + Math.cos(y) * R); this.net.action({ a: 'mark', x: p.x + Math.sin(y) * R * k, z: p.z + Math.cos(y) * R * k }); }
  toggleMap(v?: boolean) { this.hud.toggleMap(v); if (this.hud.mapOpen) this.input.unlock(); else if (this.input.enabled) this.input.lock(); }

  // ---------- frame ----------
  private tick() {
    const cine = this.cinematic; let b = cine || this.hud.mapOpen || this.reading ? 0 : this.input.sample(); if (this.st.frozen) b = 0; b = this.early.add(b); const up = !this.st.ground, vy = this.st.vy; const c: InputCmd = { seq: ++seq, b, yaw: this.input.yaw }; this.lastB = b; this.prev.set(this.st.x, this.st.y, this.st.z); this.sim(c); this.early.done(up, !this.st.ground, b); if (up && this.st.ground) this.dipV -= Math.min(1.5, Math.max(0, -vy - 1) * 0.5); this.pending.push(c); if (this.pending.length > 90) this.pending.shift(); this.net.input([c]);
  }
  private localAnim(): number { const s = this.st, sv = this.snap?.self.anim ?? 0; if (s.down) return ANIM.down; if (s.bike >= 0) return s.back ? ANIM.pillion : ANIM.bike; if (HOLD.has(sv)) return sv; if (s.hidden >= 0) return ANIM.hide; if (s.frozen) return ANIM.folded; if (s.ride > 0) return ANIM.ride; if (!s.ground) return ANIM.jump; const v = Math.hypot(s.vx, s.vz); if (this.lastB & BTN.crouch) return v > 0.4 ? ANIM.crouchWalk : ANIM.crouchIdle; return v < 0.4 ? ANIM.idle : s.tired ? ANIM.tired : v < 2.3 ? ANIM.walk : v < 5.4 ? ANIM.jog : ANIM.sprint; }

  update(dt: number) {
    if (this.dead) return; const s = this.s, w = s.world; if (!Number.isNaN(this.off)) this.now = Math.max(this.now, performance.now() / 1000 + this.off); else this.now += dt; if (this.now - (this.snap?.t ?? this.now) > 2 && !this.result) this.now = (this.snap?.t ?? 0) + 2; // freeze gracefully when offline
    const biking = this.st.bike >= 0 && !this.result; if (biking) { if (this.swing > 0) { this.swing -= dt; const d = this.st.yaw - this.input.yaw; this.input.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 11); } const b = this.lastB, side = this.st.back ? 0 : (b & BTN.left ? 1 : 0) - (b & BTN.right ? 1 : 0); this.input.yaw += side * dt * 1.75; }
    if (!this.result && !this.guest) { this.acc += Math.min(dt, 0.25); while (this.acc >= DT) { this.acc -= DT; this.tick(); } }
    this.delay += (Math.max(0.13, Math.min(0.36, 0.08 + this.late)) - this.delay) * Math.min(1, dt * 1.5); const k = this.acc / DT, st = this.st, fp = !this.cinematic && !this.result; this.me.av.first(fp); this.err.multiplyScalar(Math.exp(-dt * 11)); let x = this.prev.x + (st.x - this.prev.x) * k + this.err.x, y = this.prev.y + (st.y - this.prev.y) * k + this.err.y, z = this.prev.z + (st.z - this.prev.z) * k + this.err.z; const hs = st.hidden >= 0 ? w.hides[st.hidden] : null;
    // behind somebody on a motorbike: exactly where that person is drawn, and the view turns with the bike
    const seen = this.now - this.delay, newest = this.snap?.t ?? 0, front = st.back && !this.result ? this.actors.get(this.bikes.list[st.bike]?.by ?? '') : undefined; front?.sample(seen, dt, newest); const host = this.me.host = front?.visible ? front : null; if (host) { x = host.pos.x; y = host.pos.y; z = host.pos.z; if (!Number.isNaN(this.turned) && this.swing <= 0) this.input.yaw += Math.atan2(Math.sin(host.yaw - this.turned), Math.cos(host.yaw - this.turned)); this.turned = host.yaw; } else this.turned = NaN;
    this.me.torch = !this.result && (this.snap?.torch ?? true) && !st.down; this.me.aim = this.cinematic || this.result ? null : { yaw: this.input.yaw, pitch: this.input.pitch + 0.03 };
    const body = fp && st.ride <= 0 && !biking; if (body) this.me.yaw = this.input.yaw; if (this.guest) this.me.pos.set(x, y, z); else if (!this.result) this.me.place(x, y, z, body ? this.input.yaw : host ? host.yaw : st.yaw, this.localAnim(), Math.hypot(st.vx, st.vz), dt, !hs && !(fp && st.down));
    for (const a of this.actors.values()) if (a !== this.me && a !== front && !a.on) a.sample(seen, dt, newest); for (const a of this.actors.values()) if (a !== this.me && a.on) a.sample(seen, dt, newest, this.actors.get(a.on));
    this.burstFx.update(dt); this.lost.update(this.now, s.engine.camera.position, s.city.sight); this.kick = Math.max(0, this.kick - dt * 2.2); this.dread(dt); let cx = x, cz = z;
    if (this.result) this.ending(dt); else if (this.cinematic) this.opening(dt); else if (!this.began && !this.guest) { this.began = true; this.hud.wake(); this.follow(dt, x, y, z, hs); } else if (st.down === 2 && this.lunge > 1) { if (!this.began) { this.began = true; this.hud.wake(); } const p = this.spectate(dt); cx = p.x; cz = p.z; } else this.follow(dt, x, y, z, hs);
    if (this.warm > 0 && --this.warm >= 0) { /* drawn far below the street for the first pictures, so that nothing has to be prepared when it really appears */ if (!this.warm) { this.mask.root.visible = false; for (const a of this.things) a.av.root.visible = false; } else for (const r of [this.mask.root, ...[...this.things].map(a => a.av.root)]) { r.visible = true; r.position.set(x, -60, z); } } else if (this.mask.root.visible) { if (!this.cinematic && !this.result && this.lunge > 1 && this.now > this.glimpseUntil) this.mask.root.visible = false; this.mask.update(dt); }
    s.update(this.now, dt, this.result || (this.cinematic && !this.bed) ? s.engine.camera.position.x : cx, this.result || this.cinematic ? s.engine.camera.position.z : cz, 1); this.torches(); for (const a of this.actors.values()) if (a !== this.me) a.cull(); this.bikes.update(id => this.actors.get(id), s.engine.camera.position, s.city.sight); this.crash(dt); s.amps.inside = st.ride > 0 && !this.result; this.hud.slow(!this.result && !this.cinematic && this.now - (this.snap?.t ?? this.now) > 0.8); this.voices(); this.faces(); this.mood(dt); this.drawHud(dt);
  }
  /** The first picture through the player's own eyes has been drawn. */ private began = false;
  /** Riding into something is loud, and running into a wall can be felt. */
  private crash(dt: number) { const foot = this.st.bike < 0 && this.st.ride <= 0 && !this.st.down && this.st.hidden < 0 && !this.st.frozen, v = this.st.bike >= 0 || foot ? Math.hypot(this.st.vx, this.st.vz) : 0; if (foot && !this.cinematic && this.pace - v > 3.4 && this.lastB & (BTN.fwd | BTN.back | BTN.left | BTN.right)) { this.kick = Math.max(this.kick, 0.16); this.dipV -= 0.5; this.s.audio.play('thump', { gain: 0.3, rate: 1.35 }); this.s.audio.play('grit' + (Math.random() * 6 | 0), { gain: 0.35, rate: 0.7 }); this.pace = v; } if (this.st.bike >= 0 && this.pace - v > 4 && !(this.lastB & BTN.back)) { this.kick = Math.max(this.kick, 0.7); this.s.audio.play('thump', { gain: 0.9 }); this.s.audio.play('stone', { gain: 0.5, rate: 0.7 }); this.pace = v; } this.pace += (v - this.pace) * Math.min(1, dt * 9); }
  /** What fear does to the picture, the street lights and the torches. */
  private dread(dt: number) {
    const e = this.s.engine, g = e.grade.uniforms, want = this.result || this.cinematic || this.st.down === 2 && !this.guest ? 0 : (this.snap?.friend.fear ?? 0) * (this.guest ? 0.7 : 1); this.fear += (want - this.fear) * Math.min(1, dt * (want > this.fear ? 2.5 : 1.2)); this.jolt = Math.max(0, this.jolt - dt * 1.3); this.burst = Math.max(0, this.burst - dt * 5); const f = this.fear, P = this.snap?.friend.phase ?? 1, n = Math.sin(this.now * 23) * Math.sin(this.now * 37.7) * Math.sin(this.now * 7.3 + 1), out = this.darkUntil > this.now && !this.result;
    /* one thing more in every phase, and each grows as it comes closer. First: blood */ const gore = want || f > 0.02 ? ease(0.08, 0.95, f) * (0.3 + 0.14 * P) : 0; g.uBlood.value += (Math.max(this.st.down === 1 && !this.result ? 0.75 : 0, gore) - g.uBlood.value) * Math.min(1, dt * 3);
    /* third: lights fail */ e.shaky = P > 2 && f > 0.3 && n > 0.62 - f * 0.55 ? 0.25 + 0.5 * Math.random() : 1; const p = out ? (this.darkUntil - this.now < 1.2 && n > 0 ? 0.7 : 0) : P > 4 && f > 0.6 ? 0 : P > 2 && f > 0.25 && Math.sin(this.now * 17) * Math.sin(this.now * 5.1) > 0.75 - f ? 0.12 : 1; e.power += (p - e.power) * Math.min(1, dt * 26);
    g.uFear.value += (Math.min(1, /* second: the colours go. Fourth: the picture tears */ ease(0.2, 1, f) * [0, 0, 0.4, 0.5, 0.75, 1][P] + this.jolt * 0.9 + (this.st.down === 1 ? 0.35 : 0)) - g.uFear.value) * Math.min(1, dt * 12); this.s.amps.hush = Math.max(f, out ? 0.5 : 0);
  }
  private mine() { const v = this.voice; return { on: prefs.mic !== 'off' && !v.hushed && !TROUBLE[v.state], live: v.talking, level: v.level, does: prefs.mic === 'open' ? v.hushed ? 'Unmute' : 'Mute' : 'Talk' }; }
  private unheard = 0; private told = 0;
  /** What the microphone next to a name shows. */
  private micOf(id: string, d = 0) { const v = this.voice, m = id === this.m.you, f = m ? undefined : this.folk.find(q => q.id === id); if (!m && !f) return undefined; const reach = (this.m.settings.reach ?? 0) * (this.rain ? REACH_RAIN : 1); return { on: m ? v.live : !!f!.mic && !v.muted.has(id), loud: m ? v.talking ? v.level : 0 : v.loud(id), far: !m && reach > 0 && !(d < reach) }; }
  /** Where everybody's voice comes from. In the opening and after the end nobody is anywhere. Spectators talk to the players over the phone, and are right beside each other and beside whoever was taken. */
  private voices() {
    const c = this.s.engine.camera.position, v = this.voice; this.s.audio.duck(v.anybody); if (this.cinematic || this.result) return v.here();
    for (const p of this.m.players) { if (p.bot || p.id === ELRICH || p.id === this.m.you) continue; const a = this.actors.get(p.id)!; if (!a.visible) v.place(p.id, this.st.down === 2 ? undefined : null); else { const d = a.pos.distanceTo(c); v.place(p.id, { x: a.pos.x, y: a.pos.y + 1.6, z: a.pos.z }, d, this.m.settings.reach ?? 0, this.rain, () => !!this.s.audio.behind?.(a.pos.x, a.pos.y + 1.6, a.pos.z)); } }
    for (const w of this.crowd) if (w.id !== this.m.you) v.place(w.id, this.st.down === 2 ? undefined : null);
    // talking to nobody: everybody is out of range
    this.unheard = v.talking && v.alone && !this.st.down ? this.unheard + 1 : 0; if (this.unheard === 45 && this.now > this.told) { this.told = this.now + 90; this.hud.toast('NOBODY CAN HEAR YOU', words(`Your friends are out of voice range, which is ${this.m.settings.reach} metres. Walk closer, or press T to write.`), 'dad'); }
  }
  /** People look at whoever stands closest, move their lips when they say something, and show what is going on. */
  private faces() { const L = [...this.actors.values()].filter(a => a.visible && !this.things.has(a)), E = new Set(this.elrichs()); for (const a of L) { const f = a.av.face; let d = 9, n: Actor | null = null; for (const b of L) if (b !== a) { const q = a.pos.distanceTo(b.pos); if (q < d) { d = q; n = b; } } f.target = n ? n.av.gaze : null; f.talking = !!a.bubble || this.voice.speaking(a.id); f.mood = a.anim === ANIM.down ? null : this.result ? (this.result.winner === 'friends' ? 'calm' : null) : E.has(a) || this.fear > 0.3 ? 'fear' : null; } for (const a of this.things) (a.av as Ghost | Lady | Still).rage = a.rage ? 1 : 0; }
  private torches() {
    const e = this.s.engine; if (this.result) { const c = e.camera; c.getWorldDirection(V); e.shaky = 1; e.torch(0, TP.copy(c.position).setY(c.position.y + 0.5), V, this.result.winner === 'friends' ? 0.55 : 0.4, false); return; }
    if (this.cinematic && !this.bed && this.warm <= 0 && this.mask.root.visible) { const c = e.camera; e.torch(0, TP.copy(c.position), V.copy(this.mask.root.position).setY(1.5).sub(c.position).normalize(), 0.7, false); return; }
    if (!this.cinematic && this.lunge < 1) { const c = e.camera; c.getWorldDirection(V); e.shaky = Math.random() < 0.3 ? 0.2 : 1; e.torch(0, TP.copy(c.position).addScaledVector(V, -0.3).setY(c.position.y - 0.35), V.setY(V.y + 0.25).normalize(), /* they are pale, the anomaly is black */ this.grin === this.mask ? 0.4 : this.grin instanceof Lady ? 0.075 : 0.045, false); return; }
    /* a torch that fell lies there and shines along the ground */ const fell = (i: number, x: number, z: number, yaw: number) => e.torch(i, TP.set(x + Math.cos(yaw) * 0.45, 0.24, z - Math.sin(yaw) * 0.45), V.set(Math.sin(yaw), 0.16, Math.cos(yaw)).normalize(), 0.34); if (this.st.down === 1) fell(0, this.lying.x, this.lying.z, this.lying.yaw);
    let i = 1; /* the nearest friends first: weak computers light only one other torch */ const eye = e.camera.position; for (const a of [...this.actors.values()].sort((p, q) => p.pos.distanceToSquared(eye) - q.pos.distanceToSquared(eye))) if (a.lit) { if (a === this.me && !this.cinematic) a.shine(e, 1 + this.burst * 14); else a.cast(e, a === this.me ? 0 : i++); } else if (a === this.me && this.burst > 0.05 && !this.cinematic && !this.flashing) { /* the flash works without the torch */ const c = e.camera; c.getWorldDirection(V); e.torch(0, TP.copy(c.position).setY(c.position.y - 0.12), V, this.burst * 3, false); } else if (a !== this.me && a.visible && a.torch && a.anim === ANIM.down) fell(i++, a.pos.x, a.pos.z, a.yaw);
    // the picture itself is metered: whatever is in focus gets the right amount of light, near or far
    if (this.flashing && --this.flashing) { const c = e.camera, f = this.focus, d = f ? f.pos.distanceTo(c.position) : 8; if (f) V.copy(f.pos).setY(f.pos.y + 1.1).sub(c.position).normalize(); else c.getWorldDirection(V); e.shaky = 1; e.torch(0, TP.copy(c.position).setY(c.position.y + 0.1), V, Math.max(0.05, Math.min(4, /* it is black, everybody else is pale */ (!f || f === this.ghost ? 1.5 : 0.6) * (d / 7) ** 1.15)), false); }
    /* flames light the street around them */ const b = this.burstFx; if (b.glow > 0 && i < 4) e.torch(3, TP.copy(b.at).setY(b.at.y + 3.4), V.set(0.02, -1, 0), b.glow * (0.32 + 0.2 * Math.random()), false);
  }
  /** Through the player's own eyes. */
  private follow(dt: number, x: number, y: number, z: number, hs: { ox: number; oz: number } | null) {
    this.leaveBed(); const c = this.s.engine.camera, { yaw, pitch: p } = this.input, st = this.st, ride = st.ride > 0, bike = st.bike >= 0, flat = st.down > 0 && this.lunge > 0.8, v = ride || bike || hs || !st.ground ? 0 : Math.hypot(st.vx, st.vz); this.hud.cinema(false); this.lunge += dt; this.fallen = flat ? this.fallen + dt : 0;
    const ty = y + (hs ? 1 : flat ? 0.38 : ride ? 1.3 : bike ? (st.back ? 1.72 : 1.52) : this.lastB & BTN.crouch ? 1.02 : 1.64) - (prefs.shake && st.ground && !hs && !flat ? 0.09 * sunk(x, z) : 0); this.lookAt.y += (ty - this.lookAt.y) * Math.min(1, dt * (flat ? 7 : st.down ? 0 : 14)); if (Math.abs(this.lookAt.y - ty) > 2) this.lookAt.y = ty;
    /* knees: a stiff spring that swings back once */ { const q = Math.min(dt, 0.033); this.dipV += (-this.dip * 210 - this.dipV * 21) * q; this.dip = Math.max(-0.22, this.dip + this.dipV * q); }
    this.strode += v * dt; this.lean += (0.1 + Math.min(0.12, v * 0.018) - this.lean) * Math.min(1, dt * 6); const f = hs || ride || bike || st.down ? 0 : this.lean, bob = prefs.shake ? (flat ? Math.min(0.05, v * 0.08) : Math.min(0.03, v * 0.006)) : 0, /* the eyes sink after each footfall and sway over the foot that carries the weight */ ph = flat ? this.strode * 0.334 : this.me.av.motion.phase, side = -Math.cos((ph - 0.3) * 6.283) * bob * 0.7, sn = Math.sin(yaw), cs = Math.cos(yaw), back = ride ? 0.7 : bike ? (st.back ? 0.56 : 0.12) : 0, bx = hs ? hs.ox : x - Math.sin(this.me.yaw) * back, bz = hs ? hs.oz : z - Math.cos(this.me.yaw) * back;
    c.position.set(bx + sn * f - cs * side, this.lookAt.y + (prefs.shake && !hs && !flat ? this.dip : 0) - Math.cos((ph - 0.12) * 12.566) * bob, bz + cs * f + sn * side); const P = this.snap?.friend.phase ?? 1, shake = this.kick + (P > 3 ? ease(0.45, 1, this.fear) * (P > 4 ? 0.5 : 0.25) : 0); if (shake > 0 && prefs.shake) { c.position.x += Math.sin(this.now * 61) * shake * 0.05; c.position.y += Math.sin(this.now * 47) * shake * 0.05; }
    V.set(c.position.x + sn * Math.cos(p), c.position.y - Math.sin(p), c.position.z + cs * Math.cos(p)); c.lookAt(V); this.roll += ((flat ? 0.42 : !prefs.shake ? 0 : bike ? -this.me.lean * 0.5 : v > 0 ? (st.vx * cs - st.vz * sn) * 0.0032 : 0) - this.roll) * Math.min(1, dt * 6); if (Math.abs(this.roll) > 0.003) c.rotateZ(this.roll); if (st.back) this.me.av.eye.copy(c.position).sub(this.me.av.root.position); else this.me.av.eye.set(c.position.x - x, c.position.y - y, c.position.z - z); this.me.av.grip(dt, ph * 6.283, bob);
    if (this.lunge < 1) this.leap(c, sn, cs, p, dt);
    const run = Math.hypot(this.st.vx, this.st.vz) > 5; this.fov += (prefs.fov + (run ? (bike ? 12 : 7) : 0) - this.fov) * Math.min(1, dt * 6); if (Math.abs(c.fov - this.fov) > 0.05) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
  /** Its face, right in front of yours. */
  private leap(c: THREE.PerspectiveCamera, sn: number, cs: number, p: number, dt: number) { const g = this.grin, t = this.lunge, d = 0.46 + 1.5 * Math.max(0, 1 - t / 0.16) ** 2, r = g.root; g.rage = 1; r.visible = t < 0.82; g.play(ANIM.idle, 0, 0); r.position.set(c.position.x + sn * d * Math.cos(p), c.position.y - Math.sin(p) * d, c.position.z + cs * d * Math.cos(p)); r.rotation.y = this.input.yaw + Math.PI; r.updateMatrixWorld(true); V.copy(g.gaze).sub(TP.copy(r.position)); /* eyes level with yours whatever its neck is doing */ if (V.length() < 4) r.position.y -= Math.max(1.4, Math.min(2.3, g.brow.y * r.scale.y * (g === this.mask ? 1.033 : 0.985))); if (g !== this.mask) g.update(dt); }
  /** Taken, or only watching: over the shoulder of somebody who is still out there. A click goes to the next one. */
  private spectate(dt: number) {
    this.leaveBed(); this.roll = 0; this.hud.cinema(false); this.mask.root.visible = false; const a = this.seen(), c = this.s.engine.camera; this.steer(a, dt); const p = a?.pos ?? this.me.pos, yaw = this.input.yaw, D = 3, X = p.x - Math.sin(yaw) * D, Z = p.z - Math.cos(yaw) * D, k = Math.max(0.2, this.s.world.raycast(p.x, p.y + 1.7, p.z, X, p.y + 2, Z) - 0.1);
    V.set(p.x + (X - p.x) * k, p.y + 1.95, p.z + (Z - p.z) * k); if (this.eyeAt.distanceTo(V) > 12) this.eyeAt.copy(V); this.eyeAt.lerp(V, Math.min(1, dt * 9)); c.position.copy(this.eyeAt); c.lookAt(p.x + Math.sin(yaw) * 2, p.y + 1.5 - Math.sin(this.input.pitch) * 2, p.z + Math.cos(yaw) * 2); this.fov = prefs.fov; if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); } return p;
  }
  /** Looks where the player they watch is looking: at once after changing to somebody else, slowly after the mouse or the thumb has been still for a while. */
  private steer(a: Actor | null, dt: number) { const I = this.input; if (!a) return; if (this.held !== a.id) { this.held = a.id; I.yaw = this.left = a.yaw; I.pitch = 0.03; this.calm = 0; return; } this.calm = Math.abs(I.yaw - this.left) > 1e-4 ? 0 : this.calm + dt; if (this.calm > 2.5) { const d = a.yaw - I.yaw; I.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 1.6 * Math.min(1, this.calm - 2.5)); } this.left = I.yaw; }
  private held = ''; private left = 0; private calm = 0;
  /** The server says whom this person watches. */
  private seen() { const a = this.actors.get(this.eye); return a?.visible ? a : null; }
  private say(i: number, t: string, secs: number) { if (this.cue < i) { this.cue = i; this.hud.caption(t, secs); } }
  /** Opening scenes: the phone, the station he left, the road, and somebody standing on it. */
  private opening(dt: number) {
    const c = this.s.engine.camera, p = this.me.pos; let t = this.now; this.hud.cinema(true); c.fov = 48;
    if (this.bed && t < this.bedLen) { this.bed.update(t, this.bedLen, dt); c.position.set(p.x, 260, p.z); c.lookAt(p.x, 0, p.z + 1); this.say(0, '12:00 AM. You are fast asleep.', 3); if (t > this.bedLen * 0.6) this.say(1, '18 missed calls from Elrich’s dad.', 3); return; }
    this.leaveBed(); t -= this.bedLen;
    if (t < 6) { c.position.set(30 - t * 0.7, 2.2 + t * 0.12, 13 - t * 0.6); c.lookAt(6, 4.6, 1); this.say(2, 'Virar station. Elrich got off the last train and started walking. He never arrived.', 5); }
    else if (t < 13) { const q = (t - 6) / 7; c.position.set(75 + q * 16, 3.4 + q, -2 + q * 2.4); c.lookAt(140, 2.2, 0); this.say(3, 'He does not pick up his phone. His dad shares a location, but it is always out of date.', 6); if (t > 9.4 && t < 12.2) { if (!this.mask.root.visible && this.warm <= 0) { this.show(103, -2.6, -Math.PI / 2); this.s.audio.play('sting', { gain: 0.25, rate: 0.55 }); } this.darkUntil = t > 11.6 ? this.now + 0.7 : 0; } else if (this.warm <= 0) this.mask.root.visible = false; }
    else { this.mask.root.visible = this.warm > 0; const k = Math.min(1, (t - 13) / 8.5), B = BUS_STAND; c.position.set(B.x - 3.6 + k * 2.4, 1.9 - k * 0.3, B.z + 11.6 - k * 1.6); c.lookAt(B.x + 0.6 - k * 0.6, 1.35, B.z + 1); if (t < 16.6) this.say(4, 'People here say you should not answer when something calls your name on this road.', 3.6); else if (this.guest) this.say(5, 'You are only watching tonight. Your friends can hear you. It cannot.', 5); else this.say(5, `You are the ${ROLES[this.role].tag}. ${ROLES[this.role].ability}`, 5); }
    c.updateProjectionMatrix();
  }
  private leaveBed() { if (!this.bed) return; this.s.engine.show(null); this.bed.dispose(); this.bed = null; }
  private ending(dt: number) {
    this.leaveBed(); this.hud.black(0); this.endT += dt; const r = this.result!, c = this.s.engine.camera, d = this.s.world.dests[this.m.dest], t = this.endT, f = this.s.world.buildings[d.building].front === 0 ? 1 : -1, e = this.actors.get(ELRICH)!, w = this.s.world, g = this.mask, up = this.m.players.filter(p => r.alive.includes(p.id)).map(p => this.actors.get(p.id)!); c.fov = 45; for (const a of this.actors.values()) if (a !== e && !up.includes(a)) a.hide();
    if (r.winner === 'friends') {
      e.place(d.doorX, 0, d.doorZ + f * 0.7, f > 0 ? Math.PI : 0, t < 1.8 ? ANIM.interact : ANIM.idle, 0, dt); up.forEach((a, i) => { const s = i % 2 ? 1 : -1, x = d.doorX + s * (0.95 + (i >> 1) * 0.85), z = d.doorZ + f * (1.5 + (i >> 1) * 0.5); a.place(x, 0, z, t > 3 && i === 0 ? (f > 0 ? 0 : Math.PI) : f > 0 ? Math.PI : 0, i === 1 ? ANIM.folded : ANIM.idle, 0, dt); });
      const q = Math.min(1, t / 7); c.position.set(d.doorX - 3 + q * 3.8, 3 - q * 1.3, d.doorZ + f * (11 - q * 4.6)); c.lookAt(d.doorX, 1.4, d.doorZ);
      // one more than there should be
      if (t > 3.1) { if (!g.root.visible) { this.show(d.doorX + 2.7, d.doorZ + f * 1.1, f > 0 ? 0 : Math.PI); this.s.audio.play('sting', { gain: 0.3, rate: 0.5 }); this.jolt = 0.5; } g.root.position.y = 0; }
    } else {
      e.hide(); if (Number.isNaN(this.open)) { /* the side with the most room for the camera */ let b = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = Math.min(...[0, 0.35, 0.7, 1.05].map(o => w.raycast(r.at.x, 1.4, r.at.z, r.at.x + Math.sin(a + o) * 5, 1.9, r.at.z + Math.cos(a + o) * 5))); if (q > b) { b = q; this.open = a; } } } const G = this.open + t * 0.15, R = 4.6, k = w.raycast(r.at.x, 1.4, r.at.z, r.at.x + Math.sin(G) * R, 2, r.at.z + Math.cos(G) * R); if (r.winner === 'anomaly') { if (!g.root.visible) { this.show(r.at.x, r.at.z, G); g.rage = 0.4; } g.root.rotation.y = G; } else up.forEach((a, i) => a.place(r.at.x + Math.sin(i * 2) * 0.9, 0, r.at.z + Math.cos(i * 2) * 0.9, i * 2 + Math.PI, ANIM.idle, 0, dt));
      const near = Math.max(1.5, R * k - 0.4 - Math.min(1.4, t * 0.22)); c.position.set(r.at.x + Math.sin(G) * near, 1.75, r.at.z + Math.cos(G) * near); c.lookAt(r.at.x, 1.6, r.at.z);
    }
    c.updateProjectionMatrix(); if (t > 5 && !this.gone) { this.gone = true; this.onFinale(); }
  }
  /** Breath, heartbeat, the drone under everything, danger vignette and the ringing phone. */
  private beds: { breath: Loop; drone: Loop; noise: Loop } | null = null; private riding = false; /** Something is close: the slow music plays. */ private near = false; private nextSwell = 0; private nextBell = 0;
  private mood(dt: number) {
    const a = this.s.audio, g = this.s.engine.grade.uniforms, sn = this.snap, f = this.fear, hunted = !!sn?.friend.hunted && (!this.st.down || this.guest), on = !this.result; this.beds ??= { breath: a.loop('breath', false), drone: a.loop('drone', false), noise: a.loop('static', false) };
    this.beds.breath.set(0, 0, 0, !on || this.st.ride > 0 || this.st.bike >= 0 || this.st.down === 2 ? 0 : Math.max(clamp((45 - this.st.stamina) / 35) * 0.4, f * 0.32, this.st.down ? 0.4 : 0), 1 + f * 0.25); this.beds.drone.set(0, 0, 0, this.bed ? 0.05 : on ? 0.2 + f * 0.5 : 0.3, 1 + f * 0.12); this.beds.noise.set(0, 0, 0, on ? ease(0.45, 1, f) * 0.35 : 0);
    const ride = this.st.ride > 0 || this.st.bike >= 0; if (ride !== this.riding) { this.riding = ride; a.play('door', { gain: 0.35 }); if (ride) a.play('start', { gain: 0.35, rate: 1.15 }); } if (!on) { g.uDanger.value *= Math.exp(-dt * 3); return; }
    g.uDanger.value += ((this.st.down === 1 ? 1 : hunted ? 0.15 + 0.14 * (sn?.friend.phase ?? 1) : 0) - g.uDanger.value) * Math.min(1, dt * 4); this.near = !this.cinematic && (this.st.down !== 2 || this.guest) && f > (this.near ? 0.12 : 0.24); /* the song stays low, so that crickets, steps and breathing can be heard over it */ a.music(hunted ? 'chase' : this.near ? 'dread' : 'song', hunted || this.near ? 0.7 : 0.55); if (this.near && !hunted && f > 0.42 && this.now > this.nextSwell) { this.nextSwell = this.now + 45; a.play('swell', { gain: 0.5 }); } if (this.now > this.nextBell && !this.cinematic) { if (this.nextBell && f < 0.12) a.play('bell', { gain: 0.16, rate: 0.85 + Math.random() * 0.25 }); this.nextBell = this.now + 45 + Math.random() * 55; } const beat = this.st.down === 1 ? 0.6 : f; if (beat > 0.2 && !this.cinematic) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1.2 - beat * 0.7; a.play('heart', { gain: 0.25 + beat * 0.7 }); } }
    if (this.callUntil) { this.ringT -= dt; if (this.ringT <= 0) { this.ringT = 4.2; a.play('ring', { gain: 0.45 }); } if (this.now > this.callUntil + 1) { this.callUntil = 0; this.hud.call(false); } }
  }

  // ---------- overlay ----------
  private project(x: number, y: number, z: number, edge: boolean) { const c = this.s.engine.camera, W = innerWidth, H = innerHeight; V.set(x, y, z).project(c); const behind = V.z > 1; let X = (V.x * 0.5 + 0.5) * W, Y = (-V.y * 0.5 + 0.5) * H; if (!edge) return behind || X < -40 || X > W + 40 || Y < 0 || Y > H + 40 ? null : { x: X, y: Y, edge: false }; if (behind) { X = W - X; Y = H; } const m = 70, out = behind || X < m || X > W - m || Y < 130 || Y > H - 210; return { x: Math.max(m, Math.min(W - m, X)), y: Math.max(130, Math.min(H - 210, Y)), edge: out }; }
  private goal(): Goal { const f = this.snap?.friend; if (this.snap?.escort) return { title: 'TAKE ELRICH HOME', stamp: 1000 + (f!.home < 15 ? 1 : 0), tip: this.guest ? 'He goes wherever his hand is held. If he is left alone, he runs off.' : f!.lead ? 'He follows you. Look back now and then, and keep the others close.' : 'Stay near him. If it comes, light it up with torch and flash.', text: f!.home < 15 ? 'EVERYBODY TO THE DOOR' : this.guest ? 'THEY FOUND HIM' : f!.lead ? 'HE FOLLOWS YOU' : 'STAY CLOSE TO HIM', num: String(f!.home), unit: 'METRES TO THE DOOR' }; return { title: 'LAST KNOWN LOCATION', tip: this.guest ? '' : this.loc ? this.loc.n > 3 ? '' : 'He has walked on since then. Go there, ask people and look for things he dropped.' : 'Dad sends the first place in a moment. Stay together until then.', text: this.loc ? this.loc.area.toUpperCase() : 'WAITING FOR DAD', num: this.loc ? String(Math.round(this.now - this.loc.at)) : '--', unit: 'SECONDS OLD', stamp: this.loc?.n ?? 0 }; }
  private drawHud(dt: number) {
    const sn = this.snap, L: Label[] = [], items: MapItem[] = [], p = this.st.down === 2 ? this.s.engine.camera.position : this.me.pos, dest = this.s.world.dests[this.m.dest], cine = this.cinematic || !!this.result, W = this.s.world, escort = !!sn?.escort; const add = (id: string, x: number, y: number, z: number, text: string, kind: string, sub?: string, bubble?: string, edge = false, talk = false) => { if (cine) return; const q = this.project(x, y, z, edge); if (q) L.push({ id, x: q.x, y: q.y, text, kind, sub, bubble, edge: q.edge, talk }); };
    for (const [id, m] of this.marks) if (m.until < this.now) this.marks.delete(id);
    items.push({ x: 4, z: 0, kind: 'station' }); for (const c of W.cctv) items.push({ x: c.x, z: c.z, kind: 'cctv' }); for (const a of W.autos) items.push({ ...a, kind: 'auto' }); for (const a of W.shrines) items.push({ x: a.x, z: a.z, kind: 'shrine' }); for (const b of this.bikes.list) if (b && !b.by) items.push({ x: b.x, z: b.z, kind: 'bike' }); items.push({ x: dest.doorX, z: dest.doorZ, kind: 'home', label: escort ? dest.name : 'Home (find Elrich first)' }); if (escort) add('home', dest.doorX, 3.4, dest.doorZ, 'HOME', 'home', Math.round(Math.hypot(dest.doorX - p.x, dest.doorZ - p.z)) + ' m', undefined, true);
    if ((this.guest ? this.m.players.find(q => q.id === this.eye)?.role : this.role) === 'tracker' && !escort) for (const t of this.trail) items.push({ x: t.x, z: t.z, kind: 'trail' });
    if (this.loc && !escort && (!this.st.down || this.guest)) { const l = this.loc, age = this.now - l.at; items.push({ x: l.x, z: l.z, kind: 'last', label: l.area, r: Math.max(18, Math.min(260, age * 1.4)), yaw: l.heading }); add('last', l.x, 2.6, l.z, 'LAST SEEN', 'last', `${Math.round(age)}s old · ${Math.round(Math.hypot(l.x - p.x, l.z - p.z))} m`, undefined, true); }
    for (const [id, m] of this.marks) { items.push({ x: m.x, z: m.z, kind: m.kind === 'cam' ? 'sus' : m.kind }); add(id, m.x, 2.2, m.z, m.kind === 'cam' ? 'SEEN ON CCTV' : m.kind === 'npc' ? 'UNKNOWN NUMBER SAYS' : m.kind === 'clue' ? 'HIS TRACKS' : 'SUSPICIOUS', m.kind, `${m.kind === 'sus' ? m.by + ' · ' : ''}${Math.round(Math.hypot(m.x - p.x, m.z - p.z))} m`, undefined, true); }
    const st = this.st, team = []; for (const q of this.m.players) { const a = this.actors.get(q.id)!, mine = a === this.me;
      if (q.id === ELRICH) { for (const b of this.elrichs()) if (b.visible) { items.push({ x: b.pos.x, z: b.pos.z, kind: 'elrich', yaw: b.yaw, color: '#d39a2d', label: q.name }); add(b.id, b.pos.x, b.pos.y + 2.05, b.pos.z, b.spotted ? q.name : '?', b.spotted ? 'elrich' : 'unknown', undefined, b.bubble); } continue; }
      if (mine) { if (this.st.down < 2) items.push({ x: p.x, z: p.z, kind: 'me', yaw: this.input.yaw }); team.push({ p: q, status: this.st.down === 2 ? 'taken' : this.st.down ? 'down' : this.voice.talking ? 'talking' : this.statusOf(this.localAnim()), dist: null, eye: false, bad: this.st.down, talk: this.voice.talking, mic: this.micOf(q.id) }); continue; }
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z), down = a.visible && a.anim === ANIM.down, talk = this.voice.speaking(q.id); team.push({ p: q, status: !a.visible ? 'missing' : down ? `down, ${a.down}s left` : talk ? 'talking' : this.statusOf(a.anim), dist: a.visible ? d : NaN, eye: st.down === 2 && q.id === this.eye, bad: !a.visible ? 2 : down ? 1 : 0, talk, mic: this.micOf(q.id, a.visible ? d : 0) }); if (!a.visible) continue;
      items.push({ x: a.pos.x, z: a.pos.z, kind: down ? 'down' : 'mate', yaw: a.yaw, color: MATE_COLOR[q.role!], label: q.name }); if (down) d > 3 && add(q.id, a.pos.x, a.pos.y + 0.9, a.pos.z, `HELP ${q.name.toUpperCase()}`, 'down', `${a.down}s · ${Math.round(d)} m`, a.bubble, true); else if ((d > 1 && d < 40) || a.bubble) add(q.id, a.pos.x, a.pos.y + 2.05, a.pos.z, q.name, 'mate', undefined, a.bubble, false, talk); }
    const f = sn?.friend, over = st.down === 2 && this.seen() ? this.name(this.eye) : '', crowd = this.crowd.map(w => ({ name: w.id === this.m.you ? 'You' : w.name, talk: w.id === this.m.you ? this.voice.talking : this.voice.speaking(w.id), mic: this.micOf(w.id) }));
    this.hud.shock(this.lunge < 0.85); this.hud.setLabels(L); this.hud.update({ stamina: st.stamina, tired: st.tired, crouch: this.input.crouch, level: f?.phase ?? PHASE.first[this.m.settings.level ?? 'normal'], noise: st.down ? 0 : f?.noise ?? 0, mic: this.mine(), wade: st.ride > 0 ? 0 : this.wet(), ...(st.bike >= 0 ? { fuel: Math.ceil(st.fuel / BIKE.tank * 100) } : {}), film: sn?.film, late: this.late12(), clock: sn?.clock ?? this.m.settings.minutes * 60, head: sn ? Math.max(0, HEAD_START - this.now) : HEAD_START, prompt: cine ? undefined : f?.gateBlocked ? 'The watchman shakes his head. Not without Elrich.' : f?.hideLeft ? `E  Come out   ${Math.ceil(f.hideLeft)}s` : sn?.prompt, hold: f?.hold ?? 0, what: f?.what, flashCd: f?.flashCd ?? 0, flashMax: FLASH.pause, goal: this.goal(), crowd, over: this.guest && !cine ? over : '', down: !cine && st.down && !this.guest && this.lunge > 0.9 ? { taken: st.down === 2, left: f?.left ?? 0, max: DOWN.bleed[0], help: f?.help ?? 0, over } : null, team, me: { x: p.x, z: p.z, yaw: this.input.yaw }, items }, dt);
    const ask = forPad(f?.hideLeft ? 'E  Come out' : sn?.prompt); this.pad.update({ on: !cine && !this.result && !this.hud.mapOpen && !this.reading, mode: this.guest ? 'watch' : st.down === 2 ? 'taken' : st.down ? 'down' : st.bike >= 0 ? 'ride' : 'walk', use: ask.use, hide: ask.hide, hold: f?.hold, cd: (f?.flashCd ?? 0) / FLASH.pause, torch: !!sn?.torch, crouch: this.input.crouch, mic: this.mine() });
    const g = this.s.engine; this.hud.debug(prefs.debug ? `${(1000 / g.frameMs).toFixed(0)} fps  ${g.frameMs.toFixed(1)} ms  ${g.quality}\ncalls ${g.renderer.info.render.calls}  tris ${(g.renderer.info.render.triangles / 1000).toFixed(0)}k\nrtt ${this.net.rtt.toFixed(0)} ms  unacked ${this.pending.length}  corr ${(this.corr * 100).toFixed(1)} cm\npos ${p.x.toFixed(1)}, ${p.z.toFixed(1)}  ${W.areaName(p.x, p.z)}\nt ${this.now.toFixed(1)}  snaps ${this.snapCount}` : '');
  }
  private statusOf(a: number) { return a === ANIM.search ? 'searching' : a === ANIM.bike || a === ANIM.pillion ? 'riding' : a === ANIM.hide ? 'hiding' : a === ANIM.sprint ? 'running' : a === ANIM.idle || a === ANIM.folded ? 'standing' : a === ANIM.tired ? 'exhausted' : 'moving'; }
  dispose() { this.dead = true; for (const b of Object.values(this.beds ?? {})) b.stop(); this.leaveBed(); for (const a of this.actors.values()) a.dispose(); this.mask.dispose(); this.bikes.dispose(); this.lost.dispose(); this.burstFx.mesh.removeFromParent(); this.burstFx.mesh.geometry.dispose(); this.burstFx.mesh.material.dispose(); this.pad.dispose(); this.hud.dispose(); const e = this.s.engine, g = e.grade.uniforms; g.uDanger.value = g.uFear.value = g.uBlood.value = 0; e.power = e.shaky = 1; this.s.amps.hush = 0; this.s.audio.duck(false); this.voice.here(); e.camera.up.set(0, 1, 0); this.s.audio.hush(); }
}
