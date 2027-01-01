import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { TimeOfDay } from '../../../shared/types';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
/** `uBlood` creeps in from the edges and runs down from the top. `uFear` pulls the colours apart, tears the picture and drains it.
 * Colour grade: tinted shadows and highlights, a soft film curve, vignette and fine grain, plus the red edge of danger. Never lifts the dark, so midnight hides the same things on every setting. */
export const Grade = { uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uV: { value: 0.32 }, uDanger: { value: 0 }, uFear: { value: 0 }, uBlood: { value: 0 }, uT: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uShadow: { value: new THREE.Color(1, 1, 1) }, uLight: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1.08 }, uGrain: { value: 0.02 }, /** Width and height of one dot, and how much edges are sharpened. */ uPx: { value: new THREE.Vector3(1, 1, 0) } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uV,uDanger,uFear,uBlood,uT,uSat,uGrain;uniform vec3 uTint,uShadow,uLight,uPx;varying vec2 vUv;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float gore(vec2 u){vec2 a=u*vec2(1.78,1.);float w=n(a*5.)*.5+n(a*13.)*.3+n(a*31.)*.2,k=uBlood*(1.+.05*sin(uT*5.)),e=min(min(u.x,1.-u.x)*1.5,min(u.y,1.-u.y)),m=smoothstep(.02,-.02,e+(w-.5)*.2-k*.17+.085); /* drips */ float c=a.x*26.,s=h(vec2(floor(c),7.)),l=k*k*.55*s*s*(.85+.15*sin(uT*.6+s*40.)),x=abs(fract(c)-.5+(n(vec2(floor(c),u.y*9.))-.5)*.3);return max(m,step(.25,k)*smoothstep(.3,.18,x*(1.+.6*smoothstep(.0,l+.001,1.-u.y)))*smoothstep(l,l-.012,1.-u.y));}
    void main(){vec2 q=vUv-.5,u=vUv;float row=floor(vUv.y*90.),tk=floor(uT*18.);u.x+=(h(vec2(row,tk))-.5)*.05*smoothstep(.55,1.,uFear)*step(.86,h(vec2(tk,row*.37)));vec2 o=q*(.004+dot(q,q)*.05)*uFear;vec4 c=texture2D(tDiffuse,u);if(uPx.z>0.){ /* brings out fine detail, and least where an edge is strong already, so that nothing gets a halo */ vec3 a=texture2D(tDiffuse,u+vec2(uPx.x,0.)).rgb,b=texture2D(tDiffuse,u-vec2(uPx.x,0.)).rgb,e=texture2D(tDiffuse,u+vec2(0.,uPx.y)).rgb,f=texture2D(tDiffuse,u-vec2(0.,uPx.y)).rgb,lo=min(c.rgb,min(min(a,b),min(e,f))),hi=max(c.rgb,max(max(a,b),max(e,f)));float w=-sqrt(clamp(min(lo.g,1.-hi.g)/max(hi.g,.004),0.,1.))*uPx.z;c.rgb=clamp((c.rgb+(a+b+e+f)*w)/(1.+4.*w),0.,1.);}if(uFear>.01){c.r=texture2D(tDiffuse,u+o).r;c.b=texture2D(tDiffuse,u-o).b;c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(.3,.59,.11))),uFear*.45);}float d=dot(q,q),l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat);c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.-2.*c.rgb),.22);c.rgb*=mix(uShadow,uLight,smoothstep(.08,.72,l))*uTint;
      c.rgb*=1.-(uV+uFear*.45)*smoothstep(.12,.62,d);float g=h(gl_FragCoord.xy+fract(uT)*vec2(311.,173.))-.5;c.rgb+=g*(uGrain+uFear*.07)*(.25+sqrt(max(l,0.)))*(1.-l*.6);c.rgb=mix(c.rgb,vec3(.62,.06,.03),uDanger*smoothstep(.1,.5,d)*(.32+.12*sin(uT*7.)));if(uBlood>.01){float b=gore(vUv),b2=gore(vUv+vec2(.0025,-.004));c.rgb=mix(c.rgb,mix(vec3(.2,.008,.006),vec3(.36,.02,.012),n(vUv*vec2(14.,8.)))+vec3(.22,.05,.04)*max(0.,b-b2),b*.93);}gl_FragColor=c;}` };
const LOOK: Record<TimeOfDay, [string, string, number, number]> = { night: ['#f2f8ff', '#fff6e8', 1.08, 0.022], monsoon: ['#eafaf6', '#f8fbf4', 0.92, 0.024] };
export function look(p: ShaderPass, t: TimeOfDay) { const [s, l, sat, g] = LOOK[t], u = p.uniforms; u.uShadow.value.set(s).convertLinearToSRGB(); u.uLight.value.set(l).convertLinearToSRGB(); u.uSat.value = sat; u.uGrain.value = g; }

/** Smears the picture along the way each point moved since the last frame, like a camera shutter that stays open for half of it. */
export class MotionBlur extends ShaderPass {
  private last = new THREE.Matrix4(); private at = new THREE.Vector3(); private ready = false;
  constructor(private cam: THREE.PerspectiveCamera, depth: THREE.Texture) {
    super({ uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uMove: { value: new THREE.Matrix4() }, uK: { value: 0 } }, vertexShader: VS, fragmentShader: `uniform sampler2D tDiffuse,tDepth;uniform mat4 uMove;uniform float uK;varying vec2 vUv;
      void main(){float z=texture2D(tDepth,vUv).r;vec4 c=texture2D(tDiffuse,vUv);if(z<.081){gl_FragColor=c;return;} /* the player's own hands move with the camera */
        vec4 p=uMove*vec4(vec3(vUv,z)*2.-1.,1.);if(p.w<=0.){gl_FragColor=c;return;}vec2 v=(vUv-(p.xy/p.w*.5+.5))*uK;float l=length(v);if(l<.0004){gl_FragColor=c;return;}v*=min(1.,.03/l);float n=1.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        for(int i=0;i<8;i++){vec2 u=vUv+v*((float(i)+.5+j)/8.-.5);float s=step(.081,textureLod(tDepth,u,0.).r);c+=textureLod(tDiffuse,u,0.)*s;n+=s;}gl_FragColor=c/n;}` }); this.uniforms.tDepth.value = depth;
  }
  /** Call before rendering. Cuts and teleports are not motion. */
  step(dt: number) {
    const c = this.cam, u = this.uniforms; c.updateMatrixWorld(); const vp = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), jump = this.at.distanceTo(c.position) > 14; u.uMove.value.copy(vp).invert().premultiply(this.last); /* worked out here, in double precision, so that a still camera gives a still picture */ u.uK.value = 0.5 * Math.min(1.5, 0.0167 / Math.max(0.004, dt)); this.enabled = this.ready && !jump; this.last.copy(vp); this.at.copy(c.position); this.ready = true;
  }
}
