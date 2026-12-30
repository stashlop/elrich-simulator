import * as THREE from 'three';
import { OPEN } from './ground';

/** What lights the rain: up to three lamps (place and strength) and the player's own torch. */
const LIGHT = /* glsl */`${OPEN}uniform vec4 uLamp[3];uniform vec3 uFrom,uTo;uniform float uTorch,uSky;
float shine(vec3 w){float k=uSky;for(int i=0;i<3;i++){vec3 d=uLamp[i].xyz-w;float r=length(d.xz)/(1.+max(d.y,0.)*.75);k+=uLamp[i].w*step(0.,d.y)*smoothstep(1.,.15,r);}vec3 l=w-uFrom;float q=max(length(l),.4);return k+uTorch*smoothstep(.87,.985,dot(l/q,uTo))*min(1.6,5./q);}`;
/** The box of air around the eye that is filled with rain. Drops keep their place in the world while the player runs through them. */
const BOX = 40, wrapped = `vec2 c=mod(position.xz-uEye.xz+${BOX / 2}.,${BOX}.)-${BOX / 2}.+uEye.xz;`;

/** Monsoon rain: streaks that show where light falls on them, and small crowns where they hit the ground. Two draw calls. */
export class Rain {
  readonly root = new THREE.Group(); private u = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uLamp: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -9, 0, 0)) }, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3(0, 0, 1) }, uTorch: { value: 0 }, uSky: { value: 0.16 }, uPx: { value: 600 } }; private crowns: THREE.Points;
  constructor() {
    const n = 2800, p = new Float32Array(n * 6), e = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = Math.random() * BOX, y = Math.random() * 18, z = Math.random() * BOX, s = Math.random(); p.set([x, y, z, x, y, z], i * 6); e.set([0, s, 1, s], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 2));
    const streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.8,.85,.88,a);}',
      vertexShader: `attribute vec2 e;uniform float uT;uniform vec3 uEye;varying float a;${LIGHT}
        void main(){${wrapped}float gust=sin(uT*.37)*.6+sin(uT*.91+2.)*.4,v=15.+e.y*6.,y=mod(position.y-uT*v,18.),l=(.42+.4*e.y)*e.x;vec3 w=vec3(c.x,y+l,c.y)+vec3(.05+.07*gust,0.,.03)*(y+l-1.6);float d=distance(w,uEye);a=(1.-e.x)*open(w)*min(.62,shine(w)*.55)*smoothstep(.5,2.2,d)*smoothstep(${BOX / 2}.,${BOX / 2 - 7}.,d);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}` }));
    const m = 520, q = new Float32Array(m * 3); for (let i = 0; i < m; i++) q.set([Math.random() * BOX, Math.random(), Math.random() * BOX], i * 3); const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(q, 3));
    this.crowns = new THREE.Points(h, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fragmentShader: 'varying float a,k;void main(){vec2 p=gl_PointCoord*2.-1.;p.y=(p.y-.45)*2.3;float r=length(p),ring=smoothstep(.22,.0,abs(r-.25-.6*k)),drop=smoothstep(.2,.0,length((gl_PointCoord-vec2(.5,.62-.45*k*(1.-k)*2.))*vec2(2.,1.2)));float s=max(ring*.8,drop*(1.-k));if(s<.02)discard;gl_FragColor=vec4(.8,.85,.88,s*a);}',
      vertexShader: `uniform float uT,uPx;uniform vec3 uEye;varying float a,k;${LIGHT}
        void main(){float t=uT*(2.2+position.y)+position.y*17.,n=floor(t);k=fract(t);vec3 s=vec3(position.x+fract(sin(n*12.9898+position.y*78.2)*43758.5)*${BOX}.,0.,position.z+fract(sin(n*39.3467+position.y*11.1)*24634.6)*${BOX}.);vec2 c=mod(s.xz-uEye.xz+${BOX / 2}.,${BOX}.)-${BOX / 2}.+uEye.xz;c=mix(uEye.xz,c,.75);vec3 w=vec3(c.x,.045,c.y);vec4 v=viewMatrix*vec4(w,1.);a=open(w)*min(.8,shine(w)*.7)*(1.-k)*smoothstep(15.,8.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=clamp(uPx*(.05+.06*k)/max(.3,-v.z),1.,40.);}` }));
    for (const o of [streaks, this.crowns]) { o.frustumCulled = false; o.renderOrder = 6; this.root.add(o); } this.root.visible = false;
  }
  /** `torch` and `lamps` as they stand this frame; `px` is the height of the picture in dots over its angle. */
  update(dt: number, camera: THREE.PerspectiveCamera, height: number, torch: THREE.SpotLight, lamps: THREE.SpotLight[], flash: number) {
    if (!this.root.visible) return; const u = this.u; u.uT.value = (u.uT.value + dt) % 3600; u.uEye.value.copy(camera.position); u.uPx.value = height / (2 * Math.tan(camera.fov * Math.PI / 360)); u.uSky.value = 0.16 + flash; u.uTorch.value = torch.visible ? Math.min(1.3, torch.intensity / 60) : 0; u.uFrom.value.copy(torch.position); u.uTo.value.copy(torch.target.position).sub(torch.position).normalize(); this.crowns.visible = camera.position.y < 9;
    for (let i = 0; i < 3; i++) { const l = lamps[i], v = u.uLamp.value[i]; if (l?.visible) v.set(l.position.x, l.position.y, l.position.z, l.intensity / 95 * 0.9); else v.w = 0; }
  }
}
