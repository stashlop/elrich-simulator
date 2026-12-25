// Downloads every third-party asset into a cache (outside the project), recording URL/creator/licence.
// Run: npm run assets:fetch   then   node scripts/process-assets.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
export const CACHE = process.env.ASSET_CACHE || path.join(os.tmpdir(), 'elrich-asset-cache');

// ---- Poly Pizza (direct GLB CDN; page id -> creator/licence are read from the site's own metadata)
export const POLY_PIZZA = {
  car_hatch: 'unqqkULtRU', car_sedan: 'Cz6yDaUcM9', car_suv: 'xsMtZhBkxL', car_taxi: 'x43lOScTpN', truck: 'cXw6oiFtZ8',
  dog_a: 'wcWiuEqwzq', dog_b: 'y4wdQpg767', cow: '26zM1outCr', cat: 'qKICY6xla2',
  tree_a: 't9KbsfYdXz', tree_b: 'aVOxaHRPWe', tree_c: 'YWjGDJ9F7g', tree_d: 'QVOop92WmG', bush_a: 'EoTERLq3z2', bush_b: 'U1ymDy8tbY',
  palm: 'DsrrAYmucG', scooter: 'blGLclvvdEM', scooter_b: 'aQ_Us04oiz1', motorcycle: '5_MTCnqfUTr', bus: '4CPpvEmrMoF', vending: '0CX6wj64Swu',
};
export const POLY_HAVEN_MODELS = ['plastic_monobloc_chair_01','wooden_crate_02','street_lamp_01','covered_car','metal_trash_can','painted_wooden_bench',
  'exterior_aircon_unit','trashbag','concrete_road_barrier','potted_plant_04','plastic_crate_01','small_lpg_tank','utility_box_01','cardboard_box_01','shrub_02'];
export const POLY_HAVEN_TEXTURES = ['asphalt_02','worn_asphalt','concrete_pavement','plastered_wall','yellow_plaster','blue_plaster_weathered','painted_plaster_wall',
  'worn_mossy_plasterwall','red_brick_03','painted_metal_shutter','corrugated_iron','concrete_floor_painted','dirt','sparse_grass','roof_07','wood_planks_dirt','brick_pavement_02','rusty_painted_metal'];
export const AMBIENTCG = ['Asphalt026C','PavingStones128','Concrete034','Fabric048'];
export const HDRIS = ['qwantani_late_afternoon_puresky','kloofendal_48d_partly_cloudy_puresky','qwantani_night_puresky'];
const OGA = 'https://opengameart.org/content/';
export const AUDIO = {
  interface: ['interface-sounds','https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip','Kenney'],
  dogs: ['dog-sounds','https://opengameart.org/sites/default/files/montageAudio-20120706%40125721.mp3','qubodup'],
  dogbark: ['dog-barking-mono','https://opengameart.org/sites/default/files/dog_barking_mono.wav','HaelDB'],
  steps: ['fantozzis-footsteps-grasssand-stone','https://opengameart.org/sites/default/files/Fantozzi-footsteps.7z','Fantozzi (submitted by qubodup)'],
  traffic: ['high-traffic-road-sounds','https://opengameart.org/sites/default/files/gatve%20Varniu_2.ogg','IgnasD'],
  oldphone: ['crank-movie-telephone-ringtone','https://opengameart.org/sites/default/files/crank_ringtone.mp3','cyberdyne'],
  trainhorn: ['steam-whistle','https://opengameart.org/sites/default/files/steam_whistle.wav','bart'],
  putput: ['generator-loop','https://opengameart.org/sites/default/files/loop_generator_1.mp3','YCbCr'],
  engine0: ['racing-car-engine-sound-loops','https://opengameart.org/sites/default/files/loop_0.wav','domasx2 / qubodup'],
  chase: ['chase','https://opengameart.org/sites/default/files/Chase.ogg','TheGrovesy'],
  tabla: ['electronic-indian-tabla-tune','https://opengameart.org/sites/default/files/foe%20test%20mix.mp3','GoatBoy'],
  doorbell: ['doorbell-ring','https://opengameart.org/sites/default/files/doorbell-old-tring.ogg','Flixberry Entertainment'],
  crowd: ['crowd-shoutingspeaking-ambience','https://opengameart.org/sites/default/files/crowd_shouting.ogg','StarNinjas'],
  victory: ['level-complete','https://opengameart.org/sites/default/files/level_complete_1.wav','dgrannum22'],
  ring: ['modern-ringtone-chirptone','https://opengameart.org/sites/default/files/chirptone.wav','Zane Little Music'],
  sneak: ['unsolved-investigation','https://opengameart.org/sites/default/files/Unsolved-Investigation-isaiah658.ogg','isaiah658'],
};
const REPO = 'NafisRayan/Animate-Rigged-Humanoid-No-Blender';

