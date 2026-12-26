// Walks every menu button and starts a one-player practice match. usage: npx tsx tests/e2e/ui.ts out-dir [url]
import { chromium } from 'playwright-core';
const [dir, url = 'http://localhost:5173'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); const errs = new Set<string>(); p.setDefaultTimeout(12000);
p.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 400)); }); p.on('pageerror', e => errs.add('PAGE ' + e.stack?.slice(0, 600)));
const shot = async (n: string, wait = 300) => { await p.waitForTimeout(wait); await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 80 }); };
try {
  await p.goto(url + '/?debug'); await p.waitForSelector('.led-board', { timeout: 60000 }); await p.waitForSelector('.status[data-s=online]'); await shot('ui-menu', 1500);
  for (const [t, n] of [['How to play', 'how'], ['Settings', 'settings'], ['Credits', 'credits']]) { await p.click(`.link:has-text("${t}")`); await shot('ui-' + n); await p.click('.panel .x'); }
  await p.fill('.code', 'ZZZZZ'); await p.click('.join button'); await p.waitForFunction('document.querySelector(".err").textContent.length>5'); console.log('join error:', await p.textContent('.err'));
  await p.click('.dep:has-text("PLAY ONLINE")'); await p.waitForSelector('.queue'); await shot('ui-queue', 700); await p.click('.queue button:has-text("Explore while")'); await p.waitForFunction('__app.tour&&document.querySelector(".qbadge")'); await shot('ui-queue-walk', 1500); await p.keyboard.press('KeyP'); await p.click('.pause .danger'); await p.waitForSelector('.menu'); await p.click('.dep:has-text("PLAY ONLINE")'); await p.click('.queue button:has-text("Stop searching")');
  await p.click('.go'); await p.waitForSelector('.lobby'); await p.click('button:has-text("Fill empty seats")'); await p.selectOption('.card select', process.argv[4] || 'elrich'); await shot('ui-lobby', 900); await p.click('.card.mine button:has-text("Outfit")'); await shot('ui-outfit'); await p.click('.wardrobe .primary');
  await p.click('button:has-text("Start game")'); await p.waitForSelector('.hud'); await shot('ui-intro', 1500); const E = (process.argv[4] || 'elrich') === 'elrich'; if (E) { await p.waitForTimeout(500); await p.keyboard.press('Space'); await p.waitForFunction('!__app.game.cinematic'); } else await p.waitForFunction('!__app.game.cinematic', undefined, { timeout: 40000 });
  await p.keyboard.down('KeyW'); await shot('ui-play1', 2500); await p.keyboard.up('KeyW'); await p.keyboard.press('KeyM'); await shot('ui-map'); await p.keyboard.press('KeyM'); await p.keyboard.press('KeyT'); await shot('ui-chat'); await p.keyboard.press('Digit2'); await p.keyboard.press('F3'); await shot('ui-play2', 1500);
  console.log(await p.textContent('.dbg')); await p.keyboard.press('KeyP'); await shot('ui-pause'); await p.click('.pause .danger'); await p.waitForSelector('.menu'); console.log('back at menu');
} catch (e) { console.log('FAILED', String(e).slice(0, 700)); await shot('ui-fail'); }
console.log('errors:', [...errs].join('\n') || 'none'); await b.close();
