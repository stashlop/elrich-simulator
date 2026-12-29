/** The photo mission: what a picture of something that should not be there is worth. The server judges every photo, the players' own computers only take the picture. */
export type Subject = 'anomaly' | 'mimic' | 'lady' | 'still';
export interface Shot { of: Subject; /** Metres away. */ d: number; /** How far off the middle of the picture, in radians. */ off: number; /** It is running at somebody. */ hunt: boolean }
/** How far a photo reaches, half the angle it takes in, and what counts as close and as well aimed. A photo reaches further than the flash that stops things. */
export const PHOTO = { range: 30, view: 0.6, close: 5, centred: 0.12, first: 150, all: 500 };
export const SUBJECTS: Record<Subject, { name: string; pts: number }> = { anomaly: { name: 'The anomaly', pts: 100 }, mimic: { name: 'It, wearing his face', pts: 200 }, lady: { name: 'The crying woman', pts: 150 }, still: { name: 'The plaster figure', pts: 150 } };
/** Six pictures to get in one night, by the whole team together. */
export const TASKS: { name: string; hint: string; is(s: Shot): boolean }[] = [
  { name: 'The anomaly', hint: 'Any picture of it, up to 30 metres away', is: s => s.of === 'anomaly' },
  { name: 'Too close', hint: 'The anomaly within 5 metres', is: s => s.of === 'anomaly' && s.d <= PHOTO.close },
  { name: 'It is coming', hint: 'The anomaly while it hunts somebody', is: s => s.of === 'anomaly' && s.hunt },
  { name: 'Not Elrich', hint: 'Flash the one who only looks like him', is: s => s.of === 'mimic' },
  { name: 'The crying woman', hint: 'The one in white, on the road', is: s => s.of === 'lady' },
  { name: 'The plaster figure', hint: 'It moves when nobody looks', is: s => s.of === 'still' },
];
/** Points for one photo, line by line. */
export function score(s: Shot): [string, number][] {
  const near = Math.max(0, Math.round((1 - s.d / PHOTO.range) * 10) * 10), out: [string, number][] = [[SUBJECTS[s.of].name, SUBJECTS[s.of].pts]];
  if (near) out.push([`From ${Math.max(1, Math.round(s.d))} m`, near]); if (s.hunt) out.push(['It was hunting', 100]); if (s.off < PHOTO.centred) out.push(['Well aimed', 50]); return out;
}
export const total = (parts: readonly [string, number][]) => parts.reduce((n, p) => n + p[1], 0);
/** How many of the six are in this set. */
export const count = (got: number) => TASKS.filter((_, i) => got >> i & 1).length;
