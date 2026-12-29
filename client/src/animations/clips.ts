import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';

/** The library's standing clips use a wide fighting stance. Blend legs and hips towards the rest pose so people just stand there. */
export function relaxStance(clips: THREE.AnimationClip[], rest: THREE.Object3D, k = 0.72) {
  // arms hang by the sides instead of standing off like a wrestler's
  rest.updateMatrixWorld(true); for (const c of clips) { const drop = /^Idle_Loop/.test(c.name) ? 0.24 : /^(Walk_Loop|Walk_Formal)/.test(c.name) ? 0.1 : 0; if (drop) for (const t of c.tracks) { const g = /^upperarm_([lr])\.quaternion$/.exec(t.name), b = g && rest.getObjectByName('upperarm_' + g[1]); if (!b) continue; const P = b.parent!.getWorldQuaternion(new THREE.Quaternion()), turn = P.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), g![1] === 'l' ? -drop : drop)).multiply(P), v = new THREE.Quaternion(); for (let i = 0; i < t.values.length; i += 4) v.fromArray(t.values, i).premultiply(turn).toArray(t.values, i); } }
  const q = new THREE.Quaternion(), r = new THREE.Quaternion();
  // the same clips hunch the shoulders and clench the fists: straighten the back, drop the shoulders, open the hands
  for (const c of clips) { const idle = /^Idle_(Loop|Talking|FoldArms|No|TalkingPhone)|^Yes/.test(c.name), walk = /^(Walk|Sitting|Dance)/.test(c.name); if (idle || walk) for (const t of c.tracks) { const [bone, prop] = t.name.split('.'), b = rest.getObjectByName(bone); if (!b || prop !== 'quaternion') continue; const f = /^(index|middle|ring|pinky|thumb)_/.test(bone) ? 0.72 : !idle ? (/^(Walk_Loop|Walk_Formal)/.test(c.name) && /^(spine|neck|Head|clavicle)/.test(bone) ? 0.55 : 0) : /^clavicle/.test(bone) ? 0.75 : /^(spine|neck|Head)/.test(bone) ? 0.8 : bone === 'pelvis' ? 0.8 : 0; if (!f) continue; r.copy(b.quaternion); for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i).slerp(r, f); q.toArray(t.values, i); } } }
  for (const c of clips) if (/^Idle_(Loop|Talking|FoldArms|No|TalkingPhone)/.test(c.name)) for (const t of c.tracks) {
    const [bone, prop] = t.name.split('.'), b = rest.getObjectByName(bone); if (!b) continue;
    if (prop === 'quaternion' && /^(thigh|calf|foot|ball)_[lr]$/i.test(bone)) { r.copy(b.quaternion); for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i).slerp(r, k); q.toArray(t.values, i); } }
    else if (prop === 'position' && /^pelvis$/i.test(bone)) for (let i = 0; i < t.values.length; i++) t.values[i] += (b.position.getComponent(i % 3) - t.values[i]) * k;
  }
}

/** Network animation id -> clip in humanoid.glb. `stride` is the ground speed the clip was authored for. */
const T: Record<number, { name: string; stride?: number; loop?: boolean; rate?: number }> = {
  [ANIM.idle]: { name: 'Idle_Loop' }, [ANIM.walk]: { name: 'Walk_Loop', stride: 1.45 }, [ANIM.jog]: { name: 'Jog_Fwd_Loop', stride: 3.5 }, [ANIM.sprint]: { name: 'Sprint_Loop', stride: 6.2 }, [ANIM.crouchIdle]: { name: 'Crouch_Idle_Loop' }, [ANIM.crouchWalk]: { name: 'Crouch_Fwd_Loop', stride: 1.5 },
  [ANIM.jump]: { name: 'Jump_Loop' }, [ANIM.hide]: { name: 'Crouch_Idle_Loop' }, [ANIM.caught]: { name: 'Idle_No_Loop' }, [ANIM.celebrate]: { name: 'Dance_Loop' }, [ANIM.grab]: { name: 'Melee_Hook', loop: false, rate: 1.3 }, [ANIM.search]: { name: 'Fixing_Kneeling' }, [ANIM.stumble]: { name: 'Hit_Knockback', loop: false }, [ANIM.throw]: { name: 'OverhandThrow', loop: false, rate: 1.4 },
  [ANIM.ride]: { name: 'Sitting_Idle_Loop' }, [ANIM.tired]: { name: 'Zombie_Walk_Fwd_Loop', stride: 1.1 }, [ANIM.interact]: { name: 'Interact', loop: false }, [ANIM.phone]: { name: 'Idle_TalkingPhone_Loop' }, [ANIM.sitting]: { name: 'Sitting_Idle_Loop' }, [ANIM.talk]: { name: 'Idle_Talking_Loop' }, [ANIM.folded]: { name: 'Idle_FoldArms_Loop' }, 21: { name: 'Driving_Loop' }, 22: { name: 'Walk_Formal_Loop', stride: 1.4 }, 23: { name: 'Yes' }, [ANIM.down]: { name: 'Death01', loop: false, rate: 1.5 }, [ANIM.bike]: { name: 'Driving_Loop' }, [ANIM.pillion]: { name: 'Sitting_Idle_Loop' }, [ANIM.creep]: { name: 'Zombie_Walk_Fwd_Loop', stride: 1.9 },
};
export function clipFor(id: number, speed: number) { const c = T[id] ?? T[0]; return { name: c.name, loop: c.loop !== false, scale: c.stride && speed > 0.05 ? Math.min(2.2, Math.max(0.55, speed / c.stride)) : c.rate ?? 1 }; }
