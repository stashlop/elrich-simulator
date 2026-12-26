import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANIM } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import type { Assets } from '../assets/Assets';
import { Kit, type Part } from '../world/GeoBuilder';
import { clipFor } from '../animations/clips';
import { restful } from './animal';
import { hairGeometry } from './hair';

export interface AvatarOpts { female?: boolean; lod?: boolean; face?: number; saree?: boolean }
const SKIN = ['#ffffff', '#fff1e2', '#d9b79c', '#b58c70'];

/** Rest-pose sculpting: one base mesh becomes many different people. Runs once per variant, results are cached. */
function sculpt(p: THREE.Vector3, build: number, f: number[], s: number, armY: number) {
  const ax = Math.abs(p.x), sg = Math.sign(p.x), arm = THREE.MathUtils.smoothstep(ax, 0.2, 0.3), y = p.y / s;
  const slim = [0.84, 0.94, 1.06][build] ?? 1; if (y > 1.2 && ax > 0.2 && y < 1.6) { p.y = armY + (p.y - armY) * THREE.MathUtils.lerp(1, slim, arm * (1 - THREE.MathUtils.smoothstep(ax, 0.62, 0.72))); p.z *= THREE.MathUtils.lerp(1, slim, arm * (1 - THREE.MathUtils.smoothstep(ax, 0.62, 0.72))); }
  if (y > 0.8 && y < 1.5 && ax < 0.32) { const k = THREE.MathUtils.smoothstep(y, 0.8, 1.0) * (1 - THREE.MathUtils.smoothstep(y, 1.32, 1.5)) * (1 - arm); p.x *= 1 + ([-0.09, -0.02, 0.09][build] ?? 0) * k; if (build === 2) p.z += Math.exp(-(((y - 1.08) / 0.15) ** 2)) * 0.085 * THREE.MathUtils.smoothstep(p.z, -0.03, 0.1) * k; else p.z *= 1 - (build ? 0.02 : 0.07) * k; }
  if (y < 0.8 && y > 0.12) { const c = 0.105 * sg; p.x = c + (p.x - c) * ([0.88, 0.96, 1.04][build] ?? 1); }
  if (y > 1.5) { const jaw = 1 - THREE.MathUtils.smoothstep(y, 1.6, 1.69), top = THREE.MathUtils.smoothstep(y, 1.6, 1.7); p.x *= 1 + f[0] * 0.09 * jaw + f[1] * 0.045 * top; p.y += (y - 1.6) * f[2] * 0.05; p.z += f[3] * 0.007 * jaw * THREE.MathUtils.smoothstep(p.z, 0.04, 0.09) + Math.exp(-(((y - 1.665) / 0.022) ** 2) - (p.x / 0.02) ** 2) * f[4] * 0.008 * (p.z > 0.05 ? 1 : 0); }
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function variant(key: string, g: THREE.BufferGeometry, build: number, face: number, s: number, armY: number, vest = false) {
  let q = geoCache.get(key); if (q) return q; q = g.clone(); const f = [0, 1, 2, 3, 4].map(i => Math.sin(face * 12.9898 + i * 78.233) * 0.95); const P = q.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); q.setAttribute('rest', P.clone());
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (vest) { const k = 1 - 0.09 * THREE.MathUtils.smoothstep(Math.abs(v.x), 0.21, 0.3); v.y = 1.447 + (v.y - 1.447) * k; v.z = -0.078 + (v.z + 0.078) * k; } sculpt(v, build, f, s, armY); P.setXYZ(i, v.x, v.y, v.z); } geoCache.set(key, q); return q;
}

