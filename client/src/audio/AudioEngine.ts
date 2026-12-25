import * as THREE from 'three';
import { onPrefs, prefs } from '../game/prefs';

const SFX: Record<string, string> = { step0: 'step0.ogg', step1: 'step1.ogg', step2: 'step2.ogg', step3: 'step3.ogg', step4: 'step4.ogg', step5: 'step5.ogg', click: 'ui_click.ogg', hover: 'ui_hover.ogg', notify: 'notify.ogg', error: 'error.ogg', mark: 'mark.ogg', spotted: 'spotted.ogg', stone: 'stone.ogg', open: 'open.ogg', close: 'close.ogg', chime: 'bong.ogg', doorbell: 'doorbell.ogg', ring: 'ring.mp3', auto: 'auto.mp3', dog: 'dog.wav', victory: 'victory.wav', trainhorn: 'trainhorn.wav', chirp: 'chirp.wav', engine: 'engine.wav', crowd: 'crowd.ogg', traffic: 'traffic.ogg' };
const MUSIC = { menu: 'music_menu.mp3', calm: 'music_sneak.ogg', chase: 'music_chase.ogg' } as const;
export type Track = keyof typeof MUSIC | null;
export interface Loop { set(x: number, y: number, z: number, gain: number, rate?: number): void; stop(): void }

