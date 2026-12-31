import * as THREE from 'three';
import type { Kit } from './GeoBuilder';

type XY = [number, number];
const HP = Math.PI / 2, LIME = '#a99d86', SAND = '#97805a', SAFFRON = '#a8501a', RED = '#6b1f16', GOLD = '#b98a2e', IRON = '#4b4640';
/** A square, and the outline of a tower whose sides step out twice towards the middle. Both reach 1 from the centre. */
const SQUARE: XY[] = [[1, -1], [1, 1], [-1, 1], [-1, -1]], turn = (p: XY[]): XY[] => [0, 1, 2, 3].flatMap(k => p.map(([x, z]): XY => (k === 0 ? [x, z] : k === 1 ? [-z, x] : k === 2 ? [-x, -z] : [z, -x])));
const STEPPED = turn([[0.82, -0.82], [0.82, -0.54], [0.91, -0.54], [0.91, -0.27], [1, -0.27], [1, 0.27], [0.91, 0.27], [0.91, 0.54], [0.82, 0.54]]);
/** The same with one step, for the small towers. */
const PLAIN = turn([[0.86, -0.86], [0.86, -0.38], [1, -0.38], [1, 0.38], [0.86, 0.38]]);
/** Stands the same outline on several heights, each with its own size, and joins them with flat stone. */
function loft(o: XY[], rings: XY[], cap = false) {
  const p: number[] = [], n = o.length; for (let i = 0; i + 1 < rings.length; i++) { const [y, s] = rings[i], [Y, S] = rings[i + 1]; for (let k = 0; k < n; k++) { const a = o[k], b = o[(k + 1) % n]; p.push(a[0] * s, y, a[1] * s, a[0] * S, Y, a[1] * S, b[0] * S, Y, b[1] * S, a[0] * s, y, a[1] * s, b[0] * S, Y, b[1] * S, b[0] * s, y, b[1] * s); } }
  if (cap) { const [y, s] = rings[rings.length - 1]; for (let k = 0; k < n; k++) { const a = o[k], b = o[(k + 1) % n]; p.push(0, y, 0, b[0] * s, y, b[1] * s, a[0] * s, y, a[1] * s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
const lathe = (pts: XY[], seg: number) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg);
/** The ribbed stone cushion on top of a tower. */
function cushion(r: number, ribs: number, rows = 6) { const g = new THREE.SphereGeometry(1, ribs * 2, rows), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = r * (0.93 + 0.09 * Math.abs(Math.cos(Math.atan2(z, x) * ribs / 2))); p.setXYZ(i, x * k, y * r * 0.4, z * k); } g.computeVertexNormals(); return g; }
/** A stone panel with a scalloped arch cut into it, seen along x. */
function arch(half: number, spring: number, rise: number, top: number, lobes: number, thick: number) {
  const s = new THREE.Shape(); s.moveTo(-half, spring - 0.05); const N = lobes * 5; for (let i = 0; i <= N; i++) { const u = i / N, a = Math.PI * (1 - u), r = half - 0.075 + 0.036 * Math.abs(Math.sin(u * Math.PI * lobes)); s.lineTo(Math.cos(a) * r, spring + Math.sin(a) ** 0.85 * r * rise / half); } s.lineTo(half, spring - 0.05); s.lineTo(half, top); s.lineTo(-half, top); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: thick - 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }).translate(0, 0, -(thick - 0.012) / 2).rotateY(HP);
}
/** The curve of a tower: upright at first, then leaning in. `t` goes from 0 at its foot to 1 at the top. */
const lean = (t: number) => 1 - 0.7 * t ** 1.9;
/** Courses of stone with a shadow gap between them. Every third one is painted. */
function tower(q: Kit, m: THREE.Matrix4, w: number, h: number, n: number, y0: number, o = STEPPED) {
  const all: THREE.BufferGeometry[][] = [[], []]; for (let i = 0; i < n; i++) { const t = i / n, T = (i + 1) / n, y = y0 + h * t, k = h / n, s = w * lean(t), S = w * lean(T); all[i % 3 === 2 ? 1 : 0].push(loft(o, [[y, s - 0.016], [y + k * 0.12, s - 0.002], [y + k * 0.76, S + (s - S) * 0.24], [y + k * 0.82, S - 0.018], ...(o === STEPPED ? [[y + k, S - 0.018] as XY] : [])])); }
  for (const [i, l] of all.entries()) for (const g of l) q.add(g, i ? SAFFRON : LIME, m, 'concrete');
}

