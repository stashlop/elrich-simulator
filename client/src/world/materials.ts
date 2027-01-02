import * as THREE from 'three';
import type { Assets } from '../assets/Assets';
import { mirror } from './water';
import { holeTex, PIT, pitTex, PIT_HEAD } from './holes';
import { grain, GRAIN } from './grain';
import { decalSheet } from './decals';
import { makeGrille, makeSignAtlas } from './signs';
import { craftMaterial } from './craft';
import { paintStreet } from './paintings';
import { paintWares } from './wares';

export type Mat = 'asphalt' | 'lane' | 'paver' | 'dirt' | 'grass' | 'concrete' | 'plasterA' | 'plasterB' | 'plasterC' | 'moss' | 'brick' | 'shutter' | 'tin' | 'roof' | 'tile' | 'wood' | 'flat' | 'gloss' | 'metal' | 'cloth' | 'glass' | 'pane' | 'sign' | 'goods' | 'grille' | 'lit' | 'paint' | 'decal' | 'mark' | 'glow' | 'craft' | 'stall';

const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}`;

/** World-space dirt so nothing looks freshly manufactured, plus rain wetness driven by a shared uniform. */
export const wetness = { value: 0 };
/** The town's electricity, 0 to 1, for everything that glows without being a lamp. */
export const mains = { value: 1 };
/** On the lowest setting surfaces keep their dirt, damp and rust but lose the fine relief that only shows from a step away. */
export const coarse = { on: false, /** The very lowest one also keeps only one layer of dirt. */ bare: false };
/** What a surface is made of, beyond its textures. `arm` reads the shade in cracks and joints from the red channel of the roughness texture. `bump` gives plain colours a skin of fine grain. */
export interface Skin { dirt?: number; ground?: boolean; metal?: boolean; road?: boolean; wall?: boolean; arm?: boolean; bump?: number }

/** Worn metal: rust creeps up from the ground and runs down in streaks, and fine scratches show bare steel. */
const RUST = `vec3 fn=abs(cross(dFdx(vNP),dFdy(vNP)));vec2 rp=fn.y>fn.x+fn.z?vNP.xz:vec2(vNP.x+vNP.z,vNP.y);vec4 m1=nz(rp*.23),m2=nz(mat2(.83,.56,-.56,.83)*rp*1.7+(m1.rg-.5)*.3),m3=nz(vec2((vNP.x+vNP.z)*1.9,vNP.y*.11));gr=m1.b*.6+m1.r*.4;diffuseColor.rgb*=1.-DIRT*smoothstep(.42,.95,gr);float eaten=m1.b*.5+m1.r*.12+m2.r*.25+m2.g*.13+.2*exp(-max(vWP.y,0.)*2.2),rust=smoothstep(.715,.77,eaten),run=smoothstep(.5,.74,eaten)*smoothstep(.45,.95,m3.r)*(1.-rust),bare=smoothstep(.62,.69,eaten)*(1.-rust)*smoothstep(.72,.9,m2.g)*.4;
  diffuseColor.rgb*=.82+.3*m1.g;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.42,.3)+vec3(.018,.008,.003),run*.75);diffuseColor.rgb=mix(mix(diffuseColor.rgb,mix(vec3(.145,.066,.032),vec3(.05,.027,.019),clamp(smoothstep(.74,.9,eaten)+.5*m2.g-.2,0.,1.)),rust*.92),vec3(.3,.29,.28),bare);skinH=rust*(m2.g*.0018-.0012)-bare*.0004;`;
/** Painted plaster after many monsoons: black streaks under every ledge, damp and moss near the ground, hair cracks, and flakes that leave bare cement. */
const WALL = `vec2 sp=vec2(vWP.x+vWP.z,vWP.y);vec4 w1=nz(sp*.043),w2=nz(vec2(sp.x*.41,sp.y*.021+.3)),w3=nz(sp*.31+.17);gr=w1.b*.6+w3.r*.4;diffuseColor.rgb*=1.-DIRT*smoothstep(.42,.95,gr);float fy=fract((vWP.y-.18)/3.1),lum=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  diffuseColor.rgb*=.8+.34*w1.r+.1*(w3.g-.5);
  float flake=smoothstep(.985,1.005,w3.r*.5+w1.b*.62+.06*w3.g+.1*exp(-max(vWP.y,0.)*1.1)),hair=smoothstep(.022,.003,w3.a+.012*w3.g)*smoothstep(.62,.86,w1.b*.7+w2.b*.3)*(1.-flake);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.285,.255)*(.7+.5*w3.g)*(.6+lum),flake*.85);
  float run=smoothstep(.56,.9,w2.r+.22*fy*fy)*smoothstep(.1,1.,fy)*(.45+.55*w1.b);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.032,.027),run*.62);
  float damp=smoothstep(1.5*w1.g+.35,.0,vWP.y)*(.55+.45*w3.r);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.46,.36)+vec3(.004,.007,.002),damp*.85);diffuseColor.rgb*=1.-.55*hair;
  wallR=.12*(run+flake)-.14*damp;skinH=-.0035*flake-.002*hair+.0007*w3.g;`;
/** The same two on the simplest setting: one look at the stains instead of three. */
const RUST1 = `vec3 fn=abs(cross(dFdx(vNP),dFdy(vNP)));vec4 m1=nz((fn.y>fn.x+fn.z?vNP.xz:vec2(vNP.x+vNP.z,vNP.y))*.43);gr=0.;float bare=0.,rust=smoothstep(.68,.8,m1.b*.62+m1.g*.38+.2*exp(-max(vWP.y,0.)*2.2));diffuseColor.rgb=mix(diffuseColor.rgb*(.8+.3*m1.g),vec3(.1,.048,.026),rust*.85);`;
const WALL1 = `vec4 w1=nz(vec2(vWP.x+vWP.z,vWP.y)*.043);gr=w1.b;diffuseColor.rgb*=(1.-DIRT*smoothstep(.42,.95,gr))*(.76+.34*w1.r);diffuseColor.rgb*=1.-vec3(.5,.46,.55)*smoothstep(1.5*w1.g+.35,.0,vWP.y)*.7;`;
/** Tar and paving: broad stains, and on the main road the darker, smoother tracks that wheels have polished. */
const TAR = `{float a=abs(abs(vWP.z)-4.65),t=smoothstep(.42,.05,abs(abs(a-1.55)-.78))*step(abs(vWP.z),7.6)*step(66.,vWP.x);t*=.45+.55*nz(vec2(vWP.x*.011,vWP.z*.21)).r;diffuseColor.rgb*=1.-.2*t;wallR-=.16*t;}`;

export function weather<T extends THREE.MeshStandardMaterial>(m: T, skin: Skin | number = 0.25): T {
  const { dirt = 0.25, ground = false, metal = false, road = false, wall = false, arm = false, bump = 0 } = typeof skin === 'number' ? { dirt: skin } : skin, relief = metal || wall || bump > 0; if (ground) m.userData.ground = true;
  m.onBeforeCompile = s => {
    const fine = !coarse.on, bare1 = coarse.bare, bumps = fine && bump > 0; s.uniforms.uWet = wetness; s.uniforms.uNz = grain; if (ground) Object.assign(s.uniforms, { uMir: mirror.tex, uMirM: mirror.mat, uMirOn: mirror.on, uTime: mirror.t, uSkyK: mirror.sky }); if (road) Object.assign(s.uniforms, { uHole: holeTex, uPit: pitTex });
    // vWP is where the surface is in the world; vNP is where its stains are, which on props and vehicles must travel with them
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vNP;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp=vec4(transformed,1.);
      #ifdef USE_BATCHING
      wp=batchingMatrix*wp;
      #endif
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;
      #endif
      vWP=(modelMatrix*wp).xyz;
      #ifdef USE_INSTANCING
      vNP=transformed;
      #else
      vNP=vWP;
      #endif
      }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP,vNP; uniform float uWet;${ground ? 'uniform sampler2D uMir;uniform mat4 uMirM;uniform float uMirOn,uTime,uSkyK;' : ''}${GRAIN}${road ? NOISE + PIT_HEAD : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float skinH=0.,wallR=0.;vec2 gp=vNP.xz+vNP.y*vec2(.73,.81);float gr;const float DIRT=${dirt.toFixed(2)};${wall || metal ? '' : `{${bump ? 'vec4 q=nz(gp*.13);gr=q.b*.6+q.r*.4;' : bare1 ? `{vec4 q=nz(gp*${ground ? '.057' : '.13'});gr=q.b*.6+q.r*.4;}` : `gr=nz(gp*${ground ? '.031' : '.083'}).b*.6+nz(gp*.37).r*.4;`}diffuseColor.rgb*=1.-DIRT*smoothstep(.42,.95,gr);}`}${road ? (fine ? TAR : '') + PIT : ''}${wall ? (bare1 ? WALL1 : WALL) : ''}
        ${ground ? `float pud=uWet>0.?smoothstep(.62,.84,nz(vWP.xz*.043+.31).r)*uWet:0.; ${road ? 'pud=max(pud,smoothstep(.35,.7,pd)*uWet);' : ''} diffuseColor.rgb*=1.-.38*uWet-.2*pud;` : 'diffuseColor.rgb*=1.-.18*uWet;'}
        ${metal ? (bare1 ? RUST1 : RUST) : ''}${bumps ? `{float f=nz(gp*2.3).g;skinH+=${bump.toFixed(5)}*f;diffuseColor.rgb*=.93+.14*f;wallR+=.12*(gr-.5);}` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${arm ? 'diffuseColor.rgb*=mix(1.,texelRoughness.r,.8);' : ''}roughnessFactor=clamp(roughnessFactor+wallR,.04,1.);${road ? 'roughnessFactor=mix(roughnessFactor,.97,pd);' : ''}${ground ? 'roughnessFactor=mix(roughnessFactor,mix(.5,.06,pud),uWet);' : 'roughnessFactor*=1.-.35*uWet;'}${metal ? 'roughnessFactor=mix(mix(roughnessFactor,.95,rust),.42,bare);' : ''}`);
    if (relief && fine) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{float nd=length(vViewPosition);if(nd<16.)normal=normalize(mix(normal,bumped(normal,-vViewPosition,skinH),smoothstep(16.,5.,nd)));}');
    if (road && !bare1) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(pd+crumb>.01)normal=normalize(mix(normal,normalize((viewMatrix*vec4(pn+vec3(vn(vWP*31.)-.5,0.,vn(vWP*31.+9.)-.5)*crumb,0.)).xyz),clamp(pd*4.+crumb,0.,1.)*(1.-pud)));');
    /* water fills the grain of the tar: a puddle is as flat as glass, and a film of rain takes the edge off every stone. Without this each of them sparkles like a lamp */ if (ground) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', 'normal=normalize(mix(normal,nonPerturbedNormal,max(pud*.985,uWet*.45)));\n#include <clearcoat_normal_fragment_begin>');
    if (metal) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor*(1.-rust),.6,bare);');
    // puddles mirror the street, broken up by falling rain
    if (ground) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight-=max(reflectedLight.directSpecular-1.5,0.)+reflectedLight.indirectSpecular*(1.-uSkyK)*uWet; /* wet ground must not shine brighter than the sky above it */
      if(uMirOn>.5&&uWet>.01){vec3 te=normalize(cameraPosition-vWP);vec4 mq=uMirM*vec4(vWP,1.);vec2 jit=vec2(nz(vWP.xz*.6+uTime*vec2(.31,.17)).g,nz(vWP.zx*.6-uTime*vec2(.23,.29)).g)-.5;float fr=.06+.74*pow(1.-clamp(te.y,0.,1.),3.);
        /* wet tar between the puddles draws every light out into a long streak */ float film=uWet*(1.-pud)*${road ? '(1.-pd)' : '.55'}*(.02+.5*fr);if(film>.012){vec2 at=mq.xy/mq.w;float n=nz(vWP.xz*1.7).g;vec3 st=vec3(0.);for(int i=0;i<4;i++){float k=(float(i)+n)/4.-.4;st+=min(texture2D(uMir,clamp(at+vec2(jit.x*.03,k*k*sign(k)*.62),.002,.998)).rgb,vec3(4.))*(1.-abs(k)*1.1);}outgoingLight+=st*film*(1.12+.75*jit.y);}
        if(pud>.01)outgoingLight=mix(outgoingLight,min(texture2D(uMir,clamp(mq.xy/mq.w+jit*.022,.002,.998)).rgb,vec3(6.)),fr*pud*uWet);}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'w' + [dirt, ground, metal, road, wall, arm, bump, coarse.on, coarse.bare].join(); return m;
}

