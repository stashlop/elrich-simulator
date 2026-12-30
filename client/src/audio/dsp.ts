// What happens to a voice between the microphone and the internet, and between the internet and the ears. Plain arithmetic at 48 kHz, without anything of the browser, so that tests can listen to it.
import { LEAD, loudness, SPEECH } from '../../../shared/speech';

export const RATE = 48000, STEP = RATE * SPEECH.ms / 1000;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

/** Whatever rate a sound card runs at, speech is handled at 48 kHz. Smooth curves through four neighbours. */
export class Resampler {
  private h = [0, 0, 0, 0]; private at = 0;
  constructor(readonly from: number, readonly to: number) {}
  run(x: Float32Array, out: (v: number) => void) { if (this.from === this.to) { for (const v of x) out(v); return; } const k = this.from / this.to, h = this.h; for (const v of x) { h[0] = h[1]; h[1] = h[2]; h[2] = h[3]; h[3] = v; while (this.at < 1) { const t = this.at, c = (h[2] - h[0]) / 2, a = h[0] - 2.5 * h[1] + 2 * h[2] - h[3] / 2, b = (h[3] - h[0]) / 2 + 1.5 * (h[1] - h[2]); out(((b * t + a) * t + c) * t + h[1]); this.at += k; } this.at -= 1; } }
}

/** Never lets a peak through, and never bends the sound to do it: it sees peaks 2 ms ahead and turns the volume down in time. */
export class Limiter {
  private d = new Float32Array(96); private p = new Float32Array(96); private i = 0; private g = 1; private most = 0;
  constructor(private top: number) {}
  /** `a`: how loud this moment counts as; for two ears, the louder of both, so that nobody seems to move. */
  run(v: number, a = Math.abs(v)) {
    const i = this.i, out = this.d[i], gone = this.p[i]; this.d[i] = v; this.p[i] = a; a = this.p[i]; /* rounded like the ones it is compared with */ this.i = i + 1 === 96 ? 0 : i + 1;
    if (a >= this.most) this.most = a; else if (gone >= this.most) { let m = 0; for (const q of this.p) if (q > m) m = q; this.most = m; }
    const want = this.most > this.top ? this.top / this.most : 1; this.g += (want - this.g) * (want < this.g ? 0.07 : 0.0004); const o = out * this.g; return o > this.top ? this.top : o < -this.top ? -this.top : o;
  }
}

/** One step of speech that is ready to be compressed. */
export interface Take { n: number; age: number; end: boolean; loud: number; x: Float32Array }
/** How the microphone is used: always on, or only while a key is held. `live`: there is somebody to talk to. */
export interface MicMode { open: boolean; held: boolean; live: boolean }

/**
 * The speaker's side. Takes away rumble, hears whether somebody is talking, brings every voice to the same volume, and cuts it into steps.
 * Echo and steady noise are already gone by then: the browser does that, because it knows what the speakers play.
 */
