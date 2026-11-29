// Forest creatures. Each kind moves its own way (walk, hop, fly, circle) and
// every attack is telegraphed on the ground before it lands.
//   bite:   close melee in a cone
//   lunge:  a straight dash along a line (snake, wolf)
//   pounce: a leaping arc to a marked spot (frog, raptor)
//   dive:   a wasp swoops down along a line
//   boss:   the T-Rex alternates a bite, a stomp ring and a charge
import * as THREE from 'three';
import { buildFoe, FOES } from './assets.js';
import { createAnimator } from './anim.js';
import { onElementHit, onElementKill, updateStatus, iceBlock } from './elements.js';
import { sfx } from './audio.js';

const up = new THREE.Vector3(0, 1, 0);
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Foe {
  constructor(scene, world, kind, at) {
    this.world = world; this.scene = scene; this.kind = kind; this.d = FOES[kind];
    const b = buildFoe(kind);
    this.object3d = b.group; this.mats = b.mats; this.radius = b.radius;
    this.clip = this.d.clips;
    this.anim = createAnimator(b.root, b.clips, { walk: this.clip.walk, walkRate: 1 });
    this.anim.loop(this.clip.idle, 0);
    scene.add(this.object3d);
    this.pos = this.object3d.position.copy(at);
    this.fly = this.d.move === 'fly' ? 1.3 : 0;
    this.pos.y = this.fly ? 6 : -this.d.height * 1.2;
    this.vel = new THREE.Vector3();
    this.yaw = Math.atan2(-at.x, -at.z); this.object3d.rotation.y = this.yaw;
    this.hp = this.d.hp * world.hpScale; this.maxHp = this.hp;
    this.state = 'rise'; this.t = 0; this.cd = 0.8 + Math.random() * 1.4; this.flash = 0; this.stagger = 0; this.attacks = 0;
    this.status = {};
    this.hopT = Math.random();
    if (!this.fly) world.fx.burst({ at: at.clone().setY(0.1), count: 18, color: [0x6a4a2a, 0x4a3a1a, 0x8a7a4a], speed: 3.5, up: 3, life: 0.7, size: 0.32 });
    world.rings.shock(at, { color: this.d.boss ? 0xff3a2a : 0xffd27a, to: this.d.boss ? 6 : 2, life: 0.6 });
    sfx.rise(world.pan(at));
  }

  get alive() { return this.state !== 'dead'; }
  center() { return this.pos.clone().setY(this.pos.y + this.d.height * 0.5); }

  freeze() {
    this.anim.timeScale = 0; this.cancelAttack();
    this.ice = iceBlock(this); this.scene.add(this.ice);
  }
  thaw() {
    this.anim.timeScale = 1;
    if (this.ice) { this.scene.remove(this.ice); this.ice = null; }
  }

  /** opts: { element, level, chained, dot } */
  hit(dmg, power, from, opts = {}) {
    if (!this.alive || this.state === 'rise') return false;
    let mult = 1;
    if (opts.element) mult = onElementHit(this.world, this, opts.element, opts.level, dmg, opts.chained);
    const n = Math.round(dmg * mult);
    this.hp -= n; this.flash = opts.dot ? 0.4 : 1;
    if (opts.dot) this.world.number(this.center().add(new THREE.Vector3(0, 0.5, 0)), String(n), 'burn');
    if (from && power > 0) {
      const away = this.pos.clone().sub(from).setY(0).normalize();
      const heavy = this.d.boss ? 0.15 : Math.min(1, 1.2 / this.d.height);
      this.vel.addScaledVector(away, (2.5 + power * 3.5) * heavy);
      this.anim.kick(-0.16 * power);
      const poise = this.d.boss ? 3 : this.d.height > 1 ? 1.6 : 0;
      if (power >= poise) {
        this.stagger = 0.15 + 0.12 * power * heavy;
        if (this.state === 'windup') this.cancelAttack();
        if (this.clip.hit) this.anim.once(this.clip.hit, 0.35, { fade: 0.04 });
      }
    }
    if (this.hp <= 0) this.die(Math.max(1, power));
    return n;
  }

  cancelAttack() {
    if (this.tele) this.tele.done = true;
    this.tele = null; this.anim.cancel();
    if (this.state === 'windup' || this.state === 'leap') { this.state = 'chase'; this.cd = 0.9; }
  }

  die(power) {
    this.state = 'dead'; this.t = 0;
    if (this.tele) this.tele.done = true;
    this.thaw();
    if (this.clip.death) this.anim.die(this.clip.death); else this.anim.cancel();
    this.vel.multiplyScalar(1.4);
    const at = this.center();
    this.world.fx.burst({ at, count: 18 + 12 * this.d.height, color: [0xfff2d0, 0xffd27a, 0xffffff], speed: 5 * power, up: 3, life: 0.7, size: 0.26, gravity: 9 });
    sfx.squish(this.world.pan(this.pos));
    onElementKill(this.world, this);
    this.world.onFoeDeath(this);
  }

  /** Begin the wind-up for this kind's attack, with a telegraph on the ground. */
  attack() {
    const d = this.d, hero = this.world.hero, R = this.world.rings;
    this.state = 'windup'; this.t = 0; this.attacks++;
    this.yaw = Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z);
    this.target = hero.pos.clone();
    let windup = d.windup;
    this.kindOf = d.attack;
    if (d.attack === 'boss') this.kindOf = ['bite', 'stomp', 'charge'][this.attacks % 3];
    const k = this.kindOf;
    if (k === 'bite') this.tele = R.telegraph(this.pos, this.yaw, d.reach + 0.5, 1.7, windup);
    if (k === 'lunge' || k === 'dive' || k === 'charge') {
      const len = k === 'charge' ? 11 : d.reach + 1;
      this.tele = R.lane(this.pos, this.yaw, len, Math.max(0.9, this.radius * 2), windup + (k === 'charge' ? 0.3 : 0));
      if (k === 'charge') windup += 0.3;
    }
    if (k === 'pounce') { const to = hero.pos.clone().sub(this.pos); if (to.length() > d.reach) to.setLength(d.reach); this.target = this.pos.clone().add(to); this.tele = R.circle(this.target, 1.3 + this.radius, windup); }
    if (k === 'stomp') { windup += 0.25; this.tele = R.circle(this.pos, 6, windup); }
    this.windupT = windup;
    sfx.warn(this.world.pan(this.pos));
    this.anim.kick(-0.12);
    this.anim.loop(this.clip.idle, 0.1);
  }

  release() {
    const d = this.d, hero = this.world.hero, k = this.kindOf;
    if (this.tele) this.tele.done = true; this.tele = null;
    this.cd = (d.boss ? 1.3 : 1.5) + Math.random() * 1.2;
    this.anim.once(this.clip.attack, Math.min(0.6, this.anim.has(this.clip.attack) ? 0.55 : 0.5), { fade: 0.06 });
    this.anim.kick(0.16);
    if (k === 'bite') {
      this.state = 'recover'; this.t = 0;
      sfx.bite(this.world.pan(this.pos));
      const to = hero.pos.clone().sub(this.pos).setY(0), ang = Math.abs(Math.atan2(Math.sin(Math.atan2(to.x, to.z) - this.yaw), Math.cos(Math.atan2(to.x, to.z) - this.yaw)));
      if (to.length() < d.reach + 0.5 + hero.radius && ang < 0.95) hero.hurt(d.damage, this.pos);
      if (d.boss) { this.world.shake.add(0.3); }
    } else if (k === 'lunge' || k === 'dive' || k === 'charge') {
      this.state = 'dash'; this.t = 0; this.hitOnce = false;
      this.dashDir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.dashTime = k === 'charge' ? 0.85 : (d.reach + 1) / 13;
      this.dashSpeed = k === 'charge' ? 13 : 13;
      sfx.dashFoe(this.world.pan(this.pos));
    } else if (k === 'pounce') {
      this.state = 'leap'; this.t = 0; this.hitOnce = false;
      this.leapFrom = this.pos.clone(); this.leapTime = 0.42 + this.leapFrom.distanceTo(this.target) * 0.03;
      sfx.dashFoe(this.world.pan(this.pos));
    } else if (k === 'stomp') {
      this.state = 'recover'; this.t = 0;
      this.world.rings.shock(this.pos, { color: 0xff5a2a, to: 12, life: 0.55 });
      this.world.fx.burst({ at: this.pos.clone().setY(0.2), count: 60, color: [0x7a5a3a, 0x5a4a2a, 0xffa040], speed: 10, up: 3, life: 0.8, size: 0.45 });
      this.world.shake.add(0.8); sfx.boom(this.world.pan(this.pos));
      if (hero.pos.distanceTo(this.pos) < 6.2) hero.hurt(d.damage, this.pos);
    }
  }

  update(dt, foes) {
    this.t += dt; this.cd -= dt; this.stagger = Math.max(0, this.stagger - dt);
    const hero = this.world.hero, d = this.d;
    const slow = this.alive ? updateStatus(this.world, this, dt) : 1;
    const sdt = dt * slow;
    const to = hero.pos.clone().sub(this.pos).setY(0), dist = to.length();
    let move = new THREE.Vector3(), speed = 0;

    if (this.state === 'rise') {
      if (this.fly) this.pos.y = Math.max(this.fly, 6 - this.t * 8);
      else this.pos.y = Math.min(0, -this.d.height * 1.2 + this.t * this.d.height * 2.2);
      if (this.t > 0.7) { this.pos.y = this.fly; this.state = 'chase'; this.anim.kick(0.2); }
    } else if (this.state === 'chase' && this.stagger <= 0 && slow > 0 && hero.alive) {
      const dir = to.clone().normalize();
      const want = d.attack === 'bite' || d.attack === 'boss' ? d.reach * 0.75 : d.reach * 0.85;
      if (d.move === 'circle' && dist < 6) move.add(new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(this.side ??= Math.random() < 0.5 ? 1 : -1)).addScaledVector(dir, dist > want ? 0.6 : -0.3);
      else if (dist > want) move.copy(dir);
      for (const f of foes) if (f !== this && f.alive && !f.fly === !this.fly) {
        const away = this.pos.clone().sub(f.pos).setY(0), l = away.length(), min = this.radius + f.radius + 0.3;
        if (l < min && l > 0.001) move.addScaledVector(away.normalize(), (min - l) / min * 1.8);
      }
      if (d.move === 'hop') { this.hopT += dt * 1.6; const ph = this.hopT % 1; this.pos.y = Math.sin(Math.min(1, ph / 0.6) * Math.PI) * 0.6 * (ph < 0.6 ? 1 : 0); if (ph >= 0.6) move.multiplyScalar(0); }
      if (move.lengthSq() > 0.01) { speed = Math.min(1, move.length()); move.normalize().multiplyScalar(d.speed * speed * slow); }
      this.yaw = lerpAngle(this.yaw, Math.atan2(dir.x, dir.z), 1 - Math.exp(-8 * dt));
      if (dist < d.reach + 0.4 && this.cd <= 0 && this.world.attackSlot(this)) this.attack();
    } else if (this.state === 'windup') {
      if (slow > 0 && (this.kindOf === 'bite')) this.yaw = lerpAngle(this.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-2.5 * dt));
      if (this.tele && this.tele.follow) this.tele.follow(this.pos, this.yaw);
      // shiver during the wind-up so it reads
      this.object3d.position.x = this.pos.x + Math.sin(this.t * 60) * 0.03;
      if (this.t >= this.windupT && slow > 0) this.release();
    } else if (this.state === 'dash') {
      move.copy(this.dashDir).multiplyScalar(this.dashSpeed * slow);
      if (this.fly) this.pos.y = Math.max(0.5, this.fly - Math.sin(Math.min(1, this.t / this.dashTime) * Math.PI) * 0.8);
      if (!this.hitOnce && this.pos.distanceTo(hero.pos) < this.radius + hero.radius + 0.4) { this.hitOnce = true; hero.hurt(d.damage, this.pos); }
      if (this.kindOf === 'charge' && Math.random() < 0.5) this.world.fx.burst({ at: this.pos.clone().setY(0.2), count: 3, color: [0x7a5a3a, 0x9a8a6a], speed: 2, up: 2, life: 0.5, size: 0.5 });
      if (this.t >= this.dashTime) { this.state = 'recover'; this.t = 0; if (this.kindOf === 'charge') this.world.shake.add(0.4); }
    } else if (this.state === 'leap') {
      const k = Math.min(1, this.t / this.leapTime);
      const p = this.leapFrom.clone().lerp(this.target, k);
      this.pos.x = p.x; this.pos.z = p.z; this.pos.y = Math.sin(k * Math.PI) * (1 + this.d.height * 0.8);
      if (k >= 1) {
        this.pos.y = 0; this.state = 'recover'; this.t = 0; this.anim.kick(-0.25);
        this.world.rings.shock(this.pos, { color: 0xffd27a, to: 2.6, life: 0.35 });
        this.world.fx.burst({ at: this.pos.clone().setY(0.1), count: 14, color: [0x6a5a3a, 0x8a7a4a], speed: 3.5, up: 2, life: 0.5, size: 0.35 });
        sfx.thump(this.world.pan(this.pos));
        if (hero.pos.distanceTo(this.pos) < 1.3 + this.radius + hero.radius) hero.hurt(d.damage, this.pos);
      }
    } else if (this.state === 'recover') {
      if (this.t > 0.55) this.state = 'chase';
    } else if (this.state === 'dead') {
      if (this.fly) this.pos.y = Math.max(0, this.pos.y - dt * 4);
      if (!this.clip.death) this.object3d.scale.multiplyScalar(Math.exp(-3 * dt));
      if (this.t > 1.1) this.pos.y -= dt * 1.2;
      if (this.t > 2.2) { this.scene.remove(this.object3d); this.gone = true; }
    }

    this.vel.multiplyScalar(Math.exp(-7 * dt));
    this.pos.addScaledVector(move, dt).addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z), R = this.world.radius - 0.3;
    if (r > R && this.state !== 'rise') { this.pos.x *= R / r; this.pos.z *= R / r; }
    if (this.state !== 'windup') this.object3d.position.copy(this.pos);
    if (this.fly && this.state === 'chase') this.pos.y = this.fly + Math.sin(this.t * 4) * 0.15;
    this.object3d.rotation.y = this.yaw;
    if (this.state === 'chase' && this.stagger <= 0) this.anim.loop(speed > 0.1 || d.move === 'fly' ? this.clip.walk : this.clip.idle, 0.2);
    this.anim.update(sdt, speed * 0.6, 0);
    if (this.ice) this.ice.position.set(this.pos.x, this.d.height * 0.45 + this.pos.y, this.pos.z);
    this.flash = Math.max(0, this.flash - dt * 7);
    const w = this.state === 'windup' ? 0.3 + 0.3 * Math.sin(this.t * 30) : 0;
    const s = this.status, fire = s.burn ? 0.25 + 0.15 * Math.sin(this.t * 20) : 0, ice = s.chill ? 0.12 * s.chill : 0;
    for (const m of this.mats) if (m.emissive) m.emissive.setRGB(this.flash + w + fire, this.flash + w * 0.2 + fire * 0.35 + ice * 0.6, this.flash + w * 0.1 + ice);
  }
}
