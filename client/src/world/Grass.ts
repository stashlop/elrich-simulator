import * as THREE from 'three';
import type { Ground, World } from '../../../shared/world';
import { mirror } from './water';

const STEP = 0.52, CAP = 14000, HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const hash = (a: number, b: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Tufts of grass that only exist around the player, always in the same places, and sway a little. */
export class Grass {
  readonly mesh: THREE.InstancedMesh; radius = 22; private at = { x: 1e9, z: 1e9, r: 0 }; private green: Ground[]; private wet: Ground[]; private open = new Map<number, boolean>(); private uR = { value: 22 };
  constructor(private world: World) {
    this.green = world.grounds.filter(q => q.kind === 'park' || q.kind === 'marsh'); this.wet = world.grounds.filter(q => q.kind === 'water');
    const p: number[] = [], c: number[] = [], n: number[] = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + (i % 3) * 0.055, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.17 + (i * 37 % 11) * 0.016, w = 0.017, b = a + 0.9, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07, dx = Math.cos(b) * w, dz = Math.sin(b) * w; p.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lx, h, z + lz); for (const k of [0.38, 0.38, 1]) c.push(k, k, k); for (let j = 0; j < 3; j++) n.push(0, 1, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uTime = mirror.t; s.uniforms.uR = this.uR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uR;').replace('#include <begin_vertex>', `vec3 transformed=position;vec3 gp=instanceMatrix[3].xyz;float gd=length(gp.xz-cameraPosition.xz);transformed*=1.-smoothstep(uR*.62,uR*.98,gd);
      float sw=position.y*position.y*3.2;transformed.x+=sin(uTime*1.7+gp.x*.6+gp.z*.4)*sw*.35;transformed.z+=cos(uTime*1.3+gp.z*.7)*sw*.25;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);'); };
    this.mesh = new THREE.InstancedMesh(g, m, CAP); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.setMatrixAt(0, HIDE);
  }
  private grows(i: number, j: number, x: number, z: number): boolean {
    const k = (i + 8192) * 16384 + (j + 8192); let v = this.open.get(k); if (v !== undefined) return v; const inside = (q: Ground, m: number) => x > q.x0 + m && x < q.x1 - m && z > q.z0 + m && z < q.z1 - m;
    v = this.green.some(q => inside(q, 0.1)) && !this.wet.some(q => inside(q, -0.5)); if (v) this.world.near(x, z, 0.16, b => { if (b.y0 < 0.4) v = false; }); if (this.open.size > 60000) this.open.clear(); this.open.set(k, v); return v;
  }
  update(x: number, z: number) {
    this.mesh.visible = this.radius > 0 && this.mesh.count > 0; if (!this.radius || Math.hypot(x - this.at.x, z - this.at.z) < 2 && this.at.r === this.radius) return; this.at = { x, z, r: this.radius }; this.uR.value = this.radius;
    const R = this.radius + 1, M = this.mesh.instanceMatrix.array as Float32Array, C = this.mesh.instanceColor!.array as Float32Array; let n = 0; if (this.green.some(q => x > q.x0 - R && x < q.x1 + R && z > q.z0 - R && z < q.z1 + R)) for (let i = Math.floor((x - R) / STEP); i * STEP < x + R; i++) for (let j = Math.floor((z - R) / STEP); j * STEP < z + R && n < CAP; j++) {
      const a = hash(i, j), px = (i + a) * STEP, pz = (j + hash(j, i + 77)) * STEP; if ((px - x) ** 2 + (pz - z) ** 2 > R * R || a < 0.12 || !this.grows(i, j, px, pz)) continue; const b = hash(i + 31, j - 9), s = 0.7 + b * 0.95, t = a * 40, cs = Math.cos(t) * s, sn = Math.sin(t) * s, o = n * 16; M.set([cs, 0, -sn, 0, 0, s, 0, 0, sn, 0, cs, 0, px, 0.015, pz, 1], o); C.set([0.1 + b * 0.13, 0.17 + a * 0.12, 0.045], n * 3); n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0; const im = this.mesh.instanceMatrix, ic = this.mesh.instanceColor!; im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; ic.clearUpdateRanges(); ic.addUpdateRange(0, n * 3); ic.needsUpdate = true;
  }
}
