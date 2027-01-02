import type { Difficulty, Level, RoleId } from './constants';
import type { Mode } from './dawn';
import type { Subject } from './photos';

export interface Look { skin: number; hair: number; hairColor: string; top: number; topColor: string; topAccent: string; pattern: number; bottom: number; bottomColor: string; shoeColor: string; beard: number; glasses: number; bag: boolean; build: number; /** Which of the six characters this is based on; 0 follows the role. */ who: number }
/** Midnight, or midnight in the rain. It is always dark. */
export type TimeOfDay = 'night' | 'monsoon';
export interface RoomSettings { /** Looking for Elrich, unless it says otherwise. */ mode?: Mode; difficulty: Difficulty; time: TimeOfDay; minutes: number; destination: number; bots: boolean; level?: Level; /** Voice chat: how far a voice carries in the streets, in metres. 0: further away it comes over the phone. */ reach?: number }
export interface LobbyPlayer { id: string; name: string; role: RoleId | null; ready: boolean; host: boolean; connected: boolean; bot: boolean; look: Look; /** Their microphone is switched on. */ mic?: boolean }
/** Somebody who only watches, and talks. */
export interface Spectator { id: string; name: string; connected: boolean; mic?: boolean }
export interface LobbyState { code: string; phase: 'lobby' | 'playing' | 'results'; players: LobbyPlayer[]; settings: RoomSettings; watchers?: Spectator[] }

export interface InputCmd { seq: number; b: number; yaw: number }

/** Entity as seen by one specific client. Elrich is only ever included for a friend with verified line of sight. */
export interface EntityState { id: string; x: number; y: number; z: number; yaw: number; anim: number; spotted?: boolean; bubble?: string; torch?: boolean; /** Knocked down, with this many seconds left. */ down?: number; /** The anomaly while it hunts. */ rage?: boolean; /** Sitting on a motorbike behind this person. */ on?: string }
/** Elrich, and the anomaly when it looks like him, reach players as his id and his id plus this. Which is which is shuffled every time. */
export const TWIN = '~';
export const ELRICH = 'elrich', ANOMALY = 'anomaly', LADY = 'lady', STILL = 'still';
export interface SelfState { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; ground: boolean; stamina: number; tired: boolean; speedMul: number; frozen: boolean; hidden: number; ride: number; /** Which motorbike they sit on, or -1, and the seconds of throttle left in it. */ bike: number; /** They sit behind the rider and do not steer. */ back: boolean; fuel: number; anim: number; /** 0 on their feet, 1 knocked down, 2 taken. */ down: number; /** The shapeshifter as mist, or while it hunts: one speed, and it never gets tired. */ wild?: boolean }
export interface FriendHud { /** Progress of whatever E is held for, 0 to 1. */ hold: number; what?: 'search' | 'revive'; flashCd: number; gateBlocked: boolean; gateOpen: boolean; hideLeft: number; /** Seconds until it comes back for you, and how far somebody is with helping you up. */ left: number; help: number; /** How close the anomaly feels, 0 to 1. Never where it is. */ fear: number; /** How strong the anomaly has become tonight, 1 to 5. */ phase: number; hunted: boolean; /** How much attention your voice has drawn, 0 to 1. */ noise: number; /** You are the one Elrich follows. */ lead: boolean; /** Metres to the door, once Elrich has been found. */ home: number }
export interface Snapshot { t: number; ack: number; self: SelfState; ents: EntityState[]; clock: number; head: number; escort: boolean; friend: FriendHud; prompt?: string; torch: boolean; /** The team's photo mission: which of the six pictures it has, one bit each, and all its points. */ film?: Film; /** Survive till dawn: the temple where a lamp burns, or -1, how full this player's torch is, in percent, and which food stalls still have batteries, one bit for each. */ dawn?: { lamp: number; power: number; cells: number }; /** Chaos. */ chaos?: ChaosHud; /** Whose shoulder a spectator, or somebody who was taken, looks over. */ eye?: string; /** Cars close by that brake or steer around somebody: which one, metres behind its plan, metres beside its lane, its speed, and how fast it slides over. */ cars?: [id: number, lag: number, side: number, v: number, w: number][] }
/** How often Elrich can still be caught. `phone`: seconds until Elrich's player can send where he is. `me`: what only the shapeshifter's player gets. */
export interface ChaosHud { lives: number; /** Friends who were taken. Nobody who is only out of sight is in here. */ out?: string[]; phone?: number; me?: ShifterHud }
/** What the shapeshifter's player has to know: what it is right now, whose face it has on or takes on next (empty: its own), seconds until it can take shape or until the hunt is over, how far the light has burned it or its face, from 0 to 1, how long until it can call again, and why it cannot take shape here. */
export interface ShifterHud { as: 'mist' | 'own' | 'mask' | 'hunt'; face: string; left: number; burn: number; call: number; stun: boolean; lit: boolean; no?: 'wait' | 'near' | 'seen' }
export interface Film { got: number; pts: number }

