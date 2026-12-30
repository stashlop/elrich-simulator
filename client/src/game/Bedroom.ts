import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import type { AudioEngine } from '../audio/AudioEngine';
import { Avatar } from '../characters/Avatar';
import type { Assets } from '../assets/Assets';
import { Kit } from '../world/GeoBuilder';

const MISSED = 17;

/** Opening scene: midnight, a friend fast asleep, and a phone on the bed that Elrich's dad keeps calling. A set of its own, away from the town. */
export class Bedroom {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(38, 1, 0.05, 30);
  private av: Avatar; private blanket: THREE.Mesh; private rest: Float32Array; private phone = new THREE.Group(); private glow = new THREE.PointLight('#bcd4ff', 0, 3.2, 1.6); private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture; private state = ''; private own: { dispose(): void }[] = []; private rings = 0; private fan = new THREE.Group();

  constructor(a: Assets, look: Look, face: number, private audio: AudioEngine) {
    const s = this.scene; s.background = new THREE.Color('#04060a');
    const M = { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 }), pane: new THREE.MeshBasicMaterial({ color: '#223a63' }) }; this.own.push(...Object.values(M));
    const k = new Kit(), wall = '#6f8f8c', wood = '#5b3a24';
    k.box(0, -0.05, 0.6, 5, 0.1, 4.6, '#8b7f6d').box(0, 1.4, -1.25, 5, 2.9, 0.1, wall).box(-2.15, 1.4, 0.6, 0.1, 2.9, 4.6, wall).box(0, 0.05, -1.19, 5, 0.1, 0.03, '#3f5552');
    // right wall with a barred window
    k.box(2.15, 0.45, 0.6, 0.1, 1, 4.6, wall).box(2.15, 2.5, 0.6, 0.1, 0.8, 4.6, wall).box(2.15, 1.5, -0.85, 0.1, 1.2, 0.8, wall).box(2.15, 1.5, 1.95, 0.1, 1.2, 1.9, wall); for (let i = 0; i <= 6; i++) k.box(2.13, 1.52, -0.42 + i * 0.235, 0.02, 1.2, 0.02, '#2a2622'); k.box(2.1, 0.94, 0.28, 0.16, 0.04, 1.56, '#c9c0ae');
    for (const z of [-0.62, 1.16]) for (let i = 0; i < 5; i++) k.cyl(2.04, 1.55, z + (i - 2) * 0.055, 0.035, 0.045, 1.6, '#a5442f', 'flat', [0, 0, 0], 8); k.cyl(2.04, 2.36, 0.28, 0.014, 0.014, 2.3, '#c9b27a', 'gloss', [Math.PI / 2, 0, 0], 8);
    // bed, headboard, mattress, pillows
    k.box(0, 0.2, 0, 1.6, 0.24, 2.1, wood).box(0, 0.62, -1.1, 1.66, 0.9, 0.08, wood).box(0, 0.42, 0, 1.52, 0.2, 2.02, '#8d95a0'); for (const x of [-0.72, 0.72]) for (const z of [-0.95, 0.95]) k.box(x, 0.05, z, 0.09, 0.14, 0.09, '#3d2616');
    k.add(new THREE.SphereGeometry(1, 28, 16), '#a9adb0', new THREE.Matrix4().makeScale(0.33, 0.075, 0.21).setPosition(-0.36, 0.565, -0.78));
    // side table with a glass, slippers, steel cupboard, midnight on the wall
    k.box(1.22, 0.26, -0.86, 0.46, 0.52, 0.42, '#6a452b').box(1.22, 0.4, -0.64, 0.38, 0.16, 0.02, '#7d5534').cyl(1.12, 0.59, -0.86, 0.035, 0.03, 0.13, '#a9c6cc', 'gloss').box(1.32, 0.54, -0.84, 0.17, 0.03, 0.23, '#8f2f35', 'flat', [0, 0.3, 0]).box(1.31, 0.57, -0.84, 0.16, 0.03, 0.22, '#d9a02a', 'flat', [0, 0.1, 0]);
    for (const [x, r] of [[0.98, 0.2], [1.13, -0.1]]) k.box(x, 0.02, 0.5, 0.1, 0.03, 0.26, '#2f5fa8', 'flat', [0, r, 0]); k.box(-1.72, 1, -0.85, 0.7, 2, 0.6, '#7d8a90', 'gloss').box(-1.72, 1, -0.545, 0.01, 1.9, 0.01, '#3c4448').cyl(-1.66, 1, -0.53, 0.012, 0.012, 0.16, '#d5d9da', 'gloss');
    k.cyl(0.05, 1.95, -1.185, 0.17, 0.17, 0.03, '#2a2622', 'flat', [Math.PI / 2, 0, 0], 28).cyl(0.05, 1.95, -1.175, 0.15, 0.15, 0.03, '#f1ead8', 'flat', [Math.PI / 2, 0, 0], 28); for (let i = 0; i < 12; i++) { const q = i / 12 * Math.PI * 2; k.box(0.05 + Math.sin(q) * 0.125, 1.95 + Math.cos(q) * 0.125, -1.157, 0.008, 0.022, 0.004, '#2a2622', 'flat', [0, 0, -q]); } k.box(0.05, 1.99, -1.153, 0.012, 0.085, 0.004, '#14110c').box(0.053, 2.005, -1.15, 0.007, 0.115, 0.004, '#8f2f35');
    k.box(0.95, 1.75, -1.19, 0.5, 0.7, 0.01, '#f5c518').box(0.95, 1.75, -1.183, 0.44, 0.64, 0.01, '#14110c').box(0.95, 1.83, -1.176, 0.36, 0.2, 0.01, '#7c4a86').box(0.95, 1.86, -1.17, 0.3, 0.06, 0.01, '#e4ddcb').box(0.95, 1.6, -1.176, 0.3, 0.05, 0.01, '#f5c518');
    for (const p of k.parts(M)) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = m.receiveShadow = true; s.add(m); this.own.push(p.geometry); }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), M.pane); pane.position.set(2.24, 1.5, 0.28); pane.rotation.y = -Math.PI / 2; s.add(pane); this.own.push(pane.geometry);
    const f = new Kit(); f.cyl(0, 0, 0, 0.1, 0.12, 0.12, '#d8d2c2'); for (let i = 0; i < 3; i++) { const q = i * 2.094; f.box(Math.cos(q) * 0.42, -0.02, Math.sin(q) * 0.42, 0.62, 0.012, 0.13, '#d8d2c2', 'flat', [0.12, -q, 0]); } for (const p of f.parts(M)) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; this.fan.add(m); this.own.push(p.geometry); } this.fan.position.set(0.1, 2.55, 0.5); s.add(this.fan);

    // the sleeper lies on their back, head on the pillow, wearing an eye mask
    this.av = new Avatar(a, { ...look, bag: false, glasses: 0, hair: look.hair === 2 || look.hair === 7 ? 1 : look.hair }, { face }); const mk = new Kit(); mk.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 26, 1, true), '#5a3d86', new THREE.Matrix4().makeScale(0.86, 1, 1.12).setPosition(0, 1.697, 0.006)); for (const x of [-0.034, 0.034]) mk.add(new THREE.SphereGeometry(1, 12, 8), '#6b4a9c', new THREE.Matrix4().makeScale(0.034, 0.028, 0.014).setPosition(x, 1.695, 0.108));
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }); this.own.push(cloth); const ey = this.av.brow; this.av.attach('Head', mk.parts({ flat: cloth }).map(p => ({ ...p, geometry: p.geometry.translate(0, ey.y - 1.697, ey.z - 0.1) }))); this.av.face.mood = 'asleep'; this.av.play(ANIM.idle, 0, 0); this.av.root.rotation.x = -Math.PI / 2; this.av.root.position.set(-0.34, 0.64, 0.93); s.add(this.av.root);

    // blanket draped over the body
    const g = new THREE.PlaneGeometry(1.66, 1.62, 60, 60); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.27); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), u = (x + 0.34) / 0.34, body = Math.exp(-(u ** 4)) * (0.305 + 0.045 * Math.exp(-(((z - 0.86) / 0.09) ** 2)) - 0.05 * THREE.MathUtils.smoothstep(z, 0, 0.7)); const over = Math.max(0, Math.abs(x) - 0.75) * 3.4 + Math.max(0, z - 1.02) * 3; P.setY(i, 0.545 + body - over + Math.sin(x * 13 + z * 7) * 0.007 + Math.sin(z * 19 - x * 5) * 0.006); } g.computeVertexNormals(); this.rest = Float32Array.from(P.array);
    const bm = new THREE.MeshStandardMaterial({ color: '#8c3b3b', roughness: 0.95, side: THREE.DoubleSide, normalMap: a.texture('Fabric048_nor.webp') }); bm.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat a1=step(.8,fract(vB.z*4.5)),a2=step(.8,fract(vB.x*4.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.56,.3),max(a1,a2)*.55);if(vB.z<-.46)diffuseColor.rgb=vec3(.42,.4,.36);'); }; this.blanket = new THREE.Mesh(g, bm); this.blanket.castShadow = this.blanket.receiveShadow = true; s.add(this.blanket); this.own.push(g, bm);

    // phone, a little larger than life so the calls can be read
    const c = this.cv; c.width = 400; c.height = 840; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; const pb = new Kit(); pb.box(0, 0.006, 0, 0.108, 0.012, 0.222, '#17181b', 'gloss'); for (const p of pb.parts(M)) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; this.phone.add(m); this.own.push(p.geometry); } const sg = new THREE.PlaneGeometry(0.1, 0.21), sm = new THREE.MeshBasicMaterial({ map: this.tex }), sc = new THREE.Mesh(sg, sm); sc.rotation.x = -Math.PI / 2; sc.position.y = 0.0128; this.phone.add(sc); this.phone.position.set(0.3, 0.522, -0.74); this.phone.rotation.y = -0.1; s.add(this.phone); this.own.push(sg, sm, this.tex); this.draw('off');

    const moon = new THREE.SpotLight('#86a6ea', 26, 9, 0.5, 0.5, 1.4); moon.position.set(4.6, 3.5, 0.75); moon.target.position.set(-0.3, 0.5, -0.1); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.02; moon.shadow.camera.near = 1; moon.shadow.camera.far = 9; const lamp = new THREE.PointLight('#ff9a4a', 1.1, 5, 1.8); lamp.position.set(-1.2, 1.9, 2.3); this.glow.position.set(0.3, 0.85, -0.72); this.own.push(moon); s.add(moon, moon.target, lamp, this.glow, new THREE.HemisphereLight('#4a628f', '#1d1712', 1.5));
  }

  private draw(st: string) {
    if (this.state === st) return; this.state = st; const g = this.cv.getContext('2d')!, W = 400, T = (t: string, x: number, y: number, px: number, c = '#fff', w = 600, al: CanvasTextAlign = 'center', f = 'Khand') => { g.font = `${w} ${px}px ${f}`; g.fillStyle = c; g.textAlign = al; g.fillText(t, x, y); }; g.fillStyle = '#020203'; g.fillRect(0, 0, W, 840); if (st !== 'off') {
      const call = st === 'call', bg = g.createLinearGradient(0, 0, 0, 840); bg.addColorStop(0, call ? '#12382a' : '#16213f'); bg.addColorStop(1, call ? '#081a13' : '#0a0d18'); g.fillStyle = bg; g.fillRect(0, 0, W, 840); T('12:00 AM', 26, 38, 25, '#fff', 600, 'left'); T('64%', W - 26, 38, 25, '#fff', 600, 'right');
      if (call) { T('INCOMING CALL', W / 2, 170, 34, '#8fe0b0'); g.fillStyle = '#f5c518'; g.beginPath(); g.arc(W / 2, 315, 88, 0, 7); g.fill(); T('पप्पा', W / 2, 332, 58, '#14110c', 700); T("ELRICH'S DAD", W / 2, 470, 54, '#fff', 700); T(`${MISSED} missed calls before this`, W / 2, 520, 28, '#ffb3a1'); for (const [x, c] of [[110, '#d5382a'], [290, '#1f9d57']] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, 700, 54, 0, 7); g.fill(); } T('Decline', 110, 790, 26); T('Answer', 290, 790, 26); }
      else { T('12:00', W / 2, 175, 128, '#fff', 700); T('Midnight', W / 2, 222, 34, '#c9d4ee'); const rows: [string, string, string][] = [["ELRICH'S DAD", `${MISSED + 1} missed calls`, 'now'], ['ELRICH', '1 missed call', '11:42 PM'], ["ELRICH'S DAD", 'Beta, is Elrich with you?', '11:58 PM']]; rows.forEach(([n, d, t], i) => { const y = 275 + i * 158; g.fillStyle = i ? '#ffffff1c' : '#d5382a'; g.beginPath(); g.roundRect(20, y, 360, 140, 22); g.fill(); T(n, 42, y + 46, 34, i ? '#f5c518' : '#fff', 700, 'left'); T(t, 358, y + 44, 23, '#ffffffcc', 500, 'right'); T(d, 42, y + 102, i ? 30 : 48, '#fff', i ? 500 : 700, 'left'); }); }
    } this.tex.needsUpdate = true;
  }

  /** t runs from 0 to len seconds. */
  update(t: number, len: number, dt: number) {
    const cut = len * 0.42, end = len * 0.6, ringing = t > 0.7 && t < end, c = this.camera; this.av.update(dt * 0.25); this.fan.rotation.y += dt * 5;
    const b = this.blanket.geometry.attributes.position, br = Math.sin(t * 1.7) * 0.009; for (let i = 0; i < b.count; i++) { const x = this.rest[i * 3], z = this.rest[i * 3 + 2]; b.setY(i, this.rest[i * 3 + 1] + br * Math.exp(-(((x + 0.34) / 0.3) ** 2) - (((z + 0.15) / 0.35) ** 2))); } b.needsUpdate = true;
    this.draw(ringing ? 'call' : t >= end ? 'missed' : 'off'); if (ringing && t > 0.7 + this.rings * 4.2) { this.rings++; this.audio.play('ring', { gain: 0.4 }); } if (t >= end && this.rings < 90) { this.rings = 99; this.audio.play('notify', { gain: 0.6 }); }
    const buzz = ringing && t % 1 < 0.6 ? Math.sin(t * 160) : 0; this.phone.rotation.y = -0.1 + buzz * 0.012; this.phone.position.x = 0.3 + buzz * 0.0012; this.glow.intensity = ringing ? 0.55 + 0.2 * Math.sin(t * 9) : t >= end ? 0.45 : 0; this.glow.color.set(ringing ? '#8fe0b0' : '#bcd4ff');
    if (t < cut) { const k = t / cut; c.fov = 40; c.position.set(1.35 - k * 0.55, 2.0 - k * 0.1, 1.45 - k * 0.8); c.lookAt(-0.03, 0.62, -0.5 - k * 0.12); } else { const k = Math.min(1, (t - cut) / (len - cut)), e = k * k * (3 - 2 * k); c.fov = 32; c.position.set(0.34 - e * 0.03, 1.22 - e * 0.18, -0.3 - e * 0.2); c.lookAt(0.3 - (1 - e) * 0.08, 0.53, -0.74); } c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
  }
  dispose() { this.av.dispose(); for (const o of this.own) o.dispose(); }
}
