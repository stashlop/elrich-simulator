import type { LocationSnapshot } from '../../../shared/types';

interface Fix { at: number; x: number; z: number; yaw: number }

/**
 * Server-only history of Elrich's position. Apart from what whoever plays him sends on purpose, `share()` is the single exit point for his whereabouts and it can
 * only return a fix that is at least `delay` seconds old (or the very first fix while the match is younger than that).
 */
export class LocationTracker {
  private queue: Fix[] = [];
  private count = 0;
  constructor(readonly delay: number, private areaOf: (x: number, z: number) => string) {}

  record(at: number, x: number, z: number, yaw: number) {
    const last = this.queue[this.queue.length - 1]; if (last && at - last.at < 1) return;
    this.queue.push({ at, x, z, yaw });
    const keep = this.delay * 2 + 60; while (this.queue.length > 2 && this.queue[1].at < at - keep) this.queue.shift();
  }
  private fixAt(at: number): Fix { let f = this.queue[0]; for (const q of this.queue) { if (q.at <= at) f = q; else break; } return f; }

  share(now: number, extraDelay = 0): LocationSnapshot | null {
    if (!this.queue.length) return null;
    const f = this.fixAt(now - this.delay - extraDelay);
    // before `delay` seconds have elapsed the only honest answer is where the walk began
    const safe = now - f.at >= this.delay ? f : this.queue[0];
    return { n: ++this.count, x: Math.round(safe.x), z: Math.round(safe.z), at: safe.at, area: this.areaOf(safe.x, safe.z) };
  }
  /** Chaos: Elrich's own player sends where he is. */
  now(at: number, x: number, z: number): LocationSnapshot { return { n: ++this.count, x: Math.round(x), z: Math.round(z), at, area: this.areaOf(x, z) }; }
  /** Extra clues for the Tracker: still strictly older than the shared fix. */
  clues(s: LocationSnapshot): Pick<LocationSnapshot, 'heading' | 'trail'> {
    const a = this.fixAt(s.at - 6), b = this.fixAt(s.at); const trail = [20, 40].map(d => this.fixAt(s.at - d)).filter(f => f.at < s.at).map(f => ({ x: Math.round(f.x), z: Math.round(f.z), at: f.at }));
    return { heading: Math.hypot(b.x - a.x, b.z - a.z) > 2 ? Math.atan2(b.x - a.x, b.z - a.z) : undefined, trail };
  }
  /** When he last passed a place, judged only from fixes old enough to share. */
  passed(now: number, x: number, z: number, range: number): { at: number; dx: number } | null {
    const q = this.queue, last = now - this.delay; for (let i = q.length - 1; i >= 0; i--) { const f = q[i]; if (f.at > last || Math.hypot(f.x - x, f.z - z) > range) continue; const b = this.fixAt(Math.max(q[0].at, f.at - 8)); return { at: f.at, dx: f.x - b.x }; } return null;
  }
  get shared() { return this.count; }
}