/** Everything you hear: positional effects, ambience beds, crossfading music, spoken announcements. */
export class AudioEngine {
  private ctx: AudioContext; private master: GainNode; private sfx: GainNode; private mus: GainNode; private buf = new Map<string, AudioBuffer>(); private tracks = new Map<string, { el: HTMLAudioElement; g: GainNode }>(); private track: Track = null; private loops = new Set<GainNode>(); ready: Promise<void>;
  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' }); const c = this.ctx; this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(this.master); this.mus.connect(this.master); this.apply(); onPrefs(() => this.apply());
    this.ready = Promise.all(Object.entries(SFX).map(async ([k, f]) => { try { const r = await fetch('/assets/audio/' + f); this.buf.set(k, await c.decodeAudioData(await r.arrayBuffer())); } catch (e) { console.warn('[audio]', k, e); } })).then(() => { this.synth(); });
    const wake = () => { if (c.state !== 'running') void c.resume().then(() => { const t = this.track; if (t) { this.track = null; this.music(t); } }); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { this.master.gain.setTargetAtTime(document.hidden ? 0 : prefs.master, c.currentTime, 0.1); });
  }
  private apply() { const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(prefs.master, t, 0.05); this.sfx.gain.setTargetAtTime(prefs.sfx, t, 0.05); this.mus.gain.setTargetAtTime(prefs.music, t, 0.05); }
  /** Original synthesized sounds where no suitable free recording was needed. */
  private synth() {
    const c = this.ctx, sr = c.sampleRate; const mk = (sec: number, f: (t: number) => number) => { const b = c.createBuffer(1, Math.ceil(sec * sr), sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / sr); return b; }; const saw = (f: number, t: number) => 2 * ((f * t) % 1) - 1, sq = (f: number, t: number) => ((f * t) % 1 < 0.5 ? 1 : -1);
    this.buf.set('horn', mk(0.55, t => { const e = Math.min(1, t * 60) * Math.min(1, (0.55 - t) * 25); return (saw(392, t) + saw(494, t) + sq(196, t) * 0.4) * 0.14 * e; }));
    this.buf.set('peep', mk(0.42, t => { const g = t < 0.16 || t > 0.22 ? 1 : 0, e = g * Math.min(1, (0.42 - t) * 40); return (sq(610, t) * 0.5 + sq(915, t) * 0.25) * 0.16 * e; }));
    this.buf.set('whoosh', mk(0.3, t => (Math.random() * 2 - 1) * Math.sin(Math.PI * t / 0.3) ** 2 * 0.25));
    this.buf.set('thump', mk(0.22, t => Math.sin(2 * Math.PI * (90 - t * 190) * t) * Math.exp(-t * 18) * 0.8)); this.buf.set('heart', mk(0.9, t => (Math.sin(2 * Math.PI * 52 * t) * Math.exp(-t * 16) + (t > 0.24 ? Math.sin(2 * Math.PI * 46 * (t - 0.24)) * Math.exp(-(t - 0.24) * 16) : 0)) * 0.9));
    this.buf.set('rain', mk(3, t => (Math.random() * 2 - 1) * (0.1 + 0.03 * Math.sin(t * 2.1)) * Math.min(1, t * 8, (3 - t) * 8 + 0.2)));
  }
  listen(cam: THREE.Camera) { const l = this.ctx.listener, p = cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); if (l.positionX) { const t = this.ctx.currentTime; l.positionX.setTargetAtTime(p.x, t, 0.03); l.positionY.setTargetAtTime(p.y, t, 0.03); l.positionZ.setTargetAtTime(p.z, t, 0.03); l.forwardX.setTargetAtTime(f.x, t, 0.03); l.forwardY.setTargetAtTime(f.y, t, 0.03); l.forwardZ.setTargetAtTime(f.z, t, 0.03); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  private panner(ref: number) { const p = this.ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.4; p.maxDistance = 200; return p; }
  play(name: string, o: { gain?: number; rate?: number; at?: { x: number; y?: number; z: number }; ref?: number } = {}) {
    const b = this.buf.get(name); if (!b || this.ctx.state !== 'running') return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.gain ?? 0.7; s.connect(g); if (o.at) { const p = this.panner(o.ref ?? 5); p.positionX.value = o.at.x; p.positionY.value = o.at.y ?? 1; p.positionZ.value = o.at.z; g.connect(p).connect(this.sfx); } else g.connect(this.sfx); s.start(); return s;
  }
  loop(name: string, positional = true, ref = 6): Loop {
    const g = this.ctx.createGain(); g.gain.value = 0; const p = positional ? this.panner(ref) : null; if (p) g.connect(p).connect(this.sfx); else g.connect(this.sfx); this.loops.add(g); let s: AudioBufferSourceNode | null = null, dead = false; const go = () => { const b = this.buf.get(name); if (!b || dead || s) return; s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random() * b.duration); }; void this.ready.then(go);
    return { set: (x, y, z, gain, rate) => { const t = this.ctx.currentTime; g.gain.setTargetAtTime(gain, t, 0.12); if (p) { p.positionX.setTargetAtTime(x, t, 0.05); p.positionY.setTargetAtTime(y, t, 0.05); p.positionZ.setTargetAtTime(z, t, 0.05); } if (s && rate) s.playbackRate.setTargetAtTime(rate, t, 0.08); }, stop: () => { dead = true; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); setTimeout(() => { try { s?.stop(); } catch { /* never started */ } g.disconnect(); this.loops.delete(g); }, 500); } };
  }
  music(k: Track, vol = 1) {
    if (this.track === k) return; this.track = k; const now = this.ctx.currentTime;
    for (const [n, t] of this.tracks) if (n !== k) { t.g.gain.setTargetAtTime(0, now, 0.5); setTimeout(() => { if (this.track !== n) t.el.pause(); }, 2200); }
    if (!k) return; let t = this.tracks.get(k); if (!t) { const el = new Audio('/assets/audio/' + MUSIC[k]); el.loop = true; el.preload = 'auto'; const g = this.ctx.createGain(); g.gain.value = 0; this.ctx.createMediaElementSource(el).connect(g).connect(this.mus); t = { el, g }; this.tracks.set(k, t); } if (this.ctx.state === 'running') { void t.el.play().catch(() => {}); t.g.gain.setTargetAtTime(vol, now, k === 'chase' ? 0.15 : 0.8); }
  }
  /** Station tannoy: chime, then the browser's own speech voice. */
  announce(text: string, chime = true) { if (chime) { this.play('chime', { gain: 0.5 }); setTimeout(() => this.play('chime', { gain: 0.5, rate: 0.8 }), 380); } this.say(text, chime ? 1000 : 0, 0.92, 1.05); }
  say(text: string, delay = 0, rate = 0.95, pitch = 0.8) { if (!prefs.voice || !('speechSynthesis' in window)) return; setTimeout(() => { const u = new SpeechSynthesisUtterance(text); const vs = speechSynthesis.getVoices(); u.voice = vs.find(v => /mr[-_]IN/i.test(v.lang)) && /[ऀ-ॿ]/.test(text) ? vs.find(v => /mr[-_]IN/i.test(v.lang))! : vs.find(v => /en[-_]IN/i.test(v.lang)) ?? vs.find(v => /hi[-_]IN/i.test(v.lang)) ?? null; u.rate = rate; u.pitch = pitch; u.volume = prefs.master * prefs.sfx * 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); }, delay); }
  hush() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
}
