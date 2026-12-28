// Downloads every third-party asset into a cache (outside the project), recording URL/creator/licence.
// Run: npm run assets:fetch   then   node scripts/process-assets.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
/** Packs from the MakeHuman community and the licence in their file names. */
const MAKEHUMAN = [['makehuman_system_assets', 'cc0'], ['skins02', 'cc0'], ['pants01', 'cc0'], ['shoes01', 'cc0'], ['glasses01', 'cc0'], ['shirts02', 'ccby'], ['shirts03', 'ccby'], ['shoes02', 'ccby']];
export const CACHE = process.env.ASSET_CACHE || path.join(os.tmpdir(), 'elrich-asset-cache');

// ---- Poly Pizza (direct GLB CDN; page id -> creator/licence are read from the site's own metadata)
export const POLY_PIZZA = {
  dog_a: 'wcWiuEqwzq', dog_b: 'y4wdQpg767', cow: '26zM1outCr', cat: 'qKICY6xla2',
  tree_a: 't9KbsfYdXz', tree_b: 'aVOxaHRPWe', tree_c: 'YWjGDJ9F7g', tree_d: 'QVOop92WmG', bush_a: 'EoTERLq3z2', bush_b: 'U1ymDy8tbY',
  palm: 'DsrrAYmucG', vending: '0CX6wj64Swu',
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
  tabla: ['electronic-indian-tabla-tune','https://opengameart.org/sites/default/files/foe%20test%20mix.mp3','GoatBoy'],
  doorbell: ['doorbell-ring','https://opengameart.org/sites/default/files/doorbell-old-tring.ogg','Flixberry Entertainment'],
  crowd: ['crowd-shoutingspeaking-ambience','https://opengameart.org/sites/default/files/crowd_shouting.ogg','StarNinjas'],
  victory: ['level-complete','https://opengameart.org/sites/default/files/level_complete_1.wav','dgrannum22'],
  ring: ['modern-ringtone-chirptone','https://opengameart.org/sites/default/files/chirptone.wav','Zane Little Music'],
  carpack: ['car-sound-effects-pack-low-quality','https://opengameart.org/sites/default/files/car_sound_effects_pack.zip','GGBotNet'],
  heavy: ['engine-loop-heavy-vehicletank','https://opengameart.org/sites/default/files/engine_heavy_loop_1.ogg','Nayckron','CC BY 3.0'],
  rain: ['rain-loopable','https://opengameart.org/sites/default/files/Rain%20OGG.zip','Ylmir'],
  crickets: ['crickets-ambient-noise-loopable','https://opengameart.org/sites/default/files/crickets_1.mp3','Ted Kerr (Wolfgang_)'],
  breath: ['breathing-tired','https://opengameart.org/sites/default/files/breathing%20tired.wav','mikeask'],
  growl: ['dog-growls','https://opengameart.org/sites/default/files/archive_1.zip','congusbongus, from a recording by juskiddink','CC BY 3.0'],
  footsteps: ['footsteps-on-different-surfaces','https://opengameart.org/sites/default/files/footsteps_0.zip','congusbongus, from recordings by swuing, EminYILDIRIM and Ali_6868','CC BY 3.0'],
  creeping: ['midnight-creeping-rpg-orchestral-essentials-stealth-music','https://opengameart.org/sites/default/files/midnight_creeping_mp3.zip','InspectorJ','CC BY 3.0'],
  tension: ['perpetual-tension','https://opengameart.org/sites/default/files/Zander%20Noriega%20-%20Perpetual%20Tension.zip','Zander Noriega','CC BY 3.0'],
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
    await pool(Object.entries(AUDIO), 3, async ([k, [slug, url, by, licence = 'CC0 1.0']]) => {
      const f = await save(`audio/${k}/${decodeURIComponent(url.split('/').pop()).replace(/[@ ]/g, '_')}`, url); if (/\.(zip|7z)$/.test(f)) execFileSync('tar', ['-xf', f, '-C', path.dirname(f)]);
      manifest.push({ file: 'audio/' + k, title: slug, by, licence, url: OGA + slug });
    });
  },
  async characters() {
    const t = JSON.parse(await get(`https://api.github.com/repos/${REPO}/git/trees/HEAD?recursive=1`));
    const want = t.tree.filter(x => x.type === 'blob' && (/UAL[12]_Standard\.glb$/.test(x.path) || /License\.txt$/i.test(x.path)));
    console.log('character files', want.map(x => x.path.split('/').slice(-2).join('/') + ' ' + x.size));
    await pool(want, 6, x => save('chars/' + x.path.split('/').map(s => s.replace(/[\[\] ]/g, '_')).slice(1).join('/'), `https://raw.githubusercontent.com/${REPO}/HEAD/` + x.path.split('/').map(encodeURIComponent).join('/')));
    manifest.push({ file: 'animations/humanoid.glb', title: 'Universal Animation Library 1 & 2 [Standard]', by: 'Quaternius', licence: 'CC0 1.0', url: 'https://quaternius.com/packs/universalanimationlibrary.html' });
  },
  /** Bodies, faces, hair and clothes from the MakeHuman community, unpacked for scripts/people.mjs (about 700 MB). */
  async people() {
    const M = 'makehuman/', D = 'mpfb2-master/src/mpfb/data/', tar = (z, ...a) => execFileSync('tar', ['-xf', path.join(CACHE, z), ...a]), dir = async d => { d = path.join(CACHE, M, d); await fs.mkdir(d, { recursive: true }); return d; };
    await save(M + 'mpfb2.zip', 'https://codeload.github.com/makehumancommunity/mpfb2/zip/refs/heads/master'); const all = await dir('source'), base = await dir('base'), to = await dir('mpfb'); tar(M + 'mpfb2.zip', '-C', all, D + '3dobjs', D + 'targets', D + 'rigs/standard'); await fs.cp(path.join(all, D, 'targets'), to, { recursive: true }); for (const [a, b] of [['3dobjs/base.obj', 'base.obj'], ['rigs/standard/rig.game_engine.json', 'rig.json'], ['rigs/standard/weights.game_engine.json', 'weights.json']]) await fs.copyFile(path.join(all, D, a), path.join(base, b));
    await pool(MAKEHUMAN, 3, async ([p, l]) => { const z = M + p + '.zip'; await save(z, `https://files.makehumancommunity.org/asset_packs/${p}/${p}_${l}.zip`); tar(z, '-C', await dir('packs/' + p)); });
    const site = 'https://static.makehumancommunity.org/assets/assetpacks/', by = (file, title, who, pack) => manifest.push({ file, title, by: who, licence: who === 'punkduck' ? 'CC BY 3.0' : 'CC BY', url: site + pack + '.html' });
    manifest.push({ file: 'models/people_*.glb', title: 'MakeHuman base mesh, targets, rig and system assets', by: 'MakeHuman community', licence: 'CC0 1.0', url: 'https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.ASSETS.md' });
    by('models/people_m (running shoes)', 'Running shoes 01', 'punkduck', 'shoes02'); by('models/people_m (high tops)', 'Sneakers', 'culturalibre', 'shoes02'); by('models/people_m (flip-flops)', 'Male flip flop sandals 1', 'Elvaerwyn', 'shoes02'); by('models/people_m (hoodie)', 'Hooded sweat jacket 1', 'Elvaerwyn', 'shirts02'); by('models/people_m (sleeveless top)', 'Male tankshirt 1', 'Elvaerwyn', 'shirts03');
    for (const [q, title, who, pack] of [['cargo trousers', 'Cargo pants', 'Cortu Johnstone', 'pants01'], ['glasses', 'TBM glasses frames 01', 'spamrakuen', 'glasses01'], ['ballet flats', 'Ballet flats', 'MRT', 'shoes01'], ['skin relief', 'Skin male african middleage', 'Mindfront', 'skins02']]) manifest.push({ file: `models/people_m (${q})`, title, by: who, licence: 'CC0 1.0', url: site + pack + '.html' });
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
