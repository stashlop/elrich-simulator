import { ANIM, BELL, BIKE, BTN, CCTV, CLUES, DARK_RANGE, DELAYS, DISPLAY_KM, DOWN, DT, FLASH, FRIEND_RIDE, HEAD_START, HIDE_AGAIN, HEAR, HIDE_MAX, HOME, LIGHT, LOCATION_INTERVAL, MEDIC_SAYS, NIGHTMARE, RAIN, REACH, RECONNECT_GRACE, ROLES, SEARCH_TIME, SEARCH_TIME_EXPERT, SNAPSHOT_EVERY, VIEW_RANGE, WORLD_SEED, type RoleId } from '../../../shared/constants';
import type { EntityState, Film, GameEvent, InputCmd, LobbyPlayer, LocationSnapshot, Look, MatchResult, MatchStart, MatchStats, RoomSettings, SelfState, Snapshot } from '../../../shared/types';
import { ANOMALY, ELRICH, REPLAY_STEP, TWIN } from '../../../shared/types';
import { CHAOS, isPart, keepOff } from '../../../shared/chaos';
import { stepPlayer } from '../../../shared/physics';
import { gatePush } from '../../../shared/rules';
import { wade } from '../../../shared/flood';
import { World, type Dest } from '../../../shared/world';
import { NavGrid } from '../../../shared/nav';
import { Ambient } from '../../../shared/ambient';
import { bump, type Hurdle, Road } from '../../../shared/road';
import { PHOTO, TASKS, count, score, total } from '../../../shared/photos';
import { angDiff, clamp } from '../../../shared/rng';
import { cells, DAWN, hourAt, lengthOf, lines } from '../../../shared/dawn';
import { LocationTracker } from '../location/LocationTracker';
import { standing } from './Body';
import { EventDirector } from './EventDirector';
import { Ears } from './Ears';
import { Haunt } from './Haunt';
import { Lady, Still } from './Others';
import { Lost } from './Lost';
import { Clues } from './Clues';
import { botThink, newBrain, type BotBrain } from './bots';

// The map is identical for every match, so share it across rooms.
interface Town { bikes: { x: number; z: number; yaw: number }[]; world: World; nav: NavGrid; ambient: Ambient; fields: Map<number, Float32Array> }
let shared: Town | null = null, soaked: Town | null = null;
export function sharedWorld(): Town { if (!shared) { const world = new World(); const nav = new NavGrid(world); const fields = new Map(world.dests.map(d => [d.id, nav.field(d.doorX, d.doorZ)])); shared = { world, nav, ambient: new Ambient(world), fields, bikes: parking(world, nav, fields.get(0)!) }; } return shared; }
/** The same town in the monsoon: whoever plans a way through it goes round deep water where that is not much further. */
function floodedWorld(): Town { if (!soaked) { const s = sharedWorld(), nav = new NavGrid(s.world, (x, z) => 1 + 1.4 * wade(x, z, 1e9)); soaked = { ...s, nav, fields: new Map(s.world.dests.map(d => [d.id, nav.field(d.doorX, d.doorZ)])) }; } return soaked; }
/** Where the motorbikes stand when the night begins: two near the bus stand, the others along the way, each with room around it. */
function parking(w: World, nav: NavGrid, D: Float32Array) {
  return [[58, -24, 0], [62, -24, 0], [300, 11, Math.PI / 2], [525, -11, Math.PI / 2], [745, 11, Math.PI / 2], [980, -11, Math.PI / 2]].map(([x, z, yaw]) => {
    let best = { x, z }, m = 1e9; for (let a = -14; a <= 14; a++) for (let b = -8; b <= 8; b++) { const px = x + a, pz = z + b, d = Math.hypot(a, b); if (d >= m || D[nav.idx(px, pz)] > 1e8 || Math.abs(pz) < 9) continue; let ok = true; w.near(px, pz, 1.3, q => { if (q.y1 > 0.3) ok = false; }); if (ok && ![...w.hides.map(h => ({ x: h.ox, z: h.oz })), ...w.stalls, ...w.autos].some(h => Math.hypot(h.x - px, h.z - pz) < 3.6)) { m = d; best = { x: px, z: pz }; } } return { ...best, yaw };
  });
}

export interface MPlayer {
  id: string; name: string; role: RoleId; bot: boolean; connected: boolean; gone: number; st: SelfState; inputs: InputCmd[]; ack: number; credit: number; idle: number; b: number; camYaw: number;
  hold: { anim: number; until: number }; chaiCd: number; /** What E is being held for: a hiding place or a fallen friend. */ hold2: { spot: number; mate: string; p: number } | null; seesUntil: number; bubble: { text: string; until: number } | null; chatCd: number; careCd: number; markCd: number; brain?: BotBrain; gate: boolean; torch: boolean; torchDead: number; rideCd: number; camCd: number; flashCd: number;
  /** Seconds left while down. */ bleed: number; downs: number; help: number; safeUntil: number; hideUntil: number; hideExit: { x: number; z: number }; far: number; searches: number; revives: number; burned: number; path: number[]; clues: number; /** Wants to skip the opening. */ skip: boolean; /** Whom they look at once they have been taken. */ of: string; /** Photos that show something, and their points. */ photos: number; points: number; /** How loud they are right now, 0 to 1, until when, and how much attention all their talking has drawn. */ loud: number; loudUntil: number; noise: number; /** Survive till dawn: percent left in the torch, and how many lamps they reached in time. */ power: number; lamps: number;
}
type Send = (id: string, ev: 'snap' | 'ev' | 'result' | 'start', data: unknown) => void;
const ELRICH_LOOK = { who: 1, skin: 1, hair: 4, hairColor: '#14100e', top: 0, topColor: '#6fa6dc', topAccent: '#6fa6dc', pattern: 7, bottom: 0, bottomColor: '#1b1c20', shoeColor: '#3c4b5c', beard: 3, glasses: 0, bag: true, build: 0 } as Look;

/** One night: up to five people look for Elrich, who is played by nobody, while the anomaly looks for them. Or he is home already, and they only have to stay alive until dawn. Or, in Chaos, one of them is Elrich and one of them is the anomaly. */
export class Match {
  readonly world: World; readonly nav: NavGrid; readonly ambient: Ambient; readonly road: Road; readonly dest: Dest; readonly field: Float32Array; readonly D0: number;
  /** Those who look for Elrich, or stay alive until dawn. */ friends: MPlayer[]; /** Chaos: who plays Elrich, and who plays the shapeshifter. */ readonly boy: MPlayer | null = null; readonly beast: MPlayer | null = null; /** The friends, and Elrich if somebody plays him. */ readonly side: MPlayer[]; /** Everybody with a body of their own. */ readonly players: MPlayer[]; /** How often Elrich can still be caught. */ lives: number = CHAOS.lives;
  readonly lost: Lost; readonly haunt: Haunt; readonly others: (Lady | Still)[]; readonly ears: Ears; readonly clues: Clues; readonly bikes: { x: number; z: number; yaw: number; by: string; back: string; fuel: number }[]; readonly director: EventDirector;
  /** Survive till dawn. */ readonly dawn: boolean; /** One of them is not one of them. */ readonly chaos: boolean; t = 0; private ticks = 0; over = false; result: MatchResult | null = null;
  readonly tracker: LocationTracker; nextLoc = HEAD_START + 8; private call: { until: number; to: string } | null = null; locations: LocationSnapshot[] = [];
  /** How sure the one with the best view is that this is Elrich, 0 to 100. */ alert = 0; private lastSeen = -99; private spottedUntil = -99; private spotCd = new Map<number, number>(); /** Which of the two ids the real Elrich is using. */ private twin = false; private path: number[] = []; private prowl: number[] = [];
  readonly stats: MatchStats = { time: 0, distanceKm: 0, locationUpdates: 0, searches: 0, knocks: 0, revives: 0, taken: 0, hunts: 0, burned: 0, flashes: 0, ran: 0, events: 0, clues: 0, bells: 0, lamps: 0, grabs: 0, fooled: 0 }; private fixes: MatchResult['fixes'] = []; private falls: MatchResult['spots'] = [];
  /** People who only watch, and whose shoulder each of them looks over. They get what that player gets, and nothing else. */ readonly watchers: { id: string; of: string }[] = [];
  private lobby: LobbyPlayer[]; /** The team's photo mission. */ readonly film: Film = { got: 0, pts: 0 };

