// Elemental powers on the blade. Each element changes how the sword looks
// (glow, particles, trail and slash colours) and what a hit does.
//   Fire:  burn over time; level 2+ kills explode and spread the burn.
//   Frost: each hit slows; three stacks freeze; a frozen foe shatters for bonus damage.
//   Storm: lightning jumps to nearby foes and stuns them.
import * as THREE from 'three';
import { sfx } from './audio.js';

export const ELEMENTS = {
  steel: { name: 'Steel', glow: 0x000000, trail: 0xfff0d0, slash: 0xffe8c0, spark: [0xffffff, 0xffe2a0, 0xffb060] },
  fire:  { name: 'Fire', glow: 0xff4a10, trail: 0xff8a30, slash: 0xff7a2a, spark: [0xff4a10, 0xffa040, 0xffe080], mote: [0xff5a10, 0xffa040] },
  frost: { name: 'Frost', glow: 0x3ab8ff, trail: 0xaee8ff, slash: 0x8ad8ff, spark: [0xffffff, 0xbfefff, 0x7ad8ff], mote: [0xdff6ff, 0x9ae0ff] },
  storm: { name: 'Storm', glow: 0x6a5cff, trail: 0xd0c8ff, slash: 0xa89cff, spark: [0xffffff, 0xd8d0ff, 0x8a7cff], mote: [0xffffff, 0xb0a8ff] },
};

const iceGeo = new THREE.IcosahedronGeometry(1, 0);
const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x2a8acc, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.6 });

/** Called for every sword or ability hit on a foe. Returns the damage multiplier. */
export function onElementHit(world, foe, element, level, dmg, chained = false) {
  if (!level || element === 'steel') return 1;
  const s = foe.status;
  if (element === 'fire') {
    s.burn = { t: 3, dps: 3 + 3 * level, tick: 0.5, level };
    world.fx.burst({ at: foe.center(), count: 8, color: ELEMENTS.fire.spark, speed: 3, up: 2, life: 0.5, size: 0.3, gravity: -1 });
    sfx.fire(world.pan(foe.pos));
  }
  if (element === 'frost') {
    if (s.frozen > 0) {
      // shatter: bonus damage, the ice bursts
      s.frozen = 0; foe.thaw();
      world.fx.burst({ at: foe.center(), count: 30, color: ELEMENTS.frost.spark, speed: 7, up: 3, life: 0.7, size: 0.28, gravity: 10 });
      world.number(foe.center().add(new THREE.Vector3(0, 0.8, 0)), 'Shatter!', 'crit');
      sfx.shatter(world.pan(foe.pos));
      return 1.8;
    }
    s.chill = Math.min(3, (s.chill ?? 0) + 1); s.chillT = 3;
    if (s.chill >= 3 && !foe.d.boss) { s.frozen = 1.3 + 0.35 * level; s.chill = 0; foe.freeze(); sfx.freeze(world.pan(foe.pos)); }
    else sfx.frost(world.pan(foe.pos));
    world.fx.burst({ at: foe.center(), count: 6, color: ELEMENTS.frost.spark, speed: 2, up: 1, life: 0.6, size: 0.25, gravity: 1 });
  }
  if (element === 'storm' && !chained) {
    const from = foe.center(), hit = new Set([foe]);
    let last = foe;
    for (let i = 0; i < 1 + level; i++) {
      let next = null, best = 5.5;
      for (const f of world.foes) if (f.alive && !hit.has(f) && f.state !== 'rise') { const d = f.pos.distanceTo(last.pos); if (d < best) { best = d; next = f; } }
      if (!next) break;
      world.bolts.bolt(last.center(), next.center());
      hit.add(next);
      next.hit(Math.round(dmg * 0.5), 0.9, last.pos, { element: 'storm', level, chained: true });
      next.status.stun = 0.45;
      last = next;
    }
    foe.status.stun = 0.35;
    world.bolts.bolt(from.clone().add(new THREE.Vector3(0, 1.2, 0)), from);
    sfx.zap(world.pan(foe.pos), hit.size);
  }
  return 1;
}

/** Fire level 2+: a burning foe that dies explodes and lights its neighbours. */
export function onElementKill(world, foe) {
  const b = foe.status.burn;
  if (!b || b.level < 2) return;
  const at = foe.center();
  world.fx.burst({ at, count: 40, color: ELEMENTS.fire.spark, speed: 8, up: 4, life: 0.7, size: 0.4, gravity: 4 });
  world.rings.shock(foe.pos, { color: 0xff6a20, to: 3.2, life: 0.4 });
  world.shake.add(0.25);
  sfx.boom(world.pan(foe.pos));
  for (const f of world.foes) if (f !== foe && f.alive && f.pos.distanceTo(foe.pos) < 3) f.hit(8 * b.level, 1.2, foe.pos, { element: 'fire', level: b.level });
}

/** Per-frame status: burn ticks, chill slows, freeze holds, stun stops. Returns the speed multiplier. */
export function updateStatus(world, foe, dt) {
  const s = foe.status;
  let speed = 1;
  if (s.burn) {
    s.burn.t -= dt; s.burn.tick -= dt;
    if (Math.random() < 0.6) world.fx.burst({ at: foe.center().add(new THREE.Vector3((Math.random() - 0.5) * foe.radius, 0, (Math.random() - 0.5) * foe.radius)), count: 1, color: ELEMENTS.fire.mote, speed: 0.5, up: 1.5, life: 0.5, size: 0.35 * Math.max(1, foe.d.height), gravity: -2 });
    if (s.burn.tick <= 0) { s.burn.tick = 0.5; foe.hit(Math.round(s.burn.dps * 0.5), 0, null, { dot: true }); }
    if (s.burn.t <= 0) s.burn = null;
  }
  if (s.chillT > 0) { s.chillT -= dt; speed *= 1 - 0.2 * s.chill; if (s.chillT <= 0) s.chill = 0; }
  if (s.frozen > 0) { s.frozen -= dt; speed = 0; if (s.frozen <= 0) foe.thaw(); }
  if (s.stun > 0) { s.stun -= dt; speed = 0; if (Math.random() < 0.4) world.fx.burst({ at: foe.center(), count: 1, color: ELEMENTS.storm.spark, speed: 3, up: 1, life: 0.15, size: 0.2, gravity: 0 }); }
  return speed;
}

/** The ice block that encases a frozen foe. */
export function iceBlock(foe) {
  const m = new THREE.Mesh(iceGeo, iceMat);
  const r = Math.max(foe.radius * 1.4, foe.d.height * 0.55);
  m.scale.set(r, foe.d.height * 0.65, r);
  m.position.y = foe.d.height * 0.45;
  m.rotation.y = Math.random() * 3;
  return m;
}
