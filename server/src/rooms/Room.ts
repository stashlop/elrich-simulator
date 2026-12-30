import { FRIEND_ROLES, LEVELS, type RoleId } from '../../../shared/constants';
import type { Ack, LobbyPlayer, LobbyState, Look, RoomSettings } from '../../../shared/types';
import { Match } from '../gameplay/Match';

export interface Member extends LobbyPlayer { token: string; leftAt: number }
export type Emit = (playerId: string, ev: string, data: unknown) => void;
const ALL: RoleId[] = FRIEND_ROLES; // nobody plays Elrich
const BOT_LOOK: Look = { skin: 1, hair: 0, hairColor: '#14100d', top: 0, topColor: '#5b6b7a', topAccent: '#e8e2d5', pattern: 1, bottom: 0, bottomColor: '#30343c', shoeColor: '#d9d4c8', beard: 0, glasses: 0, bag: false, build: 0, who: 0 };

/** Allowlist of what other players may learn about a member. Session tokens never leave the server. */
const publicPlayer = (m: Member) => ({ id: m.id, name: m.name, role: m.role, ready: m.ready, host: m.host, connected: m.connected, bot: m.bot, look: m.look });

export class Room {
  members: Member[] = []; phase: LobbyState['phase'] = 'lobby'; match: Match | null = null; touched = Date.now(); rounds = 0; private endedAt = 0;
  settings: RoomSettings = { difficulty: 'normal', time: 'night', minutes: 15, destination: 0, bots: false };
  constructor(readonly code: string, private emit: Emit) {}

  get humans() { return this.members.filter(m => !m.bot); }
  state(): LobbyState { return { code: this.code, phase: this.phase, settings: this.settings, players: this.members.map(publicPlayer) }; }
  sync() { this.touched = Date.now(); const s = this.state(); for (const m of this.humans) if (m.connected) this.emit(m.id, 'lobby', s); }

  add(m: Pick<Member, 'id' | 'name' | 'look' | 'token'>): Ack {
    if (this.phase !== 'lobby') return { ok: false, error: 'This match has already started.' };
    if (this.humans.length >= 4) return { ok: false, error: 'This room is full (4 of 4).' };
    this.members = this.members.filter(b => !b.bot);
    this.members.push({ id: m.id, name: m.name, look: m.look, token: m.token, role: null, ready: false, host: this.members.length === 0, connected: true, bot: false, leftAt: 0 }); this.seatHost(); /* the host may have dropped out a moment ago */ this.sync(); return { ok: true, code: this.code };
  }
  remove(id: string) {
    const m = this.members.find(p => p.id === id); if (!m) return; this.members = this.members.filter(p => p !== m); this.match?.setConnected(id, false);
    this.seatHost(); this.sync();
  }
  /** Whoever is here can always start the game: the host is a connected player as long as there is one. */
  private seatHost() { if (this.humans.some(p => p.host && p.connected)) return; const n = this.humans.find(p => p.connected); if (n) { for (const p of this.humans) p.host = false; n.host = true; } }
  disconnect(id: string) { const m = this.members.find(p => p.id === id); if (!m) return; m.connected = false; m.leftAt = Date.now(); if (this.phase === 'lobby') m.ready = false; this.match?.setConnected(id, false); this.seatHost(); this.sync(); }
  reconnect(m: Member) { m.connected = true; this.seatHost(); this.sync(); if (this.phase === 'playing' && this.match) { this.match.setConnected(m.id, true); this.match.sendStart(m.id); } else if (this.phase === 'results' && this.match?.result) { this.emit(m.id, 'result', this.match.result); } }

