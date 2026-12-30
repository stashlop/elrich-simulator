import { carry, PHONE, REACH_RAIN, seal, SPEECH, unpack, unseal, type Speech } from '../../../shared/speech';
import { Links, type Line } from '../multiplayer/Link';
import { desktop } from '../game/desktop';
import { onPrefs, prefs, savePrefs } from '../game/prefs';
import { handheld } from '../game/touch';
import type { AudioEngine, Mouth } from './AudioEngine';
import { RATE, STEP, type Take, type Trip } from './dsp';
import { Order, type Step } from './order';
import type { FromEar, FromMic, ToEar, ToMic } from './voice.worklet';

export type Mic = 'off' | 'push' | 'open';
/** `idle` means that nothing needs the microphone right now. */
export type MicState = 'idle' | 'asking' | 'on' | 'insecure' | 'unsupported' | 'denied' | 'missing';
export const TALK_KEY = 'KeyG';
/** What stands in the way, in words that help. */
export const TROUBLE: Partial<Record<MicState, string>> = {
  insecure: 'Voice chat does not work at this address. Play on the website or in the Windows app.', unsupported: 'This browser cannot do voice chat. Chrome, Edge and the Windows app can.',
  denied: desktop ? 'Windows blocks the microphone. Open Settings, Privacy & security, Microphone, and allow desktop apps to use it.' : 'The browser blocks the microphone. Click the icon to the left of the address, allow it, then choose again.', missing: 'No microphone found. Plug one in, and it switches on by itself.',
};
export const SILENT = 'Your microphone is on, but it gives no sound. Look for a mute button on it, or choose another one.';

interface Peer { id: string; order: Order; dec: AudioDecoder | null; /** Steps the decoder is working on. */ busy: Step[]; ear: AudioWorkletNode | null; early: ToEar[]; mouth: Mouth; /** Heard at the moment, how loudly, and the same for the eyes, which want it smoother. */ on: boolean; loud: number; shown: number; /** How much of them arrives at this distance, 0 to 1. */ vol: number; trip: Trip | null; heard: number; old: { n: number; at: number }; wall: number; walled: boolean; looked: number; rec: Float32Array[]; clips: Float32Array[] }
/** Where somebody stands, seen from the ears. `null`: too far away for anything but the phone. `undefined`: everybody is in the same place, as in the lobby. */
/** The sound thread only lets go of its half of something that it could still finish itself. */
const later = (f: () => void) => void setTimeout(f, 200);
export type Spot = { x: number; y: number; z: number } | null | undefined;

/**
 * Friends talk to each other. A voice goes straight from one computer to the other where that is possible, and through the game server where it is not; both ways carry the same pieces, and whoever listens
 * puts them in order. The microphone runs only while it is switched on and there is somebody, or something, to hear it.
 */
