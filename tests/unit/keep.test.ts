import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module';
const keep = createRequire(import.meta.url)('../../desktop/keep.cjs') as { write(f: string, t: string, log: (...a: unknown[]) => void): void; flush(): void; PAUSE: number; TRIES: number };

const real = fs.renameSync, cjs = createRequire(import.meta.url)('node:fs') as typeof fs, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-')), said: string[] = [], log = (...a: unknown[]) => { said.push(a.join(' ')); };
/** Windows while a virus scanner holds the file: so many times it says no. */
const held = (n: number) => { cjs.renameSync = ((a: string, b: string) => { if (n-- > 0) throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' }); real(a, b); }) as typeof fs.renameSync; };
test.after(() => { cjs.renameSync = real; fs.rmSync(dir, { recursive: true }); });

test('a save that Windows refuses for a moment is tried again, with the newest text', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const f = path.join(dir, 'save/progress.json'); keep.write(f, 'one', log); assert.equal(fs.readFileSync(f, 'utf8'), 'one'); assert.deepEqual(said, []);
  held(3); keep.write(f, 'two', log); assert.equal(fs.readFileSync(f, 'utf8'), 'one', 'the old file stays whole'); t.mock.timers.tick(keep.PAUSE); keep.write(f, 'three', log); assert.equal(fs.readFileSync(f, 'utf8'), 'one'); t.mock.timers.tick(keep.PAUSE); assert.equal(fs.readFileSync(f, 'utf8'), 'three'); t.mock.timers.tick(keep.PAUSE * 9); assert.equal(fs.readFileSync(f, 'utf8'), 'three', 'nothing older comes after it'); assert.match(said.join(), /saved progress\.json after 1 more try/);
});
test('when the program ends, a waiting save gets its last chance, and a hopeless one is written in the log once', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); said.length = 0; const f = path.join(dir, 'end.json'); held(1); keep.write(f, 'x', log); assert.ok(!fs.existsSync(f)); keep.flush(); assert.equal(fs.readFileSync(f, 'utf8'), 'x');
  said.length = 0; held(1e9); keep.write(f, 'y', log); for (let i = 0; i < keep.TRIES + 5; i++) t.mock.timers.tick(keep.PAUSE); assert.equal(fs.readFileSync(f, 'utf8'), 'x'); assert.equal(said.length, 1); assert.match(said[0], /could not save end\.json/); keep.flush(); assert.equal(said.length, 1);
});