/** Where oil lamps can stand on a temple, measured from its middle, the front being +x: on the step on both sides of the way in, and along the ledge above, where they can be seen over a wall. */
export const LEDGE = 1.735, STEP = 0.135;
export const SPOTS: [number, number, number][] = [...[-0.4, -0.29, 0.29, 0.4].map((z, i): [number, number, number] => [i === 0 || i === 3 ? 0.9 : 1.0, STEP, z]), ...[-0.68, -0.455, -0.23, 0, 0.23, 0.455, 0.68].map((z): [number, number, number] => [0.755, LEDGE, z])];

/** A temple by the road, as every lane here has one: a moulded plinth, four turned pillars, scalloped arches, stone lattice at the sides and a curved tower with a brass pot on top, a flag, a bell and a string of marigolds. Inside it is empty, on purpose. */
export function temple(q: Kit) {
  const I = new THREE.Matrix4(), at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z), quarter = (k: number) => new THREE.Matrix4().makeRotationY(k * HP);
  // the plinth, one moulding above the other, and a step with a rounded edge
  q.add(loft(SQUARE, [[0, 0.88], [0.065, 0.88], [0.065, 0.845], [0.09, 0.862], [0.125, 0.862], [0.15, 0.83], [0.155, 0.8]]), '#8d8576', I, 'concrete'); q.add(loft(SQUARE, [[0.155, 0.8], [0.215, 0.8]]), RED, I, 'concrete'); q.add(loft(SQUARE, [[0.215, 0.8], [0.22, 0.825], [0.25, 0.842], [0.28, 0.825], [0.285, 0.79], [0.302, 0.79], [0.302, 0.815], [0.35, 0.815]], true), LIME, I, 'concrete');
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) q.add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 4).rotateX(HP).rotateY(HP).translate(0.803, 0.185, (i - 4) * 0.172), SAND, quarter(k), 'concrete');
  q.add(loft(SQUARE, [[0, 1], [0.105, 1], [0.13, 0.985], [0.135, 0.96]], true).scale(0.17, 1, 0.52), '#857d6e', at(0.96, 0, 0), 'concrete');
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) q.box(-0.46 + x * 0.205, 0.352, (z - 2.5) * 0.205, 0.2, 0.012, 0.2, (x + z) % 2 ? '#a39a88' : '#6d4a3c', 'gloss');
  // pillars turned like a chair leg, on square feet
  const leg = lathe([[0.092, 0.45], [0.1, 0.468], [0.1, 0.492], [0.076, 0.51], [0.082, 0.545], [0.088, 0.6], [0.068, 0.66], [0.062, 0.7], [0.06, 0.93], [0.076, 0.95], [0.082, 0.972], [0.076, 0.994], [0.06, 1.01], [0.057, 1.22], [0.07, 1.245], [0.07, 1.262], [0.058, 1.28], [0.088, 1.33], [0.094, 1.365], [0.078, 1.4], [0.062, 1.412], [0.1, 1.455]], 13), ring = lathe([[0.084, 0.955], [0.09, 0.972], [0.084, 0.989]], 13);
  for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) { q.add(loft(SQUARE, [[0.35, 1], [0.43, 1], [0.45, 0.88]], true).scale(0.112, 1, 0.112), SAFFRON, at(x, 0, z), 'concrete'); q.add(leg.clone(), LIME, at(x, 0, z), 'concrete'); q.add(ring.clone(), SAFFRON, at(x, 0, z), 'concrete'); q.add(loft(SQUARE, [[1.455, 0.9], [1.47, 1.05], [1.51, 1.05]], true).scale(0.112, 1, 0.112), SAFFRON, at(x, 0, z), 'concrete'); }
  // scalloped arches in front and at the sides, a plain wall at the back
  for (const k of [0, 1, 3]) q.add(arch(0.585, 1.13, 0.42, 1.51, 7, 0.05), k ? SAND : '#b3a68c', quarter(k).multiply(at(0.65, 0, 0)), 'concrete');
  q.box(-0.63, 0.93, 0, 0.08, 1.16, 1.2, '#a3835a', 'concrete'); q.box(-0.584, 0.39, 0, 0.014, 0.08, 1.16, RED, 'concrete'); q.box(-0.584, 1.42, 0, 0.014, 0.05, 1.16, SAFFRON, 'concrete');
  // stone lattice, waist high
  for (const s of [-1, 1]) { q.box(0, 0.385, s * 0.65, 1.14, 0.07, 0.07, SAND, 'concrete'); q.box(0, 0.765, s * 0.65, 1.16, 0.055, 0.09, LIME, 'concrete'); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const x = (i - 3.5) * 0.14, y = 0.505 + j * 0.15; q.add(new THREE.TorusGeometry(0.066, 0.012, 4, 10).translate(x, y, s * 0.65), SAND, null, 'concrete'); q.add(new THREE.BoxGeometry(0.02, 0.05, 0.02).rotateZ(Math.PI / 4).translate(x + 0.07, y + 0.075 * (j ? -1 : 1), s * 0.65), SAND, null, 'concrete'); } }
  // the beam, small blocks under the ledge, and a ledge that throws the rain off
  q.add(loft(SQUARE, [[1.51, 0.72], [1.555, 0.72], [1.56, 0.74], [1.585, 0.74]]), SAFFRON, I, 'concrete'); q.add(loft(SQUARE, [[1.51, 0.72], [1.51, 0.5]]), SAND, I, 'concrete'); q.box(0, 1.545, 0, 1.4, 0.05, 1.4, '#8f7c5e', 'concrete');
  for (let k = 0; k < 4; k++) for (let i = 0; i < 13; i++) q.add(new THREE.BoxGeometry(0.07, 0.034, 0.05).translate(0.775, 1.592, (i - 6) * 0.12), LIME, quarter(k), 'concrete');
  q.add(loft(SQUARE, [[1.585, 0.72], [1.61, 0.8], [1.598, 0.905], [1.594, 0.93]]), SAND, I, 'concrete'); q.add(loft(SQUARE, [[1.594, 0.93], [1.622, 0.936]]), RED, I, 'concrete'); q.add(loft(SQUARE, [[1.622, 0.936], [1.65, 0.88], [1.69, 0.825], [1.7, 0.825], [LEDGE, 0.825]], true), LIME, I, 'concrete');
  // the tower: big in the middle, with a small one at each corner and one leaning on every side
  q.add(loft(STEPPED, [[LEDGE, 0.66], [1.775, 0.66], [1.785, 0.63], [1.82, 0.63]], true), RED, I, 'concrete'); tower(q, I, 0.61, 0.8, 14, 1.82);
  const small = (x: number, y: number, z: number, w: number, h: number, n: number) => { const m = at(x, y, z); tower(q, m, w, h, n, 0, PLAIN); q.add(cushion(w * 0.52, 7, 4), LIME, at(x, y + h + w * 0.12, z), 'concrete'); q.add(new THREE.ConeGeometry(w * 0.13, w * 0.7, 6), GOLD, at(x, y + h + w * 0.6, z), 'metal'); };
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) small(x, 1.8, z, 0.125, 0.24, 3); for (const [x, z] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) small(x, 1.8, z, 0.18, 0.42, 5);
  for (let k = 0; k < 4; k++) for (const [y, r] of [[2.36, 0.07], [2.5, 0.052]] as const) q.add(new THREE.TorusGeometry(r, 0.013, 4, 8, Math.PI).rotateY(HP).translate(0.61 * lean((y - 1.82) / 0.8) + 0.004, y, 0), GOLD, quarter(k), 'metal');
  q.cyl(0, 2.635, 0, 0.125, 0.16, 0.05, RED, 'concrete', [0, 0, 0], 18); q.add(cushion(0.2, 16), LIME, at(0, 2.72, 0), 'concrete'); q.add(lathe([[0.001, 0], [0.075, 0.004], [0.06, 0.02], [0.05, 0.03], [0.09, 0.06], [0.105, 0.1], [0.09, 0.14], [0.045, 0.165], [0.04, 0.18], [0.062, 0.195], [0.058, 0.205], [0.03, 0.212], [0.034, 0.235], [0.024, 0.262], [0.008, 0.29], [0.004, 0.37], [0.001, 0.4]], 16), GOLD, at(0, 2.785, 0), 'metal');
  // the flag, which has hung there for a few monsoons
  q.cyl(-0.42, 2.75, 0, 0.012, 0.016, 2.0, '#6d4b2c', 'wood', [0, 0, 0], 7); q.ball(-0.42, 3.76, 0, 0.022, GOLD, 'metal', 8);
  { const p: number[] = [], U = 8, pt = (i: number, s: number): [number, number, number] => { const u = i / U, w = 0.19 * (1 - u); return [u * 0.62, 0.19 + s * w - u * u * 0.09, Math.sin(u * 7) * 0.045 * u]; }; for (let i = 0; i < U; i++) { const a = pt(i, -1), b = pt(i + 1, -1), c = pt(i + 1, 1), d = pt(i, 1); p.push(...a, ...b, ...c, ...a, ...c, ...d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); q.add(g, '#e8641c', at(-0.42, 3.34, 0), 'cloth'); }
  // nothing stands inside: only a tube light on the back wall
  q.box(-0.575, 1.335, 0, 0.03, 0.034, 0.56, '#b8b5ab'); q.cyl(-0.548, 1.335, 0, 0.012, 0.012, 0.5, '#ffdca0', 'lit', [HP, 0, 0], 8);
  // marigolds on strings between the front pillars, with mango leaves
  const flower = new THREE.IcosahedronGeometry(1, 1), fp = flower.attributes.position; for (let i = 0; i < fp.count; i++) { const k = 0.86 + 0.2 * Math.abs(Math.sin(fp.getX(i) * 9 + fp.getY(i) * 7) * Math.cos(fp.getZ(i) * 8)); fp.setXYZ(i, fp.getX(i) * k, fp.getY(i) * k * 0.8, fp.getZ(i) * k); /* petals catch the light one by one, on a round flower */ } { const n = flower.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(fp, i).normalize(); v.x += Math.sin(v.y * 19 + v.z * 13) * 0.4; v.y += Math.sin(v.z * 17 + v.x * 11) * 0.4; v.z += Math.sin(v.x * 15 + v.y * 23) * 0.4; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
  const bloom = (x: number, y: number, z: number, r: number, i: number) => q.add(flower.clone().rotateY(i * 1.9).scale(r, r, r), ['#d07a10', '#d99a18', '#b8480e', '#d28a14'][i * 7 % 4], at(x, y, z), 'cloth'), leaf = (x: number, y: number, z: number, l: number, a: number) => q.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -l, 0, 0.006, -l * 0.4, -l * 0.14, 0, 0, 0, 0.006, -l * 0.4, l * 0.14, 0, -l, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, -0.4, 1, 0, -0.4, 1, 0, -0.4, 1, 0, 0.4, 1, 0, 0.4, 1, 0, 0.4], 3)), '#64833a', at(x, y, z).multiply(new THREE.Matrix4().makeRotationX(a)), 'cloth');
  const X = 0.757, sag = (u: number) => 1.545 - 0.1 * (1 - (2 * (u * 3 % 1) - 1) ** 2); for (let i = 0; i <= 45; i++) { const u = Math.min(0.9999, i / 45); bloom(X, sag(u), (u - 0.5) * 1.36, i % 15 === 0 ? 0.026 : 0.018, i); } for (let i = 0; i < 4; i++) { const z = (i / 3 - 0.5) * 1.36; for (let j = 0; j < 6; j++) bloom(X, 1.518 - j * 0.032, z, 0.0185 - j * 0.0008, i * 5 + j); leaf(X, 1.33, z, 0.08, 0.1); } for (let i = 0; i < 15; i++) leaf(X - 0.012, 1.548, ((i + 0.5) / 15 - 0.5) * 1.33, 0.085, Math.sin(i * 2.3) * 0.14);
  // the bell on its chain, at the height of a raised hand
  for (let i = 0; i < 4; i++) q.add(new THREE.TorusGeometry(0.012, 0.0032, 5, 9).scale(0.75, 1.25, 1).rotateY(i % 2 ? HP : 0), IRON, at(0.7, 1.538 - i * 0.023, 0), 'metal');
  q.add(lathe([[0.001, 0.142], [0.014, 0.142], [0.016, 0.132], [0.036, 0.13], [0.05, 0.116], [0.056, 0.092], [0.058, 0.088], [0.0555, 0.084], [0.059, 0.055], [0.068, 0.03], [0.072, 0.027], [0.071, 0.021], [0.084, 0.008], [0.094, 0], [0.09, -0.003], [0.08, 0.004], [0.06, 0.03], [0.048, 0.1], [0.001, 0.12]], 28), '#c0933a', at(0.7, 1.318, 0), 'metal');
  q.cyl(0.7, 1.35, 0, 0.005, 0.005, 0.13, IRON, 'metal', [0, 0, 0], 6); q.ball(0.7, 1.288, 0, 0.019, '#8a6a2c', 'metal', 9); q.tube([[0.7, 1.275, 0], [0.703, 1.2, 0.004], [0.698, 1.13, -0.003], [0.7, 1.06, 0]], 0.005, '#a01c26', 'cloth', 8); q.add(new THREE.ConeGeometry(0.017, 0.05, 8, 1, true), '#a01c26', at(0.7, 1.045, 0), 'cloth');
}

