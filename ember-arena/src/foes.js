// Skeletons. Every attack is telegraphed: a red sector fills on the ground
// during the wind-up, so the player can read it and dash out.
import * as THREE from 'three';
import { buildFoe, FOES } from './assets.js';
import { createAnimator } from './anim.js';
import { sfx } from './audio.js';

const orbGeo = new THREE.SphereGeometry(0.22, 12, 10);
const orbMat = new THREE.MeshBasicMaterial({ color: 0xd890ff });
const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

export class Foe {
  constructor(scene, world, kind, at) {
    this.world = world; this.kind = kind; this.d = FOES[kind];
    const b = buildFoe(kind);
    this.object3d = b.group; this.mats = b.mats;
    this.anim = createAnimator(b.root, { walk: 'Walking_A', run: 'Running_A' });
    this.anim.loop('Idle', 0);
    scene.add(this.object3d);
    this.pos = this.object3d.position.copy(at);
    this.pos.y = -2;
    this.vel = new THREE.Vector3();
    this.yaw = Math.atan2(-at.x, -at.z); this.object3d.rotation.y = this.yaw;
    this.hp = this.d.hp * world.hpScale; this.maxHp = this.hp;
    this.state = 'rise'; this.t = 0; this.cd = 0.6 + Math.random() * 1.2; this.flash = 0; this.stagger = 0; this.attacks = 0;
    this.radius = 0.5 * this.d.scale;
    world.fx.burst({ at: at.clone().setY(0.1), count: 26, color: [0x8a5a3a, 0x5a3a2a, 0xff7a2f], speed: 4, up: 4, life: 0.8, size: 0.35, gravity: 9 });
    world.rings.shock(at, { color: 0xff5a2a, to: 2.4, life: 0.6 });
    sfx.rise(world.pan(at));
  }

  get alive() { return this.state !== 'dead'; }

  /** Damage from the knight. power >= 1.5 staggers even the big ones. */
  hit(dmg, power, from) {
    if (!this.alive || this.state === 'rise') return false;
    this.hp -= dmg; this.flash = 1;
    const away = this.pos.clone().sub(from).setY(0).normalize();
    const heavy = this.d.boss ? 0.25 : this.kind === 'warrior' ? 0.6 : 1;
    this.vel.addScaledVector(away, (3 + power * 3.5) * heavy);
    this.anim.kick(-0.14 * power);
    const poise = this.d.boss ? 2.5 : this.kind === 'warrior' ? 1.5 : 0;
    if (power >= poise || this.state !== 'windup') {
      this.stagger = 0.18 + 0.1 * power * heavy;
      if (this.state === 'windup' && power >= poise) this.cancelAttack();
      if (this.state !== 'windup') this.anim.once(Math.random() < 0.5 ? 'Hit_A' : 'Hit_B', 0.32, { fade: 0.04 });
    }
    if (this.hp <= 0) this.die(power);
    return true;
  }

  cancelAttack() { this.tele && (this.tele.done = true); this.tele = null; this.anim.cancel(); this.state = 'chase'; this.cd = 0.8; }

  die(power) {
    this.state = 'dead'; this.t = 0;
    this.tele && (this.tele.done = true);
    this.anim.die('Death_A');
    this.vel.multiplyScalar(1.6);
    const at = this.pos.clone().setY(1);
    this.world.fx.burst({ at, count: 30 + 10 * this.d.scale, color: [0xf2e6d0, 0xd8c8a8, 0xffffff], speed: 6 * power, up: 3, life: 0.9, size: 0.3, gravity: 12 });
    this.world.fx.burst({ at, count: 18, color: [0xff7a2f, 0xffc26b], speed: 4, up: 2, life: 0.6, size: 0.25, gravity: 3 });
    sfx.bones(this.world.pan(this.pos));
    this.world.onFoeDeath(this);
  }

