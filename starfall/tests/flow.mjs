// Plays Starfall Outpost with exact 60 fps frames: builds each turret type, upgrades,
// launches waves including the walker on wave 5, and checks the game-over screen.
// Run: (cd starfall && python3 -m http.server 8160 &) ; node starfall/tests/flow.mjs [screenshot-prefix]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const out = process.argv[2] || '/tmp/star';
const check = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ok', m); };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 400, height: 820 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:8160/');
await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 40000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '-title.png' });
await page.click('#play', { force: true });
const E = (fn, a) => page.evaluate(fn, a);
const step = n => E(n => window.__star.step(n), n);
await step(120);
const pads = await E(() => window.__star.map.pads.length);
check(pads >= 10, `${pads} build platforms beside the path`);

// build one of each through the real build sheet
await E(() => { window.__star.game.credits = 2000; });
const plan = [[2, 0], [5, 1], [8, 2], [11, 3], [14, 4], [3, 0], [9, 1]];
for (const [pad, type] of plan) {
  await E(i => window.__star.selectPad(i), pad);
  await page.waitForSelector('#build-sheet:not([hidden])');
  await page.click(`#tower-grid .tower-btn:nth-child(${type + 1})`, { force: true });
  await step(10);
}
const built = await E(() => window.__star.towers.map(t => t.type));
check(built.length === plan.length, `built ${built.join(', ')}`);
await step(60);
await page.screenshot({ path: out + '-built.png' });

// upgrade the first three to max through the turret sheet
for (const pad of [2, 5, 8]) for (let i = 0; i < 2; i++) {
  await E(i => window.__star.selectPad(i), pad);
  await page.waitForSelector('#tower-sheet:not([hidden])');
  await page.click('#ts-upgrade', { force: true });
  await step(10);
}
check(await E(() => window.__star.towers.slice(0, 3).every(t => t.level === 2)), 'three turrets upgraded to level 3');
await E(() => window.__star.selectPad(2)); await page.waitForTimeout(400);
await page.screenshot({ path: out + '-sheet.png' });
await page.click('#tower-sheet [data-close]', { force: true });

// waves 1..5
for (let w = 1; w <= 5; w++) {
  await page.click('#launch', { force: true });
  let shot = false;
  for (let i = 0; i < 400; i++) {
    const s = await E(() => { window.__star.step(40, 1 / 30); const g = window.__star.game; return { inWave: g.inWave, alive: window.__star.enemies.filter(e => e.alive).length, lives: g.lives, phase: g.phase }; });
    if (!shot && s.alive >= (w === 5 ? 6 : 5)) { shot = true; await page.screenshot({ path: `${out}-wave${w}.png` }); }
    if (!s.inWave || s.phase !== 'play') break;
  }
  await page.waitForTimeout(300);
}
const g = await E(() => ({ wave: window.__star.game.wave, kills: window.__star.game.kills, lives: window.__star.game.lives }));
check(g.wave === 5 && g.kills > 50, `five waves fought, walker included (${JSON.stringify(g)})`);

// lose: send a walker wave with no turrets
await E(() => { const s = window.__star; for (const t of s.towers) t.cd = 1e9; s.game.lives = 1; });
await page.click('#launch', { force: true });
for (let i = 0; i < 300; i++) { const p = await E(() => { window.__star.step(60, 1 / 30); return window.__star.game.phase; }); if (p === 'over') break; }
await E(() => window.__star.resume());
await page.waitForSelector('#over:not([hidden])', { timeout: 8000 });
await page.screenshot({ path: out + '-over.png' });
check(true, 'a leak at one life ends the game');
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
await browser.close();
console.log('STARFALL FLOW OK');
