import { LEAD, type Speech } from '../../../shared/speech';

/** One compressed step of speech, ready to be decoded. */
export interface Step { n: number; data: Uint8Array; /** A sentence begins or ends with it. */ start: boolean; end: boolean; /** Sent as soon as it was spoken. */ fair: boolean }
/**
 * Puts one friend's speech in order. Every step comes out once, although it may arrive twice: again in the next piece, in case the first got lost, or on two ways while one takes over from the other.
 */
export class Order {
  private next = -1; private at = 0; /** Of all the pieces that came straight from them: how many there should have been, and how many never arrived. */ private due = 0; private gone = 0; private seen = -1;
  /** `alone`: every step was sent in a piece of its own, as on a straight line. */
  take(s: Speech, now: number, alone = false): Step[] {
    const out: Step[] = [], k = s.parts.length; if (!k) return out; if (this.next < 0 || now - this.at > 60_000) this.next = -1; this.at = now;
    let n = this.next < 0 ? s.n : this.next + ((s.n - this.next) << 16 >> 16); if (this.next >= 0 && Math.abs(n - this.next) > 1500) { this.next = -1; n = s.n; } // more than half a minute away: they have started anew
    if (alone) { const d = this.seen < 0 ? 1 : (s.n - this.seen) << 16 >> 16; if (d > 0) { const m = d <= s.age && d < 50 ? d : 1; this.due += m; this.gone += m - 1; this.seen = s.n; } else if (d < -50) this.seen = s.n; else if (this.gone) this.gone--; }
    for (let i = 0; i < k; i++) {
      const m = n - (k - 1 - i), age = s.age === 255 ? 255 : s.age - (k - 1 - i); if (age < 0 || (this.next >= 0 && m < this.next)) continue;
      const gap = this.next < 0 ? 0 : m - this.next, start = this.next < 0 || age === 0 || (age < 255 && age < gap); this.next = m + 1;
      out.push({ n: m, data: s.parts[i], start, end: s.end && i === k - 1, fair: age >= LEAD });
    } return out;
  }
  /** Of a hundred pieces, how many got lost lately. Most of them can be put back from the next piece. */
  loss() { const l = this.due ? this.gone / this.due * 100 : 0; if (this.due > 150) { this.due /= 2; this.gone /= 2; } return l; }
}
