// "Tailor": generates original clothing meshes from a skinned base body.
// Garments are cut from the body surface with exact clip planes (clean hems), smoothed so anatomy
// does not show through, then pushed outwards. They inherit skin weights so every animation just works.

const lerp = (a, b, t) => a + (b - a) * t;

/** Flat, easy-to-edit triangle soup vertex: {p,n,uv,j,w} with an id used for welding. */
export function readMesh(prim) {
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0');
  const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), I = prim.getIndices();
  const verts = [];
  for (let i = 0; i < P.getCount(); i++) verts.push({ p: P.getElement(i, []), n: N.getElement(i, []), uv: U.getElement(i, []), j: J.getElement(i, []), w: W.getElement(i, []) });
  const tris = [];
  for (let i = 0; i < I.getCount(); i += 3) tris.push([I.getScalar(i), I.getScalar(i + 1), I.getScalar(i + 2)]);
  return { verts, tris };
}

function mix(a, b, t) {
  const acc = new Map();
  a.j.forEach((j, k) => a.w[k] && acc.set(j, (acc.get(j) || 0) + a.w[k] * (1 - t)));
  b.j.forEach((j, k) => b.w[k] && acc.set(j, (acc.get(j) || 0) + b.w[k] * t));
  const e = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4); const s = e.reduce((q, x) => q + x[1], 0) || 1;
  while (e.length < 4) e.push([0, 0]);
  return { p: a.p.map((v, i) => lerp(v, b.p[i], t)), n: a.n.map((v, i) => lerp(v, b.n[i], t)), uv: a.uv.map((v, i) => lerp(v, b.uv[i], t)), j: e.map(x => x[0]), w: e.map(x => x[1] / s) };
}

/** Keep the part of the mesh where field(p) > 0, cutting triangles exactly along field = 0. */
export function clip(mesh, field) {
  const verts = [], tris = [], map = new Map(), cut = new Map();
  const f = mesh.verts.map(v => field(v.p, v));
  const keep = i => { if (!map.has(i)) { map.set(i, verts.length); verts.push(mesh.verts[i]); } return map.get(i); };
  const edge = (a, b) => {
    const k = a < b ? a + '_' + b : b + '_' + a;
    if (!cut.has(k)) { cut.set(k, verts.length); verts.push(a < b ? mix(mesh.verts[a], mesh.verts[b], f[a] / (f[a] - f[b])) : mix(mesh.verts[b], mesh.verts[a], f[b] / (f[b] - f[a]))); }
    return cut.get(k);
  };
  for (const t of mesh.tris) {
    const poly = [];
    for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (f[a] > 0) poly.push(keep(a)); if ((f[a] > 0) !== (f[b] > 0)) poly.push(edge(a, b)); }
    for (let i = 2; i < poly.length; i++) tris.push([poly[0], poly[i - 1], poly[i]]);
  }
  return { verts, tris };
}

export function garment(mesh, { smooth = 8, inflate = () => 0.01, minGap = 0.005 }) {
  // weld by position so UV seams do not tear
  const key = p => p.map(x => Math.round(x * 2e4)).join();
  const ids = new Map(), gid = mesh.verts.map(v => { const k = key(v.p); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const n = ids.size, P = Array.from({ length: n }, () => [0, 0, 0]), N = Array.from({ length: n }, () => [0, 0, 0]);
  mesh.verts.forEach((v, i) => { P[gid[i]] = [...v.p]; for (let k = 0; k < 3; k++) N[gid[i]][k] += v.n[k]; });
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  for (let i = 0; i < n; i++) N[i] = norm(N[i]);
  const adj = Array.from({ length: n }, () => new Set()), edges = new Map();
  for (const t of mesh.tris) for (let i = 0; i < 3; i++) { const a = gid[t[i]], b = gid[t[(i + 1) % 3]]; if (a === b) continue; adj[a].add(b); adj[b].add(a); const k = a < b ? a * 1e6 + b : b * 1e6 + a; edges.set(k, (edges.get(k) || 0) + 1); }
  const border = new Set(); for (const [k, c] of edges) if (c === 1) { border.add(Math.floor(k / 1e6)); border.add(k % 1e6); }
  let Q = P.map(p => [...p]), M = N.map(p => [...p]);
  const relax = (A, i, onlyBorder) => { const nb = [...adj[i]].filter(j => !onlyBorder || border.has(j)); if (!nb.length) return A[i]; const s = [0, 0, 0]; for (const j of nb) for (let k = 0; k < 3; k++) s[k] += A[j][k]; return A[i].map((v, k) => lerp(v, s[k] / nb.length, 0.6)); };
  for (let it = 0; it < smooth; it++) { Q = Q.map((_, i) => relax(Q, i, border.has(i))); M = M.map((_, i) => norm(relax(M, i, false))); }
  const out = Q.map((q, i) => {
    const amt = inflate(P[i]); const r = q.map((v, k) => v + M[i][k] * amt);
    const gap = r.reduce((s, v, k) => s + (v - P[i][k]) * N[i][k], 0); // never dip below the skin
    return gap < minGap ? r.map((v, k) => v + N[i][k] * (minGap - gap)) : r;
  });
  const res = { verts: mesh.verts.map((v, i) => ({ ...v, p: out[gid[i]] })), tris: mesh.tris };
  return recomputeNormals(res, gid, n);
}

export function recomputeNormals(mesh, gid, n) {
  if (!gid) { gid = mesh.verts.map((_, i) => i); n = gid.length; }
  const N = Array.from({ length: n }, () => [0, 0, 0]);
  for (const t of mesh.tris) {
    const [a, b, c] = t.map(i => mesh.verts[i].p), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of t) for (let k = 0; k < 3; k++) N[gid[i]][k] += cr[k];
  }
  mesh.verts = mesh.verts.map((v, i) => { const m = N[gid[i]], l = Math.hypot(...m) || 1; return { ...v, n: m.map(x => x / l) }; });
  return mesh;
}

/** Skirt / kurta tail: a flared tube hanging from the hips, weighted between pelvis and both thighs. */
export function skirt(top, bottom, rx, rz, flare, joints, cz = 0, seg = 40, rows = 10) {
  const verts = [], tris = [];
  for (let r = 0; r <= rows; r++) for (let s = 0; s <= seg; s++) {
    const t = r / rows, a = s / seg * Math.PI * 2, fold = 1 + Math.sin(a * 9) * 0.028 * t;
    const X = Math.sin(a) * (rx + flare * t) * fold, Z = Math.cos(a) * (rz + flare * 1.15 * t) * fold + cz;
    const side = Math.min(1, Math.max(0, X / (rx * 1.3) * 0.5 + 0.5)), leg = Math.min(0.8, t * 1.15);
    verts.push({ p: [X, lerp(top, bottom, t), Z], n: [Math.sin(a), 0, Math.cos(a)], uv: [s / seg * 3, t * 2], j: [joints.pelvis, joints.thigh_l, joints.thigh_r, 0], w: [1 - leg, leg * side, leg * (1 - side), 0] });
  }
  for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; tris.push([a, b, a + 1], [a + 1, b, b + 1]); }
  return recomputeNormals({ verts, tris });
}

