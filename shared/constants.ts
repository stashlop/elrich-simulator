/** Raised whenever the town or the messages change, so an old download is told to update instead of misbehaving. */
export const PROTOCOL = 11;
/** How many play in one room, how many more can watch them, and up to how many bots fill a team: the fifth seat is for a person. */
export const SEATS = 5, SPECTATORS = 4, CREW = 4;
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

export const SPEED = { stroll: 1.7, jog: 4.4, sprint: 7, friendJog: 4.75, friendSprint: 7.3, crouch: 2.2, tired: 2.8, ride: 12, crawl: 0.85 };
/** How a body gets moving: the most speed gained, lost and changed in the air, in metres per second each second, and how much slower people walk backwards. Nobody sprints backwards. */
export const MOVE = { gain: 27, stop: 34, air: 14, back: 0.8 };
/** Motorbikes: top speed, top speed with Shift, metres per second gained each second, how fast they turn, and seconds of throttle in a full tank. */
export const BIKE = { top: 10, fast: 13.5, pull: 6, turn: 2.5, tank: 75, reach: 2.3 };
export const STAMINA = { max: 100, drain: 11.5, regen: 4.2, regenStill: 17, jump: 6 };

/** How close you have to be to take Elrich's hand, or to help somebody up. */
export const REACH = 2.3;
/** Metres from the front door within which somebody counts as home. The door opens once everybody is. */
export const HOME = 9;
export const VIEW_RANGE = 45; // friends receive a visual of Elrich only inside this range AND with server-verified line of sight
/** How long the search team can hide from the anomaly in one place, and how long that place then stays useless. */
export const HIDE_MAX = 20;
/** On Nightmare the hiding place throws you out sooner, and nobody waits as long for a fallen friend. */
export const NIGHTMARE = { hide: 11, bleed: 0.7 };
export const HIDE_AGAIN = 40;
/** Knocked down: seconds until it comes back for you (shorter every time), seconds somebody has to hold E, and the calm after getting up. */
export const DOWN = { bleed: [60, 45, 30], revive: 4, medic: 2, safe: 4 };
/** The phone's camera flash: the only thing that stops the anomaly at once. */
export const FLASH = { pause: 40, range: 14, stun: 3.5 };
/** The anomaly has five levels, and each adds one thing to the ones before: blood at the edges of the picture, then the colours go, then lights fail, then the picture tears and shakes, then everything at once. The level it starts the night with, after how many visits it reaches the next, and what everybody is told. */
export const PHASE = { last: 5, first: { easy: 1, normal: 1, hard: 1, nightmare: 2 }, visits: { easy: 3, normal: 2, hard: 1.5, nightmare: 1 }, says: ['', '', 'The colours drain away when it is near. It has learned his face, and your voices.', 'Lights fail when it comes close. Yours too.', 'It no longer stops at one of you. When you hide, it stands outside and listens.', 'Nothing holds it back any more. Get out of here.'] } as const;
/** It listens. Metres a whisper and a shout carry, how much further it hears with every level it has reached and on each difficulty, and how much of that is left in the rain.
 * `pull`: how much faster it returns while somebody talks. `rush`: seconds of talking within earshot before it runs at you. `hide`: metres within which a voice gives a hiding place away. `listen`: from which of its levels it waits outside hiding places, and for how many seconds. `bait`: how loud and how near a shout has to be to draw it off a friend, up to which level that works, and seconds until it works again. */
