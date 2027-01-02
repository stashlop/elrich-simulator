import * as THREE from 'three';
import { grain, GRAIN } from '../world/grain';
import { coarse } from '../world/materials';

/** Main colour, light parts, bare skin (nose, hooves), markings, and how the markings run: 0 none, 1 a tabby's stripes, 2 large patches, 3 a dark back. */
export type Coat = [string, string, string, string, number];
/** The animals of Virar: short fur in the colours of the street. The model notes where each colour belongs; a coat says what it is. */
export const COATS: Record<string, Coat[]> = {
  dog_a: [['#a8703a', '#d8c09a', '#17110e', '#3a2416', 3], ['#2b2420', '#b98a58', '#0e0c0b', '#17130f', 3], ['#cdbba0', '#e2d8c6', '#1b1412', '#7a4a24', 2]],
  dog_b: [['#b98046', '#e0cba6', '#16100d', '#6e431f', 3], ['#8a5a30', '#cdb28a', '#15100d', '#3e2714', 0], ['#d6c8b0', '#e9e0d0', '#1d1513', '#2e2622', 2]],
  cat: [['#8d7a63', '#cdbfa8', '#5b3a34', '#2b221b', 1], ['#c07a3a', '#ecd6b4', '#8a5048', '#8f4a18', 1], ['#1c1a1a', '#262323', '#1a1414', '#0e0d0d', 0], ['#d9d2c4', '#eee8dc', '#a06a62', '#3a322c', 2]],
  cow: [['#b9ab98', '#d9cfbf', '#2a2220', '#7f7468', 3], ['#7a4322', '#b98a62', '#2b1b16', '#4a2714', 3], ['#dcd3c5', '#e8e0d4', '#5a3f38', '#2a2320', 2]],
};
const cache = new Map<string, THREE.Material>();
const swap = (s: string, from: string, to: string) => { if (!s.includes(from)) throw new Error('shader changed: ' + from); return s.replace(from, to); };

