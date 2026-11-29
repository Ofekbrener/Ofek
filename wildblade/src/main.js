// Wildblade: a knight holds a forest clearing at golden hour against waves of creatures.
// After every wave, pick one of three boons. Every boon changes something you can see:
// a new blade in the hand, a new helmet, an elemental glow, or a new power.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { loadAssets, nature, NATURE, WEAPONS, ARMOR, lib } from './assets.js';
import { Hero, SKILLS } from './hero.js';
import { Foe } from './foes.js';
import { ELEMENTS } from './elements.js';
import { createParticles, createRings, createShake, createSlashes, createBolts, flash, damageNumber } from './fx.js';
import { loadSounds, sfx, say, startMusic, setIntensity, unlock } from './audio.js';
import { createUI } from './ui.js';
import { createInput } from './input.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe8b878, 30, 75);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);

const composer = new EffectComposer(renderer, { multisampling: Math.min(4, renderer.capabilities.maxSamples ?? 0) });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera,
  new BloomEffect({ intensity: 1.2, luminanceThreshold: 0.7, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 }),
  new VignetteEffect({ offset: 0.32, darkness: 0.45 }),
  new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- the clearing
const RADIUS = 12;
function groundTexture(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size / 2;
  g.fillStyle = '#5f8a3a'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `hsl(${85 + Math.random() * 25}, ${35 + Math.random() * 20}%, ${28 + Math.random() * 18}%)`; g.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 5, 3 + Math.random() * 5); }
  // worn dirt ring where the fights happen
  const grad = g.createRadialGradient(m, m, m * 0.15, m, m, m * 0.62);
  grad.addColorStop(0, 'rgba(170,140,90,.7)'); grad.addColorStop(0.7, 'rgba(160,132,84,.4)'); grad.addColorStop(1, 'rgba(160,132,84,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(m, m, m * 0.62, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, r = Math.random() * m * 0.55; g.fillStyle = `rgba(${120 + Math.random() * 30},${105 + Math.random() * 25},${70 + Math.random() * 20},.45)`; g.beginPath(); g.ellipse(m + Math.cos(a) * r, m + Math.sin(a) * r, 4 + Math.random() * 10, 3 + Math.random() * 6, Math.random() * 3, 0, 6.28); g.fill(); }
  return c;
}
const groundTex = new THREE.CanvasTexture(groundTexture()); groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 4;
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
groundTex.repeat.set(1, 1); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// scale the texture so the dirt ring sits under the clearing
groundTex.center.set(0.5, 0.5); groundTex.repeat.set(60 / 26, 60 / 26); groundTex.wrapS = groundTex.wrapT = THREE.MirroredRepeatWrapping;

scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x4a7ac8) }, mid: { value: new THREE.Color(0xf2c38a) }, low: { value: new THREE.Color(0xffa860) } },
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top, mid, low; varying vec3 vp; void main(){ float h = vp.y; vec3 c = h > 0.05 ? mix(mid, top, smoothstep(0.05, 0.55, h)) : mix(low, mid, smoothstep(-0.1, 0.05, h)); gl_FragColor = vec4(c, 1.0); }',
})));
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(6, 32), new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false }));
sunDisc.position.set(-60, 14, -80); sunDisc.lookAt(0, 0, 0); scene.add(sunDisc);

scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a5a2a, 1.4));
const sun = new THREE.DirectionalLight(0xffdcb0, 2.6);
sun.position.set(-12, 14, -10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.bias = -0.0008;
scene.add(sun);

function plantForest() {
  const trees = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_Autumn_1', 'CommonTree_Autumn_2', 'PineTree_1', 'PineTree_2', 'Willow_1'];
  for (let ring = 0; ring < 3; ring++) {
    const n = 18 + ring * 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2 + ring, r = RADIUS + 2 + ring * 4 + Math.random() * 2.5;
      const t = nature(trees[(Math.random() * trees.length) | 0], 0.9 + Math.random() * 0.6);
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.rotation.y = Math.random() * 6.28;
      if (ring > 0) t.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }); // only the nearest ring casts shadows
      t.updateMatrixWorld(true); t.matrixAutoUpdate = false; t.traverse(m => { m.matrixAutoUpdate = false; });
      scene.add(t);
    }
  }
  const rim = ['Rock_Moss_1', 'Rock_Moss_2', 'Rock_Moss_3', 'Rock_Moss_4', 'Bush_1', 'Bush_2', 'BushBerries_1', 'TreeStump_Moss', 'WoodLog_Moss'];
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2, r = RADIUS + 0.3 + Math.random() * 1.8;
    const o = nature(rim[i % rim.length], 0.8 + Math.random() * 0.5);
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = Math.random() * 6.28; scene.add(o);
  }
  const small = ['Flowers', 'Grass', 'Grass_2', 'Plant_1', 'Plant_3'];
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * (RADIUS - 5);
    const o = nature(small[i % small.length], 0.6 + Math.random() * 0.5);
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = Math.random() * 6.28;
    o.traverse(m => { if (m.isMesh) m.castShadow = false; });
    scene.add(o);
  }
}

