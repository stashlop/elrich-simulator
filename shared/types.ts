import type { Difficulty, Level, RoleId } from './constants';

export interface Look { skin: number; hair: number; hairColor: string; top: number; topColor: string; topAccent: string; pattern: number; bottom: number; bottomColor: string; shoeColor: string; beard: number; glasses: number; bag: boolean; build: number; /** Which of the five characters this is based on; 0 follows the role. */ who: number }
export type TimeOfDay = 'evening' | 'afternoon' | 'night' | 'monsoon';
export interface RoomSettings { difficulty: Difficulty; time: TimeOfDay; minutes: number; destination: number; bots: boolean; level?: Level }
export interface LobbyPlayer { id: string; name: string; role: RoleId | null; ready: boolean; host: boolean; connected: boolean; bot: boolean; look: Look }
export interface LobbyState { code: string; phase: 'lobby' | 'playing' | 'results'; players: LobbyPlayer[]; settings: RoomSettings; isPublic: boolean }

export interface InputCmd { seq: number; b: number; yaw: number }

/** Entity as seen by one specific client. Elrich is only ever included for a friend with verified line of sight. */
export interface EntityState { id: string; x: number; y: number; z: number; yaw: number; anim: number; spotted?: boolean; bubble?: string; torch?: boolean; /** Wearing a stranger's shirt; the number picks which. */ guise?: number }
/** Elrich and his clone reach friends as his id and his id plus this. Which is which is shuffled for every clone. */
export const TWIN = '~';
export interface SelfState { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; ground: boolean; stamina: number; tired: boolean; speedMul: number; frozen: boolean; hidden: number; ride: number; anim: number }
export interface ElrichHud { alert: number; dist: number; health: number; cash: number; hideLeft: number; throwCd: number; /** Where a power bank waits. */ bank?: { x: number; z: number }; /** Seconds of battery left. */ phone: number; radar?: { id: string; x: number; z: number; yaw: number }[]; guise: number; canSwap: boolean; /** Clones left, seconds this one has left, seconds until the next. */ clone: { uses: number; left: number; cd: number } }
export interface FriendHud { searching: number; catchCd: number; gateBlocked: boolean; gateOpen: boolean }
export interface Snapshot { t: number; ack: number; self: SelfState; ents: EntityState[]; dog?: { x: number; z: number; yaw: number }; clock: number; head: number; elrich?: ElrichHud; friend?: FriendHud; prompt?: string; torch: boolean }

/** The ONLY way Elrich's whereabouts reach the search team: a historical, already-outdated position. */
export interface LocationSnapshot { n: number; x: number; z: number; at: number; area: string; heading?: number; trail?: { x: number; z: number; at: number }[] }

export interface MatchStats { time: number; distanceKm: number; locationUpdates: number; wrongTurns: number; hides: number; sightings: number; misses: number; searches: number; whiffs: number; events: number }
export interface MatchResult { winner: 'elrich' | 'friends' | 'none'; reason: string; caughtBy?: string; stats: MatchStats; names: Record<string, string>; at: { x: number; z: number }; /** Sent only once the match is over: one x, z pair every REPLAY_STEP seconds per role. */ paths: Record<string, number[]>; fixes: { t: number; x: number; z: number }[]; spots: { t: number; x: number; z: number }[]; awards: { name: string; title: string; why: string }[] }
export const REPLAY_STEP = 2;
export interface MatchStart { seed: number; dest: number; settings: RoomSettings; players: LobbyPlayer[]; you: string; role: RoleId; delay: number; elapsed: number }

export type GameEvent =
  | { k: 'toast'; title?: string; text: string; tone?: 'info' | 'good' | 'bad' | 'dad' | 'funny' }
  | { k: 'call'; ms: number } | { k: 'callEnd' }
  | { k: 'location'; loc: LocationSnapshot }
  | { k: 'mark'; id: string; by: string; x: number; z: number; kind: 'sus' | 'noise' | 'npc' | 'spotted' | 'cam'; ttl: number }
  | { k: 'chat'; from: string; text: string }
  | { k: 'mistake'; npc: number; ms: number }
  | { k: 'confused'; ms: number }
  | { k: 'jam'; ms: number }
  | { k: 'announce'; text: string }
  | { k: 'offer'; ms: number }
  | { k: 'sfx'; s: string; x?: number; z?: number }
  | { k: 'fx'; f: 'throw'; x: number; z: number; tx: number; tz: number }
  | { k: 'poof'; x: number; y: number; z: number }
  | { k: 'phase'; p: 'go' };

export interface ClientToServer {
  hello: (d: { v: number; token: string; name: string; look: Look }, cb: (r: { resumed: boolean; id: string }) => void) => void;
  createRoom: (cb: (r: Ack) => void) => void;
  joinRoom: (code: string, cb: (r: Ack) => void) => void;
  leaveRoom: () => void;
  ready: (v: boolean) => void;
  pickRole: (role: RoleId | null) => void;
  profile: (d: { name: string; look: Look }) => void;
  settings: (s: Partial<RoomSettings>) => void;
  kick: (id: string) => void;
  start: (cb: (r: Ack) => void) => void;
  backToLobby: () => void;
  queue: (on: boolean) => void;
  input: (cmds: InputCmd[]) => void;
  action: (a: { a: 'catch' | 'throw' | 'answer' | 'acceptRide' | 'mark' | 'torch' | 'swap' | 'clone'; x?: number; z?: number; yaw?: number }) => void;
  chat: (i: number) => void;
  ping_: (t: number, cb: (t: number) => void) => void;
}
export type Ack = { ok: true; code: string } | { ok: false; error: string };
export interface ServerToClient {
  lobby: (s: LobbyState | null) => void;
  kicked: (why: string) => void;
  queue: (s: { waiting: number; elapsed: number; timedOut: boolean } | null) => void;
  start: (s: MatchStart) => void;
  snap: (s: Snapshot) => void;
  ev: (e: GameEvent) => void;
  result: (r: MatchResult) => void;
}
