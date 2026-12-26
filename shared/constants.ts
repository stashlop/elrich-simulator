/** Raised whenever the town or the messages change, so an old download is told to update instead of misbehaving. */
export const PROTOCOL = 3;
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 2; // 15 Hz
export const DISPLAY_KM = 7; // the walkable route is displayed as a 7 km journey
export const HEAD_START = 30;
export const WORLD_SEED = 401303; // Virar's PIN code

export const PLAYER_RADIUS = 0.34;
export const PLAYER_HEIGHT = 1.75;
export const CROUCH_HEIGHT = 1.05;
export const STEP_HEIGHT = 0.42;
export const GRAVITY = 20;
export const JUMP_SPEED = 7.0; // clears low walls, bonnets and dividers

export const SPEED = { stroll: 1.55, jog: 3.2, sprint: 6.2, friendJog: 4.15, friendSprint: 6.45, crouch: 1.9, tired: 2.4, ride: 10.5 };
export const STAMINA = { max: 100, drain: 11.5, regen: 4.2, regenStill: 17, jump: 6 };

export const CATCH_RANGE = 2.1;
export const CATCH_COOLDOWN = 1.6;
export const VIEW_RANGE = 90; // friends receive a visual of Elrich only inside this range AND with server-verified line of sight
export const HIDE_MAX = 45;
export const SEARCH_TIME = 3.0;
export const SEARCH_TIME_EXPERT = 1.2;
export const RECONNECT_GRACE = 60;
export const GATE_RADIUS = 34; // the watchman does not let the friends wait at the door

export const DELAYS = { easy: 30, normal: 90, hard: 180 } as const;
export type Difficulty = keyof typeof DELAYS;
/** How good the practice bots are. */
export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
export const LOCATION_INTERVAL = 32;
/** Elrich: a borrowed power bank wakes his phone long enough to see his friends' shared locations. */
export const BANK = { uses: 2, secs: 15, pause: 70 };
/** Elrich: swapping shirts makes him much harder to recognise, until somebody does. */
export const SWAP = { cost: 20, secs: 40, notice: 0.4 };
/** Elrich: a double that runs off on its own. Friends cannot tell which one is real until they grab it. */
export const CLONE = { uses: 3, secs: 20, pause: 45 };
export const FRIEND_RIDE = { secs: 6, pause: 100 };
export const CCTV = { range: 45, pause: 40 };

export type RoleId = 'elrich' | 'runner' | 'tracker' | 'expert';
export const ROLES: Record<RoleId, { name: string; tag: string; ability: string }> = {
  elrich: { name: 'Elrich', tag: 'THE ONE WHO WALKED', ability: 'Hide, sneak and distract. Reach home without getting caught.' },
  runner: { name: 'Friend 1', tag: 'FAST RUNNER', ability: 'Sprints 14% faster than anyone else.' },
  tracker: { name: 'Friend 2', tag: 'TRACKER', ability: 'Sees an older trail and the direction Elrich was heading.' },
  expert: { name: 'Friend 3', tag: 'SEARCH EXPERT', ability: 'Searches hiding places in 1.2s instead of 3s.' },
};
export const FRIEND_ROLES: RoleId[] = ['runner', 'tracker', 'expert'];
export const QUICK_CHAT = ['Found him! Come fast!', 'Not here, moving on.', 'Split up!', 'Regroup on me.', 'Check the shops!', 'He went that way!', 'Bhai kidhar hai tu?', 'Chai break?'];
export const ELRICH_CHAT = ['Just walking, bro.', 'Kitna door hai yaar...', 'My phone is dead!', 'You will never find me!', 'Bas 2 minute.', 'Who even called my dad?', 'Panipuri first.', 'Hehehe.'];

/** How far an unlit Elrich can be seen at midnight. */
export const DARK_RANGE = 26;
export const BTN = { fwd: 1, back: 2, left: 4, right: 8, sprint: 16, crouch: 32, jump: 64, stroll: 128, interact: 256 } as const;
export const ANIM = { idle: 0, walk: 1, jog: 2, sprint: 3, crouchIdle: 4, crouchWalk: 5, jump: 6, hide: 7, caught: 8, celebrate: 9, grab: 10, search: 11, stumble: 12, throw: 13, ride: 14, tired: 15, interact: 16, phone: 17, sitting: 18, talk: 19, folded: 20 } as const;
