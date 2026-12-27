// Reads MakeHuman's CC0 body, shape targets, rig weights and clothes, and turns them into plain meshes.
// Every mesh here is "bound" to the body: each vertex is a blend of three body vertices plus an offset. So one
// garment, hair style or eyebrow follows any body shape and any facial expression without being remade.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';

const lines = f => fs.readFileSync(f, 'utf8').split(/\r?\n/);
/** Wavefront file as positions, uvs and polygons of [vertex, uv] pairs with their group. */
export function readObj(file) {
  const v = [], vt = [], faces = [], groups = new Map(); let g = '';
  for (const l of lines(file)) {
    const t = l.trim().split(/\s+/);
    if (t[0] === 'v') v.push(+t[1], +t[2], +t[3]); else if (t[0] === 'vt') vt.push([+t[1], +t[2]]); else if (t[0] === 'g') g = t[1];
    else if (t[0] === 'f') { const f = t.slice(1).map(q => { const [a, b] = q.split('/'); return [a - 1, b ? b - 1 : -1]; }); faces.push({ f, g }); if (!groups.has(g)) groups.set(g, new Set()); for (const [i] of f) groups.get(g).add(i); }
  }
  return { v: Float64Array.from(v), vt, faces, groups };
}

export class Human {
  constructor(baseDir, targetDir) {
    this.dir = targetDir; this.obj = readObj(path.join(baseDir, 'base.obj')); this.n = this.obj.v.length / 3; this.cache = new Map();
    const w = JSON.parse(fs.readFileSync(path.join(baseDir, 'weights.json'), 'utf8')).weights, per = Array.from({ length: this.n }, () => []);
    for (const [b, l] of Object.entries(w)) { const bone = b === 'Root' ? 'pelvis' : b === 'head' ? 'Head' : b; for (const [i, k] of l) if (k > 0.001 && i < this.n) per[i].push([bone, k]); }
    this.weights = per; this.rig = JSON.parse(fs.readFileSync(path.join(baseDir, 'rig.json'), 'utf8')); this.rig = this.rig.bones ?? this.rig;
  }
  /** One shape target as a flat list: index, dx, dy, dz. */
  target(name) {
    let t = this.cache.get(name); if (t) return t; const f = path.join(this.dir, name + '.target.gz'); t = [];
    for (const l of zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n')) { if (!l || l[0] === '#') continue; const q = l.trim().split(/\s+/); if (q.length === 4) t.push(+q[0], +q[1], +q[2], +q[3]); }
    this.cache.set(name, t); return t;
  }
  add(p, name, k) { if (!k) return; const t = this.target(name); for (let i = 0; i < t.length; i += 4) { const j = t[i] * 3; p[j] += t[i + 1] * k; p[j + 1] += t[i + 2] * k; p[j + 2] += t[i + 3] * k; } }
  /** Body from a recipe, in metres, feet on the floor. muscle, weight, tall and ideal run from 0 to 1 with .5 as average. */
  shape(o) {
    const p = Float64Array.from(this.obj.v), sex = o.female ? 'female' : 'male', tri = (x, n) => ({ ['min' + n]: Math.max(0, 1 - 2 * x), ['average' + n]: 1 - Math.abs(2 * x - 1), ['max' + n]: Math.max(0, 2 * x - 1) });
    const old = o.old ?? 0, ages = { young: 1 - old, old }, race = o.race ?? { caucasian: 0.5, asian: 0.2, african: 0.3 }, M = tri(o.muscle ?? 0.5, 'muscle'), W = tri(o.weight ?? 0.5, 'weight'), H = tri(o.tall ?? 0.5, 'height'), I = { ideal: Math.max(0, 2 * (o.ideal ?? 0.5) - 1), uncommon: Math.max(0, 1 - 2 * (o.ideal ?? 0.5)) };
    for (const [a, ka] of Object.entries(ages)) { if (!ka) continue; for (const [r, kr] of Object.entries(race)) this.add(p, `macrodetails/${r}-${sex}-${a}`, ka * kr); for (const [m, km] of Object.entries(M)) for (const [w, kw] of Object.entries(W)) { const k = ka * km * kw; if (!k) continue; this.add(p, `macrodetails/universal-${sex}-${a}-${m}-${w}`, k);
      for (const h of ['minheight', 'maxheight']) this.add(p, `macrodetails/height/${sex}-${a}-${m}-${w}-${h}`, k * H[h]); for (const q of ['ideal', 'uncommon']) this.add(p, `macrodetails/proportions/${sex}-${a}-${m}-${w}-${q}proportions`, k * I[q]);
      if (o.female) for (const c of ['averagecup', 'mincup', 'maxcup']) { const C = tri(o.cup ?? 0.45, 'cup')[c]; if (C && fs.existsSync(path.join(this.dir, `breast/${sex}-${a}-${m}-${w}-${c}-averagefirmness.target.gz`))) this.add(p, `breast/${sex}-${a}-${m}-${w}-${c}-averagefirmness`, k * C); } } }
    for (const [t, k] of Object.entries(o.face ?? {})) for (const q of /(^|\/)l-/.test(t) ? [t, t.replace(/(^|\/)l-/, '$1r-')] : [t]) this.add(p, q, k);
    let lo = 1e9, hi = -1e9; for (const i of this.obj.groups.get('body')) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); } const s = (o.height ?? 1.75) / (hi - lo);
    for (let i = 0; i < p.length; i += 3) { p[i] *= s; p[i + 1] = (p[i + 1] - lo) * s; p[i + 2] *= s; } p.scale = s; return p;
  }
  centre(p, group) { const s = [0, 0, 0], g = this.obj.groups.get(group); for (const i of g) for (let k = 0; k < 3; k++) s[k] += p[i * 3 + k] / g.size; return s; }
  /** Head and tail of every bone, in the shape's own standing pose. */
  joints(p) {
    const at = e => { const c = e.cube_name; if (c && this.obj.groups.has(c)) return this.centre(p, c); const l = e.vertex_indices ?? (e.vertex_index != null ? [e.vertex_index] : null); if (!l) throw new Error('joint ' + JSON.stringify(e)); const s = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) s[k] += p[i * 3 + k] / l.length; return s; }, out = {};
    for (const [n, b] of Object.entries(this.rig)) out[n === 'head' ? 'Head' : n] = { head: at(b.head), tail: at(b.tail) }; return out;
  }
  /** Mesh made of the body's own polygons. `keep` picks polygons by group name and vertices. */
  own(keep) { const map = new Map(), m = { bind: [], uv: [], src: [], tris: [] }; for (const { f, g } of this.obj.faces) { if (!keep(g, f.map(q => q[0]))) continue; addFace(m, map, f, this.obj.vt, i => [[i, 1]]); } return m; }
  /** Garment, hair or eyes fitted to the body (.mhclo next to its .obj). */
  cloth(file) {
    const L = lines(file), info = { verts: [], hide: new Set(), scale: {}, material: null, obj: null }; let mode = '';
    for (const raw of L) { const l = raw.trim(); if (!l || l[0] === '#') continue; const t = l.split(/\s+/);
      if (t[0] === 'verts') { mode = 'v'; continue; } if (t[0] === 'delete_verts') { mode = 'd'; continue; } if (/^(weights|tags?|material|obj_file|[xyz]_scale|z_depth|max_pole|name|uuid|basemesh|author|license|description|homepage|vertexboneweights_file|shear)\b/.test(l)) { if (t[0] === 'material') info.material = t.slice(1).join(' '); else if (t[0] === 'obj_file') info.obj = t.slice(1).join(' '); else if (/^[xyz]_scale/.test(t[0])) info.scale[t[0][0]] = t.slice(1).map(Number); else if (t[0] === 'weights') mode = ''; continue; }
      if (mode === 'v') { const q = t.map(Number); info.verts.push(q.length < 6 ? { b: [[q[0], 1]], d: [0, 0, 0] } : { b: [[q[0], q[3]], [q[1], q[4]], [q[2], q[5]]], d: q.length >= 9 ? q.slice(6, 9) : [0, 0, 0] }); }
      else if (mode === 'd') for (let i = 0; i < t.length; i++) { if (t[i + 1] === '-') { for (let k = +t[i]; k <= +t[i + 2]; k++) info.hide.add(k); i += 2; } else info.hide.add(+t[i]); } }
    const o = readObj(path.join(path.dirname(file), info.obj)), map = new Map(), m = { bind: [], off: [], uv: [], src: [], tris: [], hide: info.hide, scale: info.scale, material: info.material };
    for (const { f } of o.faces) addFace(m, map, f, o.vt, i => info.verts[i].b, i => info.verts[i].d); return m;
  }
  /** Vertex positions of a bound mesh on body `p`. */
  place(m, p) {
    const out = new Float64Array(m.bind.length * 3), s = [0, 1, 2].map(k => { const q = m.scale?.['xyz'[k]]; return q ? Math.abs(p[q[0] * 3 + k] - p[q[1] * 3 + k]) / q[2] : p.scale; });
    m.bind.forEach((b, i) => { for (let k = 0; k < 3; k++) { let x = 0; for (const [j, w] of b) x += p[j * 3 + k] * w; out[i * 3 + k] = x + (m.off ? m.off[i][k] * s[k] : 0); } }); return out;
  }
  /** Up to four bone weights per vertex, taken from the body underneath. */
  skin(m) {
    return m.bind.map(b => { const a = new Map(); for (const [j, w] of b) for (const [n, k] of this.weights[j]) a.set(n, (a.get(n) ?? 0) + k * Math.max(0, w)); const l = [...a].sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((q, x) => q + x[1], 0); return s ? l.map(([n, k]) => [n, k / s]) : [['pelvis', 1]]; });
  }
}
function addFace(m, map, f, vt, bind, off) {
  const ix = f.map(([i, t]) => { const k = i + '/' + t; let q = map.get(k); if (q === undefined) { q = m.bind.length; map.set(k, q); m.bind.push(bind(i)); if (off) m.off.push(off(i)); m.uv.push(t < 0 ? [0, 0] : vt[t]); m.src.push(i); } return q; });
  for (let i = 2; i < ix.length; i++) m.tris.push([ix[0], ix[i - 1], ix[i]]);
}
/** Keeps the triangles `ok` accepts and drops unused vertices. */
export function pick(m, ok) {
  const map = new Map(), out = { ...m, bind: [], uv: [], src: [], tris: [], off: m.off ? [] : undefined };
  for (const t of m.tris) { if (!ok(t)) continue; out.tris.push(t.map(i => { let q = map.get(i); if (q === undefined) { q = out.bind.length; map.set(i, q); out.bind.push(m.bind[i]); out.uv.push(m.uv[i]); out.src.push(m.src[i]); if (m.off) out.off.push(m.off[i]); } return q; })); } return out;
}
