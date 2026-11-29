// End-to-end check in a phone-sized Chromium: loads, starts, fights a wave.
// Run: node ember-arena/tests/smoke.mjs [screenshot-prefix]   (serve ember-arena on :8140 first)
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const out = process.argv[2] || '/tmp/ember';
const check = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ok', m); };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:8140/');
await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 30000 });
check(true, 'the arena loads');
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-title.png' });
await page.click('#play', { force: true });
await page.waitForFunction(() => window.__ember.world.foes.length > 0, null, { timeout: 10000 });
check(true, 'wave 1 spawns skeletons');
// fight: hold attack near foes for a while, using the test hook to stand next to one
for (let i = 0; i < 40; i++) {
  await page.evaluate(() => {
    const { world, hero } = window.__ember;
    const f = world.foes.find(f => f.alive && f.state !== 'rise');
    if (f) { hero.pos.set(f.pos.x + 1.4, 0, f.pos.z + 1.4); }
  });
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(260);
  if (i === 6) await page.screenshot({ path: out + '-fight.png' });
}
const st = await page.evaluate(() => ({ kills: window.__ember.game.kills, score: window.__ember.game.score, hp: window.__ember.hero.hp, phase: window.__ember.game.phase }));
check(st.kills > 0, `the sword kills skeletons (${JSON.stringify(st)})`);
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
await browser.close();
console.log('EMBER SMOKE OK');