  attack() {
    const d = this.d, hero = this.world.hero;
    this.state = 'windup'; this.t = 0; this.attacks++;
    this.yaw = Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z);
    const slam = d.boss && this.attacks % 3 === 0;
    this.slam = slam;
    const windup = d.windup + (slam ? 0.35 : 0);
    if (!d.ranged) this.tele = this.world.rings.telegraph(this.pos, this.yaw, slam ? 4.5 : d.reach + 0.4, slam ? Math.PI * 2 : 1.9, windup);
    sfx.warn(this.world.pan(this.pos));
    this.anim.kick(-0.1); // crouch into the wind-up
    this.anim.once(slam ? '2H_Melee_Attack_Chop' : d.attack, windup + 0.4, {
      fade: 0.1, windup, part: 0.42,
      onStrike: () => this.release(),
    });
  }

  release() {
    const d = this.d, hero = this.world.hero;
    this.state = 'recover'; this.t = 0; this.cd = (d.boss ? 1.6 : 1.4) + Math.random();
    if (this.tele) this.tele.done = true; this.tele = null;
    this.anim.kick(0.14); this.anim.dip(0.15);
    if (d.ranged) { this.world.spawnOrb(this); sfx.orb(this.world.pan(this.pos)); return; }
    sfx.swing(d.boss ? 1.8 : 1);
    const toHero = hero.pos.clone().sub(this.pos).setY(0), dist = toHero.length();
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(toHero.x, toHero.z) - this.yaw), Math.cos(Math.atan2(toHero.x, toHero.z) - this.yaw)));
    if (this.slam) {
      this.world.rings.shock(this.pos, { color: 0xff4a2a, to: 9, life: 0.5 });
      this.world.fx.burst({ at: this.pos.clone().setY(0.2), count: 40, color: [0x8a6a5a, 0xff7a2f], speed: 9, up: 3, life: 0.7, size: 0.4 });
      this.world.shake.add(0.6); sfx.boom(this.world.pan(this.pos));
      if (dist < 4.6) hero.hurt(d.damage + 8, this.pos);
    } else if (dist < d.reach + 0.5 + hero.radius && ang < 1.0) hero.hurt(d.damage, this.pos);
  }

  update(dt, foes) {
    this.t += dt; this.cd -= dt; this.stagger = Math.max(0, this.stagger - dt);
    const hero = this.world.hero, d = this.d;
    const to = hero.pos.clone().sub(this.pos).setY(0), dist = to.length();
    let move = new THREE.Vector3(), speed = 0;

    if (this.state === 'rise') {
      this.pos.y = Math.min(0, -2 + this.t * 3.2);
      if (Math.random() < 0.5) this.world.fx.burst({ at: this.pos.clone().setY(0.1), count: 2, color: 0x7a5a4a, speed: 2, up: 2, life: 0.5, size: 0.3 });
      if (this.t > 0.65) { this.pos.y = 0; this.state = 'chase'; this.anim.kick(0.2); }
    } else if (this.state === 'chase' && this.stagger <= 0 && hero.alive) {
      const dir = to.clone().normalize();
      if (d.ranged) {
        // mages hold 5 to 8 m away and circle
        const side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(this.circle ??= Math.random() < 0.5 ? 1 : -1);
        move.addScaledVector(dir, dist > 8 ? 1 : dist < 5 ? -1 : 0).addScaledVector(side, 0.6);
      } else if (dist > d.reach * 0.8) move.copy(dir);
      // keep apart from each other
      for (const f of foes) if (f !== this && f.alive) {
        const away = this.pos.clone().sub(f.pos).setY(0), l = away.length(), min = this.radius + f.radius + 0.4;
        if (l < min && l > 0.001) move.addScaledVector(away.normalize(), (min - l) / min * 1.6);
      }
      if (move.lengthSq() > 0.01) { speed = Math.min(1, move.length()); move.normalize().multiplyScalar(d.speed * speed); }
      this.yaw = lerpAngle(this.yaw, Math.atan2(dir.x, dir.z), 1 - Math.exp(-8 * dt));
      const inRange = d.ranged ? dist < d.reach : dist < d.reach + 0.3;
      if (inRange && this.cd <= 0 && this.world.attackSlot(this)) this.attack();
    } else if (this.state === 'windup') {
      if (!d.ranged && !this.slam) this.yaw = lerpAngle(this.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-2.5 * dt));
      if (this.tele) { this.tele.grp.position.set(this.pos.x, 0.05, this.pos.z); this.tele.grp.rotation.z = this.yaw + Math.PI; }
    } else if (this.state === 'recover') {
      if (this.t > 0.5) this.state = 'chase';
    } else if (this.state === 'dead') {
      if (this.t > 1.2) this.pos.y -= dt * 1.2; // sink into the ground
      if (this.t > 2.4) { this.object3d.parent?.remove(this.object3d); this.gone = true; }
    }

    this.vel.multiplyScalar(Math.exp(-7 * dt));
    this.pos.addScaledVector(move, dt).addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z), R = this.world.radius - 0.4;
    if (r > R) { this.pos.x *= R / r; this.pos.z *= R / r; }
    this.object3d.rotation.y = this.yaw;
    if (this.state === 'chase' && this.stagger <= 0) this.anim.loop(speed > 0.1 ? 'loco' : 'Idle', 0.2);
    this.anim.update(dt, speed * 0.55, 0);
    this.flash = Math.max(0, this.flash - dt * 7);
    const w = this.state === 'windup' ? 0.35 + 0.35 * Math.sin(this.t * 30) : 0; // warning glow while winding up
    for (const m of this.mats) m.emissive.setRGB(this.flash + w, this.flash + w * 0.2, this.flash + w * 0.1);
  }
}