// ---------------------------------------------------------------- world
const fx = createParticles(scene), rings = createRings(scene), shake = createShake(), slashes = createSlashes(scene), bolts = createBolts(scene);
const ui = createUI(), input = createInput();
const game = { wave: 0, score: 0, kills: 0, combo: 0, comboT: 0, bestCombo: 0, queue: [], spawnT: 0, phase: 'title', freeze: 0, slow: 1, slowT: 0, punch: 0, clearT: 0 };
let hero = null;
const blades = [];

const world = {
  radius: RADIUS, foes: [], souls: [], fx, rings, shake, slashes, bolts, hpScale: 1, hero: null,
  pan: p => Math.max(-0.8, Math.min(0.8, (p.x - world.hero.pos.x) / 10)),
  number: (at, text, kind) => damageNumber(camera, at, text, kind),
  flash: (c, s, t) => flash(c, s, t),
  nearestFoe(pos, max) {
    let best = null, bd = max;
    for (const f of world.foes) if (f.alive && f.state !== 'rise') { const d = f.pos.distanceTo(pos) - f.radius; if (d < bd) { bd = d; best = f; } }
    return best;
  },
  attackSlot(foe) { return world.foes.filter(f => f !== foe && (f.state === 'windup' || f.state === 'dash' || f.state === 'leap')).length < 2 || foe.d.boss; },
  /** Damage everything in an arc. opts carries the element. Returns the number of foes hit. */
  hitArc(origin, yaw, reach, arc, dmg, power, opts = {}) {
    let hits = 0, biggest = 0;
    const el = ELEMENTS[opts.element ?? 'steel'] ?? ELEMENTS.steel;
    for (const f of world.foes) {
      if (!f.alive || f.state === 'rise') continue;
      const to = f.pos.clone().sub(origin).setY(0), d = to.length() - f.radius;
      if (d > reach) continue;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(to.x, to.z) - yaw), Math.cos(Math.atan2(to.x, to.z) - yaw)));
      if (arc < Math.PI * 2 && ang > arc / 2 && d > 0.4) continue;
      const crit = Math.random() < 0.12;
      const p = power + (crit ? 0.5 : 0), n = Math.round(dmg * (crit ? 1.6 : 1) * (0.9 + Math.random() * 0.2));
      const dealt = f.hit(n, p, origin, opts);
      hits++;
      const at = f.center().addScaledVector(to.normalize(), -0.3);
      fx.burst({ at, count: 8 + 6 * p, color: el.spark, speed: 6 + 3 * p, up: 1.5, life: 0.3, size: 0.18, gravity: 10, drag: 3 });
      world.number(at.clone().setY(at.y + 0.6), crit ? `${dealt}!` : String(dealt), crit ? 'crit' : '');
      sfx.hit(p, world.pan(f.pos));
      biggest = Math.max(biggest, p);
    }
    if (hits) {
      game.freeze = Math.max(game.freeze, Math.min(0.13, 0.035 + 0.03 * biggest + 0.012 * (hits - 1)));
      shake.add(0.1 + 0.12 * biggest);
      if (biggest >= 1.8) { flash('#fff0c8', 0.16, 0.15); game.punch = 1; }
      addCombo(hits);
    }
    return hits;
  },
  /** Blade Throw: a glowing copy of the current weapon spins out and comes back. */
  throwBlade(h, lv, target) {
    const w = h.k.weapon.clone(true);
    const holder = new THREE.Group(); holder.add(w);
    w.position.set(0, 0, 0); w.rotation.set(0, 0, Math.PI / 2);
    const s = h.k.weapon.getWorldScale(new THREE.Vector3()); w.scale.copy(s).multiplyScalar(1.6);
    w.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.emissive) { o.material.emissive.setHex(h.element === 'steel' ? 0xffd27a : h.el.glow); o.material.emissiveIntensity = 1.2; } } });
    holder.position.copy(h.pos).setY(1.1); scene.add(holder);
    const dir = target ? target.pos.clone().sub(h.pos).setY(0).normalize() : new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    h.k.weapon.visible = false;
    blades.push({ holder, dir, t: 0, out: 0.45 + 0.05 * lv, dist: 8 + lv, lv, hero: h, hitOut: new Set(), hitBack: new Set(), sound: sfx.whir() });
  },
  onFoeDeath(f) {
    game.kills++;
    const mult = 1 + Math.floor(game.combo / 10) * 0.5;
    game.score += Math.round(f.d.score * mult); ui.score(game.score);
    const n = Math.min(10, Math.max(2, Math.round(f.d.score / 6)));
    for (let i = 0; i < n; i++) spawnSoul(f.pos);
    if (f.d.boss) { game.slow = 0.25; game.slowT = 1.2; shake.add(0.9); flash('#fff', 0.5, 0.4); }
  },
  onHeroHurt() {
    shake.add(0.45); flash('#ff2a3a', 0.35, 0.3);
    game.freeze = Math.max(game.freeze, 0.06);
    game.combo = 0; ui.combo(0);
    ui.hp(hero.hp, hero.maxHp);
  },
  onHeroDeath() { game.slow = 0.3; game.slowT = 1.4; setTimeout(gameOver, 2200); sfx.jingle('lose'); setTimeout(() => say('fallen'), 600); },
};

