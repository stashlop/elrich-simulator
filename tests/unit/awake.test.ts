import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import type { AddressInfo } from 'node:net';
import { keepAwake, parseAwake } from '../../server/src/awake';

const ist = (h: number, m = 0) => Date.UTC(2026, 11, 26, h, m) - 5.5 * 3600_000, wait = (ms: number) => new Promise(r => setTimeout(r, ms));

test('waking hours follow India time and may pass midnight', () => {
  const d = parseAwake()!; for (const [h, m, want] of [[9, 59, false], [10, 0, true], [18, 0, true], [23, 59, true], [0, 0, true], [1, 59, true], [2, 0, false], [5, 0, false]] as const) assert.equal(d(ist(h, m)), want, `${h}:${m}`);
  let hours = 0; for (let h = 0; h < 24; h++) if (d(ist(h))) hours++; assert.equal(hours, 16); assert.ok(hours * 31 < 750 - 200, 'leaves hours for other services');
  const day = parseAwake('9-17')!; assert.equal(day(ist(12)), true); assert.equal(day(ist(17)), false); assert.equal(parseAwake('always')!(ist(4)), true);
  for (const bad of ['off', 'nonsense', '25-3', '4-4']) assert.equal(parseAwake(bad), null, bad);
});

test('visits its own health page only in waking hours, and survives failures', async () => {
  let hits = 0, code = 200; const s = http.createServer((q, r) => { if (q.url === '/health') hits++; r.writeHead(code).end('{}'); }); await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  try {
    let now = ist(12); const stop = keepAwake(url, '10-2', 20, () => now); await wait(200); assert.ok(hits >= 2, `visited ${hits} times`);
    code = 500; const a = hits; await wait(150); assert.ok(hits > a, 'keeps trying after an error');
    now = ist(4); await wait(60); const b = hits; await wait(150); assert.equal(hits, b, 'quiet at night'); now = ist(12); await wait(150); assert.ok(hits > b); stop(); await wait(60); const c = hits; await wait(100); assert.equal(hits, c, 'stops');
    keepAwake(undefined, 'always', 10)(); keepAwake(url, 'off', 10); await wait(80); assert.equal(hits, c, 'does nothing elsewhere or when off');
  } finally { s.closeAllConnections(); s.close(); }
});