  pickRole(id: string, role: RoleId | null) { const m = this.members.find(p => p.id === id); if (!m || this.phase !== 'lobby' || (role && !ALL.includes(role))) return; if (role && this.members.some(p => p !== m && !p.bot && p.role === role)) return; m.role = role; this.sync(); }
  setReady(id: string, v: boolean) { const m = this.members.find(p => p.id === id); if (!m || this.phase !== 'lobby') return; m.ready = !!v; this.sync(); }
  apply(id: string, s: Partial<RoomSettings>) {
    const m = this.members.find(p => p.id === id); if (!m?.host || this.phase !== 'lobby' || !s) return; const o = this.settings;
    if (s.difficulty && ['easy', 'normal', 'hard'].includes(s.difficulty)) o.difficulty = s.difficulty;
    if ([10, 15, 20].includes(s.minutes!)) o.minutes = s.minutes!; if ([0, 1, 2].includes(s.destination!)) o.destination = s.destination!; if (typeof s.bots === 'boolean') o.bots = s.bots; if (LEVELS.includes(s.level!)) o.level = s.level; if (s.time === 'night' || s.time === 'monsoon') o.time = s.time; this.sync();
  }
  start(id: string): Ack {
    const m = this.members.find(p => p.id === id); if (!m?.host) return { ok: false, error: 'Only the host can start the game.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'Already playing.' };
    const all = this.members.length; this.members = this.members.filter(p => p.bot || p.connected); if (this.members.length < all) this.sync(); const h = this.humans;
    if (h.length < 2 && !this.settings.bots) return { ok: false, error: 'Nobody could help you up if you fall. Invite a friend, or let bots fill the empty seats.' };
    const waiting = h.filter(p => !p.ready && !p.host); if (waiting.length) return { ok: false, error: 'Waiting for ' + waiting.map(p => p.name).join(', ') + ' to get ready.' };
    this.members = [...h]; while (this.settings.bots && this.members.length < 4) { const n = this.members.length; this.members.push({ id: 'bot-' + this.code + n, token: '', name: `[BOT] ${['Bunty', 'Pappu', 'Chintu', 'Golu'][n]}`, role: null, ready: true, host: false, connected: true, bot: true, leftAt: 0, look: { ...BOT_LOOK } }); }
    const free = ALL.filter(r => !this.members.some(p => p.role === r)); // unpicked roles are dealt at random
    for (const p of this.members) if (!p.role) p.role = free.splice(Math.floor(Math.random() * free.length), 1)[0];
    this.rounds++; this.phase = 'playing'; this.sync();
    this.match = new Match(this.members.map(publicPlayer), { ...this.settings }, (pid, ev, d) => this.emit(pid, ev, d), () => { this.phase = 'results'; this.endedAt = Date.now(); this.sync(); });
    return { ok: true, code: this.code };
  }
  backToLobby(id: string) {
    const m = this.members.find(p => p.id === id); if (this.phase !== 'results' || !m) return;
    if (Date.now() - this.endedAt < 1500) return; this.phase = 'lobby'; this.match = null; this.members = this.members.filter(p => !p.bot && p.connected); for (const p of this.members) { p.role = null; p.ready = false; } this.sync();
  }
  /** Somebody talks. In the lobby and after a match everybody hears them; in the middle of one, those who were taken are only heard by each other. The anomaly hears the others too. */
  voice(id: string, d: Uint8Array) {
    const m = this.members.find(p => p.id === id); if (!m?.connected) return; const g = this.phase === 'playing' ? this.match : null, p = g?.get(id), gone = p?.st.down === 2; if (g && p) g.ears.hear(p, d[2] / 255, 0.16);
    if (d.length > 3) for (const q of this.humans) if (q !== m && q.connected && (!gone || g!.get(q.id)?.st.down === 2)) this.emit(q.id, 'voice', { id, d });
  }
  tick() { if (this.phase === 'playing') this.match?.tick(); }
  /** Frees the lobby seats of people who dropped out and did not come back, and tells the others. */
  sweep() { if (this.phase === 'lobby') for (const m of this.humans) if (!m.connected && Date.now() - m.leftAt >= 60_000) this.remove(m.id); }
  /** true when the room should be deleted */
  get dead() { const now = Date.now(); const on = this.humans.some(m => m.connected); const last = Math.max(this.touched, ...this.humans.map(m => m.leftAt)); return this.humans.length === 0 || (!on && now - last > 75_000) || (this.phase !== 'playing' && now - this.touched > 45 * 60_000); }
}
