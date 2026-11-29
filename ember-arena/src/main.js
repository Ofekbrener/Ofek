// Ember Arena: a short wave brawler on a ring of stone at dusk.
// Systems: assets.js (KayKit models), anim.js (blend, wind-up, squash),
// hero.js, foes.js, fx.js (particles, trail, shake), audio.js (mixer,
// layered sfx, adaptive music, announcer), ui.js (GSAP HUD), input.js.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { loadAssets, prop, FOES } from './assets.js';
import { Hero } from './hero.js';
import { Foe, Orb } from './foes.js';
import { createParticles, createRings, createShake, createSlashes, flash, damageNumber } from './fx.js';
import { loadSounds, sfx, say, startMusic, setIntensity, unlock } from './audio.js';
import { createUI } from './ui.js';
import { createInput } from './input.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2a1426, 26, 70);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);

// Bloom makes only the bright things glow: the trail, embers, orbs, flames.
const composer = new EffectComposer(renderer, { multisampling: Math.min(4, renderer.capabilities.maxSamples ?? 0) });
composer.addPass(new RenderPass(scene, camera));
const bloom = new BloomEffect({ intensity: 1.35, luminanceThreshold: 0.62, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 });
composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.3, darkness: 0.55 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- arena
const RADIUS = 12.5;
function arenaTexture(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size / 2;
  g.fillStyle = '#4a3a3e'; g.fillRect(0, 0, size, size);
  // flagstones in rings
  for (let ring = 0; ring < 9; ring++) {
    const r0 = ring * m / 9, r1 = (ring + 1) * m / 9, n = Math.max(1, ring * 7);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + ring * 0.3, a1 = ((i + 1) / n) * Math.PI * 2 + ring * 0.3;
      const l = 30 + Math.random() * 14;
      g.fillStyle = `hsl(${340 + Math.random() * 20}, ${8 + Math.random() * 6}%, ${l}%)`;
      g.beginPath(); g.arc(m, m, r1 - 2, a0 + 0.004, a1 - 0.004); g.arc(m, m, Math.max(0, r0 + 2), a1 - 0.004, a0 + 0.004, true); g.closePath(); g.fill();
    }
  }
  // cracks
  g.strokeStyle = 'rgba(20,10,14,.5)'; g.lineWidth = 2;
  for (let i = 0; i < 40; i++) { let x = Math.random() * size, y = Math.random() * size; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  return c;
}
function runeTexture(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size / 2;
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  g.strokeStyle = '#ff6a20'; g.lineWidth = 6; g.shadowColor = '#ff6a20'; g.shadowBlur = 18;
  for (const r of [0.86, 0.8]) { g.beginPath(); g.arc(m, m, m * r, 0, Math.PI * 2); g.stroke(); }
  g.font = `bold ${size * 0.035}px serif`; g.fillStyle = '#ff7a30'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.save(); g.translate(m + Math.cos(a) * m * 0.83, m + Math.sin(a) * m * 0.83); g.rotate(a + Math.PI / 2);
    g.fillText(glyphs[i % glyphs.length], 0, 0); g.restore();
  }
  g.beginPath(); g.arc(m, m, m * 0.12, 0, Math.PI * 2); g.stroke();
  return c;
}
function buildArena() {
  const top = new THREE.CanvasTexture(arenaTexture()); top.colorSpace = THREE.SRGBColorSpace; top.anisotropy = 4;
  const runes = new THREE.CanvasTexture(runeTexture());
  const floorMat = new THREE.MeshStandardMaterial({ map: top, roughness: 0.92, emissive: 0xffffff, emissiveMap: runes, emissiveIntensity: 0.35 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(RADIUS + 1, 96), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS + 1, RADIUS - 2, 6, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a1c22, roughness: 1 }));
  side.position.y = -3.01; scene.add(side);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(RADIUS + 1, 0.25, 8, 96), new THREE.MeshStandardMaterial({ color: 0x5a4448, roughness: 0.8 }));
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.05; lip.receiveShadow = true; scene.add(lip);
  return floorMat;
}
const floorMat = buildArena();

