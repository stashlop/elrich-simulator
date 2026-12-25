// Converts the raw download cache into optimised, game-ready assets in public/assets.
// usage: node scripts/process-assets.mjs [chars|anims|props|pizza|textures|audio]
import fs from 'node:fs'; import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, simplify, textureCompress, meshopt, join, flatten } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { CACHE, POLY_HAVEN_MODELS, POLY_HAVEN_TEXTURES, POLY_PIZZA, AMBIENTCG, HDRIS } from './fetch-assets.mjs';
import { readMesh, makeWardrobe } from './tailor.mjs';

const OUT = path.resolve('public/assets');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const CH = path.join(CACHE, 'chars/Universal_Base_Characters_Standard_');
const size = f => (fs.statSync(f).size / 1024 | 0) + 'KB';

/** Load a gltf while ignoring its textures (the pack has inconsistent file names; we rebind our own). */
async function loadBare(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete j.images; delete j.textures; delete j.samplers; j.materials = j.materials.map(m => ({ name: m.name }));
  const res = {}; for (const b of j.buffers) res[b.uri] = new Uint8Array(fs.readFileSync(path.join(path.dirname(file), decodeURIComponent(b.uri))));
  return io.readJSON({ json: j, resources: res });
}

async function chars() {
  for (const sex of ['Male', 'Female']) {
    const doc = await loadBare(path.join(CH, `Base_Characters/Godot_-_UE/Superhero_${sex}_FullBody.gltf`));
    const root = doc.getRoot(), skin = root.listSkins()[0], buf = root.listBuffers()[0];
    const names = skin.listJoints().map(j => j.getName()), jx = Object.fromEntries(names.map((n, i) => [n, i]));
    const parentOf = root.listNodes().find(n => n.getMesh() && /SuperHero_|Superhero_/i.test(n.getName())), host = parentOf.getParentNode() || root.listScenes()[0];
    const bodyPrim = parentOf.getMesh().listPrimitives()[0];
    const wardrobe = makeWardrobe(readMesh(bodyPrim), jx, sex === 'Female');
    const mats = {}; const mat = n => mats[n] ||= doc.createMaterial(n);
    const add = (name, mesh, material) => {
      const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
      const f = k => new Float32Array(mesh.verts.flatMap(v => v[k]));
      const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', f('p'))).setAttribute('NORMAL', acc('VEC3', f('n'))).setAttribute('TEXCOORD_0', acc('VEC2', f('uv')))
        .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(mesh.verts.flatMap(v => v.j)))).setAttribute('WEIGHTS_0', acc('VEC4', f('w')))
        .setIndices(acc('SCALAR', new Uint16Array(mesh.tris.flat()))).setMaterial(mat(material));
      host.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin));
      return mesh.tris.length;
    };
    const rep = Object.entries(wardrobe).map(([n, m]) => n + ':' + add(n, m, n.startsWith('Skin') ? 'Skin' : n));
    parentOf.dispose();
    for (const n of root.listNodes()) if (n.getMesh()) { if (/^Eyebrows/.test(n.getName())) n.getMesh().listPrimitives()[0].setMaterial(mat('Hair')); if (/^Eyes/.test(n.getName())) n.getMesh().listPrimitives()[0].setMaterial(mat('Eyes')); }
    // hairstyles share the same joint order
    const HD = path.join(CH, 'Hairstyles/Rigged_to_Head_Bone/glTF_(Godot_-Unreal)');
    for (const h of sex === 'Male' ? ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Beard', 'Hair_Long'] : ['Hair_Long', 'Hair_Buns']) {
      const hd = await loadBare(path.join(HD, h + '.gltf')), hs = hd.getRoot().listSkins()[0], hn = hs.listJoints().map(j => j.getName());
      const m = readMesh(hd.getRoot().listMeshes()[0].listPrimitives()[0]);
      m.verts.forEach(v => { v.j = v.j.map(j => jx[hn[j]] ?? 0); if (h === 'Hair_Long' && sex === 'Male') for (let k = 0; k < 3; k++) v.p[k] += v.n[k] * 0.012 + (k === 1 ? 0.012 : 0); }); rep.push(h + ':' + add(h, m, 'Hair'));
    }
    for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) for (const s of p.listSemantics()) if (/COLOR|TEXCOORD_[1-9]|TANGENT/.test(s)) p.setAttribute(s, null);
    await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup());
    const f = `${OUT}/models/char_${sex.toLowerCase()}.glb`; await io.write(f, doc); console.log(f, size(f), rep.join(' '));
    // light version for pedestrians
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.28, error: 0.012 }), prune({ keepAttributes: true, keepLeaves: true }));
    const g = `${OUT}/models/char_${sex.toLowerCase()}_lod.glb`; await io.write(g, doc); console.log(g, size(g));
  }
  const T = path.join(CH, 'Base_Characters/Textures'), TT = `${OUT}/textures/`;
  const H = fs.readdirSync(path.join(CH, 'Hairstyles'), { recursive: true }).map(String).filter(x => /Textures.*T_Hair_[12]_(BaseColor|Normal)\.png$/.test(x));
  for (const [src, dst, w] of [['T_Superhero_Male_Ligh.png', 'skin_male', 1024], ['T_Superhero_Male_Dark.png', 'skin_male_dark', 1024], ['T_Superhero_Male_Normal.png', 'skin_male_nor', 1024], ['T_Superhero_Female_Dark_BaseColor.png', 'skin_female', 1024], ['T_Superhero_Female_Normal.png', 'skin_female_nor', 1024], ['T_Eye_Brown.png', 'eye', 256]])
    await sharp(path.join(T, src)).resize(w).webp({ quality: 86 }).toFile(TT + dst + '.webp');
  for (const h of H) await sharp(path.join(CH, 'Hairstyles', h)).resize(512).webp({ quality: 84 }).toFile(TT + 'hair_' + h.match(/Hair_(\d)_(\w+)/).slice(1).join('_').toLowerCase() + '.webp');
}

