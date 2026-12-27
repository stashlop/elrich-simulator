import * as THREE from 'three';
import type { TimeOfDay } from '../../../shared/types';

/** Atmosphere shared by everything beyond the town: sky, hills, sea and clouds all look up the same scattered light. */
export const air = {
  uSun: { value: new THREE.Vector3(0.4, 0.2, 0.9) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: 0.0006 }, uSky: { value: null as THREE.Texture | null }, uSnow: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uDisc: { value: 1 }, uDustK: { value: 0 }, uDustC: { value: new THREE.Color() },
};
interface Day { elev?: number; sun: string; power: number; amb: string; haze: number; dust: number; gain: number; disc: number; flat?: [string, string] }
const DAY: Record<TimeOfDay, Day> = {
  evening: { elev: 0.1, sun: '#ff9a4e', power: 3.4, amb: '#8f8698', haze: 0.0008, dust: 1.9, gain: 12, disc: 1 },
  afternoon: { sun: '#fff0d8', power: 3.6, amb: '#93a9c4', haze: 0.0006, dust: 1.9, gain: 11, disc: 1 },
  night: { sun: '#8fa9e0', power: 0.1, amb: '#0a0e18', haze: 0.0011, dust: 1, gain: 0, disc: 0, flat: ['#05070c', '#020308'] },
  monsoon: { sun: '#cfd8df', power: 0.7, amb: '#77828a', haze: 0.0028, dust: 1, gain: 0, disc: 0, flat: ['#8f9a9f', '#7d888e'] },
};

/** Looks up the sky in a direction. Rows are packed towards the horizon, where the colours change fastest. */
export const AIR = /* glsl */`
uniform sampler2D uSky;uniform vec3 uSun,uSunCol,uAmb;uniform float uHaze,uTime,uNight,uSnow;
vec3 skyAt(vec3 d){float v=.5+.5*sign(d.y)*sqrt(abs(d.y));return textureLod(uSky,vec2(atan(d.z,d.x)*.15915494+.5,clamp(v,.004,.996)),0.).rgb;}
vec3 haze(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);d/=l;float up=max(0.,(w.y+cameraPosition.y)*.5);float k=1.-exp(-l*uHaze*exp(-up/420.));return mix(c,skyAt(normalize(vec3(d.x,max(d.y,.012),d.z))),k);}
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+1.),f.x),f.y),f.z);}
float fbm3(vec3 p){return vnoise(p)*.5+vnoise(p*2.03)*.25+vnoise(p*4.1)*.125+vnoise(p*8.3)*.0625;}`;

/** Single scattering along the view ray: Rayleigh for the blue, Mie for dust and sea haze, both dimmed by the air the sunlight crossed. */
const SCATTER = /* glsl */`
precision highp float;varying vec2 vUv;uniform vec3 uS,uF0,uF1;uniform float uDust,uGain,uFlat;const float R=6371.,A=6471.;
float hit(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
void main(){float az=(vUv.x-.5)*6.2831853,s=vUv.y*2.-1.,y=sign(s)*s*s,h=sqrt(max(0.,1.-y*y));vec3 d=normalize(vec3(cos(az)*h,max(y,.004),sin(az)*h));
  if(uFlat>.5){gl_FragColor=vec4(mix(uF0,uF1,smoothstep(0.,.5,y)),1.);return;}
  vec3 o=vec3(0.,R+.03,0.),br=vec3(5.8e-3,13.5e-3,33.1e-3),oz=vec3(.65e-3,1.88e-3,.085e-3);float bm=4e-3*uDust,L=hit(o,d,A),mu=dot(d,uS),g=.7,pr=.0597*(1.+mu*mu),pm=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  vec3 sr=vec3(0.),sm=vec3(0.);float or=0.,om=0.,prev=0.;
  for(int i=0;i<32;i++){float t=L*pow((float(i)+1.)/32.,2.),dt=t-prev;vec3 p=o+d*(prev+dt*.5);prev=t;float hh=length(p)-R,r=exp(-hh/8.)*dt,m=exp(-hh/1.2)*dt;or+=r;om+=m;
    float l=hit(p,uS,A),lr=0.,lm=0.;for(int j=0;j<8;j++){float q=l*(float(j)+.5)/8.,k=max(0.,length(p+uS*q)-R);lr+=exp(-k/8.);lm+=exp(-k/1.2);}lr*=l/8.;lm*=l/8.;
    vec3 T=exp(-(br+oz)*(or+lr)-bm*1.1*(om+lm));sr+=T*r;sm+=T*m;}
  vec3 c=(sr*br*pr+sm*bm*pm)*uGain;c+=vec3(.012,.014,.02);float lm=max(c.r,max(c.g,c.b));c*=lm>.9?(.9+(1.-exp(-(lm-.9)*.7))*1.5)/lm:1.;if(y<0.)c*=mix(1.,.55,smoothstep(0.,-.3,y));gl_FragColor=vec4(c,1.);}`;