  constructor(lobby: LobbyPlayer[], readonly settings: RoomSettings, private send: Send, private onEnd: (r: MatchResult) => void) {
    this.chaos = settings.mode === 'chaos'; this.dawn = settings.mode === 'dawn'; if (this.dawn) this.t = DAWN.skip; const s = settings.time === 'monsoon' ? floodedWorld() : sharedWorld(); this.world = s.world; if (this.dawn) this.cells = cells(s.world.stalls); this.nav = s.nav; this.ambient = s.ambient; this.road = new Road(s.ambient); this.dest = this.world.dests[clamp(settings.destination | 0, 0, this.world.dests.length - 1)]; this.field = s.fields.get(this.dest.id)!;
    const e = this.world.spawns.elrich; this.D0 = this.nav.distAt(this.field, e.x, e.z);
    const body = (p: LobbyPlayer, sp: { x: number; z: number; yaw: number }): MPlayer => ({ id: p.id, name: p.name, role: p.role!, bot: p.bot, connected: true, gone: 0, inputs: [], ack: 0, credit: 5, idle: 0, b: 0, camYaw: sp.yaw, hold: { anim: -1, until: 0 }, chaiCd: 0, hold2: null, seesUntil: -1, bubble: null, chatCd: 0, careCd: 0, markCd: 0, gate: false, torch: true, torchDead: 0, rideCd: 0, camCd: 0, flashCd: 0, bleed: 0, downs: 0, help: 0, safeUntil: 0, hideUntil: 0, hideExit: { x: 0, z: 0 }, far: 0, searches: 0, revives: 0, burned: 0, path: [], clues: 0, skip: false, of: '', photos: 0, points: 0, loud: 0, loudUntil: 0, noise: 0, power: 100, lamps: 0, brain: p.bot ? newBrain() : undefined, st: { ...standing(sp.x, sp.z, 0, sp.yaw), frozen: true } });
    const team = lobby.filter(p => !this.chaos || !isPart(p.role)), S = this.world.spawns.friends; this.friends = team.map((p, i) => body(p, S[i % S.length]));
    for (const p of this.chaos ? lobby.filter(q => isPart(q.role)) : []) { const q = body(p, S[0]); q.torch = false; if (p.role === 'elrich') this.boy = q; else this.beast = q; } this.side = this.boy ? [...this.friends, this.boy] : this.friends; this.players = this.beast ? [...this.side, this.beast] : this.side;
    this.tracker = new LocationTracker(DELAYS[settings.difficulty], (x, z) => this.world.areaName(x, z)); this.clues = new Clues(this); this.lost = new Lost(this); this.haunt = new Haunt(this); this.others = [new Lady(this), new Still(this)]; this.ears = new Ears(this); this.bikes = s.bikes.map(b => ({ ...b, by: '', back: '', fuel: BIKE.tank })); this.director = new EventDirector(this);
    // whoever plays them has the very body that the server would otherwise move
    if (this.boy) { this.boy.st = this.lost.st; this.boy.st.frozen = true; } if (this.beast) { const s = this.beast.st = this.haunt.st; s.frozen = true; let { x, z } = S[0]; for (let i = 0, d = 0; i < 400 && d < 130; i++) { const w = this.nav.steer(this.field, x, z), g = Math.hypot(w.x - x, w.z - z) || 1; x += (w.x - x) / Math.max(1, g); z += (w.z - z) / Math.max(1, g); d++; } this.haunt.body.place(x, z); s.yaw = -Math.PI / 2; }
    this.lobby = [...lobby, { id: ELRICH, name: 'Elrich', role: 'elrich', ready: true, host: false, connected: true, bot: true, look: ELRICH_LOOK }]; for (const p of this.players) this.sendStart(p.id);
  }
  sendStart(id: string) { const p = this.get(id)!; this.brief(id, p.role, p.bot); }
  /** Everything somebody has to know who comes in now. */
  private brief(id: string, role: RoleId, bot: boolean, watch = false) {
    const m: MatchStart = { seed: WORLD_SEED, dest: this.dest.id, settings: this.settings, players: this.lobby, you: id, role, delay: this.tracker.delay, elapsed: this.t, ...(watch ? { watch } : {}) }; this.send(id, 'start', m); if (bot) return; const say = (e: GameEvent) => this.send(id, 'ev', e);
    if (role !== 'elrich') for (const l of this.locations) say({ k: 'location', loc: role === 'tracker' && !watch ? { ...l, ...this.tracker.clues(l) } : l }); if (this.lost.found) say({ k: 'found', by: this.lost.leader?.name ?? '' }); this.bikes.forEach((_, i) => say(this.bikeAt(i, id)));
  }
  /** Somebody comes to watch, or comes back to it. */
  /** Whom somebody watched when their connection broke: they go on there when they are back. */ private before = new Map<string, string>();
  admit(id: string) { let w = this.watchers.find(q => q.id === id); if (!w) this.watchers.push(w = { id, of: this.before.get(id) ?? '' }); this.follow(w); this.brief(id, this.friends[0].role, false, true); this.clues.show(w); }
  dismiss(id: string) { const i = this.watchers.findIndex(q => q.id === id); if (i >= 0) this.before.set(id, this.watchers.splice(i, 1)[0].of); }
  /** Whom somebody without a body looks at. Once that player has been taken or is gone, it is somebody else, people before bots. */
  private follow(w: { of: string }): MPlayer { const f = this.get(w.of), ok = (q: MPlayer) => q.connected && q.st.down < 2; if (f && ok(f)) return f; const n = this.friends.find(q => ok(q) && !q.bot) ?? this.friends.find(ok) ?? f ?? this.friends[0]; w.of = n.id; return n; }
  private turn(w: { of: string }, step: number) { const L = this.friends.filter(q => q.connected && q.st.down < 2); if (!L.length) return; const i = L.findIndex(q => q.id === w.of); w.of = L[i < 0 ? 0 : (i + step + L.length) % L.length].id; }

  get rain() { return this.settings.time === 'monsoon'; }
  /** While the opening runs, everybody hears everybody. */ get opening() { return this.t < HEAD_START; }
  /** Where this person's ears are. Whoever was taken, or only watches, hears what the player in front of them hears. */
  standsBy(id: string) { const p = this.get(id), gone = !p || p.st.down === 2, w = p ?? this.watchers.find(q => q.id === id), at = gone && w ? this.follow(w) : p ?? this.friends[0]; return { x: at.st.x, z: at.st.z, gone }; }
  /** How deep somebody stands in the water, 0 to 1. */
  wade(s: { x: number; y: number; z: number; hidden: number }) { return this.rain && s.y < 0.5 && s.hidden < 0 ? wade(s.x, s.z, this.t) : 0; }
  /** Lightning shows the street until this time. */ shine = -1; private nextBolt = HEAD_START + 12 + Math.random() * 10;
  /** Everybody still on their feet. */
  get up() { return this.friends.filter(f => f.connected && !f.st.down); }
  get(id: string) { return this.players.find(p => p.id === id); }
  /** Everybody the anomaly can hurt: the friends on their feet, and in Chaos whoever plays Elrich. */
  get prey() { const b = this.boy; return b && this.lost.by ? [...this.up, b] : this.up; }
  ev(p: MPlayer, e: GameEvent) { if (!p.bot) this.send(p.id, 'ev', e); for (const w of this.watchers) if (w.of === p.id) this.send(w.id, 'ev', e); }
  /** To one computer only. */ tell(id: string, e: GameEvent) { this.send(id, 'ev', e); }
  /** To everybody who is hunted. */ toFriends(e: GameEvent) { for (const f of this.side) this.ev(f, e); }
  /** To those who look for Elrich. */ toTeam(e: GameEvent) { for (const f of this.friends) this.ev(f, e); }
  toAll(e: GameEvent) { for (const f of this.players) this.ev(f, e); }
  shining(f: MPlayer) { return f.torch && f.torchDead < this.t && f.power > 0; }
  /** Elrich is still out there, and nobody has him by the hand. */ get searching() { return !this.dawn && !this.lost.found; }

  // ---------- input ----------
  input(id: string, cmds: InputCmd[]) {
    const p = this.get(id); if (!p || !Array.isArray(cmds)) return;
    for (const c of cmds.slice(0, 12)) { if (!Number.isSafeInteger(c?.seq) || !Number.isFinite(c.yaw) || !Number.isInteger(c.b)) continue; const last = p.inputs.length ? p.inputs[p.inputs.length - 1].seq : p.ack; if (c.seq > last && (last === 0 || c.seq < last + 600)) p.inputs.push({ seq: c.seq, b: c.b & 511, yaw: c.yaw }); }
    if (p.inputs.length > 30) p.inputs.splice(0, p.inputs.length - 30);
  }
  /** After a reconnect the first input sets the new starting number: a reloaded tab counts from zero, a resumed one continues. */
  setConnected(id: string, on: boolean) { const p = this.get(id); if (!p) return; if (!on) this.getOff(p); p.connected = on; p.gone = 0; if (on) { p.inputs = []; p.ack = 0; this.clues.forget(id); } else this.skipping(); p.b = 0; }
  private drive(p: MPlayer) {
    p.credit = Math.min(10, p.credit + 1); // a client can never move faster than real time
    if (p.bot) { const c = botThink(this, p, p.brain!); this.step(p, c.b, c.yaw); return; }
    // after a hiccup, or when this server runs slow, skip ahead: otherwise everything this player does would stay late for the rest of the match
    if (p.credit < 2 && p.inputs.length > 10) { const cut = p.inputs.splice(0, p.inputs.length - 4); p.inputs[0].b |= cut.reduce((a, c) => a | c.b, 0) & (BTN.interact | BTN.jump); }
    let n = 0; while (p.inputs.length && p.credit >= 1 && n < (p.inputs.length > 6 ? 3 : 2)) { const c = p.inputs.shift()!; p.credit--; n++; p.ack = c.seq; this.step(p, c.b, c.yaw); }
    if (n) p.idle = 0; else if (++p.idle > 8) this.step(p, 0, p.camYaw);
  }
  /** Whom the cars can see on the road. Mist is nothing to them, and nor is anything that walks here without being a person. */
  private onRoad(): Hurdle[] { const out: Hurdle[] = [], E = this.lost; for (const p of this.players) { const s = p.st; if (p !== this.beast && p.connected && s.down < 2 && s.hidden < 0 && s.ride <= 0 && !s.back) out.push({ x: s.x, z: s.z, r: s.bike >= 0 ? 0.9 : 0.4 }); } if (E.found && !E.by && E.on < 0) out.push({ x: E.st.x, z: E.st.z, r: 0.4 }); for (const b of this.bikes) if (!b.by) out.push({ x: b.x, z: b.z, r: 0.75 }); return out; }
  private step(p: MPlayer, b: number, yaw: number) {
    const pressed = b & ~p.b; p.b = b; p.camYaw = yaw; if (pressed & BTN.interact) this.interact(p); const x = p.st.x, z = p.st.z; if (this.over) b = 0;
    stepPlayer(p.st, b, yaw, DT, this.world, p.role, p === this.beast ? 0 : this.wade(p.st), this.rain); if (p === this.beast) p.gate = keepOff(p.st, x, z, this.dest, CHAOS.door); else if (p === this.boy) p.gate = !this.lost.found && p.st.hidden < 0 && keepOff(p.st, x, z, this.dest, CHAOS.lost); else if (p.st.hidden < 0) p.gate = gatePush(p.st, this.dest, this.gateOpen); if (p !== this.beast && p.st.hidden < 0 && !p.st.frozen && !p.st.back && p.st.ride <= 0) bump(p.st, this.road.list, DT, p.st.bike >= 0 ? 0.45 : 0.3); p.far += Math.min(1, Math.hypot(p.st.x - x, p.st.z - z));
  }
  get gateOpen() { return this.lost.found; }