// sky dome: deep violet overhead to ember orange at the horizon
scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x140a24) }, mid: { value: new THREE.Color(0x4a1a3a) }, low: { value: new THREE.Color(0xff6a3a) } },
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top, mid, low; varying vec3 vp; void main(){ float h = vp.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(low, mid, smoothstep(-0.05, 0.08, h)); if (h < -0.05) c = mix(low * 0.4, vec3(0.08,0.03,0.06), smoothstep(-0.05,-0.4,h)); gl_FragColor = vec4(c, 1.0); }',
})));
// low moon and distant peaks
const moon = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: 0xffe2c0, fog: false }));
moon.position.set(-30, 26, -90); moon.lookAt(0, 0, 0); scene.add(moon);
for (let i = 0; i < 26; i++) {
  const a = (i / 26) * Math.PI * 2, h = 8 + Math.random() * 14;
  const peak = new THREE.Mesh(new THREE.ConeGeometry(6 + Math.random() * 6, h, 5), new THREE.MeshBasicMaterial({ color: 0x1e0e1c }));
  peak.position.set(Math.cos(a) * (60 + Math.random() * 15), h / 2 - 8, Math.sin(a) * (60 + Math.random() * 15)); scene.add(peak);
}

scene.add(new THREE.HemisphereLight(0xffb48a, 0x2a1530, 1.1));
const sun = new THREE.DirectionalLight(0xffa070, 2.4);
sun.position.set(-10, 16, -8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 }); sun.shadow.bias = -0.0008;
scene.add(sun);

// pillars with torches; every other one carries a real light
const torches = [];
const stone = new THREE.MeshStandardMaterial({ color: 0x5a4a50, roughness: 0.9 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const flameCore = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = Math.cos(a) * (RADIUS + 0.6), z = Math.sin(a) * (RADIUS + 0.6);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 3, 8), stone);
  pillar.position.set(x, 1.5, z); pillar.castShadow = true; scene.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.4, 8), stone); bowl.position.set(x, 3.15, z); scene.add(bowl);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.0, 8), flameMat); f.position.set(x, 3.75, z); scene.add(f);
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8), flameCore); c.position.set(x, 3.6, z); scene.add(c);
  let light = null;
  if (i % 2 === 0) { light = new THREE.PointLight(0xff8a3a, 14, 11, 1.6); light.position.set(x * 0.94, 3.9, z * 0.94); scene.add(light); }
  torches.push({ f, c, light, at: new THREE.Vector3(x, 3.9, z), ph: Math.random() * 10 });
}
// rocks and crates at the rim (placed once the models load)
function placeRim() { for (let i = 0; i < 10; i++) {
  const a = Math.random() * Math.PI * 2, r = RADIUS + 0.4 + Math.random() * 0.8;
  const names = ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'barrel', 'crate_A_big'];
  const o = prop(names[i % names.length], i % names.length > 3 ? 1.2 : 2.4 + Math.random());
  o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = Math.random() * 6; scene.add(o);
} }

// ---------------------------------------------------------------- world
const fx = createParticles(scene), rings = createRings(scene), shake = createShake(), slashes = createSlashes(scene);
const ui = createUI(), input = createInput();
const UPGRADES = [
  { id: 'damage', icon: 'DMG', name: 'Tempered Blade', text: '+20% sword damage.', apply: s => { s.damage *= 1.2; } },
  { id: 'heart', icon: 'HP', name: 'Iron Heart', text: '+25 max health and a full heal.', apply: (s, h) => { s.maxHp += 25; h.hp = s.maxHp; } },
  { id: 'dash', icon: 'DASH', name: 'Wind Step', text: 'Dash recharges 30% faster.', apply: s => { s.dashCooldown *= 0.7; } },
  { id: 'spin', icon: 'SPIN', name: 'Ember Core', text: 'Whirlwind charges 40% faster.', apply: s => { s.spinGain *= 1.4; } },
  { id: 'life', icon: 'LIFE', name: 'Bloodthirst', text: 'The third hit heals 4 per foe struck.', apply: s => { s.lifesteal += 4; } },
  { id: 'reach', icon: 'REACH', name: 'Long Edge', text: '+15% sword reach.', apply: s => { s.reach *= 1.15; } },
];