const CLIPS = { UAL1: 'Idle_Loop Walk_Loop Walk_Formal_Loop Jog_Fwd_Loop Sprint_Loop Crouch_Idle_Loop Crouch_Fwd_Loop Jump_Start Jump_Loop Jump_Land Interact Dance_Loop Idle_Talking_Loop Sitting_Idle_Loop Sitting_Talking_Loop Hit_Chest Driving_Loop Fixing_Kneeling Death01 PickUp_Table Push_Loop'.split(' '),
  UAL2: 'Hit_Knockback Idle_FoldArms_Loop Idle_No_Loop Idle_TalkingPhone_Loop Melee_Hook OverhandThrow Walk_Carry_Loop Yes Zombie_Walk_Fwd_Loop Idle_Rail_Loop Consume'.split(' ') };
async function anims() {
  const out = new Document(); const buf = out.createBuffer(); const scene = out.createScene(); const nodes = new Map();
  for (const [lib, want] of Object.entries(CLIPS)) {
    const f = fs.readdirSync(path.join(CACHE, 'chars'), { recursive: true }).map(String).find(x => x.endsWith(lib + '_Standard.glb'));
    const doc = await io.read(path.join(CACHE, 'chars', f)); await doc.transform(resample({ tolerance: 0.0008 }));
    if (!nodes.size) { const cp = n => { const m = out.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()); nodes.set(n.getName(), m); n.listChildren().filter(c => !c.getMesh()).forEach(c => m.addChild(cp(c))); return m; }; doc.getRoot().listScenes()[0].listChildren().forEach(n => scene.addChild(cp(n))); }
    for (const a of doc.getRoot().listAnimations()) {
      if (!want.includes(a.getName())) continue; const b = out.createAnimation(a.getName()); const times = new Map();
      for (const c of a.listChannels()) {
        const n = c.getTargetNode()?.getName(), pth = c.getTargetPath(); if (!nodes.has(n) || /leaf/.test(n)) continue;
        if (pth === 'scale' || (pth === 'translation' && n !== 'pelvis')) continue;
        const s = c.getSampler(), ti = s.getInput(), k = Array.from(ti.getArray()).join(); if (!times.has(k)) times.set(k, out.createAccessor().setType('SCALAR').setArray(new Float32Array(ti.getArray())).setBuffer(buf));
        let arr = s.getOutput(); const v = []; for (let i = 0; i < arr.getCount(); i++) v.push(...arr.getElement(i, []));
        const o = pth === 'rotation' ? out.createAccessor().setType('VEC4').setNormalized(true).setArray(new Int16Array(v.map(x => Math.round(Math.max(-1, Math.min(1, x)) * 32767)))) : out.createAccessor().setType('VEC3').setArray(new Float32Array(v));
        const smp = out.createAnimationSampler().setInput(times.get(k)).setOutput(o.setBuffer(buf)).setInterpolation(s.getInterpolation()); b.addSampler(smp).addChannel(out.createAnimationChannel().setTargetNode(nodes.get(n)).setTargetPath(pth).setSampler(smp));
      }
    }
  }
  const f = `${OUT}/animations/humanoid.glb`; await io.write(f, out); console.log(f, size(f), out.getRoot().listAnimations().length, 'clips');
}