export class Voice {
  state: MicState = 'idle'; /** What the microphone picks up, 0 to 1. */ level = 0; /** Being sent right now. */ talking = false; readonly muted = new Set<string>(); readonly links = new Links();
  /** Sends one piece to the game server. */ send: (d: Uint8Array) => void = () => {}; /** Tells the server who hears this player without its help. */ lines: (ids: string[]) => void = () => {}; /** Tells the others whether the microphone is on. */ tell: (on: boolean) => void = () => {};
  /** For microphones that are always on: silenced with a tap on the talk key. */ hushed = false; /** The microphone runs, but nothing at all comes out of it. */ silent = false; mics: { id: string; name: string }[] = []; /** A try-out: say something, then hear it the way friends do. */ trying: 'say' | 'hear' | null = null;
  private peers = new Map<string, Peer>(); private names = new Map<string, string>(); private why = new Set<string>(); private watchers = new Set<() => void>(); private stream: MediaStream | null = null; private own: AudioContext | null = null; private src: MediaStreamAudioSourceNode | null = null; private tap: AudioWorkletNode | null = null; private enc: AudioEncoder | null = null; private run = 0; private held = false; private deaf = false; private earshot: string[] | null = null; private told = false; private retry = 0; private tries = 0;
  /** False when everybody else is a bot: then only how loud somebody talks leaves this computer. */ company = false; /** Only watching: nothing in the night hears this person. */ guest = false;
  constructor(private a: AudioEngine) {
    const typing = (e: Event) => (e.target as HTMLElement).closest?.('input,select,textarea'); addEventListener('keydown', e => { if (e.code !== TALK_KEY || typing(e) || e.repeat) return; if (prefs.mic === 'open') this.hush(!this.hushed); else { this.held = true; this.mode(); } }); const up = () => { if (this.held) { this.held = false; this.mode(); } }; addEventListener('keyup', e => { if (e.code === TALK_KEY) up(); }); addEventListener('blur', up);
    let was = prefs.mic, id = prefs.micId; this.links.allow(prefs.direct); onPrefs(() => { this.links.allow(prefs.direct); if (prefs.micId !== id) { id = prefs.micId; was = prefs.mic; this.stop(); void this.check(true); } else if (prefs.mic !== was) { was = prefs.mic; this.hushed = false; void this.check(true); } });
    this.links.onVoice = (i, d) => this.hear(i, d, true); this.links.loss = i => this.peers.get(i)?.order.loss() ?? 0; this.links.onChange = () => { this.lines([...this.peers.keys()].filter(i => this.links.sure(i))); this.changed(); };
    if (isSecureContext && navigator.mediaDevices) { navigator.mediaDevices.addEventListener?.('devicechange', () => void this.plugged()); void navigator.permissions?.query({ name: 'microphone' as PermissionName }).then(p => { p.onchange = () => { if (p.state === 'granted' && this.state === 'denied') void this.check(true); }; }).catch(() => { /* not every browser tells */ }); }
  }
  watch(f: () => void) { this.watchers.add(f); return () => { this.watchers.delete(f); }; }
  private changed() { const on = this.live; if (on !== this.told && this.names.size) { this.told = on; this.tell(on); } for (const f of this.watchers) f(); }
  private set(s: MicState) { this.state = s; this.changed(); }
  /** The microphone runs, and is not silenced. */ get live() { return this.state === 'on' && prefs.mic !== 'off' && !this.hushed; }