/** Windows. One flat pane each, but the room behind it is worked out in the shader: back wall, side walls, ceiling, a tube light and curtains, all shifting correctly as you walk past.
 *  The vertex colour is no colour here: red and green are the size of the window over 4 m, blue tells how brightly the room is lit. u counts windows, so each has its own room. */
function paneMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0, emissive: 0xffffff, emissiveIntensity: 1, envMapIntensity: 3 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNz: grain, uTime: mirror.t });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vWN;varying vec2 vPane;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normal;vPane=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP,vWN;varying vec2 vPane;uniform float uTime;${GRAIN}
      float hp(float n){return fract(sin(n*91.7)*4375.85);}`).replace('#include <color_fragment>', `
      vec3 rn=normalize(vWN),rt=cross(vec3(0.,1.,0.),rn),rd=normalize(vWP-cameraPosition);vec2 sz=max(vColor.rg*4.,.2),pu=vec2(fract(vPane.x),vPane.y);float id=floor(vPane.x),r1=hp(id+.3),r2=hp(id+1.7),r3=hp(id+5.1),on=vColor.b;
      vec3 d=vec3(dot(rd,rt),rd.y,max(-dot(rd,rn),.02)),o=vec3((pu.x-.5)*sz.x,(pu.y-1.)*sz.y,0.);float hw=sz.x*.5+.35+r1*.9,top=.38,bot=-min(2.75,sz.y+1.),dep=2.2+r2*1.6;
      float tx=((d.x>0.?hw:-hw)-o.x)/(abs(d.x)<1e-4?1e-4:d.x),ty=((d.y>0.?top:bot)-o.y)/(abs(d.y)<1e-4?1e-4:d.y),tz=dep/d.z,tt=min(tx,min(ty,tz));vec3 q=o+d*tt;
      vec3 wc=mix(mix(vec3(.62,.72,.66),vec3(.8,.7,.52),step(.35,r1)),mix(vec3(.55,.66,.76),vec3(.78,.62,.6),step(.6,r3)),step(.6,r2)),room=wc;
      if(tt==tz){float shelf=step(abs(q.x-(r3-.5)*hw),.42)*step(q.y,-.35);room=mix(room,vec3(.2,.13,.08)*(.6+.4*step(.03,abs(fract(q.y*2.3)-.5))),shelf);float pic=step(abs(q.x+(r1-.4)*hw*1.2),.2)*step(abs(q.y+.35),.16);room=mix(room,vec3(.35,.2+.3*r2,.16),pic*(1.-shelf));}
      else if(tt==ty)room=d.y>0.?vec3(.85):vec3(.3,.24,.19);else room*=.8;
      float fall=1./(1.+.42*dot(q-vec3(0.,top-.2,dep-.25),q-vec3(0.,top-.2,dep-.25)));vec3 lampC=mix(vec3(1.,.56,.2),mix(vec3(.68,.86,1.),vec3(1.,.78,.5),step(.42,r2)),step(.25,r3));float tele=step(.9,r1)*on;lampC=mix(lampC,vec3(.3,.48,1.)*(.45+.55*nz(vec2(uTime*.37,id*.13)).r),tele);
      vec3 glowing=room*lampC*(.22+1.5*fall);if(tt==tz)glowing+=lampC*6.*step(abs(q.x),.55)*step(abs(q.y-top+.17),.03)*(1.-tele);
      // curtains hang just inside, drawn by a different amount in every window
      float cx=o.x+d.x/d.z*.12,drawn=r3<.2?1.:mix(.12,.85,r2),side=abs(cx)/(sz.x*.5),fold=.5+.5*sin(cx*(38.+20.*r1)+sin(cx*11.)*2.),cur=max(step(1.-drawn*.62,side),step(.8,r1)*step(o.y+d.y/d.z*.12,-sz.y*.5))*step(.16,hp(id+9.));vec3 cc=mix(mix(vec3(.62,.2,.16),vec3(.2,.36,.45),step(.33,r2)),mix(vec3(.75,.62,.4),vec3(.36,.45,.28),step(.66,r1)),step(.5,r3))*(.45+.55*fold);
      glowing=mix(glowing,cc*lampC*(.55+.5*fall),cur);room=mix(room*.35,cc*.8,cur);
      vec4 gz=nz(vec2(vWP.x+vWP.z,vWP.y)*.6);float film=smoothstep(.45,1.,gz.r)*.5+.25*smoothstep(.75,.0,pu.y*sz.y);diffuseColor=vec4(mix(room*.2,vec3(.17,.16,.14),film*.55),1.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=.06+.32*film;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=glowing*on*(1.-.45*film);').replace('#include <opaque_fragment>', '/* old panes are never flat enough to throw a torch straight back */ outgoingLight-=max(reflectedLight.directSpecular-1.6,0.);\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'pane'; return m;
}