function updateBlades(dt) {
  for (let i = blades.length - 1; i >= 0; i--) {
    const b = blades[i]; b.t += dt;
    const h = b.hero, home = h.pos.clone().setY(1.1);
    let p;
    if (b.t < b.out) p = h.pos.clone().setY(1.1).addScaledVector(b.dir, b.dist * Math.sin((b.t / b.out) * Math.PI / 2));
    else { const to = home.clone().sub(b.holder.position); const d = to.length(); p = b.holder.position.clone().addScaledVector(to.normalize(), Math.min(d, 16 * dt)); if (d < 0.6) { scene.remove(b.holder); h.k.weapon.visible = true; try { b.sound?.stop(); } catch { /* ended */ } blades.splice(i, 1); sfx.equip(); continue; } }
    b.holder.position.copy(p);
    b.holder.rotation.y += dt * 26;
    const set = b.t < b.out ? b.hitOut : b.hitBack;
    for (const f of world.foes) if (f.alive && f.state !== 'rise' && !set.has(f) && f.center().distanceTo(p) < f.radius + 1.0 + 0.1 * b.lv) {
      set.add(f);
      world.hitArc(f.pos.clone().addScaledVector(b.dir, -0.5), 0, 1.5, Math.PI * 2, h.dmg(14 + 5 * b.lv), 1.1, h.hitOpts());
    }
    fx.burst({ at: p, count: 2, color: h.element === 'steel' ? [0xfff0d0, 0xffd27a] : h.el.spark, speed: 0.6, up: 0, life: 0.3, size: 0.3, gravity: 0 });
  }
}

function addCombo(n) {
  game.combo += n; game.comboT = 2.6;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  ui.combo(game.combo);
  if (game.combo >= 25 && !game.saidCombo) { game.saidCombo = true; say('combo'); }
}

// souls: pop out of the fallen, then fly to the knight; they heal a little
const soulGeo = new THREE.SphereGeometry(0.11, 8, 6), soulMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0 });
let soulChain = 0, soulChainT = 0;
function spawnSoul(at) {
  const m = new THREE.Mesh(soulGeo, soulMat); m.position.copy(at).setY(0.8);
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
        if (hero.hp < hero.maxHp) { hero.hp = Math.min(hero.maxHp, hero.hp + 0.5); }
        continue;
      }
    }
    s.m.scale.setScalar(1 + 0.25 * Math.sin(s.t * 18));
    if (Math.random() < 0.3) fx.burst({ at: s.m.position, count: 1, color: 0xfff2a0, speed: 0.2, up: 0, life: 0.3, size: 0.18, gravity: 0 });
  }
}

