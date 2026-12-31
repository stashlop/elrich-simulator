import * as THREE from 'three';
import type { World } from '../../../shared/world';
import type { Engine } from '../game/Engine';
import type { Sight } from './Sight';

const P = new THREE.Vector3(), D = new THREE.Vector3();
/** Where the oil lamps stand on a temple, measured from its middle: on the step outside, and along the ledge above, where they can be seen over a wall. Nothing stands inside a temple. */
const SPOTS: [number, number, number][] = [...[-0.38, -0.23, -0.08, 0.08, 0.23, 0.38].map((z, i): [number, number, number] => [i % 2 ? 0.92 : 1, 0.1, z]), ...[-0.72, -0.43, -0.14, 0.14, 0.43, 0.72].map((z): [number, number, number] => [0.81, 1.69, z])];
/** Survive till dawn: two rows of oil lamps at the temple that everybody has to reach this hour. They are out as soon as somebody rings the bell. */
export class Lamp {
  readonly root = new THREE.Group(); private flames: THREE.Sprite[] = []; private halo: THREE.Sprite; private bowls: THREE.Mesh; private k = 0; /** The temple, or -1. */ id = -1; x = 0; z = 0; private fx = 1; private fz = 0;
  constructor() {
    const paint = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const flame = paint(64, 128, g => { for (const [w, h, y, a, b] of [[27, 58, 66, 'rgba(255,120,20,.55)', 'rgba(255,70,0,0)'], [17, 44, 76, 'rgba(255,196,84,1)', 'rgba(255,120,20,0)'], [9, 24, 92, 'rgba(255,250,226,1)', 'rgba(255,220,140,0)']] as const) { const q = g.createRadialGradient(0, 0.25, 0, 0, 0, 1); q.addColorStop(0, a); q.addColorStop(1, b); g.setTransform(w, 0, 0, h, 32, y); g.fillStyle = q; g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.35, -0.3, 1, 0.1, 0.8, 0.6); g.bezierCurveTo(0.6, 1.05, -0.6, 1.05, -0.8, 0.6); g.bezierCurveTo(-1, 0.1, -0.35, -0.3, 0, -1); g.fill(); } });
    const glow = paint(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,190,104,.8)'); q.addColorStop(0.22, 'rgba(255,150,56,.3)'); q.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
    const mat = (map: THREE.Texture, k: number) => new THREE.SpriteMaterial({ map, color: new THREE.Color(k, k, k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const f = mat(flame, 2.4), bowl = new THREE.CylinderGeometry(0.055, 0.03, 0.035, 10), all: THREE.BufferGeometry[] = []; for (let i = 0; i < SPOTS.length; i++) { const s = new THREE.Sprite(f); s.center.set(0.5, 0.16); this.flames.push(s); this.root.add(s); all.push(bowl); }
    this.bowls = new THREE.InstancedMesh(bowl, new THREE.MeshStandardMaterial({ color: '#8a4522', roughness: 0.8 }), all.length); this.halo = new THREE.Sprite(mat(glow, 1)); this.root.add(this.bowls, this.halo); this.root.visible = false;
  }
  /** Moves it to another temple, or puts it out. */
  set(w: World, id: number) {
    if (id === this.id) return; this.id = id; if (id < 0) return; const s = w.shrines[id], c = Math.cos(s.r), n = Math.sin(s.r), at = (x: number, z: number): [number, number] => [s.x + c * x + n * z, s.z - n * x + c * z], M = new THREE.Matrix4(); [this.x, this.z] = [s.x, s.z]; this.fx = c; this.fz = -n;
    this.flames.forEach((f, i) => { const [a, y, b] = SPOTS[i], [x, z] = at(a, b); f.position.set(x, y + 0.03, z); (this.bowls as THREE.InstancedMesh).setMatrixAt(i, M.makeTranslation(x, y + 0.0175, z)); }); (this.bowls as THREE.InstancedMesh).instanceMatrix.needsUpdate = true; (this.bowls as THREE.InstancedMesh).computeBoundingSphere(); const [x, z] = at(0.95, 0); this.halo.position.set(x, 1.25, z);
  }
  /** How brightly they light the temple. */ private flick = 1;
  update(now: number, dt: number, cam: THREE.Vector3, sight: Sight) {
    this.k += ((this.id < 0 ? 0 : 1) - this.k) * Math.min(1, dt * (this.id < 0 ? 3 : 1.2)); const d = Math.hypot(this.x - cam.x, this.z - cam.z), on = this.k > 0.02 && d < 170 && sight.spot(this.x, this.z, 2.2, 0, 3); this.root.visible = on; if (!on) return;
    this.flick = 0.88 + 0.08 * Math.sin(now * 11.3) * Math.sin(now * 7.1) + 0.05 * Math.sin(now * 23.7); this.flames.forEach((f, i) => { const q = 0.9 + 0.14 * Math.sin(now * (9 + i) + i * 2.1) * Math.sin(now * 5.3 + i); f.scale.set(0.12 * this.k, 0.25 * q * this.k, 1); }); /* from far away it is a warm spot in the dark */ this.halo.scale.setScalar((1.7 + Math.min(4.5, d * 0.035)) * this.flick * this.k);
  }
  /** Lights up the temple and the road in front of it with one of the engine's lamps. */
  shine(e: Engine, i: number, cam: THREE.Vector3) { if (this.k < 0.05 || Math.hypot(this.x - cam.x, this.z - cam.z) > 60) return false; e.torch(i, P.set(this.x + this.fx * 2.7, 2.6, this.z + this.fz * 2.7), D.set(-this.fx * 0.72, -0.69, -this.fz * 0.72).normalize(), 0.2 * this.k * this.flick, false); return true; }
  dispose() { this.root.removeFromParent(); const f = this.flames[0].material; f.map!.dispose(); f.dispose(); this.halo.material.map!.dispose(); this.halo.material.dispose(); this.bowls.geometry.dispose(); (this.bowls.material as THREE.Material).dispose(); }
}
