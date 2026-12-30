import * as THREE from 'three';

const MAX = 90, A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3();
/** A bolt between the clouds and the roofs, somewhere in front of the player: a jagged ribbon with a few branches, drawn anew for every strike. */
export class Lightning {
  readonly mesh: THREE.Mesh; readonly light = { value: 0 }; private pos = new Float32Array(MAX * 12); private side = new Float32Array(MAX * 8); private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), ix: number[] = []; for (let i = 0; i < MAX; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(this.side, 2)); g.setIndex(ix); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uL: this.light }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec2 aS;varying vec2 s;void main(){s=aS;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 s;uniform float uL;void main(){float e=1.-abs(s.x);gl_FragColor=vec4(vec3(.5,.62,1.)*(pow(e,3.)*.5+smoothstep(.72,.95,e)*7.)*uL*s.y,1.);}' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.userData.own = true;
  }
  /** `near` is 0 to 1. The ribbon always faces the camera of this moment. */
  strike(cam: THREE.Camera, near: number) {
    cam.getWorldDirection(A); const yaw = Math.atan2(A.x, A.z) + (Math.random() - 0.5) * 0.9, d = 900 - 520 * near, x = cam.position.x + Math.sin(yaw) * d, z = cam.position.z + Math.cos(yaw) * d; this.n = 0; S.set(-Math.cos(yaw), 0, Math.sin(yaw)); this.branch(x, 430, z, 26, 0, 15 + near * 8, d / 260, 1, true); const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.aS.needsUpdate = true; g.setDrawRange(0, this.n * 6);
  }
  private branch(x: number, y: number, z: number, steps: number, lean: number, jag: number, wide: number, k: number, main: boolean) {
    A.set(x, y, z); for (let i = 0; i < steps && this.n < MAX; i++) { const o = (Math.random() - 0.5) * 2 * jag + lean * 9; B.copy(A).addScaledVector(S, o); B.y -= 430 / 26 * (main ? 1 : 0.6 + Math.random() * 0.5); const w = wide * (main ? 1 : 1 - i / steps) * 4, at = this.n * 4, f = k * (main ? 1 : 1 - i / steps); [[A, -1], [A, 1], [B, -1], [B, 1]].forEach(([p, s], q) => { const v = p as THREE.Vector3; this.pos.set([v.x + S.x * w * (s as number), v.y, v.z + S.z * w * (s as number)], (at + q) * 3); this.side.set([s as number, f], (at + q) * 2); }); this.n++; const nx = B.x, ny = B.y, nz = B.z; if (main && i > 3 && i < 20 && Math.random() < 0.24) this.branch(nx, ny, nz, 5 + Math.floor(Math.random() * 8), Math.random() < 0.5 ? -1 : 1, jag * 0.7, wide * 0.55, 0.5, false); A.set(nx, ny, nz); }
  }
}
