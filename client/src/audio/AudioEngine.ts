import * as THREE from 'three';
import { MEDIC_SAYS, QUICK_CHAT } from '../../../shared/constants';
import { onPrefs, prefs } from '../game/prefs';

const SFX: Record<string, string> = { step0: 'step0.ogg', step1: 'step1.ogg', step2: 'step2.ogg', step3: 'step3.ogg', step4: 'step4.ogg', step5: 'step5.ogg', click: 'ui_click.ogg', hover: 'ui_hover.ogg', notify: 'notify.ogg', error: 'error.ogg', mark: 'mark.ogg', spotted: 'spotted.ogg', stone: 'stone.ogg', open: 'open.ogg', close: 'close.ogg', chime: 'bong.ogg', doorbell: 'doorbell.ogg', ring: 'ring.mp3', auto: 'auto.mp3', dog: 'dog.wav', victory: 'victory.wav', trainhorn: 'trainhorn.wav', chirp: 'chirp.wav', engine: 'engine.wav', crowd: 'crowd.ogg', traffic: 'traffic.ogg', horn: 'horn.ogg', car: 'car.ogg', heavy: 'heavy.ogg', start: 'start.ogg', door: 'door.ogg', rain: 'rain.ogg', crickets: 'crickets.mp3', breath: 'breath.wav', swell: 'swell.ogg', hit: 'hit.ogg', bell: 'bell.ogg' };
for (let i = 0; i < 6; i++) { SFX['grit' + i] = `grit${i}.ogg`; SFX['wet' + i] = `wet${i % 5}.ogg`; if (i < 3) SFX['growl' + i] = `growl${i}.ogg`; }
/** Lines the friends call out, recorded for this game. Some have a second take. */
const VOICE: Record<string, string[]> = { [QUICK_CHAT[0]]: ['found_0'], [QUICK_CHAT[1]]: ['behind_0', 'behind_1'], [QUICK_CHAT[2]]: ['help_0', 'help_1'], [QUICK_CHAT[3]]: ['together_0', 'together_1'], [QUICK_CHAT[4]]: ['lights_0', 'lights_1'], [QUICK_CHAT[5]]: ['notelrich_0', 'notelrich_1'], [QUICK_CHAT[6]]: ['run_0', 'run_1'], [QUICK_CHAT[7]]: ['hear_0', 'hear_1'], ...Object.fromEntries(Object.entries(MEDIC_SAYS).map(([k, t]) => [t, [k]])) };
for (const v of Object.values(VOICE).flat()) SFX['say_' + v] = `say_${v}.ogg`;
/** `song` is the score of the whole game; the other two take over when something is close. */
const MUSIC = { song: 'music_home.ogg', chase: 'music_chase.mp3', dread: 'music_dread.ogg' } as const;
/** Evens out how loud the recordings are. */
const LEVEL = { song: 0.5, chase: 0.9, dread: 0.75 } as const;
/** Where the chase music gets going, in seconds. */
const CHASE_FROM = 40;
export type Track = keyof typeof MUSIC | null;
/** Somebody's voice, wherever they are. */
export interface Mouth { /** From this place at this distance, over the phone (null), or right here (undefined). */ at(p: { x: number; y: number; z: number } | null | undefined, d: number, rain: boolean): void; say(d: Float32Array, rate: number, when: number): void; close(): void }
export interface Loop { set(x: number, y: number, z: number, gain: number, rate?: number): void; stop(): void }

