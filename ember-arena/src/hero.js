// The knight. Three-hit sword combo with input buffering, a dash with
// invulnerability, and a spin attack charged by landing hits.
import * as THREE from 'three';
import { buildKnight } from './assets.js';
import { createAnimator } from './anim.js';
import { createSwordTrail } from './fx.js';
import { sfx } from './audio.js';

// Each combo step: clip, total length, wind-up length, share of the clip in the
// wind-up, reach, arc, damage, power (drives shake, hit stop, trail, sound).
const COMBO = [
  { clip: '1H_Melee_Attack_Slice_Diagonal', length: 0.44, windup: 0.11, part: 0.3, reach: 2.3, arc: 2.0, dmg: 12, power: 1, tilt: -0.55, flip: false },
  { clip: '1H_Melee_Attack_Slice_Horizontal', length: 0.44, windup: 0.1, part: 0.28, reach: 2.4, arc: 2.4, dmg: 13, power: 1.1, tilt: 0.12, flip: true },
  { clip: '1H_Melee_Attack_Chop', length: 0.62, windup: 0.19, part: 0.38, reach: 2.7, arc: 1.7, dmg: 26, power: 1.9, tilt: Math.PI / 2, flip: true },
];
const SPEED = 5.4, DASH_SPEED = 15, DASH_TIME = 0.17;

export class Hero {
  constructor(scene, world) {
    this.world = world;
    const k = buildKnight();
    this.object3d = k.group; scene.add(this.object3d);
    this.anim = createAnimator(k.root, { walk: 'Walking_A', run: 'Running_A', runSpeed: 1.15 });
    this.anim.loop('Idle', 0);
    this.trail = createSwordTrail(scene, k.sword);
    this.mats = []; k.root.traverse(o => { if (o.isMesh && o.visible) this.mats.push(o.material); });
    this.stats = { damage: 1, maxHp: 100, dashCooldown: 0.65, spinGain: 1, lifesteal: 0, reach: 1 };
    this.reset();
  }

  reset() {
    this.pos = this.object3d.position.set(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; this.targetYaw = Math.PI; this.speed = 0; this.turn = 0;
    this.hp = this.stats.maxHp; this.spin = 0;
    this.state = 'free'; this.t = 0; this.step = 0; this.queued = false; this.hitDone = false;
    this.radius = 0.45;
    this.dashCd = 0; this.iframes = 0; this.flash = 0; this.stepT = 0; this.lunge = 0; this.dead = false;
    this.anim.revive(); this.trail.stop();
  }

  get alive() { return !this.dead; }

  face(yaw, snap = false) { this.targetYaw = yaw; if (snap) this.yaw = yaw; }

  /** Snap toward the closest foe within 4.5 m, so taps on a phone land. */
  autoAim() {
    const f = this.world.nearestFoe(this.pos, 4.5);
    if (f) this.face(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z), true);
  }

  startAttack() {
    const c = COMBO[this.step];
    this.state = 'attack'; this.t = 0; this.queued = false; this.hitDone = false;
    this.autoAim();
    this.anim.once(c.clip, c.length, {
      fade: 0.06, windup: c.windup, part: c.part,
      onStrike: () => {
        this.trail.start(c.power, c.power > 1.5 ? 0xffb14a : 0xffe2a8);
        sfx.swing(c.power);
        this.anim.kick(0.1 + 0.06 * c.power); this.anim.dip(0.12 * c.power);
        this.lunge = c.power > 1.5 ? 0.16 : 0.1;
        this.world.slashes.slash(this.pos, this.yaw, { radius: c.reach * this.stats.reach * 0.95, arc: Math.max(2.2, c.arc * 1.25), tilt: c.tilt, flip: c.flip, color: c.power > 1.5 ? 0xffa040 : 0xffe2a8, life: c.power > 1.5 ? 0.24 : 0.18, height: c.tilt > 1 ? 0.9 : 1.05 });
      },
      events: [[c.windup + 0.05, () => this.strike(c)], [c.windup + 0.16, () => this.trail.stop()]],
    });
  }