// ---------------------------------------------------------------- waves
const ROSTER = [
  [1, 'rat', 1.5], [1, 'spider', 0.6], [2, 'snake', 0.5], [3, 'frog', 0.5], [3, 'wasp', 0.5], [4, 'wolf', 0.4], [6, 'raptor', 0.35],
];
function waveFoes(n) {
  const list = [];
  const budget = 4 + n * 2.2;
  let spent = 0;
  const pool = ROSTER.filter(r => r[0] <= n);
  while (spent < budget) {
    const r = pool[(Math.random() * pool.length) | 0];
    const kind = r[1], cost = { rat: 0.6, spider: 1, snake: 1.2, frog: 1.2, wasp: 1.3, wolf: 2, raptor: 2.6 }[kind];
    list.push(kind); spent += cost;
    if (kind === 'rat') { list.push('rat'); spent += 0.6; }
  }
  if (n % 5 === 0) list.splice(Math.min(3, list.length), 0, 'trex');
  return list;
}
function nextWave() {
  game.wave++; game.phase = 'fight'; game.saidCombo = false;
  world.hpScale = 1 + (game.wave - 1) * 0.1;
  game.queue = waveFoes(game.wave); game.spawnT = 1.4;
  const boss = game.wave % 5 === 0;
  ui.wave(game.wave);
  ui.banner(`Wave ${game.wave}`, boss ? 'The tyrant comes' : game.wave === 1 ? 'The forest stirs' : '');
  say(boss ? 'boss' : game.wave === 1 ? 'start' : `wave${Math.min(12, game.wave)}`);
  input.enabled = true;
}
function spawnFromQueue(dt) {
  if (!game.queue.length) return;
  game.spawnT -= dt;
  if (game.spawnT > 0) return;
  const group = Math.min(game.queue.length, 2 + Math.floor(Math.random() * 3));
  for (let i = 0; i < group; i++) {
    let at;
    for (let tries = 0; tries < 12; tries++) { const a = Math.random() * Math.PI * 2, r = 6.5 + Math.random() * 4.5; at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); if (at.distanceTo(hero.pos) > 5.5) break; }
    world.foes.push(new Foe(scene, world, game.queue.shift(), at));
  }
  game.spawnT = 2.4 - Math.min(1.2, game.wave * 0.1);
}

// ---------------------------------------------------------------- boons
function boonOptions() {
  const out = [];
  const g = hero.gear;
  if (g.weapon < WEAPONS.length - 1) { const w = WEAPONS[g.weapon + 1]; out.push({ kind: 'weapon', icon: 'sword', name: w.name, text: `A new blade in your hand. Damage x${w.dmg.toFixed(2)}, reach +${Math.round((w.reach - 1) * 100)}%.`, lv: `Tier ${g.weapon + 2} of ${WEAPONS.length}`, apply: () => { g.weapon++; hero.equip(); sfx.forge(); say('weapon'); } }); }
  if (g.armor < ARMOR.length - 1) { const a = ARMOR[g.armor + 1]; out.push({ kind: 'armor', icon: 'helmet', name: a.name, text: `Max health ${100 + a.hp}, and blows hurt ${Math.round(6 * (g.armor + 1))}% less.`, lv: `Tier ${g.armor + 2} of ${ARMOR.length}`, apply: () => { g.armor++; hero.equip(); hero.hp = hero.maxHp; sfx.equip(); say('armor'); } }); }
  for (const e of ['fire', 'frost', 'storm']) {
    const same = hero.element === e, lv = same ? hero.elementLv + 1 : Math.max(1, hero.elementLv);
    if (same && hero.elementLv >= 3) continue;
    const text = { fire: 'Hits set foes burning. Level II: burning foes explode when they fall.', frost: 'Hits slow. Three hits freeze solid, and the next blow shatters the ice.', storm: `Lightning jumps from each hit to ${1 + lv} more foes and stuns them.` }[e];
    out.push({ kind: e, icon: e, name: `${ELEMENTS[e].name} Blade`, text, lv: same ? `Level ${lv}` : hero.element === 'steel' ? 'New element' : `Replaces ${ELEMENTS[hero.element].name}, keeps level ${lv}`, apply: () => { hero.element = e; hero.elementLv = lv; hero.applyElementLook(); sfx.boon(); say(e); } });
  }
  const owned = hero.skills.filter(Boolean).map(s => s.id);
  if (!hero.skills[1]) for (const id of ['whirl', 'throw', 'nova']) if (!owned.includes(id)) out.push({ kind: 'skill', icon: SKILLS[id].icon, name: SKILLS[id].name, text: SKILLS[id].text, lv: 'New power', apply: () => { hero.skills[1] = { id, lv: 1, cd: 0 }; sfx.boon(); say('skill'); } });
  for (const s of hero.skills) if (s && s.lv < 3) out.push({ kind: 'skill', icon: SKILLS[s.id].icon, name: `${SKILLS[s.id].name} +`, text: 'Bigger, stronger and 10% faster to recharge.', lv: `Level ${s.lv + 1}`, apply: () => { s.lv++; sfx.boon(); } });
  // pick three of different kinds where possible, weapon and element weighted up
  const shuffled = out.sort(() => Math.random() - 0.5), pick = [], kinds = new Set();
  for (const o of shuffled) { const k = ['fire', 'frost', 'storm'].includes(o.kind) ? 'element' : o.kind; if (!kinds.has(k)) { kinds.add(k); pick.push(o); } if (pick.length === 3) break; }
  for (const o of shuffled) { if (pick.length >= 3) break; if (!pick.includes(o)) pick.push(o); }
  if (!pick.length) pick.push({ kind: 'heal', icon: 'heal', name: 'Rest', text: 'Recover all health.', apply: () => { hero.hp = hero.maxHp; } });
  return pick;
}

