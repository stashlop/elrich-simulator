import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { PROTOCOL } from '../../../shared/constants';
import { older, SPEECH } from '../../../shared/speech';
import { iceServers } from './ice';
import type { Ack, ClientToServer, Look, ServerToClient } from '../../../shared/types';
import { RoomManager } from '../rooms/RoomManager';

interface Session { id: string; token: string; name: string; look: Look; socket: Socket<ClientToServer, ServerToClient>; room: string | null; /** Understands the present form of speech. */ talk: boolean }
const cleanName = (n: unknown) => String(n ?? '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, 16) || 'Player';
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d); const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : 0);
const cleanLook = (q?: Partial<Look> | null, l: Partial<Look> = q ?? {}): Look => ({ skin: int(l.skin, 3), hair: int(l.hair, 7), hairColor: hex(l.hairColor, '#14100d'), top: int(l.top, 4), topColor: hex(l.topColor, '#c98a2b'), topAccent: hex(l.topAccent, '#f2e8d5'), pattern: int(l.pattern, 8), bottom: int(l.bottom, 3), bottomColor: hex(l.bottomColor, '#2f3f5c'), shoeColor: hex(l.shoeColor, '#e8e4da'), beard: int(l.beard, 4), glasses: int(l.glasses, 2), bag: !!l.bag, build: int(l.build, 2), who: int(l.who, 6) });

