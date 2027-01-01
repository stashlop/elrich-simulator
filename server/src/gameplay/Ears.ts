import { DT, HEAD_START, HEAR } from '../../../shared/constants';
import { clamp } from '../../../shared/rng';
import type { Match, MPlayer } from './Match';

/** What the night hears. People who talk, into their microphone or through the quick chat, carry as far as they are loud. */
export class Ears {
  /** Everybody's talking together makes time pass faster for whatever is on its way: this much per second. */ pull = 0; private knock = 0;
  constructor(private m: Match) {}
  /** Somebody talks this loudly for this long. Whoever is down or taken makes no difference any more. */
  hear(p: MPlayer, loud: number, secs: number) { const m = this.m; if (m.t < HEAD_START || p.st.down || m.over || p === m.beast) return; if (m.chaos && loud > 0.15) m.betrayed(p, loud); p.loud = m.t < p.loudUntil ? Math.max(p.loud * 0.9, loud) : loud; p.loudUntil = Math.max(p.loudUntil, m.t + secs); }
  /** How loud they are right now, 0 when silent. */
  of(p: MPlayer) { return p.loudUntil > this.m.t && !p.st.down ? p.loud : 0; }
  /** How far a voice of this loudness reaches the anomaly tonight. */
  range(loud: number) { const m = this.m; return (HEAR.whisper + (HEAR.shout - HEAR.whisper) * loud) * HEAR.ear[m.settings.level ?? 'normal'] * (1 + HEAR.grow * (m.haunt.phase - 1)) * (m.rain ? HEAR.rain : 1); }
  /** Heard from this place? */
  from(p: MPlayer, x: number, z: number) { const l = this.of(p); return l > 0 && Math.hypot(p.st.x - x, p.st.z - z) < this.range(l); }
  tick() {
    const m = this.m; let sum = 0; for (const f of m.side) { const l = this.of(f); sum += l; f.noise = clamp(f.noise + DT * (l * (m.rain ? HEAR.rain : 1) - f.noise * 0.075), 0, 5); }
    this.pull = Math.min(1, sum) * HEAR.pull * HEAR.ear[m.settings.level ?? 'normal'] * (m.rain ? HEAR.rain : 1);
    // whoever calls out close to where Elrich hides gets an answer, once in a while
    const e = m.lost; if (sum && !m.dawn && !e.by && m.t > this.knock && e.st.hidden >= 0) { const at = e.at, f = m.friends.find(q => this.of(q) > 0.45 && Math.hypot(q.st.x - at.x, q.st.z - at.z) < HEAR.elrich); if (f) { this.knock = m.t + 9; for (const q of m.players) if (Math.hypot(q.st.x - at.x, q.st.z - at.z) < HEAR.elrich * 1.5) m.ev(q, { k: 'sfx', s: 'knock', x: at.x, z: at.z }); } }
  }
}