const manifest = [];
async function get(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(90_000) }); if (!r.ok) throw new Error(r.status + ' ' + url); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (i >= 2) throw e; }
  }
}
async function save(rel, url) {
  const f = path.join(CACHE, rel);
  try { const s = await fs.stat(f); if (s.size > 0) return f; } catch {}
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, await get(url)); return f;
}
async function pool(items, n, fn) {
  const q = [...items]; const errs = [];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const it = q.shift(); try { await fn(it); } catch (e) { errs.push(String(it) + ': ' + e.message); } } }));
  if (errs.length) console.log('FAILED', errs);
}
const tasks = {
  async pizza() {
    for (const [name, id] of Object.entries(POLY_PIZZA)) {
      const metaF = path.join(CACHE, 'pizza', name + '.json');
      let meta; try { meta = JSON.parse(await fs.readFile(metaF, 'utf8')); } catch {
        const h = (await get('https://poly.pizza/m/' + id)).toString();
        const uuid = h.match(/static\.poly\.pizza\/([0-9a-f-]{36})\.glb/)?.[1];
        const title = h.match(/<title>([^<]+)</)?.[1];
        const lic = h.match(/"licence":"([^"]+)"/i)?.[1] || h.match(/CC0 1\.0|CC-BY 3\.0/)?.[0];
        const by = h.match(/"username":"([^"]+)"/)?.[1];
        meta = { name, id, uuid, title, lic, by };
        await fs.mkdir(path.dirname(metaF), { recursive: true }); await fs.writeFile(metaF, JSON.stringify(meta));
        await new Promise(r => setTimeout(r, 10_000)); // robots.txt crawl-delay
      }
      await save(`pizza/${name}.glb`, `https://static.poly.pizza/${meta.uuid}.glb`);
      manifest.push({ file: 'models/' + name + '.glb', title: meta.title, by: meta.by, licence: meta.lic, url: 'https://poly.pizza/m/' + id });
    }
  },
  async havenModels() {
    await pool(POLY_HAVEN_MODELS, 4, async a => {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + a)); const g = f.gltf['1k'].gltf;
      await save(`haven/${a}/${a}.gltf`, g.url);
      for (const [p, x] of Object.entries(g.include)) await save(`haven/${a}/${p}`, x.url);
      manifest.push({ file: `models/${a}.glb`, title: a, by: 'Poly Haven', licence: 'CC0 1.0', url: 'https://polyhaven.com/a/' + a });
    });
  },
  async havenTextures() {
    await pool(POLY_HAVEN_TEXTURES, 4, async a => {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + a));
      for (const [k, o] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['arm', 'arm']]) if (f[k]) await save(`tex/${a}_${o}.jpg`, f[k]['1k'].jpg.url);
      manifest.push({ file: `textures/${a}_*.webp`, title: a, by: 'Poly Haven', licence: 'CC0 1.0', url: 'https://polyhaven.com/a/' + a });
    });
    await pool(HDRIS, 3, async a => { await save(`hdri/${a}.hdr`, `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${a}_1k.hdr`);
      manifest.push({ file: `textures/${a}.hdr`, title: a, by: 'Poly Haven', licence: 'CC0 1.0', url: 'https://polyhaven.com/a/' + a }); });
  },
  async ambient() {
    await pool(AMBIENTCG, 4, async a => { await save(`acg/${a}/${a}.zip`, `https://ambientcg.com/get?file=${a}_1K-JPG.zip`);
      manifest.push({ file: `textures/${a}_*.webp`, title: a, by: 'ambientCG (Lennart Demes)', licence: 'CC0 1.0', url: 'https://ambientcg.com/view?id=' + a }); });
  },
  async audio() {
    await pool(Object.entries(AUDIO), 3, async ([k, [slug, url, by]]) => {
      await save(`audio/${k}/${decodeURIComponent(url.split('/').pop()).replace(/[@ ]/g, '_')}`, url);
      manifest.push({ file: 'audio/' + k, title: slug, by, licence: 'CC0 1.0', url: OGA + slug });
    });
  },
  async characters() {
    const t = JSON.parse(await get(`https://api.github.com/repos/${REPO}/git/trees/HEAD?recursive=1`));
    const want = t.tree.filter(x => x.type === 'blob' && (/Base Characters\/Godot - UE\//.test(x.path) || /Rigged to Head Bone\/glTF/.test(x.path) || /UAL[12]_Standard\.glb$/.test(x.path) || /License\.txt$/i.test(x.path) || (/Universal Base Characters/.test(x.path) && /\.(png|jpg)$/.test(x.path) && !/Origin at 0/.test(x.path))));
    console.log('character files', want.map(x => x.path.split('/').slice(-2).join('/') + ' ' + x.size));
    await pool(want, 6, x => save('chars/' + x.path.split('/').map(s => s.replace(/[\[\] ]/g, '_')).slice(1).join('/'), `https://raw.githubusercontent.com/${REPO}/HEAD/` + x.path.split('/').map(encodeURIComponent).join('/')));
    manifest.push({ file: 'models/char_*.glb', title: 'Universal Base Characters [Standard]', by: 'Quaternius', licence: 'CC0 1.0', url: 'https://quaternius.com/packs/universalbasecharacters.html' });
    manifest.push({ file: 'animations/humanoid.glb', title: 'Universal Animation Library 1 & 2 [Standard]', by: 'Quaternius', licence: 'CC0 1.0', url: 'https://quaternius.com/packs/universalanimationlibrary.html' });
  },
};
if (process.argv[1]?.endsWith('fetch-assets.mjs')) {
  const pick = process.argv.slice(2);
  await Promise.all(Object.entries(tasks).filter(([k]) => !pick.length || pick.includes(k)).map(async ([k, f]) => {
    const n = manifest.length; try { await f(); console.log(k, 'ok'); } catch (e) { console.log(k, 'ERROR', e.message); } }));
  const mf = path.join(CACHE, 'manifest.json'); let old = []; try { old = JSON.parse(await fs.readFile(mf, 'utf8')); } catch {}
  const map = new Map([...old, ...manifest].map(m => [m.file, m])); await fs.writeFile(mf, JSON.stringify([...map.values()], null, 1));
  console.log('manifest', map.size, 'cache', CACHE);
}
