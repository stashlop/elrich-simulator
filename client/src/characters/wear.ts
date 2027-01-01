// Materials for people: skin with light scattering under it, hair cards, eyes and dyeable cloth. One material per look, shared by everyone wearing it.
import * as THREE from 'three';
import type { Assets } from '../assets/Assets';
import { grain, GRAIN } from '../world/grain';
import { coarse } from '../world/materials';

const cache = new Map<string, THREE.Material>();
const once = (key: string, make: () => THREE.Material) => { let m = cache.get(key); if (!m) cache.set(key, m = make()); return m; };
const map = (a: Assets, f: string, srgb = false) => a.texture(f, { srgb, repeat: false });
const swap = (s: string, from: string, to: string) => { if (!s.includes(from)) throw new Error('shader changed: ' + from); return s.replace(from, to); };

/** How much of the dark skin picture is mixed into the light one, per skin choice. */
const TONE = [0.3, 0.44, 0.6, 0.78];
/** Beard, moustache and scalp strength for each facial hair choice. */
const FUZZ: [number, number][] = [[0.05, 0.04], [1, 1], [0.5, 0.55], [0.12, 0.92], [0.88, 0.9]];
const LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment;

/** Light that enters skin comes out redder and a little further round: shadows get a warm edge instead of a hard grey one. */
export function skinMaterial(a: Assets, female: boolean, tone: number, beard: number, hair: string, scalp: number): THREE.Material {
  return once(['skin', female, tone, beard, hair, scalp].join(), () => {
    const s = female ? 'f' : 'm', m = new THREE.MeshStandardMaterial({ map: map(a, `body_${s}_light.webp`, true), normalMap: map(a, 'body_nor.webp'), normalScale: new THREE.Vector2(1, 1).multiplyScalar(female ? 0.25 : 0.55), roughness: 0.56 }), u = { uDark: { value: map(a, `body_${s}_dark.webp`, true) }, uMarks: { value: map(a, 'face_hair.webp') }, uTone: { value: TONE[tone] ?? 0.4 }, uFuzz: { value: new THREE.Vector3(...(female ? [0, 0] : FUZZ[beard] ?? [0, 0]), scalp) }, uHair: { value: new THREE.Color(hair).multiplyScalar(0.7) } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, { uNz: grain }); let f = sh.fragmentShader; f = swap(f, '#include <common>', '#include <common>\n' + GRAIN + '\nuniform sampler2D uDark,uMarks; uniform float uTone; uniform vec3 uFuzz,uHair; float fuzz,pores;');
      f = swap(f, '#include <map_fragment>', `#include <map_fragment>
        { vec3 dk=texture2D(uDark,vMapUv).rgb, c=pow(diffuseColor.rgb,vec3(1.-uTone))*pow(max(dk,vec3(.012)),vec3(uTone)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86); vec3 mk=pow(texture2D(uMarks,vMapUv).rgb,vec3(.62)); fuzz=clamp(max(max(mk.r*uFuzz.x,mk.g*uFuzz.y),mk.b*uFuzz.z),0.,.96); vec4 q=nz(vMapUv*11.); /* blood under the skin is never spread evenly */ c*=mix(vec3(1.),vec3(1.1,.9,.87),(q.r-.5)*.5)*(.95+.1*q.g); pores=q.g-.5; diffuseColor.rgb=mix(c,uHair,fuzz); }`);
      f = swap(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor+pores*.16,.85,fuzz);');
      f = swap(f, '#include <lights_physical_pars_fragment>', swap(swap(LIGHTS, 'vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color; vec3 soft = saturate((dot(geometryNormal,directLight.direction)+vec3(.24,.09,.05))/vec3(1.24,1.09,1.05))*directLight.color;'), 'reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += soft * diffuseBRDF')); sh.fragmentShader = f;
    }; m.customProgramCacheKey = () => 'skin'; return m;
  });
}