/** Everything you hear: positional effects, ambience beds, crossfading music, spoken announcements. */
export class AudioEngine {
  private ctx: AudioContext; private master: GainNode; private sfx: GainNode; private mus: GainNode; private talk: GainNode; private buf = new Map<string, AudioBuffer>(); private tracks = new Map<string, { el: HTMLAudioElement; g: GainNode }>(); private track: Track = null; private loops = new Set<GainNode>(); ready: Promise<void>;
  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' }); const c = this.ctx; this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(this.master); this.mus.connect(this.master); this.talk = c.createGain(); this.talk.connect(comp); /* friends can still be heard while the game is in the background */ this.apply(); onPrefs(() => this.apply());
    this.ready = Promise.all(Object.entries(SFX).map(async ([k, f]) => { try { const r = await fetch('/assets/audio/' + f); this.buf.set(k, await c.decodeAudioData(await r.arrayBuffer())); } catch (e) { console.warn('[audio]', k, e); } })).then(() => { this.synth(); });
    const wake = () => { if (c.state !== 'running') void c.resume().then(() => { const t = this.track; if (t) { this.track = null; this.music(t, this.vol); } }); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { this.master.gain.setTargetAtTime(document.hidden ? 0 : prefs.master, c.currentTime, 0.1); });
  }
  private apply() { const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(prefs.master, t, 0.05); this.sfx.gain.setTargetAtTime(prefs.sfx, t, 0.05); this.mus.gain.setTargetAtTime(prefs.music * (this.quiet ? 0.4 : 1), t, 0.05); this.talk.gain.setTargetAtTime(prefs.master * prefs.talk * 1.15, t, 0.05); }
  private quiet = false;
  /** The music steps back while somebody talks. */
  duck(on: boolean) { if (on === this.quiet) return; this.quiet = on; this.mus.gain.setTargetAtTime(prefs.music * (on ? 0.4 : 1), this.ctx.currentTime, on ? 0.08 : 0.6); }
  get time() { return this.ctx.currentTime; }
  mouth(): Mouth {
    const c = this.ctx, inn = c.createGain(), near = c.createGain(), far = c.createGain(), here = c.createGain(), p = this.panner(6), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 520; lp.type = 'lowpass'; lp.frequency.value = 2300; near.gain.value = far.gain.value = 0; inn.connect(near).connect(p).connect(this.talk); inn.connect(hp).connect(lp).connect(far).connect(this.talk); inn.connect(here).connect(this.talk);
    return { at: (q, d, rain) => { const t = c.currentTime, a = rain ? 11 : 16, b = rain ? 30 : 42, k = q === undefined ? 0 : q === null ? 1 : Math.max(0, Math.min(1, (d - a) / (b - a))); here.gain.setTargetAtTime(q === undefined ? 1 : 0, t, 0.08); near.gain.setTargetAtTime(q ? 1.5 * (1 - k) : 0, t, 0.08); far.gain.setTargetAtTime(q === undefined ? 0 : 0.6 * k, t, 0.08); if (q) { p.positionX.setTargetAtTime(q.x, t, 0.05); p.positionY.setTargetAtTime(q.y, t, 0.05); p.positionZ.setTargetAtTime(q.z, t, 0.05); } },
      say: (d, rate, when) => { const b = c.createBuffer(1, d.length, rate); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(inn); s.start(when); }, close: () => { for (const n of [inn, near, far, here, p, hp, lp]) n.disconnect(); } };
  }
  /** Something a friend said, said again by something else: deeper, duller, and with the street answering. */
  parrot(clip: Float32Array | string, at: { x: number; z: number }) {
    const c = this.ctx; let b: AudioBuffer | undefined; if (typeof clip === 'string') { const v = VOICE[clip]; b = v && this.buf.get('say_' + v[Math.floor(Math.random() * v.length)]); } else { b = c.createBuffer(1, clip.length, 48000); b.copyToChannel(clip as Float32Array<ArrayBuffer>, 0); } if (!b || c.state !== 'running') return;
    const s = c.createBufferSource(), g = c.createGain(), lp = c.createBiquadFilter(), p = this.panner(9), w = c.createDelay(1), f = c.createGain(); s.buffer = b; s.playbackRate.value = 0.83; lp.type = 'lowpass'; lp.frequency.value = 1900; g.gain.value = 1.5; w.delayTime.value = 0.23; f.gain.value = 0.36; p.positionX.value = at.x; p.positionY.value = 1.6; p.positionZ.value = at.z; s.connect(lp).connect(g).connect(p).connect(this.sfx); g.connect(w).connect(f).connect(w); f.connect(p); s.start(); setTimeout(() => { for (const n of [g, lp, p, w, f]) n.disconnect(); }, b.duration * 1300 + 2500);
  }
  /** Original synthesized sounds where no suitable free recording was needed. */
  private synth() {
    const c = this.ctx, sr = c.sampleRate; const mk = (sec: number, f: (t: number) => number) => { const b = c.createBuffer(1, Math.ceil(sec * sr), sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / sr); return b; };
    this.buf.set('whoosh', mk(0.3, t => (Math.random() * 2 - 1) * Math.sin(Math.PI * t / 0.3) ** 2 * 0.25));
    this.buf.set('thump', mk(0.22, t => Math.sin(2 * Math.PI * (90 - t * 190) * t) * Math.exp(-t * 18) * 0.8)); this.buf.set('heart', mk(0.9, t => (Math.sin(2 * Math.PI * 52 * t) * Math.exp(-t * 16) + (t > 0.24 ? Math.sin(2 * Math.PI * 46 * (t - 0.24)) * Math.exp(-(t - 0.24) * 16) : 0)) * 0.9)); this.dread(mk);
  }
  /** The sounds of the anomaly, all worked out from scratch. */
  private dread(mk: (sec: number, f: (t: number) => number) => AudioBuffer) {
    const N = () => Math.random() * 2 - 1, saw = (p: number) => 2 * (p - Math.floor(p + 0.5)); let lo = 0, lo2 = 0, p1 = 0, p2 = 0, p3 = 0; const sr = this.ctx.sampleRate, clip = (v: number) => Math.tanh(v), env = (t: number, a: number, d: number, e: number) => Math.min(1, t / a) * Math.min(1, Math.max(0, (e - t) / d));
    this.buf.set('scream', mk(1.9, t => { const f = 520 + 900 * Math.exp(-((t - 0.35) ** 2) / 0.05) - t * 130 + Math.sin(t * 190) * 90 + Math.sin(t * 37) * 60; p1 += f / sr; p2 += f * 1.498 / sr; p3 += f * 2.03 / sr; lo += (N() - lo) * 0.45; return clip((saw(p1) * 0.5 + saw(p2) * 0.35 + saw(p3) * 0.25 + lo * 0.9) * 1.6) * env(t, 0.05, 1.3, 1.9) * 0.55; }));
    p1 = p2 = p3 = lo = 0; this.buf.set('sting', mk(2.2, t => { let v = 0; for (const f of [233, 247, 349, 370, 523, 554, 1109, 1174]) v += saw(f * t * (1 + 0.004 * Math.sin(t * 40 + f))); lo += (N() - lo) * 0.6; return clip(v * 0.32 * Math.exp(-t * 2.1) + lo * 1.5 * Math.exp(-t * 7) + Math.sin(2 * Math.PI * (58 - t * 9) * t) * 1.2 * Math.exp(-t * 2.4)) * 0.85; }));
    lo = lo2 = 0; this.buf.set('whisper', mk(2.6, t => { const syl = Math.max(0, Math.sin(t * 17 + Math.sin(t * 5) * 2)) ** 1.5 * (0.5 + 0.5 * Math.sin(t * 3.1)), c = 0.18 + 0.14 * Math.sin(t * 11 + 1); lo += (N() - lo) * c; lo2 += (lo - lo2) * 0.06; return (lo - lo2) * syl * env(t, 0.2, 0.6, 2.6) * 1.1; }));
    p1 = lo = 0; this.buf.set('crying', mk(4.2, t => { const s = t % 1.05, sob = Math.min(1, s / 0.05) * Math.exp(-s * 3.1) * (t > 3.2 ? 0.6 : 1), f = 470 - s * 150 + Math.sin(t * 34) * 13; p1 += f / sr; lo += (N() - lo) * 0.25; return (Math.sin(2 * Math.PI * p1) * 0.5 + Math.sin(4 * Math.PI * p1) * 0.22 + Math.sin(6 * Math.PI * p1) * 0.09 + lo * 0.25) * sob * 0.6; }));
    p1 = 0; this.buf.set('howl', mk(3.6, t => { const f = 330 + 320 * Math.min(1, t / 0.7) - 210 * Math.max(0, (t - 2) / 1.6) + Math.sin(t * 28) * 7; p1 += f / sr; return (Math.sin(2 * Math.PI * p1) + 0.35 * Math.sin(4 * Math.PI * p1) + 0.12 * Math.sin(6 * Math.PI * p1)) * env(t, 0.35, 1.4, 3.6) * 0.32; }));
    this.buf.set('choke', mk(0.7, t => (Math.random() < 0.06 ? N() : 0) * Math.exp(-t * 3) * 0.9 + Math.sin(2 * Math.PI * 100 * t) * (Math.random() < 0.5 ? 1 : 0) * Math.exp(-t * 6) * 0.35)); lo = 0; this.buf.set('burn', mk(1.3, t => { lo += (N() - lo) * (0.7 - t * 0.4); return clip(lo * 1.6 + (Math.random() < 0.02 ? N() * 2 : 0)) * env(t, 0.02, 1.1, 1.3) * 0.5; }));
    lo = 0; this.buf.set('page', mk(0.42, t => { const k = Math.sin(Math.PI * Math.min(1, t / 0.42)); lo += (N() - lo) * (0.12 + 0.5 * k); return (N() * 0.35 + lo) * k ** 2 * 0.4 * (0.7 + 0.3 * Math.sin(t * 95)) + (t > 0.33 ? N() * Math.exp(-(t - 0.33) * 70) * 0.35 : 0); })); // paper turning over, and landing
    lo = lo2 = 0; this.buf.set('thunder', mk(6.5, t => { lo += (N() - lo) * (0.012 + 0.05 * Math.exp(-t * 1.6)); lo2 += (lo - lo2) * 0.25; return clip(lo2 * 11 * (0.45 + 0.55 * Math.max(0, Math.sin(t * 5.3 + Math.sin(t * 2.1) * 2.4))) * env(t, 0.06, 5.2, 6.5)); })); lo = 0; this.buf.set('crack', mk(1.4, t => { lo += (N() - lo) * (0.9 * Math.exp(-t * 7) + 0.03); return clip((lo * 2.4 + (Math.random() < 0.3 * Math.exp(-t * 9) ? N() * 2 : 0)) * env(t, 0.004, 1.2, 1.4)); }));
    this.buf.set('knock', mk(1.25, t => { let v = 0; for (const s of [0, 0.26, 0.52]) if (t > s) { const q = t - s; v += (Math.sin(2 * Math.PI * 172 * q) + 0.5 * Math.sin(2 * Math.PI * 291 * q) + N() * 0.5 * Math.exp(-q * 160)) * Math.exp(-q * 34); } return v * 0.7; })); // knuckles on wood, from the inside
    this.buf.set('camera', mk(0.9, t => (N() * Math.exp(-t * 160) + N() * Math.exp(-Math.abs(t - 0.06) * 260) * 0.7) + Math.sin(2 * Math.PI * (2600 + t * 5200) * t) * 0.035 * env(t, 0.1, 0.5, 0.9)));
    // beds that repeat without a seam: every partial fits a whole number of times into eight seconds
    const L = 8, w = (n: number) => 2 * Math.PI * n / L; this.buf.set('drone', mk(L, t => (Math.sin(w(296) * t) + Math.sin(w(299) * t) + 0.6 * Math.sin(w(440) * t + Math.sin(w(1) * t) * 2) + 0.35 * Math.sin(w(627) * t) * (0.5 + 0.5 * Math.sin(w(3) * t)) + 0.2 * Math.sin(w(1861) * t) * (0.5 + 0.5 * Math.sin(w(2) * t + 1)) ** 3) * 0.2)); const seed = Array.from({ length: Math.ceil(L * sr) }, N); let i = 0, g = 0; for (let k = seed.length - 4000; k < seed.length; k++) g += (seed[k] - g) * 0.5; this.buf.set('static', mk(L, t => { g += (seed[i++ % seed.length] - g) * 0.5; return g * (0.35 + 0.65 * Math.max(0, Math.sin(w(5) * t) * Math.sin(w(13) * t))) * 0.5; }));
  }
  private ahead = new THREE.Vector3(); private heard = 0;
  /** Thirty times a second is as often as anybody can hear, and the values glide in between. */
  listen(cam: THREE.Camera) { const l = this.ctx.listener, p = cam.position, t = this.ctx.currentTime; if (t - this.heard < 0.03 && t >= this.heard) return; this.heard = t; const f = this.ahead.set(0, 0, -1).applyQuaternion(cam.quaternion); if (l.positionX) { l.positionX.setTargetAtTime(p.x, t, 0.03); l.positionY.setTargetAtTime(p.y, t, 0.03); l.positionZ.setTargetAtTime(p.z, t, 0.03); l.forwardX.setTargetAtTime(f.x, t, 0.03); l.forwardY.setTargetAtTime(f.y, t, 0.03); l.forwardZ.setTargetAtTime(f.z, t, 0.03); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  private panner(ref: number) { const p = this.ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.4; p.maxDistance = 200; return p; }
  play(name: string, o: { gain?: number; rate?: number; at?: { x: number; y?: number; z: number }; ref?: number; /** Seconds from now. */ wait?: number } = {}) {
    const b = this.buf.get(name); if (!b || this.ctx.state !== 'running') return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.gain ?? 0.7; s.connect(g); if (o.at) { const p = this.panner(o.ref ?? 5); p.positionX.value = o.at.x; p.positionY.value = o.at.y ?? 1; p.positionZ.value = o.at.z; g.connect(p).connect(this.sfx); } else g.connect(this.sfx); s.start(this.ctx.currentTime + (o.wait ?? 0)); return s;
  }
  loop(name: string, positional = true, ref = 6): Loop {
    const g = this.ctx.createGain(); g.gain.value = 0; const p = positional ? this.panner(ref) : null; if (p) g.connect(p).connect(this.sfx); else g.connect(this.sfx); this.loops.add(g); let s: AudioBufferSourceNode | null = null, dead = false; const go = () => { const b = this.buf.get(name); if (!b || dead || s) return; s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random() * b.duration); }; void this.ready.then(go);
    let was = -1, told = 0; /* silent loops are left alone, the others are told about changes twenty-five times a second */
    return { set: (x, y, z, gain, rate) => { const t = this.ctx.currentTime; if (gain < 0.001 && was === 0 || t - told < 0.04 && t > told && was > 0 && gain >= 0.001) return; told = t; was = gain < 0.001 ? 0 : gain; g.gain.setTargetAtTime(gain, t, 0.12); if (p) { p.positionX.setTargetAtTime(x, t, 0.05); p.positionY.setTargetAtTime(y, t, 0.05); p.positionZ.setTargetAtTime(z, t, 0.05); } if (s && rate) s.playbackRate.setTargetAtTime(rate, t, 0.08); }, stop: () => { dead = true; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); setTimeout(() => { try { s?.stop(); } catch { /* never started */ } g.disconnect(); this.loops.delete(g); }, 500); } };
  }
  private vol = 1;
  /** Starts a track, or changes how loud the one that plays is. */
  music(k: Track, vol = 1) {
    if (this.track === k && this.vol === vol) return; this.track = k; this.vol = vol; const now = this.ctx.currentTime;
    for (const [n, t] of this.tracks) if (n !== k) { t.g.gain.setTargetAtTime(0, now, 0.5); setTimeout(() => { if (this.track !== n) t.el.pause(); }, 2200); }
    if (!k) return; let t = this.tracks.get(k); if (!t) { const el = new Audio('/assets/audio/' + MUSIC[k]); el.loop = true; el.preload = 'auto'; const g = this.ctx.createGain(); g.gain.value = 0; this.ctx.createMediaElementSource(el).connect(g).connect(this.mus); t = { el, g }; this.tracks.set(k, t); } if (this.ctx.state === 'running') { if (k === 'chase' && t.el.paused) t.el.currentTime = CHASE_FROM; void t.el.play().catch(() => {}); t.g.gain.setTargetAtTime(vol * LEVEL[k], now, k === 'chase' ? 0.15 : 0.8); }
  }
  private speaking = new Map<string, { s: AudioBufferSourceNode; end: number }>();
  /** A friend calls out: from where they stand if that is within earshot, otherwise faintly, as over the phone. Nobody talks over themselves: a line waits for the last one to end, or cuts it short if that would take long. */
  voice(who: string, text: string, at?: { x: number; y: number; z: number } | null) { const v = VOICE[text]; if (!v) return false; const now = this.ctx.currentTime, last = this.speaking.get(who); let wait = Math.max(0, (last?.end ?? 0) - now); if (wait > 1.5) { last!.s.stop(); wait = 0; } const s = this.play('say_' + v[Math.floor(Math.random() * v.length)], { wait, ...(at ? { gain: 1, at, ref: 9 } : { gain: at === null ? 0.35 : 0.75 }) }); if (s) this.speaking.set(who, { s, end: now + wait + s.buffer!.duration }); return !!s; }
  /** Station tannoy: chime, then the browser's own speech voice. */
  announce(text: string, chime = true) { if (chime) { this.play('chime', { gain: 0.5 }); setTimeout(() => this.play('chime', { gain: 0.5, rate: 0.8 }), 380); } this.say(text, chime ? 1000 : 0, 0.92, 1.05); }
  say(text: string, delay = 0, rate = 0.95, pitch = 0.8) { if (!prefs.voice || !('speechSynthesis' in window)) return; setTimeout(() => { const u = new SpeechSynthesisUtterance(text); const vs = speechSynthesis.getVoices(); u.voice = vs.find(v => /mr[-_]IN/i.test(v.lang)) && /[ऀ-ॿ]/.test(text) ? vs.find(v => /mr[-_]IN/i.test(v.lang))! : vs.find(v => /en[-_]IN/i.test(v.lang)) ?? vs.find(v => /hi[-_]IN/i.test(v.lang)) ?? null; u.rate = rate; u.pitch = pitch; u.volume = prefs.master * prefs.sfx * 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); }, delay); }
  hush() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
}
