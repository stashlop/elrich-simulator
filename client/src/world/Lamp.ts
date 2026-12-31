import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World } from '../../../shared/world';
import type { Engine } from '../game/Engine';
import type { Sight } from './Sight';
import { air, AIR } from './air';
import { diya, SPOTS } from './temple';

const P = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), N = SPOTS.length;
/** Survive till dawn: the oil lamps at the temple that everybody has to reach this hour. They are out as soon as somebody rings the bell. */
export class Lamp {
  readonly root = new THREE.Group(); private flames: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private spot = new Float32Array(N * 4); private halo: THREE.Sprite; private bowls: THREE.InstancedMesh; private u = { ...air, uK: { value: 0 }, uFlick: { value: 1 } }; private k = 0; /** The temple, or -1. */ id = -1; x = 0; z = 0; private fx = 1; private fz = 0;
  constructor() {
    // every flame is one upright picture that turns to the camera: a drop of fire that leans and shivers in the wind, blue at the wick, and the glow around it
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(this.spot, 4)); g.instanceCount = N;
    this.flames = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 iP;varying vec2 vU;varying float vS;void main(){vec3 c=cameraPosition-iP.xyz;vec3 r=normalize(vec3(c.z,0.,-c.x)),f=normalize(vec3(c.x,0.,c.z));vU=position.xy*.26;vS=iP.w;vec3 w=iP.xyz+r*vU.x+vec3(0.,vU.y+.05,0.)+f*.03;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: `varying vec2 vU;varying float vS;uniform float uK,uFlick;${AIR}
      void main(){float t=uTime*1.3+vS*17.,h=.135*(.9+.16*vnoise(vec3(t*2.3,vS*9.,0.)))*max(uK,.02);vec2 q=vec2(vU.x,vU.y+.05)/h;float y=clamp(q.y,0.,1.);
        q.x+=((vnoise(vec3(t*1.9,y*1.5-t*2.,vS*5.))-.5)*.5+(vnoise(vec3(t*4.,y*3.6-t*6.,vS*7.))-.5)*.2)*y*y;
        float w=.5*sqrt(y)*pow(1.-y,.95)*1.02+.001,d=abs(q.x)/w,in_=step(0.,q.y)*step(q.y,1.),a=smoothstep(1.,.45,d)*in_*smoothstep(1.,.82,y),core=smoothstep(.85,.1,d)*smoothstep(.1,.36,y)*smoothstep(1.02,.5,y);
        vec3 c=mix(vec3(1.5,.36,.035),vec3(2.1,.86,.15),smoothstep(1.,.35,d)*smoothstep(1.05,.3,y));c=mix(c,vec3(3.1,2.05,.78),core);
        float wick=smoothstep(.2,.02,y+d*.08);c=mix(c,vec3(.1,.22,.85),wick*.75);a*=mix(1.,.55,wick);
        float r=length((vU+vec2(0.,.05-h*.42))/vec2(1.,1.15)),glow=pow(max(0.,1.-r/.24),2.6)*.42*uFlick*uK;
        vec3 o=c*a+vec3(1.,.42,.1)*glow;if(max(o.r,a)<.003)discard;gl_FragColor=vec4(o,a*.75);}` })); this.flames.frustumCulled = false; this.flames.renderOrder = 6; this.flames.userData.own = true;
    this.bowls = new THREE.InstancedMesh(mergeGeometries(diya())!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, emissive: '#ff8a30', emissiveIntensity: 0 }), N);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,190,104,.8)'); q.addColorStop(0.22, 'rgba(255,150,56,.3)'); q.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.root.add(this.bowls, this.flames, this.halo); this.root.visible = false;
  }
  /** Moves it to another temple, or puts it out. */
  set(w: World, id: number) {
    if (id === this.id) return; this.id = id; if (id < 0) return; const s = w.shrines[id], c = Math.cos(s.r), n = Math.sin(s.r), M = new THREE.Matrix4(); [this.x, this.z] = [s.x, s.z]; this.fx = c; this.fz = -n; const at = (x: number, z: number): [number, number] => [s.x + c * x + n * z, s.z - n * x + c * z];
    SPOTS.forEach(([a, y, b], i) => { /* the lips point to the front, nobody put them down quite straight */ const turn = s.r + Math.sin(i * 7.3) * 0.35, [x, z] = at(a, b); this.bowls.setMatrixAt(i, M.makeRotationAxis(UP, turn).setPosition(x, y, z)); this.spot.set([x + Math.cos(turn) * 0.066, y + 0.05, z - Math.sin(turn) * 0.066, (i * 0.618) % 1], i * 4); });
    this.bowls.instanceMatrix.needsUpdate = true; this.bowls.computeBoundingSphere(); this.flames.geometry.attributes.iP.needsUpdate = true; const [x, z] = at(0.95, 0); this.halo.position.set(x, 1.45, z);
  }
  /** How brightly they light the temple. */ private flick = 1;
  update(now: number, dt: number, cam: THREE.Vector3, sight: Sight) {
    this.k += ((this.id < 0 ? 0 : 1) - this.k) * Math.min(1, dt * (this.id < 0 ? 3 : 1.2)); const d = Math.hypot(this.x - cam.x, this.z - cam.z), on = this.k > 0.02 && d < 170 && sight.spot(this.x, this.z, 2.2, 0, 3); this.root.visible = on; if (!on) return;
    this.u.uFlick.value = this.flick = 0.88 + 0.08 * Math.sin(now * 11.3) * Math.sin(now * 7.1) + 0.05 * Math.sin(now * 23.7); this.u.uK.value = this.k; (this.bowls.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.05 * this.k * this.flick;
    /* from far away it is a warm spot in the dark, close by the flames are enough */ this.halo.scale.setScalar((1.7 + Math.min(4.5, d * 0.035)) * this.flick * this.k); this.halo.material.opacity = 0.18 + 0.82 * Math.min(1, Math.max(0, (d - 3) / 12));
  }
  /** Lights up the temple and the road in front of it with one of the engine's lamps. */
  shine(e: Engine, i: number, cam: THREE.Vector3) { if (this.k < 0.05 || Math.hypot(this.x - cam.x, this.z - cam.z) > 60) return false; e.torch(i, P.set(this.x + this.fx * 2.7, 2.6, this.z + this.fz * 2.7), D.set(-this.fx * 0.72, -0.69, -this.fz * 0.72).normalize(), 0.26 * this.k * this.flick, false); return true; }
  dispose() { this.root.removeFromParent(); this.flames.geometry.dispose(); this.flames.material.dispose(); this.halo.material.map!.dispose(); this.halo.material.dispose(); this.bowls.geometry.dispose(); (this.bowls.material as THREE.Material).dispose(); }
}