export class Cleaner {
  mode: MicMode = { open: false, held: false, live: false }; /** What the microphone picks up right now, 0 to 1. */ level = 0; /** Being sent. */ on = false;
  private x = new Float32Array(STEP); private i = 0; private z1 = 0; private z2 = 0; private raw = 0; private lead: Float32Array[] = []; private age = 0; private hang = 0; private floor = 0.002; private usual: number; private gain: number; private heard = 0; private hush = 1; private lim = new Limiter(0.89); private b: number[]; private a: number[];
  /** `n`: the present step on a clock that all of this speaker's sentences share. `gain`: what suited this microphone last time. */
  constructor(private out: (t: Take) => void, private n = 0, gain = 1.5) { this.gain = gain; this.usual = 0.1 / gain; const w = 2 * Math.PI * 85 / RATE, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), q = 1 + al; this.b = [(1 + c) / 2 / q, -(1 + c) / q, (1 + c) / 2 / q]; this.a = [-2 * c / q, (1 - al) / q]; }
  get volume() { return this.gain; }
  /** One sample at 48 kHz. */
  put(v: number) {
    const o = this.b[0] * v + this.z1; this.z1 = this.b[1] * v - this.a[0] * o + this.z2; this.z2 = this.b[2] * v - this.a[1] * o; this.raw += o * o; this.x[this.i++] = o; if (this.i === STEP) this.step();
  }
  private step() {
    const x = this.x, m = this.mode, rms = Math.sqrt(this.raw / STEP); this.x = new Float32Array(STEP); this.i = 0; this.raw = 0; this.n++;
    // the quietest it has been lately is the room; whoever talks stands out from it
    this.floor = clamp(this.floor + (rms < this.floor ? (rms - this.floor) * 0.3 : this.floor * 0.004), 0.0003, 0.02); const speech = rms > Math.max(0.0018, this.floor * (this.on ? 2.2 : 3));
    // slowly towards the same volume for everybody, quickly only in the first second
    if (speech) { this.heard++; this.usual = clamp(this.usual + (rms - this.usual) * (this.heard < 50 ? 0.06 : 0.01), 0.006, 0.35); }
    const want = clamp(0.1 / this.usual, 0.35, 12), before = this.gain; if (speech) this.gain *= clamp(want / this.gain, 1 / (this.heard < 50 ? 1.04 : 1.012), this.heard < 50 ? 1.03 : 1.006);
    this.level = clamp(rms / this.usual * 0.5, 0, 1); const loud = speech ? loudness(rms, this.usual) : 0;
    // while a key is held, the breaths between words are kept, but what hisses in them is turned down
    const quiet = this.hush, hush = this.hush += ((speech ? 1 : clamp(rms / (this.floor * 3 + 1e-6), 0.3, 1)) - this.hush) * (speech ? 0.8 : 0.15); for (let i = 0; i < STEP; i++) { const t = i / STEP; x[i] = this.lim.run(x[i] * (before + (this.gain - before) * t) * (quiet + (hush - quiet) * t)); }
    if (m.open ? speech : m.held) this.hang = m.open ? 16 : 5; const go = m.live && this.hang > 0; if (this.hang) this.hang--;
    if (go) {
      if (!this.on) { this.on = true; this.age = 0; const l = this.lead; this.lead = []; const first = l[0] ?? x; for (let i = 0; i < 480; i++) first[i] *= i / 480; l.forEach((y, k) => this.out({ n: this.n - l.length + k, age: this.age++, end: false, loud, x: y })); }
      const end = this.hang === 0; if (end) for (let i = 0; i < STEP; i++) x[i] *= 1 - i / STEP; this.out({ n: this.n, age: this.age++, end, loud, x }); if (end) this.on = false;
    } else { this.on = false; this.lead.push(x); if (this.lead.length > LEAD) this.lead.shift(); }
  }
}

/** What a friend's voice went through on its way, for the display and for tests. All in milliseconds. */
export interface Trip { /** Between arriving and being played. */ wait: number; /** How long it should be, going by how unevenly the voice arrives. */ aim: number; /** Played so far, and how much of that had to be made up. */ played: number; filled: number }
const SIZE = 1 << 17, MASK = SIZE - 1, SEAM = 240;

/**
 * The listener's side: evens out how the pieces arrive. It waits just as long as this line needs, stretches or shortens the voice by whole vibrations when that changes, which nobody hears, and carries a sound on where a piece got lost.
 */
export class Player {
  private b = new Float32Array(SIZE); /** Where the next sound is written, and where the next one is read. */ private w = 4096; private r = 4096; /** On the speaker's clock, in samples: where the sound that has been written ends. */ private end = 0; private going = false; /** The sentence ends with what has been written. */ private last = true;
  private late = new Float64Array(300); private count = 0; /** This many in a row came far too late. */ private odd = 0; private base = 0; private aim = STEP * 2; private since = 0; private rest = 0; private ghost: Ghost | null = null; /** Made up while nothing came, and not yet replaced. */ private made = 0; private level = 0; private gain = 1; private goal = 1; private sum = 0; private k = 0; private played = 0; private filled = 0;
  /** Heard right now, and how loudly, 0 to 1. */ get talking() { return this.going; } get loud() { return this.going ? clamp(this.level * 5, 0, 1) : 0; }
  trip(now: number): Trip { return { wait: this.going ? Math.round((now - this.base - this.end + (this.w - this.r)) / 48) : 0, aim: Math.round(this.aim / 48), played: Math.round(this.played / 48), filled: Math.round(this.filled / 48) }; }
  /** What was learned about the line no longer counts. */
  private reset() { this.count = this.odd = 0; this.aim = STEP * 2; }

