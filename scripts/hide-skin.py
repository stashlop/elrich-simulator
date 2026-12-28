"""Works out in Blender which skin every garment covers and stores it in the body files, so that skin never shows through cloth.

usage: python scripts/hide-skin.py            (needs Blender's Python module: pip install bpy)

Run it once after scripts/people.mjs. It lifts collars that lie too close to the neck and adds bits to the _HIDE attribute of the skin, both in
place: nothing else in the files changes.
"""
import json, struct, sys
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ROOT = Path(__file__).resolve().parent.parent / 'public/assets/models'
UNIT = 2  # as in scripts/people.mjs
BITS = ['TShirt', 'Shirt', 'Hoodie', 'Kurta', 'Vest', 'Jacket', 'Jeans', 'Shorts', 'Joggers', 'Cargo', 'Sneakers', 'Leather', 'Sandals', 'Saree', 'Kicks']
WEARS = {'TShirt': ['TShirt'], 'Shirt': ['Shirt', 'Kurta'], 'Hoodie': ['Hoodie'], 'Vest': ['Vest'], 'Jacket': ['Jacket'], 'Jeans': ['Jeans'], 'Shorts': ['Shorts'], 'Joggers': ['Joggers'], 'Cargo': ['Cargo']}
REACH, SUNK, HEM, COLLAR = 0.05, 0.015, 0.007, 0.009  # metres: cloth this far outside or inside the skin counts; skin this close to an opening stays; collars keep this distance from the neck
TYPE = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def view(doc, data, base, i):
    """A writable window onto one accessor."""
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; t = np.dtype(TYPE[a['componentType']]); w = WIDTH[a['type']]
    return np.ndarray((a['count'], w), t, data, base + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * w), t.itemsize))


def metres(q):
    k = {'i1': 127, 'i2': 32767, 'u1': 255, 'u2': 65535}.get(q.dtype.str[1:])
    return q.astype(float) / (k or 1) * UNIT


def mesh(name, p, tris, weld):
    """A Blender mesh with the texture seams closed, so that the only open edges are real openings."""
    ids, at = np.unique(weld, return_inverse=True); first = np.zeros(len(ids), int); first[at[::-1]] = np.arange(len(at))[::-1]
    faces = [tuple(int(v) for v in f) for f in at[tris] if len(set(f)) == 3]
    m = bpy.data.meshes.new(name); m.from_pydata(p[first].tolist(), [], faces); m.validate(); m.update()
    return m, at


def main():
    for f in ['people_m', 'people_f', 'people_m_lod', 'people_f_lod']:
        path = ROOT / (f + '.glb'); data = bytearray(path.read_bytes()); n = struct.unpack_from('<I', data, 12)[0]; doc = json.loads(data[20:20 + n]); base = 20 + n + 8
        prim = {m['name']: m['primitives'][0] for m in doc['meshes']}; get = lambda k, a: view(doc, data, base, prim[k]['attributes'][a])
        load = lambda k: mesh(k, metres(get(k, 'POSITION')), view(doc, data, base, prim[k]['indices']).reshape(-1, 3).astype(int), get(k, '_WELD')[:, 0].astype(int))
        skin, at = load('Skin'); hide = get('Skin', '_HIDE'); V = [(v.co.copy(), v.normal.copy()) for v in skin.vertices]
        neck = bmesh.new(); neck.from_mesh(skin); neck.normal_update(); body = BVHTree.FromBMesh(neck); near = [[e.other_vert(v).index for e in v.link_edges] for v in neck.verts]
        for g, bits in WEARS.items():
            if g not in prim: continue
            if 'TShirt' in g or g in ('Shirt', 'Jacket'):
                raw = get(g, 'POSITION'); p = metres(raw); moved = 0
                for i, c in enumerate(p):
                    k = min(1, max(0, (c[1] - 1.38) / 0.04)) * min(1, max(0, (0.17 - abs(c[0])) / 0.04))
                    if not k: continue
                    q, d, _, _ = body.find_nearest(Vector(c)); gap = (Vector(c) - q).dot(d)
                    if gap < COLLAR: p[i] += np.array(d) * (COLLAR - gap) * k; moved += 1
                raw[:] = np.round(p / UNIT * (32767 if raw.dtype.itemsize == 2 else 127)).astype(raw.dtype); print(f, g, 'collar points lifted', moved)
            bm = bmesh.new(); bm.from_mesh(load(g)[0]); bm.normal_update(); tree = BVHTree.FromBMesh(bm)
            rim = [e.verts[0].co.lerp(e.verts[1].co, t) for e in bm.edges if e.is_boundary for t in (0, 0.25, 0.5, 0.75, 1)]; kd = KDTree(max(1, len(rim)))
            for i, c in enumerate(rim): kd.insert(c, i)
            kd.balance(); under = np.zeros(len(V), bool)
            for i, (c, d) in enumerate(V):
                if f.startswith('people_f') and g == 'TShirt' and c.y < 1.1: continue  # worn short under a saree
                for way, far in ((d, REACH), (-d, SUNK)):
                    hit, normal, _, _ = tree.ray_cast(c, way, far)
                    if hit is None or normal.dot(d) < 0.2: continue  # the outside of a sleeve next to the body does not cover it
                    if rim and kd.find(hit)[2] < HEM: continue
                    under[i] = True; break
            # skin closed in by covered skin, as in the armpits, would come out through the chest when the arms fold
            seen = under.copy()
            for i in range(len(V)):
                if seen[i]: continue
                seen[i] = True; part = [i]
                for j in part:
                    for o in near[j]:
                        if not seen[o]: seen[o] = True; part.append(o)
                if len(part) < len(V) * 0.01 and (not rim or min(kd.find(V[j][0])[2] for j in part) > 0.03): under[part] = True
            bm.free(); mask = sum(1 << BITS.index(b) for b in bits); was = (hide[:, 0].astype(int) & mask) == mask; now = under[at]
            hide[now, 0] = (hide[now, 0].astype(int) | mask).astype(hide.dtype); print(f, g, 'hidden', int(was.sum()), '->', int((was | now).sum()), 'of', len(at))
        neck.free(); path.write_bytes(data)


main()
