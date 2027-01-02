import * as THREE from 'three';
import type { World } from '../../../shared/world';

/** How long and how wide the shadow under somebody is, in metres, written on whatever moves them. */
export type Sole = [length: number, width: number];
/** Marks a figure that wants a shadow under it. */
export const sole = (o: THREE.Object3D, length: number, width: number) => { o.userData.sole = [length, width] satisfies Sole; };

const MOST = 48, FAR = 42, M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** A soft, dark patch: full in the middle, nothing at the edge. */
function patch() {
  const N = 64, d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { const x = (i % N + 0.5) / N * 2 - 1, y = (Math.floor(i / N) + 0.5) / N * 2 - 1, k = Math.max(0, 1 - Math.hypot(x, y)); d[i * 4 + 3] = 255 * 0.68 * k * k * (3 - 2 * k); }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/**
 * Where the street lamps throw no shadows (on phones and at the two lowest settings), people and animals would seem to float. They get a soft shadow on the
 * ground instead, all of them in a single drawing step.
 */
export class Soles {
  readonly mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', map: patch(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), MOST);
  constructor(private world: World) { const m = this.mesh; m.count = 0; m.frustumCulled = false; m.renderOrder = 2; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  /** Puts one under everybody in these groups who can be seen. */
  update(on: boolean, eye: THREE.Vector3, groups: readonly THREE.Object3D[]) {
    const m = this.mesh; let n = 0; if (on) for (const g of groups) if (g.visible) for (const o of g.children) {
      const s = o.userData.sole as Sole | undefined; if (!s || !o.visible || n >= MOST) continue; const p = o.position; if ((p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 > FAR * FAR) continue;
      let y = 0; this.world.near(p.x, p.z, 0.18, b => { if (b.y1 <= p.y + 0.25 && b.y1 > y) y = b.y1; }); const up = Math.max(0, p.y - y); /* fainter and smaller the higher somebody jumps */ if (up > 1.5) continue; const k = 1 - up / 1.8;
      m.setMatrixAt(n++, M.compose(P.set(p.x, y + 0.04, p.z), Q.setFromAxisAngle(UP, o.rotation.y), S.set(s[1] * k, 1, s[0] * k)));
    }
    m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; }
  }
}