/** The hair pictures are middling grey: dark hair needs lifting, grey hair must not turn white. */
const tame = (c: string) => { const q = new THREE.Color(c), l = q.r * 0.3 + q.g * 0.59 + q.b * 0.11; return q.multiplyScalar(l > 0.06 ? 1.15 : 2.4); };
/** Hair on cards: brightness and coverage from the picture, colour from the person, highlights running across the strands. */
export function hairMaterial(a: Assets, file: string, color: string, cut = 0.42): THREE.Material {
  return once(['hair', file, color].join(), () => {
    const m = new THREE.MeshStandardMaterial({ map: map(a, file), color: tame(color), roughness: 0.95, side: THREE.DoubleSide, alphaTest: cut }); m.onBeforeCompile = sh => {
      let f = swap(sh.fragmentShader, '#include <common>', '#include <common>\nfloat strand; float h1(float x){ float i=floor(x),t=fract(x); return mix(fract(sin(i*91.7)*4373.5),fract(sin((i+1.)*91.7)*4373.5),t*t*(3.-2.*t)); }'); f = swap(f, '#include <color_fragment>', '#include <color_fragment>\n{ float u=vMapUv.x+.006*sin(vMapUv.y*31.),a=u*420.,b=u*130.; strand=.5+(h1(a)-.5)*(1.-smoothstep(.3,1.2,fwidth(a)))+(h1(b)-.5)*(1.-smoothstep(.3,1.2,fwidth(b))); strand=clamp(strand,0.,1.); float pale=smoothstep(.05,.15,diffuse.g); diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*.62,pale*.88)*mix(.3+1.35*strand,.88+.2*strand,pale); }'); /* far away the small pictures blur the strands to nothing: thicken them */ f = swap(f, '#include <alphatest_fragment>', '{ vec2 tx=fwidth(vMapUv)*vec2(textureSize(map,0)); diffuseColor.a*=1.+.35*clamp(log2(max(tx.x,tx.y)),0.,4.); }\n#include <alphatest_fragment>');
      f = swap(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv); vec3 T=px*uy.x-py*ux.x; if(dot(T,T)>1e-16){ T=normalize(normalize(T)+normal*(strand*.5-.2)); vec3 H=normalize(directionalLights[0].direction+normalize(vViewPosition)); float th=dot(T,H),s=sqrt(max(0.,1.-th*th)); reflectedLight.directSpecular+=directionalLights[0].color*strand*strand*(pow(s,90.)*.055+pow(s,18.)*.9*diffuseColor.rgb)*saturate(dot(normal,directionalLights[0].direction)+.2)*step(.01,reflectedLight.directDiffuse.g); } }
        #endif`); sh.fragmentShader = f;
    }; m.customProgramCacheKey = () => 'hair'; return m;
  });
}
export const browMaterial = (a: Assets, color: string) => once('brow' + color, () => new THREE.MeshStandardMaterial({ map: map(a, 'brows.webp', true), color: new THREE.Color(color).lerp(new THREE.Color('#3a2c24'), 0.35).multiplyScalar(1.6), roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.3 }));
export const eyeMaterial = (a: Assets) => once('eyes', () => new THREE.MeshStandardMaterial({ map: map(a, 'eyes.webp', true), color: '#d9d4ce', roughness: 0.09, envMapIntensity: 1.2 }));
export const frameMaterial = () => once('frame', () => new THREE.MeshStandardMaterial({ color: '#121214', roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide }));