const game = { wave: 0, score: 0, kills: 0, combo: 0, comboT: 0, bestCombo: 0, queue: [], spawnT: 0, phase: 'title', freeze: 0, slow: 1, slowT: 0, punch: 0, clearT: 0 };
const world = {
  radius: RADIUS, foes: [], orbs: [], souls: [], fx, rings, shake, slashes, hpScale: 1, hero: null,
  pan: p => Math.max(-0.8, Math.min(0.8, (p.x - world.hero.pos.x) / 10)),
  number: (at, text, kind) => damageNumber(camera, at, text, kind),
  nearestFoe(pos, max) {
    let best = null, bd = max;
    for (const f of world.foes) if (f.alive && f.state !== 'rise') { const d = f.pos.distanceTo(pos) - f.radius; if (d < bd) { bd = d; best = f; } }
    return best;
  },
  /** At most two melee and two ranged attackers at once, so fights stay readable. */
  attackSlot(foe) {
    const busy = world.foes.filter(f => f !== foe && f.state === 'windup' && !!f.d.ranged === !!foe.d.ranged).length;
    return busy < 2;
  },
  hitArc(origin, yaw, reach, arc, dmg, power, kind) {
    let hits = 0, biggest = null;
    for (const f of world.foes) {
      if (!f.alive || f.state === 'rise') continue;
      const to = f.pos.clone().sub(origin).setY(0), d = to.length() - f.radius;
      if (d > reach) continue;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(to.x, to.z) - yaw), Math.cos(Math.atan2(to.x, to.z) - yaw)));
      if (arc < Math.PI * 2 && ang > arc / 2 && d > 0.4) continue;
      const crit = Math.random() < 0.12;
      const p = power + (crit ? 0.5 : 0), n = Math.round(dmg * (crit ? 1.6 : 1) * (0.9 + Math.random() * 0.2));
      f.hit(n, p, origin);
      hits++;
      const at = f.pos.clone().setY(1.1 * f.d.scale).addScaledVector(to.normalize(), -0.4 * f.d.scale);
      fx.burst({ at, count: 8 + 6 * p, color: [0xffffff, 0xffe2a0, 0xffa040], speed: 6 + 3 * p, up: 1.5, life: 0.3, size: 0.18, gravity: 10, drag: 3 });
      world.number(at.clone().setY(at.y + 0.6), crit ? `${n}!` : String(n), crit ? 'crit' : '');
      sfx.hit(p, world.pan(f.pos));
      if (!biggest || p > biggest) biggest = p;
    }
    if (hits) {
      // hit stop: longer for heavier blows and for more foes struck
      game.freeze = Math.max(game.freeze, Math.min(0.13, 0.035 + 0.03 * biggest + 0.012 * (hits - 1)));
      shake.add(0.1 + 0.12 * biggest);
      if (biggest >= 1.8) { flash('#ffe2b0', 0.18, 0.15); game.punch = 1; }
      addCombo(hits);
    }
    return hits;
  },
  spawnOrb(foe) { world.orbs.push(new Orb(scene, world, foe)); },
  onFoeDeath(f) {
    game.kills++;
    const mult = 1 + Math.floor(game.combo / 10) * 0.5;
    game.score += Math.round(f.d.score * mult); ui.score(game.score);
    const n = Math.min(8, Math.max(2, Math.round(f.d.score / 8)));
    for (let i = 0; i < n; i++) spawnSoul(f.pos);
    if (f.d.boss) { game.slow = 0.25; game.slowT = 1.0; shake.add(0.8); flash('#fff', 0.5, 0.4); }
  },
  onHeroHurt() {
    shake.add(0.45); flash('#ff2a3a', 0.35, 0.3);
    game.freeze = Math.max(game.freeze, 0.06);
    game.combo = 0; ui.combo(0);
    ui.hp(world.hero.hp, world.hero.stats.maxHp);
  },
  onHeroDeath() { game.slow = 0.3; game.slowT = 1.4; setTimeout(gameOver, 2200); sfx.jingle('lose'); setTimeout(() => say('fallen'), 600); },
};
let hero = null; // built once the models load

