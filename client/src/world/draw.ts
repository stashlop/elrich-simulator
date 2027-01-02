import * as THREE from 'three';

/** Things that keep the graphics card and the processor from doing work nobody can see. */

const twins = new WeakMap<THREE.Material, [THREE.Material?, THREE.Material?]>();
/**
 * The same material for meshes that are drawn many times at once. three.js keeps one shader per material, so a material shared by single and
 * by repeated meshes is looked up anew every time it changes hands, dozens of times a frame. The twin reads everything from the original,
 * so a change there, such as lamps going out, shows on both.
 */
export function many<T extends THREE.Material>(m: T, tinted = false): T {
  let pair = twins.get(m); if (!pair) twins.set(m, pair = []); const i = +tinted; if (!pair[i]) { const t = Object.create(m) as THREE.Material, o = new THREE.Material(); Object.defineProperties(t, { id: { value: o.id }, uuid: { value: o.uuid }, _listeners: { value: undefined, writable: true } }); pair[i] = t; } return pair[i] as T;
}

/** Shadows know three kinds of mesh: single, repeated and with bones. Each kind gets its own material for the same reason. */
const SHADE = { many: new THREE.MeshDepthMaterial(), bones: new THREE.MeshDepthMaterial() };
export function shade(o: THREE.Mesh, kind: keyof typeof SHADE) { const m = o.material as THREE.Material; if (!m.alphaTest && !m.alphaToCoverage) o.customDepthMaterial = SHADE[kind]; }

/** Marks houses, walls and boards. Lamps draw the shadows of these once and keep them (see game/lights.ts). */
export const WALLS = 1;
/** For things that never move again: their place is worked out once, not every frame. Call it again after adding to them. */
export function settled<T extends THREE.Object3D>(o: T): T { o.traverse(m => { if (m.castShadow && !(m as THREE.InstancedMesh).isInstancedMesh) m.layers.enable(WALLS); }); delete (o as Partial<T>).updateMatrixWorld; o.updateMatrixWorld(true); o.updateMatrixWorld = () => {}; return o; }

/** Street lamps and torches light a small part of the picture, but three.js works out the shine of every one of them for every dot. Here a dot skips the lamps that do not reach it. */
export function reachOnly() {
  const C = THREE.ShaderChunk as Record<string, string>, s = C.lights_fragment_begin, from = s.indexOf('SpotLight spotLight;'), to = s.indexOf('#endif', s.indexOf('#pragma unroll_loop_end', from)), was = s.slice(from, to), call = /RE_Direct\( directLight,[^;]*;/;
  const now = was.replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', x => `${x}\n\t\tif ( directLight.visible ) {`).replace(call, x => `${x}\n\t\t}`); if (from < 0 || now.split('directLight.visible ) {').length !== 2 || !call.test(was)) throw new Error('three.js changed its lamp code'); C.lights_fragment_begin = s.slice(0, from) + now + s.slice(to);
  // A torch reaches far because its light falls off slowly, which would bleach whatever is an arm's length away. Close by it is a wide, soft beam instead. Only torches fall off this slowly.
  const p = C.lights_pars_begin, end = 'return distanceFalloff;'; if (p.split(end).length !== 2) throw new Error('three.js changed its lamp code'); C.lights_pars_begin = p.replace(end, `if ( decayExponent < 1.0 ) distanceFalloff *= lightDistance * lightDistance / ( lightDistance * lightDistance + 12.0 );\n\t${end}`);
}

/**
 * Light that has landed somewhere is thrown back and fills the dark around it: a torch on a wall lights up the alley, a street lamp shows the undersides
 * of balconies. Every pixel adds what the bright spot of each lamp sends its way. A lamp carries the distance to its spot behind the decimal point of its
 * reach, where it makes no difference to anything else; a whole number means that nothing comes back.
 */
export function bounce() {
  const C = THREE.ShaderChunk as Record<string, string>, s = C.lights_fragment_begin, at = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );'; if (s.split(at).length !== 2) throw new Error('three.js changed its lamp code');
  C.lights_fragment_begin = s.replace(at, `${at}
	#if ( NUM_SPOT_LIGHTS > 0 ) && ! defined( LITE )
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		float hit = fract( spotLights[ i ].distance ) * 100.0; if ( hit < 0.5 || spotLights[ i ].color.r <= 0.0 ) continue;
		vec3 way = spotLights[ i ].position - spotLights[ i ].direction * hit - geometryPosition; float far2 = dot( way, way ), cone = spotLights[ i ].coneCos, wide = hit * hit * 0.25 * ( 1.0 - cone * cone ) / ( cone * cone ); way *= inversesqrt( far2 + 0.01 );
		float landed = pow( hit, - spotLights[ i ].decay ) * ( spotLights[ i ].decay < 1.0 ? hit * hit / ( hit * hit + 12.0 ) : 1.0 );
		irradiance += spotLights[ i ].color * vec3( 0.36, 0.33, 0.28 ) * landed * wide / ( far2 + wide ) * saturate( dot( geometryNormal, way ) * 0.7 + 0.3 ) * saturate( 0.15 - dot( spotLights[ i ].direction, way ) );
	}
	#endif`);
}
