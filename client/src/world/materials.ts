import * as THREE from 'three';
import type { Assets } from '../assets/Assets';
import { mirror } from './water';
import { air } from './air';
import { holeTex, PIT, pitTex, PIT_HEAD } from './holes';
import { makeGoodsAtlas, makeGrille, makeSignAtlas } from './signs';

export type Mat = 'asphalt' | 'lane' | 'paver' | 'dirt' | 'grass' | 'concrete' | 'plasterA' | 'plasterB' | 'plasterC' | 'moss' | 'brick' | 'shutter' | 'tin' | 'tile' | 'wood' | 'flat' | 'gloss' | 'glass' | 'sign' | 'goods' | 'grille' | 'lit' | 'paint';

const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}`;

/** World-space dirt so nothing looks freshly manufactured, plus rain wetness driven by a shared uniform. */
export const wetness = { value: 0 };
/** Worn metal: rust creeps up from the ground and runs down in streaks, and fine scratches show bare steel. */
const RUST = `float run=vn(vec3((vWP.x+vWP.z)*2.6,vWP.y*.22,(vWP.x-vWP.z)*2.6)),rust=smoothstep(.55,.8,run*.62+vn(vWP*1.3)*.38+.24*exp(-max(vWP.y,0.)*1.6)),bare=smoothstep(.93,.97,vn(vec3((vWP.x+vWP.z)*34.,vWP.y*3.1,4.)))*smoothstep(.45,.7,vn(vWP*.8+7.))*(1.-rust)*.75;diffuseColor.rgb=mix(mix(diffuseColor.rgb,mix(vec3(.2,.07,.025),vec3(.085,.034,.018),vn(vWP*7.)),rust*.82),vec3(.5,.5,.49),bare);`;
export function weather<T extends THREE.MeshStandardMaterial>(m: T, dirt = 0.25, ground = false, metal = false, road = false): T {
  m.onBeforeCompile = s => {
    s.uniforms.uWet = wetness; s.uniforms.uSnow = air.uSnow; if (ground) Object.assign(s.uniforms, { uMir: mirror.tex, uMirM: mirror.mat, uMirOn: mirror.on, uTime: mirror.t }); if (road) Object.assign(s.uniforms, { uHole: holeTex, uPit: pitTex });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp=vec4(transformed,1.);
      #ifdef USE_BATCHING
      wp=batchingMatrix*wp;
      #endif
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;
      #endif
      vWP=(modelMatrix*wp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uWet,uSnow;float snowy;${ground ? 'uniform sampler2D uMir;uniform mat4 uMirM;uniform float uMirOn,uTime;' : ''}${NOISE}${road ? PIT_HEAD : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gr=vn(vWP*vec3(.55,.35,.55))*.6+vn(vWP*2.7)*.4; diffuseColor.rgb*=1.-${dirt.toFixed(2)}*smoothstep(.42,.85,gr);${road ? PIT : ''}
        ${ground ? `float pud=smoothstep(.55,.72,vn(vWP*vec3(.33,0.,.33)+3.))*uWet; ${road ? 'pud=max(pud,smoothstep(.35,.7,pd)*uWet);' : ''} diffuseColor.rgb*=1.-.38*uWet-.2*pud;` : 'diffuseColor.rgb*=1.-.18*uWet;'}
        ${metal ? RUST : ''} snowy=0.; if(uSnow>.01){vec3 sn=normalize(cross(dFdx(vWP),dFdy(vWP)));snowy=uSnow*smoothstep(.5,.8,abs(sn.y)*step(-.2,sn.y*(cameraPosition.y-vWP.y))+(gr-.5)*.45);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.6,.68)*(.72+.4*vn(vWP*vec3(.9,1.,.9))*.7+.2*vn(vWP*6.)),snowy);}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ground ? 'roughnessFactor=mix(roughnessFactor,mix(.5,.06,pud),uWet);' : 'roughnessFactor*=1.-.35*uWet;'}${metal ? 'roughnessFactor=mix(mix(roughnessFactor,.95,rust),.3,bare);' : ''} roughnessFactor=mix(roughnessFactor,.6,snowy);`);
    if (road) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(pd+crumb>.01)normal=normalize(mix(normal,normalize((viewMatrix*vec4(pn+vec3(vn(vWP*31.)-.5,0.,vn(vWP*31.+9.)-.5)*crumb,0.)).xyz),clamp(pd*4.+crumb,0.,1.)*(1.-pud)));').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.97,pd);');
    if (metal) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor*(1.-rust),.9,bare);');
    // puddles mirror the street, broken up by falling rain
    if (ground) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if(uMirOn>.5&&uWet>.01&&pud>.01){vec3 te=normalize(cameraPosition-vWP);vec4 mq=uMirM*vec4(vWP,1.);vec2 jit=vec2(vn(vec3(vWP.xz*9.,uTime*5.)),vn(vec3(vWP.zx*9.,uTime*5.+7.)))-.5;float fr=.06+.74*pow(1.-clamp(te.y,0.,1.),3.);outgoingLight=mix(outgoingLight,min(texture2D(uMir,clamp(mq.xy/mq.w+jit*.022,.002,.998)).rgb,vec3(6.)),fr*pud*uWet);}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'w' + dirt + ground + metal + road; return m;
}

