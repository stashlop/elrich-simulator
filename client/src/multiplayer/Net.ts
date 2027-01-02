import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServer, GameEvent, IceServer, LobbyState, Look, MatchResult, MatchStart, RoomSettings, ServerToClient, Snapshot } from '../../../shared/types';
import { PROTOCOL, type RoleId } from '../../../shared/constants';

import { serverUrl } from '../game/desktop';

export type NetStatus = 'connecting' | 'online' | 'offline' | 'closed';
interface Events { status: (s: NetStatus) => void; lobby: (s: LobbyState | null) => void; kicked: (why: string) => void; lost: () => void; start: (s: MatchStart) => void; snap: (s: Snapshot) => void; ev: (e: GameEvent) => void; voice: (v: { id: string; d: ArrayBuffer }) => void; talk: (v: { id: string; d: ArrayBuffer }) => void; signal: (v: { id: string; d: unknown }) => void; earshot: (ids: string[] | null) => void; ice: (l: IceServer[] | undefined) => void; result: (r: MatchResult) => void }

/** The per-tab token lets a dropped or reloaded player return to the same seat. */
function token(): string { const K = 'elrich.token'; let t = sessionStorage.getItem(K); if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem(K, t); } return t; }

export class Net {
  status: NetStatus = 'connecting'; rtt = 0; id = ''; /** The room this player is in. */ lobby: LobbyState | null = null; private s: Socket<ServerToClient, ClientToServer>; private h: { [K in keyof Events]?: Events[K][] } = {};
  constructor(private who: () => { name: string; look: Look }) {
    const url = serverUrl();
    // some networks and security programs block WebSockets; without tryAllTransports the client would retry them forever and never reach polling
    this.s = io(url ?? '/', { transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelay: 500, reconnectionDelayMax: 4000, timeout: 20000 });
    this.s.on('connect', () => { this.s.emit('hello', { v: PROTOCOL, talk: 2, token: token(), ...this.who() }, r => { this.id = r.id; this.fire('ice', r.ice); this.set('online'); const l = [...this.said.values()]; this.said.clear(); if (!r.resumed) { this.lobby = null; return this.fire('lost', null); } for (const c of l) if (performance.now() - c.at < 60000) c.send(); }); });
    this.s.on('disconnect', why => this.set(why === 'io server disconnect' ? 'closed' : 'offline')); this.s.on('connect_error', () => this.set('offline'));
    for (const e of ['lobby', 'kicked', 'start', 'snap', 'ev', 'voice', 'talk', 'signal', 'earshot', 'result'] as const) (this.s.on as (n: string, f: (d: never) => void) => void)(e, d => { if (e === 'start' || e === 'kicked') this.said.clear(); if (e === 'lobby') this.lobby = d as LobbyState | null; this.fire(e, d); });
    setInterval(() => { if (!this.s.connected) return; const t = performance.now(); this.s.emit('ping_', t, () => { const d = performance.now() - t; this.rtt = this.rtt ? this.rtt * 0.7 + d * 0.3 : d; }); }, 2000);
  }
  on<K extends keyof Events>(k: K, f: Events[K]) { ((this.h[k] ??= []) as Events[K][]).push(f); }
  private fire(k: keyof Events, d: unknown) { for (const f of (this.h[k] ?? []) as ((d: unknown) => void)[]) f(d); }
  private set(s: NetStatus) { if (s === this.status) return; this.status = s; this.fire('status', s); }
  /** Lobby choices made around a dropped connection never reach the server, so the latest of each kind is said again after coming back. */
  private said = new Map<string, { at: number; send: () => void }>();
  private say(kind: string, send: () => void) { this.said.set(kind, { at: performance.now(), send }); if (this.status === 'online') send(); }
  /** Whoever clicks before the connection is up, or while it is coming back, only has to wait for it a little. */
  soon(ms = 12000) { return new Promise<void>(res => { const off = () => this.status !== 'online' && this.status !== 'closed'; if (!off()) return res(); const end = performance.now() + ms, look = setInterval(() => { if (off() && performance.now() < end) return; clearInterval(look); res(); }, 50); }); }
  /** Resolves with a readable error instead of hanging when the server is unreachable. */
  private async ask(f: (cb: (r: Ack) => void) => void): Promise<Ack> { await this.soon(); return new Promise(res => { if (this.status !== 'online') return res({ ok: false, error: 'Not connected to the game server yet. Try again in a moment.' }); const t = setTimeout(() => res({ ok: false, error: 'The server did not answer. Check your connection.' }), 8000); f(r => { clearTimeout(t); res(r); }); }); }
  retry() { this.s.connect(); }
  /** A second click while the first is on its way gets the same room. */ private making: Promise<Ack> | null = null;
  createRoom() { this.said.clear(); return this.making ??= this.ask(cb => this.s.emit('createRoom', cb)).finally(() => { this.making = null; }); }
  /** Takes a seat, or a spectator's place when no seat is free. */
  async joinRoom(code: string) { this.said.clear(); const r = await this.ask(cb => this.s.emit('joinRoom', code, cb)); return !r.ok && r.watch ? this.ask(cb => this.s.emit('watchRoom', code, cb)) : r; }
  seat(play: boolean) { this.say('seat', () => this.s.emit('seat', play)); }
  start() { return this.ask(cb => this.s.emit('start', cb)); }
  leave() { this.lobby = null; this.said.clear(); this.say('leave', () => this.s.emit('leaveRoom')); }
  ready(v: boolean) { this.say('ready', () => this.s.emit('ready', v)); }
  role(r: RoleId | null) { this.say('role', () => this.s.emit('pickRole', r)); }
  profile() { this.say('profile', () => this.s.emit('profile', this.who())); }
  settings(s: Partial<RoomSettings>) { this.say('settings ' + Object.keys(s).join(), () => this.s.emit('settings', s)); }
  kick(id: string) { this.s.emit('kick', id); }
  host(id: string) { this.s.emit('host', id); }
  lobbyAgain() { this.s.emit('backToLobby'); }
  input(c: { seq: number; b: number; yaw: number }[]) { if (this.status === 'online') this.s.emit('input', c); }
  /** What somebody does in a match is over when the connection is back. Only whom they want to watch still counts then. */
  action(a: Parameters<ClientToServer['action']>[0]) { const go = () => void this.s.emit('action', a); if (this.status === 'online') go(); else if (a.a === 'next') this.said.set('next', { at: performance.now(), send: go }); }
  chat(i: number) { if (this.status === 'online') this.s.emit('chat', i); }
  talk(d: Uint8Array) { if (this.status === 'online') this.s.emit('talk', d); }
  lines(ids: string[]) { if (this.status === 'online') this.s.emit('lines', ids); }
  signal(to: string, d: unknown) { if (this.status === 'online') this.s.emit('signal', to, d); }
  mic(on: boolean) { if (this.status === 'online') this.s.emit('mic', on); }
  /** Testing aid: drops the transport without closing the session. */
  drop() { this.s.io.engine.close(); }
}
