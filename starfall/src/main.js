// Starfall Outpost: a tower defense on an alien world. Invaders come through the
// portal and follow the canyon to the colony dome. Build turrets on the platforms,
// upgrade them (every level changes how they look), and keep the shield up.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { loadAssets } from './assets.js';
import { buildMap } from './map.js';
import { Tower, TOWERS } from './towers.js';
import { Enemy, ENEMIES } from './enemies.js';
import { createParticles, createRings, createShake, createBolts, flash } from './fx.js';
import { loadSounds, sfx, say, startMusic, setIntensity, unlock } from './audio.js';
import { createUI } from './ui.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
const phone = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2a1e4a, 34, 80);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
const composer = new EffectComposer(renderer, { multisampling: Math.min(phone ? 2 : 4, renderer.capabilities.maxSamples ?? 0) });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera,
  new BloomEffect({ intensity: 1.5, luminanceThreshold: 0.62, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.75 }),
  new VignetteEffect({ offset: 0.3, darkness: 0.55 }),
  new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

// sky: teal horizon into deep violet, with stars
scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vp; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
    void main(){ float y = vp.y; vec3 c = mix(vec3(0.16,0.55,0.62), vec3(0.18,0.09,0.36), smoothstep(-0.05, 0.35, y)); c = mix(c, vec3(0.05,0.03,0.14), smoothstep(0.35, 0.9, y));
      float s = step(0.9985, h(floor(vp * 400.0))) * smoothstep(0.1, 0.5, y); gl_FragColor = vec4(c + s, 1.0); }`,
})));
scene.add(new THREE.HemisphereLight(0x9adfff, 0x4a2a6a, 1.25));
const sun = new THREE.DirectionalLight(0xfff0e0, 2.3);
sun.position.set(10, 22, -6); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 22, bottom: -22, near: 1, far: 70 }); sun.shadow.bias = -0.0006;
scene.add(sun);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- state
const fx = createParticles(scene), rings = createRings(scene), shake = createShake(), bolts = createBolts(scene);
const ui = createUI();
const MAX_LIVES = 20;
const game = { phase: 'title', wave: 0, credits: 220, lives: MAX_LIVES, kills: 0, queue: [], spawnT: 0, speed: 1, inWave: false, score: 0 };
let map = null;
const enemies = [], towers = [], shots = [];
let selected = null, preview = null;

const toScreen = p => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
const world = {
  fx, rings, shake, bolts, camera, get map() { return map; },
  pan: p => Math.max(-0.8, Math.min(0.8, p.x / 10)),

  shoot(kind, from, target, opts) {
    if (kind === 'bolt') {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.4, 2, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.color).multiplyScalar(2.2) }));
      m.position.copy(from); scene.add(m);
      shots.push({ kind, m, target, speed: 22, ...opts });
    } else if (kind === 'shell') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb060).multiplyScalar(2) }));
      const to = target.lead(0.9).setY(0.1);
      m.position.copy(from); scene.add(m);
      shots.push({ kind, m, from: from.clone(), to, t: 0, time: 0.9, ...opts });
    }
  },
  /** Lightning from the coil to a target, then hopping to the nearest others. */
  chain(tower, first, count, dmg) {
    const hit = [first]; let last = first;
    for (let i = 1; i < count; i++) {
      let next = null, best = 3.2;
      for (const e of enemies) if (e.alive && !hit.includes(e)) { const d = e.pos.distanceTo(last.pos); if (d < best) { best = d; next = e; } }
      if (!next) break; hit.push(next); last = next;
    }
    let from = tower.m.muzzle.getWorldPosition(new THREE.Vector3());
    for (const e of hit) { const to = e.center(); bolts.bolt(from, to, 0.18); fx.burst({ at: to, count: 6, color: [0xffffff, 0xd8c8ff, 0xb07aff], speed: 3, up: 1, life: 0.2, size: 0.25, gravity: 0 }); world.damage(e, dmg, tower, 1.2); from = to; }
    sfx.zap(world.pan(tower.pad), hit.length);
  },
  /** Railgun: a beam along the aim that hits every invader near the line. */
  rail(tower, target, dmg) {
    const from = tower.m.muzzle.getWorldPosition(new THREE.Vector3());
    const dir = target.center().sub(from).setY(0).normalize();
    const to = from.clone().addScaledVector(dir, tower.range + 2); to.y = from.y * 0.6;
    const len = from.distanceTo(to);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7ae8).multiplyScalar(2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.copy(from).lerp(to, 0.5); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    scene.add(beam);
    gsap.to(beam.scale, { x: 0.05, z: 0.05, duration: 0.3, ease: 'power2.in', onComplete: () => { scene.remove(beam); beam.geometry.dispose(); beam.material.dispose(); } });
    const line = new THREE.Line3(from.clone().setY(0), to.clone().setY(0)), cp = new THREE.Vector3();
    for (const e of enemies) if (e.alive) { line.closestPointToPoint(e.pos.clone().setY(0), true, cp); if (cp.distanceTo(e.pos.clone().setY(0)) < 0.7 + e.radius) { world.damage(e, dmg, tower, 2); fx.burst({ at: e.center(), count: 12, color: [0xffffff, 0xff7ae8], speed: 5, up: 1, life: 0.35, size: 0.25 }); } }
    fx.burst({ at: from, count: 16, color: [0xffffff, 0xff7ae8], speed: 4, up: 0.5, life: 0.25, size: 0.4, gravity: 0 });
    shake.add(0.18); sfx.rail(world.pan(from));
  },
  /** Cryo: a ring of frost that slows and nicks everything in range. */
  frostPulse(tower, slow, dmg) {
    rings.shock({ x: tower.pad.x, z: tower.pad.z }, { color: 0x9aeaff, from: 0.4, to: tower.range, life: 0.55, opacity: 0.7 });
    for (const e of enemies) if (e.alive && Math.hypot(e.pos.x - tower.pad.x, e.pos.z - tower.pad.z) < tower.range) {
      e.chill(slow, 1.6); world.damage(e, dmg, tower, 0.5);
      fx.burst({ at: e.center(), count: 4, color: [0xffffff, 0xbfefff], speed: 1.2, up: 0.5, life: 0.5, size: 0.22, gravity: 0.5 });
    }
    fx.burst({ at: tower.m.muzzle.getWorldPosition(new THREE.Vector3()), count: 10, color: [0xffffff, 0x9aeaff], speed: 2.5, up: 1, life: 0.6, size: 0.2, gravity: 0.5 });
    sfx.frost(world.pan(tower.pad));
  },
  damage(e, dmg, tower, power = 1) {
    if (!e.alive) return;
    const wasAlive = e.alive;
    e.hit(dmg, power);
    if (power >= 2 || dmg >= 40) { const s = toScreen(e.center().setY(e.pos.y + e.d.height + 0.4)); ui.number(s.x, s.y, String(dmg), 'big'); }
    else sfx.hit(world.pan(e.pos));
    if (wasAlive && !e.alive && tower) tower.kills++;
  },
  onKill(e) {
    game.kills++; game.score += e.d.reward * 10;
    game.credits += e.d.reward; ui.credits(game.credits);
    const s = toScreen(e.center());
    const n = Math.min(6, Math.ceil(e.d.reward / 5));
    for (let i = 0; i < n; i++) setTimeout(() => ui.coin(s.x + (Math.random() - 0.5) * 20, s.y), i * 50);
    if (e.d.boss) { shake.add(0.7); flash('#ffd0f8', 0.4, 0.4); sfx.boom(0, 1.6); }
  },
  onLeak(e) {
    game.lives = Math.max(0, game.lives - e.d.leak);
    ui.lives(game.lives, MAX_LIVES);
    map.shieldMat.uniforms.hit.value = 1; map.shieldMat.uniforms.health.value = game.lives / MAX_LIVES;
    rings.shock({ x: 0, z: 14.4 }, { color: 0xff4ad8, to: 5, life: 0.5 });
    shake.add(0.35); flash('#ff4ad8', 0.25, 0.3); sfx.alarm();
    const s = toScreen(new THREE.Vector3(0, 3.5, 14.4)); ui.number(s.x, s.y, `-${e.d.leak}`, 'leak');
    if (game.lives <= MAX_LIVES * 0.3 && !game.saidCritical) { game.saidCritical = true; say('critical'); }
    if (game.lives <= 0) gameOver();
  },
};

function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    if (s.kind === 'bolt') {
      const to = s.target.alive ? s.target.center() : s.last ?? s.m.position;
      s.last = to.clone();
      const d = to.clone().sub(s.m.position), dist = d.length();
      s.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      if (dist < 0.35 || dist < s.speed * dt) {
        if (s.target.alive) world.damage(s.target, s.dmg, s.tower);
        fx.burst({ at: to, count: 5, color: [0xffffff, s.color], speed: 3, up: 0.5, life: 0.18, size: 0.2, gravity: 0 });
        scene.remove(s.m); s.m.geometry.dispose(); shots.splice(i, 1); continue;
      }
      s.m.position.addScaledVector(d.normalize(), s.speed * dt);
    } else if (s.kind === 'shell') {
      s.t += dt; const k = Math.min(1, s.t / s.time);
      s.m.position.lerpVectors(s.from, s.to, k); s.m.position.y += Math.sin(k * Math.PI) * 4.5;
      if (Math.random() < 0.6) fx.burst({ at: s.m.position, count: 1, color: [0x9a8a8a, 0xffb060], speed: 0.3, up: 0, life: 0.4, size: 0.3, gravity: -0.5 });
      if (k >= 1) {
        for (const e of enemies) if (e.alive && !e.air && e.pos.distanceTo(s.to) < s.splash + e.radius) world.damage(e, s.dmg, s.tower, 1.6);
        rings.shock(s.to, { color: 0xffa040, to: s.splash * 1.6, life: 0.35 });
        fx.burst({ at: s.to.clone().setY(0.3), count: 26, color: [0xffffff, 0xffd27a, 0xff8a3a, 0x6a5a6a], speed: 6, up: 4, life: 0.6, size: 0.35, gravity: 8 });
        shake.add(0.1); sfx.boom(world.pan(s.to));
        scene.remove(s.m); shots.splice(i, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- waves
function waveList(n) {
  // groups of [kind, count, gap seconds]
  const g = [['blip', 4 + n, 0.55]];
  if (n >= 2) g.push(['glob', 2 + Math.floor(n * 0.8), 0.9]);
  if (n >= 3) g.push(['wisp', 1 + Math.floor(n / 2), 0.8]);
  if (n >= 4) g.push(['brute', Math.floor((n - 2) / 2), 2.2]);
  if (n >= 7) g.push(['blip', 6 + n, 0.3]);
  if (n % 5 === 0) g.push(['walker', Math.floor(n / 5), 4]);
  const q = [];
  for (const [kind, count, gap] of g) for (let i = 0; i < count; i++) q.push({ kind, gap });
  return q;
}
const hpScale = n => 1 + (n - 1) * 0.16 + Math.max(0, n - 8) ** 2 * 0.02;
function launchWave() {
  if (game.inWave || game.phase !== 'play') return;
  game.wave++; game.inWave = true; game.queue = waveList(game.wave); game.spawnT = 0.4;
  ui.wave(game.wave); ui.launch(false, 'Wave in progress');
  const boss = game.wave % 5 === 0;
  ui.banner(`Wave ${game.wave}`, boss ? 'Heavy walker detected' : `${game.queue.length} hostiles`, boss);
  say(boss ? 'boss' : 'incoming'); sfx.wave();
  gsap.fromTo(map.ring.material, { emissiveIntensity: 4 }, { emissiveIntensity: 1.4, duration: 1.2 });
}
function updateWave(dt) {
  if (!game.inWave) return;
  if (game.queue.length) {
    game.spawnT -= dt;
    if (game.spawnT <= 0) {
      const next = game.queue.shift();
      const e = new Enemy(scene, world, next.kind, hpScale(game.wave)); enemies.push(e);
      fx.burst({ at: map.portal.position.clone().setY(1.7), count: 12, color: [0xff7ae8, 0xffd0f8], speed: 3, up: 1, life: 0.5, size: 0.3, gravity: 0 });
      game.spawnT = next.gap;
    }
  } else if (!enemies.some(e => e.alive) && game.lives > 0) {
    game.inWave = false;
    const bonus = 30 + game.wave * 8;
    game.credits += bonus; ui.credits(game.credits); ui.bumpCredits();
    ui.banner('Wave repelled', `+${bonus} credits`);
    say('clear'); sfx.jingle('clear');
    ui.launch(true, nextInfo());
  }
}
function nextInfo() { const n = game.wave + 1, q = waveList(n); return `Next: ${q.length} hostiles${n % 5 === 0 ? ' · walker' : ''}`; }

// ---------------------------------------------------------------- building
const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x5affe8, transparent: true, opacity: 0.8, depthWrite: false }));
const rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0x5affe8, transparent: true, opacity: 0.08, depthWrite: false }));
rangeRing.rotation.x = rangeFill.rotation.x = -Math.PI / 2; rangeRing.visible = rangeFill.visible = false;
scene.add(rangeRing, rangeFill);
function showRange(x, z, r, color = 0x5affe8) {
  for (const m of [rangeRing, rangeFill]) { m.visible = true; m.position.set(x, 0.3, z); m.material.color.setHex(color); }
  gsap.to([rangeRing.scale, rangeFill.scale], { x: r, y: r, z: r, duration: 0.25, ease: 'back.out(2)', overwrite: true });
}
function hideRange() { rangeRing.visible = rangeFill.visible = false; }
function deselect() { selected = null; hideRange(); ui.closeSheets(); for (const p of map.pads) p.rim.material.opacity = 0.6; }

function selectPad(pad) {
  deselect(); selected = pad; sfx.click();
  gsap.fromTo(pad.rim.material, { opacity: 1 }, { opacity: 0.6, duration: 0.6, repeat: -1, yoyo: true });
  if (pad.tower) {
    const t = pad.tower;
    showRange(pad.x, pad.z, t.range, t.T.color);
    ui.openTower(t, game.credits, {
      upgrade: () => {
        const c = t.upgradeCost; if (c == null) return;
        if (game.credits < c) { sfx.deny(); ui.denyCredits(); say('credits'); return; }
        game.credits -= c; ui.credits(game.credits); t.upgrade(); sfx.upgrade(); say(t.level === 2 ? 'max' : 'upgrade');
        fx.burst({ at: new THREE.Vector3(pad.x, 1.2, pad.z), count: 30, color: [0xffffff, 0xffd25a, t.T.color], speed: 4, up: 4, life: 0.8, size: 0.3, gravity: 4 });
        rings.shock({ x: pad.x, z: pad.z }, { color: 0xffd25a, to: 2.4, life: 0.4 });
        showRange(pad.x, pad.z, t.range, t.T.color); ui.fillTower(t, game.credits);
      },
      sell: () => {
        game.credits += t.sellValue; ui.credits(game.credits); ui.bumpCredits();
        fx.burst({ at: new THREE.Vector3(pad.x, 0.8, pad.z), count: 20, color: [0x9aa0b8, 0x5affe8], speed: 4, up: 3, life: 0.6, size: 0.3, gravity: 8 });
        gsap.to(t.m.group.scale, { x: 0.1, y: 0.01, z: 0.1, duration: 0.25, ease: 'back.in(2)', onComplete: () => t.remove() });
        towers.splice(towers.indexOf(t), 1); pad.tower = null; sfx.sell(); say('sold'); deselect();
      },
      mode: m => { t.mode = m; },
      close: deselect,
    });
  } else {
    ui.openBuild(game.credits, (type, hover) => {
      const T = TOWERS[type];
      showRange(pad.x, pad.z, T.range[0], T.color);
      if (hover) { ui.tip(`${T.name}: ${T.text}`); return; }
      if (game.credits < T.cost[0]) { sfx.deny(); ui.denyCredits(); ui.tip(`Need ${T.cost[0] - game.credits} more credits.`); say('credits'); return; }
      game.credits -= T.cost[0]; ui.credits(game.credits);
      const t = new Tower(scene, world, type, pad); towers.push(t); pad.tower = t;
      fx.burst({ at: new THREE.Vector3(pad.x, 0.3, pad.z), count: 26, color: [0xffffff, T.color, 0x8a90a8], speed: 4, up: 3, life: 0.6, size: 0.32, gravity: 6 });
      rings.shock({ x: pad.x, z: pad.z }, { color: T.color, to: 2.2, life: 0.4 });
      sfx.build(); say('built'); deselect();
    }, deselect);
  }
}

// tap: platform or turret under the finger
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerdown', e => {
  if (game.phase !== 'play') return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const targets = [...map.pads.map(p => p.mesh), ...towers.map(t => t.m.group)];
  const hit = ray.intersectObjects(targets, true)[0];
  if (!hit) { deselect(); return; }
  let o = hit.object; while (o && o.userData.pad === undefined && !towers.some(t => t.m.group === o)) o = o.parent;
  const pad = o?.userData.pad !== undefined ? map.pads[o.userData.pad] : towers.find(t => t.m.group === o)?.pad;
  if (pad) selectPad(pad);
});
$('launch').addEventListener('click', () => { unlock(); sfx.click(); launchWave(); });
$('speed').addEventListener('click', () => { game.speed = game.speed === 1 ? 2 : 1; $('speed').textContent = game.speed + '×'; $('speed').classList.toggle('on', game.speed === 2); sfx.click(); });

// ---------------------------------------------------------------- flow
function startGame() {
  unlock(); startMusic(); sfx.click();
  for (const e of enemies) { scene.remove(e.object3d); scene.remove(e.bar); }
  for (const t of towers) { t.remove(); t.pad.tower = null; }
  for (const s of shots) scene.remove(s.m);
  enemies.length = towers.length = shots.length = 0;
  Object.assign(game, { phase: 'play', wave: 0, credits: 220, lives: MAX_LIVES, kills: 0, queue: [], inWave: false, score: 0, saidCritical: false });
  map.shieldMat.uniforms.health.value = 1;
  ui.credits(game.credits); ui.lives(game.lives, MAX_LIVES); ui.wave(0);
  ui.hide('title'); $('over').hidden = true; $('hud').hidden = false;
  ui.launch(true, nextInfo());
  setTimeout(() => say('welcome'), 400);
  // point out the platforms
  map.pads.forEach((p, i) => gsap.fromTo(p.rim.material, { opacity: 1 }, { opacity: 0.6, duration: 0.5, delay: i * 0.04, repeat: 3, yoyo: true }));
}
function gameOver() {
  if (game.phase === 'over') return;
  game.phase = 'over'; deselect();
  sfx.jingle('lose'); setTimeout(() => say('lost'), 500);
  let best = 0; try { best = +localStorage.getItem('starfall.best') || 0; if (game.wave > best) localStorage.setItem('starfall.best', String(game.wave)); } catch { /* storage blocked */ }
  $('over-stat').innerHTML = `Survived <b>${game.wave - 1}</b> waves · <b>${game.kills}</b> invaders destroyed<br><b>${towers.length}</b> turrets standing${game.wave > best ? ' · new record!' : ''}`;
  setTimeout(() => { $('hud').hidden = true; ui.show('over'); }, 1600);
}
$('play').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
let manual = false, elapsed = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function frame() { clock.update(); if (!manual) tick(Math.min(clock.getDelta(), 1 / 20)); requestAnimationFrame(frame); }
function tick(real, draw = true) {
  elapsed += real;
  const dt = game.phase === 'play' ? real * game.speed : real;
  if (game.phase === 'play' || game.phase === 'over') {
    updateWave(dt);
    for (const e of enemies) e.update(dt);
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].gone) enemies.splice(i, 1);
    if (game.phase === 'play') for (const t of towers) t.update(dt, enemies);
    updateShots(dt);
    const alive = enemies.filter(e => e.alive).length;
    setIntensity(game.inWave ? Math.min(1, 0.2 + alive / 14) : 0.1, enemies.some(e => e.alive && e.d.boss));
  } else setIntensity(0.05);
  fx.update(dt); rings.update(dt); bolts.update(dt);
  map.shieldMat.uniforms.time.value = elapsed;
  map.shieldMat.uniforms.hit.value *= Math.exp(-4 * real);
  map.swirl.rotation.z += real * 2; map.ring.rotation.z -= real * 0.4;
  if (Math.random() < 0.3) fx.mote(map.portal.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 2, (Math.random() - 0.5) * 0.6)), 0xff7ae8, 1.2, 0.12);
  if (Math.random() < 0.2) fx.mote(new THREE.Vector3((Math.random() - 0.5) * 26, 0.2, (Math.random() - 0.5) * 36), 0x9affea, 3, 0.08);

  // camera: frames the whole valley; portrait screens sit farther back
  const portrait = camera.aspect < 1;
  if (game.phase === 'title') {
    const a = elapsed * 0.08;
    camPos.set(Math.sin(a) * 18, 16, 4 + Math.cos(a) * 16); camLook.set(0, 0, 0);
  } else {
    const fit = portrait ? Math.max(1, 0.62 / camera.aspect) : Math.max(0.78, 1.25 / camera.aspect);
    camPos.lerp(new THREE.Vector3(0, 25 * fit, 21 * fit), 1 - Math.exp(-3 * real));
    camLook.lerp(new THREE.Vector3(0, 0, 0.5), 1 - Math.exp(-3 * real));
  }
  camera.position.copy(camPos).add(shake.update(real));
  camera.lookAt(camLook);
  camera.rotation.z += shake.roll;
  if (draw) composer.render(real);
}

// ---------------------------------------------------------------- boot
window.__star = { game, world, enemies, towers, scene, camera, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) tick(dt, i === n - 1); }, resume() { manual = false; }, selectPad: i => selectPad(map.pads[i]), launch: launchWave };
(async () => {
  await loadAssets(p => { $('load-pct').textContent = Math.round(p * 100) + '%'; });
  await loadSounds();
  map = buildMap(scene); window.__star.map = map;
  camPos.set(0, 16, 20);
  $('loading').hidden = true;
  try { const best = +localStorage.getItem('starfall.best') || 0; if (best) $('best').textContent = `Record: wave ${best}`; } catch { /* storage blocked */ }
  ui.intro();
  requestAnimationFrame(frame);
})().catch(e => { $('loading').textContent = 'Uplink failed: ' + e.message; console.error(e); });