export function makeWardrobe(body, joints, female) {
  const s = female ? 1.7666 / 1.81 : 1; // proportion scale relative to the male body
  const neck = (r) => (p) => Math.max(Math.hypot(p[0], (p[2] + 0.02) * 1.0) - r, 1.475 * s - p[1] + (p[2] < 0 ? 0.03 : 0.0));
  const shirtHem = 0.915 * s;
  const cutShirt = (sleeve, hem, neckR) => clip(clip(clip(clip(body, p => 1.535 * s - p[1]), p => p[1] - hem), p => sleeve - Math.abs(p[0])), neck(neckR));
  const loose = (base, belly) => p => base + (Math.abs(p[0]) > 0.24 ? 0.008 : 0) + (p[1] < 1.15 * s && Math.abs(p[0]) < 0.3 ? belly * Math.min(1, (1.15 * s - p[1]) * 9) + (1.15 * s - p[1]) * 0.075 : 0);
  const legs = clip(clip(body, p => 1.0 * s - p[1]), p => p[1] - 0.075);
  const feet = clip(body, p => 0.125 - p[1]);
  const shoes = garment(feet, { smooth: 40, inflate: p => 0.02 + (p[2] > 0.09 ? 0.006 : 0), minGap: 0.008 });
  shoes.verts.forEach(v => { v.p[1] = Math.max(v.p[1], -0.012); if (v.p[1] < 0.012) v.p[1] = -0.012; });
  recomputeNormals(shoes);
  const hipR = female ? [0.185, 0.145] : [0.18, 0.14];
  return {
    Skin_Head: clip(body, p => Math.min(p[1] - 1.41 * s, p[1] > 1.53 * s ? 1 : 0.128 - Math.hypot(p[0], p[2] + 0.02))),
    Skin_Hands: clip(body, p => Math.min(Math.abs(p[0]) - 0.63 * s, p[1] - 1.1)),
    Skin_Arms: clip(body, p => Math.min(Math.abs(p[0]) - 0.27, p[1] - 1.1)),
    Skin_Legs: clip(clip(body, p => 0.62 * s - p[1]), p => p[1] - 0.05),
    TShirt: garment(cutShirt(0.37 * s, shirtHem, 0.083), { smooth: 9, inflate: loose(0.014, 0.012) }),
    Shirt: garment(cutShirt(0.665 * s, shirtHem - 0.03, 0.078), { smooth: 8, inflate: loose(0.015, 0.012) }),
    Hoodie: garment(cutShirt(0.68 * s, shirtHem - 0.01, 0.09), { smooth: 14, inflate: loose(0.026, 0.016) }),
    Jeans: garment(legs, { smooth: 7, inflate: p => 0.011 + (p[1] < 0.62 ? Math.min(0.015, (0.62 - p[1]) * 0.06) : 0) }),
    Shorts: garment(clip(legs, p => p[1] - 0.52 * s), { smooth: 6, inflate: p => 0.012 + Math.max(0, 0.85 - p[1]) * 0.06 }),
    Salwar: garment(legs, { smooth: 14, inflate: p => 0.018 + (p[1] < 0.6 && p[1] > 0.13 ? 0.022 : 0) }),
    Shoes: shoes,
    KurtaTail: skirt(0.98 * s, 0.56 * s, ...hipR, 0.06, joints, -0.01),
    SareeSkirt: skirt(1.02 * s, 0.05, hipR[0] - 0.005, hipR[1], 0.06, joints, -0.01, 48, 14),
  };
}