/** Light that has fallen on something: pools under lamps and shopfronts, halos in dusty air. Added to the picture, never lit itself. */
function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { uOn: mains, fogDensity: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } }, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexColors: true,
    vertexShader: 'varying vec2 vU;varying vec3 vC;varying float vD;void main(){vU=uv;vC=color;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 vU;varying vec3 vC;varying float vD;uniform float uOn,fogDensity;void main(){vec2 q=abs(fract(vU)*2.-1.);float r=length(q),k=pow(max(0.,1.-r),1.7);if(vU.x>1.)k*=smoothstep(8.,30.,vD);gl_FragColor=vec4(vC*k*uOn*exp(-fogDensity*fogDensity*vD*vD),1.);}' });
}

const means = new Map<THREE.Texture, THREE.Color>();
/** Mean colour of a surface in linear light, or null while its texture is still loading. */
export function averageColor(m: THREE.MeshStandardMaterial): THREE.Color | null {
  if (!m.map) return new THREE.Color(1, 1, 1); const have = means.get(m.map); if (have) return have; const mean = m.map.userData.mean as [number, number, number] | undefined; if (mean) { const c = new THREE.Color().setRGB(...mean, THREE.SRGBColorSpace); means.set(m.map, c); return c; } if (!(m.map.version > 0)) return null; const im = m.map.image as (CanvasImageSource & { width?: number }) | undefined; if (!im?.width) return null;
  const n = 16, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, sum = new THREE.Color(0, 0, 0), t = new THREE.Color(); for (let i = 0; i < d.length; i += 4) sum.add(t.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); sum.multiplyScalar(1 / (n * n)); means.set(m.map, sum); return sum;
}

