import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three';
import { sole, Soles } from '../../client/src/characters/Soles'; import { World } from '../../shared/world';
const world = new World(), eye = new THREE.Vector3(300, 1.6, 0), figure = (x: number, y: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, y, z); sole(o, 0.85, 1); return o; };
test('everybody who can be seen gets a shadow on whatever they stand on, and jumping leaves it on the ground', () => {
  const s = new Soles(world), g = new THREE.Group(), wall = world.boxes.find(b => b.y0 === 0 && b.y1 > 0.5 && b.y1 < 1.3 && b.x1 - b.x0 > 0.6 && b.z1 - b.z0 > 0.6)!, at = (i: number) => { const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), k = new THREE.Vector3(); s.mesh.getMatrixAt(i, m); m.decompose(p, q, k); return { p, k }; };
  g.add(figure(300, 0, 0), figure(301, 0.9, 0)); s.update(true, eye, [g]); assert.equal(s.mesh.count, 2); assert.ok(at(0).p.y < 0.3 && Math.abs(at(1).p.y - at(0).p.y) < 0.01, 'both on the road'); assert.ok(at(1).k.x < at(0).k.x * 0.7, 'smaller under somebody who jumps');
  const top = figure((wall.x0 + wall.x1) / 2, wall.y1, (wall.z0 + wall.z1) / 2), h = new THREE.Group(); h.add(top); s.update(true, top.position, [h]); assert.ok(Math.abs(at(0).p.y - wall.y1) < 0.06, 'on top of the box');
});
test('nobody hidden, nobody far away, nothing where lamps throw real shadows, and never more than there is room for', () => {
  const s = new Soles(world), g = new THREE.Group(), off = figure(300, 0, 1); off.visible = false; g.add(off, figure(380, 0, 0), new THREE.Object3D()); s.update(true, eye, [g]); assert.equal(s.mesh.count, 0); assert.equal(s.mesh.visible, false);
  const many = new THREE.Group(); for (let i = 0; i < 80; i++) many.add(figure(290 + i * 0.25, 0, 0)); s.update(true, eye, [many]); assert.equal(s.mesh.count, 48); s.update(false, eye, [many]); assert.equal(s.mesh.count, 0); many.visible = false; s.update(true, eye, [many]); assert.equal(s.mesh.count, 0);
});
