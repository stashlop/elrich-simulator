import * as THREE from 'three';
import { makeAnimal } from '../characters/animal';
import { BUS_STAND } from '../../../shared/world';
import type { Assets } from '../assets/Assets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Sight } from './Sight';

interface Dog { obj: THREE.Group; mix: THREE.AnimationMixer; idle: THREE.AnimationAction; bark: THREE.AnimationAction; every: number; shift: number; on: boolean; rate: number }

/** Street dogs who own the empty bus stand after dark. They turn towards whoever is closest and bark in bursts. */
export class StandDogs {
  readonly root = new THREE.Group(); private dogs: Dog[] = [];
  constructor(a: Assets, private audio: AudioEngine) {
    const at: [string, number, number, number, number, number, number][] = [['dog_a', -3.9, 3.3, 7.3, 0, 0.92, 0], ['dog_b', 5.4, 3.1, 8.9, 3.1, 1.12, 2], ['dog_a', 1.7, 5.6, 11.3, 5.6, 0.8, 1]];
    for (const [k, x, z, every, shift, rate, coat] of at) {
      const m = makeAnimal(a, k, 0.98, /(^|\|)Idle$/, coat); if (!m) continue; const { obj: w, mix, idle } = m, bark = m.find(/(^|\|)Attack$/); w.position.set(BUS_STAND.x + x, 0, BUS_STAND.z + z); bark.play().setEffectiveWeight(0); bark.timeScale = 1.5; mix.update(shift); this.root.add(w); this.dogs.push({ obj: w, mix, idle, bark, every, shift, on: false, rate });
    }
  }
  update(t: number, dt: number, x: number, z: number, sight: Sight) {
    const d = Math.hypot(x - BUS_STAND.x, z - BUS_STAND.z); this.root.visible = d < 75; if (!this.root.visible) return;
    for (const q of this.dogs) {
      const p = q.obj.position, near = Math.hypot(x - p.x, z - p.z) < 22, u = (t + q.shift) % q.every, on = u < 1.7; if (on && !q.on) this.audio.play('dog', { at: { x: p.x, y: 0.5, z: p.z }, ref: 7, gain: near ? 0.9 : 0.6, rate: q.rate }); if (on && !q.on && Math.hypot(x - p.x, z - p.z) < 9) setTimeout(() => this.audio.play('growl' + (q.every * 10 | 0) % 3, { at: { x: p.x, y: 0.5, z: p.z }, ref: 4, gain: 0.6, rate: q.rate }), 1900); q.on = on; q.obj.visible = sight.spot(p.x, p.z, 0.8, 0, 1.2); if (!q.obj.visible) continue;
      const want = near ? Math.atan2(x - p.x, z - p.z) : Math.atan2(BUS_STAND.x - p.x, BUS_STAND.z + 1.6 - p.z), r = q.obj.rotation; r.y += Math.atan2(Math.sin(want - r.y), Math.cos(want - r.y)) * Math.min(1, dt * 3); const w = q.bark.getEffectiveWeight(), n = w + ((on ? 1 : 0) - w) * Math.min(1, dt * 12); q.bark.setEffectiveWeight(n); q.idle.setEffectiveWeight(1 - n); q.mix.update(dt);
    }
  }
}
