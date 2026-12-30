import test from 'node:test'; import assert from 'node:assert/strict';
import { firstQuality, gpuHelp, quickPhone, readGpu, type Power } from '../../client/src/game/gpu';

test('graphics cards are read by name and strength from what browsers report', () => {
  const cases: [string, string | null, Power][] = [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 3060 Laptop GPU', 'strong'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel UHD Graphics 620', 'light'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics', 'light'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Arc A770 Graphics', 'strong'],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Arc Graphics', 'light'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon Graphics', 'light'],
    ['ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon 780M Graphics', 'light'],
    ['ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX Vega 10 Graphics', 'light'],
    ['ANGLE (AMD, AMD Radeon RX 6600M (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 6600M', 'strong'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2', 'strong'],
    ['NVIDIA GeForce GTX 980, or similar', 'NVIDIA GeForce GTX 980', 'strong'], ['GeForce GTX 1650/PCIe/SSE2', 'GeForce GTX 1650', 'strong'], ['Intel(R) HD Graphics, or similar', 'Intel HD Graphics', 'light'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', null, 'none'], ['ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)', null, 'none'], ['', null, 'unknown'],
  ];
  for (const [raw, name, power] of cases) { const g = readGpu(raw); assert.equal(g.power, power, raw); if (name) assert.equal(g.name, name); }
});
test('only somebody on a slow card is told what to do, and only what fits their computer', () => {
  assert.deepEqual(gpuHelp('strong', false, true), []); assert.deepEqual(gpuHelp('unknown', false, true), []);
  assert.match(gpuHelp('light', false, true).join(' '), /your browser.*Windows app/); assert.doesNotMatch(gpuHelp('light', true, true).join(' '), /browser/); assert.doesNotMatch(gpuHelp('light', false, false).join(' '), /Windows/); assert.match(gpuHelp('none', false, true)[0], /acceleration/);
});
test('built-in graphics start on Very low, once, and a strong card leaves it again', () => {
  const light = readGpu('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)'), strong = readGpu('GeForce GTX 1650/PCIe/SSE2'), me = { quality: 'high', autoQuality: true, gpuTold: '' };
  assert.deepEqual(firstQuality(light, me), { gpuTold: light.name, quality: 'lowest' }); assert.equal(firstQuality(light, { ...me, quality: 'low', gpuTold: light.name }), null, 'what the player chose afterwards stays');
  assert.deepEqual(firstQuality(light, { ...me, autoQuality: false }), { gpuTold: light.name }, 'without the automatic choice nothing is changed'); assert.equal(firstQuality(strong, me), null); assert.equal(firstQuality(strong, { ...me, quality: 'lowest' }), null, 'Very low on a strong card is a choice, too');
  assert.deepEqual(firstQuality(strong, { ...me, quality: 'lowest', gpuTold: light.name }), { gpuTold: '', quality: 'high' }); assert.equal(firstQuality(readGpu(''), me), null);
});
test('a phone starts on Very low, a fast one on Low, and a later choice stays', () => {
  for (const n of ['Adreno (TM) 740', 'Adreno (TM) 660', 'Adreno (TM) 830', 'Mali-G715', 'Mali-G78', 'Mali-G710', 'Apple GPU', 'Xclipse 940', 'Immortalis-G720']) assert.ok(quickPhone(n), n); for (const n of ['Adreno (TM) 619', 'Adreno (TM) 506', 'Mali-G57', 'Mali-G52 MC2', 'Mali-G68', 'PowerVR Rogue GE8320', '']) assert.ok(!quickPhone(n), n);
  const me = { quality: 'high', autoQuality: true, gpuTold: '' }, slow = readGpu('Adreno (TM) 619'), fast = readGpu('Adreno (TM) 740'); assert.equal(firstQuality(slow, me, true)?.quality, 'lowest'); assert.equal(firstQuality(fast, me, true)?.quality, 'low'); assert.equal(firstQuality(fast, { ...me, autoQuality: false }, true)?.quality, undefined); assert.equal(firstQuality(fast, { ...me, quality: 'medium', gpuTold: fast.name }, true), null);
});
