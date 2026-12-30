// One piece of speech on its way through the game server: a number that counts up, how loud it is, and compressed sound that the server never looks into.

/** How often a talking player sends, how much one piece may weigh, and how many pieces a second the server lets through. */
export const SPEECH = { ms: 60, max: 700, rate: 24, burst: 30, bits: 24000 };
/** Without sound, a piece only says that somebody talks and how loudly. That is all that is needed when nobody else in the team is a person. */
export function pack(n: number, loud: number, parts: Uint8Array[]): Uint8Array {
  const d = new Uint8Array(3 + parts.reduce((a, p) => a + 2 + p.length, 0)); d[0] = n >> 8 & 255; d[1] = n & 255; d[2] = Math.round(Math.max(0, Math.min(1, loud)) * 255); let i = 3; for (const p of parts) { d[i++] = p.length >> 8; d[i++] = p.length & 255; d.set(p, i); i += p.length; } return d;
}
export function unpack(d: Uint8Array): { n: number; loud: number; parts: Uint8Array[] } | null {
  if (d.length < 3) return null; const parts: Uint8Array[] = []; let i = 3; while (i + 2 <= d.length && parts.length < 7) { const l = d[i] << 8 | d[i + 1]; i += 2; if (!l || i + l > d.length) return null; parts.push(d.subarray(i, i + l)); i += l; } return i === d.length ? { n: d[0] << 8 | d[1], loud: d[2] / 255, parts } : null;
}
/** How loud somebody talks, compared with how they usually do: about 0.1 for a whisper, 0.5 for talking, 1 for a shout. */
export const loudness = (rms: number, usual: number) => Math.max(0.08, Math.min(1, 0.5 + 0.38 * Math.log2(Math.max(1e-6, rms) / Math.max(1e-6, usual))));