const means = new Map<THREE.Texture, THREE.Color>();
/** Mean colour of a surface in linear light, or null while its texture is still loading. */
export function averageColor(m: THREE.MeshStandardMaterial): THREE.Color | null {
  if (!m.map) return new THREE.Color(1, 1, 1); const have = means.get(m.map); if (have) return have; const im = m.map.image as (CanvasImageSource & { width?: number }) | undefined; if (!im?.width) return null;
  const n = 16, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, sum = new THREE.Color(0, 0, 0), t = new THREE.Color(); for (let i = 0; i < d.length; i += 4) sum.add(t.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); sum.multiplyScalar(1 / (n * n)); means.set(m.map, sum); return sum;
}

export function makeMaterials(a: Assets): Record<Mat, THREE.MeshStandardMaterial> {
  const pbr = (n: string, o: THREE.MeshStandardMaterialParameters = {}, dirt = 0.25, ground = false, ns = 1, metal = false, road = false) => weather(new THREE.MeshStandardMaterial({ map: a.texture(n + '_diff.webp', { srgb: true }), normalMap: a.texture(n + '_nor.webp'), roughnessMap: a.texture(n + '_arm.webp'), roughness: 1, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(ns, ns), ...o }), dirt, ground, metal, road);
  const acg = (n: string, dirt: number, ns = 1) => weather(new THREE.MeshStandardMaterial({ map: a.texture(n + '_diff.webp', { srgb: true }), normalMap: a.texture(n + '_nor.webp'), roughnessMap: a.texture(n + '_rough.webp'), roughness: 1, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(ns, ns) }), dirt, true, false, true);
  const sign = makeSignAtlas(), goods = makeGoodsAtlas(), grille = makeGrille();
  return {
    asphalt: acg('Asphalt026C', 0.3), lane: pbr('worn_asphalt', {}, 0.35, true, 1, false, true), paver: pbr('brick_pavement_02', {}, 0.3, true), dirt: pbr('dirt', {}, 0.25, true), grass: pbr('sparse_grass', {}, 0.25, true), concrete: pbr('concrete_floor_painted', {}, 0.4),
    plasterA: pbr('plastered_wall', {}, 0.34, false, 0.7), plasterB: pbr('painted_plaster_wall', {}, 0.3, false, 0.7), plasterC: pbr('blue_plaster_weathered', {}, 0.3, false, 0.8), moss: pbr('worn_mossy_plasterwall', {}, 0.3), brick: pbr('red_brick_03', {}, 0.3), shutter: pbr('painted_metal_shutter', { metalness: 0.15 }, 0.3, false, 1, true), tin: pbr('corrugated_iron', { metalness: 0.45, side: THREE.DoubleSide }, 0.35, false, 1, true), tile: pbr('concrete_pavement', {}, 0.25, true), wood: pbr('wood_planks_dirt', {}, 0.2),
    flat: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), 0.22), gloss: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35 }), 0.15), paint: weather(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25 }), 0.2),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.35, envMapIntensity: 0.7 }),
    sign: new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.6, vertexColors: true }), goods: new THREE.MeshStandardMaterial({ map: goods, emissiveMap: goods, emissive: 0xffddaa, emissiveIntensity: 0.22, roughness: 0.8, vertexColors: true }),
    grille: new THREE.MeshStandardMaterial({ map: grille, alphaTest: 0.45, roughness: 0.6, metalness: 0.3, vertexColors: true, side: THREE.DoubleSide }), lit: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.5 }),
  };
}