  /** Sound that belongs to step `n` of the speaker's clock has arrived at `now`. `start`: a sentence begins with it. `end`: one ends with it. `fair`: it was sent as soon as it was spoken, so its arrival says something about the line. */
  push(now: number, n: number, x: Float32Array, o: { start?: boolean; end?: boolean; fair?: boolean } = {}) {
    const at = n * STEP, v = now - at; this.odd = this.count && v - this.base > RATE * 0.5 ? this.odd + 1 : 0; if (this.odd > 50) this.reset(); /* not one hiccup, but their clock, or the line, is no longer what it was */ if (o.fair) this.learn(v); else if (!this.count) this.base = v;
    let soft = false; // it does not carry on from what was heard before
    if (this.going || this.w > this.r) {
      const miss = Math.min(RATE, at - this.end); if (o.start || miss > STEP * 6) { const g = this.last ? 0 : SEAM; if (g) this.fade(); this.blank(miss - g - this.made); soft = true; } // a pause, not a loss
      else { const n = miss - this.made; if (n > 0) { this.ghost ??= new Ghost(this.b, this.w); for (let i = 0; i < n; i++) this.b[this.w++ & MASK] = this.ghost.next(); this.filled += n; } }
    } else { this.ghost = null; soft = true; }
    const g = this.ghost, b = this.b, m = g ? Math.min(SEAM, x.length) : 0; for (let i = 0; i < m; i++) x[i] = g!.next() * (1 - i / m) + x[i] * (i / m); if (soft) for (let i = 0; i < SEAM && i < x.length; i++) x[i] *= i / SEAM; for (let i = 0; i < x.length; i++) b[this.w++ & MASK] = x[i]; if (this.w - this.r > SIZE / 2) this.r = this.w - SIZE / 2;
    this.ghost = null; this.made = 0; this.end = at + x.length; this.last = !!o.end;
  }
  /** Lets the voice die away where its end never arrived. */
  private fade() { const g = this.ghost ?? new Ghost(this.b, this.w); for (let i = 0; i < SEAM; i++) this.b[this.w++ & MASK] = g.next() * (1 - i / SEAM); this.ghost = null; }
  private blank(n: number) { for (let i = 0; i < n; i++) this.b[this.w++ & MASK] = 0; }
  /** How late this one was compared with the quickest lately. The wait covers nearly all of them. */
  private learn(v: number) {
    const L = this.late; if (!this.count) this.base = v; L[this.count++ % L.length] = v; if (this.count > 12 && this.count % 5) { if (v < this.base) this.base = v; return; } const l = L.slice(0, Math.min(this.count, L.length)).sort(), aim = clamp(l[Math.min(l.length - 1, Math.floor(l.length * 0.99))] - l[0] + 480, 720, RATE * 0.7); this.base = l[0]; this.aim = this.count < 25 ? Math.max(aim, STEP * 1.5) : aim;
  }