function addCombo(n) {
  game.combo += n; game.comboT = 2.6;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  ui.combo(game.combo);
  if (game.combo >= 25 && !game.saidCombo) { game.saidCombo = true; say('combo'); }
}

// souls: pop out of the fallen, then fly to the knight
const soulGeo = new THREE.SphereGeometry(0.11, 8, 6), soulMat = new THREE.MeshBasicMaterial({ color: 0xffb04a });
let soulChain = 0, soulChainT = 0;
function spawnSoul(at) {
  const m = new THREE.Mesh(soulGeo, soulMat); m.position.copy(at).setY(1);
  scene.add(m);
  world.souls.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 5, 4 + Math.random() * 3, (Math.random() - 0.5) * 5), t: 0 });
}
function updateSouls(dt) {
  soulChainT -= dt; if (soulChainT <= 0) soulChain = 0;
  for (let i = world.souls.length - 1; i >= 0; i--) {
    const s = world.souls[i]; s.t += dt;
    if (s.t < 0.55) { s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt); if (s.m.position.y < 0.2) { s.m.position.y = 0.2; s.v.y *= -0.5; } }
    else {
      const target = hero.pos.clone().setY(1.1), to = target.sub(s.m.position), d = to.length();
      s.m.position.addScaledVector(to.normalize(), Math.min(d, (6 + s.t * 14) * dt));
      if (d < 0.35) {
        scene.remove(s.m); world.souls.splice(i, 1);
        soulChain++; soulChainT = 0.4; sfx.pickup(soulChain);
        game.score += 2; ui.score(game.score);
        hero.spin = Math.min(1, hero.spin + 0.025 * hero.stats.spinGain);
        fx.burst({ at: hero.pos.clone().setY(1.1), count: 3, color: 0xffc26b, speed: 1.5, up: 1, life: 0.3, size: 0.2, gravity: 0 });
        continue;
      }
    }
    s.m.scale.setScalar(1 + 0.25 * Math.sin(s.t * 18));
    if (Math.random() < 0.3) fx.burst({ at: s.m.position, count: 1, color: 0xffa040, speed: 0.2, up: 0, life: 0.3, size: 0.18, gravity: 0 });
  }
}

// ---------------------------------------------------------------- waves
function waveFoes(n) {
  const list = [];
  for (let i = 0; i < 2 + n; i++) list.push('minion');
  for (let i = 0; i < Math.floor(n / 2); i++) list.push('warrior');
  for (let i = 0; i < Math.floor((n - 1) / 2); i++) list.push('mage');
  for (let i = list.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  if (n % 5 === 0) list.splice(Math.min(3, list.length), 0, 'champion');
  return list;
}
function nextWave() {
  game.wave++; game.phase = 'fight'; game.saidCombo = false;
  world.hpScale = 1 + (game.wave - 1) * 0.08;
  game.queue = waveFoes(game.wave); game.spawnT = 1.4;
  const boss = game.wave % 5 === 0;
  ui.wave(game.wave);
  ui.banner(`Wave ${game.wave}`, boss ? 'A champion approaches' : game.wave === 1 ? 'Defend the arena' : '');
  say(boss ? 'boss' : game.wave === 1 ? 'start' : `wave${Math.min(12, game.wave)}`);
  input.enabled = true;
}
function spawnFromQueue(dt) {
  if (!game.queue.length) return;
  game.spawnT -= dt;
  if (game.spawnT > 0) return;
  const group = Math.min(game.queue.length, 2 + Math.floor(Math.random() * 2));
  for (let i = 0; i < group; i++) {
    let at;
    for (let tries = 0; tries < 10; tries++) { const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 4.5; at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); if (at.distanceTo(hero.pos) > 5) break; }
    world.foes.push(new Foe(scene, world, game.queue.shift(), at));
  }
  game.spawnT = 2.4 - Math.min(1.2, game.wave * 0.1);
}
async function waveCleared() {
  game.phase = 'cleared'; input.enabled = false;
  ui.banner('Cleared!', `Wave ${game.wave}`);
  sfx.jingle('clear'); setTimeout(() => say('clear'), 300);
  hero.anim.once('Cheer', 1.4, { fade: 0.15 }); hero.anim.kick(0.2);
  hero.heal(Math.round(hero.stats.maxHp * 0.25)); ui.hp(hero.hp, hero.stats.maxHp);
  for (let i = 0; i < 3; i++) setTimeout(() => fx.burst({ at: hero.pos.clone().setY(2.5), count: 30, color: [0xffc26b, 0xff7a2f, 0xffffff], speed: 7, up: 5, life: 1.1, size: 0.3, gravity: 6 }), i * 220);
  await wait(1800);
  if (hero.dead) return;
  game.phase = 'upgrade'; say('choose');
  const options = [...UPGRADES].sort(() => Math.random() - 0.5).slice(0, 3);
  const pick = await ui.pick(options);
  pick.apply(hero.stats, hero); ui.hp(hero.hp, hero.stats.maxHp);
  fx.burst({ at: hero.pos.clone().setY(1), count: 40, color: [0xffe2a0, 0xffa040], speed: 5, up: 4, life: 0.9, size: 0.3, gravity: 3 });
  rings.shock(hero.pos, { color: 0xffc26b, to: 5, life: 0.6 }); sfx.ready();
  await wait(500);
  nextWave();
}
const wait = ms => new Promise(r => setTimeout(r, ms));

