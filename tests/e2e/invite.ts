// From the front page into the game, and a friend in through an invite link: the link opens the game, and a reload brings the guest back to the same room and not to the landing page.
// usage: npx tsx tests/e2e/invite.ts http://127.0.0.1:8787        needs a running `npm start`; CHROME=/path/to/chrome to use another browser
import { chromium } from 'playwright-core';
const url = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/$/, ''), errs: string[] = []; let bad = 0; const ok = (c: unknown, t: string) => { if (!c) bad++; console.log(c ? 'ok  ' : 'BAD ', t); };
const b = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox', '--mute-audio'] } : { channel: 'chrome', args: ['--mute-audio'] }), headless: true });
const open = async (name: string, at: string) => { const c = await b.newContext({ viewport: { width: 960, height: 540 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errs.push(`${name}: ${e.message}`)); await p.goto(url + at); return p; }, CODE = "document.querySelector('.name-board.small')?.lastChild?.textContent ?? ''";
try {
  const a = await open('host', '/'); await a.click('.hero .btn'); await a.waitForSelector('.menu .status[data-s=online]'); await a.click('text=Create room'); await a.waitForFunction(`/^[A-Z0-9]{5}$/.test(${CODE})`); await a.click('text=Copy invite link');
  const code = await a.evaluate<string>(CODE), link = await a.evaluate(() => navigator.clipboard.readText()); ok(link === `${url}/?room=${code}`, `landing page, Play, Create room, Copy invite link: ${link}`);
  const g = await open('guest', link.slice(url.length)); await g.waitForSelector('.menu .status[data-s=online]'); await g.click('.join button'); await g.waitForSelector('.lobby'); ok(g.url() === url + '/play', `the guest is in the room, and the address is ${g.url().slice(url.length)}`);
  await g.reload(); await g.waitForSelector('.lobby'); ok(await g.evaluate<string>(CODE) === code, 'after a reload the guest is back in the same room'); ok(!errs.length, `no errors ${errs.join(' ; ').slice(0, 300)}`);
} catch (e) { bad++; console.log('FAILED', String(e).slice(0, 700)); }
await b.close(); console.log(bad ? `${bad} BAD` : 'ALL GOOD'); process.exit(bad ? 1 : 0);