export class Air {
  readonly dome: THREE.Mesh; private rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }); private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor() {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uS: { value: new THREE.Vector3() }, uF0: { value: new THREE.Color() }, uF1: { value: new THREE.Color() }, uDust: { value: 1 }, uGain: { value: 1 }, uFlat: { value: 0 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SCATTER, depthTest: false, depthWrite: false })); this.quad.frustumCulled = false; air.uSky.value = this.rt.texture;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: air, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader: `${AIR}\nuniform float uDisc,uDustK;uniform vec3 uDustC;varying vec3 vD;void main(){vec3 d=normalize(vD),c=skyAt(d);float m=dot(d,uSun);if(uDisc>0.&&d.y>-.01)c+=uSunCol*uDisc*(smoothstep(.99985,.99994,m)*3.2+pow(max(m,0.),900.)*.22);c=mix(c,uDustC*(1.+.35*pow(max(m,0.),5.)),uDustK*exp(-max(d.y,0.)*5.5-max(cameraPosition.y-10.,0.)/70.));gl_FragColor=vec4(c,1.);}` })); this.dome.frustumCulled = false; this.dome.renderOrder = 4; this.dome.visible = false;
  }
  /** Works out the whole sky once for this time of day. Returns the average colour of the horizon away from the sun, for the street fog. */
  set(r: THREE.WebGLRenderer, t: TimeOfDay, sun: THREE.Vector3): THREE.Color {
    const k = DAY[t], u = this.quad.material.uniforms, s = air.uSun.value.copy(sun); if (k.elev !== undefined) { const h = Math.hypot(s.x, s.z), c = Math.cos(k.elev); s.set(s.x / h * c, Math.sin(k.elev), s.z / h * c); }
    u.uS.value.copy(s); u.uDust.value = k.dust; u.uGain.value = k.gain; u.uFlat.value = k.flat ? 1 : 0; if (k.flat) { u.uF0.value.set(k.flat[0]); u.uF1.value.set(k.flat[1]); }
    air.uSunCol.value.set(k.sun).multiplyScalar(k.power); air.uAmb.value.set(k.amb); air.uHaze.value = k.haze; air.uNight.value = t === 'night' ? 1 : 0; air.uDisc.value = k.disc; this.dome.visible = !k.flat;
    const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.quad, this.flat); r.setRenderTarget(old); const px = new Uint16Array(512 * 4), out = new THREE.Color(0, 0, 0); r.readRenderTargetPixels(this.rt, 0, 144, 512, 1, px); const F = THREE.DataUtils.fromHalfFloat; let n = 0; for (let i = 0; i < 512; i += 4) { const a = (i / 512 - 0.5) * Math.PI * 2; if (Math.cos(a) * s.x + Math.sin(a) * s.z > 0.5) continue; out.r += F(px[i * 4]); out.g += F(px[i * 4 + 1]); out.b += F(px[i * 4 + 2]); n++; } return out.multiplyScalar(1 / Math.max(1, n));
  }
}

// Street fog glows towards the sun, as real haze does. Only lit materials know where the sun is.
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `vec3 fogC=fogColor;
  #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
    float sunward=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.);fogC+=directionalLights[0].color*.07*pow(sunward,5.);
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );`);
