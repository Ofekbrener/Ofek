// Plays Wildblade with exact 60 fps frames: combo, roll, powers, boons, elements, a boss, death.
// Run: (cd wildblade && python3 -m http.server 8150 &) ; node wildblade/tests/flow.mjs [screenshot-prefix]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const out = process.argv[2] || '/tmp/wild';
const check = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ok', m); };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 400, height: 820 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:8150/');
await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 40000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '-title.png' });
await page.click('#play', { force: true });
const E = (fn, a) => page.evaluate(fn, a);
const step = n => page.evaluate(n => window.__wild.step(n), n);
await step(120);
check(await E(() => window.__wild.world.foes.length > 0), 'wave 1 spawns creatures');

const key = (code, n = 8) => E(([c, n]) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); window.__wild.step(n); window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); }, [code, n]);
const nearFoe = () => E(() => { const { world, hero } = window.__wild; hero.hp = Math.max(hero.hp, 80); const f = world.foes.find(f => f.alive && f.state !== 'rise'); if (f) { const a = Math.atan2(hero.pos.x - f.pos.x, hero.pos.z - f.pos.z); hero.pos.set(f.pos.x + Math.sin(a) * (1.3 + f.radius), 0, f.pos.z + Math.cos(a) * (1.3 + f.radius)); } return !!f; });

// roll
let r = await E(() => { const h = window.__wild.hero; const p = h.pos.clone(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); window.__wild.step(12); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })); return { d: h.pos.distanceTo(p), anim: h.anim.shotName }; });
check(r.d > 1.5, `roll moves the knight (${r.d.toFixed(2)} m)`);

// give gear to look at: Katana, fire II, visored helm, whirlwind
await E(() => { const h = window.__wild.hero; h.gear.weapon = 2; h.gear.armor = 2; h.element = 'fire'; h.elementLv = 2; h.skills[1] = { id: 'whirl', lv: 1, cd: 0 }; h.equip(); });
await nearFoe(); await key('KeyJ', 14);
const shotAt = async (name) => { const at = await E(() => { const { hero, camera } = window.__wild; const v = hero.pos.clone().setY(1); v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }); await page.screenshot({ path: `${out}-${name}.png`, clip: { x: Math.max(0, Math.min(400 - 260, at.x - 130)), y: Math.max(0, at.y - 170), width: 260, height: 260 } }); };
await shotAt('fire-slash');
await step(20); await nearFoe();
await key('KeyU', 30); await shotAt('leap');
await step(40);
await E(() => { const h = window.__wild.hero; h.element = 'frost'; h.elementLv = 2; h.gear.weapon = 4; h.equip(); });
await nearFoe(); await key('KeyI', 20); await shotAt('frost-whirl');
await step(60);
await E(() => { const h = window.__wild.hero; h.element = 'storm'; h.elementLv = 3; h.gear.weapon = 5; h.gear.armor = 4; h.skills[1] = { id: 'nova', lv: 2, cd: 0 }; h.equip(); });
await nearFoe(); await key('KeyJ', 12); await shotAt('storm-slash');
await key('KeyI', 18); await page.screenshot({ path: out + '-storm-nova.png' });

// play waves, picking boons through the real cards
let picks = 0, boss = false;
for (let i = 0; i < 1400 && picks < 5; i++) {
  const s = await E(() => {
    const { world, hero, game } = window.__wild;
    hero.hp = Math.max(hero.hp, 70);
    const f = world.foes.find(f => f.alive && f.state !== 'rise');
    if (f) { const a = Math.atan2(hero.pos.x - f.pos.x, hero.pos.z - f.pos.z); hero.pos.set(f.pos.x + Math.sin(a) * (1.2 + f.radius), 0, f.pos.z + Math.cos(a) * (1.2 + f.radius)); }
    for (const c of ['KeyJ', 'KeyU', 'KeyI']) window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
    window.__wild.step(8);
    for (const c of ['KeyJ', 'KeyU', 'KeyI']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
    return { phase: game.phase, wave: game.wave, boss: world.foes.some(f => f.alive && f.d.boss) };
  });
  if (s.boss && !boss) { boss = true; await step(50); await page.screenshot({ path: out + '-boss.png' }); }
  if (s.phase === 'upgrade' && await page.isVisible('#upgrade')) {
    await page.waitForTimeout(900);
    if (picks === 0) await page.screenshot({ path: out + '-cards.png' });
    await page.click('.card', { force: true }); picks++;
    await page.waitForTimeout(1600);
  }
  if (s.phase !== 'fight') await page.waitForTimeout(120);
}
const g = await E(() => ({ wave: window.__wild.game.wave, kills: window.__wild.game.kills }));
check(picks >= 5 && g.wave >= 6, `five waves with five boons, the T-Rex included (${JSON.stringify(g)})`);
check(boss, 'the T-Rex appears on wave 5');
await E(() => { const { hero } = window.__wild; hero.iframes = 0; hero.hurt(9999, hero.pos.clone().setX(hero.pos.x + 1)); window.__wild.resume(); });
await page.waitForSelector('#over:not([hidden])', { timeout: 8000 });
check(true, 'death shows the game-over screen');
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
await browser.close();
console.log('WILDBLADE FLOW OK');
