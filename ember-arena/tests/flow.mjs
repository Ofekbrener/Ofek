// Plays through waves with exact 60 fps frames: dash, spin, upgrades, a boss, death.
// Run: node ember-arena/tests/flow.mjs [screenshot-prefix]   (serve ember-arena on :8140 first)
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const out = process.argv[2] || '/tmp/ember-flow';
const check = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ok', m); };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 400, height: 820 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8140/');
await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 30000 });
await page.click('#play', { force: true });
const E = fn => page.evaluate(fn);
const step = n => page.evaluate(n => window.__ember.step(n), n);
await step(90);

// dash: invulnerable, fast
let r = await E(() => { const { hero, input } = window.__ember; const x0 = hero.pos.x; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); window.__ember.step(6); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })); return { moved: hero.pos.distanceTo({ x: 0, y: 0, z: 0 }), state: hero.state, iframes: hero.iframes }; });
check(r.moved > 1.2 && r.iframes > 0, `dash moves the knight fast with i-frames (${r.moved.toFixed(2)} m)`);

// fight waves 1 to 5 (wave 5 has a champion); stand next to a foe and slash
let shotSpin = false, shotBoss = false, picks = 0;
for (let i = 0; i < 900 && picks < 5; i++) {
  const s = await E(() => {
    const { world, hero, game } = window.__ember;
    hero.hp = Math.max(hero.hp, 60); // keep the knight alive for the walk-through
    const f = world.foes.find(f => f.alive && f.state !== 'rise');
    if (f) { const a = Math.atan2(hero.pos.x - f.pos.x, hero.pos.z - f.pos.z); hero.pos.set(f.pos.x + Math.sin(a) * 1.5, 0, f.pos.z + Math.cos(a) * 1.5); }
    if (hero.spin >= 1) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    window.__ember.step(8);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL' }));
    return { phase: game.phase, wave: game.wave, hs: hero.state, boss: world.foes.some(f => f.alive && f.d.boss), orbs: world.orbs.length };
  });
  if (s.hs === 'spin' && !shotSpin) { shotSpin = true; await step(10); await page.screenshot({ path: out + '-spin.png' }); }
  if (s.boss && !shotBoss) { shotBoss = true; await step(60); await page.screenshot({ path: out + '-boss.png' }); }
  if (s.phase === 'upgrade' && await page.isVisible('#upgrade')) {
    await page.waitForTimeout(800);
    if (picks === 0) await page.screenshot({ path: out + '-upgrade.png' });
    await page.click('.card', { force: true }); picks++;
    await page.waitForTimeout(1400);
  }
  if (s.phase !== 'fight') await page.waitForTimeout(120);
}
const g = await E(() => ({ wave: window.__ember.game.wave, kills: window.__ember.game.kills, score: window.__ember.game.score }));
check(picks >= 5 && g.wave >= 6, `five waves cleared with five upgrades, champion included (${JSON.stringify(g)})`);
check(shotSpin, 'the whirlwind charges and fires');

// death and the game-over screen
await E(() => { const { hero } = window.__ember; hero.iframes = 0; hero.hurt(9999, hero.pos.clone().setX(hero.pos.x + 1)); window.__ember.resume(); });
await page.waitForSelector('#over:not([hidden])', { timeout: 8000 });
await page.waitForTimeout(600);
await page.screenshot({ path: out + '-over.png' });
check(true, 'death shows the game-over screen');
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
await browser.close();
console.log('EMBER FLOW OK');