/** An oil lamp of burnt clay with a pinched lip, oil and a wick. It is five centimetres wide and the lip points to +x. */
export function diya() {
  const paint = (g: THREE.BufferGeometry, c: (y: number, i: number) => string) => { const f = g.index ? g.toNonIndexed() : g, p = f.attributes.position, a = new Float32Array(p.count * 3), C = new THREE.Color(); for (let i = 0; i < p.count; i++) { C.set(c(p.getY(i), i)); a.set([C.r, C.g, C.b], i * 3); } f.setAttribute('color', new THREE.BufferAttribute(a, 3)); f.deleteAttribute('uv'); return f; };
  const bowl = lathe([[0.001, 0], [0.03, 0], [0.033, 0.006], [0.042, 0.014], [0.054, 0.03], [0.058, 0.04], [0.054, 0.0425], [0.047, 0.032], [0.001, 0.029]], 22), p = bowl.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), r = Math.hypot(x, z), a = Math.atan2(z, x), k = Math.exp(-((a / 0.42) ** 2)) * Math.max(0, (r - 0.03) / 0.028); if (r > 0.02) p.setXYZ(i, x * (1 + 0.42 * k), y + 0.004 * k, z * (1 - 0.25 * k)); } bowl.computeVertexNormals();
  return [paint(bowl, y => (y > 0.0375 ? '#c9682f' : '#8c4322')), paint(new THREE.CircleGeometry(0.047, 18).rotateX(-HP).translate(0, 0.0335, 0), () => '#5a3208'), paint(new THREE.CylinderGeometry(0.0045, 0.005, 0.045, 6).rotateZ(-1.05).translate(0.05, 0.041, 0), y => (y > 0.046 ? '#1b1410' : '#cbbd9d'))];
}