/** The ONLY way Elrich's whereabouts reach the search team: a historical, already-outdated position. */
export interface LocationSnapshot { n: number; x: number; z: number; at: number; area: string; heading?: number; trail?: { x: number; z: number; at: number }[] }

export interface MatchStats { time: number; distanceKm: number; locationUpdates: number; searches: number; knocks: number; revives: number; taken: number; hunts: number; burned: number; flashes: number; ran: number; events: number; clues: number; bells: number; lamps: number; /** Chaos: how often Elrich was caught, and how often a friend took the wrong hand. */ grabs: number; fooled: number }
export interface MatchResult { /** Chaos: who played the two parts. Nobody: the server did. */ chaos?: { shifter: string | null; elrich: string | null; lives: number }; /** Survive till dawn: for how many seconds somebody was still standing, out of how many lamps, and on which difficulty. */ dawn?: { secs: number; of: number; level: Level }; winner: 'friends' | 'anomaly' | 'none'; reason: string; stats: MatchStats; names: Record<string, string>; /** Who was still standing. */ alive: string[]; at: { x: number; z: number }; /** Sent only once the match is over: one x, z pair every REPLAY_STEP seconds per role. */ paths: Record<string, number[]>; fixes: { t: number; x: number; z: number }[]; /** Where people were knocked down. */ spots: { t: number; x: number; z: number }[]; awards: { name: string; title: string; why: string }[]; /** The photo mission, and who took how many pictures. */ film?: Film & { by: { id: string; name: string; n: number; pts: number }[] } }
export const REPLAY_STEP = 2;
export interface MatchStart { seed: number; dest: number; settings: RoomSettings; players: LobbyPlayer[]; you: string; role: RoleId; delay: number; elapsed: number; /** For somebody who only watches: `you` is none of the players. */ watch?: boolean }

export type GameEvent =
  | { k: 'toast'; title?: string; text: string; tone?: 'info' | 'good' | 'bad' | 'dad' | 'funny' }
  | { k: 'call'; ms: number } | { k: 'callEnd' }
  | { k: 'location'; loc: LocationSnapshot }
  | { k: 'mark'; id: string; by: string; x: number; z: number; kind: 'sus' | 'npc' | 'cam' | 'clue'; ttl: number }
  | { k: 'chat'; id: string; from: string; text: string }
  | { k: 'announce'; text: string }
  | { k: 'sfx'; s: string; x?: number; z?: number }
  | { k: 'phase'; /** The search begins, or the anomaly has reached this phase. */ p: 'go' | number }
  /** Survive till dawn: a new hour, 0 to 4. The anomaly has reached this level, and a lamp burns at the temple in this street. `out`: nobody came to the last one. */
  | { k: 'hour'; h: number; level: number; area: string; out: boolean }
  /** The anomaly walked here a moment ago. Only the tracker can tell. */
  | { k: 'track'; x: number; z: number }
  /** Something bad right in your face: you were knocked down, or that was never Elrich. */
  | { k: 'scare'; s: 'down' | 'reveal' | 'taken'; /** Whose face it is, when it is not the anomaly. */ by?: string }
  /** Where a motorbike stands, or who rides it and who sits behind them. */
  | { k: 'bike'; i: number; x: number; z: number; yaw: number; by: string; back: string }
  | { k: 'down'; id: string } | { k: 'up'; id: string; by: string } | { k: 'taken'; id: string }
  | { k: 'found'; by: string } | { k: 'ran' }
  | { k: 'flash'; by: string; x: number; z: number; hit: boolean }
  /** A photo you took shows something that should not be there. `tasks` are the mission pictures it was the first of. */
  | { k: 'photo'; of: Subject; d: number; hunt: boolean; parts: [string, number][]; tasks: number[] }
  /** Chaos: Elrich was caught, and can be caught this many more times. */
  | { k: 'grabbed'; lives: number }
  /** The anomaly bursts into dust. */
  | { k: 'poof'; x: number; y: number; z: number; burned: boolean }
  /** Every street light goes out. */
  | { k: 'blackout'; ms: number }
  /** Something Elrich lost lies here, near this player. `kind` is -1 once somebody has picked it up. */
  | { k: 'clue'; i: number; kind: number; x: number; z: number }
  /** How many of the people want to skip the opening. */
  | { k: 'skip'; n: number; of: number }
  /** A figure that is gone when you look again. Harmless, and only for you. */
  | { k: 'glimpse'; x: number; z: number; ms: number }
  | { k: 'whisper'; text: string }
  /** It has heard you. */
  | { k: 'heard' }
  /** It calls you with the voice of a friend, from where that friend is not. Whoever has no recording of them hears this line of the quick chat instead. */
  | { k: 'parrot'; of: string; x: number; z: number; say: number }
  /** Lightning: how close it struck, 0 to 1. */
  | { k: 'bolt'; near: number };