/** Short fur. `metres` is how long one unit of the model is, so that hairs are as thick on a cow as on a cat. */
export function furMaterial(k: string, n: number, metres: number): THREE.Material {
  const key = k + n; let m = cache.get(key) as THREE.MeshStandardMaterial | undefined; if (m) return m; const c = COATS[k], [main, light, skin, mark, kind] = c[n % c.length], col = (q: string) => ({ value: new THREE.Color(q).multiplyScalar(0.82) });
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }); const u = { uMain: col(main), uPale: col(light), uSkin: col(skin), uMark: col(mark), uKind: { value: kind }, uM: { value: metres }, uOff: { value: n * 0.37 + k.length * 0.13 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uNz: grain }); const fine = !coarse.on;
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vR,vRN;'), '#include <begin_vertex>', '#include <begin_vertex>\nvR=position; vRN=normal;');
    let f = swap(s.fragmentShader, '#include <common>', `#include <common>\n${GRAIN}\nvarying vec3 vR,vRN; uniform vec3 uMain,uPale,uSkin,uMark; uniform float uKind,uM,uOff; float hair,bare,tuft;`);
    // y runs from the nose to the tail, z upwards. Hair lies backwards along the body and down the legs
    f = swap(f, '#include <color_fragment>', `{ vec3 R=vR*uM; vec4 k=vColor; float side=abs(R.x),leg=smoothstep(-.1,-.34,vR.z); vec4 w=nz(vec2(R.y*.9+uOff,(R.z+side*.7)*.9)*1.3+R.x*.35); vec2 sway=(w.rb-.5)*.05; vec4 a=nz(vec2(R.y*2.6+uOff,(R.z*1.1+side*1.4+sway.x)*8.5)),b=nz(vec2(R.z*2.6,(R.y+side+sway.y)*8.5+uOff)); vec4 h=mix(a,b,leg); hair=h.r*.3+h.g*.7; tuft=h.r;
      float pale=smoothstep(.3,.7,k.r+(hair-.5)*.5); bare=smoothstep(.45,.75,k.g); vec3 c=mix(uMain*(.84+.34*w.r),uPale,pale); float t=0.;
      if(uKind>.5&&uKind<1.5){ float body=sin(vR.y*30.+(w.r-.5)*5.+side*6.),legs=sin(vR.z*38.+(w.g-.5)*2.),tail=sin((vR.z*.8+vR.y)*24.),q=mix(body,legs,smoothstep(-.15,-.3,vR.z)); q=mix(q,tail,smoothstep(.68,.76,vR.y)*smoothstep(.12,.3,vR.z)); q=mix(q,sin(vR.x*64.),smoothstep(-.56,-.66,vR.y)*smoothstep(.5,.62,vR.z)); float spine=smoothstep(.05,.02,abs(vR.x))*smoothstep(.3,.8,vRN.z); t=max(smoothstep(.1,.62,q+(hair-.5)*1.1)*(1.-pale*.75)*.8,spine*.85); }
      else if(uKind>1.5&&uKind<2.5){ vec4 p=textureLod(uNz,vec2(vR.y*.27+uOff,vR.z*.24+step(0.,vR.x)*.41),3.); t=smoothstep(.5,.56,p.r*.6+p.b*.4+(hair-.5)*.09); c=mix(c,uPale*(.84+.3*w.r),.6); }
      else if(uKind>2.5){ t=smoothstep(.05,.42,vR.z+vRN.z*.16+(hair-.5)*.16+(w.r-.5)*.2-.07)*(1.-pale)*.85; t=max(t,smoothstep(-.8,-.93,vR.y)*.7); }
      c=mix(c,uMark*(.8+.4*w.g),t); c=mix(c,uSkin,bare); c=mix(c,vec3(.17,.13,.085)*(.6+.7*h.r),smoothstep(.3,.7,k.b)); float mud=smoothstep(-.45,-.85,vR.z)*(.35+.4*w.b); c=mix(c,vec3(.085,.066,.048),mud*.7*(1.-bare)); diffuseColor.rgb=c*mix(.8+.3*hair,1.,bare)*k.a; }`);
    f = swap(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.95-.2*hair,.34,bare);');
    if (fine) f = swap(f, '#include <lights_physical_fragment>', '{ float nd=length(vViewPosition); normal=normalize(mix(normal,bumped(normal,-vViewPosition,tuft*.0016*(1.-bare)),smoothstep(5.,1.5,nd)*smoothstep(.05,.6,dot(normal,vViewPosition)/nd))); }\n#include <lights_physical_fragment>');
    // light caught in the tips of the hairs along the outline
    f = swap(f, '#include <opaque_fragment>', `{ float e=1.-saturate(dot(normal,normalize(vViewPosition))); outgoingLight+=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*e*e*e*(1.-bare)*.9*vColor.a; }\n#include <opaque_fragment>`); s.fragmentShader = f;
  }; m.customProgramCacheKey = () => 'fur' + coarse.on; cache.set(key, m); return m;
}
/** Eyes that throw a torch's light straight back, as the eyes of night animals do. */
export function nightEye(green: boolean): THREE.Material {
  const key = 'eye' + green; let m = cache.get(key) as THREE.MeshStandardMaterial | undefined; if (m) return m; m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06 });
  m.onBeforeCompile = s => { s.fragmentShader = swap(s.fragmentShader, '#include <opaque_fragment>', `{ float e=saturate(dot(normal,normalize(vViewPosition))),l=dot(reflectedLight.directDiffuse,vec3(.34))/max(.004,dot(diffuseColor.rgb,vec3(.34))); outgoingLight+=vec3(${green ? '.5,1.,.42' : '1.,.72,.34'})*min(l,2.)*pow(e,9.)*.3*smoothstep(.02,.06,diffuseColor.g+diffuseColor.r); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'eye' + green; cache.set(key, m); return m;
}
