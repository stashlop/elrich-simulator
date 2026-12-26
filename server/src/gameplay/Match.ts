import { ANIM, BANK, BTN, CATCH_COOLDOWN, CATCH_RANGE, CCTV, CLONE, FRIEND_RIDE, SWAP, DARK_RANGE, DELAYS, DISPLAY_KM, DT, ELRICH_CHAT, GATE_RADIUS, HEAD_START, HIDE_MAX, LOCATION_INTERVAL, QUICK_CHAT, RECONNECT_GRACE, SEARCH_TIME, SEARCH_TIME_EXPERT, SNAPSHOT_EVERY, VIEW_RANGE, WORLD_SEED, type RoleId } from '../../../shared/constants';
import type { EntityState, GameEvent, InputCmd, LobbyPlayer, LocationSnapshot, MatchResult, MatchStart, MatchStats, RoomSettings, SelfState, Snapshot } from '../../../shared/types';
import { REPLAY_STEP, TWIN } from '../../../shared/types';
import { stepPlayer } from '../../../shared/physics';
import { gatePush } from '../../../shared/rules';
import { World, type Dest } from '../../../shared/world';
import { NavGrid } from '../../../shared/nav';
import { Ambient } from '../../../shared/ambient';
import { angDiff, clamp } from '../../../shared/rng';
import { LocationTracker } from '../location/LocationTracker';
import { EventDirector } from './EventDirector';
import { botThink, newBrain, type BotBrain } from './bots';

// The map is identical for every match, so share it across rooms.
let shared: { world: World; nav: NavGrid; ambient: Ambient; fields: Map<number, Float32Array> } | null = null;
export function sharedWorld() { if (!shared) { const world = new World(); const nav = new NavGrid(world); shared = { world, nav, ambient: new Ambient(world), fields: new Map(world.dests.map(d => [d.id, nav.field(d.doorX, d.doorZ)])) }; } return shared; }

export interface MPlayer {
  id: string; name: string; role: RoleId; bot: boolean; connected: boolean; gone: number; st: SelfState; inputs: InputCmd[]; ack: number; credit: number; idle: number; b: number; camYaw: number;
  hold: { anim: number; until: number }; slowUntil: number; slow: number; catchCd: number; chaiCd: number; searching: { spot: number; p: number } | null; seesUntil: number; near: boolean; missed: boolean; bubble: { text: string; until: number } | null; chatCd: number; markCd: number; brain?: BotBrain; gate: boolean; torch: boolean; rideCd: number; camCd: number; far: number; searches: number; whiffs: number; spots: number; path: number[];
}
/** Elrich's clone. It moves by the same rules as a player and is noticed, recognised and grabbed in the same way. */
interface Decoy { p: MPlayer; born: number; until: number; alert: number; lastSeen: number; spottedUntil: number; guise: number; guiseUntil: number; sees: Map<string, number>; field: Float32Array; run: boolean; stuck: number; side: number; lx: number; lz: number; think: number }
type Send = (id: string, ev: 'snap' | 'ev' | 'result' | 'start', data: unknown) => void;

export class Match {
  readonly world: World; readonly nav: NavGrid; readonly ambient: Ambient; readonly dest: Dest; readonly field: Float32Array;
  players: MPlayer[]; elrich: MPlayer; friends: MPlayer[];
  t = 0; private ticks = 0; over = false;
  health = 100; cash = 50; alert = 0; lastSeen = -99; spottedUntil = -99; private lastSpotCount = -99; private fainted = 0;
  hideUntil = 0; private hideExit = { x: 0, z: 0 }; private spotCd = new Map<number, number>(); throwCd = 0; offerUntil = 0;
  readonly tracker: LocationTracker; nextLoc = HEAD_START + 8; private call: { until: number; to: string } | null = null; locations: LocationSnapshot[] = [];
  dog: { x: number; z: number; yaw: number; until: number; bitten: boolean } | null = null;
  private D0: number; private walked = 0; private minDist: number; private hitCd = 0;
  readonly stats: MatchStats = { time: 0, distanceKm: 0, locationUpdates: 0, wrongTurns: 0, hides: 0, sightings: 0, misses: 0, searches: 0, whiffs: 0, events: 0 };
  bank: { x: number; z: number } | null = null; private banks = BANK.uses; private bankAt = HEAD_START; phoneUntil = 0; guise = 0; guiseUntil = 0; private fixes: MatchResult['fixes'] = []; private spotLog: MatchResult['spots'] = [];
  decoy: Decoy | null = null; private clones = CLONE.uses; private cloneCd = 0; private fakeUntil = -99; /** Which of the two ids Elrich himself is using. */ private twin = false; private fooled = 0;
  /** Where a bot last recognised somebody as Elrich. The bots tell each other, as friends on a call would. */ lead: { x: number; z: number; vx: number; vz: number; t: number } | null = null;
  readonly director: EventDirector; result: MatchResult | null = null;

  constructor(lobby: LobbyPlayer[], readonly settings: RoomSettings, private send: Send, private onEnd: (r: MatchResult) => void) {
    const s = sharedWorld(); this.world = s.world; this.nav = s.nav; this.ambient = s.ambient;
    this.dest = this.world.dests[clamp(settings.destination | 0, 0, this.world.dests.length - 1)];
    if (!s.fields.has(this.dest.id)) s.fields.set(this.dest.id, this.nav.field(this.dest.doorX, this.dest.doorZ)); this.field = s.fields.get(this.dest.id)!;
    let fi = 0;
    this.players = lobby.map(p => { const sp = p.role === 'elrich' ? this.world.spawns.elrich : this.world.spawns.friends[fi++]; const y = p.role === 'elrich' ? 0.9 : 0;
      return { id: p.id, name: p.name, role: p.role!, bot: p.bot, connected: true, gone: 0, inputs: [], ack: 0, credit: 5, idle: 0, b: 0, camYaw: 0, hold: { anim: -1, until: 0 }, slowUntil: 0, slow: 1, catchCd: 0, chaiCd: 0, searching: null, seesUntil: -1, near: false, missed: false, bubble: null, chatCd: 0, markCd: 0, gate: false, rideCd: 0, camCd: 0, far: 0, searches: 0, whiffs: 0, spots: 0, path: [], torch: settings.time === 'night', brain: p.bot ? newBrain(settings.level) : undefined,
        st: { x: sp.x, y, z: sp.z, vx: 0, vy: 0, vz: 0, yaw: p.role === 'elrich' ? Math.PI : sp.yaw, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: p.role !== 'elrich', hidden: -1, ride: 0, anim: 0 } }; });
    this.elrich = this.players.find(p => p.role === 'elrich')!; this.friends = this.players.filter(p => p !== this.elrich);
    this.D0 = this.nav.distAt(this.field, this.elrich.st.x, this.elrich.st.z); this.minDist = this.D0;
    this.tracker = new LocationTracker(DELAYS[settings.difficulty], (x, z) => this.world.areaName(x, z));
    this.director = new EventDirector(this); this.lobby = lobby;
    for (const p of this.players) this.sendStart(p.id);
  }
  private lobby: LobbyPlayer[];
  sendStart(id: string) { const p = this.get(id)!; const m: MatchStart = { seed: WORLD_SEED, dest: this.dest.id, settings: this.settings, players: this.lobby, you: id, role: p.role, delay: this.tracker.delay, elapsed: this.t }; this.send(id, 'start', m); if (p.role !== 'elrich') for (const l of this.locations) this.ev(p, { k: 'location', loc: p.role === 'tracker' ? { ...l, ...this.tracker.clues(l) } : l }); }