const matCache = new Map<string, THREE.Material>();
/** Cloth shader: stripes, checks, plackets, seams and folds are drawn from the rest position, so they never swim. */
function cloth(a: Assets, kind: string, base: string, accent: string, pattern: number, s: number, tone = 0): THREE.Material {
  const key = [kind, base, accent, pattern, s, tone].join(); let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined; if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: base, roughness: kind === 'Shoes' ? 0.55 : 0.88, side: THREE.DoubleSide, normalMap: a.texture('Fabric048_nor.webp'), normalScale: new THREE.Vector2(0.5, 0.5) }); const ac = new THREE.Color(accent);
  m.onBeforeCompile = sh => {
    sh.uniforms.uA = { value: ac }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv*=9.;\n#endif');
    const P: Record<number, string> = { 1: 'k=smoothstep(.47,.5,abs(fract(R.y*11.)-.5)+.12);', 2: 'k=max(step(.86,fract(R.x*13.+R.y*.0)),step(.86,fract(R.y*13.)))*.75; k=max(k,step(.94,fract(R.y*13.+.35))*.5)*.62;', 3: 'k=step(1.24,R.y)*step(R.y,1.33);', 4: 'vec2 q=fract(vec2(R.x,R.y)*15.)-.5; k=smoothstep(.2,.15,length(q))*.8;', /* a house spider on its thread over city blocks */ 5: `if(R.z>0.&&abs(R.x)<.125&&R.y>1.19&&R.y<1.44){ float i=floor(R.x*34.+.5),h=1.29+.12*fract(sin(i*37.7)*91.3),f=abs(fract(R.x*34.+.5)-.5); vec2 w=fract(vec2(R.x*102.,R.y*70.)); if(R.y<h) k=max(max(step(.42,f),step(h-.004,R.y)),step(.3,w.x)*step(w.x,.7)*step(.35,w.y)*step(w.y,.75)*step(R.y,h-.012)*step(.45,fract(sin(floor(R.y*70.)*12.9+i*7.1)*43.7)));  k*=.8; }
        if(R.z>0.&&abs(R.x)<.13&&R.y>1.17&&R.y<1.44){ vec2 q=vec2(abs(R.x),R.y-1.33); float d=length(q*vec2(1.,.72)+vec2(0.,.022))-.017; d=min(d,length(q-vec2(0.,.012))-.012); d=min(d,min(sg(q,vec2(.006,.016),vec2(.045,.062)),sg(q,vec2(.045,.062),vec2(.062,.022)))-.0022); d=min(d,min(sg(q,vec2(.008,.012),vec2(.062,.038)),sg(q,vec2(.062,.038),vec2(.09,-.02)))-.0022); d=min(d,min(sg(q,vec2(.008,.006),vec2(.058,.006)),sg(q,vec2(.058,.006),vec2(.078,-.062)))-.0022); d=min(d,min(sg(q,vec2(.006,.0),vec2(.036,-.03)),sg(q,vec2(.036,-.03),vec2(.044,-.098)))-.0022); if(R.y>1.335) d=min(d,abs(R.x)-.0008); if(d<.0042){ k=0.; c=d<0.?vec3(.022,.03,.13):vec3(.9,.93,.95); } }`,
      /* round-shouldered hexagon with a 7, for the 7 km walk */ 6: 'if(R.z>0.){ vec2 p=vec2(R.x,R.y-1.297)/.128,q=abs(p); float h=max(q.x*.866+q.y*.5,q.y); if(h<1.){ float s=max(step(.86,h),max(step(q.x,.44)*step(.3,p.y)*step(p.y,.56),step(sg(p,vec2(.3,.43),vec2(-.14,-.52)),.14)*step(-.58,p.y)*step(p.y,.56))); c=mix(uA,vec3(.88,.58,.03),s); } }',
      /* waffle knit */ 7: 'float wf=1.-smoothstep(.25,.7,fwidth(R.y*95.)); c*=1.-.3*wf*step(.68,max(fract(R.x*95.),fract(R.y*95.)));',
      /* slanted shoulder seams */ 8: 'if(R.y>1.33&&R.y<1.53&&abs(abs(R.x)-(.1+(1.5-R.y)*.62))<.003) seam=1.;', 9: 'k=smoothstep(.0,.012,.075-abs(R.y-1.2-(R.x*1.05)*(R.z>0.?1.:-1.)))*step(abs(R.x),.24);' };
    const D: Record<string, string> = {
      Vest: `float nk=length(vec2(R.x,R.z+.02)); if(R.y>1.44&&nk<.112) seam=.5; float ed=abs(R.x)-(.192+.05*smoothstep(1.4,1.54,R.y)); if(abs(R.x)>.287) discard; if(ed>0.) c=vec3(${VEST_SKIN[tone]}); else if(ed>-.006) seam=.6; seam=max(seam,step(abs(R.y-.925),.003));`,
      TShirt: 'float nk=length(vec2(R.x,R.z+.02)); if(R.y>1.44&&nk<.112) c*=.86; seam=max(seam,step(abs(R.y-.925),.003));',
      Shirt: 'float nk=length(vec2(R.x,R.z+.02)); if(R.z>0.&&abs(R.x)<.017&&R.y<1.5){c*=1.08; seam=step(.013,abs(R.x)); vec2 b=vec2(R.x,fract(R.y*9.)/9.-.055); if(length(b)<.006) c=vec3(.92,.9,.84);} if(nk<.125&&R.y>1.43) c*=1.12; if(R.z>.05&&R.x>.05&&R.x<.13&&R.y>1.2&&R.y<1.31){ if(R.x<.053||R.x>.127||R.y<1.204||R.y>1.302) seam=1.; }',
      Hoodie: 'if(R.z>0.&&abs(R.x)<.13&&R.y>.98&&R.y<1.13){ if(abs(R.x)>.124||R.y>1.123) seam=1.; c*=.95;} if(R.y<.955||abs(R.x)>.63) c*=.82; if(R.z>.03&&abs(abs(R.x)-.028)<.005&&R.y>1.27&&R.y<1.45) c=vec3(.93,.91,.86);',
      Jeans: 'c*=.86+.25*smoothstep(.05,.0,abs(abs(R.x)-.11))*step(.0,R.z)*smoothstep(.95,.5,R.y); if(abs(abs(R.x)-.2)<.004) seam=1.; if(R.y>.965) {c*=.7;} if(R.z>0.&&abs(R.x)<.004&&R.y>.86) seam=1.; if(R.z<0.&&abs(R.x)>.04&&abs(R.x)<.14&&R.y>.82&&R.y<.94&&(abs(R.x)<.044||abs(R.x)>.136||R.y<.824)) seam=1.;',
      Shoes: 'if(R.y<.028) c=vec3(.8,.79,.76); else if(R.z>.02&&R.y>.05&&fract(R.z*38.)<.3&&abs(abs(R.x)-.1)<.03) c=vec3(.95); else if(R.y>.095) c=uA*.6;', KurtaTail: 'if(R.y<.6) k=1.; if(abs(R.x)<.02&&R.z>0.) c*=1.1;', SareeSkirt: 'if(R.y<.16) k=1.; if(R.y>.145&&R.y<.17) c=vec3(.86,.68,.25); c*=.88+.12*sin(atan(R.x,R.z)*22.);', Salwar: '', Shorts: 'if(abs(abs(R.x)-.2)<.012) k=1.;' };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform vec3 uA; float sg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 R=vec3(vR.x,vR.y/${s.toFixed(3)},vR.z); vec3 c=diffuseColor.rgb; float k=0.,seam=0.; ${P[pattern] || ''} ${kind === 'KurtaTail' || kind === 'SareeSkirt' ? D[kind] : ''} c=mix(c,uA,k); ${kind === 'KurtaTail' || kind === 'SareeSkirt' ? '' : D[kind] || ''}
        c*=1.-.45*seam; float fo=sin(R.y*37.+R.x*21.+sin(R.x*33.)*2.)*sin(R.z*29.+R.y*13.); c*=.965+.05*fo; diffuseColor.rgb=c; }`);
    if (kind === 'Vest') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(abs(vR.x)>.192+.05*smoothstep(1.4,1.54,vR.y)) normal=nonPerturbedNormal;');
  }; m.customProgramCacheKey = () => 'cloth' + kind + pattern + s + tone; matCache.set(key, m); return m;
}
/** The character model's own textures are laid out from the top left. */
function own(a: Assets, file: string, srgb = false) { const t = a.texture(file, { srgb, repeat: false }); if (t.flipY) { t.flipY = false; if (t.image) t.needsUpdate = true; } return t; }
function plain(key: string, make: () => THREE.Material) { let m = matCache.get(key); if (!m) matCache.set(key, m = make()); return m; }
/** Stubble (2), a light moustache (3) and a short full beard (4) are drawn on the skin. */
const full = (k: number, up: number) => `float ax=abs(vS.x),lip=smoothstep(.8,1.1,length(vec2(vS.x/.026,(vS.y-1.6225)/.0085))),top=mix(1.647,${up.toFixed(3)},smoothstep(.034,.062,ax)); fz=${k.toFixed(2)}*lip*smoothstep(1.556,1.572,vS.y)*(1.-smoothstep(top-.008,top+.004,vS.y))*smoothstep(-.004,.012,vS.z);`;
const FUZZ: Record<number, string> = { 2: full(0.5, 1.662), 4: full(0.94, 1.69), 3: 'fz=.55*(1.-smoothstep(.022,.034,abs(vS.x)))*smoothstep(1.628,1.632,vS.y)*(1.-smoothstep(1.641,1.649,vS.y))*step(.05,vS.z)+.22*(1.-smoothstep(.012,.024,abs(vS.x)))*(1.-smoothstep(1.592,1.602,vS.y))*step(1.572,vS.y)*step(.05,vS.z);' };
function skinMat(a: Assets, female: boolean, tone: number, fuzz = 0): THREE.Material { const F = FUZZ[fuzz]; if (F && !female) return plain('fuzz' + tone + fuzz, () => { const m = (skinMat(a, false, tone) as THREE.MeshStandardMaterial).clone(); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=rest;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS;').replace('#include <map_fragment>', `#include <map_fragment>\n{ float fz=0.; ${F} diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.013,.011),fz); }`); }; m.customProgramCacheKey = () => 'fuzz' + fuzz; return m; });
  const n = female ? 'female' : 'male'; return plain('skin' + n + tone, () => new THREE.MeshStandardMaterial({ map: own(a, female ? 'skin_female.webp' : tone === 0 ? 'skin_male.webp' : 'skin_male_dark.webp', true), normalMap: own(a, `skin_${n}_nor.webp`), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.62, color: SKIN[tone] })); }

