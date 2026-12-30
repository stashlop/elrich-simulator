import * as THREE from 'three';
import type { PropLibrary } from './props';
import type { Sight } from './Sight';

interface Thing { g: THREE.Group; glint: THREE.Sprite; x: number; z: number; seed: number }

/** What Elrich lost, lying in the street. Each piece catches the light now and then, so that people who look around find it. */
export class Things {
  readonly root = new THREE.Group(); private all = new Map<number, Thing>(); private shine: THREE.SpriteMaterial;
  constructor(private lib: PropLibrary) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64; for (const [w, h] of [[30, 2.6], [2.6, 30], [9, 9]]) { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(255,244,214,1)'); q.addColorStop(1, 'rgba(255,244,214,0)'); g.setTransform(w, 0, 0, h, 32, 32); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; this.shine = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  }
  add(i: number, kind: number, x: number, z: number) {
    if (this.all.has(i)) return; const g = new THREE.Group(), glint = new THREE.Sprite(this.shine); for (const p of this.lib.get('lost' + kind)) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(x, 0.025, z); g.rotation.y = (x * 7 + z * 3) % 6.28; glint.position.set(x, 0.17, z); this.root.add(g, glint); this.all.set(i, { g, glint, x, z, seed: (x * 1.7 + z) % 3 });
  }
  /** Somebody has picked it up. */
  take(i: number) { const t = this.all.get(i); if (!t) return; this.all.delete(i); t.g.removeFromParent(); t.glint.removeFromParent(); }
  update(now: number, cam: THREE.Vector3, sight: Sight) {
    for (const t of this.all.values()) { const d = Math.hypot(t.x - cam.x, t.z - cam.z), on = d < 45 && sight.spot(t.x, t.z, 0.4, 0, 0.5), k = Math.max(0, Math.sin((now + t.seed) * 2.1)) ** 6; t.g.visible = on; t.glint.visible = on && k > 0.02; t.glint.scale.setScalar(k * Math.min(0.75, 0.2 + d * 0.028)); }
  }
  dispose() { this.root.removeFromParent(); this.shine.map!.dispose(); this.shine.dispose(); }
}
