// Turrets, built from shapes in code so every upgrade visibly changes them:
// more barrels, more coils, bigger crystals, brighter glow.
//   Blaster: rapid bolts, hits ground and air
//   Mortar:  lobs shells that burst in an area, ground only
//   Tesla:   lightning that chains between invaders
//   Cryo:    frost pulses that slow everything in range
//   Rail:    charges, then a beam that pierces the whole line
import * as THREE from 'three';
import { gsap } from 'gsap';
import { sfx } from './audio.js';

export const TOWERS = {
  blaster: { name: 'Blaster', color: 0x4ae8ff, cost: [70, 60, 110], range: [4.2, 4.6, 5.0], rate: [3.2, 4.2, 5.5], dmg: [6, 9, 14], air: true, ground: true, text: 'Rapid bolts. Hits flyers.' },
  mortar: { name: 'Mortar', color: 0xff8a3a, cost: [110, 90, 160], range: [6.5, 7.2, 8], rate: [0.55, 0.7, 0.85], dmg: [28, 45, 75], splash: [1.5, 1.8, 2.2], air: false, ground: true, text: 'Shells burst in an area. Ground only.' },
  tesla: { name: 'Tesla', color: 0xb07aff, cost: [130, 110, 180], range: [3.6, 3.9, 4.3], rate: [0.9, 1.1, 1.3], dmg: [14, 20, 30], chain: [2, 3, 5], air: true, ground: true, text: 'Lightning chains between foes.' },
  cryo: { name: 'Cryo', color: 0x9aeaff, cost: [90, 80, 130], range: [3.4, 3.8, 4.2], rate: [0.8, 0.9, 1.0], dmg: [2, 4, 6], slow: [0.35, 0.45, 0.55], air: true, ground: true, text: 'Frost pulses slow everything near.' },
  rail: { name: 'Railgun', color: 0xff4ad8, cost: [180, 150, 240], range: [9, 10, 11], rate: [0.32, 0.38, 0.45], dmg: [70, 120, 200], air: true, ground: true, text: 'Slow, huge beam that pierces the line.' },
};
export const TOWER_ORDER = ['blaster', 'mortar', 'tesla', 'cryo', 'rail'];

const metal = new THREE.MeshStandardMaterial({ color: 0xd0d6e2, metalness: 0.55, roughness: 0.35 });
const dark = new THREE.MeshStandardMaterial({ color: 0x3a3e52, metalness: 0.6, roughness: 0.45 });
const accentCache = {};
const accent = (hex, lv) => (accentCache[hex + ':' + lv] ??= new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.5 + lv * 0.6, metalness: 0.3, roughness: 0.3 }));
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };

