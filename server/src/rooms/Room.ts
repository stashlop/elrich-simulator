import { CREW, FRIEND_ROLES, LEVELS, SEATS, SPECTATORS, type RoleId } from '../../../shared/constants';
import { CHAOS, deal, isPart, rolesIn, unfit } from '../../../shared/chaos';
import type { Ack, LobbyPlayer, LobbyState, Look, RoomSettings } from '../../../shared/types';
import { MODES } from '../../../shared/dawn';
import { older, REACH_DEFAULT, REACH_RAIN, REACHES, SPEECH } from '../../../shared/speech';
import { Match } from '../gameplay/Match';

export interface Member extends LobbyPlayer { token: string; leftAt: number; /** People who hear this one on a line of their own. */ lines: Set<string>; /** What this person's game was last told about who may hear them. */ ears: string | null }
export type Emit = (playerId: string, ev: string, data: unknown) => void;
const BOTS = ['Bunty', 'Pappu', 'Chintu', 'Golu', 'Monty'];
const BOT_LOOK: Look = { skin: 1, hair: 0, hairColor: '#14100d', top: 0, topColor: '#5b6b7a', topAccent: '#e8e2d5', pattern: 1, bottom: 0, bottomColor: '#30343c', shoeColor: '#d9d4c8', beard: 0, glasses: 0, bag: false, build: 0, who: 0 };

/** Allowlist of what other players may learn about a member. Session tokens never leave the server. */
const publicPlayer = (m: Member) => ({ id: m.id, name: m.name, role: m.role, ready: m.ready, host: m.host, connected: m.connected, bot: m.bot, look: m.look, ...(m.mic ? { mic: true } : {}) });

const fresh = (m: Pick<Member, 'id' | 'name' | 'look' | 'token'>): Member => ({ id: m.id, name: m.name, look: m.look, token: m.token, role: null, ready: false, host: false, connected: true, bot: false, leftAt: 0, lines: new Set(), ears: null });

export class Room {
  members: Member[] = []; /** People who came after all the seats were taken, or who would rather watch. */ watchers: Member[] = []; phase: LobbyState['phase'] = 'lobby'; match: Match | null = null; touched = Date.now(); rounds = 0; private endedAt = 0;
  settings: RoomSettings = { difficulty: 'normal', time: 'night', minutes: 15, destination: 0, bots: false, reach: REACH_DEFAULT };
  constructor(readonly code: string, private emit: Emit) {}

  get humans() { return this.members.filter(m => !m.bot); }
  /** Every person in the room, whether they play or watch. */
  get everyone() { return [...this.humans, ...this.watchers]; }
  state(): LobbyState { return { code: this.code, phase: this.phase, settings: this.settings, players: this.members.map(publicPlayer), watchers: this.watchers.map(w => ({ id: w.id, name: w.name, connected: w.connected, ...(w.mic ? { mic: true } : {}) })) }; }
  sync() { this.touched = Date.now(); const s = this.state(); for (const m of this.everyone) if (m.connected) this.emit(m.id, 'lobby', s); }

  /** The name somebody has in this room. Two people with the same one would be hard to tell apart, so the second gets a number. */
  name(n: string, me?: Member) { const taken = new Set(this.everyone.filter(m => m !== me).map(m => m.name.toLowerCase())); let s = n; for (let i = 2; taken.has(s.toLowerCase()); i++) s = `${n.slice(0, 13)} ${i}`; return s; }
  add(m: Pick<Member, 'id' | 'name' | 'look' | 'token'>): Ack {
    const watch = this.watchers.length < SPECTATORS ? { watch: true as const } : {};
    if (this.phase !== 'lobby') return { ok: false, error: 'This match has already started.', ...watch };
    if (this.humans.length >= SEATS) return { ok: false, error: `This room is full (${SEATS} of ${SEATS}).`, ...watch };
    this.members = this.members.filter(b => !b.bot); this.members.push(fresh({ ...m, name: this.name(m.name) })); this.seatHost(); /* the host may have dropped out a moment ago */ this.sync(); return { ok: true, code: this.code };
  }
  /** Comes in to watch, at any time: before a match, in the middle of one or after it. */
  bench(m: Pick<Member, 'id' | 'name' | 'look' | 'token'>): Ack {
    if (this.watchers.length >= SPECTATORS) return { ok: false, error: 'This room is full, and so are the places for spectators.' };
    const w = fresh({ ...m, name: this.name(m.name) }); this.watchers.push(w); this.sync(); this.catchUp(w); return { ok: true, code: this.code };
  }
  /** Between matches players and spectators can change places. */
  seat(id: string, play: boolean) {
    if (this.phase !== 'lobby') return; const from = play ? this.watchers : this.members, m = from.find(p => p.id === id && !p.bot); if (!m) return;
    if (play ? this.humans.length >= SEATS : this.watchers.length >= SPECTATORS || this.humans.length < 2) return; // the last player stays: somebody has to start the match
    if (play) { this.watchers = this.watchers.filter(p => p !== m); this.members.push(fresh(m)); } else { this.members = this.members.filter(p => p !== m); this.watchers.push(fresh(m)); } this.seatHost(); this.sync();
  }
  remove(id: string) {
    if (this.watchers.some(p => p.id === id)) { this.watchers = this.watchers.filter(p => p.id !== id); this.match?.dismiss(id); return this.sync(); }
    const m = this.members.find(p => p.id === id); if (!m) return; this.members = this.members.filter(p => p !== m); this.match?.setConnected(id, false);
    this.seatHost(); if (this.phase === 'results' && !this.humans.length) return this.toLobby(); this.sync();
  }
  /** Whoever is here can always start the game: the host is a connected player as long as there is one. */
  private seatHost() { if (this.humans.some(p => p.host && p.connected)) return; const n = this.humans.find(p => p.connected); if (n) { for (const p of this.humans) p.host = false; n.host = true; } }
  /** Only the host can pass that on, between matches, to somebody who is here. */
  makeHost(id: string, to: string) { const m = this.members.find(p => p.id === id), n = this.humans.find(p => p.id === to); if (!m?.host || !n?.connected || n === m || this.phase !== 'lobby') return; m.host = false; n.host = true; m.ready = n.ready = false; this.sync(); }
  disconnect(id: string) { const m = this.everyone.find(p => p.id === id); if (!m) return; m.connected = false; m.leftAt = Date.now(); if (this.phase === 'lobby') m.ready = false; this.match?.setConnected(id, false); this.match?.dismiss(id); this.seatHost(); this.sync(); }
  reconnect(m: Member) { m.connected = true; m.ears = null; m.lines.clear(); this.seatHost(); this.sync(); this.catchUp(m); }
  /** Puts somebody who comes in, or comes back, where the others are. */
  private catchUp(m: Member) { const g = this.match; if (!g) return; if (this.phase === 'results') { if (g.result) this.emit(m.id, 'result', g.result); return; } if (this.watchers.includes(m)) return g.admit(m.id); g.setConnected(m.id, true); g.sendStart(m.id); }