  get night() { return this.settings.time === 'night'; }
  get(id: string) { return this.players.find(p => p.id === id); }
  ev(p: MPlayer, e: GameEvent) { if (!p.bot) this.send(p.id, 'ev', e); }
  toFriends(e: GameEvent) { for (const f of this.friends) this.ev(f, e); }
  toAll(e: GameEvent) { for (const p of this.players) this.ev(p, e); }

  // ---------- input ----------
  input(id: string, cmds: InputCmd[]) {
    const p = this.get(id); if (!p || !Array.isArray(cmds)) return;
    for (const c of cmds.slice(0, 12)) { if (!Number.isSafeInteger(c?.seq) || !Number.isFinite(c.yaw) || !Number.isInteger(c.b)) continue; const last = p.inputs.length ? p.inputs[p.inputs.length - 1].seq : p.ack; if (c.seq > last && (last === 0 || c.seq < last + 600)) p.inputs.push({ seq: c.seq, b: c.b & 511, yaw: c.yaw }); }
    if (p.inputs.length > 30) p.inputs.splice(0, p.inputs.length - 30);
  }
  /** After a reconnect the first input sets the new starting number: a reloaded tab counts from zero, a resumed one continues. */
  setConnected(id: string, on: boolean) { const p = this.get(id); if (!p) return; p.connected = on; p.gone = 0; if (on) { p.inputs = []; p.ack = 0; } p.b = 0; }
  private drive(p: MPlayer) {
    p.credit = Math.min(10, p.credit + 1); // a client can never move faster than real time
    if (p.bot) { const c = botThink(this, p, p.brain!); this.step(p, c.b, c.yaw); return; }
    // after a hiccup, or when this server runs slow, skip ahead: otherwise everything this player does would stay late for the rest of the match
    if (p.credit < 2 && p.inputs.length > 10) { const cut = p.inputs.splice(0, p.inputs.length - 4); p.inputs[0].b |= cut.reduce((a, c) => a | c.b, 0) & (BTN.interact | BTN.jump); }
    let n = 0; while (p.inputs.length && p.credit >= 1 && n < (p.inputs.length > 6 ? 3 : 2)) { const c = p.inputs.shift()!; p.credit--; n++; p.ack = c.seq; this.step(p, c.b, c.yaw); }
    if (n) p.idle = 0; else if (++p.idle > 8) this.step(p, 0, p.camYaw);
  }
  private step(p: MPlayer, b: number, yaw: number) {
    const pressed = b & ~p.b; p.b = b; p.camYaw = yaw;
    if (pressed & BTN.interact) this.interact(p);
    const x = p.st.x, z = p.st.z; if (this.over) b = 0;
    stepPlayer(p.st, b, yaw, DT, this.world, p.role);
    if (p !== this.elrich) p.gate = gatePush(p.st, this.dest, this.gateOpen);
    else { const d = Math.hypot(p.st.x - x, p.st.z - z); if (d < 1 && p.st.hidden < 0) this.walked += d; }
    p.far += Math.min(1, Math.hypot(p.st.x - x, p.st.z - z));
  }
  get gateOpen() { return this.t < Math.max(this.spottedUntil, this.fakeUntil) + 8; } // a chased clone opens it too, or the gate would give it away

