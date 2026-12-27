import * as THREE from 'three';
import { makeAnimal } from './animal';
import { ANIM } from '../../../shared/constants';
import type { Ambient, Npc } from '../../../shared/ambient';
import type { Look } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { Rng } from '../../../shared/rng';
import type { Sight } from '../world/Sight';
import { Avatar } from './Avatar';
import { FACES, npcLook, ROLE_LOOK } from './looks';

/** Shows the nearest pedestrians of the shared deterministic crowd, plus dogs, cats and one unbothered cow. */
export class Crowd {
  readonly root = new THREE.Group(); private live = new Map<number, Avatar>(); private order: { n: Npc; d: number }[] = []; private o = { x: 0, z: 0, yaw: 0 }; private tick = 0; private eyes = new THREE.Vector3(); max = 22; range = 62; night = false; elrichLook: Look = ROLE_LOOK.elrich; private highlight = -1; private hiUntil = 0; readonly tag: THREE.Sprite;
  private animals: { obj: THREE.Object3D; mix: THREE.AnimationMixer; x: number; z: number }[] = []; dog: { obj: THREE.Object3D; mix: THREE.AnimationMixer } | null = null;
  constructor(private a: Assets, private amb: Ambient) {
    const r = new Rng(44); const mk = (k: string, len: number, clip: RegExp) => { const m = makeAnimal(a, k, len, clip); if (!m) return null; m.mix.update(r.range(0, 3)); return { obj: m.obj as THREE.Object3D, mix: m.mix }; };
    for (let i = 0; i < 34; i++) { const l = amb.world.loops[r.int(0, amb.world.loops.length - 1)], cow = i % 9 === 0, cat = i % 5 === 1, m = mk(cow ? 'cow' : cat ? 'cat' : i % 2 ? 'dog_a' : 'dog_b', cow ? 2.1 : cat ? 0.55 : 0.95, /(^|\|)(Idle|Eating|Idle_2|Idle_2_HeadLow)$/); if (!m) continue; const x = r.range(l.x0 + 4, l.x1 - 4), z = r.pick([l.z0 - 0.7, l.z1 + 0.7]); m.obj.position.set(x, 0, z); m.obj.rotation.y = r.range(0, 6); m.obj.visible = false; this.root.add(m.obj); this.animals.push({ ...m, x, z }); }
    const d = mk('dog_a', 1.05, /(^|\|)Gallop$/); if (d) { d.obj.visible = false; this.root.add(d.obj); this.dog = d; }
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.font = '700 44px "Khand",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f5c518'; g.strokeStyle = '#14110c'; g.lineWidth = 8; g.strokeText('ELRICH?!', 128, 48); g.fillText('ELRICH?!', 128, 48); this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); this.tag.scale.set(1.5, 0.38, 1); this.tag.visible = false; this.root.add(this.tag);
  }
  private trial: Avatar[] = []; private trialFor = 0;
  /** One passer-by of every kind, drawn out of sight for the first pictures: their shaders and shapes are then ready before anyone turns a corner. */
  rehearse() { const seen = new Set<string>(); for (let i = 0; i < 90; i++) for (const f of [false, true]) { const l = npcLook(i, f), k = [f, l.saree, l.look.top, l.look.pattern].join(); if (seen.has(k)) continue; seen.add(k); const v = new Avatar(this.a, l.look, { female: f, lod: true, face: l.face, saree: l.saree }); v.root.position.set(0, -60, 0); this.root.add(v.root); this.trial.push(v); } this.trialFor = 6; }
  mistake(id: number, ms: number) { this.highlight = id; this.hiUntil = performance.now() + ms; }
  update(t: number, dt: number, x: number, z: number, sight: Sight) {
    if (this.trial.length && this.trialFor-- <= 0) for (const v of this.trial.splice(0)) v.dispose();
    if (this.tick++ % 12 === 0) { this.order = []; for (const n of this.amb.people(this.night)) { this.amb.npcAt(n, t, this.o); const d = Math.hypot(this.o.x - x, this.o.z - z); if (d < this.range) this.order.push({ n, d }); } this.order.sort((p, q) => p.d - q.d); this.order.length = Math.min(this.order.length, this.max); const keep = new Set(this.order.map(q => q.n.id)); for (const [id, av] of this.live) if (!keep.has(id)) { av.dispose(); this.live.delete(id); } }
    let made = 0; this.tag.visible = false;
    for (const { n, d } of this.order) {
      let av = this.live.get(n.id); if (!av) { if (made++ > 0) continue; const l = npcLook(n.look, n.female); av = n.twin && !n.female ? new Avatar(this.a, this.elrichLook, { lod: true, face: FACES[this.elrichLook.who] + 1 }) : new Avatar(this.a, l.look, { female: n.female, lod: true, face: l.face, saree: l.saree }); this.live.set(n.id, av); this.root.add(av.root); av.play(n.loop >= 0 ? (n.id % 3 ? ANIM.walk : 22) : { walk: ANIM.walk, idle: ANIM.idle, talk: ANIM.talk, folded: ANIM.folded, phone: ANIM.phone, vendor: n.id % 2 ? ANIM.idle : ANIM.talk }[n.pose], n.sp, 0); }
      this.amb.npcAt(n, t, this.o); const r = av.root; r.position.set(this.o.x, n.y, this.o.z); let dy = this.o.yaw - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.rotation.y += dy * Math.min(1, dt * 6); r.visible = sight.spot(this.o.x, this.o.z, 0.7, n.y, n.y + 2.1); if (!r.visible) continue; av.face.target = d < 5 ? this.eyes.set(x, n.y + 1.62, z) : null; if (d < 30 || (this.tick + n.id) % 2 === 0) av.update(d < 30 ? dt : dt * 2); av.detail(d < 16); const sh = d < 26; if (av.meshes[0]?.castShadow !== sh) av.meshes.forEach(m => { m.castShadow = sh; });
      if (n.id === this.highlight && performance.now() < this.hiUntil) { this.tag.visible = true; this.tag.position.set(this.o.x, 2.2 + n.y, this.o.z); }
    }
    for (const q of this.animals) { const v = Math.abs(q.x - x) < 55 && Math.abs(q.z - z) < 55 && sight.spot(q.x, q.z, 1.4, 0, 1.8); q.obj.visible = v; if (v) q.mix.update(dt); }
  }
  setDog(d: { x: number; z: number; yaw: number } | undefined, dt: number) { if (!this.dog) return; this.dog.obj.visible = !!d; if (d) { const o = this.dog.obj; if (o.position.distanceToSquared(new THREE.Vector3(d.x, 0, d.z)) > 25) o.position.set(d.x, 0, d.z); o.position.lerp(new THREE.Vector3(d.x, 0, d.z), Math.min(1, dt * 12)); o.rotation.y = d.yaw; this.dog.mix.update(dt * 1.2); } }
  clear() { for (const a of this.live.values()) a.dispose(); this.live.clear(); this.order = []; }
}