  pickRole(id: string, role: RoleId | null) { const m = this.members.find(p => p.id === id); if (!m || this.phase !== 'lobby' || (role && !rolesIn(this.settings.mode).includes(role))) return; if (role && this.members.some(p => p !== m && !p.bot && p.role === role)) return; m.role = role; this.sync(); }
  setReady(id: string, v: boolean) { const m = this.members.find(p => p.id === id); if (!m || this.phase !== 'lobby') return; m.ready = !!v; this.sync(); }
  apply(id: string, s: Partial<RoomSettings>) {
    const m = this.members.find(p => p.id === id); if (!m?.host || this.phase !== 'lobby' || !s) return; const o = this.settings;
    if (s.difficulty && ['easy', 'normal', 'hard'].includes(s.difficulty)) o.difficulty = s.difficulty;
    if (MODES.includes(s.mode!)) { o.mode = s.mode; if (o.mode !== 'chaos') for (const p of this.members) if (isPart(p.role)) p.role = null; } if ([10, 15, 20].includes(s.minutes!)) o.minutes = s.minutes!; if ([0, 1, 2].includes(s.destination!)) o.destination = s.destination!; if (typeof s.bots === 'boolean') o.bots = s.bots; if (LEVELS.includes(s.level!)) o.level = s.level; if (s.time === 'night' || s.time === 'monsoon') o.time = s.time; if (REACHES.includes(s.reach as 0)) o.reach = s.reach; this.sync();
  }
  start(id: string): Ack {
    const m = this.members.find(p => p.id === id); if (!m?.host) return { ok: false, error: 'Only the host can start the game.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'Already playing.' };
    const all = this.members.length; this.members = this.members.filter(p => p.bot || p.connected); if (this.members.length < all) this.sync(); const h = this.humans;
    const chaos = this.settings.mode === 'chaos', bots = this.settings.bots; if (h.length < 2 && !bots) return { ok: false, error: chaos ? 'Chaos needs somebody to play against. Invite a friend, or let bots fill the team.' : 'Nobody could help you up if you fall. Invite a friend, or let bots fill the empty seats.' };
    const waiting = h.filter(p => !p.ready && !p.host); if (waiting.length) return { ok: false, error: 'Waiting for ' + waiting.map(p => p.name).join(', ') + ' to get ready.' };
    /* who did not choose is dealt a part; the others keep theirs */ const parts = chaos ? deal(h.map(p => p.role), bots) : null, no = parts && unfit(parts, bots); if (no) return { ok: false, error: no }; parts?.forEach((r, i) => { h[i].role = r; });
    this.members = [...h]; const team = () => (chaos ? this.members.filter(p => !isPart(p.role)).length : this.members.length); while (bots && team() < (chaos ? CHAOS.crew : CREW)) { const n = this.members.length; this.members.push({ id: 'bot-' + this.code + n, token: '', name: `[BOT] ${BOTS[n]}`, role: null, ready: true, host: false, connected: true, bot: true, leftAt: 0, look: { ...BOT_LOOK }, lines: new Set(), ears: null }); }
    const free = FRIEND_ROLES.filter(r => !this.members.some(p => p.role === r)); // unpicked roles are dealt at random
    for (const p of this.members) if (!p.role) p.role = free.splice(Math.floor(Math.random() * free.length), 1)[0];
    this.rounds++; this.phase = 'playing'; this.sync();
    this.match = new Match(this.members.map(publicPlayer), { ...this.settings }, (pid, ev, d) => this.emit(pid, ev, d), () => { this.phase = 'results'; this.endedAt = Date.now(); this.sync(); });
    for (const w of this.watchers) if (w.connected) this.match.admit(w.id);
    return { ok: true, code: this.code };
  }
  backToLobby(id: string) {
    const m = this.members.find(p => p.id === id); if (this.phase !== 'results' || !m) return;
    if (Date.now() - this.endedAt >= 1500) this.toLobby();
  }
  /** The match is over, or something went wrong in it: bots go, and everybody chooses again. */
  toLobby() { this.phase = 'lobby'; this.match = null; this.members = this.members.filter(p => !p.bot && p.connected); for (const p of this.members) { p.role = null; p.ready = false; } this.seatHost(); this.sync(); }
  /** Who may hear this person? In the lobby and after a match everybody. In the middle of one, those who were taken are only heard by each other and by the spectators; a voice in the street carries as far as the host has chosen, and a little further here, because it fades away in the listener's game; everybody hears the spectators. */
  private heardBy(m: Member, q: Member) {
    if (q === m || !q.connected) return false; const g = this.phase === 'playing' ? this.match : null, p = g?.get(m.id); if (!g || !p) return true; const e = g.standsBy(q.id); if (p.st.down === 2) return !g.get(q.id) || e.gone; if (g.opening) return true; const far = Math.hypot(e.x - p.st.x, e.z - p.st.z);
    /* Chaos: the friends have each other on the phone, but Elrich and the shapeshifter are only heard by who is near them, and only hear who is near. Mist has no voice */ if (g.chaos) { const B = g.beast?.id, E = g.boy?.id, out = (id: string) => id === B || (id === E && !g.lost.found); if (m.id === B && !g.haunt.here) return false; if (out(m.id) || out(q.id)) return far < CHAOS.voice; }
    const reach = (this.settings.reach ?? 0) * (g.rain ? REACH_RAIN : 1); return !reach || far < reach + 10;
  }
  /** Somebody talks. Whoever has a line of their own to them does not need the server for it. The anomaly hears those who are still out there. */
  voice(id: string, d: Uint8Array, now = true) {
    const m = this.everyone.find(p => p.id === id); if (!m?.connected) return; const g = this.phase === 'playing' ? this.match : null, p = g?.get(id), o = now ? older(d) : d; if (g && p) g.ears.hear(p, o[2] / 255, (now ? o.length > 3 ? SPEECH.ms * SPEECH.group : SPEECH.tell : 60) / 1000 + 0.1);
    if (o.length > 3) for (const q of this.everyone) if (!m.lines.has(q.id) && this.heardBy(m, q)) this.emit(q.id, now ? 'talk' : 'voice', { id, d });
  }
  lines(id: string, ids: string[]) { const m = this.everyone.find(p => p.id === id); if (m) m.lines = new Set(ids); }
  /** Switched on or off: the others see it. */
  mic(id: string, on: boolean) { const m = this.everyone.find(p => p.id === id); if (!m || !!m.mic === on) return; m.mic = on; this.sync(); }
  /** Two people in this room get to know each other. */
  signal(id: string, to: string, d: unknown) { const l = this.everyone; if (id !== to && l.some(p => p.id === id) && l.some(p => p.id === to && p.connected)) this.emit(to, 'signal', { id, d }); }
  /** Tells everybody's game who may hear them, whenever that changes. */
  private earshot() { const l = this.everyone, on = l.filter(q => q.connected).length - 1; for (const m of l) { if (!m.connected) continue; const who = l.filter(q => this.heardBy(m, q)).map(q => q.id), key = who.length === on ? null : who.join(); if (key === m.ears) continue; m.ears = key; this.emit(m.id, 'earshot', key === null ? null : who); } }
  private beat = 0;
  tick() { if (this.phase === 'playing') this.match?.tick(); if (++this.beat % 8 === 0) this.earshot(); }
  /** Frees the lobby seats of people who dropped out and did not come back, and tells the others. Spectators whom all the players left behind after a match go back to the lobby, where the seats are free now. */
  sweep() {
    const now = Date.now(); for (const m of this.phase === 'lobby' ? this.everyone : this.watchers) if (!m.connected && now - m.leftAt >= 60_000) this.remove(m.id);
    if (this.phase === 'results' && this.watchers.length && now - this.endedAt > 20_000 && this.humans.every(m => !m.connected && now - m.leftAt > 20_000)) this.toLobby();
  }
  /** true when the room should be deleted */
  get dead() { const now = Date.now(), all = this.everyone, on = all.some(m => m.connected), last = Math.max(this.touched, ...all.map(m => m.leftAt)); return all.length === 0 || (!on && now - last > 75_000) || (this.phase !== 'playing' && now - this.touched > 45 * 60_000); }
}
