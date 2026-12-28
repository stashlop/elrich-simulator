import * as THREE from 'three';
import { AIR, air } from './air';
import { FAR_BACK, SEA_Y } from './land';

const COAST = 'float coastX(float z){return 1410.+40.*sin(z*.004)+18.*sin(z*.013+1.);}';
/** Sharp-crested waves: each one drags the next smaller one along with it, which is what makes water look like water. */
const WAVE = /* glsl */`
float swell(vec2 p,int n){float f=.045,a=1.,s=0.,w=0.,t=uTime*.85,ang=2.5;for(int i=0;i<n;i++){vec2 d=vec2(cos(ang),sin(ang));float x=dot(d,p)*f+t,v=exp(sin(x)-1.);p-=d*v*cos(x)*a*(.42/f)*.36;s+=v*a;w+=a;a*=.8;f*=1.22;t*=1.09;ang+=1.9+float(i)*.37;}return s/w;}`;

export class Sea {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    const R = 120, S = 144, p: number[] = [], ix: number[] = []; for (let r = 0; r <= R; r++) for (let s = 0; s < S; s++) { const d = r ? 2 * Math.pow(2900, (r - 1) / (R - 1)) : 0, a = s / S * Math.PI * 2; p.push(Math.cos(a) * d, 0, Math.sin(a) * d); } for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) { const a = r * S + s, b = r * S + (s + 1) % S; ix.push(a, b, a + S, b, b + S, a + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: air, side: THREE.DoubleSide, ...FAR_BACK,
      vertexShader: `varying vec3 vW;varying float vH;uniform float uTime;${COAST}${WAVE}void main(){vec3 w=vec3(position.x+cameraPosition.x,${SEA_Y.toFixed(2)},position.z+cameraPosition.z);w.x=max(w.x,1300.);float d=length(position.xz),off=smoothstep(-6.,150.,w.x-coastX(w.z));vH=swell(w.xz,12);w.y+=(vH-.42)*mix(.35,5.2,off)*(1.-smoothstep(700.,2600.,d));vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec3 vW;varying float vH;${AIR}${COAST}${WAVE}
        void main(){float shore=vW.x-coastX(vW.z);if(shore<-14.)discard;vec3 v=cameraPosition-vW;float d=length(v);v/=d;float off=smoothstep(-6.,150.,shore),e=max(.12,d*.004);int k=d<160.?26:d<700.?18:12;float h=swell(vW.xz,k),hx=swell(vW.xz+vec2(e,0.),k),hz=swell(vW.xz+vec2(0.,e),k),A=mix(.8,5.6,off)/(1.+d*.0009);
          vec3 n=normalize(vec3((h-hx)*A/e,1.,(h-hz)*A/e));if(dot(n,v)<.02)n=normalize(n+v*(.02-dot(n,v)));vec3 r=reflect(-v,n);r.y=abs(r.y);float F=.02+.98*pow(1.-max(dot(n,v),0.),5.);
          float depth=max(shore,0.)*.045;vec3 deep=mix(vec3(.105,.1,.06),vec3(.006,.035,.045),smoothstep(0.,7.,depth)),sky=skyAt(normalize(vec3(r.x,max(r.y,.02),r.z)));
          vec3 body=deep*(uAmb*1.5+uSunCol*.32*max(uSun.y,.12))+vec3(.02,.16,.13)*uSunCol*pow(clamp(h*1.15,0.,1.),3.)*pow(max(dot(-v,uSun)*.5+.5,0.),4.)*.22*off;
          float gl=pow(max(dot(r,uSun),0.),mix(520.,90.,smoothstep(60.,1800.,d)));vec3 c=mix(body,sky,F)+min(uSunCol,vec3(2.2))*gl*mix(2.6,1.3,smoothstep(60.,1800.,d))*smoothstep(-.02,.06,uSun.y);
          float fr=vnoise(vec3(vW.xz*.9,uTime*.3))*.6+vnoise(vec3(vW.xz*3.7,uTime*.5))*.4,crest=smoothstep(.6,.82,h+.3*(fr-.5))*off*(1.-smoothstep(300.,1500.,d)),run=sin(shore*.16-uTime*.55+vnoise(vec3(vW.z*.03,0.,uTime*.05))*6.),surf=smoothstep(60.,0.,shore)*smoothstep(.35,.95,run)*smoothstep(.36,.62,fr)+smoothstep(7.,-3.,shore+2.*sin(uTime*.5+vW.z*.05))*smoothstep(.3,.5,fr);
          float foam=clamp(crest*.75+surf*.6,0.,.85);c=mix(c,(uSunCol*max(uSun.y,.18)*.55+uAmb*.8)*.9,foam);gl_FragColor=vec4(haze(c,vW),1.);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.userData.own = true; this.mesh.visible = false;
  }
  /** Down in the streets the sea is behind houses until the very end of the road. */
  update(c: THREE.Vector3) { this.mesh.visible = c.x > 1180 || c.y > 9; }
}