async function waveCleared() {
  game.phase = 'cleared'; input.enabled = false;
  ui.banner('Cleared!', `Wave ${game.wave}`);
  sfx.jingle('clear'); setTimeout(() => say('clear'), 300);
  hero.anim.once('Idle_swordLeft', 1.2, { fade: 0.15 }); hero.anim.kick(0.2);
  hero.heal(Math.round(hero.maxHp * 0.2)); ui.hp(hero.hp, hero.maxHp);
  for (let i = 0; i < 3; i++) setTimeout(() => fx.burst({ at: hero.pos.clone().setY(2.5), count: 30, color: [0xfff2a0, 0xffd76b, 0xffffff, 0x9be37a], speed: 7, up: 5, life: 1.1, size: 0.3, gravity: 6 }), i * 220);
  await wait(1700);
  if (hero.dead) return;
  game.phase = 'upgrade'; say('choose');
  const pick = await ui.pick(boonOptions());
  pick.apply();
  ui.hp(hero.hp, hero.maxHp); ui.gear(hero.weaponDef.name, hero.element, hero.elementLv); ui.skills(hero);
  // show off the boon on the knight
  const col = pick.kind in ELEMENTS ? ELEMENTS[pick.kind].spark : [0xfff2a0, 0xffd76b];
  fx.burst({ at: hero.pos.clone().setY(1.2), count: 50, color: col, speed: 6, up: 4, life: 1, size: 0.32, gravity: 2 });
  rings.shock(hero.pos, { color: col[0], to: 5, life: 0.6 });
  hero.anim.once('swordAttackJump', 0.8, { fade: 0.1 }); hero.anim.kick(0.25);
  await wait(900);
  nextWave();
}
const wait = ms => new Promise(r => setTimeout(r, ms));

function clearField() {
  for (const f of world.foes) { f.thaw(); scene.remove(f.object3d); }
  for (const s of world.souls) scene.remove(s.m);
  for (const b of blades) scene.remove(b.holder);
  world.foes.length = world.souls.length = blades.length = 0;
}