function clearField() {
  for (const f of world.foes) f.object3d.parent?.remove(f.object3d);
  for (const o of world.orbs) o.mesh.parent?.remove(o.mesh);
  for (const s of world.souls) s.m.parent?.remove(s.m);
  world.foes.length = world.orbs.length = world.souls.length = 0;
}

function startGame() {
  unlock(); startMusic(); sfx.click();
  clearField();
  Object.assign(hero.stats, { damage: 1, maxHp: 100, dashCooldown: 0.65, spinGain: 1, lifesteal: 0, reach: 1 });
  hero.reset();
  Object.assign(game, { wave: 0, score: 0, kills: 0, combo: 0, bestCombo: 0, slow: 1, slowT: 0 });
  ui.score(0); ui.combo(0); ui.hp(hero.hp, hero.stats.maxHp);
  ui.hide('title'); $('over').hidden = true;
  $('hud').hidden = false; $('buttons').hidden = false;
  nextWave();
}
function gameOver() {
  game.phase = 'over'; input.enabled = false;
  let best = 0; try { best = +localStorage.getItem('ember.best') || 0; if (game.score > best) localStorage.setItem('ember.best', String(game.score)); } catch { /* storage blocked */ }
  $('over-stat').innerHTML = `Wave ${game.wave} · ${game.kills} skeletons · best combo ${game.bestCombo}<br><b>${game.score.toLocaleString('en-US')}</b> points${game.score > best ? ' · new best!' : ''}`;
  $('buttons').hidden = true;
  ui.show('over');
}
$('play').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
const camPos = new THREE.Vector3(0, 12, 12), camLook = new THREE.Vector3();
let titleT = 0;

function frame() {
  clock.update();
  if (!manual) tick(Math.min(clock.getDelta(), 1 / 20));
  requestAnimationFrame(frame);
}
let manual = false, elapsed = 0;