async function optimise(src, dst, target, tex = 512, error = 0.03) {
  const doc = await io.read(src); const count = () => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() || p.getAttribute('POSITION').getCount()) / 3, 0) | 0; const before = count();
  const skinned = doc.getRoot().listSkins().length > 0;
  await doc.transform(dedup(), weld()); if (!skinned) await doc.transform(flatten(), join());
  if (before > target) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / before, error }));
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(dst, doc); const B = doc.getRoot().listScenes()[0]; console.log(path.basename(dst), size(dst), before + '->' + count(), doc.getRoot().listAnimations().map(a => a.getName()).join(','));
}
const budget = { street_lamp_01: 1500, covered_car: 4000, concrete_road_barrier: 700, exterior_aircon_unit: 180, potted_plant_04: 320, plastic_crate_01: 180, wooden_crate_02: 220, plastic_monobloc_chair_01: 900, shrub_02: 2600, metal_trash_can: 1200 };
async function props() { for (const a of POLY_HAVEN_MODELS) await optimise(path.join(CACHE, `haven/${a}/${a}.gltf`), `${OUT}/models/${a}.glb`, budget[a] || 1000, a === 'covered_car' ? 1024 : 512, budget[a] < 400 ? 0.2 : 0.03).catch(e => console.log(a, e.message)); }
async function pizza() { for (const n of Object.keys(POLY_PIZZA)) { const f = path.join(CACHE, `pizza/${n}.glb`); if (fs.existsSync(f)) await optimise(f, `${OUT}/models/${n}.glb`, /tree|bush/.test(n) ? 2200 : 4500).catch(e => console.log(n, e.message)); else console.log('missing', n); } }
async function textures() {
  await Promise.all(POLY_HAVEN_TEXTURES.flatMap(a => ['diff', 'nor', 'arm'].map(async k => { const s = path.join(CACHE, `tex/${a}_${k}.jpg`); if (fs.existsSync(s)) await sharp(s).resize(k === 'arm' ? 512 : 1024).webp({ quality: k === 'nor' ? 82 : 78 }).toFile(`${OUT}/textures/${a}_${k}.webp`); })));
  for (const a of AMBIENTCG) for (const [k, o] of [['Color', 'diff'], ['NormalGL', 'nor'], ['Roughness', 'rough']]) await sharp(path.join(CACHE, `acg/${a}/${a}_1K-JPG_${k}.jpg`)).resize(k === 'Roughness' ? 512 : 1024).webp({ quality: 80 }).toFile(`${OUT}/textures/${a}_${o}.webp`);
  for (const h of HDRIS) fs.copyFileSync(path.join(CACHE, `hdri/${h}.hdr`), `${OUT}/textures/${h}.hdr`);
}
/** 16-bit PCM WAV -> smaller mono 22 kHz WAV (no ffmpeg needed). */
function shrinkWav(src, dst, maxSec = 8, rate = 22050) {
  const b = fs.readFileSync(src); let o = 12, fmt, data; while (o < b.length - 8) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { t: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') { data = b.subarray(o + 8, o + 8 + n); break; } o += 8 + n + (n & 1); }
  const by = fmt.bits / 8, fr = data.length / by / fmt.ch | 0; const rd = i => fmt.bits === 16 ? data.readInt16LE(i * 2) / 32768 : fmt.bits === 24 ? data.readIntLE(i * 3, 3) / 8388608 : fmt.t === 3 ? data.readFloatLE(i * 4) : data.readInt32LE(i * 4) / 2147483648;
  const n = Math.min(maxSec * rate, fr / fmt.sr * rate) | 0, h = Buffer.alloc(44 + n * 2), step = fmt.sr / rate; h.write('RIFF', 0); h.writeUInt32LE(36 + n * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let f = Math.floor(i * step); f < Math.max(Math.floor(i * step) + 1, (i + 1) * step) && f < fr; f++) for (let k = 0; k < fmt.ch; k++) { s += rd(f * fmt.ch + k); c++; } const fade = Math.min(1, (n - i) / (rate * 0.05)); h.writeInt16LE(Math.max(-32767, Math.min(32767, (c ? s / c : 0) * 32767 * fade)) | 0, 44 + i * 2); }
  fs.writeFileSync(dst, h);
}
async function audio() {
  const A = path.join(CACHE, 'audio'), D = `${OUT}/audio/`; const find = (d, re) => fs.readdirSync(path.join(A, d), { recursive: true }).map(String).filter(f => re.test(f)).map(f => path.join(A, d, f));
  const cp = (d, re, n) => { const f = find(d, re)[0]; fs.copyFileSync(f, D + n); };
  find('steps', /Stone[LR]\d\.ogg$/).sort().forEach((f, i) => fs.copyFileSync(f, D + `step${i}.ogg`));
  for (const [s, n] of [['click_003', 'ui_click'], ['select_002', 'ui_hover'], ['confirmation_002', 'notify'], ['error_004', 'error'], ['question_003', 'mark'], ['maximize_006', 'spotted'], ['drop_002', 'stone'], ['open_002', 'open'], ['close_002', 'close'], ['bong_001', 'bong']]) cp('interface', new RegExp(s + '\\.ogg$'), n + '.ogg');
  cp('chase', /\.ogg$/, 'music_chase.ogg'); cp('tabla', /\.mp3$/, 'music_menu.mp3'); cp('sneak', /\.ogg$/, 'music_sneak.ogg'); cp('doorbell', /\.ogg$/, 'doorbell.ogg'); cp('crowd', /\.ogg$/, 'crowd.ogg'); cp('traffic', /\.ogg$/, 'traffic.ogg'); cp('oldphone', /\.mp3$/, 'ring.mp3'); cp('putput', /\.mp3$/, 'auto.mp3');
  shrinkWav(find('dogbark', /mono\.wav$/)[0], D + 'dog.wav', 3); shrinkWav(find('victory', /\.wav$/)[0], D + 'victory.wav', 9, 32000); shrinkWav(find('trainhorn', /\.wav$/)[0], D + 'trainhorn.wav', 4); shrinkWav(find('ring', /\.wav$/)[0], D + 'chirp.wav', 4); shrinkWav(find('engine0', /\.wav$/)[0], D + 'engine.wav', 5);
  console.log(fs.readdirSync(D).map(f => f + ' ' + size(D + f)).join('  '));
}
const all = { chars, anims, props, pizza, textures, audio }; const pick = process.argv.slice(2);
for (const d of ['models', 'textures', 'audio', 'animations']) fs.mkdirSync(`${OUT}/${d}`, { recursive: true });
for (const [k, f] of Object.entries(all)) if (!pick.length || pick.includes(k)) { try { await f(); } catch (e) { console.log(k, 'ERROR', e.stack); process.exitCode = 1; } }
if (fs.existsSync(path.join(CACHE, 'manifest.json'))) fs.copyFileSync(path.join(CACHE, 'manifest.json'), 'docs/asset-manifest.json');
