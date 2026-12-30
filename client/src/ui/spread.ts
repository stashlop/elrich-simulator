/** A sign on the screen: `x` is its middle, `y` its lower edge. */
export interface Sign { x: number; y: number; w: number; h: number }
const GAP = 5;

/**
 * Signs that point at places often lie in the same direction. The first keeps its place and the others go above it, or below where there is no
 * room under `top`, so that every one can be read. Gives how far each has to move down (less than 0 is up).
 */
export function spread(signs: readonly Sign[], top: number): number[] {
  const put: Sign[] = [], hit = (a: Sign) => put.find(b => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + GAP && a.y > b.y - b.h - GAP + 0.01 && a.y - a.h < b.y + GAP - 0.01);
  return signs.map(s => { let at = { ...s }, b: Sign | undefined; while ((b = hit(at))) at.y = b.y - b.h - GAP; if (at.y !== s.y && at.y - at.h < top) { at = { ...s }; while ((b = hit(at))) at.y = b.y + GAP + at.h; } put.push(at); return at.y - s.y; });
}