export function attachGateway(io: Server<ClientToServer, ServerToClient>) {
  const byId = new Map<string, Session>();
  const emit = (id: string, ev: string, data: unknown) => { const s = byId.get(id); if (!s) return; if ((ev === 'signal' || ev === 'earshot') && !s.talk) return; if (ev === 'talk' && !s.talk) { ev = 'voice'; const v = data as { id: string; d: Uint8Array }; data = { id: v.id, d: older(v.d) }; } if ((ev === 'voice' || ev === 'talk') && ((s.socket.conn as unknown as { writeBuffer?: unknown[] }).writeBuffer?.length ?? 0) > 24) return; /* their connection is stuck: old words must not pile up in front of everything else */ if (ev === 'snap') s.socket.volatile.emit('snap', data as never); else (s.socket.emit as (e: string, d: unknown) => void)(ev, data); };
  const rooms = new RoomManager(emit);

  io.on('connection', socket => {
    let me: Session | null = null; let budget = 120, last = Date.now(), breath: number = SPEECH.burst, spoke = last;
    socket.use((p, next) => { if (p[0] === 'voice' || p[0] === 'talk') return next(); /* they have a limit of their own */ const now = Date.now(); budget = Math.min(160, budget + (now - last) * 0.08); last = now; if (budget < 1) return; budget--; next(); }); // simple flood guard
    const room = () => (me?.room ? rooms.rooms.get(me.room) ?? null : null);
    const fn = (f: unknown): f is (...a: unknown[]) => void => typeof f === 'function';
    const leave = () => { if (!me) return; room()?.remove(me.id); me.room = null; socket.emit('lobby', null); };
    const safe = <A extends unknown[]>(h: (...a: A) => void) => (...a: A) => { try { h(...a); } catch (e) { console.error('[gateway]', e); } };

    socket.on('hello', safe((d, cb) => {
      if (me || !d || !fn(cb)) return; if (d.v !== PROTOCOL) { socket.emit('kicked', 'A newer version of the game is out. Reload the page, or download the new Windows app.'); socket.disconnect(true); return; } const token = typeof d.token === 'string' && d.token.length >= 8 ? d.token.slice(0, 64) : randomUUID();
      const old = rooms.findByToken(token); const id = old?.member.id ?? randomUUID().slice(0, 8);
      const stale = byId.get(id); if (stale && stale.socket !== socket) { stale.room = null; stale.socket.emit('kicked', 'You opened the game in another tab.'); byId.delete(id); stale.socket.disconnect(true); }
      me = { id, token, name: cleanName(d.name), look: cleanLook(d.look), socket, room: old?.room.code ?? null, talk: d.talk === 2 }; byId.set(id, me); cb({ resumed: !!old, id, ...(me.talk ? { ice: iceServers(id) } : {}) }); if (old) old.room.reconnect(old.member);
    }));
    socket.on('profile', safe(d => { if (!me || !d) return; me.name = cleanName(d.name); me.look = cleanLook(d.look); const r = room(), m = r?.everyone.find(p => p.id === me!.id); if (r && m && r.phase === 'lobby') { m.name = r.name(me.name, m); m.look = me.look; r.sync(); } }));
    socket.on('createRoom', safe(cb => { if (!me || !fn(cb)) return; leave(); try { const r = rooms.create(); const a = r.add(me); me.room = r.code; cb(a); } catch (e) { cb({ ok: false, error: (e as Error).message }); } }));
    const enter = (how: 'add' | 'bench') => safe((code: string, cb: (r: Ack) => void) => { if (!me || !fn(cb)) return; const r = rooms.get(code); if (!r) return cb({ ok: false, error: 'No room with that code. Check it with your friend.' }); if (me.room === r.code) return cb({ ok: true, code: r.code }); leave(); const a = r[how](me); if (a.ok) me.room = r.code; cb(a); });
    socket.on('joinRoom', enter('add'));
    socket.on('watchRoom', enter('bench'));
    socket.on('seat', safe(v => { if (me) room()?.seat(me.id, !!v); }));
    socket.on('leaveRoom', safe(leave));
    socket.on('ready', safe(v => { if (me) room()?.setReady(me.id, v); }));
    socket.on('pickRole', safe(v => { if (me) room()?.pickRole(me.id, v); }));
    socket.on('settings', safe(v => { if (me) room()?.apply(me.id, v); }));
    socket.on('kick', safe(id => { const r = room(); if (!me || !r || !r.members.find(m => m.id === me!.id)?.host || id === me.id || r.phase !== 'lobby') return; const s = byId.get(id); if (!s) { /* somebody whose connection is gone need not be waited for */ if (r.everyone.some(q => q.id === id && !q.connected)) r.remove(id); return; } if (s.room !== r.code) return; r.remove(id); s.room = null; s.socket.emit('lobby', null); s.socket.emit('kicked', 'The host removed you from the room.'); }));
    socket.on('host', safe(id => { if (me && typeof id === 'string') room()?.makeHost(me.id, id); }));
    socket.on('start', safe(cb => { if (fn(cb)) cb(me ? room()?.start(me.id) ?? { ok: false, error: 'Room not found.' } : { ok: false, error: 'Not connected.' }); }));
    socket.on('backToLobby', safe(() => { if (me) room()?.backToLobby(me.id); }));
    socket.on('input', safe(c => { if (me) room()?.match?.input(me.id, c); }));
    socket.on('action', safe(a => { if (me) room()?.match?.action(me.id, a); }));
    socket.on('chat', safe(i => { if (me) room()?.match?.chat(me.id, i); }));
    const speech = (now: boolean) => safe((d: Uint8Array) => { const t = Date.now(); breath = Math.min(SPEECH.burst, breath + (t - spoke) * SPEECH.rate / 1000); spoke = t; if (!me || breath < 1 || !(d instanceof Uint8Array) || d.length < (now ? 5 : 3) || d.length > SPEECH.max) return; breath--; room()?.voice(me.id, d, now); }); socket.on('voice', speech(false)); socket.on('talk', speech(true));
    socket.on('lines', safe(l => { if (me && Array.isArray(l) && l.length < 16) room()?.lines(me.id, l.filter(i => typeof i === 'string')); }));
    socket.on('signal', safe((to, d) => { if (me && typeof to === 'string' && d && typeof d === 'object') room()?.signal(me.id, to, d); }));
    socket.on('mic', safe(v => { if (me) room()?.mic(me.id, !!v); }));
    socket.on('ping_', safe((t, cb) => { if (fn(cb)) cb(t); }));
    socket.on('disconnect', () => { if (!me || byId.get(me.id) !== me) return; room()?.disconnect(me.id); byId.delete(me.id); });
  });
  return { rooms, players: byId };
}
