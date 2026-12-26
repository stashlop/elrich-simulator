// Plays a real match with four separate Chrome processes through the public UI, and audits every
// WebSocket frame the friends receive for leaks of Elrich's live position.
// usage: npx tsx tests/e2e/four-browsers.ts [home|caught] [url] [screenshot-dir]
import { chromium, type Browser, type Page } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { World } from '../../shared/world';
import { NavGrid } from '../../shared/nav';

const [mode = 'home', url = 'http://localhost:5173', dir = 'test-results'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const world = new World(), nav = new NavGrid(world); let failed = 0; const t0 = Date.now();
const ok = (c: unknown, what: string) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s  ${what}`); };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const NAMES = ['Elrich', 'Fast', 'Tracky', 'Expert'], ROLE = ['elrich', 'runner', 'tracker', 'expert'];
interface Loc { x: number; z: number; at: number; n: number } interface Client { b: Browser; p: Page; name: string; ents: { t: number; x: number; z: number; id: string; keys: string }[]; locs: { got: number; loc: Loc }[]; clock: number; frames: number; errs: string[]; raw: string; selfs: { t: number; x: number; y: number; z: number }[] }

async function open(name: string): Promise<Client> {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.setDefaultTimeout(180000); /* several first downloads share one connection */ const c: Client = { b, p, name, ents: [], locs: [], clock: 0, frames: 0, errs: [], raw: '', selfs: [] };
  p.on('pageerror', e => c.errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_INTERNET|ERR_CONN/.test(m.text())) c.errs.push(m.text().slice(0, 200)); });
  await p.addInitScript(n => { localStorage.getItem('elrich.prefs.v1') ?? localStorage.setItem('elrich.prefs.v1',JSON.stringify({ name: n, quality: 'low', autoQuality: false })); }, name);
  p.on('websocket', ws => ws.on('framereceived', f => {
    const s = String(f.payload), i = s.indexOf('['); if (i < 0) return; let m: [string, any]; try { m = JSON.parse(s.slice(i)); } catch { return; } c.frames++; if (m[0] !== 'snap' && c.raw.length < 4e5) c.raw += s;
    if (m[0] === 'start') c.clock = m[1].elapsed; // a rejoining browser gets past locations before its first snapshot
    if (m[0] === 'snap') { c.clock = m[1].t; c.selfs.push({ t: m[1].t, x: m[1].self.x, y: m[1].self.y, z: m[1].self.z }); for (const e of m[1].ents) if (e.id === elrichId || e.id === elrichId + '~') c.ents.push({ t: m[1].t, x: e.x, z: e.z, id: e.id, keys: Object.keys(e).sort().join() }); } if (m[0] === 'ev' && m[1].k === 'location') c.locs.push({ got: c.clock, loc: m[1].loc });
  })); return c;
}
let elrichId = '?'; const track: { t: number; x: number; z: number }[] = [];
const cs = await Promise.all(NAMES.map(open)), [E, F] = cs, friends = cs.slice(1);
const st = (c: Client) => c.p.evaluate(() => { const g = (window as any).__app?.game; return g ? { x: g.position.x, z: g.position.z, t: g.now, res: !!g.result, cine: g.cinematic, hid: g.st.hidden } : null; });
const aim = (c: Client, tx: number, tz: number) => c.p.evaluate(([x, z]) => { const a = (window as any).__app, g = a.game; if (g) a.input.yaw = Math.atan2(x - g.position.x, z - g.position.z); }, [tx, tz]);
try {
  // ---------- create, join by code, join by link ----------
  await Promise.all(cs.map((c, i) => i < 3 ? c.p.goto(url + '/?debug').then(() => c.p.waitForSelector('.status[data-s=online]')) : null)); ok(true, 'three browsers loaded the game and connected');
  await E.p.click('.go'); await E.p.waitForSelector('.lobby'); const code = (await E.p.textContent('.name-board.small strong'))!; ok(/^[A-Z0-9]{5}$/.test(code), 'room created, code ' + code);
  for (const c of [cs[1], cs[2]]) { await c.p.fill('.code', code.toLowerCase()); await c.p.click('.join button'); await c.p.waitForSelector('.lobby'); } await cs[3].p.goto(`${url}/?debug&room=${code}`); await cs[3].p.waitForSelector('.status[data-s=online]'); await cs[3].p.click('.join button'); await cs[3].p.waitForSelector('.lobby');
  await E.p.waitForFunction('document.querySelectorAll(".card:not(.empty)").length===4'); ok(true, 'four players in one lobby (two by code, one by invite link)'); ok(await E.p.isDisabled('.foot .primary'), 'host cannot start before everyone is ready');
  for (let i = 0; i < 4; i++) await cs[i].p.selectOption('.card select', ROLE[i]); await E.p.click('button:has-text("Easy 30s")'); await Promise.all(friends.map(c => c.p.click('.foot .primary'))); await E.p.waitForSelector('.foot .primary:not([disabled])'); await E.p.waitForTimeout(600); await E.p.screenshot({ path: `${dir}/lobby.png` });
  elrichId = await E.p.evaluate(() => (window as any).__app.net.id); await E.p.click('.foot .primary'); await Promise.all(cs.map(c => c.p.waitForFunction('window.__app.game'))); const seen = await Promise.all(cs.map(c => c.p.evaluate(() => (window as any).__app.game.role))); ok(seen.join() === ROLE.join(), 'match started with roles ' + seen.join(', '));

  // ---------- play ----------
  await E.p.waitForFunction('window.__app.game.now>1.3'); await E.p.keyboard.press('Space'); await E.p.waitForFunction('!window.__app.game.cinematic'); const dest = world.dests[0], home = nav.field(dest.doorX, dest.doorZ), D0 = nav.distAt(home, world.spawns.elrich.x, world.spawns.elrich.z);
  await E.p.keyboard.down('KeyW'); let stuck = 0, last = { x: 0, z: 0 }, rec = mode !== 'home', shots = 0, done = false, chaseF: Float32Array | null = null, chaseAt = 0, down = false, side: Promise<void> | null = null, headLeak = 0, cloned = 0, clonePic = false, fl = { x: 0, z: 0 }, fs = 0; const until = Date.now() + (mode === 'home' ? 9 : 4) * 60000; let sprint = false;
  while (!done && Date.now() < until) {
    const s = await st(E); if (!s) throw new Error('Elrich lost the match'); if (s.res) { console.log(`      loop saw the end ${((Date.now() - t0) / 1000).toFixed(0)}s`); break; } track.push({ t: s.t, x: s.x, z: s.z }); if (s.t < 30) headLeak = Math.max(headLeak, ...friends.map(c => c.ents.length));
    const d = nav.distAt(home, s.x, s.z); const hold = mode === 'caught' && D0 - d > 190; if (hold && !down) { await E.p.keyboard.up('KeyW'); down = true; }
    if (!hold) { const n = nav.steer(home, s.x, s.z); await aim(E, n.x, n.z); if (d < 2) { await E.p.keyboard.up('KeyW'); await sleep(250); await E.p.keyboard.press('KeyE', { delay: 120 }); } if (Math.hypot(s.x - last.x, s.z - last.z) < 0.12 && ++stuck > 12) { stuck = 0; await E.p.keyboard.press('Space', { delay: 60 }); } else if (Math.hypot(s.x - last.x, s.z - last.z) > 0.4) stuck = 0; last = s; }
    const wantSprint = mode === 'home' && Math.floor(s.t / 7) % 2 === 0; if (wantSprint !== sprint) { sprint = wantSprint; await E.p.keyboard[sprint ? 'down' : 'up']('ShiftLeft'); }
    if (!cloned && s.t > 34) { const near = Math.min(...(await Promise.all(friends.map(c => st(c).catch(() => null) /* it may be reloading */))).map(f => f ? Math.hypot(f.x - s.x, f.z - s.z) : 1e9)); const watched = F.ents.some(e => e.t > F.clock - 0.3); if ((near < 32 && watched) || s.t > (mode === 'home' ? 100 : 75)) { cloned = s.t; await E.p.keyboard.press('KeyX'); } }
    if (cloned && !clonePic && s.t > cloned + 1.6) { clonePic = true; await Promise.all([E.p.screenshot({ path: `${dir}/clone-elrich.png` }), F.p.screenshot({ path: `${dir}/clone-friend.png` })]); }
    if (shots === 0 && s.t > 14) { shots++; await Promise.all([E.p.screenshot({ path: `${dir}/elrich-street.png` }), F.p.screenshot({ path: `${dir}/friend-headstart.png` })]); }
    if (shots === 1 && s.t > 58) { shots++; await Promise.all(friends.map((c, i) => c.p.screenshot({ path: `${dir}/friend-${i}.png` }))); }
    if (!rec && s.t > 75) { rec = true; side = (async () => { const c = cs[2], before = c.locs.length; await c.p.reload(); await c.p.waitForFunction('window.__app&&window.__app.game', undefined, { timeout: 60000 }); const r = await c.p.evaluate(() => (window as any).__app.game.role); ok(r === 'tracker' && c.locs.length > before, 'browser reload mid-match returned to the same seat with past locations'); await cs[3].p.context().setOffline(true); await sleep(1500); await cs[3].p.context().setOffline(false); })(); side.catch(() => {}); } // Elrich keeps walking meanwhile
    if (mode === 'caught' && s.t > 31 && (F.locs.some(l => l.got > 1) || s.t > 60)) { // hunt once Dad's first location is in, or after a minute without one; the runner is steered by the test itself, which may know the truth; the client does not
      const f = await st(F); if (f) { if (!chaseF || Date.now() - chaseAt > 2500) { chaseF = nav.field(s.x, s.z); chaseAt = Date.now(); } const q = Math.hypot(f.x - s.x, f.z - s.z), n = q < 5 ? s : nav.steer(chaseF, f.x, f.z); await aim(F, n.x, n.z); if (q > 1.5) { await F.p.keyboard.down('KeyW'); await F.p.keyboard.down('ShiftLeft'); if (Math.hypot(f.x - fl.x, f.z - fl.z) > 0.25) { fl = { x: f.x, z: f.z }; fs = 0; } else if (++fs > 6) { fs = 0; await F.p.keyboard.press('Space', { delay: 60 }); } /* low walls */ } else { await F.p.keyboard.up('KeyW'); await F.p.mouse.click(480, 270); } if (q < 14 && shots === 2) { shots++; await F.p.screenshot({ path: `${dir}/friend-sees-elrich.png` }); } if (q > 40 && s.t < 40 && shots < 9) { shots += 0; await F.p.mouse.click(480, 270); } } }
    await sleep(90);
  }
  if (Date.now() >= until) { const s = (await st(E))!; throw new Error(`time ran out with Elrich at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}, ${nav.distAt(home, s.x, s.z).toFixed(0)} m from the door`); }
  await side;
  // ---------- results ----------
  const over = Date.now(), lap = (what: string) => console.log(`      ${((Date.now() - over) / 1000).toFixed(1)} s after the end: ${what}`);
  await Promise.all(cs.map(c => c.p.waitForFunction('window.__app.game.result', undefined, { timeout: 15000 }))); lap('every browser has the result'); await sleep(2500); await Promise.all([E.p.screenshot({ path: `${dir}/${mode}-ending.png` }), F.p.screenshot({ path: `${dir}/${mode}-ending-friend.png` })]); lap('ending photographed'); await Promise.all(cs.map(c => c.p.waitForSelector('.result'))); lap('result screens open'); const heads = await Promise.all(cs.map(c => c.p.textContent('.result h1'))), want = mode === 'home' ? 'ELRICH HAS REACHED HOME!' : 'ELRICH HAS BEEN CAUGHT!'; ok(heads.every(h => h === want), `all four browsers show "${heads[0]}"`); await sleep(500); await E.p.screenshot({ path: `${dir}/${mode}-result.png` });
  // ---------- what did the friends' browsers actually receive? ----------
  const end = track[track.length - 1].t, at = (t: number) => track.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a); ok(headLeak === 0, "no Elrich entity was sent during the head start"); const locs = friends.flatMap(c => c.locs).filter(l => l.got > 1); ok(locs.length > 0 && locs.every(l => l.got - l.loc.at >= 29.5), `${locs.length} location events, every one at least 30 s old (youngest ${Math.min(...locs.map(l => l.got - l.loc.at)).toFixed(1)} s)`);
  ok(friends[0].locs.every(l => { const a = at(l.loc.at); return Math.hypot(a.x - l.loc.x, a.z - l.loc.z) < 25; }), 'locations match where Elrich really was at that time');
  // exact audit: at the same server time, was he really there, and did that friend have a clear line to him within the last half second?
  const truth = new Map(E.selfs.map(s => [s.t, s])), copy = new Map(E.ents.map(s => [s.t, { ...s, y: 0 }])); let fakes = 0, off = 0, blind = 0, n = 0, lost = 0, worst = ''; for (const c of friends) for (const e of c.ents) if (e.t < end - 0.5) {
    n++; const a = truth.get(e.t), g = copy.get(e.t); if (!a) { lost++; continue; } const fake = !!g && Math.hypot(g.x - e.x, g.z - e.z) < Math.hypot(a.x - e.x, a.z - e.z), who = fake ? copy : truth, own = fake ? g! : a; if (fake) fakes++; if (Math.hypot(own.x - e.x, own.z - e.z) > 0.05) off++;
    const clear = c.selfs.some(f => { if (f.t > e.t || f.t < e.t - 0.55) return false; const q = who.get(f.t) ?? truth.get(f.t); return !!q && Math.hypot(q.x - f.x, q.z - f.z) < 125 && [0.7, 1.2, 1.68].some(y => world.raycast(f.x, f.y + 1.6, f.z, q.x, q.y + y, q.z) >= 1); }); if (!clear) { blind++; worst ||= ` first: ${c.name} at ${e.t.toFixed(2)} s`; } }
  ok(!off && !blind && lost <= n * 0.1 && (mode === 'home' || n > 0), `Elrich's model was sent in ${n} friend snapshots, all while in sight (${off} misplaced, ${blind} without a clear line, ${lost} not comparable)${worst}`); if (mode === 'home') { const tot = friends.reduce((a, c) => a + c.frames, 0); ok(n < tot * 0.35, `that is ${(n / tot * 100).toFixed(1)}% of ${tot} frames`); }
  const clones = new Set(E.ents.map(e => e.t)); ok(clones.size > 60, `Elrich's clone ran for ${(clones.size / 15).toFixed(1)} s and friends saw it in ${fakes} snapshots`);
  const pairs = friends.flatMap(c => { const by = new Map<number, string[]>(); for (const e of c.ents) if (e.t < end - 0.5) by.set(e.t, [...(by.get(e.t) ?? []), e.keys]); return [...by.values()].filter(k => k.length === 2); }); ok(pairs.every(k => k[0] === k[1]), `both Elrichs carry the same fields in all ${pairs.length} snapshots that show two`);
  ok(friends.every(c => !/"token"|"alert"|"dist"/.test(c.raw)), 'friends received no session tokens or Elrich-only fields'); ok(cs.every(c => !c.errs.length), 'no browser errors' + cs.flatMap(c => c.errs.map(e => `\n      ${c.name}: ${e}`)).join(''));
  await E.p.click('.result .primary'); await Promise.all(cs.map(c => c.p.waitForSelector('.lobby'))); ok(await E.p.locator('.card:not(.empty)').count() === 4, 'all four are back in the same lobby for a rematch'); await cs[3].p.click('button:has-text("Leave room")'); await E.p.waitForFunction('document.querySelectorAll(".card.empty").length===1'); ok(true, 'leaving frees the seat');
} catch (e) { failed++; console.log('FAILED', String(e).slice(0, 600)); for (const c of cs) console.log('  ', c.name, JSON.stringify(await st(c).catch(() => null)), await c.p.evaluate(() => { const a = (window as any).__app; return JSON.stringify({ net: a.net?.status, keys: [...(a.input?.keys ?? a.input?.down ?? [])], yaw: a.input?.yaw, focus: document.hasFocus(), el: document.activeElement?.className }); }).catch(String), c.errs.slice(0, 3).join(' | ')); await Promise.all(cs.map((c, i) => c.p.screenshot({ path: `${dir}/fail-${i}.png` }).catch(() => {}))); }
await Promise.all(cs.map(c => c.b.close())); console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed'); process.exit(failed ? 1 : 0);
