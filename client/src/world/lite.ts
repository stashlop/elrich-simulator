import * as THREE from 'three';

/**
 * Lighting for graphics built into the processor. It keeps the colours, the lamps and the shine of wet tar, and leaves out what costs such a chip most:
 * relief maps, roughness maps, mirrored sky and the exact highlight. Skin and car paint keep their own light, because they cover little of the picture.
 */
const C = THREE.ShaderChunk as Record<string, string>, KEYS = ['lights_physical_pars_fragment', 'lights_physical_fragment', 'normal_fragment_begin', 'normal_fragment_maps', 'roughnessmap_fragment', 'lights_fragment_end'], full = Object.fromEntries(KEYS.map(k => [k, C[k]]));
const cheap: Record<string, string> = {
  lights_physical_pars_fragment: `${full.lights_physical_pars_fragment}
#ifndef PHYSICAL
#define LITE
void RE_Direct_Lite(const in IncidentLight l,const in vec3 gp,const in vec3 n,const in vec3 v,const in vec3 cn,const in PhysicalMaterial m,inout ReflectedLight o){
  float nl=saturate(dot(n,l.direction));if(nl<=0.)return;vec3 h=normalize(l.direction+v),e=nl*RECIPROCAL_PI*l.color;float a=m.roughness*m.roughness,a2=a*a,nh=saturate(dot(n,h)),lh=dot(l.direction,h),q=nh*nh*(a2-1.)+1.;
  o.directDiffuse+=e*m.diffuseContribution;o.directSpecular+=e*m.specularColor*min(a2/(q*q*max(.1,lh*lh)*(a*4.+2.)),40.);}
#undef RE_Direct
#define RE_Direct RE_Direct_Lite
#endif`,
  lights_physical_fragment: `#ifdef LITE
PhysicalMaterial material;material.diffuseColor=diffuseColor.rgb;material.diffuseContribution=diffuseColor.rgb*(1.-metalnessFactor);material.metalness=metalnessFactor;material.roughness=clamp(roughnessFactor,.09,1.);material.specularColor=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);material.specularF90=1.;
#else
${full.lights_physical_fragment}
#endif`,
  normal_fragment_begin: `#ifdef LITE
float faceDirection=gl_FrontFacing?1.:-1.;vec3 normal=normalize(vNormal);
#ifdef DOUBLE_SIDED
normal *= faceDirection;
#endif
vec3 nonPerturbedNormal=normal;
#else
${full.normal_fragment_begin}
#endif`,
  normal_fragment_maps: `#ifndef LITE\n${full.normal_fragment_maps}\n#endif`,
  roughnessmap_fragment: `#ifdef LITE
float roughnessFactor=roughness;
#ifdef USE_ROUGHNESSMAP
const vec4 texelRoughness=vec4(.9,.8,0.,1.);roughnessFactor*=.8;
#endif
#else
${full.roughnessmap_fragment}
#endif`,
  lights_fragment_end: `#ifdef LITE\nreflectedLight.indirectDiffuse+=irradiance*BRDF_Lambert(material.diffuseContribution);\n#else\n${full.lights_fragment_end}\n#endif`,
};
/** Takes effect for shaders built from now on. This setting uses fewer lamps than every other one, so three.js never mistakes one kind of shader for the other. */
export function lite(on: boolean, relief = false) { Object.assign(C, on ? cheap : full, on && relief ? RELIEF : {}); }
/** A phone's small screen is close to the eye and has far fewer dots to fill, so it keeps cracks in the tar and the edges of bricks. They are what a torch at night is for. */
const RELIEF = Object.fromEntries(['normal_fragment_begin', 'normal_fragment_maps', 'roughnessmap_fragment'].map(k => [k, full[k]]));