export function makeMaterials(a: Assets): Record<Mat, THREE.MeshStandardMaterial> {
  /** Scanned surface with colour, relief, roughness and shade in its joints. */
  const pbr = (n: string, o: THREE.MeshStandardMaterialParameters = {}, skin: Skin = {}, ns = 1) => weather(new THREE.MeshStandardMaterial({ map: a.texture(n + '_diff.webp', { srgb: true }), normalMap: a.texture(n + '_nor.webp'), roughnessMap: a.texture(n + '_arm.webp'), roughness: 1, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(ns, ns), ...o }), { arm: true, ...skin });
  /** These scans were taken of damp surfaces; `rough` dries them. */
  const acg = (n: string, skin: Skin, ns = 1, rough = 1) => weather(new THREE.MeshStandardMaterial({ map: a.texture(n + '_diff.webp', { srgb: true }), normalMap: a.texture(n + '_nor.webp'), roughnessMap: a.texture(n + '_rough.webp'), roughness: rough, metalness: 0, vertexColors: true, normalScale: new THREE.Vector2(ns, ns) }), skin);
  const sign = a.sheet(makeSignAtlas(a.fine ? 4096 : 2048)), goods = a.sheet(paintWares(a.fine ? 4096 : 2048)), grille = makeGrille(), stuff = decalSheet(a), street = a.sheet(paintStreet(a.fine ? 2048 : 1024));
  return {
    asphalt: acg('Asphalt026C', { dirt: 0.34, ground: true, road: true }, 1, 1.9), lane: pbr('worn_asphalt', {}, { dirt: 0.35, ground: true, road: true }), paver: pbr('brick_pavement_02', {}, { dirt: 0.4, ground: true }), dirt: pbr('dirt', {}, { ground: true }), grass: pbr('sparse_grass', {}, { ground: true }), tile: pbr('concrete_pavement', {}, { dirt: 0.35, ground: true }),
    concrete: acg('Concrete034', { dirt: 0.42, bump: 0.0011 }, 1.2, 1.6), plasterA: pbr('plastered_wall', {}, { dirt: 0.2, wall: true }, 0.8), plasterB: pbr('painted_plaster_wall', {}, { dirt: 0.2, wall: true }, 0.8), plasterC: pbr('blue_plaster_weathered', {}, { dirt: 0.2, wall: true }, 0.9), moss: pbr('worn_mossy_plasterwall', {}, { dirt: 0.2, wall: true }), brick: pbr('red_brick_03', {}, { dirt: 0.35 }, 1.2), roof: pbr('roof_07', {}, { dirt: 0.3 }, 1.2),
    shutter: pbr('painted_metal_shutter', { metalness: 0.25 }, { dirt: 0.3, metal: true }), tin: pbr('corrugated_iron', { metalness: 0.55, side: THREE.DoubleSide }, { dirt: 0.35, metal: true }), wood: pbr('wood_planks_dirt', {}, { dirt: 0.25 }), metal: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), { dirt: 0.3, metal: true }),
    flat: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), { dirt: 0.26, bump: 0.0009 }), gloss: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.35 }), { dirt: 0.24, bump: 0.0002 }), paint: weather(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25 }), 0.2),
    cloth: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { dirt: 0.3, bump: 0.0014 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2, envMapIntensity: 2 }), pane: paneMaterial(),
    sign: weather(new THREE.MeshStandardMaterial({ map: sign, color: '#c9c2b4', emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.6, vertexColors: true }), 0.4), goods: new THREE.MeshStandardMaterial({ map: goods, color: '#a9a398', emissiveMap: goods, emissive: 0xffddaa, emissiveIntensity: 0.22, roughness: 0.8, vertexColors: true }),
    grille: weather(new THREE.MeshStandardMaterial({ map: grille, alphaTest: 0.45, roughness: 0.55, metalness: 0.4, vertexColors: true, side: THREE.DoubleSide }), { dirt: 0.3, metal: true }), lit: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.5 }),
    decal: stuff, mark: markMaterial(), glow: glowMaterial() as unknown as THREE.MeshStandardMaterial, craft: craftMaterial(street), stall: craftMaterial(street, true),
  };
}
/** Road paint, rubbed away by traffic until the tar shows through. */
function markMaterial() { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); weather(m, { dirt: 0.35 }); const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `{/* how far the nearest edge is, in metres: uv runs from -1 to 1 across every line */ vec2 gx=dFdx(vWP.xz),gy=dFdy(vWP.xz),ux=dFdx(vMark),uy=dFdy(vMark);vec2 e2=(1.-abs(vMark))*vec2(length(gx*uy.y-gy*ux.y),length(gy*ux.x-gx*uy.x))/max(abs(ux.x*uy.y-ux.y*uy.x),1e-12);float edge=min(e2.x,e2.y);
        vec4 k=nz(vWP.xz*.083),j=nz(vWP.xz*.71+.3),f=nz(vWP.xz*3.9);float near_=smoothstep(26.,7.,length(vViewPosition)),stone=mix(.5,f.g*.82+nz(vWP.zx*1.7).g*.18,near_);
        /* wheels rub it off the stones that stand out, most where they pass, and crumble it from the edges inwards */ float worn=.16+.42*k.r*k.r+.2*j.r*j.b+.5*smoothstep(.045,.0,edge-.02*j.g)*(.3+j.r),left=smoothstep(-.2,.2,stone-worn*.8+.06)*(.88-.3*k.b*j.r);
        diffuseColor.rgb*=(.5+.16*j.r+.08*f.r)*(1.-.16*uWet);diffuseColor.a*=left*smoothstep(.0,.04,k.a+j.r*.05)*smoothstep(0.,.012,edge);roughnessFactor_=mix(.86,.4,uWet);}\n#include <alphatest_fragment>`).replace('#include <common>', '#include <common>\nvarying vec2 vMark;float roughnessFactor_=.86;').replace('#include <lights_physical_fragment>', 'roughnessFactor=roughnessFactor_;\n#include <lights_physical_fragment>'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMark;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMark=uv;'); }; m.customProgramCacheKey = () => 'mark' + coarse.on; return m; }
