import test from 'node:test'; import assert from 'node:assert/strict';
import type { Match } from '../../server/src/gameplay/Match'; import type { Lady, Still } from '../../server/src/gameplay/Others';
import { PHOTO, TASKS, count, score, total } from '../../shared/photos';
import { begun, events, put, run, type Sent } from './kit';
const E = Math.PI / 2, H = (m: Match, mode: 'stalk' | 'hunt' | 'mimic', d: number) => { const h = m.haunt; h.mode = mode; h.target = m.get('A')!; h.body.place(300 + d, 75); }, click = (m: Match, out: Sent[]) => { out.length = 0; m.get('A')!.flashCd = 0; m.action('A', { a: 'flash' }); return events(out, 'photo', 'A')[0]?.d; };
const stand = (o: Parameters<typeof begun>[0] = {}) => { const q = begun(o); put(q.m, 'A', 300, 75, E); put(q.m, 'B', 100, -75); return q; };

test('a photo of the anomaly scores by what it shows, and each mission picture pays once', () => {
  const { m, out } = stand(); H(m, 'stalk', 20); let e = click(m, out); assert.equal(e.of, 'anomaly'); assert.deepEqual(e.tasks, [0]); assert.equal(total(e.parts), 100 + 30 + 50 + PHOTO.first); assert.equal(m.haunt.mode, 'stalk', 'a photo from far away does not disturb it');
  e = click(m, out); assert.deepEqual(e.tasks, []); assert.equal(total(e.parts), 180); H(m, 'hunt', 4); e = click(m, out); assert.deepEqual(e.tasks, [1, 2]); assert.equal(m.film.pts, 330 + 180 + total(e.parts)); assert.equal(count(m.film.got), 3); assert.equal(m.get('A')!.photos, 3);
  assert.equal(events(out, 'toast', 'B').length, 1, 'the others hear about the mission'); assert.equal(events(out, 'photo', 'B').length, 0); assert.deepEqual(m.snapshotFor(m.get('B')!).film, m.film);
});
test('nothing to see, nothing to score', () => {
  const { m, out } = stand(); assert.equal(click(m, out), undefined, 'an empty road'); H(m, 'hunt', PHOTO.range + 2); assert.equal(click(m, out), undefined, 'too far'); H(m, 'hunt', 10); m.get('A')!.camYaw = -E; assert.equal(click(m, out), undefined, 'behind the camera'); m.get('A')!.camYaw = E; m.get('A')!.flashCd = m.t + 5; out.length = 0; m.action('A', { a: 'flash' }); assert.equal(events(out, 'photo').length, 0, 'still charging'); assert.equal(m.film.pts, 0);
});
test('a photo from far away never tells which Elrich is real', () => {
  const { m, out } = stand(); H(m, 'mimic', 20); assert.equal(click(m, out), undefined); assert.equal(m.haunt.mode, 'mimic'); assert.equal(events(out, 'toast').length, 0); H(m, 'mimic', 10); const e = click(m, out); assert.equal(e.of, 'mimic'); assert.deepEqual(e.tasks, [3]); assert.equal(m.haunt.mode, 'hunt', 'the flash gives it away');
});
test('the others count too, and all six pictures finish the film', () => {
  const { m, out } = stand(), [L, S] = m.others as [Lady, Still]; for (const [o, i] of [[L, 4], [S, 5]] as const) { o.here = true; o.target = m.get('A')!; o.body.place(307, 75); const e = click(m, out); assert.deepEqual(e.tasks, [i]); assert.ok(!o.here, 'the flash still drives it away'); }
  H(m, 'hunt', 4); click(m, out); H(m, 'mimic', 9); const e = click(m, out); assert.equal(count(m.film.got), TASKS.length); assert.deepEqual(e.parts.at(-1), ['All six pictures', PHOTO.all]);
  m.finish('friends', 'x'); const r = m.result!; assert.deepEqual(r.film, { got: 63, pts: m.film.pts, by: [{ id: 'A', name: 'A', n: 4, pts: m.film.pts }] }); assert.ok(r.awards.some(a => a.title === 'Night Photographer'));
});
test('bots take no photos', () => { const { m, out } = stand({ bots: true }); H(m, 'hunt', 6); m.action('A', { a: 'flash' }); assert.equal(m.film.pts, 0); assert.equal(events(out, 'photo').length, 0); run(m, 1); assert.equal(score({ of: 'lady', d: 30, off: 1, hunt: false }).length, 1); });