  strike(c) {
    if (this.hitDone) return;
    this.hitDone = true;
    const hits = this.world.hitArc(this.pos, this.yaw, c.reach * this.stats.reach, c.arc, Math.round(c.dmg * this.stats.damage), c.power, 'sword');
    if (hits) this.spin = Math.min(1, this.spin + hits * 0.05 * this.stats.spinGain);
    if (hits && c.power > 1.5 && this.stats.lifesteal) this.heal(this.stats.lifesteal * hits);
    if (c.power > 1.5) {
      // the overhead chop hits the ground: dust, a shock ring and a jolt even on a miss
      const at = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(1.7));
      this.world.rings.shock(at, { color: 0xffb060, to: 2.6, life: 0.3 });
      this.world.fx.burst({ at: at.setY(0.15), count: 16, color: [0x9a8070, 0x6a5048, 0xffa040], speed: 4.5, up: 3, life: 0.55, size: 0.32, gravity: 10 });
      this.world.shake.add(hits ? 0.05 : 0.2);
    }
  }

  startDash(dir) {
    this.state = 'dash'; this.t = 0; this.dashCd = this.stats.dashCooldown; this.iframes = DASH_TIME + 0.08;
    const d = dir.lengthSq() > 0.01 ? dir.clone().normalize() : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.dashDir = d; this.face(Math.atan2(d.x, d.z), true);
    this.anim.cancel(0.05); this.trail.stop();
    this.anim.kick(0.22); this.anim.dip(0.25);
    sfx.dash();
    this.world.fx.burst({ at: this.pos.clone().setY(0.2), count: 10, color: [0xd8c8b8, 0xb8a898], speed: 2.5, up: 1, life: 0.45, size: 0.4, gravity: 1 });
  }

  startSpin() {
    this.state = 'spin'; this.t = 0; this.spin = 0; this.spinTicks = 0; this.iframes = 0.35;
    this.anim.once('2H_Melee_Attack_Spinning', 0.95, { fade: 0.06 });
    this.trail.start(1.6, 0xff9a3a);
    this.anim.kick(0.2);
    sfx.spin();
    this.world.rings.shock(this.pos, { color: 0xff9a3a, to: 6, life: 0.5 });
    for (let i = 0; i < 3; i++) setTimeout(() => this.world.slashes.slash(this.pos, this.yaw + i * 2.1, { radius: 3.2 * this.stats.reach, arc: Math.PI * 1.6, color: 0xff9a3a, life: 0.3, height: 0.8 }), i * 190);
    this.world.shake.add(0.35);
  }

  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + n);
    if (this.hp > before) this.world.number(this.pos.clone().setY(2.2), `+${Math.round(this.hp - before)}`, 'heal');
  }

  hurt(dmg, from) {
    if (this.dead || this.iframes > 0) return false;
    this.hp -= dmg; this.iframes = 0.6; this.flash = 1;
    const away = this.pos.clone().sub(from).setY(0).normalize();
    this.vel.addScaledVector(away, 7);
    this.world.number(this.pos.clone().setY(2.1), `-${dmg}`, 'hurt');
    this.world.onHeroHurt(dmg);
    sfx.hurt();
    this.anim.kick(-0.18);
    if (this.hp <= 0) { this.hp = 0; this.die(); return true; }
    if (this.state === 'free') this.anim.once('Hit_A', 0.32, { fade: 0.05 });
    return true;
  }

  die() {
    this.dead = true; this.state = 'dead'; this.trail.stop();
    this.anim.die('Death_A');
    this.world.onHeroDeath();
  }

  update(dt, input, camYaw = 0) {
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.t += dt;
    const m = input.move();
    // screen to world: the camera looks down -z, so screen right = +x and screen down = +z
    const want = new THREE.Vector3(m.x, 0, m.y).applyAxisAngle(new THREE.Vector3(0, 1, 0), camYaw);
    const mag = Math.min(1, want.length());

    if (!this.dead) {
      if (input.take('spin') && this.spin >= 1 && this.state !== 'spin') this.startSpin();
      if (input.take('dash') && this.dashCd <= 0 && (this.state === 'free' || (this.state === 'attack' && this.hitDone))) this.startDash(want);
      if (input.take('attack')) {
        if (this.state === 'free') { if (this.t > 0.6) this.step = 0; this.startAttack(); }
        else if (this.state === 'attack') this.queued = true;
      }
    } else input.clear();

    let move = new THREE.Vector3();
    if (this.state === 'free' && !this.dead) {
      move.copy(want).multiplyScalar(SPEED);
      if (mag > 0.1) this.face(Math.atan2(want.x, want.z));
      this.speed += (mag - this.speed) * (1 - Math.exp(-12 * dt));
    } else this.speed += (0 - this.speed) * (1 - Math.exp(-14 * dt));

    if (this.state === 'attack') {
      const c = COMBO[this.step];
      move.copy(want).multiplyScalar(SPEED * 0.15);
      // after the hit lands, a buffered tap chains straight into the next swing
      if (this.hitDone && this.queued && this.t > c.windup + 0.12) { this.step = (this.step + 1) % COMBO.length; this.startAttack(); }
      else if (this.t >= c.length) { this.state = 'free'; this.t = 0; this.step = (this.step + 1) % COMBO.length; this.anim.loop(mag > 0.1 ? 'loco' : 'Idle', 0.15); }
    }
    if (this.lunge > 0) { this.lunge -= dt; move.add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(4.2)); }

    if (this.state === 'dash') {
      move.copy(this.dashDir).multiplyScalar(DASH_SPEED * (1 - this.t / DASH_TIME * 0.5));
      if (Math.random() < 0.9) this.world.fx.burst({ at: this.pos.clone().setY(0.9 + Math.random() * 0.6), count: 2, color: [0xfff2d8, 0xffc26b], speed: 0.6, up: 0, life: 0.25, size: 0.35, gravity: 0, drag: 4 });
      if (this.t >= DASH_TIME) { this.state = 'free'; this.t = 1; this.anim.kick(-0.12); }
    }

    if (this.state === 'spin') {
      move.copy(want).multiplyScalar(SPEED * 0.55);
      const tickAt = 0.12 + this.spinTicks * 0.19;
      if (this.spinTicks < 4 && this.t >= tickAt) {
        this.spinTicks++;
        this.world.hitArc(this.pos, this.yaw, 3.2 * this.stats.reach, Math.PI * 2, Math.round(10 * this.stats.damage), 1.4, 'spin');
        this.world.fx.burst({ at: this.pos.clone().setY(0.8), count: 14, color: [0xff9a3a, 0xffd27a], speed: 7, up: 1, life: 0.35, size: 0.22, gravity: 2 });
      }
      if (this.t >= 0.95) { this.state = 'free'; this.t = 1; this.trail.stop(); this.anim.loop(mag > 0.1 ? 'loco' : 'Idle', 0.15); }
    }

    if (this.state === 'free' && !this.dead) {
      this.anim.loop(this.speed > 0.08 ? 'loco' : 'Idle', 0.2);
      if (this.speed > 0.3) { this.stepT -= dt * (0.8 + this.speed); if (this.stepT <= 0) { this.stepT = 0.42; sfx.step(); } }
    }

    // knockback decays; arena edge holds the knight in
    this.vel.multiplyScalar(Math.exp(-8 * dt));
    this.pos.addScaledVector(move, dt).addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z), R = this.world.radius - 0.6;
    if (r > R) { this.pos.x *= R / r; this.pos.z *= R / r; }

    let dy = this.targetYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const step = dy * (1 - Math.exp(-16 * dt));
    this.yaw += step; this.turn = dt > 0 ? step / dt : 0;
    this.object3d.rotation.y = this.yaw;

    this.anim.update(dt, this.state === 'free' ? this.speed : this.state === 'dash' ? 1.4 : 0, this.turn);
    this.trail.update(dt);

    // hurt flash (red) and i-frame flicker
    this.flash = Math.max(0, this.flash - dt * 5);
    for (const mtl of this.mats) mtl.emissive.setRGB(this.flash * 0.9, this.flash * 0.15, this.flash * 0.1);
    this.object3d.visible = !(this.iframes > 0 && this.state !== 'dash' && this.state !== 'spin' && !this.dead && Math.floor(this.iframes * 20) % 2 === 0 && this.flash < 0.5);
  }
}