  /** Fills `out` with what is to be heard at `now`. */
  pull(now: number, out: Float32Array) {
    const N = out.length, b = this.b; let i = 0;
    if (!this.going) { if (this.w > this.r && now >= this.base + this.end - (this.w - this.r) + this.aim) { this.going = true; this.rest = 0; } else { out.fill(0); return false; } }
    this.pace(now);
    while (i < N) {
      if (this.r < this.w) { out[i++] = b[this.r++ & MASK]; continue; }
      if (this.last || this.made > RATE * 0.12) { this.going = false; this.last = true; this.ghost = null; this.made = 0; out.fill(0, i); break; } // nothing more is coming
      this.ghost ??= new Ghost(b, this.w); b[this.w++ & MASK] = out[i++] = this.ghost.next(); this.r++; this.made++; this.filled++;
    }
    this.played += i; let e = 0; for (let k = 0; k < N; k++) { e += out[k] * out[k]; out[k] *= this.gain += (this.goal - this.gain) * 0.00005; } this.level += (Math.sqrt(e / N) - this.level) * 0.12; this.even(e, N); return true;
  }
  /** Keeps friends at the same volume whatever their game sends. Gently: nobody should hear it happen. */
  private even(e: number, n: number) { this.sum += e; if ((this.k += n) < STEP) return; const r = Math.sqrt(this.sum / this.k); this.sum = this.k = 0; if (r > 0.012) this.goal = clamp(this.goal * (1 + clamp(0.1 / r / this.goal - 1, -0.5, 0.5) * 0.006), 0.5, 2.2); }
  /** Too far behind: leaves out a vibration. Too close: repeats one. */
  private pace(now: number) {
    const b = this.b, have = this.w - this.r, off = now - (this.base + this.end - have) - this.aim; this.since++; if (this.since < this.rest) return;
    if (off > RATE * 0.6 && have > STEP * 4) { const cut = Math.min(have - STEP * 2, off) & ~1; this.join(this.r, this.r + cut); this.r += cut; this.since = 0; return; } // hopelessly behind
    // in a pause, or where one vibration is just like the next; the longer it takes to find such a place, the less it is picky
    if (off > 600 && have > 1500) { const p = period(b, this.r, 1); if (this.fine(p, off)) { this.join(this.r, this.r + p.lag, p.lag); this.r += p.lag; this.rest = off > 4000 ? 5 : 8; } else this.rest = 3; this.since = 0; return; }
    if (off < -480 && have > SEAM * 2) { const p = period(b, this.r, -1); if (this.fine(p, -off * 2)) { this.join(this.r, this.r - p.lag, p.lag); this.r -= p.lag; this.filled += p.lag; this.rest = 8; } else this.rest = 3; this.since = 0; }
  }
  private fine(p: { like: number; power: number }, off: number) { return p.power < 1e-5 || Math.sqrt(p.power) < this.level * 0.12 || p.like > clamp(1 - off / 8000, 0.5, 0.92); }
  /** What would have come at `from` turns into what comes at `to`, within one vibration. */
  private join(from: number, to: number, n = SEAM) { n = clamp(n, 120, 480); const b = this.b, t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = b[from + i & MASK] * (1 - i / n) + b[to + i & MASK] * (i / n); for (let i = 0; i < n; i++) b[to + i & MASK] = t[i]; }
}

/** The length of one vibration of the voice around `at`, compared forwards (1) or backwards (-1), and how alike two of them are. */
export function period(b: Float32Array, at: number, dir: 1 | -1, n = 480) {
  let best = -1, lag = 480, power = 0; for (let k = 0; k < n; k += 4) power += b[at + k & MASK] ** 2; power /= n / 4;
  const like = (l: number, d: number) => { let xy = 0, xx = 1e-9, yy = 1e-9; for (let k = 0; k < n; k += d) { const p = b[at + k & MASK], q = b[at + k + dir * l & MASK]; xy += p * q; xx += p * p; yy += q * q; } return xy / Math.sqrt(xx * yy); };
  for (let l = 120; l <= 720; l += 4) { const c = like(l, 8); if (c > best) { best = c; lag = l; } } let fine = -1, f = lag; for (let l = lag - 4; l <= lag + 4; l++) { const c = like(l, 2); if (c > fine) { fine = c; f = l; } } return { lag: f, like: fine, power };
}
/** Carries a voice on where a piece is missing: its last vibration again and again, fading away before it sounds like a machine. */
export class Ghost {
  private loop: Float32Array; private i = 0; /** What is left of the step between the last real sound and the first repeated one. */ private seam: number;
  constructor(b: Float32Array, at: number) { const p = period(b, at - 480, -1), L = p.like > 0.4 ? p.lag : 720, l = this.loop = new Float32Array(L), s = Math.min(120, L >> 2); for (let i = 0; i < L; i++) l[i] = b[at - L + i & MASK]; for (let i = 0; i < s; i++) { const t = (i + 1) / s; l[L - s + i] = b[at - s + i & MASK] * (1 - t) + b[at - L - s + i & MASK] * t; } this.seam = b[at - 1 & MASK] - b[at - L - 1 & MASK]; }
  next() { const i = this.i++, g = i < 480 ? 1 : Math.max(0, 1 - (i - 480) / 2880); this.seam *= 0.97; return g ? (this.loop[i % this.loop.length] + this.seam) * g : 0; }
}