/** Mage bolt: a glowing orb that drifts toward the knight and bursts on contact. */
export class Orb {
  constructor(scene, world, from) {
    this.world = world;
    this.mesh = new THREE.Mesh(orbGeo, orbMat);
    const core = new THREE.Mesh(orbGeo, coreMat); core.scale.setScalar(0.55); this.mesh.add(core);
    this.mesh.position.copy(from.pos).add(new THREE.Vector3(Math.sin(from.yaw) * 0.6, 1.4, Math.cos(from.yaw) * 0.6));
    scene.add(this.mesh);
    const to = world.hero.pos.clone().setY(1).sub(this.mesh.position).normalize();
    this.vel = to.multiplyScalar(6.5); this.t = 0; this.damage = from.d.damage;
  }
  update(dt) {
    this.t += dt;
    const want = this.world.hero.pos.clone().setY(1).sub(this.mesh.position).normalize().multiplyScalar(6.5);
    this.vel.lerp(want, 1 - Math.exp(-0.9 * dt)); // gentle homing
    this.mesh.position.addScaledVector(this.vel, dt);
    this.mesh.scale.setScalar(1 + 0.15 * Math.sin(this.t * 25));
    if (Math.random() < 0.7) this.world.fx.burst({ at: this.mesh.position, count: 1, color: [0xd890ff, 0xffffff], speed: 0.4, up: 0, life: 0.35, size: 0.3, gravity: 0 });
    const h = this.world.hero;
    if (h.alive && this.mesh.position.distanceTo(h.pos.clone().setY(1)) < 0.75) { if (h.hurt(this.damage, this.mesh.position)) return this.pop(); if (h.iframes > 0) return false; }
    if (this.t > 3.2 || this.mesh.position.y < 0.1) return this.pop();
    return false;
  }
  pop() {
    this.world.fx.burst({ at: this.mesh.position, count: 18, color: [0xd890ff, 0xffffff], speed: 4, up: 1, life: 0.4, size: 0.28, gravity: 2 });
    this.mesh.parent?.remove(this.mesh);
    return true;
  }
}

function lerpAngle(a, b, k) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; }
