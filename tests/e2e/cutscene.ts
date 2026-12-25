// Films the opening for Elrich and for a friend. usage: npx tsx tests/e2e/cutscene.ts out-dir [url]
import { chromium } from 'playwright-core';
const [dir, url = 'http://localhost:5173'] = process.argv.slice(2);
const film = async (role: string, at: number[]) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = new Set<string>();
  p.on('pageerror', e => errs.add('PAGE ' + e.stack?.slice(0, 500))); p.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
  try {
    await p.addInitScript(() => localStorage.setItem('elrich.prefs.v1', JSON.stringify({ name: 'Rohan', quality: 'medium', autoQuality: false }))); await p.goto(url + '/?debug'); await p.waitForSelector('.status[data-s=online]', { timeout: 60000 }); await p.waitForTimeout(800); await p.screenshot({ path: `${dir}/${role}-menu.jpg`, type: 'jpeg' });
    await p.click('.dep:has-text("CREATE ROOM")'); await p.waitForSelector('.lobby'); await p.click('button:has-text("Fill empty seats")'); await p.selectOption('.card select', role); await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${role}-lobby.jpg`, type: 'jpeg' }); await p.click('button:has-text("Start game")');
    for (const t of at) { await p.waitForFunction(`window.__app.game&&window.__app.game.now>${t}`, undefined, { timeout: 40000 }); await p.screenshot({ path: `${dir}/${role}-${t}.jpg`, type: 'jpeg', quality: 85 }); }
  } catch (e) { errs.add(String(e).slice(0, 400)); } console.log(role, [...errs].join('\n') || 'no errors'); await b.close();
};
await Promise.all([film('runner', [1.5, 3.2, 4.4, 7.6, 10, 17, 25, 33]), film('elrich', [1.6, 5.4, 8, 14])]);
