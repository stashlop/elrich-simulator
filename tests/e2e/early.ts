// Clicks before the first connection is up: the game waits for it instead of sending the player away. When it never comes, it says so.
// usage: npx tsx tests/e2e/early.ts [url]   CHROME=/path/to/chrome uses that browser
import { browser } from './browser';
const url = process.argv[2] ?? 'http://127.0.0.1:8787'; let failed = 0; const ok = (c: unknown, t: string) => { if (!c) failed++; console.log(c ? 'ok  ' : 'FAIL', t); }, b = await browser();
/** A page whose line to the server only opens when `free` is called. */
const open = async () => {
  const c = await b.newContext({ viewport: { width: 1024, height: 768 } }), p = await c.newPage(); let free = () => {}; const gate = new Promise<void>(r => { free = r; }); p.setDefaultTimeout(60000); p.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await p.addInitScript(() => localStorage.setItem('elrich.prefs.v1', JSON.stringify({ quality: 'lowest', name: 'Stash', gpuTold: 'x' }))); await p.route(/\/socket\.io\//, async r => { await gate; await r.continue().catch(() => {}); });
  await p.routeWebSocket(/\/socket\.io\//, async w => { await gate; w.connectToServer(); }); await p.goto(url + '/?debug'); await p.waitForSelector('.menu', { timeout: 90000 }); ok(await p.evaluate('__app.net.status') === 'connecting', 'the menu is there before the connection'); return { p, free, done: () => c.close() };
};
try {
  { const { p, free, done } = await open(); await p.click('.go'); await p.click('.go'); await p.waitForTimeout(1500); ok(!await p.$('.lobby') && !(await p.innerText('.menu')).includes('Not connected'), 'Create room, clicked twice: no complaint while it connects'); free(); await p.waitForSelector('.lobby', { timeout: 20000 }); ok(/^[A-Z0-9]{5}$/.test((await p.textContent('.name-board strong'))!), 'and the room opens by itself'); await done(); }
  { const { p, free, done } = await open(); await p.click('.dep:has-text("Play solo")'); await p.click('.setup .primary'); await p.waitForTimeout(1000); free(); await p.waitForFunction('window.__app.game?.snap', null, { timeout: 60000 }); ok(await p.evaluate('__app.mode!=="menu"'), 'a solo match started too early begins as soon as the line is there'); await done(); }
  { const { p, done } = await open(); await p.click('.go'); await p.waitForFunction('/Not connected/.test(document.querySelector(".menu").innerText)', null, { timeout: 20000 }); ok(true, 'without any connection it says so'); await done(); }
} catch (e) { ok(false, String(e).slice(0, 400)); }
await b.close(); console.log(failed ? `${failed} FAILED` : 'All checks passed'); process.exit(failed ? 1 : 0);