/** Upper-arm colour under a sleeveless top, per skin tone (linear). */
const VEST_SKIN = ['.52,.30,.20', '.38,.155,.07', '.25,.11,.052', '.17,.07,.033'];
const caps = new Map<string, Part[]>();
/** The same cap worn backwards, with the strap buckle over the forehead. */
function capBack(c: string) { let p = caps.get('b' + c); if (p) return p; const flip = new THREE.Matrix4().makeRotationY(Math.PI); flip.setPosition(0, 0, -0.004); const g = new Kit(); g.box(0, 1.748, 0.122, 0.022, 0.012, 0.005, '#c9ccd0', 'gloss', [-0.1, 0, 0]); p = [...capFor(c).map(q => ({ geometry: q.geometry.clone().applyMatrix4(flip), material: q.material })), ...g.parts(AM)]; caps.set('b' + c, p); return p; }
/** Cotton cap with a stitched crown and curved brim. */
function capFor(c: string) { let p = caps.get(c); if (p) return p; const g = new Kit(), dome = new THREE.SphereGeometry(0.112, 20, 10, 0, 7, 0, 1.62); g.add(dome, c, new THREE.Matrix4().makeScale(0.88, 0.98, 1.08).setPosition(0, 1.728, 0.004)); g.ball(0, 1.839, 0.004, 0.011, '#2a2622'); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.5; g.box(Math.sin(a) * 0.088, 1.722 - Math.abs(a) * 0.012, 0.115 + Math.cos(a) * 0.045, 0.026, 0.009, 0.085, c, 'flat', [0.16, a * 0.5, 0]); } caps.set(c, p = g.parts(AM)); return p; }
/** Steel hand torch pointing along +z, gripped at the origin. */
let torchParts: Part[] | null = null; const LENS = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.2, 4.6) });
function torchModel() { if (!torchParts) { const k = new Kit(), R: [number, number, number] = [Math.PI / 2, 0, 0]; k.cyl(0, 0, 0, 0.017, 0.017, 0.15, '#2b3138', 'gloss', R).cyl(0, 0, -0.08, 0.019, 0.019, 0.014, '#b9402c', 'gloss', R).cyl(0, 0, 0.092, 0.031, 0.018, 0.045, '#aeb4b8', 'gloss', R, 18).cyl(0, 0, 0.12, 0.032, 0.032, 0.014, '#2b3138', 'gloss', R, 18).box(0, 0.019, 0.03, 0.01, 0.006, 0.02, '#b9402c'); torchParts = [...k.parts(AM), { geometry: new THREE.CircleGeometry(0.027, 18).translate(0, 0, 0.128), material: LENS }]; } const g = new THREE.Group(); for (const p of torchParts) g.add(new THREE.Mesh(p.geometry, p.material)); g.rotation.order = 'YXZ'; return g; }
/** Poses in which the torch arm is raised; anything else keeps its own animation. */
const ARM = new Set<number>([ANIM.idle, ANIM.walk, ANIM.jog, ANIM.sprint, ANIM.crouchIdle, ANIM.crouchWalk, ANIM.jump, ANIM.tired]);
const A1 = new THREE.Vector3(), A2 = new THREE.Vector3(), A3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q0 = new THREE.Quaternion();
/** Turns a bone so that its child lies in the wanted world direction. */
function pointBone(b: THREE.Bone, child: THREE.Bone, want: THREE.Vector3, k: number) { b.getWorldPosition(A1); child.getWorldPosition(A2).sub(A1).normalize(); Q1.setFromUnitVectors(A2, want.normalize()); Q1.slerpQuaternions(Q0, Q1.clone(), k); b.getWorldQuaternion(Q2); b.parent!.getWorldQuaternion(Q3).invert(); b.quaternion.copy(Q3.multiply(Q1).multiply(Q2)); b.updateWorldMatrix(false, true); }
let accessories: { glasses: Part[]; dark: Part[]; bag: Part[]; stud: Part[] } | null = null;
const AM = /* accessory materials */ { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 }) };
function acc() {
  if (accessories) return accessories; const specs = (dark: boolean) => { const g = new Kit(); for (const s of [-1, 1]) { g.torus(s * 0.034, 1.697, 0.108, 0.023, dark ? 0.0018 : 0.0028, '#191919', [0, s * 0.2, 0], 'gloss'); g.cyl(s * 0.034, 1.697, 0.107, 0.022, 0.022, 0.002, dark ? '#1c1a1c' : '#3a464c', dark ? 'gloss' : 'glass', [Math.PI / 2, 0, -s * 0.2], 16); g.tube([[s * 0.057, 1.7, 0.1], [s * 0.076, 1.703, 0.05], [s * 0.078, 1.698, -0.005]], 0.0026, '#191919', 'gloss', 8); } g.box(0, 1.7, 0.112, 0.022, 0.004, 0.004, '#191919', 'gloss'); const p = g.parts(AM); if (dark) for (const q of p) q.geometry.translate(0, -1.697, 0).scale(1.04, 0.74, 1).translate(0, 1.694, 0); return p; };
  const b = new Kit(), C = '#20242c', D = '#2c3f9e'; const body = new THREE.CapsuleGeometry(0.135, 0.2, 6, 14); b.add(body, C, new THREE.Matrix4().makeScale(1.05, 1, 0.62).setPosition(0, 1.24, -0.225)); b.add(new THREE.CapsuleGeometry(0.095, 0.08, 5, 12), D, new THREE.Matrix4().makeScale(1.05, 0.9, 0.5).setPosition(0, 1.14, -0.305)); b.tube([[-0.1, 1.33, -0.29], [0, 1.4, -0.31], [0.1, 1.33, -0.29]], 0.005, '#d8d2c2', 'flat', 10); b.torus(0, 1.46, -0.2, 0.03, 0.007, '#1c242c', [0, 0, 0]);
  for (const s of [-1, 1]) b.tube([[s * 0.085, 1.45, -0.17], [s * 0.115, 1.515, -0.06], [s * 0.112, 1.45, 0.075], [s * 0.118, 1.3, 0.108], [s * 0.15, 1.17, 0.04], [s * 0.12, 1.12, -0.15]], 0.014, '#1d262f', 'flat', 20); const e = new Kit(); for (const s of [-1, 1]) e.ball(s * 0.087, 1.662, -0.006, 0.0042, '#e8ecf0', 'gloss'); return accessories = { glasses: specs(false), dark: specs(true), bag: b.parts(AM), stud: e.parts(AM) };
}