/** Pictures of each garment: shading, folds and how rough the cloth is. */
const CLOTH: Record<string, [string, string | null, number]> = {
  TShirt: ['cloth_tee', 'cloth_tee_nor', 0.92], Shirt: ['cloth_shirt', 'cloth_shirt_nor', 0.8], Hoodie: ['cloth_hoodie', 'cloth_hoodie_nor', 0.95], Vest: ['cloth_vest', null, 0.9], Jacket: ['cloth_jacket', 'cloth_jacket_nor', 0.7], Jeans: ['denim_m', 'cloth_tee_nor', 0.9], Shorts: ['denim_m', 'cloth_tee_nor', 0.9], Joggers: ['cloth_tee', 'cloth_tee_nor', 0.93], Cargo: ['cloth_cargo', null, 0.9],
  Sneakers: ['shoe_sneaker', null, 0.7], Kicks: ['shoe_kicks', null, 0.55], Leather: ['shoe_leather', 'shoe_leather_nor', 0.42], Sandals: ['cloth_sandal', null, 0.7], KurtaTail: ['', null, 0.85], SareeSkirt: ['', null, 0.6], SareeDrape: ['', null, 0.6], Cap: ['', null, 0.9],
  'TShirt/f': ['cloth_tee_f', 'cloth_tee_f_nor', 0.92], 'Shirt/f': ['cloth_shirt_f', 'cloth_shirt_f_nor', 0.8], 'Jeans/f': ['denim_f', 'cloth_tee_f_nor', 0.9], 'Joggers/f': ['cloth_tee_f', 'cloth_tee_f_nor', 0.85], 'Sandals/f': ['cloth_sandal_f', null, 0.6],
};
/** Prints and weaves, drawn from the body with its arms out (R, in metres), so they never swim. k mixes in the second colour. */
const PRINT: Record<number, string> = {
  1: 'k=smoothstep(.47,.5,abs(fract(R.y*11.)-.5)+.12);', 2: 'k=max(st(.86,fract(R.x*13.)),st(.86,fract(R.y*13.)))*.75; k=max(k,st(.94,fract(R.y*13.+.35))*.5)*.62;', 3: 'k=st(1.24,R.y)*st(R.y,1.33);', 4: 'vec2 q=fract(vec2(R.x,R.y)*15.)-.5; k=smoothstep(.2,.15,length(q))*.8;',
  /* a house spider on its thread over city blocks */ 5: `if(R.z>0.04&&abs(R.x)<.125&&R.y>1.19&&R.y<1.44){ float i=floor(R.x*34.+.5),h=1.29+.12*fract(sin(i*37.7)*91.3),f=abs(fract(R.x*34.+.5)-.5); vec2 w=fract(vec2(R.x*102.,R.y*70.)); if(R.y<h) k=max(max(sw(.42,f,dot1.x*34.),sw(h-.004,R.y,dot1.y)),sw(.3,w.x,dot1.x*102.)*sw(w.x,.7,dot1.x*102.)*sw(.35,w.y,dot1.y*70.)*sw(w.y,.75,dot1.y*70.)*sw(R.y,h-.012,dot1.y)*step(.45,fract(sin(floor(R.y*70.)*12.9+i*7.1)*43.7)));  k*=.8; }
    if(R.z>0.04&&abs(R.x)<.13&&R.y>1.17&&R.y<1.44){ vec2 q=vec2(abs(R.x),R.y-1.33); float d=length(q*vec2(1.,.72)+vec2(0.,.022))-.017; d=min(d,length(q-vec2(0.,.012))-.012); d=min(d,min(sg(q,vec2(.006,.016),vec2(.045,.062)),sg(q,vec2(.045,.062),vec2(.062,.022)))-.0022); d=min(d,min(sg(q,vec2(.008,.012),vec2(.062,.038)),sg(q,vec2(.062,.038),vec2(.09,-.02)))-.0022); d=min(d,min(sg(q,vec2(.008,.006),vec2(.058,.006)),sg(q,vec2(.058,.006),vec2(.078,-.062)))-.0022); d=min(d,min(sg(q,vec2(.006,.0),vec2(.036,-.03)),sg(q,vec2(.036,-.03),vec2(.044,-.098)))-.0022); if(R.y>1.335) d=min(d,abs(R.x)-.0008); if(d<.0042){ k=0.; c=d<0.?vec3(.022,.03,.13):vec3(.9,.93,.95); } }`,
  /* round-shouldered hexagon with a 7, for the 7 km walk */ 6: 'if(R.z>0.04){ vec2 p=vec2(R.x,R.y-1.297)/.118,q=abs(p); float h=max(q.x*.866+q.y*.5,q.y); if(h<1.){ float e=(dot1.x+dot1.y)*6.,s=max(sw(.86,h,e),max(sw(q.x,.44,e)*sw(.3,p.y,e)*sw(p.y,.56,e),sw(sg(p,vec2(.3,.43),vec2(-.14,-.52)),.14,e)*sw(-.58,p.y,e)*sw(p.y,.56,e))); c=mix(uA,vec3(.88,.58,.03),s); } }',
  /* waffle knit */ 7: 'float wf=1.-smoothstep(.25,.7,fwidth(R.y*95.)); c*=1.-.24*wf*st(.68,max(fract(R.x*95.),fract(R.y*95.)));', /* slanted shoulder seams */ 8: 'if(R.y>1.33&&R.y<1.55&&abs(abs(R.x)-(.1+(1.5-R.y)*.62))<.003) c*=.6; if(abs(R.x)>.1+(1.5-R.y)*.62) c*=.8;',
  /* sari border and small motifs */ 9: 'vec2 q=fract(vec2(atan(R.x,R.z)*7.,R.y*13.))-.5; k=smoothstep(.16,.1,length(q))*.7; if(R.y<.13) k=1.; if(R.y>.12&&R.y<.135) c=vec3(.72,.5,.14);',
};
/** Soft creases, most of them around the waist and where arms and legs bend, and cotton that has been washed a hundred times. */
const FOLDS = `{ vec2 q=vec2(R.x*1.5+R.z*1.2,R.y*2.3); float w=.55+.6*exp(-pow((R.y-1.03)*6.,2.))+.5*exp(-pow((R.y-.5)*7.,2.))+.35*smoothstep(.16,.3,abs(R.x)),a=textureLod(uNz,q,2.2).r,b=textureLod(uNz,q*vec2(2.1,2.9)+.37,2.).b; foldH=(a*.0058+b*.0019)*w; c*=.84+.15*a*w+.1*b; vec4 t=nz(vec2(R.x+R.z,R.y)*23.); c*=.93+.14*t.g; }`;
/** Washed cotton is never as loud as a colour picker. */
const dyed = (c: string) => { const q = new THREE.Color(c), l = q.r * 0.3 + q.g * 0.59 + q.b * 0.11; return q.lerp(new THREE.Color(l, l, l), 0.14).multiplyScalar(0.86); };
export function clothMaterial(a: Assets, kind: string, female: boolean, base: string, accent: string, pattern: number): THREE.Material {
  return once(['cloth', kind, female, base, accent, pattern].join(), () => {
    const [pic, nor, rough] = (female && CLOTH[kind + '/f']) || CLOTH[kind] || CLOTH.Cap, ac = new THREE.Color(accent), duo = /Sneakers|Kicks/.test(kind), shoe = duo || /Leather|Sandals/.test(kind), m = new THREE.MeshStandardMaterial({ color: duo ? '#ffffff' : dyed(base), roughness: rough, side: THREE.DoubleSide, map: pic ? map(a, pic + '.webp') : null, normalMap: map(a, (nor ?? 'Fabric048_nor') + '.webp'), normalScale: new THREE.Vector2(1, 1).multiplyScalar(nor ? 1.1 : 0.4) }); if (!nor) { m.normalMap = a.texture('Fabric048_nor.webp'); }
    const weave = a.texture('Fabric048_nor.webp'), body = duo ? 'c=mix(vec3(c.r*c.r),uA*c.r,c.g);' : shoe ? '' : PRINT[pattern] ?? '', extra = kind === 'KurtaTail' ? 'if(R.y<.615) k=1.;' : kind === 'Cap' ? '{ float a=atan(R.x,R.z-.045)*.9549,q=abs(fract(a+.5)-.5)*length(vec2(R.x,R.z-.045)); if(R.y>1.72&&length(vec2(R.x,R.z-.045))<.11) c*=1.-.55*(1.-smoothstep(.0005,.0014,q)); }' : kind === 'SareeDrape' ? 'c*=.94;' : ''; m.onBeforeCompile = sh => {
      sh.uniforms.uA = { value: duo ? new THREE.Color(base) : ac }; sh.uniforms.uWeave = { value: weave }; sh.uniforms.uNz = grain; const folds = !shoe && kind !== 'Cap' && !coarse.on; sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vR;'), '#include <begin_vertex>', '#include <begin_vertex>\nvR=rest;'); if (!nor) sh.vertexShader = swap(sh.vertexShader, '#include <uv_vertex>', '#include <uv_vertex>\nvNormalMapUv*=9.;');
      let f = swap(sh.fragmentShader, '#include <common>', '#include <common>\n' + GRAIN + '\nvarying vec3 vR; uniform vec3 uA; uniform sampler2D uWeave; float foldH=0.; /* A step with a soft edge one dot wide. Inside an if only sw may be used, with the width worked out before (dot1): a card cannot compare neighbouring dots that took another way. */ vec2 dot1; float sw(float e,float x,float w){ return clamp((x-e)/w+.5,0.,1.); } float st(float e,float x){ return sw(e,x,max(fwidth(x-e),1e-6)); } float sg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }');
      f = swap(f, '#include <color_fragment>', `#include <color_fragment>\n{ vec3 R=vR,c=diffuseColor.rgb; float k=0.; dot1=fwidth(R.xy)+1e-6; ${body} ${extra} c=mix(c,uA${pic ? '*(diffuseColor.g/max(.02,diffuse.g))' : ''},k); ${folds ? FOLDS : ''} diffuseColor.rgb=c; }`);
      if (nor && !shoe) f = swap(f, '#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; mapN.xy += (texture2D(uWeave,vNormalMapUv*64.).xy*2.-1.)*.16;'));
      if (folds) f = swap(f, '#include <lights_physical_fragment>', '{ float nd=length(vViewPosition); normal=normalize(mix(normal,bumped(normal,-vViewPosition,foldH),smoothstep(11.,4.,nd)*smoothstep(.05,.6,dot(normal,vViewPosition)/nd))); }\n#include <lights_physical_fragment>');
      sh.fragmentShader = f;
    }; /* garments with the same code share one program: fewer to compile */ const key = ['cloth', body, extra, !!nor, shoe, !!pic].join('|'); m.customProgramCacheKey = () => key + coarse.on; return m;
  });
}