/** Builds the model for a turret at a level (0..2). Returns { group, head, barrels, muzzle, glow }. */
function buildModel(type, lv) {
  const T = TOWERS[type], A = accent(T.color, lv);
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.36, 8), dark, 0, 0.42, 0));
  group.add(mesh(new THREE.TorusGeometry(0.64, 0.05, 6, 16), A, 0, 0.58, 0)).rotation.x = Math.PI / 2;
  for (let i = 0; i < lv; i++) group.add(mesh(new THREE.TorusGeometry(0.66 - i * 0.04, 0.04, 6, 16), A, 0, 0.32 - i * 0.1, 0)).rotation.x = Math.PI / 2; // level bands
  const head = new THREE.Group(); head.position.y = 0.6; group.add(head);
  const barrels = [];
  let muzzle = new THREE.Object3D(), glow = null;

  if (type === 'blaster') {
    head.add(mesh(new THREE.BoxGeometry(0.62, 0.42, 0.66), metal, 0, 0.3, 0));
    head.add(mesh(new THREE.BoxGeometry(0.64, 0.08, 0.3), A, 0, 0.42, -0.1));
    const n = lv + 1, spread = 0.22;
    for (let i = 0; i < n; i++) {
      const b = new THREE.Group(); b.position.set((i - (n - 1) / 2) * spread, 0.3 + (lv === 2 && i === 1 ? 0.12 : 0), 0.3);
      b.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 8), dark, 0, 0, 0.32)).rotation.x = Math.PI / 2;
      b.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), A, 0, 0, 0.66)).rotation.x = Math.PI / 2;
      head.add(b); barrels.push(b);
    }
    if (lv === 2) { head.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), metal, -0.22, 0.75, -0.2)); glow = mesh(new THREE.SphereGeometry(0.07, 8, 6), A, -0.22, 1.02, -0.2); head.add(glow); }
    muzzle.position.set(0, 0.3, 1.0);
  }
  if (type === 'mortar') {
    head.add(mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal, 0, 0.05, 0));
    const n = lv + 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = n > 1 ? 0.2 : 0;
      const b = new THREE.Group(); b.position.set(Math.sin(a) * r, 0.35, Math.cos(a) * r * 0.5); b.rotation.x = -0.75;
      b.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10), dark, 0, 0.3, 0));
      b.add(mesh(new THREE.TorusGeometry(0.17, 0.04, 6, 12), A, 0, 0.62, 0)).rotation.x = Math.PI / 2;
      head.add(b); barrels.push(b);
    }
    muzzle.position.set(0, 0.95, 0.4);
  }
  if (type === 'tesla') {
    head.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.4 + lv * 0.25, 8), metal, 0, 0.7 + lv * 0.12, 0));
    const rings = 2 + lv;
    for (let i = 0; i < rings; i++) head.add(mesh(new THREE.TorusGeometry(0.34 - i * 0.04, 0.06, 6, 16), A, 0, 0.35 + i * 0.32, 0)).rotation.x = Math.PI / 2;
    glow = mesh(new THREE.SphereGeometry(0.22 + lv * 0.06, 14, 10), A, 0, 1.55 + lv * 0.25, 0); head.add(glow);
    muzzle = glow;
  }
  if (type === 'cryo') {
    head.add(mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 8), metal, 0, 0.25, 0));
    const dish = mesh(new THREE.CylinderGeometry(0.55, 0.15, 0.25, 16, 1, true), metal, 0, 0.62, 0.05); dish.material = metal; dish.rotation.x = -0.5; head.add(dish);
    for (let i = 0; i < lv * 2; i++) { const a = (i / (lv * 2)) * Math.PI * 2; const f = mesh(new THREE.BoxGeometry(0.06, 0.4, 0.22), A, Math.sin(a) * 0.36, 0.3, Math.cos(a) * 0.36); f.rotation.y = a; head.add(f); }
    glow = mesh(new THREE.OctahedronGeometry(0.2 + lv * 0.07, 0), A, 0, 1.0 + lv * 0.1, 0); head.add(glow);
    muzzle = glow;
  }
  if (type === 'rail') {
    head.add(mesh(new THREE.BoxGeometry(0.5, 0.36, 0.6), metal, 0, 0.3, -0.1));
    const b = new THREE.Group(); b.position.set(0, 0.32, 0.1);
    b.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 1.7), dark, -0.1, 0, 0.8)); b.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 1.7), dark, 0.1, 0, 0.8));
    const coils = 2 + (lv === 2 ? 3 : lv);
    for (let i = 0; i < coils; i++) b.add(mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14), A, 0, 0, 0.2 + i * (1.3 / coils)));
    head.add(b); barrels.push(b);
    glow = mesh(new THREE.SphereGeometry(0.1, 10, 8), A, 0, 0, 1.7); b.add(glow);
    muzzle = glow;
  }
  if (muzzle.parent == null) head.add(muzzle);
  return { group, head, barrels, muzzle, glow };
}

export class Tower {
  constructor(scene, world, type, pad) {
    this.scene = scene; this.world = world; this.type = type; this.pad = pad; this.T = TOWERS[type];
    this.level = 0; this.cd = 0.5; this.yaw = 0; this.mode = 'first'; this.spent = this.T.cost[0]; this.kills = 0; this.charge = 0;
    this.rebuild(true);
  }
  get range() { return this.T.range[this.level]; }
  get upgradeCost() { return this.level < 2 ? this.T.cost[this.level + 1] : null; }
  get sellValue() { return Math.round(this.spent * 0.7); }