function plainGeo(g: THREE.BufferGeometry) { const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['rest', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) { const s = g.getAttribute(k) as THREE.BufferAttribute, c = s.count, a = k === 'skinIndex' ? new Uint16Array(c * n) : new Float32Array(c * n); for (let i = 0; i < c; i++) for (let j = 0; j < n; j++) a[i * n + j] = s.getComponent(i, j); o.setAttribute(k, new THREE.BufferAttribute(a, n)); } o.setIndex(Array.from(g.index!.array)); return o; }
export class Avatar {
  readonly root = restful(new THREE.Group()); readonly mixer: THREE.AnimationMixer; private actions = new Map<string, THREE.AnimationAction>(); private cur = ''; readonly bones = new Map<string, THREE.Bone>(); anim = -1; readonly height: number; meshes: THREE.SkinnedMesh[] = []; private onHead: THREE.Mesh[] = []; private fp: { value: number } | null = null;
  constructor(private a: Assets, look: Look, readonly o: AvatarOpts = {}) {
    const sex = o.female ? 'female' : 'male', gl = a.models.get(`char_${sex}${o.lod ? '_lod' : ''}`) ?? a.models.get('char_male')!; const s = o.female ? 1.7666 / 1.81 : 1; this.height = 1.81 * s;
    const top = ['TShirt', 'Shirt', 'Hoodie', 'Shirt', 'TShirt'][look.top] ?? 'TShirt', bottom = o.saree ? 'SareeSkirt' : ['Jeans', 'Shorts', 'Salwar'][look.bottom] ?? 'Jeans'; const hair = o.female ? ['Hair_Long', 'Hair_Buns', 'Hair_Long'][look.hair] ?? 'Hair_Long' : ['Hair_SimpleParted'][look.hair] ?? 'Hair_Buzzed';
    const want = new Set(['Eyes', 'Eyebrows', 'Skin_Head', top === 'TShirt' ? 'Skin_Arms' : 'Skin_Hands', top, bottom, 'Shoes']); if (hair) want.add(hair); if (look.beard === 1 && !o.female) want.add('Hair_Beard'); if (look.top === 3 && !o.saree) want.add('KurtaTail'); if (bottom === 'Shorts') want.add('Skin_Legs');
    const scene = skClone(gl.scene), rm: THREE.Object3D[] = []; scene.traverse(q => { if ((q as THREE.Bone).isBone) this.bones.set(q.name, q as THREE.Bone); const m = q as THREE.SkinnedMesh; if (!m.isMesh) return; const n = m.name.replace(/\.\d+$/, ''); if (!want.has(n)) { rm.push(m); return; }
      const vest = look.top === 4 && n === top; m.geometry = variant([sex, o.lod ? 1 : 0, n, look.build, o.face ?? 0, vest].join(), m.geometry, look.build, o.face ?? 0, s, 1.447 * s, vest); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.meshes.push(m);
      if (n.startsWith('Skin')) m.material = skinMat(a, !!o.female, look.skin, look.beard); else if (n === 'Eyes') m.material = plain('eye', () => new THREE.MeshStandardMaterial({ map: own(a, 'eye.webp', true), roughness: 0.18 })); else if (n.startsWith('Hair') || n === 'Eyebrows') { const short = look.hair > 5; m.material = plain('hair' + look.hairColor + short, () => new THREE.MeshStandardMaterial({ color: look.hairColor, roughness: short ? 0.95 : 0.5, normalMap: a.texture('hair_1_normal.webp'), side: THREE.DoubleSide })); }
      else m.material = cloth(a, vest ? 'Vest' : n, n === top || n === 'KurtaTail' ? look.topColor : n === 'Shoes' ? look.shoeColor : o.saree ? look.topAccent : look.bottomColor, n === 'SareeSkirt' ? look.topColor : look.topAccent, n === top || n === 'KurtaTail' ? look.pattern : 0, s, vest ? look.skin : 0); });
    rm.forEach(q => q.removeFromParent()); this.join([sex, o.lod ? 1 : 0, look.build, o.face ?? 0].join()); this.root.add(scene); this.root.updateMatrixWorld(true);
    const hg = o.female ? null : hairGeometry(look.hair); if (hg) this.attach('Head', [{ geometry: hg, material: plain('locks' + look.hairColor, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hairColor).multiplyScalar(1.5), vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })) }]);
    if (look.glasses) this.attach('Head', look.glasses === 2 ? acc().dark : acc().glasses); if (look.who === 2) this.attach('Head', acc().stud); if (look.hair === 7 && !o.female) this.attach('Head', capBack(look.topAccent)); if (look.bag) this.attach('spine_03', acc().bag); if (look.hair === 2 && !o.female) this.attach('Head', capFor(look.topAccent));
    this.mixer = new THREE.AnimationMixer(scene); this.play(ANIM.idle, 0, 0); this.mixer.update(Math.random() * 2);
  }
  /** One skeleton (one bone texture) per person, and one mesh per material. */
  private join(key: string) {
    const by = new Map<THREE.Material, THREE.SkinnedMesh[]>(); for (const m of this.meshes) { const l = by.get(m.material as THREE.Material); if (l) l.push(m); else by.set(m.material as THREE.Material, [m]); } this.meshes = [];
    for (const l of by.values()) { const m = l[0]; if (l.length > 1) { const k = 'join' + key + l.map(q => q.name).join(); let g = geoCache.get(k); if (!g) { const same = l.map(q => plainGeo(q.geometry)); g = mergeGeometries(same) ?? undefined; if (g) geoCache.set(k, g); } if (g) { m.geometry = g; l.slice(1).forEach(q => q.removeFromParent()); this.meshes.push(m); continue; } } this.meshes.push(...l); }
    const sk = this.meshes[0].skeleton; for (const m of this.meshes) if (m.skeleton !== sk && m.skeleton.bones.length === sk.bones.length) m.bind(sk, m.bindMatrix);
  }
  /** The player's own body seen through its own eyes: head and neck are left out of the picture but keep their shadow. */
  first(on: boolean) { this.root.userData.own = on;
    if (!on && !this.fp) return; if (!this.fp) { const u = this.fp = { value: 0 }; for (const m of this.meshes) { const src = m.material as THREE.MeshStandardMaterial, c = src.clone(), key = src.customProgramCacheKey() + 'own'; c.onBeforeCompile = (sh, r) => { src.onBeforeCompile(sh, r); sh.uniforms.uOwn = u; const has = sh.vertexShader.includes('attribute vec3 rest'); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${has ? '' : 'attribute vec3 rest;'} varying vec3 vOwn;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn=rest;'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vOwn; uniform float uOwn;\nvoid main() {\nif(uOwn>.5&&vOwn.y>1.36&&abs(vOwn.x)<.2) discard;'); }; c.customProgramCacheKey = () => key; m.material = c; } }
    if (this.fp.value === +on) return; this.fp.value = +on; for (const m of this.onHead) m.visible = !on;
  }
  /** Eyes cost a draw call each and are invisible from afar. */
  detail(on: boolean) { for (const m of this.meshes) if (m.name === 'Eyes') m.visible = on; }
  /** Pins a prop, modelled around a standing person, to a bone. Call before moving the avatar. */
  attach(bone: string, parts: Part[]) { const b = this.bones.get(bone); if (!b) return; const inv = b.matrixWorld.clone().invert(); for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.applyMatrix4(inv); m.castShadow = true; b.add(m); if (bone === 'Head') this.onHead.push(m); } }
  /** Cross-fades to the clip for a network animation id and matches the stride to the real speed. */
  play(id: number, speed: number, fade = 0.2) {
    const c = clipFor(id, speed); this.anim = id; let act = this.actions.get(c.name); if (!act) { const clip = this.a.clips.find(q => q.name === c.name); if (!clip) return; act = this.mixer.clipAction(clip); this.actions.set(c.name, act); if (!c.loop) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; } }
    act.timeScale = c.scale; if (this.cur === c.name) return; const old = this.actions.get(this.cur); this.cur = c.name; act.reset().setEffectiveWeight(1).play(); if (old) act.crossFadeFrom(old, fade, false);
  }
  /** Where the torch points, relative to the body; null when it is off or put away. */
  torch: { yaw: number; pitch: number } | null = null; readonly tip = new THREE.Vector3(); /** First person: the eyes, measured from the feet. */ readonly eye = new THREE.Vector3(0, 1.64, 0); readonly beam = new THREE.Vector3(); private lamp: THREE.Group | null = null; private hold = 0; private saved: [THREE.Bone, THREE.Quaternion][] = [];
  update(dt: number) { for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.length = 0; this.mixer.update(dt); if (this.torch || this.hold > 0) this.holdTorch(dt); }
  private holdTorch(dt: number) {
    const T = this.torch, U = this.bones.get('upperarm_r'), L = this.bones.get('lowerarm_r'), H = this.bones.get('hand_r'); if (!U || !L || !H) return; this.hold += ((T && ARM.has(this.anim) ? 1 : 0) - this.hold) * Math.min(1, dt * 9); if (!T && this.hold < 0.02) this.hold = 0; U.updateWorldMatrix(true, true);
    const ry = this.root.rotation.y, a = ry + Math.max(-0.9, Math.min(0.9, T?.yaw ?? 0)), fx = Math.sin(a), fz = Math.cos(a), rx = -Math.cos(ry), rz = Math.sin(ry); if (this.hold > 0) { this.saved.push([U, U.quaternion.clone()], [L, L.quaternion.clone()]);
      if (this.fp?.value) { // two-bone reach: the hand stays at the same place in the picture whatever the body is doing
        const P = T?.pitch ?? 0, c = Math.cos(P), s = Math.sin(P), at = (f: number, u: number, r: number) => { const h = f * c + u * s; return new THREE.Vector3(fx * h + rx * r, u * c - f * s, fz * h + rz * r); };
        const S = U.getWorldPosition(new THREE.Vector3()), E = L.getWorldPosition(new THREE.Vector3()), W = H.getWorldPosition(new THREE.Vector3()), a1 = S.distanceTo(E), a2 = E.distanceTo(W), D = at(0.44, -0.27, 0.2).add(this.eye).add(this.root.position).sub(S), d = Math.min(D.length(), (a1 + a2) * 0.995); D.normalize();
        const cs = Math.max(-1, Math.min(1, (a1 * a1 + d * d - a2 * a2) / (2 * a1 * d))), pole = at(-0.1, -1, 0.35); pole.addScaledVector(D, -pole.dot(D)).normalize(); const elbow = D.clone().multiplyScalar(a1 * cs).addScaledVector(pole, a1 * Math.sqrt(1 - cs * cs)); pointBone(U, L, elbow.clone(), this.hold); pointBone(L, H, D.multiplyScalar(d).sub(elbow), this.hold); }
      else { pointBone(U, L, A3.set(fx * 0.22 + rx * 0.2, -0.95, fz * 0.22 + rz * 0.2), this.hold); pointBone(L, H, A3.set(fx * 0.97 - rx * 0.1, 0.12 - (T?.pitch ?? 0) * 0.5, fz * 0.97 - rz * 0.1), this.hold); } }
    if (!this.lamp) this.root.add(this.lamp = torchModel()); this.lamp.visible = !!T; if (!T) return; const M = this.bones.get('middle_01_r'); H.getWorldPosition(this.tip); if (M) this.tip.lerp(M.getWorldPosition(A1), 0.85); this.lamp.position.copy(this.root.worldToLocal(A2.copy(this.tip))); this.lamp.rotation.set(T.pitch, T.yaw, 0); const w = ry + T.yaw, c = Math.cos(T.pitch); this.beam.set(Math.sin(w) * c, -Math.sin(T.pitch), Math.cos(w) * c); this.tip.addScaledVector(this.beam, 0.2);
  }
  dispose() { this.root.removeFromParent(); this.mixer.stopAllAction(); for (const m of this.meshes) m.skeleton?.dispose(); }

  /** Freezes a pose into static vertex-coloured geometry (scooter riders, drivers). */
  bake(anim: number, time: number): THREE.BufferGeometry {
    this.play(anim, 0, 0); this.mixer.setTime(time); this.root.updateMatrixWorld(true); const v = new THREE.Vector3(), gs: THREE.BufferGeometry[] = [];
    for (const m of this.meshes) { m.skeleton.update(); const src = m.geometry, n = src.attributes.position.count, p = new Float32Array(n * 3), c = new Float32Array(n * 3); let k = (m.material as THREE.MeshStandardMaterial).color; if (m.name.startsWith('Skin')) k = new THREE.Color('#a8714f'); if (m.name === 'Eyes') k = new THREE.Color('#dddddd'); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position as THREE.BufferAttribute, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); v.toArray(p, i * 3); k.toArray(c, i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(Array.from(src.index!.array)); g.computeVertexNormals(); gs.push(g.toNonIndexed()); } return mergeGeometries(gs)!;
  }
}
