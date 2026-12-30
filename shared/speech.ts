// One piece of speech on its way to a friend: which twentieth-of-a-second steps it holds, how loud it is, and compressed sound that nobody in between looks into.

/** Speech is cut into steps of `ms`. `max`: bytes in one piece. `rate` and `burst`: pieces a second the server lets through. `bits`: how finely it is compressed. `group`: steps in one piece when it goes through the server. `tell`: how often the server hears how loud somebody is when it carries no sound for them. */
export const SPEECH = { ms: 20, max: 1000, rate: 40, burst: 60, bits: 40000, group: 2, tell: 120 };
/** The microphone starts this many steps before somebody is noticed talking, so that no first letter gets lost. */
export const LEAD = 2;

// ---------- the first format, which older versions of the game still speak ----------
/** Without sound, a piece only says that somebody talks and how loudly. That is all that is needed when nobody else in the team is a person. */
export function pack(n: number, loud: number, parts: Uint8Array[]): Uint8Array {
  const d = new Uint8Array(3 + parts.reduce((a, p) => a + 2 + p.length, 0)); d[0] = n >> 8 & 255; d[1] = n & 255; d[2] = Math.round(Math.max(0, Math.min(1, loud)) * 255); let i = 3; for (const p of parts) { d[i++] = p.length >> 8; d[i++] = p.length & 255; d.set(p, i); i += p.length; } return d;
}
export function unpack(d: Uint8Array): { n: number; loud: number; parts: Uint8Array[] } | null {
  if (d.length < 3) return null; const parts: Uint8Array[] = []; let i = 3; while (i + 2 <= d.length && parts.length < 7) { const l = d[i] << 8 | d[i + 1]; i += 2; if (!l || i + l > d.length) return null; parts.push(d.subarray(i, i + l)); i += l; } return i === d.length ? { n: d[0] << 8 | d[1], loud: d[2] / 255, parts } : null;
}

// ---------- the present one: two bytes in front of the first ----------
/** `n` is the step on the speaker's clock that the last part holds; the parts before it hold the steps before it. `age` counts the steps since they began to talk, up to 255. `end`: they stop here. */
export interface Speech { n: number; age: number; end: boolean; loud: number; parts: Uint8Array[] }
export function seal(s: Speech): Uint8Array { const p = pack(s.n & 0xffff, s.loud, s.parts), d = new Uint8Array(p.length + 2); d[0] = s.end ? 1 : 0; d[1] = Math.min(255, s.age); d.set(p, 2); return d; }
export function unseal(d: Uint8Array): Speech | null { if (d.length < 5) return null; const u = unpack(d.subarray(2)); return u && { ...u, end: !!(d[0] & 1), age: d[1] }; }
/** The same piece for older versions, without a copy. */
export const older = (d: Uint8Array) => d.subarray(2);

/** How loud somebody talks, compared with how they usually do: about 0.1 for a whisper, 0.5 for talking, 1 for a shout. */
export const loudness = (rms: number, usual: number) => Math.max(0.08, Math.min(1, 0.5 + 0.38 * Math.log2(Math.max(1e-6, rms) / Math.max(1e-6, usual))));

// ---------- how far a voice reaches your friends ----------
/** Metres, as the host chooses. 0: there is no limit, because friends who are further away are heard over the phone. */
export const REACHES = [20, 40, 80, 0] as const; export const REACH_DEFAULT = 40;
/** Rain swallows part of it. */
export const REACH_RAIN = 0.75;
/** With the phone: from where to where a voice turns from the street into the phone. */
export const PHONE = { from: 16, to: 42 };
/** How much of a voice arrives over this distance: all of it within arm's reach, less and less further out, and nothing at all at the end of its reach. */
export function carry(d: number, reach: number) { const near = 2.5; if (d <= near) return 1; if (d >= reach) return 0; const x = 1 - (d - near) / (reach - near); return x * x; }
