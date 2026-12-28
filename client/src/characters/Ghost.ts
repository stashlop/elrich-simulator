import * as THREE from 'three';
import type { Assets } from '../assets/Assets';
import { Avatar } from './Avatar';
import { FACES, ROLE_LOOK } from './looks';

const Q = new THREE.Quaternion(), E = new THREE.Euler();
let mats: { skin: THREE.Material; pit: THREE.Material; glow: THREE.Material } | null = null; const pale = new WeakMap<THREE.Material, THREE.Material>();
function paint() { return mats ??= { skin: new THREE.MeshLambertMaterial({ color: '#08080a' }), pit: new THREE.MeshBasicMaterial({ color: '#000000' }), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3, 2.7) }) }; }
/** The same face, long dead: grey, the eyes sunk into black hollows, dark veins, and a jaw that hangs far too low. */
const DROP = 'float jaw=(1.-smoothstep(1.612,1.627,rest.y))*smoothstep(1.52,1.575,rest.y)*smoothstep(-.01,.05,rest.z); transformed.y-=.05*jaw; transformed.z-=.012*jaw;';
const ROT = `{ vec3 s=vS; float n=sin(s.x*310.+sin(s.y*170.)*3.)*sin(s.y*260.+sin(s.x*210.)*3.), g=dot(diffuseColor.rgb,vec3(.3,.59,.11)); vec3 c=mix(vec3(g),vec3(.62,.72,.74)*g,.8)*.42;
vec2 e=vec2(abs(s.x)-.0325,s.y-1.6955); float hole=1.-smoothstep(.55,1.5,length(e/vec2(.021,.0185))+n*.05), low=1.-smoothstep(.2,1.,length((e+vec2(.004,.022))/vec2(.02,.03)));
float m=1.-smoothstep(.8,1.12,length(vec2(s.x/.024,(s.y-1.6105)/.0165))+n*.04), rim=1.-smoothstep(1.,2.1,length(vec2(s.x/.026,(s.y-1.61)/.021)));
float vein=smoothstep(.93,1.,1.-abs(sin(s.x*95.+sin(s.y*60.)*2.2+sin(s.y*23.)*3.)))*smoothstep(.035,.07,length(vec2(s.x,s.y-1.66))); float f=step(.02,s.z);
c*=1.-.6*low*f; c*=1.-.5*rim*f; c=mix(c,vec3(.02,.025,.035),vein*.4); c=mix(c,vec3(.0015),max(hole,m)*f); gone=max(max(hole,m)*f,1.-smoothstep(1.505,1.585,s.y)); diffuseColor.rgb=c*(.86+.14*n)*(1.-gone); }`;
function drain(m: THREE.Material) { let q = pale.get(m); if (!q) { const src = m as THREE.MeshStandardMaterial, c = src.clone(); c.color.set('#ffffff'); c.roughness = 0.8; c.onBeforeCompile = (s, r) => { src.onBeforeCompile(s, r); s.vertexShader = s.vertexShader.replace('vS=rest;', 'vS=rest;' + DROP); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + ROT).replace('#include <common>', '#include <common>\nfloat gone=0.;').replace('#include <opaque_fragment>', 'outgoingLight*=1.-gone; /* no shine inside the holes */\n#include <opaque_fragment>'); }; const key = 'dead' + src.customProgramCacheKey(); c.customProgramCacheKey = () => key; pale.set(m, q = c); } return q; }

/** The anomaly: somebody who has seen Elrich once and got him wrong. Too tall, arms too long, his face with nothing behind the eyes. */
export class Ghost extends Avatar {
  private t = 0; private tilt = 0; private want = 0; private next = 0; /** 0 still, 1 shaking with rage. */ rage = 0;
  constructor(a: Assets) {
    super(a, { ...ROLE_LOOK.elrich, bag: false, beard: 0 }, { face: FACES[1] }); const P = paint(), b = this.brow;
    for (const m of this.meshes) { if (m.name === 'Head') m.material = drain(m.material as THREE.Material); else if (/^(Eyes|Lids|Brows)$/.test(m.name)) m.visible = false; else m.material = P.skin; } this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) m.material = P.skin; }); this.detail(false);
    const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz).translate(b.x + x, b.y + y, b.z + z);
    this.attach('Head', [...[-1, 1].flatMap(s => [{ geometry: ball(s * 0.0325, 0, -0.012, 0.015, 0.014, 0.012), material: P.pit }, { geometry: ball(s * 0.0325, 0, 0.0005, 0.0017, 0.0017, 0.001), material: P.glow }])]);
    this.root.scale.set(1.02, 1.2, 1.02);
  }
  override detail(_on: boolean) { for (const m of this.meshes) if (/^(Eyes|Lids|Brows)$/.test(m.name)) m.visible = false; }
  override update(dt: number) {
    this.face.on = false; super.update(dt); this.t += dt; const S = (n: string, y: number) => { for (const s of ['_l', '_r']) this.bones.get(n + s)?.scale.set(1, y, 1); }; S('lowerarm', 1.32); S('upperarm', 1.12); this.bones.get('neck_01')?.scale.set(0.86, 1.25, 0.86);
    // the head hangs to one side and now and then snaps to the other
    if (this.t > this.next) { this.want = (Math.random() - 0.5) * 1.5; this.next = this.t + (Math.random() < 0.3 + this.rage * 0.4 ? 0.07 : 0.8 + Math.random() * 1.6); } this.tilt += (this.want - this.tilt) * Math.min(1, dt * 26); const h = this.bones.get('Head'); if (h) { this.saved.push([h, h.quaternion.clone(), h.position.clone()]); const j = 0.05 + this.rage * 0.09; h.quaternion.multiply(Q.setFromEuler(E.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, this.tilt * 0.55 + (Math.random() - 0.5) * j))); }
  }
}