  // ---------- interactions ----------
  nearHide(p: MPlayer) { let best = -1, d = 2.1; for (const h of this.world.hides) { if (Math.abs(h.ox - p.st.x) > 3) continue; const q = Math.min(Math.hypot(h.ox - p.st.x, h.oz - p.st.z), Math.hypot(h.x - p.st.x, h.z - p.st.z) - 0.4); if (q < d) { d = q; best = h.id; } } return best; }
  private nearStall(p: MPlayer) { return this.world.stalls.find(s => Math.abs(s.x - p.st.x) < 2.6 && Math.abs(s.z - p.st.z) < 2.6 && Math.hypot(s.x - p.st.x, s.z - p.st.z) < 2.4); }
  private nearAuto(p: MPlayer) { return this.world.autos.find(s => Math.hypot(s.x - p.st.x, s.z - p.st.z) < 3.4); }
  private nearCam(p: MPlayer) { return this.world.cctv.find(c => Math.hypot(c.x - p.st.x, c.z - p.st.z) < 3); }
  /** A motorbike with a free seat, right in front of this player: nobody on it, or one rider who has stopped. Whoever leads Elrich needs both seats, and the one behind them is kept for him. */
  private nearBike(p: MPlayer) { const E = p === this.boy; if (p.st.ride > 0 || p === this.beast || (E && !this.lost.found)) return -1; const lead = this.lost.leader; let best = -1, d: number = BIKE.reach; this.bikes.forEach((k, i) => { const r = this.get(k.by), b = r?.st ?? k; if (k.back || (E && !r) || (r && ((!E && (lead === p || lead === r)) || Math.hypot(r.st.vx, r.st.vz) > 1.5))) return; const q = Math.hypot(b.x - p.st.x, b.z - p.st.z); if (q < d && (q < 0.5 || Math.abs(angDiff(Math.atan2(b.x - p.st.x, b.z - p.st.z), p.camYaw)) < 0.8)) { d = q; best = i; } }); return best; }
  /** Whoever plays Elrich is Elrich to everybody else. */
  private bikeAt(i: number, to = ''): GameEvent { const b = this.bikes[i]; return { k: 'bike', i, x: b.x, z: b.z, yaw: b.yaw, by: b.by, back: b.back && b.back === this.boy?.id && b.back !== to ? ELRICH : b.back }; }
  bikeNews(i: number) { for (const p of this.players) this.ev(p, this.bikeAt(i, p.id)); }
  private getOn(p: MPlayer, i: number) { const b = this.bikes[i], s = p.st; if (b.by) { b.back = p.id; s.bike = i; s.back = true; this.carried(p); return this.bikeNews(i); } b.by = p.id; s.bike = i; s.fuel = b.fuel; s.x = b.x; s.z = b.z; s.yaw = b.yaw; s.vx = s.vz = 0; this.bikeNews(i); if (b.fuel < 1) this.ev(p, { k: 'toast', text: 'The tank is empty.', tone: 'bad' }); }
  /** Whoever sits behind goes exactly where the rider goes. */
  private carried(p: MPlayer) { const r = this.get(this.bikes[p.st.bike].by)!.st, s = p.st; s.x = r.x; s.y = r.y; s.z = r.z; s.vx = r.vx; s.vy = r.vy; s.vz = r.vz; s.yaw = r.yaw; s.ground = r.ground; s.fuel = r.fuel; }
  /** The bike stays where it is; the rider steps off to the side that has room, and whoever sat behind to the other. Nobody stays on a bike without a rider. */
  getOff(p: MPlayer, step = true) {
    const s = p.st, i = s.bike, b = this.bikes[i]; if (!b) return; const back = s.back; if (back) b.back = ''; else { const q = this.get(b.back); if (q) this.getOff(q); Object.assign(b, { x: s.x, z: s.z, yaw: s.yaw, by: '', back: '', fuel: s.fuel }); } s.bike = -1; s.back = false; s.vx = s.vz = 0; this.bikeNews(i); if (step) this.aside(s, back ? -1 : 1);
  }
  /** One step to this side of a bike, or to the other one if there is a wall. */
  aside(s: SelfState, side: number) {
    for (const k of [side, -side]) { const x = Math.cos(s.yaw) * k, z = -Math.sin(s.yaw) * k; if (this.world.raycast(s.x, 0.6, s.z, s.x + x * 1.2, 0.6, s.z + z * 1.2, false) < 1) continue; s.x += x * 0.8; s.z += z * 0.8; return; }
  }
  private fallen(p: MPlayer) { let best: MPlayer | null = null, d = REACH; for (const f of this.friends) if (f !== p && f.st.down === 1 && Math.abs(f.st.y - p.st.y) < 1.5) { const q = Math.hypot(f.st.x - p.st.x, f.st.z - p.st.z); if (q < d) { d = q; best = f; } } return best; }
  /** Chaos: the face this player could reach for. Elrich reaches for a friend, real or not, and a friend for Elrich; only the real Elrich is `lost.reachable`. */
  private trap(p: MPlayer) { const H = this.haunt; return this.chaos && !this.lost.found && p !== this.beast && !!H.by && H.mode === 'mimic' && (p === this.boy ? H.mask !== ELRICH : H.mask === ELRICH) && H.gap(p) < REACH && H.sight(p); }
  private hand(p: MPlayer) { return p !== this.boy || this.lost.found ? undefined : this.up.filter(f => f.st.hidden < 0 && f.st.bike < 0 && Math.hypot(f.st.x - p.st.x, f.st.z - p.st.z) < REACH).sort((a, b) => Math.hypot(a.st.x - p.st.x, a.st.z - p.st.z) - Math.hypot(b.st.x - p.st.x, b.st.z - p.st.z))[0]; }
  /** At the front door, with Elrich right there. */
  atDoor(p: MPlayer) { const d = this.dest, e = this.lost; return e.found && Math.hypot(p.st.x - d.doorX, p.st.z - d.doorZ) < 2.8 && Math.hypot(e.st.x - d.doorX, e.st.z - d.doorZ) < 9; }
  home(p: MPlayer) { return Math.hypot(p.st.x - this.dest.doorX, p.st.z - this.dest.doorZ) < HOME; }
  /** Who the door still waits for: everybody who is connected and has not been taken has to be there, on their feet. */
  waiting() { return this.friends.filter(f => f.connected && f.st.down < 2 && (f.st.down === 1 || !this.home(f))); }
  private bellAt = 0; /** The bots do not all talk at once. */ botSaid = 0;
  private interact(p: MPlayer) {
    if (this.over || p.st.frozen || p.st.down || p === this.beast) return; if (p.st.hidden >= 0) return this.unhide(p); if (p.st.bike >= 0) return Math.hypot(p.st.vx, p.st.vz) < 6 ? this.getOff(p) : undefined; if (this.fallen(p)) return;
    if (this.atDoor(p)) {
      const late = this.waiting(); if (late.length && this.bellAt > this.t) return; this.bellAt = this.t + 4; this.toAll({ k: 'sfx', s: 'doorbell' });
      if (late.length) return this.toFriends({ k: 'toast', title: 'NOT EVERYBODY IS HERE', text: `Aai will not open the door before ${names(late)} ${late.length > 1 ? 'are' : 'is'} there too.`, tone: 'bad' });
      const n = this.up.length; return this.finish('friends', n === this.friends.length ? 'Aai opened the door. Everybody made it.' : `Aai opened the door. ${n} of ${this.friends.length} of you made it.`);
    }
    if (this.trap(p)) return this.haunt.by!.spring(p); if (this.lost.reachable(p)) return this.find(p); const q0 = this.hand(p); if (q0) return this.find(q0); const c0 = this.clues.near(p); if (c0 >= 0 && this.searching && p !== this.boy) { this.act(p, ANIM.search, 1); return this.clues.take(p, c0); } if (this.nearShrine(p)) return this.ring(p); const k = this.nearBike(p); if (k >= 0) return this.getOn(p, k); if (this.nearHide(p) >= 0 && !this.dawn) return p === this.boy ? this.hide(p) : undefined;
    const s = this.nearStall(p); if (s && this.stocked(s)) return this.batteries(p, s); if (s && p.chaiCd < this.t) { p.chaiCd = this.t + 60; p.st.stamina = 100; p.st.tired = false; this.act(p, ANIM.interact, 0.9); return this.ev(p, { k: 'toast', title: SNACK[s.kind], text: 'Still warm. Nobody is behind the stall. Stamina restored.', tone: 'good' }); }
    if (p === this.boy) return; if (this.nearAuto(p) && p.st.ride <= 0 && !this.lost.found) { if (p.rideCd > this.t) return this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: `"Not again on that road." Try in ${Math.ceil(p.rideCd - this.t)} seconds.`, tone: 'info' }); p.rideCd = this.t + FRIEND_RIDE.pause; p.st.ride = FRIEND_RIDE.secs; this.ev(p, { k: 'toast', title: 'AUTO DRIVER', text: '"Sit. Do not look back at who is running."', tone: 'info' }); return this.ev(p, { k: 'sfx', s: 'auto' }); }
    const c = this.nearCam(p); if (c && p.camCd < this.t && this.searching) this.watch(p, c);
  }
  /** The temple this player stands in front of, if its bell can be rung now. */
  nearShrine(p: MPlayer) { return this.world.shrines.find(s => Math.abs(s.x - p.st.x) < 3 && Math.hypot(s.x + Math.cos(s.r) * 1.1 - p.st.x, s.z - Math.sin(s.r) * 1.1 - p.st.z) < BELL.reach - 0.6 && (this.bells.get(s.id) ?? 0) <= this.t); }
  readonly bells = new Map<number, number>();
  /** Nothing that walks here at night can stand the bell. But everything hears it, and knows where it was rung. */
  ring(p: MPlayer) {
    const s = this.nearShrine(p); if (!s) return; this.bells.set(s.id, this.t + BELL.pause); this.stats.bells++; this.act(p, ANIM.grab, 0.8); this.toAll({ k: 'sfx', s: 'temple', x: s.x, z: s.z }); p.noise = Math.min(5, p.noise + BELL.loud);
    const H = this.haunt, close = (q: { st: SelfState }) => Math.hypot(q.st.x - s.x, q.st.z - s.z) < BELL.range, mask = H.mode === 'mimic' && close(H), gone = [...(H.here && close(H) ? [H] : []), ...this.others.filter(o => o.here && close(o))]; for (const q of gone) q.leave(1.25); if (this.lamp === s.id) return this.lit(p, s);
    this.toFriends({ k: 'toast', title: 'THE TEMPLE BELL', text: gone.length ? (mask ? `${p.name} rang it, and somebody who looked like ${H.mask === ELRICH ? 'Elrich' : this.get(H.mask)?.name ?? 'one of you'} fell to dust.` : `${p.name} rang it. Whatever was there is gone, for now.`) : `${p.name} rang it. Nothing was near, but now it knows where you are.`, tone: gone.length ? 'good' : 'info' });
  }
  /** Survive till dawn: the temple where a lamp burns this hour, or -1. */ lamp = -1; private hour = -1; private lastLamp = -1;
  /** Every hour the anomaly gains a level, the lamp goes out if nobody came, and another one is lit a few streets away. */
  private hours() {
    const h = hourAt(this.t); if (h <= this.hour) return; const out = this.lamp >= 0; this.hour = h; const w = this.world, c = this.up.filter(f => !f.bot), g = (c.length ? c : this.up).map(f => f.st), n = Math.max(1, g.length), x = g.reduce((a, q) => a + q.x, 0) / n, z = g.reduce((a, q) => a + q.z, 0) / n, d = (s: { x: number; z: number }) => Math.hypot(s.x - x, s.z - z);
    const L = w.shrines.filter(s => s.id !== this.lastLamp).sort((a, b) => d(a) - d(b)), ok = L.filter(s => d(s) >= DAWN.lamp[0] && d(s) <= DAWN.lamp[1]), s = ok.length ? pick(ok) : L.find(q => d(q) >= DAWN.lamp[0]) ?? L[0]; this.lamp = this.lastLamp = s.id; this.bells.delete(s.id); this.full = 2 ** this.cells.length - 1;
    this.toFriends({ k: 'hour', h, level: this.haunt.phase, area: w.areaName(s.x, s.z), out });
  }
  /** Somebody rang the bell where the lamp burns: every torch is full, and whoever was taken or lies on the ground is back. */
  private lit(p: MPlayer, s: { x: number; z: number }) {
    this.lamp = -1; this.stats.lamps++; p.lamps++; const back = this.friends.filter(f => f.st.down && f.connected); for (const f of this.friends) { if (f.st.down === 2 && f.connected) this.raise(f, p.st.x, p.st.z); else if (f.st.down === 1) this.raise(f, f.st.x, f.st.z); f.power = 100; if (!f.st.down) f.st.stamina = Math.max(f.st.stamina, 60); }
    for (const f of back) this.toFriends({ k: 'up', id: f.id, by: p.name }); this.toFriends({ k: 'toast', title: 'THE LAMP OF ' + this.world.areaName(s.x, s.z).toUpperCase(), text: `${p.name} rang the bell in time. Every torch is full${back.length ? `, and ${names(back)} ${back.length > 1 ? 'are' : 'is'} back` : ''}.`, tone: 'good' });
  }
  /** Food stalls with batteries, and which of them still have some, one bit for each. Every hour there are new ones. */ readonly cells: number[] = []; full = 0;
  stocked(s: { x: number; z: number }) { const i = this.cells.findIndex(k => this.world.stalls[k] === s); return i >= 0 && (this.full >> i & 1) === 1; }
  /** Whoever knows where to look finds twice as many. */
  private batteries(p: MPlayer, s: { x: number; z: number }) { this.full &= ~(1 << this.cells.findIndex(k => this.world.stalls[k] === s)); p.power = Math.min(100, p.power + DAWN.stall * (p.role === 'expert' ? 2 : 1)); this.act(p, ANIM.interact, 0.9); this.ev(p, { k: 'toast', title: 'BATTERIES', text: `They lay beside the till. Your torch is at ${Math.round(p.power)}%.`, tone: 'good' }); }
  /** Light costs power. In a hiding place, on the ground and before the night begins the torch is off. */
  private drain() {
    const k = DT * 100 / DAWN.battery[this.settings.level ?? 'normal']; for (const f of this.friends) { if (!this.shining(f) || f.st.down || f.st.hidden >= 0 || !f.connected) continue; const was = f.power; f.power = Math.max(0, was - k * (f.role === 'keeper' ? LIGHT.thrift : 1)); if (!f.power) { this.ev(f, { k: 'sfx', s: 'choke' }); this.ev(f, { k: 'toast', title: 'YOUR TORCH IS EMPTY', text: 'Some food stalls have batteries. The bell at the lamp fills every torch.', tone: 'bad' }); } else if (was >= 20 && f.power < 20) this.ev(f, { k: 'toast', title: 'TORCH ALMOST EMPTY', text: 'Switch it off while nothing is near.', tone: 'bad' }); }
  }
  /** Where the anomaly walked, for the tracker. */ private steps: { t: number; x: number; z: number }[] = []; private nextStep = 0;
  private tracks() {
    const H = this.haunt; if (this.t >= this.nextStep) { this.nextStep = this.t + DAWN.track.every; if (H.here && H.mode !== 'mimic') this.steps.push({ t: this.t, x: Math.round(H.st.x), z: Math.round(H.st.z) }); }
    while (this.steps.length && this.steps[0].t <= this.t - DAWN.track.late) { const { x, z } = this.steps.shift()!; for (const f of this.friends) if (f.role === 'tracker') this.ev(f, { k: 'track', x, z }); }
  }
  /** Somebody reached Elrich. Whoever had been taken is found with him the first time. */
  find(p: MPlayer) {
    const first = this.lost.take(p); this.act(p, ANIM.interact, 0.9); this.alert = 100; if (!first) return this.toFriends({ k: 'toast', text: `${p.name} has Elrich by the hand again.`, tone: 'good' });
    if (!this.haunt.by) this.haunt.leave(0.5); this.call = null; const back = this.friends.filter(f => f.st.down === 2 && f.connected); for (const f of back) this.raise(f, p.st.x, p.st.z); this.toAll({ k: 'found', by: p.name }); if (back.length) this.toFriends({ k: 'toast', title: 'THEY WERE WITH HIM', text: `${back.map(f => f.name).join(' and ')} ${back.length > 1 ? 'are' : 'is'} back on ${back.length > 1 ? 'their' : 'the'} feet.`, tone: 'good' });
  }
  ranOff() { this.stats.ran++; this.alert = 0; this.toAll({ k: 'ran' }); this.nextLoc = this.t + 12; }
  /** Chaos: the shapeshifter has somebody. A friend falls, as always; Elrich is dragged away. */
  caught(f: MPlayer) { if (f === this.boy) this.drag(); else this.knock(f); }
  drag() {
    if (this.over) return; const e = this.lost.at, b = this.boy; this.lives--; this.stats.grabs++; this.falls.push({ t: Math.round(this.t), x: Math.round(e.x), z: Math.round(e.z) }); if (b) { this.getOff(b, false); b.hold2 = null; b.hold = { anim: -1, until: 0 }; } this.toAll({ k: 'grabbed', lives: this.lives }); if (this.lives <= 0) return this.finish('anomaly', `It caught Elrich ${CHAOS.lives} times. This time it did not let go.`);
    this.lost.drag(); this.alert = 0; this.nextLoc = this.t + 12; this.call = null;
  }
  private raise(f: MPlayer, x: number, z: number) { const s = f.st; s.down = 0; s.frozen = false; s.x = x; s.z = z; s.y = 0; s.vx = s.vy = s.vz = 0; s.stamina = 60; f.bleed = 0; f.help = 0; f.safeUntil = this.t + DOWN.safe; f.hold = { anim: -1, until: 0 }; }
  /** The recording reaches the police booth as late as everything else: nothing newer than the match's location delay. */
  private watch(p: MPlayer, c: { id: number; x: number; z: number }) {
    p.camCd = this.t + CCTV.pause; this.act(p, ANIM.phone, 1.4); const area = this.world.areaName(c.x, c.z), hit = this.tracker.passed(this.t, c.x, c.z, CCTV.range);
    if (!hit) return this.toTeam({ k: 'toast', title: 'CCTV, ' + area.toUpperCase(), text: `${p.name} checked the camera. An empty street, and the recording is ${this.tracker.delay} seconds behind.`, tone: 'info' });
    this.toTeam({ k: 'toast', title: 'CCTV, ' + area.toUpperCase(), text: `Elrich passed here ${Math.round(this.t - hit.at)} seconds ago${hit.dx > 3 ? ', walking towards Agashi' : hit.dx < -3 ? ', walking back to the station' : ''}. Found by ${p.name}.`, tone: 'good' }); this.toTeam({ k: 'mark', id: 'cam-' + c.id, by: 'CCTV', x: c.x, z: c.z, kind: 'cam', ttl: 60 });
  }
  act(p: MPlayer, anim: number, secs: number) { p.hold = { anim, until: this.t + secs }; }
  private hide(p: MPlayer) {
    if (p.st.hidden >= 0) return this.unhide(p); const id = this.nearHide(p), say = (text: string) => this.ev(p, { k: 'toast', text, tone: 'bad' }); if (id < 0 || !p.st.ground || p.st.ride > 0 || p.st.bike >= 0 || (this.lost.leader === p && !this.lost.by)) return this.lost.leader === p && !this.lost.by ? say('You cannot leave Elrich standing here.') : undefined;
    if (p === this.boy) { if (this.friends.some(f => f.st.hidden === id)) return say('Somebody is breathing in there.'); } else if (this.lost.st.hidden === id) return this.find(p); if ((this.spotCd.get(id) || 0) > this.t) return say('Not again in here. Find another place.'); if (this.haunt.mode === 'hunt' && this.haunt.target === p && this.haunt.shows(p) && this.haunt.near(p.st.x, p.st.z) < 12) return say('It is looking right at you!');
    const h = this.world.hides[id], s = p.st; s.hidden = id; p.hideExit = { x: h.ox, z: h.oz }; s.x = h.x; s.z = h.z; s.y = 0; s.vx = s.vz = 0; p.hideUntil = this.t + (p === this.boy ? CHAOS.hide : this.settings.level === 'nightmare' ? NIGHTMARE.hide : HIDE_MAX);
  }
  unhide(p: MPlayer) { const s = p.st; if (s.hidden < 0) return; this.spotCd.set(s.hidden, this.t + HIDE_AGAIN); s.hidden = -1; s.x = p.hideExit.x; s.z = p.hideExit.z; }
  private flash(p: MPlayer) { if (p.flashCd > this.t || p.st.hidden >= 0) return; p.flashCd = this.t + FLASH.pause; this.stats.flashes++; this.act(p, ANIM.grab, 0.5); this.photo(p); const hit = [this.haunt, ...this.others].filter(o => o.flash(p)).length > 0; for (const f of this.players) if (Math.hypot(f.st.x - p.st.x, f.st.z - p.st.z) < 70) this.ev(f, { k: 'flash', by: p.id, x: p.st.x, z: p.st.z, hit }); }

  /** Judged before the flash drives anything away. A bot has no picture to show for it, so its flashes are not photos. */
  private photo(p: MPlayer) {
    if (p.bot) return; const best = [this.haunt, ...this.others].map(o => o.shot(p)).filter(s => !!s).map(s => ({ s, parts: score(s) })).sort((a, b) => total(b.parts) - total(a.parts))[0]; if (!best) return;
    const { s, parts } = best, tasks = TASKS.flatMap((t, i) => (t.is(s) && !(this.film.got >> i & 1) ? [i] : [])); for (const i of tasks) { this.film.got |= 1 << i; parts.push([`Mission: ${TASKS[i].name}`, PHOTO.first]); } const n = count(this.film.got); if (tasks.length && n === TASKS.length) parts.push(['All six pictures', PHOTO.all]);
    const pts = total(parts); this.film.pts += pts; p.photos++; p.points += pts; this.ev(p, { k: 'photo', of: s.of, d: Math.round(s.d * 10) / 10, hunt: s.hunt, parts, tasks });
    if (tasks.length) for (const f of this.friends) if (f !== p) this.ev(f, { k: 'toast', title: `PHOTO MISSION ${n} OF ${TASKS.length}`, text: `${p.name} got “${TASKS[tasks[tasks.length - 1]].name}”. ${pts} points for the team.`, tone: 'good' });
  }

  /** The night begins early once everybody who is here has seen enough of the opening. */
  private skipping() {
    if (this.t >= HEAD_START - 1) return; const c = this.players.filter(f => !f.bot && f.connected), n = c.filter(f => f.skip).length; if (!n) return; if (n < c.length) return this.toAll({ k: 'skip', n, of: c.length }); this.t = HEAD_START - 0.9;
  }

  action(id: string, a: { a: string; x?: number; z?: number }) {
    const p = this.get(id); if (a?.a === 'next') { const w = this.watchers.find(q => q.id === id), step = a.x === -1 ? -1 : 1; if (w) { this.turn(w, step); this.clues.show(w); } else if (p?.st.down === 2) this.turn(p, step); return; } if (a?.a === 'skip' && p && !p.skip && this.t > 1) { p.skip = true; return this.skipping(); } if (p && p === this.beast && a && !this.over && (this.t >= HEAD_START || a.a === 'shape')) return this.played(a); if (!p || this.over || p.st.frozen || !a) return; if (a.a === 'answer' && this.call) return this.answerCall(p); if (p.st.down) return;
    if (a.a === 'torch') { p.torch = !p.torch; return; } if (p === this.boy) { if (a.a === 'call') this.phone(p); else if (a.a === 'hide') this.hide(p); return; } if (a.a === 'flash') return this.flash(p); if (a.a === 'hide') return this.hide(p);
    if (a.a === 'mark' && p.markCd < this.t) { p.markCd = this.t + 1.5; const x = Number.isFinite(a.x) ? clamp(a.x!, -50, 1260) : p.st.x, z = Number.isFinite(a.z) ? clamp(a.z!, -160, 160) : p.st.z; this.toTeam({ k: 'mark', id: 'sus-' + p.id, by: p.name, x, z, kind: 'sus', ttl: 45 }); }
  }
  /** Chaos: what the shapeshifter's player does. */
  private played(a: { a: string; x?: number }) { const q = this.haunt.by; if (!q) return; if (a.a === 'vanish') q.turn(); else if (a.a === 'shape') q.shape(a.x); else if (a.a === 'hunt') q.hunt(); else if (a.a === 'call') q.call(); else if (a.a === 'torch') q.torch = !q.torch; }
  /** Chaos: Elrich sends where he is, right now. It is the only location that is not old, and the shapeshifter reads it as well. */
  private phone(p: MPlayer) {
    if (!this.searching || p.rideCd > this.t) return; p.rideCd = this.t + CHAOS.phone; this.act(p, ANIM.phone, 1.6); const e = this.lost.at, loc = this.tracker.now(this.t, e.x, e.z); this.locations.push(loc); if (this.locations.length > 12) this.locations.shift(); this.fixes.push({ t: Math.round(this.t), x: loc.x, z: loc.z }); this.nextLoc = Math.max(this.nextLoc, this.t + 15);
    for (const f of this.beast ? [...this.friends, this.beast] : this.friends) { this.ev(f, { k: 'location', loc }); this.ev(f, { k: 'toast', title: 'ELRICH SENT HIS LOCATION', text: `${loc.area}, right now.${f === this.beast ? ' They read it too.' : ' It reads this as well. Be quick.'}`, tone: 'good' }); } this.ev(p, { k: 'toast', title: 'LOCATION SENT', text: 'Your friends know where you are. So does the shapeshifter. Do not stay here.', tone: 'bad' });
  }
  chat(id: string, i: number) {
    const p = this.get(id); if (!p || p.chatCd > this.t || p.st.down === 2 || !Number.isInteger(i)) return; const H = this.haunt, fake = p === this.beast ? H.by && H.mode === 'mimic' ? H.mask : null : undefined; if (fake === null) return; const text = lines(this.settings.mode, p === this.boy || fake === ELRICH ? 'elrich' : 'runner')[i]; if (!text) return; p.chatCd = this.t + 1.2;
    if (fake) { /* with a stolen face, and a stolen voice: whoever is close hears their friend, and the friend hears nothing */ H.bubble = { text, until: this.t + 4 }; return this.aloud(p, { k: 'chat', id: fake, from: fake === ELRICH ? 'Elrich' : this.get(fake)?.name ?? '', text }, fake); } this.speak(p, text); this.ears.hear(p, HEAR.call.loud, HEAR.call.secs); this.betrayed(p, HEAR.call.loud);
  }
  /** Only for those who stand close enough to hear it. */
  private aloud(p: MPlayer, e: GameEvent, but = '') { for (const f of this.players) if (f.id !== but && (f === p || Math.hypot(f.st.x - p.st.x, f.st.z - p.st.z) < CHAOS.voice + 5)) this.ev(f, e); }
  /** Chaos: the friends have each other on the phone. Elrich has only his own voice until they found him, and the shapeshifter has to be near to listen. */
  private speak(p: MPlayer, text: string) {
    p.bubble = { text, until: this.t + 4 }; if (p === this.boy) { const e: GameEvent = { k: 'chat', id: ELRICH, from: 'Elrich', text }; return this.lost.found ? this.toFriends(e) : this.aloud(p, e); } const e: GameEvent = { k: 'chat', id: p.id, from: p.name, text }; this.toTeam(e);
    for (const f of [this.boy, this.beast]) if (f && ((f === this.boy && this.lost.found) || Math.hypot(f.st.x - p.st.x, f.st.z - p.st.z) < CHAOS.voice + 5)) this.ev(f, e);
  }
  /** Chaos: a voice in the dark tells the shapeshifter's player where Elrich is, as far as it hears tonight. The friends are on its map anyway. */
  betrayed(p: MPlayer, loud: number) { const b = this.beast; if (!b || p !== this.boy || this.lost.found || this.markAt > this.t || Math.hypot(p.st.x - b.st.x, p.st.z - b.st.z) > this.ears.range(loud)) return; this.markAt = this.t + 4; this.ev(b, { k: 'mark', id: 'noise', by: 'A voice', x: Math.round(p.st.x + (Math.random() - 0.5) * 8), z: Math.round(p.st.z + (Math.random() - 0.5) * 8), kind: 'sus', ttl: 14 }); } private markAt = 0;
  private calls: { at: number; p: MPlayer; of: MPlayer }[] = [];
  /** The medic answers a moment after somebody falls, unless one of the two has come to harm or good since. */
  private answer() { while (this.calls.length && this.calls[0].at <= this.t) { const { p, of } = this.calls.shift()!; if (!p.st.down && p.connected && of.st.down === 1 && !of.help) this.speak(p, MEDIC_SAYS.coming); } }

  // ---------- knocked down, helped up, taken ----------
  knock(p: MPlayer, by?: string) {
    if (p.st.down || p.safeUntil > this.t || this.over) return; this.unhide(p); this.getOff(p); const s = p.st; s.down = 1; s.ride = 0; s.vx = s.vz = 0; p.bleed = DOWN.bleed[Math.min(p.downs, DOWN.bleed.length - 1)] * (this.settings.level === 'nightmare' ? NIGHTMARE.bleed : 1); p.downs++; p.hold2 = null; p.help = 0; p.hold = { anim: -1, until: 0 }; this.stats.knocks++; if (this.dawn && this.friends.length < 3) for (const q of this.friends) if (q !== p) q.safeUntil = Math.max(q.safeUntil, this.t + DAWN.pair); this.falls.push({ t: Math.round(this.t), x: Math.round(s.x), z: Math.round(s.z) }); const medic = this.friends.find(f => f.role === 'medic' && f !== p && !f.st.down); if (medic) this.calls.push({ at: this.t + 1.8, p: medic, of: p });
    this.ev(p, { k: 'scare', s: 'down', ...(by ? { by } : {}) }); if (this.beast) { this.ev(this.beast, { k: 'down', id: p.id }); this.ev(this.beast, { k: 'toast', title: `${p.name.toUpperCase()} IS DOWN`, text: `Keep the others away for ${Math.round(p.bleed)} seconds, and they are yours.`, tone: 'good' }); } for (const f of this.side) if (f !== p) { this.ev(f, { k: 'down', id: p.id }); this.ev(f, { k: 'toast', title: `${p.name.toUpperCase()} IS DOWN`, text: `Hold E next to them. ${Math.round(p.bleed)} seconds before it comes back for them.`, tone: 'bad' }); }
  }
  private carryOff(p: MPlayer) { const s = p.st; s.down = 2; s.frozen = true; p.bleed = 0; this.stats.taken++; this.ev(p, { k: 'scare', s: 'taken' }); this.toAll({ k: 'taken', id: p.id }); for (const f of this.side) if (f !== p) this.ev(f, { k: 'toast', title: `${p.name.toUpperCase()} WAS TAKEN`, text: this.dawn ? 'Ring the bell at the lamp, and they come back.' : this.lost.found ? 'Keep Elrich moving.' : f === this.boy ? 'If the others find you, they come back.' : 'Find Elrich. Wherever he is, they are too.', tone: 'bad' }); }
  /** Holding E: a fallen friend comes first, then the hiding place in front of you. */
  private hands() {
    this.answer();
    for (const f of this.friends) f.help = 0;
    for (const f of this.side) {
      const s = f.st; if (!(f.b & BTN.interact) || s.frozen || s.down || s.hidden >= 0 || s.bike >= 0 || !f.connected || Math.hypot(s.vx, s.vz) > 1.2) { /* a hiccup of the connection is not a hand that let go */ if (f.hold2 && f.hold2.p > 0 && f.idle > 0 && f.idle < 45 && !s.down && f.connected) { const q = this.get(f.hold2.mate); if (q?.st.down === 1) q.help = Math.max(q.help, f.hold2.p); } else f.hold2 = null; continue; }
      const mate = this.fallen(f); if (mate) { if (f.hold2?.mate !== mate.id) f.hold2 = { spot: -1, mate: mate.id, p: 0 }; if (f.role === 'medic' && !f.hold2.p && f.careCd <= this.t) { f.careCd = this.t + 6; this.speak(f, Math.max(this.haunt.fear(f), ...this.others.map(o => o.fear(f))) > 0.45 ? MEDIC_SAYS.light : MEDIC_SAYS.still); } f.hold2.p += DT / (f.role === 'medic' ? DOWN.medic : DOWN.revive); mate.help = Math.max(mate.help, f.hold2.p); this.act(f, ANIM.search, 0.3); if (f.hold2.p >= 1) { f.hold2 = null; f.revives++; this.stats.revives++; this.raise(mate, mate.st.x, mate.st.z); this.toFriends({ k: 'up', id: mate.id, by: f.name }); if (f.role === 'medic') this.speak(f, f.revives % 2 ? MEDIC_SAYS.up : MEDIC_SAYS.okay); } continue; }
      const h = this.nearHide(f); if (h < 0 || !this.searching || f === this.boy || this.nearBike(f) >= 0) { f.hold2 = null; continue; } if (f.hold2?.spot !== h) f.hold2 = { spot: h, mate: '', p: 0 }; if (f.hold2.p < 0) continue; f.hold2.p += DT / (f.role === 'expert' ? SEARCH_TIME_EXPERT : SEARCH_TIME); this.act(f, ANIM.search, 0.3);
      if (f.hold2.p >= 1) { this.stats.searches++; f.searches++; f.hold2.p = -1; if (this.lost.st.hidden === h) { this.find(f); continue; } this.ev(f, { k: 'toast', text: this.world.hides[h].shop ? pick(['The shutter is half open. Nobody inside.', 'A radio is playing to an empty shop.']) : pick(['Nothing. It is still warm in here.', 'Empty. Scratches on the inside.', 'Only a school bag. It is not his.', 'Nobody. You hear breathing anyway.']), tone: 'info' }); }
    }
    for (const f of this.side) { if (f.st.hidden >= 0 && f.hideUntil < this.t && (f !== this.boy || this.lost.by)) { this.unhide(f); this.ev(f, { k: 'toast', text: 'Something breathes next to you. Out!', tone: 'bad' }); } if (f.st.down === 1 && !f.help && (f.bleed -= DT) <= 0) this.carryOff(f); }
  }

  // ---------- dad & location ----------
  dadCalls() { const c = this.friends.filter(f => f.connected && f.st.down < 2); if (!c.length) return; const p = pick(c); this.call = { until: this.t + 9, to: p.id }; this.ev(p, { k: 'call', ms: 9000 }); for (const f of this.friends) if (f !== p) this.ev(f, { k: 'toast', title: 'DAD CALLING', text: `Elrich's dad is calling ${p.name}...`, tone: 'dad' }); if (p.bot) this.call.until = this.t + 2.5; }
  private answerCall(p: MPlayer) { if (this.call!.to !== p.id) return; this.call = null; this.ev(p, { k: 'callEnd' }); this.shareLocation(); }
  shareLocation(extra = 0) {
    const loc = this.tracker.share(this.t, extra); if (!loc) return; this.stats.locationUpdates++; this.fixes.push({ t: Math.round(this.t), x: loc.x, z: loc.z }); this.locations.push(loc); if (this.locations.length > 12) this.locations.shift(); this.nextLoc = this.t + LOCATION_INTERVAL;
    for (const f of this.friends) this.ev(f, { k: 'location', loc: f.role === 'tracker' ? { ...loc, ...this.tracker.clues(loc) } : loc }); if (this.beast) { this.ev(this.beast, { k: 'location', loc }); this.ev(this.beast, { k: 'toast', title: 'THEY GOT A LOCATION', text: `${loc.area}. It is ${Math.round(this.t - loc.at)} seconds old, and you read it too.`, tone: 'dad' }); }
    this.toTeam({ k: 'toast', title: this.stats.locationUpdates === 1 ? 'LOCATION RECEIVED FROM DAD' : pick(['LOCATION UPDATED', 'DAD IS TRYING HIS BEST', 'ELRICH MAY HAVE MOVED']), text: `${loc.area}. This location is ${Math.round(this.t - loc.at)} seconds old.`, tone: 'dad' });
  }

  // ---------- simulation ----------
  tick() {
    if (this.over) return; this.t += DT; this.ticks++;
    if (this.t >= HEAD_START && this.t - DT < HEAD_START) { for (const f of this.players) f.st.frozen = false; this.toAll({ k: 'phase', p: 'go' }); }
    this.road.step(this.t, DT, this.onRoad()); for (const p of this.players) { if (!p.connected) { p.gone += DT; if (p.gone < 0.1) p.inputs = []; continue; } this.drive(p); if (this.over) return; } for (const p of this.side) if (p.st.back) this.carried(p);
    if (this.rain) this.storm(); this.ears.tick(); if (this.dawn) { if (this.t >= HEAD_START) { this.hours(); this.drain(); this.tracks(); } } else { this.lost.tick(); this.clues.tick(); } this.haunt.tick(); for (const o of this.others) o.tick(); this.hands(); if (this.over) return; if (!this.dawn) { if (this.ticks % 3 === 0) { this.perceive(); if (this.chaos) this.faces(); } const e = this.lost.at; this.tracker.record(this.t, e.x, e.z, this.lost.st.yaw); } if (this.ticks % (REPLAY_STEP * 30) === 1) this.log();
    if (this.searching) { if (this.call && this.call.until < this.t) { const p = this.get(this.call.to); this.call = null; if (p) this.ev(p, { k: 'callEnd' }); this.shareLocation(); } if (!this.call && this.t >= this.nextLoc) { if (this.stats.locationUpdates % 3 === 0) { this.nextLoc = this.t + LOCATION_INTERVAL; this.dadCalls(); } else this.shareLocation(); } }
    this.director.tick(); const here = this.friends.filter(f => f.connected);
    const left = this.dawn ? 'Everybody went home.' : 'The whole search team went home.'; if (!here.length) { if (this.friends.every(f => f.bot || f.gone > RECONNECT_GRACE)) this.finish('none', left); }
    else if (here.every(f => f.st.down === 2 || (f.st.down && !(this.boy && this.lost.by)))) return this.finish('anomaly', this.friends.length > 1 ? 'Nobody was left standing to help the others up.' : 'You were alone, and nobody came.');
    if (this.players.every(f => f.bot || f.gone > RECONNECT_GRACE) && this.players.some(f => !f.bot)) return this.finish('none', left);
    if (this.clock <= 0 && this.dawn) { const n = this.up.length; return this.finish('friends', n === this.friends.length ? 'The first train is coming. All of you are getting on it.' : `The first train is coming. ${n} of ${this.friends.length} of you are getting on it.`); } if (this.clock <= 0) return this.finish('anomaly', this.lost.found ? 'You had him by the hand. You were too slow.' : 'It found Elrich before you did.'); if (this.ticks % SNAPSHOT_EVERY === 0) this.broadcast();
  }
  /** A bolt every now and then: for a moment everybody sees the whole street, and whatever stands in it. One that strikes close by takes the street lights with it. */
  private storm() {
    if (this.t < this.nextBolt) return; const [a, b] = RAIN.bolt, near = Math.random(), H = this.haunt; this.nextBolt = this.t + a + Math.random() * (b - a); this.shine = this.t + RAIN.shine; this.toAll({ k: 'bolt', near: Math.round(near * 100) / 100 });
    if (!H.here && H.phase > 1 && Math.random() < 0.4) this.director.events.glimpse(); if (near > 0.8 && H.phase > 1) this.toAll({ k: 'blackout', ms: 6000 });
  }
  private log() { const r = Math.round, e = this.lost.at; if (!this.dawn) this.path.push(r(e.x), r(e.z)); if (this.chaos) this.prowl.push(r(this.haunt.st.x), r(this.haunt.st.z)); for (const p of this.friends) p.path.push(r(p.st.x), r(p.st.z)); }
  /** Seconds between the opening and the end. */ get length() { return lengthOf(this.settings); }
  get clock() { return this.length - Math.max(0, this.t - HEAD_START); }
  /** Server-side sight test. Its result decides whether a player's client is sent Elrich's model at all. */
  private perceive() {
    const q = this.noticed(this.lost.st, f => { f.seesUntil = this.t + 0.35; }), dt = DT * 3; if (this.lost.found) { this.alert = 100; return; }
    if (q.gain > 0) { this.alert = Math.min(100, this.alert + q.gain * dt); this.lastSeen = this.t; } else if (this.t - this.lastSeen > 1.4) this.alert = Math.max(0, this.alert - 13 * dt); if (this.alert >= 100 && q.seer) { if (this.t > this.spottedUntil) this.sighting(q.seer); this.spottedUntil = this.t + 5; }
  }
  /** Players hear exactly the same for Elrich and for the thing that looks like him. */
  sighting(seer: MPlayer) { this.toTeam(this.dawn ? { k: 'toast', title: 'SOMEBODY IS STANDING THERE', text: `${seer.name} says it is Elrich. But Elrich is at home.`, tone: 'bad' } : { k: 'toast', title: 'ELRICH SPOTTED!', text: `${seer.name} can see him. Be sure it is him.`, tone: 'good' }); }
  /** Who can see this body, and how fast the one with the best view is recognising it. The same test for Elrich and his double. */
  noticed(e: SelfState, saw?: (f: MPlayer) => void) {
    let gain = 0, seer: MPlayer | null = null; for (const f of this.friends) {
      if (f.st.frozen || !f.connected || e.hidden >= 0) continue; const dx = e.x - f.st.x, dz = e.z - f.st.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(Math.atan2(dx, dz), f.camYaw)), bolt = this.shine > this.t, lit = bolt || (this.shining(f) && off < 0.5); if (d > (lit ? VIEW_RANGE : DARK_RANGE) * (this.rain && !bolt ? RAIN.sight : 1)) continue; const eye = f.st.y + (f.st.down ? 0.5 : 1.6);
      if (this.world.raycast(f.st.x, eye, f.st.z, e.x, e.y + 1.2, e.z) < 1 && this.world.raycast(f.st.x, eye, f.st.z, e.x, e.y + 1.68, e.z) < 1) continue; saw?.(f); if (off < 0.95) { const g = Math.pow(1 - d / 64, 1.4) * 95 * (lit ? 1 : 0.5); if (g > gain) { gain = g; seer = f; } }
    } return { gain, seer: seer as MPlayer | null };
  }
  // ---------- Chaos: who is who ----------
  /** Who can see whom, as `viewer|seen`, until when. The friend that nobody is, is `~`. */ private views = new Map<string, number>(); /** For whom a friend goes by the second of their two ids. */ private swaps = new Set<string>();
  private canSee(v: MPlayer, s: SelfState) { const d = Math.hypot(s.x - v.st.x, s.z - v.st.z); if (d < CHAOS.know) return true; const eye = v.st.y + (v.st.down ? 0.5 : 1.6); return d < CHAOS.sight && (this.world.raycast(v.st.x, eye, v.st.z, s.x, s.y + 1.2, s.z) >= 1 || this.world.raycast(v.st.x, eye, v.st.z, s.x, s.y + 1.68, s.z) >= 1); }
  /** A friend can be somebody else. So nobody is told where a friend is whom they cannot see, except when that friend has fallen, and a friend and their double come with the same two ids, dealt out anew for everybody who sees neither. */
  private faces() {
    const H = this.haunt, X = H.mode === 'mimic' && H.mask !== ELRICH ? H.mask : '', B = this.beast; if (B) { B.seesUntil = H.by?.spies() ? this.t + 0.35 : B.seesUntil; }
    for (const v of this.side) { if (v.st.down === 2) continue; for (const q of this.friends) { if (q === v) continue; const k = v.id + '|' + q.id; /* dealt before either of them comes into sight */ if (!this.sees(v, q) && !(X === q.id && this.fooled(v))) { if (X === q.id && Math.random() < 0.5) this.swaps.add(k); else this.swaps.delete(k); } if (q.st.down < 2 && this.canSee(v, q.st)) this.views.set(k, this.t + 0.5); } if (X && this.canSee(v, H.st)) this.views.set(v.id + '|' + TWIN, this.t + 0.5); }
  }
  private sees(v: MPlayer, q: MPlayer) { return v === q || q.st.down === 1 || this.opening || (this.views.get(v.id + '|' + q.id) ?? -1) > this.t; }
  private fooled(v: MPlayer) { return (this.views.get(v.id + '|' + TWIN) ?? -1) > this.t; }
  /** Everybody's friends, as this player may know them. */
  private mates(p: MPlayer, v: MPlayer): EntityState[] {
    const B = this.beast, out = this.friends.filter(q => q !== p && q.st.down < 2 && (!this.chaos || (p === B ? q.st.hidden < 0 : this.sees(v, q)))).map(q => ({ ...this.mate(q), ...(this.chaos && this.swaps.has(v.id + '|' + q.id) ? { id: q.id + TWIN } : {}) })), H = this.haunt;
    if (this.chaos && p !== B && H.mode === 'mimic' && H.mask !== ELRICH && this.fooled(v)) out.push({ ...this.ent(this.swaps.has(v.id + '|' + H.mask) ? H.mask : H.mask + TWIN, H.st, H.anim, H.bubble), ...(H.by ? H.by.torch : true) ? { torch: true } : {} }); return this.chaos ? out.sort((a, b) => (a.id < b.id ? -1 : 1)) : out;
  }
  /** Swaps the two ids at random, but never while somebody is looking at Elrich. */
  shuffle() { if (!this.friends.some(f => f.seesUntil > this.t)) this.twin = Math.random() < 0.5; }

  // ---------- output ----------
  animOf(p: MPlayer): number {
    const s = p.st; if (s.down) return ANIM.down; if (s.bike >= 0) return s.back ? ANIM.pillion : ANIM.bike; if (p.hold.until > this.t) return p.hold.anim; if (s.frozen) return ANIM.folded; if (s.hidden >= 0) return ANIM.hide; if (s.ride > 0) return ANIM.ride; if (!s.ground) return ANIM.jump; const v = Math.hypot(s.vx, s.vz);
    if (p.b & BTN.crouch) return v > 0.4 ? ANIM.crouchWalk : ANIM.crouchIdle; if (v < 0.4) return ANIM.idle; if (s.tired) return ANIM.tired; return v < 2.3 ? ANIM.walk : v < 5.4 ? ANIM.jog : ANIM.sprint;
  }
  private ent(id: string, s: SelfState, anim: number, bubble?: { text: string; until: number } | null): EntityState { const r = (v: number) => Math.round(v * 100) / 100; return { id, x: r(s.x), y: r(s.y), z: r(s.z), yaw: r(s.yaw), anim, ...(bubble && bubble.until > this.t ? { bubble: bubble.text } : {}) }; }
  prompt(p: MPlayer): string | undefined {
    if (p.st.frozen || p.st.down) return; if (p === this.beast) { const H = this.haunt, h = H.here && H.mode !== 'hunt' ? this.nearHide(p) : -1; return h >= 0 ? 'HOLD E  Reach into the ' + this.world.hides[h].label.replace(/^(behind|under|inside|in) (the |a |an )?/, '') : undefined; } if (p.st.hidden >= 0) return 'E  Come out'; if (p.st.bike >= 0) return Math.hypot(p.st.vx, p.st.vz) > 2 ? undefined : this.lost.leader === p && this.lost.on < 0 && !this.lost.by ? 'Wait. Elrich is getting on' : 'E  Get off the bike'; const m = this.fallen(p); if (m) return `HOLD E  Help ${m.name} up`; if (this.atDoor(p)) { const late = this.waiting(); return late.length ? `Wait here for ${names(late)}` : 'E  Ring the doorbell'; } if (p === this.boy) { if (this.trap(p)) return `E  Take ${this.get(this.haunt.mask)!.name}’s hand`; const q = this.hand(p); if (q) return `E  Take ${q.name}’s hand`; } else if (this.trap(p) || this.lost.reachable(p)) return 'E  Take Elrich’s hand'; const c0 = this.searching && p !== this.boy ? this.clues.near(p) : -1; if (c0 >= 0) return `E  Pick up ${CLUES[this.clues.list[c0].kind][0]}`; const T = this.nearShrine(p); if (T) return T.id === this.lamp ? 'E  Ring the bell at the lamp' : 'E  Ring the temple bell'; const k = this.nearBike(p); if (k >= 0) return this.bikes[k].by ? `E  Sit behind ${this.get(this.bikes[k].by)!.name}` : this.lost.leader === p ? 'E  Ride the bike with Elrich' : 'E  Ride the bike';
    const h = this.nearHide(p); if (h >= 0) return this.lost.leader === p && !this.lost.by ? undefined : (this.searching && p !== this.boy ? 'HOLD E  Search ' + this.world.hides[h].label + '  or  ' : '') + 'H  Hide here'; const s = this.nearStall(p); if (s && this.stocked(s)) return 'E  Take the batteries'; if (s && p.chaiCd < this.t) return `E  ${SNACK[s.kind]}`; if (this.lost.found || p === this.boy) return; if (this.nearAuto(p) && p.st.ride <= 0) return p.rideCd > this.t ? undefined : 'E  Take an auto'; if (this.searching && this.nearCam(p) && p.camCd < this.t) return 'E  Check the CCTV camera'; return;
  }
  private mate(q: MPlayer): EntityState { return { ...this.ent(q.id, q.st, this.animOf(q), q.bubble), ...(this.shining(q) ? { torch: true } : {}), ...(q.st.down ? { down: Math.ceil(q.bleed) } : {}), ...(q.st.back ? { on: this.bikes[q.st.bike].by } : {}) }; }
  /** Per-recipient snapshot: filtering happens here, on the server, before anything is serialised. */
  snapshotFor(p: MPlayer): Snapshot {
    const gone = p.st.down === 2 ? this.follow(p) : null, ents: EntityState[] = this.mates(p, gone ?? p); ents.push(...this.unknown(gone ?? p)); const cars = this.road.near((gone ?? p).st.x, (gone ?? p).st.z);
    const s = p.st, H = this.haunt, e = this.lost.at, r = (v: number) => Math.round(v * 100) / 100; /* fifteen of these go out every second: no digits that nobody can see */ return { t: r4(this.t), ack: p.ack, self: { ...s, x: r4(s.x), y: r4(s.y), z: r4(s.z), vx: r4(s.vx), vy: r4(s.vy), vz: r4(s.vz), yaw: r4(s.yaw), stamina: r4(s.stamina), ride: r4(s.ride), fuel: r4(s.fuel), anim: this.animOf(p) }, ents, clock: Math.max(0, Math.round(this.clock)), head: r(Math.max(0, HEAD_START - this.t)), escort: this.lost.found, prompt: this.prompt(p), torch: p === this.beast ? H.mode === 'mimic' && !!H.by?.torch : this.shining(p), film: this.film, ...(this.chaos ? { chaos: { lives: this.lives, ...(this.friends.some(f => f.st.down === 2) ? { out: this.friends.filter(f => f.st.down === 2).map(f => f.id) } : {}), ...(p === this.boy ? { phone: r(Math.max(0, p.rideCd - this.t)) } : {}), ...(p === this.beast && H.puppet ? { me: H.puppet.hud() } : {}) } } : {}), ...(this.dawn ? { dawn: { lamp: this.lamp, power: Math.ceil((gone ?? p).power), cells: this.full } } : {}), ...(gone ? { eye: gone.id } : {}), ...(cars ? { cars } : {}),
      friend: { hold: p.hold2 ? r(clamp(p.hold2.p, 0, 1)) : 0, ...(p.hold2 ? { what: p.hold2.mate ? 'revive' as const : 'search' as const } : {}), flashCd: r(Math.max(0, p.flashCd - this.t)), gateBlocked: p.gate, gateOpen: this.gateOpen, hideLeft: s.hidden >= 0 ? r(Math.max(0, p.hideUntil - this.t)) : 0, left: s.down === 1 ? r(Math.max(0, p.bleed)) : 0, help: r(p.help), fear: r(Math.max(H.fear(p), ...this.others.map(o => o.fear(p)))), phase: H.phase, hunted: (H.mode === 'hunt' && H.target === p) || this.others.some(o => o.hunting(p)), noise: Math.round(clamp(p.noise / 5, 0, 1) * 50) / 50, lead: this.lost.leader === p, home: this.lost.found ? Math.round(this.nav.distAt(this.field, e.x, e.z)) : 0 } };
  }
  /** A spectator sees what the player they watch sees, and that player from outside. For themselves they are nobody: like somebody who was taken. */
  snapshotOver(w: { of: string }): Snapshot {
    const f = this.follow(w), s = this.snapshotFor(f), { x, y, z, yaw } = s.self; return { ...s, ack: 0, ents: f.st.down < 2 ? [this.mate(f), ...s.ents] : s.ents, prompt: undefined, torch: false, eye: f.id, self: { ...s.self, x, y, z, yaw, vx: 0, vy: 0, vz: 0, stamina: 100, tired: false, frozen: true, hidden: -1, ride: 0, bike: -1, back: false, fuel: 0, down: 2 }, friend: { ...s.friend, hold: 0, what: undefined, flashCd: 0, gateBlocked: false, hideLeft: 0, left: 0, help: 0, noise: 0 } };
  }
  /** Elrich, his double and the anomaly, each only while this player can see them. Ids and order say nothing about which Elrich is real. */
  private unknown(f: MPlayer): EntityState[] {
    if (f.st.frozen && f.st.down < 2 && f !== this.beast) return []; const E = this.lost, H = this.haunt, out: EntityState[] = []; if (f !== this.boy && E.st.hidden < 0 && f.seesUntil > this.t) out.push({ ...this.ent(this.twin && f !== this.beast ? ELRICH + TWIN : ELRICH, E.st, E.anim, E.by ? E.by.bubble : E.bubble), ...(E.by?.torch ? { torch: true } : {}), spotted: this.spottedUntil > this.t || E.found, ...(E.on >= 0 ? { on: this.bikes[E.on].by } : {}) });
    if (f !== this.beast && H.shows(f)) { if (H.mode === 'mimic') { if (H.mask === ELRICH && Math.hypot(H.st.x - f.st.x, H.st.z - f.st.z) < VIEW_RANGE) out.push({ ...this.ent(this.twin ? ELRICH : ELRICH + TWIN, H.st, H.anim, H.bubble), ...(H.by?.torch ? { torch: true } : {}), spotted: H.believed > this.t }); } else out.push({ ...this.ent(ANOMALY, H.st, H.anim), ...(H.mode === 'hunt' ? { rage: true } : {}) }); } for (const o of this.others) if (o.shows(f)) out.push({ ...this.ent(o.id, o.st, o.anim), ...(o.angry ? { rage: true } : {}) }); return out.sort((a, b) => a.id.length - b.id.length);
  }
  private broadcast() { for (const p of this.players) if (!p.bot && p.connected) this.send(p.id, 'snap', this.snapshotFor(p)); for (const w of this.watchers) this.send(w.id, 'snap', this.snapshotOver(w)); }
  /** The team still has to photograph this. */
  wanted(of: 'mimic' | 'lady' | 'still') { return !this.friends.every(f => f.bot) && !(this.film.got >> TASKS.findIndex(t => t.is({ of, d: 20, off: 0, hunt: false })) & 1); }
  /** A few titles from what each person really did. */
  private awards(): MatchResult['awards'] {
    const out: MatchResult['awards'] = [], top = (k: 'far' | 'clues' | 'lamps' | 'searches' | 'revives' | 'burned' | 'downs' | 'points') => this.friends.reduce((a, b) => (b[k] > a[k] ? b : a)), add = (p: MPlayer, title: string, why: string) => { if (!out.some(o => o.name === p.name)) out.push({ name: p.name, title, why }); }, times = (n: number) => (n === 1 ? 'once' : n + ' times');
    const B = this.beast, E = this.boy, s = this.stats; if (B) add(B, 'Face Thief', s.fooled ? `${s.fooled === 1 ? 'one of them' : s.fooled + ' of them'} took its hand` : `caught somebody ${times(s.knocks + s.grabs)}`); if (E) add(E, s.grabs ? 'Slipped Away' : 'Never Caught', s.grabs ? `was caught ${times(s.grabs)}` : 'it did not catch Elrich once');
    const a = top('revives'), b = top('burned'), c = top('downs'), d = top('searches'), e = top('far'), g = top('points'); const l = top('lamps'); if (l.lamps) add(l, 'Lamp Keeper', `reached ${l.lamps} ${l.lamps === 1 ? 'lamp' : 'lamps'} in time`); if (a.revives) add(a, 'Guardian Angel', `got somebody back up ${times(a.revives)}`); if (b.burned > 1.5) add(b, 'Torch Bearer', `held the light on it for ${Math.round(b.burned)} seconds`); if (g.photos) add(g, 'Night Photographer', `took ${g.photos} ${g.photos === 1 ? 'photo' : 'photos'} worth ${g.points} points`); const h = top('clues'); if (h.clues) add(h, 'Reads The Ground', `found ${h.clues} of the things Elrich lost`); if (c.downs) add(c, 'Its Favourite', `knocked down ${times(c.downs)}`); if (d.searches) add(d, 'Dustbin Inspector', `searched ${d.searches} hiding ${d.searches === 1 ? 'place' : 'places'}`); add(e, 'Marathon Runner', `covered ${Math.round(e.far)} m`); return out;
  }
  finish(winner: MatchResult['winner'], reason: string) {
    if (this.over) return; this.log(); this.broadcast(); this.over = true; const s = this.stats, last = this.falls[this.falls.length - 1]; s.time = Math.round(this.t); s.distanceKm = Math.round(Math.max(...this.friends.map(f => f.far)) / this.D0 * DISPLAY_KM * 10) / 10;
    const won = winner === 'friends', stood = this.up.find(f => !f.bot) ?? this.up[0]; const r: MatchResult = this.result = { ...(this.dawn ? { dawn: { secs: Math.round(clamp(this.t - HEAD_START, 0, this.length)), of: this.hour + 1, level: this.settings.level ?? 'normal' } } : {}), winner, reason, stats: s, alive: this.up.map(f => f.id), ...(this.chaos ? { chaos: { shifter: this.beast?.id ?? null, elrich: this.boy?.id ?? null, lives: this.lives } } : {}), names: Object.fromEntries([...(this.dawn ? [] : [['elrich', this.boy?.name ?? ROLES.elrich.name]]), ...(this.chaos ? [['shifter', this.beast?.name ?? ROLES.shifter.name]] : []), ...this.friends.map(p => [p.role, p.name])]), at: this.dawn && stood ? { x: stood.st.x, z: stood.st.z } : won || !last ? { x: this.lost.at.x, z: this.lost.at.z } : { x: last.x, z: last.z }, paths: Object.fromEntries([...(this.dawn ? [] : [['elrich', this.path] as [string, number[]]]), ...(this.chaos ? [['shifter', this.prowl] as [string, number[]]] : []), ...this.friends.map(p => [p.role, p.path] as [string, number[]])]), fixes: this.fixes, spots: this.falls, awards: this.awards(), film: { ...this.film, by: this.friends.filter(p => p.photos).sort((a, b) => b.points - a.points).map(p => ({ id: p.id, name: p.name, n: p.photos, pts: p.points })) } };
    for (const p of [...this.players.filter(q => !q.bot), ...this.watchers]) this.send(p.id, 'result', r); this.onEnd(r);
  }
}
const names = (l: MPlayer[]) => l.map(f => f.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
export const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const SNACK: Record<string, string> = { chai: 'Cutting chai', panipuri: 'Panipuri', juice: 'Sugarcane juice', vadapav: 'Vada pav', fruit: 'Two bananas', paan: 'Meetha paan' };