export const HEAR = { whisper: 5, shout: 34, grow: 0.12, ear: { easy: 0.75, normal: 1, hard: 1.2, nightmare: 1.6 }, rain: 0.55, pull: 1.1, rush: 1.5, hide: 9, listen: { easy: 5, normal: 4, hard: 3, nightmare: 2 }, stand: 6, bait: { loud: 0.72, near: 20, last: 3, pause: 6 }, /** A line from the quick chat is called out: this loud, for this long. */ call: { loud: 0.75, secs: 1.4 }, /** Elrich knocks when somebody calls out this close to his hiding place. */ elrich: 17 } as const;
/** A torch held on the anomaly slows it, and burns it away after a while. */
export const LIGHT = { range: 16, angle: 0.32, slow: 0.45, /** The Lightkeeper's torch: how much more it burns, and how much of a battery it needs. */ keeper: 2, thrift: 2 / 3 };
/** What the monsoon changes: how much of a torch and of everybody's sight gets through the rain, how well a motorbike turns and brakes on wet tar, how much of its speed the deepest water takes from somebody on foot, from a motorbike and from what hunts them, and seconds between two bolts of lightning. */
export const RAIN = { light: 0.75, sight: 0.72, turn: 0.8, brake: 0.6, wade: 0.5, ride: 0.62, haunt: 0.25, bolt: [16, 40], /** Seconds a bolt shows the street as if it were day. */ shine: 0.9 } as const;
/** The crying woman: how far light bothers her, how close is too close (on foot, with an engine running), from where a voice bothers her, seconds to turn round and to run. */
export const LADY_RULE = { range: 15, near: 4, engine: 11, voice: 9, turn: 0.8, rush: 6 };
/** The plaster figure: half the angle a player sees, a moment of mercy after looking away, and how long it stays. */
export const STILL_RULE = { view: 0.95, pause: 0.35, stay: 55 };
/** Roadside temples: metres within which the bell drives everything off, seconds until it can be rung again, and how much attention it draws. */
export const BELL = { reach: 2.4, range: 45, pause: 100, loud: 2.6 };
/** What Elrich loses on his way. Nobody finds a thing before it is as old as dad's locations. `see`: metres from which it catches the eye, and for the tracker. */
export const CLUE = { reach: 1.9, see: 34, tracker: 60, ttl: 80 };
export const CLUES = [['his notebook', 'Physics, half the pages torn out.'], ['his water bottle', 'Nearly full.'], ['his cap', 'Still damp.'], ['his college ID card', 'The photo is scratched out.'], ['his tiffin box', 'He never ate.'], ['one of his shoes', 'He did not stop for it.'], ['his earphones', 'Something whispers in them.']] as const;
/** His dad keeps calling him as well: metres the ringtone carries, on a dry night and in the rain, and seconds between two calls. */
export const RINGS = { range: 46, rain: 30, pause: [45, 80] } as const;
export const SEARCH_TIME = 3.0;
export const SEARCH_TIME_EXPERT = 1.2;
export const RECONNECT_GRACE = 60;
export const GATE_RADIUS = 34; // the watchman lets nobody in without Elrich

export const DELAYS = { easy: 30, normal: 90, hard: 180 } as const;
export type Difficulty = keyof typeof DELAYS;
/** How aggressive the anomaly is. */
export const LEVELS = ['easy', 'normal', 'hard', 'nightmare'] as const;
export type Level = (typeof LEVELS)[number];
export const LOCATION_INTERVAL = 28;
export const FRIEND_RIDE = { secs: 6, pause: 100 };
export const CCTV = { range: 45, pause: 40 };

/** Elrich and the shapeshifter are only played in Chaos. In the other modes the server moves both, and Elrich has a role so that he has a name and clothes. */
export type RoleId = 'elrich' | 'shifter' | 'runner' | 'tracker' | 'expert' | 'medic' | 'keeper';
export const ROLES: Record<RoleId, { name: string; tag: string; ability: string }> = {
  elrich: { name: 'Elrich', tag: 'THE ONE WHO IS LOST', ability: 'Somewhere out there in the dark.' },
  shifter: { name: 'The shapeshifter', tag: 'SHAPESHIFTER', ability: 'Can look like any of them.' },
  runner: { name: 'Friend 1', tag: 'RUNNER', ability: 'Sprints 14% faster than anyone else.' },
  tracker: { name: 'Friend 2', tag: 'TRACKER', ability: 'Sees an older trail and the direction Elrich was heading.' },
  expert: { name: 'Friend 3', tag: 'SEARCHER', ability: 'Searches hiding places in 1.2s instead of 3s.' },
  medic: { name: 'Friend 4', tag: 'MEDIC', ability: 'Gets a fallen friend back up in 2s instead of 4s.' },
  keeper: { name: 'Friend 5', tag: 'LIGHTKEEPER', ability: 'Has a torch that burns the anomaly away twice as fast.' },
};
export const FRIEND_ROLES: RoleId[] = ['runner', 'tracker', 'expert', 'medic', 'keeper'];
export const QUICK_CHAT = ['Found him! Come fast!', 'It is behind you!', 'Help me up!', 'Stay together!', 'Lights on it, now!', 'That is not Elrich!', 'Run!', 'Did you hear that?'];
/** What the medic calls out without being asked. */
export const MEDIC_SAYS = { coming: 'Hold on, I\'m coming!', still: 'Stay still, I\'ve got you.', up: 'Up you get, quickly!', okay: 'You\'re okay. Keep moving.', light: 'Somebody hold a light on us!' } as const;

/** How far an unlit Elrich can be seen at midnight. */
export const DARK_RANGE = 26;
export const BTN = { fwd: 1, back: 2, left: 4, right: 8, sprint: 16, crouch: 32, jump: 64, stroll: 128, interact: 256 } as const;
export const ANIM = { idle: 0, walk: 1, jog: 2, sprint: 3, crouchIdle: 4, crouchWalk: 5, jump: 6, hide: 7, caught: 8, celebrate: 9, grab: 10, search: 11, stumble: 12, throw: 13, ride: 14, tired: 15, interact: 16, phone: 17, sitting: 18, talk: 19, folded: 20, down: 24, creep: 25, bike: 26, pillion: 27 } as const;
