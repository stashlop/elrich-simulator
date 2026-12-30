// The part of voice chat that runs on the browser's sound thread. A slow picture, or a street that is being built, never makes a voice stutter here.
import { Cleaner, Limiter, Player, RATE, Resampler, type MicMode } from './dsp';

declare class AudioWorkletProcessor { readonly port: MessagePort } declare const sampleRate: number, currentFrame: number; declare function registerProcessor(n: string, c: new (o: { processorOptions: never }) => AudioWorkletProcessor): void;
/** What the page tells the microphone, and one friend's voice. */
export type ToMic = MicMode | null; export type ToEar = { n: number; x: Float32Array; start: boolean; end: boolean; fair: boolean } | null;
export type FromMic = { n: number; age: number; end: boolean; loud: number; x: Float32Array } | { level: number; on: boolean; gain: number };
export interface FromEar { on: boolean; loud: number; trip?: { wait: number; aim: number; played: number; filled: number } }

class MicTap extends AudioWorkletProcessor {
  private live = true; private r = new Resampler(sampleRate, RATE); private c: Cleaner; private k = 0;
  constructor(o: { processorOptions: { n: number; gain: number } }) { super(); this.c = new Cleaner(t => this.port.postMessage(t, [t.x.buffer as ArrayBuffer]), o.processorOptions.n, o.processorOptions.gain); this.port.onmessage = (e: MessageEvent<ToMic>) => { if (e.data) this.c.mode = e.data; else { this.live = false; this.port.onmessage = null; } }; }
  private put = (v: number) => this.c.put(v);
  process(q: Float32Array[][]) { if (!this.live) return false; const x = q[0][0]; if (x) this.r.run(x, this.put); if (++this.k * 128 >= sampleRate * 0.05) { this.k = 0; this.port.postMessage({ level: this.c.level, on: this.c.on, gain: this.c.volume }); } return this.live; }
}
class EarTap extends AudioWorkletProcessor {
  private live = true; private p = new Player(); private was = false; private k = 0; private s = 0; private buf = new Float32Array(128); private left: number[] = []; private r = sampleRate === RATE ? null : new Resampler(RATE, sampleRate);
  constructor() { super(); this.port.onmessage = (e: MessageEvent<ToEar>) => { const d = e.data; if (d) return this.p.push(this.now, d.n, d.x, d); this.live = false; this.port.onmessage = null; this.p = null as never; /* half a megabyte */ }; }
  private get now() { return currentFrame / sampleRate * RATE; }
  process(_q: Float32Array[][], out: Float32Array[][]) {
    if (!this.live) return false; const o = out[0][0]; if (!o) return true; let on: boolean; if (!this.r) on = this.p.pull(this.now, o); else { on = this.p.talking; while (this.left.length < o.length) { on = this.p.pull(this.now, this.buf); this.r.run(this.buf, v => this.left.push(v)); } o.set(this.left.splice(0, o.length)); }
    if (on !== this.was || (on && ++this.k * 128 >= sampleRate * 0.06)) { this.k = 0; const t = ++this.s % 8 === 0 || on !== this.was; this.was = on; this.port.postMessage({ on, loud: this.p.loud, ...(t ? { trip: this.p.trip(this.now) } : {}) }); } return this.live;
  }
}
/** All friends together, before they reach the speakers: several who shout at once are turned down in time, and nothing is bent. */
class Together extends AudioWorkletProcessor {
  private a = new Limiter(0.95); private b = new Limiter(0.95); private still = 0;
  process(q: Float32Array[][], out: Float32Array[][]) {
    const i = q[0], o = out[0]; if (!i[0]) { if (this.still > 1) return true; this.still++; } else this.still = 0; const l = i[0], r = i[1] ?? l; for (let k = 0; k < o[0].length; k++) { const x = l ? l[k] : 0, y = r ? r[k] : 0, m = Math.max(Math.abs(x), Math.abs(y)); o[0][k] = this.a.run(x, m); if (o[1]) o[1][k] = this.b.run(y, m); } return true;
  }
}
registerProcessor('voice-all', Together as never); registerProcessor('voice-mic', MicTap as never); registerProcessor('voice-ear', EarTap as never);
