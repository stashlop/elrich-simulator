import test from 'node:test'; import assert from 'node:assert/strict';
import { HEAR, NIGHTMARE, PHASE } from '../../shared/constants'; import type { Match, MPlayer } from '../../server/src/gameplay/Match';
import { loudness, pack, SPEECH, unpack } from '../../shared/speech'; import { RoomManager } from '../../server/src/rooms/RoomManager';
import { begun, events, lure, make, put, run } from './kit';

const talk = (m: Match, id: string, loud: number, secs: number) => { for (let t = 0; t < secs * 30; t++) { m.ears.hear(m.get(id)!, loud, 0.1); m.tick(); } };
/** It stands here and stalks this player. */
const stalk = (m: Match, id: string, x: number, z: number) => { const H = m.haunt; H.appear('stalk', m.get(id)!); H.mode = 'stalk'; H.target = m.get(id)!; H.body.place(x, z); };

test('a piece of speech survives the trip, and broken ones are refused', () => {
  const d = pack(515, 0.5, [new Uint8Array([1, 2, 3]), new Uint8Array(300).fill(7)]), u = unpack(d)!; assert.equal(u.n, 515); assert.ok(Math.abs(u.loud - 0.5) < 0.01); assert.deepEqual(u.parts.map(p => p.length), [3, 300]); assert.ok(d.length < SPEECH.max);
  assert.deepEqual(unpack(pack(1, 1, []))!.parts, []); for (const bad of [[], [1, 2], [0, 0, 9, 0, 5, 1], [0, 0, 9, 0, 0], [0, 0, 9, 1]]) assert.equal(unpack(new Uint8Array(bad)), null);
});
test('loudness is compared with how somebody usually talks', () => { assert.ok(Math.abs(loudness(0.05, 0.05) - 0.5) < 1e-6); assert.equal(loudness(0.4, 0.05), 1); assert.ok(loudness(0.02, 0.05) < 0.2); assert.ok(loudness(0, 0.05) > 0); });
test('a voice carries further when it is louder, on a harder level and later in the night, and less far in the rain', () => {
  const at = (o: object, loud = 0.5) => begun(o).m.ears.range(loud), n = at({}); assert.ok(at({}, 0.1) < n && n < at({}, 1)); assert.ok(at({ level: 'easy' }) < n && n < at({ level: 'hard' }) && at({ level: 'hard' }) < at({ level: 'nightmare' })); assert.ok(at({ time: 'monsoon' }) < n * 0.6);
  const { m } = begun(); m.haunt.visits = 99; assert.ok(m.ears.range(0.5) > n);
});
test('talking brings it back sooner, silence does not', () => {
  const left = (say: boolean) => { const { m } = begun(); m.haunt.next = m.t + 60; if (say) talk(m, 'A', 0.6, 10); else run(m, 10); return m.haunt.next - m.t; }; const quiet = left(false), loud = left(true); assert.ok(Math.abs(quiet - 50) < 0.2); assert.ok(loud < quiet - 4, `${loud}`);
});
test('it goes for whoever talks, although somebody else is closer', () => {
  const { m, out } = begun(), H = m.haunt; put(m, 'A', 300, -4); put(m, 'B', 316, 4); stalk(m, 'A', 290, 0); assert.equal(H.target!.id, 'A'); for (const p of m.friends) p.safeUntil = 0; talk(m, 'B', 1, 0.4); assert.equal(H.target!.id, 'B'); talk(m, 'B', 1, 2); assert.equal(H.mode, 'hunt'); assert.equal(events(out, 'heard', 'B').length, 1); assert.equal(events(out, 'heard', 'A').length, 0);
});
test('a shout draws it off a friend, but not once it has reached level 4', () => {
  const chase = (visits: number) => { const { m } = begun(), H = m.haunt; H.visits = visits; put(m, 'A', 300, 0); put(m, 'B', 305, 2); stalk(m, 'A', 288, 0); H.rush(m.get('A')!, 0.1); talk(m, 'B', 0.95, 0.3); return H.target!.id; }; assert.equal(chase(0), 'B'); assert.equal(chase(PHASE.visits.normal * 3), 'A');
});
test('at level 4 it waits outside a hiding place: silence saves you, one word does not', () => {
  const night = (say: boolean) => { const { m, out } = begun(), H = m.haunt, a = m.get('A')! as MPlayer, i = m.world.hides.findIndex(h => h.x > 300 && h.x < 900 && Math.abs(h.oz) < 70), h = m.world.hides[i]; H.visits = PHASE.visits.normal * 3; put(m, 'A', h.ox, h.oz); stalk(m, 'A', h.ox + 12, h.oz); H.rush(a, 0.1); a.st.hidden = i; a.st.x = h.x; a.st.z = h.z; a.hideExit = { x: h.ox, z: h.oz } as never; a.hideUntil = m.t + 60; H.body.place(h.ox, h.oz); run(m, 1.5); assert.equal(a.st.down, 0); if (say) talk(m, 'A', 0.4, 1); else run(m, HEAR.stand + 2); return { a, H, out }; };
  const quiet = night(false); assert.equal(quiet.a.st.down, 0); assert.equal(quiet.H.here, false); assert.equal(events(quiet.out, 'toast', 'A').filter(e => e.d.title === 'NOT A WORD').length, 1); const loud = night(true); assert.notEqual(loud.a.st.down, 0);
});
test('Elrich knocks when somebody calls out close to where he hides', () => {
  const { m, out } = begun(), e = m.lost.at; put(m, 'A', e.x + 5, e.z); talk(m, 'A', 0.7, 1); assert.equal(out.filter(o => o.d.s === 'knock' && o.id === 'A').length, 1); const far = begun(); put(far.m, 'A', far.m.lost.at.x + 60, far.m.lost.at.z); talk(far.m, 'A', 1, 1); assert.equal(far.out.filter(o => o.d.s === 'knock').length, 0);
  const out2 = begun(); lure(out2.m, 500, 0); put(out2.m, 'A', 505, 0); talk(out2.m, 'A', 1, 1); assert.equal(out2.out.filter(o => o.d.s === 'knock').length, 0, 'he is not hiding');
});
test('it calls with the voice of a friend, and that friend is not told', () => { const { m, out } = begun(); put(m, 'A', 300, 0); put(m, 'B', 305, 0); assert.ok(m.haunt.parrot(m.get('A')!, 300, 10)); const p = events(out, 'parrot'); assert.ok(p.length); for (const e of p) assert.notEqual(e.d.of, e.id); assert.ok(p.some(e => e.id === 'A')); });
test('nobody is heard before the search starts, on the ground, or once taken', () => { const q = make(); q.m.tick(); q.m.ears.hear(q.m.get('A')!, 1, 1); assert.equal(q.m.ears.of(q.m.get('A')!), 0); const { m } = begun(), a = m.get('A')!; m.knock(a); m.ears.hear(a, 1, 1); assert.equal(m.ears.of(a), 0); });
test('the quick chat is a voice, too', () => { const { m } = begun(); m.chat('A', 6); assert.ok(m.ears.of(m.get('A')!) > 0.5); run(m, 3); assert.equal(m.ears.of(m.get('A')!), 0); });
test('Nightmare starts at level 2, gains one with every visit and shortens hiding', () => {
  const { m } = begun({ level: 'nightmare' }), H = m.haunt; assert.equal(H.phase, 2); H.visits = 1; assert.equal(H.phase, 3); H.visits = 9; assert.equal(H.phase, PHASE.last); /* not where Elrich hides: whoever goes in there has found him */ const i = m.world.hides.findIndex((h, j) => h.x > 300 && j !== m.lost.st.hidden), h = m.world.hides[i]; put(m, 'A', h.ox, h.oz); m.action('A', { a: 'hide' }); const a = m.get('A')!; assert.ok(a.st.hidden >= 0); assert.ok(a.hideUntil - m.t <= NIGHTMARE.hide);
});
test('voices reach everybody in the room, except from those who were taken to those who were not', () => {
  const sent: { id: string; ev: string; d: any }[] = [], rooms = new RoomManager((id, ev, d) => sent.push({ id, ev, d })), r = rooms.create(), other = rooms.create(), who = (id: string) => ({ id, name: id, look: {} as never, token: 't' + id }); for (const id of ['a', 'b', 'c']) r.add(who(id)); other.add(who('z')); const d = pack(1, 0.6, [new Uint8Array([1, 2])]), got = (id: string) => { sent.length = 0; r.voice(id, d, false); return sent.filter(s => s.ev === 'voice').map(s => s.id); };
  assert.deepEqual(got('a'), ['b', 'c']); assert.deepEqual(got('z'), []); r.setReady('b', true); r.setReady('c', true); assert.ok(r.start('a').ok); assert.deepEqual(got('a'), ['b', 'c']); const m = r.match!; m.get('a')!.st.down = 2; assert.deepEqual(got('a'), []); assert.deepEqual(got('b'), ['a', 'c']); m.get('c')!.st.down = 2; assert.deepEqual(got('a'), ['c']);
  sent.length = 0; r.voice('b', pack(2, 0.6, []), false); assert.equal(sent.length, 0, 'loudness alone is for the server only'); });