function startGame() {
  unlock(); startMusic(); sfx.click();
  clearField();
  hero.reset();
  Object.assign(game, { wave: 0, score: 0, kills: 0, combo: 0, bestCombo: 0, slow: 1, slowT: 0 });
  ui.score(0); ui.combo(0); ui.hp(hero.hp, hero.maxHp); ui.gear(hero.weaponDef.name, hero.element, 0); ui.skills(hero);
  ui.hide('title'); $('over').hidden = true;
  $('hud').hidden = false; $('buttons').hidden = false;
  nextWave();
}
function gameOver() {
  game.phase = 'over'; input.enabled = false;
  let best = 0; try { best = +localStorage.getItem('wildblade.best') || 0; if (game.score > best) localStorage.setItem('wildblade.best', String(game.score)); } catch { /* storage blocked */ }
  $('over-stat').innerHTML = `Wave ${game.wave} · ${game.kills} creatures · best combo ${game.bestCombo}<br>${hero.weaponDef.name} · ${ELEMENTS[hero.element].name}${hero.elementLv ? ' ' + 'I'.repeat(hero.elementLv) : ''}<br><b>${game.score.toLocaleString('en-US')}</b> points${game.score > best ? ' · new best!' : ''}`;
  $('buttons').hidden = true;
  ui.show('over');
}
$('play').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
const camPos = new THREE.Vector3(0, 12, 12), camLook = new THREE.Vector3();
let titleT = 0, manual = false, elapsed = 0;

function frame() {
  clock.update();
  if (!manual) tick(Math.min(clock.getDelta(), 1 / 20));
  requestAnimationFrame(frame);
}

function tick(real) {
  elapsed += real;
  let dt = real;
  if (game.freeze > 0) { game.freeze -= real; dt = 0; }
  if (game.slowT > 0) { game.slowT -= real; dt *= game.slow; if (game.slowT <= 0) game.slow = 1; }

  if (game.phase !== 'title') {
    hero.update(dt, input);
    for (const f of world.foes) f.update(dt, world.foes);
    for (let i = world.foes.length - 1; i >= 0; i--) if (world.foes[i].gone) world.foes.splice(i, 1);
    updateBlades(dt); updateSouls(dt);
    if (game.phase === 'fight') {
      spawnFromQueue(dt);
      const alive = world.foes.filter(f => f.alive).length;
      if (!game.queue.length && !alive && !world.souls.length && hero.alive && !blades.length) { game.clearT += real; if (game.clearT > 0.6) { game.clearT = 0; waveCleared(); } } else game.clearT = 0;
      game.comboT -= dt; if (game.comboT <= 0 && game.combo) { game.combo = 0; ui.combo(0); }
      setIntensity(Math.min(1, alive / 7 + (game.combo > 15 ? 0.3 : 0)), world.foes.some(f => f.alive && f.d.boss));
      ui.skills(hero); ui.roll(hero.rollCd > 0);
      if (Math.abs(hero.hp - (game.lastHp ?? hero.hp)) > 0.01) ui.hp(hero.hp, hero.maxHp);
      game.lastHp = hero.hp;
    } else setIntensity(0.1);
  } else {
    titleT += real;
    hero.anim.update(real, 0, 0); hero.trail.update(real);
    setIntensity(0);
  }

  fx.update(dt); rings.update(dt); slashes.update(dt); bolts.update(dt);
  // fireflies and pollen drifting through the light
  if (Math.random() < 0.25) fx.mote(new THREE.Vector3((Math.random() - 0.5) * 28, 0.3 + Math.random(), (Math.random() - 0.5) * 28), Math.random() < 0.5 ? 0xfff2a0 : 0xd8ff9a, 3.5, 0.09);

  const portrait = camera.aspect < 1, dist = portrait ? 1.22 : 1;
  game.punch *= Math.exp(-6 * real);
  if (game.phase === 'title') {
    const a = titleT * 0.15;
    camPos.set(Math.sin(a) * 6, 2.6, Math.cos(a) * 6); camLook.set(0, 1.1, 0);
    camera.position.copy(camPos);
  } else {
    const want = hero.pos.clone().setY(0).add(new THREE.Vector3(0, 8.6 * dist, 7.4 * dist));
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
window.__wild = { game, world, hero: null, input, scene, camera, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) tick(dt); }, resume() { manual = false; }, boons: () => boonOptions() };
(async () => {
  await loadAssets(p => { $('load-pct').textContent = Math.round(p * 100) + '%'; });
  await loadSounds();
  plantForest();
  hero = world.hero = window.__wild.hero = new Hero(scene, world);
  $('loading').hidden = true;
  try { const best = +localStorage.getItem('wildblade.best') || 0; if (best) $('best').textContent = `Best: ${best.toLocaleString('en-US')}`; } catch { /* storage blocked */ }
  ui.intro();
  requestAnimationFrame(frame);
})().catch(e => { $('loading').textContent = 'The forest could not load: ' + e.message; console.error(e); });