/** A STUN or TURN server, as browsers want it. */
export interface IceServer { urls: string[]; username?: string; credential?: string }
export interface ClientToServer {
  /** `talk`: understands the present form of speech. */
  hello: (d: { v: number; talk?: number; token: string; name: string; look: Look }, cb: (r: { resumed: boolean; id: string; /** What helps two computers find each other for voice chat. */ ice?: IceServer[] }) => void) => void;
  createRoom: (cb: (r: Ack) => void) => void;
  joinRoom: (code: string, cb: (r: Ack) => void) => void;
  /** Come in as a spectator. */
  watchRoom: (code: string, cb: (r: Ack) => void) => void;
  /** Speech in its present form. */
  talk: (d: Uint8Array) => void;
  /** These people do not need the server to hear this person: they have a line of their own. */
  lines: (ids: string[]) => void;
  signal: (to: string, d: unknown) => void;
  mic: (on: boolean) => void;
  /** In the lobby: take a free seat, or give yours up and watch. */
  seat: (play: boolean) => void;
  leaveRoom: () => void;
  ready: (v: boolean) => void;
  pickRole: (role: RoleId | null) => void;
  profile: (d: { name: string; look: Look }) => void;
  settings: (s: Partial<RoomSettings>) => void;
  kick: (id: string) => void;
  /** The host makes somebody else the host. */
  host: (id: string) => void;
  start: (cb: (r: Ack) => void) => void;
  backToLobby: () => void;
  input: (cmds: InputCmd[]) => void;
  action: (a: { a: 'answer' | 'mark' | 'torch' | 'flash' | 'hide' | 'skip' | /** Watch somebody else: `x` is 1 for the next one or -1 for the one before. */ 'next' | /** The shapeshifter takes shape or turns to mist, chooses whose face it takes on next (`x`: 0 its own, 1 Elrich, then the friends in their order), and begins to hunt. */ 'vanish' | 'shape' | 'hunt' | /** It calls with a stolen voice. Elrich sends everybody where he is. */ 'call'; x?: number; z?: number; yaw?: number }) => void;
  chat: (i: number) => void;
  /** One piece of speech, see shared/speech.ts. */
  voice: (d: Uint8Array) => void;
  ping_: (t: number, cb: (t: number) => void) => void;
}
export type Ack = { ok: true; code: string } | { ok: false; error: string; /** No seat is free, but there is a place to watch from. */ watch?: true };
export interface ServerToClient {
  /** Speech in its present form. */
  talk: (v: { id: string; d: ArrayBuffer }) => void;
  /** Two computers get to know each other, so that voices can go straight from one to the other. */
  signal: (v: { id: string; d: unknown }) => void;
  /** Who may hear this person at the moment. Null: everybody. */
  earshot: (ids: string[] | null) => void;
  lobby: (s: LobbyState | null) => void;
  kicked: (why: string) => void;
  start: (s: MatchStart) => void;
  snap: (s: Snapshot) => void;
  ev: (e: GameEvent) => void;
  voice: (v: { id: string; d: ArrayBuffer }) => void;
  result: (r: MatchResult) => void;
}