  // ---------- interactions ----------
  nearHide(p: MPlayer) { let best = -1, d = 2.1; for (const h of this.world.hides) { if (Math.abs(h.ox - p.st.x) > 3) continue; const q = Math.min(Math.hypot(h.ox - p.st.x, h.oz - p.st.z), Math.hypot(h.x - p.st.x, h.z - p.st.z) - 0.4); if (q < d) { d = q; best = h.id; } } return best; }
  private nearStall(p: MPlayer) { return this.world.stalls.find(s => Math.abs(s.x - p.st.x) < 2.6 && Math.abs(s.z - p.st.z) < 2.6 && Math.hypot(s.x - p.st.x, s.z - p.st.z) < 2.4); }
  private nearAuto(p: MPlayer) { return this.world.autos.find(s => Math.hypot(s.x - p.st.x, s.z - p.st.z) < 3.4); }
  private atDoor(p: MPlayer) { return Math.hypot(p.st.x - this.dest.doorX, p.st.z - this.dest.doorZ) < 2.4; }
  private interact(p: MPlayer) {
    if (this.over || p.st.frozen) return;
    if (p === this.elrich) {
      if (p.st.hidden >= 0) return this.unhide();
      if (this.atDoor(p)) { this.toAll({ k: 'sfx', s: 'doorbell' }); return this.finish('elrich', 'Elrich rang the bell. Aai opened the door.'); }
      if (this.atBank(p)) { this.bank = null; this.banks--; this.bankAt = this.t + BANK.pause; this.phoneUntil = this.t + BANK.secs; this.act(p, ANIM.phone, 1.2); return this.ev(p, { k: 'toast', title: 'PHONE AT 3%', text: `A borrowed power bank! For ${BANK.secs} seconds your map shows where your friends are.`, tone: 'good' }); }
      const h = this.nearHide(p); if (h >= 0 && p.st.ground) return this.hide(h);
      const s = this.nearStall(p); if (s && p.chaiCd < this.t) { if (this.cash < 10) return this.ev(p, { k: 'toast', text: 'No money left. The vendor is unimpressed.', tone: 'funny' }); this.cash -= 10; p.chaiCd = this.t + 20; p.st.stamina = 100; p.st.tired = false; this.health = Math.min(100, this.health + 20); this.act(p, ANIM.interact, 0.9); return this.ev(p, { k: 'toast', title: SNACK[s.kind], text: 'Stamina restored. ₹10 gone.', tone: 'good' }); }
      if (this.nearAuto(p) && p.st.ride <= 0) return this.takeRide(50, 7);
    } else { const s = this.nearStall(p); if (s && p.chaiCd < this.t && this.nearHide(p) < 0) { p.chaiCd = this.t + 60; p.st.stamina = 100; p.st.tired = false; this.act(p, ANIM.interact, 0.9); this.ev(p, { k: 'toast', title: SNACK[s.kind], text: 'Search operation paused for snacks. Stamina restored.', tone: 'good' }); return; }
      if (this.nearHide(p) >= 0) return; if (this.nearAuto(p) && p.st.ride <= 0) { if (p.rideCd > this.t) return this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: `"Arre, just now I dropped you." Try again in ${Math.ceil(p.rideCd - this.t)} seconds.`, tone: 'funny' }); p.rideCd = this.t + FRIEND_RIDE.pause; p.st.ride = FRIEND_RIDE.secs; this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: '"Police case hai kya? Baitho, jaldi!" You move fast, but you cannot grab from inside.', tone: 'good' }); return this.ev(p, { k: 'sfx', s: 'auto' }); }
      const c = this.nearCam(p); if (c && p.camCd < this.t) this.watch(p, c); }
  }
  private atBank(p: MPlayer) { return !!this.bank && Math.hypot(this.bank.x - p.st.x, this.bank.z - p.st.z) < 2.6; }
  private nearCam(p: MPlayer) { return this.world.cctv.find(c => Math.hypot(c.x - p.st.x, c.z - p.st.z) < 3); }
  /** The recording reaches the police booth as late as everything else: nothing newer than the match's location delay. */
  private watch(p: MPlayer, c: { id: number; x: number; z: number }) {
    p.camCd = this.t + CCTV.pause; this.act(p, ANIM.phone, 1.4); const area = this.world.areaName(c.x, c.z), hit = this.tracker.passed(this.t, c.x, c.z, CCTV.range);
    if (!hit) return this.toFriends({ k: 'toast', title: 'CCTV, ' + area.toUpperCase(), text: `${p.name} checked the camera. Nobody like Elrich, and the recording is ${this.tracker.delay} seconds behind.`, tone: 'info' });
    this.toFriends({ k: 'toast', title: 'CCTV, ' + area.toUpperCase(), text: `Elrich passed here ${Math.round(this.t - hit.at)} seconds ago${hit.dx > 3 ? ', walking towards Agashi' : hit.dx < -3 ? ', walking back to the station' : ''}. Found by ${p.name}.`, tone: 'good' }); this.toFriends({ k: 'mark', id: 'cam-' + c.id, by: 'CCTV', x: c.x, z: c.z, kind: 'cam', ttl: 60 });
  }
  private canSwap() { const e = this.elrich; if (this.guiseUntil > this.t || this.cash < SWAP.cost || e.st.hidden >= 0 || e.st.ride > 0) return false; const o = { x: 0, z: 0, yaw: 0 }; return !!this.nearStall(e) || this.ambient.people(this.night).some(n => { this.ambient.npcAt(n, this.t, o); return Math.abs(o.x - e.st.x) < 3 && Math.hypot(o.x - e.st.x, o.z - e.st.z) < 3; }); }
  private swap() {
    const e = this.elrich; if (this.t < this.spottedUntil) return this.ev(e, { k: 'toast', text: 'They are watching you. Lose them first.', tone: 'bad' }); if (!this.canSwap()) return this.ev(e, { k: 'toast', text: this.cash < SWAP.cost ? `Nobody swaps shirts for less than ₹${SWAP.cost}.` : 'Stand next to somebody, or at a stall, to swap shirts.', tone: 'info' });
    this.cash -= SWAP.cost; this.guise = 1 + Math.floor(Math.random() * 9000); this.guiseUntil = this.t + SWAP.secs; this.act(e, ANIM.interact, 0.9); this.ev(e, { k: 'toast', title: 'SHIRT SWAPPED', text: `₹${SWAP.cost} and your shirt for his. For ${SWAP.secs} seconds they are far less likely to recognise you.`, tone: 'good' });
  }
  canClone() { const s = this.elrich.st; return !this.decoy && this.clones > 0 && this.cloneCd <= this.t && this.t >= HEAD_START && s.hidden < 0 && s.ride <= 0 && !s.frozen; }
  private clone() {
    const e = this.elrich, s = e.st, no = (text: string) => this.ev(e, { k: 'toast', text, tone: 'info' });
    if (!this.canClone()) return no(this.t < HEAD_START ? 'Save it. Your friends are still at the bus stand.' : this.decoy ? 'One clone at a time.' : !this.clones ? 'No clones left.' : this.cloneCd > this.t ? `Your next clone is ready in ${Math.ceil(this.cloneCd - this.t)} seconds.` : 'Not from in here.');
    const field = this.flee(s.x, s.z, e.camYaw); if (!field) return no('No room for two of you here. Move to a street.');
    this.clones--; this.twin = Math.random() < 0.5; const p: MPlayer = { ...e, id: e.id + TWIN, st: { ...s }, inputs: [], hold: { anim: -1, until: 0 }, brain: undefined, path: [] };
    this.decoy = { p, born: this.t, until: this.t + CLONE.secs, alert: this.alert, lastSeen: this.lastSeen, spottedUntil: this.spottedUntil, guise: this.guise, guiseUntil: this.guiseUntil, sees: new Map(this.friends.map(f => [f.id, f.seesUntil])), field, run: true, stuck: 0, side: Math.random() < 0.5 ? 1 : -1, lx: s.x, lz: s.z, think: this.t + 1 };
    this.ev(e, { k: 'toast', title: 'TWO ELRICHS', text: `Your clone runs the way you were looking for ${CLONE.secs} seconds. You go the other way.`, tone: 'good' }); this.ev(e, { k: 'poof', x: s.x, y: s.y, z: s.z });
  }
  /** A way to somewhere 50 to 130 m off, far from the friends and, if a direction is given, roughly over there. */
  private flee(x: number, z: number, yaw?: number): Float32Array | null {
    const D = this.nav.field(x, z, 150); let best = -1e9, to: { x: number; z: number } | null = null;
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 80, tx = x + Math.sin(a) * r, tz = z + Math.cos(a) * r, d = this.nav.distAt(D, tx, tz); if (d > 150 || d < 35) continue; const q = Math.min(110, ...this.friends.map(f => Math.hypot(f.st.x - tx, f.st.z - tz))) - Math.max(0, d - r * 1.4) + (yaw === undefined ? 0 : Math.cos(angDiff(a, yaw)) * 90); if (q > best) { best = q; to = { x: tx, z: tz }; } }
    return to && this.nav.field(to.x, to.z, 175);
  }
  private runDecoy() {
    const d = this.decoy; if (!d) return; if (this.t >= d.until) return this.vanish(); const { p } = d, s = p.st, e = this.elrich; p.torch = e.torch; p.bubble = e.bubble; if (d.guiseUntil < this.t) d.guise = 0; // whatever he switches or says, both show it; each loses the borrowed shirt on its own when recognised
    const moved = Math.hypot(s.x - d.lx, s.z - d.lz); d.stuck = moved < 0.03 ? d.stuck + 1 : Math.max(0, d.stuck - 2); d.lx = s.x; d.lz = s.z; if (d.think < this.t && (d.stuck > 40 || this.nav.distAt(d.field, s.x, s.z) < 5)) { d.think = this.t + 2; d.stuck = 0; d.field = this.flee(s.x, s.z) ?? d.field; }
    const near = Math.min(...this.friends.map(f => Math.hypot(f.st.x - s.x, f.st.z - s.z))); d.run = s.stamina > (d.run ? 3 : 40) && (near < 40 || this.t < d.born + 4); const w = this.nav.steer(d.field, s.x, s.z); let yaw = Math.atan2(w.x - s.x, w.z - s.z), b: number = BTN.fwd | (d.run ? BTN.sprint : 0); if (d.stuck > 12) { yaw += d.side * 1.3; if (d.stuck % 24 === 13) { b |= BTN.jump; d.side *= -1; } }
    s.speedMul = 1; p.b = b; p.camYaw = yaw; stepPlayer(s, b, yaw, DT, this.world, 'elrich');
  }
  private vanish(by?: MPlayer) {
    const d = this.decoy; if (!d) return; this.decoy = null; if (this.lead && Math.hypot(this.lead.x - d.p.st.x, this.lead.z - d.p.st.z) < 12) this.lead = null; this.cloneCd = this.t + CLONE.pause; const s = d.p.st, e = this.elrich;
    for (const q of this.players) if (q === e || (d.sees.get(q.id) ?? -1) > this.t) { this.ev(q, { k: 'poof', x: s.x, y: s.y, z: s.z }); if (!by && q !== e) this.ev(q, { k: 'toast', title: 'HE VANISHED!', text: 'That was only a clone. The real one is somewhere else.', tone: 'funny' }); }
    if (by) { this.fooled++; this.toFriends({ k: 'toast', title: 'IT WAS A CLONE!', text: `${by.name} grabbed thin air. The real Elrich is still out there.`, tone: 'funny' }); }
    this.ev(e, { k: 'toast', title: by ? 'THEY GRABBED YOUR CLONE' : undefined, text: by ? `${by.name} is holding nothing. Keep going!` : 'Your clone is gone.', tone: by ? 'good' : 'info' });
  }
  /** True while this friend has any Elrich in view, real or not. */
  watching(f: MPlayer) { return f.seesUntil > this.t || (this.decoy?.sees.get(f.id) ?? -1) > this.t; }
  /** Whom a practice bot chases: the nearest Elrich it has recognised, real or not. */
  quarry(f: MPlayer): SelfState | null { const c: SelfState[] = [], d = this.decoy; if (f.seesUntil > this.t && (this.alert > 70 || this.spottedUntil > this.t)) c.push(this.elrich.st); if (d && (d.sees.get(f.id) ?? -1) > this.t && (d.alert > 70 || d.spottedUntil > this.t)) c.push(d.p.st); return c.length ? c.reduce((a, b) => Math.hypot(b.x - f.st.x, b.z - f.st.z) < Math.hypot(a.x - f.st.x, a.z - f.st.z) ? b : a) : null; }
  private placeBank() { const e = this.elrich.st, all = this.world.stalls.filter(s => s.x > 90), ahead = all.filter(s => s.x > e.x + 90 && s.x < e.x + 380 && Math.abs(s.z) < 100), s = pick(ahead.length ? ahead : all); this.bank = { x: s.x, z: s.z }; this.ev(this.elrich, { k: 'toast', title: 'POWER BANK', text: `A stall on ${this.world.areaName(s.x, s.z)} rents out a power bank. It is on your map.`, tone: 'info' }); }
  takeRide(cost: number, secs: number) { const p = this.elrich; if (this.cash < cost) return this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: `"₹${cost}. Fixed rate." You have ₹${this.cash}.`, tone: 'funny' }); this.cash -= cost; this.offerUntil = 0; p.st.ride = secs; this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: '"Baitho! Only till the next corner, haan."', tone: 'good' }); this.ev(p, { k: 'sfx', s: 'auto' }); }
  act(p: MPlayer, anim: number, secs: number) { p.hold = { anim, until: this.t + secs }; }
  private hide(id: number) {
    if ((this.spotCd.get(id) || 0) > this.t) return this.ev(this.elrich, { k: 'toast', text: 'You just used this spot. Find another one.', tone: 'bad' });
    if (this.friends.some(f => f.seesUntil > this.t && Math.hypot(f.st.x - this.elrich.st.x, f.st.z - this.elrich.st.z) < 9)) return this.ev(this.elrich, { k: 'toast', text: 'They are looking right at you!', tone: 'bad' });
    const h = this.world.hides[id], s = this.elrich.st; s.hidden = id; this.hideExit = { x: h.ox, z: h.oz }; s.x = h.x; s.z = h.z; s.y = 0; s.vx = s.vz = 0; s.ride = 0; this.hideUntil = this.t + HIDE_MAX; this.stats.hides++;
    if (h.shop) { const c = this.cash >= 10; if (c) this.cash -= 10; this.ev(this.elrich, { k: 'toast', title: 'SHOPKEEPER', text: c ? '"Kuch lena hai?" You buy a ₹10 biscuit to look normal.' : '"No money, no hiding. Okay fine, 45 seconds."', tone: 'funny' }); } else this.ev(this.elrich, { k: 'toast', text: `Hiding ${h.label}. Press E to come out.`, tone: 'info' });
  }
  unhide() { const s = this.elrich.st; if (s.hidden < 0) return; this.spotCd.set(s.hidden, this.t + 60); s.hidden = -1; s.x = this.hideExit.x; s.z = this.hideExit.z; }

  action(id: string, a: { a: string; x?: number; z?: number }) {
    const p = this.get(id); if (!p || this.over || p.st.frozen || !a) return;
    if (a.a === 'torch') { if (this.night) p.torch = !p.torch; return; }
    if (a.a === 'swap' && p === this.elrich) return this.swap();
    if (a.a === 'clone' && p === this.elrich) return this.clone();
    if (a.a === 'catch' && p !== this.elrich) return this.tryCatch(p);
    if (a.a === 'throw' && p === this.elrich) return this.throwStone();
    if (a.a === 'answer' && this.call && p !== this.elrich) return this.answerCall(p);
    if (a.a === 'acceptRide' && p === this.elrich && p.st.hidden < 0 && this.offerUntil > this.t) return this.takeRide(Math.min(50, Math.max(20, this.cash)), 9);
    if (a.a === 'mark' && p !== this.elrich && p.markCd < this.t) { p.markCd = this.t + 1.5; const x = Number.isFinite(a.x) ? clamp(a.x!, -50, 1260) : p.st.x, z = Number.isFinite(a.z) ? clamp(a.z!, -160, 160) : p.st.z; this.toFriends({ k: 'mark', id: 'sus-' + p.id, by: p.name, x, z, kind: 'sus', ttl: 45 }); this.toFriends({ k: 'toast', text: `${p.name} marked ${this.world.areaName(x, z)} as suspicious.`, tone: 'info' }); }
  }
  tryCatch(p: MPlayer) {
    if (p.catchCd > this.t || p.st.ride > 0) return; p.catchCd = this.t + CATCH_COOLDOWN; this.act(p, ANIM.grab, 0.7);
    // evaluated on server-owned positions only: how far away a body is, or Infinity if it cannot be grabbed
    const reach = (e: SelfState) => { const dx = e.x - p.st.x, dz = e.z - p.st.z, d = Math.hypot(dx, dz); return e.hidden < 0 && d < CATCH_RANGE && Math.abs(e.y - p.st.y) < 1.3 && (d < 0.9 || Math.abs(angDiff(Math.atan2(dx, dz), p.camYaw)) < 1.5) && this.world.raycast(p.st.x, p.st.y + 1.2, p.st.z, e.x, e.y + 0.9, e.z) >= 1 ? d : Infinity; };
    const e = this.elrich.st, real = reach(e), fake = this.decoy ? reach(this.decoy.p.st) : Infinity;
    if (fake < real) { this.stats.whiffs++; p.whiffs++; p.slowUntil = this.t + 1.2; p.slow = 0.5; return this.vanish(p); }
    if (real < Infinity) { this.act(this.elrich, ANIM.caught, 99); return this.finish('friends', `${p.name} grabbed Elrich near ${this.world.areaName(e.x, e.z)}.`, p.name); }
    this.stats.whiffs++; p.whiffs++; p.slowUntil = this.t + 0.9; p.slow = 0.6; const o = { x: 0, z: 0, yaw: 0 };
    if (this.ambient.people(this.night).some(n => { this.ambient.npcAt(n, this.t, o); return Math.hypot(o.x - p.st.x, o.z - p.st.z) < 1.8; })) this.ev(p, { k: 'toast', text: pick(['"Kya kar raha hai?!" That was not Elrich. Sorry, uncle.', 'You have caught a random aunty. She is not happy.', 'Wrong guy. Apologise and run.']), tone: 'funny' });
  }
  private throwStone() {
    if (this.throwCd > this.t || this.elrich.st.hidden >= 0) return; this.throwCd = this.t + 20; const s = this.elrich.st, yaw = this.elrich.camYaw, R = 26, k = Math.max(0.1, this.world.raycast(s.x, 3.4, s.z, s.x + Math.sin(yaw) * R, 1.5, s.z + Math.cos(yaw) * R, false) - 0.04), x = s.x + Math.sin(yaw) * R * k, z = s.z + Math.cos(yaw) * R * k;
    this.act(this.elrich, ANIM.throw, 0.8); this.ev(this.elrich, { k: 'fx', f: 'throw', x: s.x, z: s.z, tx: x, tz: z });
    for (const f of this.friends) if (Math.hypot(f.st.x - x, f.st.z - z) < 75) { this.ev(f, { k: 'mark', id: 'noise', by: '?', x: Math.round(x), z: Math.round(z), kind: 'noise', ttl: 14 }); this.ev(f, { k: 'sfx', s: 'stone', x, z }); this.ev(f, { k: 'toast', text: 'You heard something clatter nearby...', tone: 'info' }); }
  }
  chat(id: string, i: number) { const p = this.get(id); if (!p || p.chatCd > this.t || !Number.isInteger(i)) return; const text = (p === this.elrich ? ELRICH_CHAT : QUICK_CHAT)[i]; if (!text) return; p.chatCd = this.t + 1.2; p.bubble = { text, until: this.t + 4 }; for (const q of p === this.elrich ? [p] : this.friends) this.ev(q, { k: 'chat', from: p.name, text }); }

  // ---------- dad & location ----------
  dadCalls() { const c = this.friends.filter(f => f.connected); if (!c.length) return; const p = pick(c); this.call = { until: this.t + 9, to: p.id }; this.ev(p, { k: 'call', ms: 9000 }); for (const f of this.friends) if (f !== p) this.ev(f, { k: 'toast', title: 'DAD CALLING', text: `Elrich's dad is calling ${p.name}...`, tone: 'dad' }); if (p.bot) this.call.until = this.t + 2.5; }
  private answerCall(p: MPlayer) { if (this.call!.to !== p.id) return; this.call = null; this.ev(p, { k: 'callEnd' }); this.shareLocation(); }
  shareLocation(extra = 0) {
    const loc = this.tracker.share(this.t, extra); if (!loc) return; this.stats.locationUpdates++; this.fixes.push({ t: Math.round(this.t), x: loc.x, z: loc.z }); this.locations.push(loc); if (this.locations.length > 12) this.locations.shift(); this.nextLoc = this.t + LOCATION_INTERVAL;
    for (const f of this.friends) this.ev(f, { k: 'location', loc: f.role === 'tracker' ? { ...loc, ...this.tracker.clues(loc) } : loc });
    const age = Math.round(this.t - loc.at), first = this.stats.locationUpdates === 1;
    this.toFriends({ k: 'toast', title: first ? 'LOCATION RECEIVED FROM DAD' : pick(['LOCATION UPDATED. GOOD LUCK FINDING HIM.', 'DAD IS TRYING HIS BEST.', 'ELRICH MAY HAVE MOVED.']), text: `${loc.area}. This location is ${age} seconds old.`, tone: 'dad' });
  }

  // ---------- simulation ----------
  tick() {
    if (this.over) return; this.t += DT; this.ticks++; const e = this.elrich;
    if (this.t >= HEAD_START && this.friends[0]?.st.frozen) { for (const f of this.friends) f.st.frozen = false; this.toAll({ k: 'phase', p: 'go' }); }
    for (const p of this.players) {
      let m = p.slowUntil > this.t ? p.slow : 1; if (p !== e && this.director.jamUntil > this.t && this.world.onRoad(p.st.x, p.st.z)) m *= 0.72; p.st.speedMul = m;
      if (!p.connected) { p.gone += DT; if (p.gone < 0.1) p.inputs = []; continue; } this.drive(p); if (this.over) return;
    }
    e.st.frozen = this.fainted > this.t; if (e.st.hidden >= 0 && this.hideUntil < this.t) { this.unhide(); this.ev(e, { k: 'toast', text: 'You cannot stay here forever. Keep moving.', tone: 'bad' }); }
    this.runDecoy(); this.vehicles(); this.search(); this.perceive(); this.chaseDog();
    this.tracker.record(this.t, e.st.hidden >= 0 ? this.hideExit.x : e.st.x, e.st.hidden >= 0 ? this.hideExit.z : e.st.z, e.st.yaw);
    if (this.ticks % (REPLAY_STEP * 30) === 1) this.log(); if (!this.bank && this.banks > 0 && this.t >= this.bankAt && this.t > HEAD_START) this.placeBank(); if (this.guise && this.guiseUntil < this.t) { this.guise = 0; this.ev(e, { k: 'toast', text: 'You are back in your own shirt.', tone: 'info' }); }
    if (this.ticks % 15 === 0) { const d = this.dist(); if (d < this.minDist) this.minDist = d; else if (d > this.minDist + 32) { this.stats.wrongTurns++; this.minDist = d; } }
    if (this.call && this.call.until < this.t) { const p = this.get(this.call.to); this.call = null; if (p) this.ev(p, { k: 'callEnd' }); this.shareLocation(); }
    if (!this.call && this.t >= this.nextLoc) { if (this.stats.locationUpdates % 3 === 0) { this.nextLoc = this.t + LOCATION_INTERVAL; this.dadCalls(); } else this.shareLocation(); }
    this.director.tick();
    if (this.clock <= 0) return this.finish('friends', 'The sun is coming up. Dad drove out and found Elrich himself.');
    if (e.gone > RECONNECT_GRACE) return this.finish('none', 'Elrich disconnected. His phone really is dead.');
    if (this.friends.every(f => f.gone > RECONNECT_GRACE)) return this.finish('elrich', 'The entire search team went home.');
    if (this.ticks % SNAPSHOT_EVERY === 0) this.broadcast();
  }
  private log() { for (const p of this.players) { const h = p === this.elrich && p.st.hidden >= 0 ? this.hideExit : p.st; p.path.push(Math.round(h.x), Math.round(h.z)); } }
  get clock() { return this.settings.minutes * 60 - Math.max(0, this.t - HEAD_START); }
  dist() { const s = this.elrich.st; const p = s.hidden >= 0 ? this.hideExit : s; return this.nav.distAt(this.field, p.x, p.z); }

  private vehicles() {
    if (this.hitCd > this.t) return; const e = this.elrich.st; if (e.hidden >= 0 || e.ride > 0) return;
    for (const v of this.ambient.vehiclesNear(this.t, e.x, e.z, 8, this.night)) if (v.v > 2) { const along = Math.abs((v.x - e.x) * Math.sin(v.yaw) + (v.z - e.z) * Math.cos(v.yaw)), side = Math.abs((v.x - e.x) * Math.cos(v.yaw) - (v.z - e.z) * Math.sin(v.yaw)); if (along < 2 && side < 1.1 && e.y < 1.2) { this.hitCd = this.t + 2.5; this.hurt(14); e.vy = 3.5; e.ground = false; e.vx = Math.sin(v.yaw) * 7; e.vz = Math.cos(v.yaw) * 7; this.act(this.elrich, ANIM.stumble, 0.9); this.ev(this.elrich, { k: 'toast', text: '"Dekh ke chal!" Watch the traffic.', tone: 'bad' }); this.ev(this.elrich, { k: 'sfx', s: 'horn' }); break; } }
  }
  hurt(n: number) { this.health -= n; if (this.health <= 0) { this.health = 45; this.fainted = this.t + 4; this.act(this.elrich, ANIM.sitting, 4); this.ev(this.elrich, { k: 'toast', text: 'You need a moment to sit down.', tone: 'bad' }); } }
  private search() {
    for (const f of this.friends) {
      if (!(f.b & BTN.interact) || f.st.frozen || !f.connected) { f.searching = null; continue; }
      const h = this.nearHide(f); if (h < 0 || Math.hypot(f.st.vx, f.st.vz) > 1.2) { f.searching = null; continue; }
      if (!f.searching || f.searching.spot !== h) f.searching = { spot: h, p: 0 }; if (f.searching.p < 0) continue;
      f.searching.p += DT / (f.role === 'expert' ? SEARCH_TIME_EXPERT : SEARCH_TIME); this.act(f, ANIM.search, 0.3);
      if (f.searching.p >= 1) { this.stats.searches++; f.searches++; f.searching.p = -1; const spot = this.world.hides[h];
        if (this.elrich.st.hidden === h) { this.unhide(); this.act(this.elrich, ANIM.caught, 99); return this.finish('friends', `${f.name} found Elrich ${spot.label}.`, f.name); }
        this.ev(f, { k: 'toast', text: spot.shop ? pick(['Only the shopkeeper. He wants to sell you a charger.', 'No Elrich. You were offered a discount.']) : pick(['Nothing here except one confused cat.', 'Empty. Somebody was eating chips here.', 'No Elrich. Only garbage.']), tone: 'funny' }); }
    }
  }
  /** Server-side sight test. Its result decides whether a friend's client is sent Elrich's model at all. */
  private perceive() {
    if (this.ticks % 3) return; const e = this.elrich.st, dt = DT * 3, { gain, seer } = this.noticed(this.elrich, this.guise > 0, f => { f.seesUntil = this.t + 0.35; });
    for (const f of this.friends) { if (f.st.frozen) continue; const d = Math.hypot(e.x - f.st.x, e.z - f.st.z); if (d < 16 && !f.near) { f.near = true; f.missed = true; } if (f.near && this.t < this.spottedUntil) f.missed = false; if (f.near && d > 28) { f.near = false; if (f.missed) this.stats.misses++; } }
    if (gain > 0) { this.alert = Math.min(100, this.alert + gain * dt); this.lastSeen = this.t; } else if (this.t - this.lastSeen > 1.4) this.alert = Math.max(0, this.alert - 13 * dt);
    if (this.alert >= 100 && seer) { if (this.t > this.spottedUntil) { if (this.t - this.lastSpotCount > 6) { this.stats.sightings++; this.lastSpotCount = this.t; seer.spots++; this.spotLog.push({ t: Math.round(this.t), x: Math.round(e.x), z: Math.round(e.z) }); } if (this.guise) { this.guise = this.guiseUntil = 0; } this.sighting(seer); this.ev(this.elrich, { k: 'toast', title: 'SPOTTED!', text: `${seer.name} saw you. RUN!`, tone: 'bad' }); this.ev(this.elrich, { k: 'sfx', s: 'spotted' }); } this.spottedUntil = this.t + 5; }
    const c = this.decoy; if (!c) return; const q = this.noticed(c.p, c.guise > 0, f => { c.sees.set(f.id, this.t + 0.35); });
    if (q.gain > 0) { c.alert = Math.min(100, c.alert + q.gain * dt); c.lastSeen = this.t; } else if (this.t - c.lastSeen > 1.4) c.alert = Math.max(0, c.alert - 13 * dt);
    if (c.alert >= 100 && q.seer) { if (this.t > c.spottedUntil) { c.guise = 0; this.sighting(q.seer); this.ev(this.elrich, { k: 'toast', title: 'THEY FELL FOR IT', text: `${q.seer.name} is after your clone.`, tone: 'good' }); } c.spottedUntil = this.fakeUntil = this.t + 5; }
  }
  /** Friends hear exactly the same for Elrich and for his clone. */
  private sighting(seer: MPlayer) { this.toFriends({ k: 'toast', title: 'ELRICH SPOTTED!', text: `${seer.name} has eyes on him. Move!`, tone: 'good' }); this.toFriends({ k: 'sfx', s: 'spotted' }); }
  /** Who can see this body, and how fast the one with the best view is recognising it. The same test for Elrich and his clone. */
  private noticed(body: MPlayer, guised: boolean, saw: (f: MPlayer) => void) {
    const e = body.st; let gain = 0, seer: MPlayer | null = null;
    for (const f of this.friends) {
      if (f.st.frozen) continue; const dx = e.x - f.st.x, dz = e.z - f.st.z, d = Math.hypot(dx, dz); const crouched = (body.b & BTN.crouch) !== 0 && e.ground;
      const vis = e.hidden < 0 && d < (this.night && !body.torch ? DARK_RANGE : VIEW_RANGE) && f.connected && (this.world.raycast(f.st.x, f.st.y + 1.6, f.st.z, e.x, e.y + (crouched ? 0.7 : 1.2), e.z) >= 1 || (!crouched && this.world.raycast(f.st.x, f.st.y + 1.6, f.st.z, e.x, e.y + 1.68, e.z) >= 1));
      if (vis) { saw(f); if (Math.abs(angDiff(Math.atan2(dx, dz), f.camYaw)) < 0.95 && d < 62) { let g = Math.pow(1 - d / 64, 1.4) * 105; if (crouched) g *= 0.45; else if (body.b & BTN.stroll && d > 9) g *= 0.35; else if (Math.hypot(e.vx, e.vz) > 5) g *= 1.35; if (this.night) g *= body.torch ? 0.9 : 0.45; if (this.settings.time === 'monsoon') g *= 0.78; if (e.ride > 0) g *= 0.6; if (guised && d > 5) g *= SWAP.notice; if (g > gain) { gain = g; seer = f; } } }
    }
    return { gain, seer: seer as MPlayer | null };
  }
  private chaseDog() {
    const d = this.dog; if (!d) return; if (d.until < this.t) { this.dog = null; return; } const e = this.elrich.st, dx = e.x - d.x, dz = e.z - d.z, l = Math.hypot(dx, dz) || 1, away = d.bitten || e.hidden >= 0 ? -1 : 1, sp = away > 0 ? 5.5 : 3; const nx = d.x + dx / l * sp * DT * away, nz = d.z + dz / l * sp * DT * away; let hit = false; this.world.near(nx, nz, 0.3, b => { if (b.y0 < 0.6 && b.y1 > 0.3) hit = true; });
    if (!hit) { d.x = nx; d.z = nz; } else { const p = this.nav.descend(this.field, d.x, d.z, 1); d.x += (p.x - d.x) * 0.08; d.z += (p.z - d.z) * 0.08; } d.yaw = Math.atan2(dx * away, dz * away);
    if (l < 1 && away > 0) { d.bitten = true; d.until = this.t + 4; this.hurt(8); this.elrich.slowUntil = this.t + 1.4; this.elrich.slow = 0.6; this.ev(this.elrich, { k: 'toast', text: 'The dog has your jeans! Then it loses interest.', tone: 'bad' }); }
  }

  // ---------- output ----------
  animOf(p: MPlayer): number {
    if (p.hold.until > this.t) return p.hold.anim; const s = p.st; if (s.frozen) return p === this.elrich ? ANIM.sitting : ANIM.folded; if (s.hidden >= 0) return ANIM.hide; if (s.ride > 0) return ANIM.ride; if (!s.ground) return ANIM.jump; const v = Math.hypot(s.vx, s.vz);
    if (p.b & BTN.crouch) return v > 0.4 ? ANIM.crouchWalk : ANIM.crouchIdle; if (v < 0.4) return ANIM.idle; if (s.tired) return ANIM.tired; return v < 2.3 ? ANIM.walk : v < 4.9 ? ANIM.jog : ANIM.sprint;
  }
  private ent(p: MPlayer): EntityState { const guise = p === this.elrich ? this.guise : p === this.decoy?.p ? this.decoy.guise : 0, s = p.st, r = (v: number) => Math.round(v * 100) / 100; return { id: p.id, x: r(s.x), y: r(s.y), z: r(s.z), yaw: r(s.yaw), anim: this.animOf(p), ...(p.bubble && p.bubble.until > this.t ? { bubble: p.bubble.text } : {}), ...(p.torch ? { torch: true } : {}), ...(guise ? { guise } : {}) }; }
  prompt(p: MPlayer): string | undefined {
    if (p.st.frozen) return; if (p === this.elrich) { if (p.st.hidden >= 0) return 'E  Come out'; if (this.atDoor(p)) return 'E  Ring the doorbell'; if (this.atBank(p)) return 'E  Borrow the power bank'; const h = this.nearHide(p); if (h >= 0) return (this.spotCd.get(h) || 0) > this.t ? 'Spot used recently' : 'E  Hide ' + this.world.hides[h].label; const s = this.nearStall(p); if (s && p.chaiCd < this.t) return `E  ${SNACK[s.kind]} (₹10)`; if (this.nearAuto(p) && p.st.ride <= 0) return 'E  Take an auto (₹50)'; return; }
    const h = this.nearHide(p); if (h >= 0) return 'HOLD E  Search ' + this.world.hides[h].label; const s = this.nearStall(p); if (s && p.chaiCd < this.t) return `E  ${SNACK[s.kind]}`; if (this.nearAuto(p) && p.st.ride <= 0) return p.rideCd > this.t ? undefined : 'E  Take an auto'; if (this.nearCam(p) && p.camCd < this.t) return 'E  Check the CCTV camera'; return;
  }
  /** Per-recipient snapshot: filtering happens here, on the server, before anything is serialised. */
  snapshotFor(p: MPlayer): Snapshot {
    const isE = p === this.elrich, ents: EntityState[] = [];
    for (const q of this.players) { if (q === p) continue; if (q === this.elrich) ents.push(...this.elrichs(p)); else if (!isE || (Math.hypot(q.st.x - p.st.x, q.st.z - p.st.z) < 130)) ents.push(this.ent(q)); }
    if (isE && this.decoy) ents.push({ ...this.ent(this.decoy.p), spotted: this.decoy.spottedUntil > this.t });
    const s = p.st, sn: Snapshot = { t: this.t, ack: p.ack, self: { ...s, x: r4(s.x), y: r4(s.y), z: r4(s.z), vx: r4(s.vx), vy: r4(s.vy), vz: r4(s.vz), yaw: r4(s.yaw), stamina: r4(s.stamina), ride: r4(s.ride), anim: this.animOf(p) }, ents, clock: Math.max(0, Math.round(this.clock)), head: Math.max(0, HEAD_START - this.t), prompt: this.prompt(p), torch: p.torch };
    if (this.dog && (isE || (Math.hypot(this.dog.x - s.x, this.dog.z - s.z) < 60 && this.world.raycast(s.x, 1.6, s.z, this.dog.x, 0.6, this.dog.z) >= 1))) sn.dog = { x: this.dog.x, z: this.dog.z, yaw: this.dog.yaw };
    if (isE) sn.elrich = { alert: Math.round(this.alert), dist: this.dist() / this.D0 * DISPLAY_KM, health: this.health, cash: this.cash, hideLeft: s.hidden >= 0 ? this.hideUntil - this.t : 0, throwCd: Math.max(0, this.throwCd - this.t), phone: Math.max(0, this.phoneUntil - this.t), guise: Math.max(0, this.guiseUntil - this.t), canSwap: this.canSwap(), clone: { uses: this.clones, left: this.decoy ? this.decoy.until - this.t : 0, cd: Math.max(0, this.cloneCd - this.t) }, ...(this.bank ? { bank: this.bank } : {}), ...(this.phoneUntil > this.t ? { radar: this.friends.filter(f => f.connected).map(f => ({ id: f.id, x: Math.round(f.st.x), z: Math.round(f.st.z), yaw: Math.round(f.st.yaw * 100) / 100 })) } : {}) };
    else sn.friend = { searching: p.searching ? Math.max(0, p.searching.p) : 0, catchCd: Math.max(0, p.catchCd - this.t), gateBlocked: p.gate, gateOpen: this.gateOpen };
    return sn;
  }
  /** Every Elrich this friend can see, under shuffled ids and in an order that says nothing about which one is real. */
  private elrichs(f: MPlayer): EntityState[] {
    if (f.st.frozen) return []; const e = this.elrich, d = this.decoy, out: EntityState[] = [];
    if (f.seesUntil > this.t && e.st.hidden < 0) out.push({ ...this.ent(e), id: this.twin ? e.id + TWIN : e.id, spotted: this.spottedUntil > this.t });
    if (d && (d.sees.get(f.id) ?? -1) > this.t) out.push({ ...this.ent(d.p), id: this.twin ? e.id : e.id + TWIN, spotted: d.spottedUntil > this.t });
    return out.sort((a, b) => a.id.length - b.id.length);
  }
  private broadcast() { for (const p of this.players) if (!p.bot && p.connected) this.send(p.id, 'snap', this.snapshotFor(p)); }
  /** A few friendly titles from what each person really did. */
  private awards(): MatchResult['awards'] {
    const out: MatchResult['awards'] = [], top = (k: 'far' | 'searches' | 'whiffs' | 'spots') => this.friends.reduce((a, b) => (b[k] > a[k] ? b : a)), add = (p: MPlayer, title: string, why: string) => { if (!out.some(o => o.name === p.name)) out.push({ name: p.name, title, why }); };
    const s = this.stats, e = this.elrich, eye = top('spots'), bin = top('searches'), grab = top('whiffs'), run = top('far'); if (this.fooled) add(e, 'Copy Paste Elrich', `fooled them with a clone ${this.fooled === 1 ? 'once' : this.fooled + ' times'}`); else if (s.hides >= 3) add(e, 'Ghost of Virar', `hid ${s.hides} times`); else if (!s.sightings) add(e, 'Invisible Man', 'never spotted'); else if (s.wrongTurns >= 3) add(e, 'Human GPS Error', `${s.wrongTurns} wrong turns`); else add(e, 'Long Distance Walker', `walked ${s.distanceKm} km`);
    if (eye.spots) add(eye, 'Eagle Eye', `spotted him ${eye.spots === 1 ? 'once' : eye.spots + ' times'}`); if (bin.searches) add(bin, 'Dustbin Inspector', `searched ${bin.searches} hiding ${bin.searches === 1 ? 'place' : 'places'}`); if (grab.whiffs) add(grab, 'Uncle Grabber', `${grab.whiffs} wrong ${grab.whiffs === 1 ? 'grab' : 'grabs'}`); add(run, 'Marathon Runner', `covered ${Math.round(run.far)} m on foot`); return out;
  }
  finish(winner: MatchResult['winner'], reason: string, caughtBy?: string) {
    if (this.over) return; if (winner === 'elrich') this.act(this.elrich, ANIM.celebrate, 99); else for (const f of this.friends) this.act(f, ANIM.celebrate, 99);
    this.guise = 0; this.decoy = null; this.twin = false; this.log(); for (const f of this.friends) f.seesUntil = this.t + 1; this.broadcast(); this.over = true; // the hunt is over, so the reveal is safe
    const at = { x: this.elrich.st.x, z: this.elrich.st.z }; this.stats.time = Math.round(this.t); this.stats.distanceKm = Math.round(this.walked / this.D0 * DISPLAY_KM * 10) / 10;
    this.result = { winner, reason, caughtBy, stats: this.stats, names: Object.fromEntries(this.players.map(p => [p.role, p.name])), at, paths: Object.fromEntries(this.players.map(p => [p.role, p.path])), fixes: this.fixes, spots: this.spotLog, awards: this.awards() };
    for (const p of this.players) if (!p.bot) this.send(p.id, 'result', this.result); this.onEnd(this.result);
  }
}
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
export const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const SNACK: Record<string, string> = { chai: 'Cutting chai', panipuri: 'Panipuri', juice: 'Sugarcane juice', vadapav: 'Vada pav', fruit: 'Two bananas', paan: 'Meetha paan' };
void GATE_RADIUS;