  rebuild(first = false) {
    if (this.m) this.scene.remove(this.m.group);
    this.m = buildModel(this.type, this.level);
    this.m.group.position.set(this.pad.x, 0.15, this.pad.z);
    this.m.group.children.forEach(c => c.scale.multiplyScalar(1.35)); // turrets read at phone size
    this.m.group.children.forEach(c => c.position.multiplyScalar(1.35));
    this.m.head.rotation.y = this.yaw;
    this.scene.add(this.m.group);
    // build animation: rise out of the platform with an overshoot
    const g = this.m.group;
    if (first) { g.scale.set(0.2, 0.01, 0.2); gsap.to(g.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)' }); }
    else { g.scale.set(1.25, 0.7, 1.25); gsap.to(g.scale, { x: 1, y: 1, z: 1, duration: 0.55, ease: 'elastic.out(1.2, 0.4)' }); }
  }
  upgrade() { this.spent += this.upgradeCost; this.level++; this.rebuild(); }
  remove() { this.scene.remove(this.m.group); }

  /** Picks a target in range by the tower's mode: first along the path, strongest, or closest. */
  pick(enemies) {
    let best = null, score = -Infinity;
    for (const e of enemies) {
      if (!e.alive || (e.air && !this.T.air) || (!e.air && !this.T.ground)) continue;
      const d = Math.hypot(e.pos.x - this.pad.x, e.pos.z - this.pad.z);
      if (d > this.range || (this.type === 'mortar' && d < 1.4)) continue;
      const s = this.mode === 'first' ? e.s : this.mode === 'strong' ? e.hp : -d;
      if (s > score) { score = s; best = e; }
    }
    return best;
  }

  update(dt, enemies) {
    this.cd -= dt;
    const m = this.m, T = this.T, lv = this.level;
    // recoil: each barrel's parts slide back on a shot and ease forward again
    for (const b of m.barrels) { b.userData.kick = (b.userData.kick ?? 0) * Math.exp(-12 * dt); b.children.forEach(c => { c.userData.z0 ??= c.position.z; c.position.z = c.userData.z0 - b.userData.kick; }); }
    if (m.glow) m.glow.scale.setScalar(1 + 0.12 * Math.sin(performance.now() / 180 + this.pad.x) + this.charge * 0.8);

    if (this.type === 'cryo') {
      if (this.cd <= 0 && enemies.some(e => e.alive && Math.hypot(e.pos.x - this.pad.x, e.pos.z - this.pad.z) < this.range)) {
        this.cd = 1 / T.rate[lv];
        this.world.frostPulse(this, T.slow[lv], T.dmg[lv]);
      }
      m.head.rotation.y += dt * 0.6;
      return;
    }
    const target = this.pick(enemies);
    this.target = target;
    if (!target) { this.charge = Math.max(0, this.charge - dt * 2); return; }
    if (this.type !== 'tesla') {
      const lead = target.lead(this.type === 'mortar' ? 0.9 : this.type === 'blaster' ? 0.15 : 0);
      const want = Math.atan2(lead.x - this.pad.x, lead.z - this.pad.z);
      const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += d * (1 - Math.exp(-10 * dt));
      m.head.rotation.y = this.yaw;
      if (Math.abs(d) > 0.25) return;
    }
    if (this.type === 'rail') {
      this.charge = Math.min(1, this.charge + dt * 2.6);
      if (this.cd > 0 || this.charge < 1) return;
      this.charge = 0;
    }
    if (this.cd > 0) return;
    this.cd = 1 / T.rate[lv];
    this.fire(target);
  }

  fire(target) {
    const m = this.m, T = this.T, lv = this.level, W = this.world;
    const muzzle = m.muzzle.getWorldPosition(new THREE.Vector3());
    const bi = (this.shot = ((this.shot ?? -1) + 1) % Math.max(1, m.barrels.length));
    if (m.barrels[bi]) m.barrels[bi].userData.kick = this.type === 'rail' ? 0.35 : 0.18;
    if (this.type === 'blaster') {
      const b = m.barrels[bi]; const from = b ? b.localToWorld(new THREE.Vector3(0, 0, 0.75)) : muzzle;
      W.fx.burst({ at: from, count: 3, color: [0xffffff, T.color], speed: 2, up: 0, life: 0.08, size: 0.35, gravity: 0 });
      W.shoot('bolt', from, target, { dmg: T.dmg[lv], color: T.color, tower: this });
      sfx.laser(W.pan(from));
    }
    if (this.type === 'mortar') {
      const b = m.barrels[bi]; const from = b ? b.localToWorld(new THREE.Vector3(0, 0.7, 0)) : muzzle;
      W.fx.burst({ at: from, count: 10, color: [0xffd27a, 0xff8a3a, 0x8a8a8a], speed: 3, up: 2, life: 0.4, size: 0.35, gravity: -1 });
      W.shoot('shell', from, target, { dmg: T.dmg[lv], splash: T.splash[lv], color: T.color, tower: this });
      sfx.mortar(W.pan(from));
    }
    if (this.type === 'tesla') W.chain(this, target, T.chain[lv], T.dmg[lv]);
    if (this.type === 'rail') W.rail(this, target, T.dmg[lv]);
  }
}
