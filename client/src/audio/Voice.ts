import { loudness, pack, SPEECH, unpack } from '../../../shared/speech';
import { desktop } from '../game/desktop';
import { onPrefs, prefs } from '../game/prefs';
import type { AudioEngine, Mouth } from './AudioEngine';

export type Mic = 'off' | 'push' | 'open';
/** `idle` means that nothing needs the microphone right now. */
export type MicState = 'idle' | 'asking' | 'on' | 'insecure' | 'unsupported' | 'denied' | 'missing';
export const TALK_KEY = 'KeyG';
const RATE = 48000, FRAME = RATE * SPEECH.ms / 1000;
const TAP = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.i=0}process(q){const c=q[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.i++]=c[k];if(this.i===1024){this.port.postMessage(this.b);this.b=new Float32Array(1024);this.i=0}}return true}})`;
/** What stands in the way, in words that help. */
export const TROUBLE: Partial<Record<MicState, string>> = {
  insecure: 'Voice chat does not work at this address. Play on the website or in the Windows app.', unsupported: 'This browser cannot do voice chat. Chrome, Edge and the Windows app can.',
  denied: desktop ? 'Windows blocks the microphone. Open Settings, Privacy & security, Microphone, and allow desktop apps to use it.' : 'The browser blocks the microphone. Click the icon to the left of the address, allow it, then choose again.', missing: 'No microphone found. Plug one in, then choose again.',
};

interface Peer { dec: AudioDecoder | null; mouth: Mouth; /** When the next piece starts to play. */ next: number; ts: number; heard: number; until: number; rec: Float32Array[]; clips: Float32Array[] }

/**
 * Friends talk to each other through the game server, which passes the sound on and forgets it. The microphone runs only while it is switched on
 * and there is somebody, or something, to hear it.
 */
export class Voice {
  state: MicState = 'idle'; /** What the microphone picks up, 0 to 1. */ level = 0; /** Being sent right now. */ talking = false; readonly muted = new Set<string>(); /** Sends one piece to the server. */ send: (d: Uint8Array) => void = () => {};
  private peers = new Map<string, Peer>(); private why = new Set<string>(); private watchers = new Set<() => void>(); private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private enc: AudioEncoder | null = null; private run = 0; private held = false; private tail = 0; private n = 0; private ts = 0; private deaf = false;
  /** False when everybody else is a bot: then only how loud somebody talks leaves this computer. */ company = false; /** Only watching: nothing in the night hears this person. */ guest = false;
  constructor(private a: AudioEngine) {
    const typing = (e: Event) => (e.target as HTMLElement).closest?.('input,select,textarea'); addEventListener('keydown', e => { if (e.code === TALK_KEY && !typing(e)) this.held = true; }); addEventListener('keyup', e => { if (e.code === TALK_KEY) this.held = false; }); addEventListener('blur', () => { this.held = false; });
    let was = prefs.mic; onPrefs(() => { if (prefs.mic !== was) { was = prefs.mic; void this.check(true); } });
  }
  watch(f: () => void) { this.watchers.add(f); return () => { this.watchers.delete(f); }; }
  private set(s: MicState) { this.state = s; for (const f of this.watchers) f(); }
  /** Somebody could hear it, or stops being able to: a room, or the settings with their level meter. */
  want(who: string, on: boolean) { if (on === this.why.has(who)) return; if (on) this.why.add(who); else this.why.delete(who); void this.check(); }
  private async check(again = false) {
    const on = prefs.mic !== 'off' && this.why.size > 0; if (!on) { this.stop(); return this.set('idle'); } if (this.state === 'on' || this.state === 'asking') return; if (!again && this.state !== 'idle') return; // asking again after a refusal is up to the player
    if (!isSecureContext || !navigator.mediaDevices) return this.set('insecure'); if (!('AudioEncoder' in window) || !('audioWorklet' in AudioContext.prototype)) return this.set('unsupported');
    const run = ++this.run; this.set('asking');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 } }); if (run !== this.run) { for (const t of s.getTracks()) t.stop(); return; }
      this.stream = s; const c = this.ctx = new AudioContext(), url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })); try { await c.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); } if (run !== this.run) return;
      const tap = new AudioWorkletNode(c, 'tap'); tap.port.onmessage = e => { if (run === this.run) this.feed(e.data as Float32Array, c.sampleRate); }; c.createMediaStreamSource(s).connect(tap).connect(c.destination); void c.resume(); s.getAudioTracks()[0].addEventListener('ended', () => { if (run === this.run) { this.stop(); this.set('missing'); } });
      this.enc = await this.encoder(); if (run !== this.run) { this.shut(); return; } this.set('on');
    } catch (e) { if (run !== this.run) return; this.stop(); const n = (e as Error).name; this.set(n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'NotReadableError' ? 'missing' : n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'unsupported'); }
  }
  private shut() { try { this.enc?.close(); } catch { /* closed itself after an error */ } this.enc = null; }
  private stop() { this.run++; for (const t of this.stream?.getTracks() ?? []) t.stop(); this.stream = null; void this.ctx?.close(); this.ctx = null; this.shut(); this.level = 0; this.talking = false; this.fill = 0; this.before = null; }

  // ---------- out ----------
  private parts: Uint8Array[] = []; private span = 0; private loud = 0;
  private async encoder() {
    const base: AudioEncoderConfig = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: SPEECH.bits }, best = { ...base, opus: { frameDuration: SPEECH.ms * 1000, application: 'voip', signal: 'voice' } } as AudioEncoderConfig, fine = async (c: AudioEncoderConfig) => { try { return !!(await AudioEncoder.isConfigSupported(c)).supported; } catch { return false; } }, long = await fine(best);
    const e = new AudioEncoder({ output: c => { const d = new Uint8Array(c.byteLength); c.copyTo(d); this.parts.push(d); this.span += c.duration ?? (long ? SPEECH.ms : 20) * 1000; if (this.span >= SPEECH.ms * 1000 - 100) this.post(); }, error: err => { console.warn('[voice]', err); if (this.enc === e) this.enc = null; } }); e.configure(long ? best : base); return e;
  }
  private post() { if (this.parts.length) this.send(pack(this.n++, this.loud, this.parts)); this.parts = []; this.span = 0; }
  private acc = new Float32Array(FRAME); private fill = 0; private step = 0; private prev = 0; private before: Float32Array | null = null; private floor = 0.002; private usual = 0.05;
  /** Whatever the sound card's rate is, speech leaves at 48 kHz. */
  private feed(d: Float32Array, rate: number) { const k = rate / RATE; while (this.step < d.length) { const i = Math.floor(this.step), f = this.step - i, a = i ? d[i - 1] : this.prev; this.acc[this.fill++] = a + (d[i] - a) * f; this.step += k; if (this.fill === FRAME) { this.fill = 0; this.frame(this.acc.slice()); } } this.step -= d.length; this.prev = d[d.length - 1]; }
  private frame(x: Float32Array) {
    let e = 0; for (const v of x) e += v * v; const rms = Math.sqrt(e / x.length); this.floor += rms < this.floor ? (rms - this.floor) * 0.3 : this.floor * 0.012; this.floor = Math.max(0.0004, Math.min(0.02, this.floor)); const speech = rms > Math.max(0.006, this.floor * 2.8);
    if (speech) this.usual = Math.max(0.012, Math.min(0.2, this.usual + (rms - this.usual) * 0.025)); this.level = Math.min(1, rms / this.usual * 0.5); this.loud = speech ? loudness(rms, this.usual) : 0;
    if (prefs.mic === 'push' ? this.held : speech) this.tail = prefs.mic === 'push' ? 3 : 7; const on = this.tail > 0 && this.why.has('room'); if (this.tail) this.tail--;
    if (on) { if (!this.talking && this.before) this.encode(this.before); this.encode(x); } else if (this.talking) void this.enc?.flush().then(() => this.post()).catch(() => {}); this.talking = on; this.before = on ? null : x;
  }
  private encode(x: Float32Array) {
    if (!this.company || !this.enc) { if (this.loud) this.send(pack(this.n++, this.loud, [])); return; } const g = Math.max(0.7, Math.min(8, 0.11 / this.usual)); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g);
    if (this.enc.state !== 'configured' || this.enc.encodeQueueSize > 8) return; const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: x.length, numberOfChannels: 1, timestamp: this.ts, data: x as Float32Array<ArrayBuffer> }); this.ts += SPEECH.ms * 1000; this.enc.encode(d); d.close();
  }

  // ---------- in ----------
  /** The first time somebody talks and this browser cannot play it. */ onDeaf: () => void = () => {};
  private peer(id: string) { let p = this.peers.get(id); if (!p) this.peers.set(id, p = { dec: null, mouth: this.a.mouth(), next: 0, ts: 0, heard: 0, until: 0, rec: [], clips: [] }); return p; }
  hear(id: string, d: ArrayBuffer | Uint8Array) {
    if (this.muted.has(id)) return; const u = unpack(d instanceof Uint8Array ? d : new Uint8Array(d)); if (!u?.parts.length) return; if (!('AudioDecoder' in window)) { if (!this.deaf) { this.deaf = true; this.onDeaf(); } return; }
    const p = this.peer(id), now = performance.now(); if (now - p.heard > 500) this.keep(p); p.heard = now;
    if (!p.dec || p.dec.state === 'closed') { p.dec = new AudioDecoder({ output: a => { const x = new Float32Array(a.numberOfFrames), rate = a.sampleRate; try { a.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); } finally { a.close(); } this.play(p, x, rate); }, error: e => console.warn('[voice]', e) }); p.dec.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }); }
    for (const data of u.parts) { p.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: p.ts, data: data as Uint8Array<ArrayBuffer> })); p.ts += SPEECH.ms * 1000 / u.parts.length; }
  }
  /** A short wait at the start of every sentence evens out the trip through the internet. Whatever comes far too late is left out, so nobody lags behind for the rest of the night. */
  private play(p: Peer, x: Float32Array, rate: number) { const now = this.a.time; if (p.next < now + 0.015) p.next = now + 0.13; else if (p.next > now + 0.75) return; p.mouth.say(x, rate, p.next); p.next += x.length / rate; p.until = performance.now() + (p.next - now) * 1000 + 60; if (rate === RATE && p.rec.length < 60) p.rec.push(x); }
  /** Remembers the last few things somebody said, for as long as this room exists and only in this computer's memory: the anomaly likes to repeat them. */
  private keep(p: Peer) { const n = p.rec.reduce((a, x) => a + x.length, 0); if (n > RATE * 0.65) { const c = new Float32Array(Math.min(n, RATE * 2.3)); let i = 0; for (const x of p.rec) { if (i >= c.length) break; c.set(x.subarray(0, c.length - i), i); i += x.length; } p.clips = [...p.clips, c].slice(-3); } p.rec = []; }
  clip(id: string): Float32Array | null { const p = this.peers.get(id); if (!p || this.muted.has(id)) return null; if (performance.now() - p.heard > 500) this.keep(p); return p.clips.length ? p.clips[Math.floor(Math.random() * p.clips.length)] : null; }
  speaking(id: string) { return (this.peers.get(id)?.until ?? 0) > performance.now(); }
  get anybody() { for (const id of this.peers.keys()) if (this.speaking(id)) return true; return false; }
  /** Where a friend stands. Null when they are too far away for anything but the phone, undefined when everybody is in the same place, as in the lobby. */
  place(id: string, at: { x: number; y: number; z: number } | null | undefined, d = 0, rain = false) { this.peers.get(id)?.mouth.at(at, d, rain); }
  here() { for (const p of this.peers.values()) p.mouth.at(undefined, 0, false); }
  mute(id: string, on: boolean) { if (on) this.muted.add(id); else this.muted.delete(id); for (const f of this.watchers) f(); }
  /** In a room with these people, or in none. */
  room(people: string[] | null, guest = false) { if (guest !== this.guest) { this.guest = guest; for (const f of this.watchers) f(); } this.company = !!people?.length; for (const [id, p] of this.peers) if (!people?.includes(id)) { try { p.dec?.close(); } catch { /* already closed */ } p.mouth.close(); this.peers.delete(id); } if (!people) this.muted.clear(); this.want('room', !!people); }
}