function tick(real) {
  elapsed += real;
  // time control: hit stop freezes the simulation, slow motion scales it
  let dt = real;
  if (game.freeze > 0) { game.freeze -= real; dt = 0; }
  if (game.slowT > 0) { game.slowT -= real; dt *= game.slow; if (game.slowT <= 0) game.slow = 1; }

  if (game.phase === 'fight' || game.phase === 'cleared' || game.phase === 'upgrade' || game.phase === 'over') {
    hero.update(dt, input);
    for (const f of world.foes) f.update(dt, world.foes);
    for (let i = world.foes.length - 1; i >= 0; i--) if (world.foes[i].gone) world.foes.splice(i, 1);
    for (let i = world.orbs.length - 1; i >= 0; i--) if (world.orbs[i].update(dt)) world.orbs.splice(i, 1);
    updateSouls(dt);
    if (game.phase === 'fight') {
      spawnFromQueue(dt);
      const alive = world.foes.filter(f => f.alive).length;
      if (!game.queue.length && !alive && !world.souls.length && hero.alive) { game.clearT += real; if (game.clearT > 0.6) { game.clearT = 0; waveCleared(); } } else game.clearT = 0;
      game.comboT -= dt; if (game.comboT <= 0 && game.combo) { game.combo = 0; ui.combo(0); }
      setIntensity(Math.min(1, alive / 7 + (game.combo > 15 ? 0.3 : 0)), world.foes.some(f => f.alive && f.d.boss));
      if (ui.spin(hero.spin)) say('spin');
      ui.dash(hero.dashCd > 0);
      if (Math.abs(hero.hp - (game.lastHp ?? hero.hp)) > 0.01) ui.hp(hero.hp, hero.stats.maxHp);
      game.lastHp = hero.hp;
    } else setIntensity(0.1);
  } else {
    // title: the knight idles while the camera circles
    titleT += real;
    hero.anim.update(real, 0, 0); hero.trail.update(real);
    setIntensity(0);
  }

  fx.update(dt); rings.update(dt); slashes.update(dt);
  for (const t of torches) {
    const k = 1 + 0.12 * Math.sin(titleT * 0 + elapsed * 13 + t.ph) + 0.08 * Math.sin(elapsed * 7.3 + t.ph * 2);
    t.f.scale.set(1, k, 1); t.c.scale.set(1, k * 1.1, 1);
    if (t.light) t.light.intensity = 14 * k;
    if (Math.random() < 0.08) fx.mote(t.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)));
  }
  if (Math.random() < 0.15) fx.mote(new THREE.Vector3((Math.random() - 0.5) * 26, 0.2, (Math.random() - 0.5) * 26), 0xff6a2a, 3, 0.08);
  floorMat.emissiveIntensity = 0.3 + 0.08 * Math.sin(elapsed * 1.5) + (world.foes.some(f => f.alive && f.d.boss) ? 0.3 : 0);

  // camera: high three-quarter view that follows the knight, farther on tall screens
  const portrait = camera.aspect < 1, dist = portrait ? 1.45 : 1;
  game.punch *= Math.exp(-6 * real);
  if (game.phase === 'title') {
    const a = titleT * 0.15;
    camPos.set(Math.sin(a) * 7, 3.2, Math.cos(a) * 7); camLook.set(0, 1.2, 0);
    camera.position.copy(camPos);
  } else {
    const want = hero.pos.clone().add(new THREE.Vector3(0, 10.5 * dist, 8.5 * dist));
    camPos.lerp(want, 1 - Math.exp(-6 * real));
    camLook.lerp(hero.pos.clone().setY(0.8), 1 - Math.exp(-8 * real));
    camera.position.copy(camPos).add(shake.update(real));
  }
  camera.lookAt(camLook);
  camera.rotation.z += shake.roll;
  camera.fov = 48 - game.punch * 4; camera.updateProjectionMatrix();

  composer.render(real);
}

// ---------------------------------------------------------------- boot
(async () => {
  await loadAssets(p => { $('load-pct').textContent = Math.round(p * 100) + '%'; });
  await loadSounds();
  placeRim();
  hero = world.hero = new Hero(scene, world);
  window.__ember.hero = hero;
  $('loading').hidden = true;
  try { const best = +localStorage.getItem('ember.best') || 0; if (best) $('best').textContent = `Best: ${best.toLocaleString('en-US')}`; } catch { /* storage blocked */ }
  ui.intro();
  requestAnimationFrame(frame);
})().catch(e => { $('loading').textContent = 'The arena could not load: ' + e.message; console.error(e); });

// test hook
// test hook: tests can stop the clock and step exact frames
window.__ember = { game, world, hero: null, input, scene, camera, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) tick(dt); }, resume() { manual = false; } };