  // ---------- the microphone ----------
  /** Somebody could hear it, or stops being able to: a room, or the settings with their level meter. */
  want(who: string, on: boolean) { if (on === this.why.has(who)) return; if (on) this.why.add(who); else this.why.delete(who); void this.check(); }
  hush(on: boolean) { if (on === this.hushed) return; this.hushed = on; this.mode(); this.changed(); this.a.play('hover', { gain: 0.7, rate: on ? 0.75 : 1.25 }); }
  private mode() { this.say({ open: prefs.mic === 'open' || !!this.trying, held: this.held, live: this.trying === 'say' || (this.why.has('room') && !this.trying && !(prefs.mic === 'open' && this.hushed)) }); }
  private say(m: ToMic) { this.tap?.port.postMessage(m); }
  private async check(again = false) {
    const on = (prefs.mic !== 'off' || !!this.trying) && this.why.size > 0; if (!on) { this.stop(); return this.set('idle'); } if (this.state === 'on' || this.state === 'asking') return this.mode(); if (!again && this.state !== 'idle') return; // asking again after a refusal is up to the player
    if (!isSecureContext || !navigator.mediaDevices) return this.set('insecure'); if (!('AudioEncoder' in window) || !('audioWorklet' in AudioContext.prototype)) return this.set('unsupported');
    const run = ++this.run; this.set('asking');
    try {
      const s = await this.grab(); if (run !== this.run) { for (const t of s.getTracks()) t.stop(); return; } this.stream = s; const t = s.getAudioTracks()[0];
      // the game's own sound machine takes the microphone in as well; only browsers that cannot mix two sampling rates need a second one
      let c = this.a.context, src: MediaStreamAudioSourceNode; try { src = c.createMediaStreamSource(s); } catch { c = this.own = new AudioContext({ latencyHint: 'interactive' }); src = c.createMediaStreamSource(s); } await this.a.worklet(c); this.enc ??= await this.encoder(); if (run !== this.run) return; if (c.state !== 'running') void c.resume();
      const tap = this.tap = new AudioWorkletNode(c, 'voice-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit', processorOptions: { n: Math.floor(Date.now() / SPEECH.ms), gain: prefs.micGain } }); (this.src = src).connect(tap).connect(c.destination); let still = 0;
      tap.port.onmessage = (e: MessageEvent<FromMic>) => { if (run !== this.run) return; const d = e.data; if ('x' in d) return this.take(d); this.level = d.level; this.talking = d.on && !this.trying; still = d.level > 1e-4 ? 0 : still + 1; const dead = still > 120; if (dead !== this.silent) { this.silent = dead; this.changed(); } if (d.on && Math.abs(d.gain / prefs.micGain - 1) > 0.15) { prefs.micGain = d.gain; savePrefs(); } };
      t.addEventListener('ended', () => { if (run === this.run) this.again(); }); this.tries = 0; this.mode(); this.set('on'); void this.list();
    } catch (e) {
      if (run !== this.run) return; this.stop(); const n = (e as Error).name; if (n === 'NotReadableError' || n === 'AbortError') { this.set('missing'); return this.again(); } // another program holds it, or it is only just waking up
      this.set(n === 'NotFoundError' || n === 'OverconstrainedError' ? 'missing' : n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'unsupported');
    }
  }
  /** The microphone that was chosen or, if it is not there, the usual one. The browser takes out echo and noise: only it knows what the speakers play. */
  private async grab() { const base: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, get = (audio: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio }); if (prefs.micId) try { return await get({ ...base, deviceId: { exact: prefs.micId } }); } catch (e) { if (!/NotFound|Overconstrained|NotReadable/.test((e as Error).name)) throw e; } return get(base); }
  /** It went away in the middle of a sentence: unplugged, taken by another program, or a headset that switched itself off. */
  private again() { this.stop(); this.set('missing'); clearTimeout(this.retry); if (this.tries < 5) this.retry = window.setTimeout(() => { if (this.state === 'missing') void this.check(true); }, 300 * 2 ** this.tries++); }
  private async list() { try { const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId); this.mics = l.filter(d => d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, name: d.label || `Microphone ${i + 1}` })); const u = l.find(d => d.deviceId === 'default')?.label ?? ''; this.changed(); return u; } catch { return ''; } }
  private usual = '';
  /** Something was plugged in or pulled out. */
  private async plugged() { const had = this.mics.some(m => m.id === prefs.micId), was = this.usual; this.usual = await this.list(); if (this.state === 'missing') { this.tries = 0; return this.check(true); } const chosen = !!prefs.micId && !had && this.mics.some(m => m.id === prefs.micId), other = !prefs.micId && !!was && was !== this.usual; if (this.state === 'on' && (chosen || other)) { this.stop(); void this.check(true); } }
  private stop() { this.run++; if (this.state === 'on' || this.state === 'asking') this.state = 'idle'; clearTimeout(this.retry); for (const t of this.stream?.getTracks() ?? []) t.stop(); this.stream = null; this.say(null); this.src?.disconnect(); const t = this.tap; if (t) { t.port.onmessage = null; later(() => t.disconnect()); } this.src = this.tap = null; void this.own?.close(); this.own = null; this.shut(); this.level = 0; this.talking = false; this.silent = false; }
  private shut() { try { this.enc?.close(); } catch { /* closed itself after an error */ } this.enc = null; this.work = []; this.group = []; this.before = []; }
  /** Say something for three seconds, then hear it exactly as friends would: levelled, compressed and put together again. */
  async test() { if (this.trying) return; this.trying = 'say'; this.kept = []; this.want('test', true); this.mode(); this.changed(); await this.check(true); for (let i = 0; i < 100 && this.state === 'asking'; i++) await new Promise(r => setTimeout(r, 100)); if (this.state === 'on') { await new Promise(r => setTimeout(r, 3400)); this.trying = 'hear'; this.mode(); this.changed(); const l = this.kept, p = this.peer('me'); p.mouth.at(undefined, 1, 0, false); for (const s of l) this.decode(p, [s]); await new Promise(r => setTimeout(r, l.length * SPEECH.ms + 500)); this.drop('me'); } this.kept = []; this.trying = null; this.mode(); this.want('test', false); void this.check(); this.changed(); }
  private kept: Step[] = [];

  // ---------- out ----------
  private work: Omit<Take, 'x'>[] = []; private group: { s: Omit<Take, 'x'>; data: Uint8Array }[] = []; private before: { n: number; data: Uint8Array }[] = []; private noted = 0;
  private async encoder() {
    const base: AudioEncoderConfig = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: SPEECH.bits }, best = { ...base, opus: { frameDuration: SPEECH.ms * 1000, application: 'voip', signal: 'voice', complexity: handheld || prefs.quality === 'lowest' ? 5 : 9 } } as AudioEncoderConfig, fine = async (c: AudioEncoderConfig) => { try { return !!(await AudioEncoder.isConfigSupported(c)).supported; } catch { return false; } }, long = await fine(best);
    const e = new AudioEncoder({ output: c => { const s = this.work.shift(); if (!s || this.enc !== e) return; const d = new Uint8Array(c.byteLength); c.copyTo(d); this.ship(s, d); }, error: err => { console.warn('[voice]', err); if (this.enc === e) { this.shut(); void this.encoder().then(n => { if (this.state === 'on') this.enc = n; }); } } }); e.configure(long ? best : base); return e;
  }
  /** Everybody who may hear this player now. */
  private get audience() { const l = this.earshot; return [...this.names.keys()].filter(i => !l || l.includes(i)); }
  /** A step of speech comes from the microphone, clean and levelled. */
  private take(t: Take) {
    if (!this.trying && (!this.company || !this.audience.length)) { this.note(t); this.before = []; return; } const e = this.enc; if (e?.state !== 'configured' || e.encodeQueueSize > 10) return;
    const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: STEP, numberOfChannels: 1, timestamp: t.n * SPEECH.ms * 1000, data: t.x as Float32Array<ArrayBuffer> }); this.work.push({ n: t.n, age: t.age, end: t.end, loud: t.loud }); e.encode(d); d.close();
  }
  /** What the anomaly hears is only how loud somebody is. */
  private note(s: Omit<Take, 'x'>) { const now = performance.now(); if (this.guest || !s.loud || now - this.noted < SPEECH.tell) return; this.noted = now; this.send(seal({ ...s, parts: [] })); }
  /** Straight to everybody with a line of their own, together with what they may have missed. One piece through the server is enough for all the others. */
  private ship(s: Omit<Take, 'x'>, data: Uint8Array) {
    if (this.trying) { this.kept.push({ n: s.n, data, start: !s.age, end: s.end, fair: true }); return; }
    const all = this.audience, L = this.links; let rest = 0; const pieces: Uint8Array[] = [], B = this.before; if (!s.age) B.length = 0;
    for (const id of all) { if (!L.sure(id)) rest++; if (!L.direct(id)) continue; const more = Math.min(B.length, L.line(id).lost > 4 ? 2 : 1); L.send(id, pieces[more] ??= seal({ ...s, parts: [...B.slice(B.length - more).map(b => b.data), data] })); } B.push({ n: s.n, data }); if (B.length > 2) B.shift();
    if (!rest) { this.group = []; return this.note(s); } const g = this.group; if (g.length && g.at(-1)!.s.n !== s.n - 1) g.length = 0; g.push({ s, data }); if (g.length < SPEECH.group && !s.end) return; this.group = []; this.noted = performance.now(); this.send(seal({ ...s, loud: Math.max(...g.map(q => q.s.loud)), parts: g.map(q => q.data) }));
  }

  // ---------- in ----------
  /** The first time somebody talks and this browser cannot play it. */ onDeaf: () => void = () => {};
  private peer(id: string) {
    let p = this.peers.get(id); if (p) return p; const q: Peer = p = { id, order: new Order(), dec: null, busy: [], ear: null, early: [], mouth: this.a.mouth(), on: false, loud: 0, shown: 0, vol: 1, trip: null, heard: 0, old: { n: 0, at: 0 }, wall: 0, walled: false, looked: 0, rec: [], clips: [] }; this.peers.set(id, p); p.mouth.volume(this.volume(id));
    void this.a.worklet().then(() => { if (this.peers.get(id) !== q) return; const e = q.ear = new AudioWorkletNode(this.a.context, 'voice-ear', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }); e.port.onmessage = (m: MessageEvent<FromEar>) => { q.on = m.data.on; q.loud = m.data.loud; if (m.data.trip) q.trip = m.data.trip; }; e.connect(q.mouth.input); for (const m of q.early) this.post(q, m); q.early = []; }).catch(e => console.warn('[voice]', e)); return p;
  }
  private post(p: Peer, m: ToEar) { if (!p.ear) { if (p.early.length < 50) p.early.push(m); return; } p.ear.port.postMessage(m, m ? [m.x.buffer as ArrayBuffer] : []); }
  hear(id: string, d: ArrayBuffer | Uint8Array, direct = false) { if (this.muted.has(id) || !this.names.has(id)) return; const u = unseal(d instanceof Uint8Array ? d : new Uint8Array(d)); if (u) this.listen(id, u, direct); }
  /** From an older version of the game: three steps at once, and nothing about when the sentence began. */
  hearOld(id: string, d: ArrayBuffer | Uint8Array) { if (this.muted.has(id) || !this.names.has(id)) return; const u = unpack(d instanceof Uint8Array ? d : new Uint8Array(d)); if (!u?.parts.length || !this.able()) return; const p = this.peer(id), now = performance.now(), start = now - p.old.at > 250; p.old = { n: start ? Math.max(p.old.n + 3, Math.floor(Date.now() / SPEECH.ms)) : p.old.n + 3, at: now }; this.decode(p, u.parts.map((data, i) => ({ n: p.old.n + Math.floor(i * 3 / u.parts.length), data, start: start && !i, end: false, fair: true }))); }
  private able() { if ('AudioDecoder' in window && 'audioWorklet' in AudioContext.prototype) return true; if (!this.deaf) { this.deaf = true; this.onDeaf(); } return false; }
  private listen(id: string, u: Speech, direct: boolean) { if (!u.parts.length || !this.able()) return; const p = this.peer(id), l = p.order.take(u, performance.now(), direct); if (l.length) this.decode(p, l); }
  private decode(p: Peer, l: Step[]) {
    const now = performance.now(); if (now - p.heard > 1200 || p.rec.length > 45 && l[0].start) this.keep(p); else if (l[0].start && p.rec.length) p.rec.push(new Float32Array(RATE * 0.12)); /* short words belong together */ p.heard = now;
    if (!p.dec || p.dec.state === 'closed') { p.busy = []; const dec = p.dec = new AudioDecoder({ output: a => { const x = new Float32Array(a.numberOfFrames); try { a.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); } finally { a.close(); } const s = p.busy.shift(); if (!s || p.dec !== dec || this.peers.get(p.id) !== p) return; if (p.rec.length < 120) p.rec.push(x.slice()); this.post(p, { n: s.n, x, start: s.start, end: s.end, fair: s.fair }); }, error: e => console.warn('[voice]', e) }); dec.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }); }
    for (const s of l) { p.busy.push(s); p.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: s.n * SPEECH.ms * 1000, data: s.data as Uint8Array<ArrayBuffer> })); }
  }
  /** Remembers the last few things somebody said, for as long as this room exists and only in this computer's memory: the anomaly likes to repeat them. */
  private keep(p: Peer) { const n = p.rec.reduce((a, x) => a + x.length, 0); if (n > RATE * 0.65) { const c = new Float32Array(Math.min(n, RATE * 2.3)); let i = 0; for (const x of p.rec) { if (i >= c.length) break; c.set(x.subarray(0, c.length - i), i); i += x.length; } p.clips = [...p.clips, c].slice(-3); } p.rec = []; }
  clip(id: string): Float32Array | null { const p = this.peers.get(id); if (!p || this.muted.has(id)) return null; if (performance.now() - p.heard > 1200) this.keep(p); return p.clips.length ? p.clips[Math.floor(Math.random() * p.clips.length)] : null; }
  /** Talks, and can be heard from here. */
  speaking(id: string) { const p = this.peers.get(id); return !!p?.on && p.vol > 0.02 && !this.muted.has(id); }
  /** How loudly, 0 to 1. */ loud(id: string) { return this.peers.get(id)?.shown ?? 0; }
  /** Friends are there, but nobody is close enough to hear this player. */ get alone() { return this.company && !!this.earshot && !this.audience.length; }
  get anybody() { for (const id of this.peers.keys()) if (this.speaking(id)) return true; return false; }
  line(id: string): Line { return this.links.line(id); }

  // ---------- where from ----------
  /**
   * Where a friend stands, how far away that is, and how far voices carry in this match (0: with the phone beyond that). Close by they are heard in the street, less and less with every metre, and duller when a house stands in between.
   * `phone`: heard over it wherever they are, as spectators are.
   */
  place(id: string, at: Spot, d = 0, reach = 0, rain = false, wall?: () => boolean) {
    const p = this.peers.get(id); if (!p) return; this.show(p); if (at === undefined) { p.vol = 1; return p.mouth.at(undefined, 1, 0, false); } if (at === null) { p.vol = 1; return p.mouth.at(null, 0, 1, false); }
    const now = performance.now(); if (wall && p.on && now - p.looked > 150) { p.looked = now; /* a street lamp or a corner that passes by should not flicker */ p.wall = Math.max(0, Math.min(3, p.wall + (d > 4 && wall() ? 1 : -1))); p.walled = p.wall > (p.walled ? 0 : 2); } const k = rain ? REACH_RAIN : 1; let near: number, far = 0; if (reach) near = carry(d, reach * k); else { const q = Math.max(0, Math.min(1, (d - PHONE.from * k) / ((PHONE.to - PHONE.from) * k))); near = (1 - q) * carry(d, 90); far = q; } p.vol = Math.max(near, far); p.mouth.at(at, near, far, p.walled);
  }
  private show(p: Peer) { const l = p.on && p.vol > 0.02 && !this.muted.has(p.id) ? p.loud : 0; p.shown += (l - p.shown) * (l > p.shown ? 0.4 : 0.15); if (p.shown < 0.01) p.shown = 0; }
  here() { for (const p of this.peers.values()) { this.show(p); p.vol = 1; p.mouth.at(undefined, 1, 0, false); } }
  mute(id: string, on: boolean) { if (on) this.muted.add(id); else this.muted.delete(id); this.peers.get(id)?.mouth.volume(on ? 0 : this.volume(id)); this.changed(); }
  /** How loud the player wants this friend, 1 being as they come. Remembered by name for the next evening. */
  volume(id: string) { return prefs.friends[this.names.get(id) ?? ''] ?? 1; }
  setVolume(id: string, v: number) { const n = this.names.get(id); if (!n) return; const f = { ...prefs.friends }; delete f[n]; if (Math.abs(v - 1) > 0.01) f[n] = v; savePrefs({ friends: Object.fromEntries(Object.entries(f).slice(-40)) }); if (!this.muted.has(id)) this.peers.get(id)?.mouth.volume(v); }

  // ---------- the room ----------
  private drop(id: string) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); try { p.dec?.close(); } catch { /* already closed */ } p.mouth.volume(0); const e = p.ear; if (e) { e.port.onmessage = null; e.port.postMessage(null); } later(() => { e?.disconnect(); p.mouth.close(); }); }
  /** In a room with these people, or in none. */
  room(people: { id: string; name: string }[] | null, guest = false) {
    const l = people ?? [], ids = l.map(p => p.id); if (guest !== this.guest) { this.guest = guest; for (const f of this.watchers) f(); } this.company = !!l.length; this.names = new Map(l.map(p => [p.id, p.name])); for (const id of [...this.peers.keys()]) if (id !== 'me' && !ids.includes(id)) this.drop(id); for (const id of ids) this.peer(id); this.links.people(ids); if (!people) { this.muted.clear(); this.earshot = null; this.told = false; } this.want('room', !!people); this.changed();
  }
  /** Back at the game server, which may have forgotten what it was told. */
  back() { this.told = false; this.links.again(); this.links.onChange(''); }
  /** Who may hear this player, as the server sees it. */
  heardBy(ids: string[] | null) { this.earshot = ids; }
  /** For the display and for tests: what every friend's voice goes through. */
  report() { return Object.fromEntries([...this.peers].map(([id, p]) => [this.names.get(id) ?? id, { ...this.line(id), rtt: Math.round(this.line(id).rtt), on: p.on, vol: +p.vol.toFixed(2), trip: p.trip }])); }
}
