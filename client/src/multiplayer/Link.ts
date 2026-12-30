// Straight lines from this computer to each friend's, for voices only. The game server introduces both sides; what they say does not pass through it.
// Where no straight line can be had, or while one is down, the voice goes through the game server instead, which works on every network that the game itself works on.

/** `asking`: not there yet. `direct`: straight to them, or through a relay (TURN) if the server's owner has set one up. `server`: through the game server. */
export type Way = 'asking' | 'direct' | 'server';
export interface Line { way: Way; /** There and back, in milliseconds. */ rtt: number; /** Of a hundred of our pieces, how many they miss. */ lost: number; relay: boolean }
/** Introductions, passed on by the game server. `run` tells one start of the game from the next. */
export type Signal = { hi: string; back?: boolean } | { run: string; to: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit[] } | { bye: true };

interface Mate { id: string; run: string; pc: RTCPeerConnection | null; ch: RTCDataChannel | null; /** When they last answered: then the line works in both directions. */ heard: number; ok: boolean; /** Quiet for a moment. It may be nothing, but until that is clear the voice takes both ways. */ shaky: boolean; rtt: number; lost: number; relay: boolean; tries: number; retry: number; born: number; ice: RTCIceCandidateInit[]; wait: RTCIceCandidateInit[]; set: boolean; flush: number }
const BEAT = 250, SHAKY = 700, DEAD = 2000, GIVE_UP = 15_000;

export class Links {
  /** Sends an introduction through the game server. */ signal: (to: string, d: Signal) => void = () => {}; /** A piece of speech from a friend. */ onVoice: (id: string, d: Uint8Array) => void = () => {}; /** Somebody can be reached on another way now. */ onChange: (id: string) => void = () => {}; /** Of a hundred of their pieces, how many got lost. */ loss: (id: string) => number = () => 0;
  private mates = new Map<string, Mate>(); private run = Math.random().toString(36).slice(2, 10); private clock = 0; private ice: RTCIceServer[] = []; private on = true; private me = '';
  /** What helps two computers find each other behind their routers, from the game server. */
  setup(me: string, ice: RTCIceServer[] | undefined) { this.me = me; if (ice) this.ice = ice; }
  /** Off: friends never learn this computer's address, and everything goes through the game server. */
  allow(on: boolean) { if (on === this.on) return; this.on = on; for (const m of this.mates.values()) { if (on) this.hello(m); else { this.signal(m.id, { bye: true }); this.close(m); } } }
  get possible() { return this.on && 'RTCPeerConnection' in globalThis; }
  /** Exactly these people are in the room. */
  people(ids: string[]) { for (const [id, m] of this.mates) if (!ids.includes(id)) { this.close(m); this.mates.delete(id); } for (const id of ids) if (!this.mates.has(id)) { const m: Mate = { id, run: '', pc: null, ch: null, heard: 0, ok: false, shaky: false, rtt: 0, lost: 0, relay: false, tries: 0, retry: 0, born: 0, ice: [], wait: [], set: false, flush: 0 }; this.mates.set(id, m); this.hello(m); } if (this.mates.size && !this.clock) this.clock = window.setInterval(() => this.beat(), BEAT); else if (!this.mates.size && this.clock) { clearInterval(this.clock); this.clock = 0; } }
  /** Back at the game server after a break: lines that still work stay, the others are made again. */
  again() { for (const m of this.mates.values()) if (!m.ok) { this.close(m); m.tries = 0; this.hello(m); } }
  line(id: string): Line { const m = this.mates.get(id), possible = this.possible && !!m; return { way: m?.ok ? 'direct' : possible && m.pc && performance.now() - m.born < GIVE_UP ? 'asking' : 'server', rtt: m?.rtt ?? 0, lost: m?.lost ?? 0, relay: !!m?.relay }; }
  direct(id: string) { return !!this.mates.get(id)?.ok; }
  /** So well that nothing has to go through the server for them. */ sure(id: string) { const m = this.mates.get(id); return !!m?.ok && !m.shaky; }
  /** False when it could not leave: then it has to go through the server. */
  send(id: string, d: Uint8Array) { const c = this.mates.get(id)?.ch; if (!c || c.readyState !== 'open' || c.bufferedAmount > 16_000) return false; try { c.send(d as Uint8Array<ArrayBuffer>); return true; } catch { return false; } }

  // ---------- introductions ----------
  private hello(m: Mate, back = false) { if (this.possible) this.signal(m.id, { hi: this.run, ...(back ? { back } : {}) }); }
  /** One of the two makes the first move, always the same one, so that they never talk at cross purposes. */
  private first(m: Mate) { return this.me < m.id; }
  async take(id: string, d: Signal) {
    const m = this.mates.get(id); if (!m || !d || !this.possible) return;
    try {
      if ('bye' in d) { this.close(m); m.run = ''; return; }
      if ('hi' in d) { const known = m.run === d.hi && m.pc; m.run = d.hi; if (!d.back) this.hello(m, true); if (known && m.pc!.connectionState !== 'failed') return; this.close(m); m.tries = 0; if (this.first(m)) await this.call(m); return; }
      if (d.to !== this.run) return; if (m.run !== d.run) { m.run = d.run; this.close(m); }
      if (d.sdp?.type === 'offer') { if (m.pc && !m.pc.localDescription && !m.pc.remoteDescription) this.close(m); const pc = m.pc && fits(m.pc, d.sdp) ? m.pc : this.open(m); await pc.setRemoteDescription(d.sdp); m.set = true; await this.catchUp(m, pc); await pc.setLocalDescription(); if (m.pc === pc) this.signal(id, { run: this.run, to: m.run, sdp: plain(pc.localDescription!) }); }
      else if (d.sdp && m.pc?.signalingState === 'have-local-offer') { const pc = m.pc; await pc.setRemoteDescription(d.sdp); m.set = true; await this.catchUp(m, pc); }
      if (d.ice) { if (m.pc && m.set) { for (const c of d.ice) await m.pc.addIceCandidate(c); } else m.wait.push(...d.ice.slice(0, 60)); }
    } catch (e) { console.info('[link]', (e as Error).message); this.later(m); }
  }
  private async catchUp(m: Mate, pc: RTCPeerConnection) { const l = m.wait; m.wait = []; for (const c of l) await pc.addIceCandidate(c); }
  private async call(m: Mate, restart = false) { const pc = restart && m.pc ? m.pc : this.open(m); if (restart) { pc.restartIce(); m.set = false; } await pc.setLocalDescription(); if (m.pc === pc) this.signal(m.id, { run: this.run, to: m.run, sdp: plain(pc.localDescription!) }); }
  private open(m: Mate): RTCPeerConnection {
    this.close(m); const pc = m.pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' }), ch = m.ch = pc.createDataChannel('voice', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); m.born = performance.now(); m.set = false; ch.binaryType = 'arraybuffer';
    pc.onicecandidate = e => { if (m.pc !== pc) return; if (e.candidate) m.ice.push(e.candidate.toJSON()); if (!m.flush) m.flush = window.setTimeout(() => { m.flush = 0; if (m.pc === pc && m.ice.length) { this.signal(m.id, { run: this.run, to: m.run, ice: m.ice }); m.ice = []; } }, 60); };
    pc.onconnectionstatechange = () => { if (m.pc !== pc) return; if (pc.connectionState === 'failed') { this.ok(m, false); this.later(m); } };
    ch.onopen = () => { if (m.ch !== ch) return; this.ping(m); void this.route(m, pc); }; ch.onclose = () => { if (m.ch === ch) { this.ok(m, false); this.later(m); } };
    ch.onmessage = (e: MessageEvent) => { if (m.ch !== ch) return; if (typeof e.data === 'string') this.beatBack(m, e.data); else if (e.data instanceof ArrayBuffer && e.data.byteLength < 4000) this.onVoice(m.id, new Uint8Array(e.data)); }; return pc;
  }
  private close(m: Mate) { clearTimeout(m.flush); clearTimeout(m.retry); m.flush = m.retry = 0; m.ice = []; m.wait = []; const { pc, ch } = m; m.pc = m.ch = null; if (ch) { ch.onopen = ch.onclose = ch.onmessage = null; ch.close(); } if (pc) { pc.onicecandidate = pc.onconnectionstatechange = null; pc.close(); } this.ok(m, false); }
  /** Tries again after a while: soon at first, then less and less often. */
  private later(m: Mate) { if (m.retry || !this.first(m) || !m.run) return; const wait = Math.min(60_000, 1000 * 2 ** m.tries++); m.retry = window.setTimeout(() => { m.retry = 0; if (!m.ok && this.mates.get(m.id) === m && this.possible) this.call(m, m.tries < 4 && m.ch?.readyState === 'open' && m.pc?.signalingState === 'stable').catch(() => this.later(m)); }, wait); }

  // ---------- is it still there? ----------
  private ok(m: Mate, on: boolean) { if (m.ok === on) return; m.ok = on; m.shaky = false; if (on) m.tries = 0; this.onChange(m.id); }
  private ping(m: Mate) { if (m.ch?.readyState === 'open') try { m.ch.send(`?${performance.now().toFixed(1)} ${this.loss(m.id).toFixed(1)}`); } catch { /* closing */ } }
  private beatBack(m: Mate, s: string) { if (s[0] === '?') { const [t, l] = s.slice(1).split(' '); m.lost = m.lost * 0.5 + (Number(l) || 0) * 0.5; if (m.ch?.readyState === 'open') try { m.ch.send('!' + t); } catch { /* closing */ } } else if (s[0] === '!') { const r = performance.now() - Number(s.slice(1)); if (r >= 0 && r < 10_000) { m.heard = performance.now(); m.rtt = m.rtt ? m.rtt * 0.7 + r * 0.3 : r; if (r < DEAD) this.ok(m, true); } } }
  private beat() { const now = performance.now(); for (const m of this.mates.values()) { if (!m.pc) continue; this.ping(m); if (m.ok && now - m.heard > DEAD) { this.ok(m, false); this.later(m); } else if (m.ok && m.shaky !== now - m.heard > SHAKY + m.rtt) { m.shaky = !m.shaky; this.onChange(m.id); } else if (!m.ok && !m.retry && now - m.born > GIVE_UP && m.pc.connectionState !== 'connected') this.later(m); } }
  private async route(m: Mate, pc: RTCPeerConnection) { try { const s = await pc.getStats(); let pair: { localCandidateId?: string; remoteCandidateId?: string } | null = null; s.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; }); if (pair && m.pc === pc) m.relay = [pair['localCandidateId'], pair['remoteCandidateId']].some(i => s.get(i)?.candidateType === 'relay'); } catch { /* only for show */ } }
}
const plain = (d: RTCSessionDescription): RTCSessionDescriptionInit => ({ type: d.type, sdp: d.sdp });
/** An offer for the connection we have, and not for a new one: the other side's fingerprint is the same. */
const fits = (pc: RTCPeerConnection, d: RTCSessionDescriptionInit) => { const f = (s?: string) => s?.match(/a=fingerprint:(.+)/)?.[1].trim(); return !!pc.remoteDescription && f(pc.remoteDescription.sdp) === f(d.sdp); };
