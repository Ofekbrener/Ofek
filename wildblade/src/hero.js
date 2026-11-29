// The knight: a three-hit combo, a roll, two ability slots, and gear you can see.
// Weapon tiers swap the blade in the hand; armor tiers add helmets and pauldrons;
// the element sets the blade's glow, particles, trail and what each hit does.
import * as THREE from 'three';
import { buildKnight, WEAPONS, ARMOR } from './assets.js';
import { createAnimator } from './anim.js';
import { createSwordTrail } from './fx.js';
import { ELEMENTS } from './elements.js';
import { sfx } from './audio.js';

// clip, length, wind-up, share of clip in the wind-up, clip start, reach, arc, damage, power,
// body twist (procedural sweep added on top of the clip), slash tilt and direction
const COMBO = [
  { clip: 'Run_swordAttack', length: 0.42, windup: 0.1, part: 0.32, reach: 2.2, arc: 2.1, dmg: 12, power: 1, twist: -0.9, tilt: -0.45, flip: false },
  { clip: 'Run_swordAttack', length: 0.42, windup: 0.09, part: 0.3, reach: 2.3, arc: 2.5, dmg: 13, power: 1.1, twist: 1.1, tilt: 0.15, flip: true },
  { clip: 'swordAttackJump', length: 0.66, windup: 0.2, part: 0.42, reach: 2.6, arc: 1.8, dmg: 26, power: 1.9, twist: 0, tilt: Math.PI / 2, flip: true, hop: 0.9 },
];
export const SKILLS = {
  leap: { name: 'Leap Slam', icon: 'leap', cd: 6, text: 'Leap onto a foe and crack the ground.' },
  whirl: { name: 'Whirlwind', icon: 'whirl', cd: 8, text: 'Spin with the blade out, hitting all around.' },
  throw: { name: 'Blade Throw', icon: 'throw', cd: 5, text: 'Hurl the spinning blade out and back.' },
  nova: { name: 'Elemental Nova', icon: 'nova', cd: 10, text: 'A blast of your element in a wide ring.' },
};
const SPEED = 5.2, ROLL_SPEED = 11, ROLL_TIME = 0.42;
const fwd = yaw => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

export class Hero {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    this.k = buildKnight();
    this.object3d = this.k.group; scene.add(this.object3d);
    this.anim = createAnimator(this.k.root, this.k.clips, { walk: 'Run_swordRight', walkRate: 1.3 });
    this.bladeLight = new THREE.PointLight(0xffffff, 0, 5, 1.8); scene.add(this.bladeLight);
    this.reset();
  }

  reset() {
    this.pos = this.object3d.position.set(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; this.targetYaw = Math.PI; this.speed = 0; this.turn = 0; this.y = 0;
    this.gear = { weapon: 0, armor: 0 };
    this.element = 'steel'; this.elementLv = 0;
    this.skills = [{ id: 'leap', lv: 1, cd: 0 }, null];
    this.maxHp = 100; this.hp = 100; this.radius = 0.45;
    this.state = 'free'; this.t = 1; this.step = 0; this.queued = false; this.hitDone = false;
    this.rollCd = 0; this.iframes = 0; this.flash = 0; this.stepT = 0; this.lunge = 0; this.dead = false; this.twist = 0;
    this.blade = null;
    this.anim.revive('Idle_swordRight');
    this.equip();
  }

  get alive() { return !this.dead; }
  get weaponDef() { return WEAPONS[this.gear.weapon]; }
  get el() { return ELEMENTS[this.element]; }

  /** Rebuild the weapon in hand, the armor and the blade's elemental look. */
  equip() {
    const w = this.k.setWeapon(this.gear.weapon);
    this.k.setArmor(this.gear.armor);
    this.maxHp = 100 + ARMOR[this.gear.armor].hp;
    if (this.trail) this.trail.dispose?.();
    this.trail = createSwordTrail(this.scene, w);
    this.applyElementLook();
  }
  applyElementLook() {
    const e = this.el, lv = this.elementLv;
    for (const m of this.k.weaponMats) if (m.emissive) { m.emissive.setHex(e.glow); m.emissiveIntensity = lv ? 0.7 + 0.5 * lv : 0; }
    this.bladeLight.color.setHex(e.glow || 0xffffff);
    this.bladeLight.intensity = lv ? 3 + 2 * lv : 0;
  }

  face(yaw, snap = false) { this.targetYaw = yaw; if (snap) this.yaw = yaw; }
  autoAim(range = 4.5) {
    const f = this.world.nearestFoe(this.pos, range);
    if (f) this.face(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z), true);
    return f;
  }
  hitOpts() { return { element: this.element, level: this.elementLv }; }
  dmg(base) { return Math.round(base * this.weaponDef.dmg); }

  // -------------------------------------------------------------- sword
  startAttack() {
    const c = COMBO[this.step];
    this.state = 'attack'; this.t = 0; this.queued = false; this.hitDone = false;
    this.autoAim();
    this.anim.once(c.clip, c.length, {
      fade: 0.06, windup: c.windup, part: c.part,
      onStrike: () => {
        this.trail.start(c.power, this.el.trail);
        sfx.swing(c.power);
        this.anim.kick(0.1 + 0.06 * c.power); this.anim.dip(0.1 * c.power);
        this.lunge = c.power > 1.5 ? 0.18 : 0.1;
        const reach = c.reach * this.weaponDef.reach;
        this.world.slashes.slash(this.pos, this.yaw, { radius: reach * 0.95, arc: Math.max(2.2, c.arc * 1.25), tilt: c.tilt, flip: c.flip, color: this.el.slash, life: c.power > 1.5 ? 0.24 : 0.18, height: c.tilt > 1 ? 0.9 : 1.0 });
      },
      events: [[c.windup + 0.05, () => this.strike(c)], [c.windup + 0.17, () => this.trail.stop()]],
    });
  }

  strike(c) {
    if (this.hitDone) return;
    this.hitDone = true;
    const reach = c.reach * this.weaponDef.reach;
    this.world.hitArc(this.pos, this.yaw, reach, c.arc, this.dmg(c.dmg), c.power, this.hitOpts());
    if (c.power > 1.5) {
      const at = this.pos.clone().addScaledVector(fwd(this.yaw), 1.7);
      this.world.rings.shock(at, { color: this.element === 'steel' ? 0xffd27a : this.el.slash, to: 2.6, life: 0.3 });
      this.world.fx.burst({ at: at.setY(0.15), count: 16, color: [0x7a6a4a, 0x5a4a2a, ...this.el.spark], speed: 4.5, up: 3, life: 0.55, size: 0.32, gravity: 10 });
      this.world.shake.add(0.12);
    }
  }

  startRoll(dir) {
    this.state = 'roll'; this.t = 0; this.rollCd = 0.75; this.iframes = ROLL_TIME;
    const d = dir.lengthSq() > 0.01 ? dir.clone().normalize() : fwd(this.yaw);
    this.rollDir = d; this.face(Math.atan2(d.x, d.z), true);
    this.trail.stop();
    this.anim.once('Roll_sword', ROLL_TIME, { fade: 0.05 });
    this.anim.kick(-0.15);
    sfx.dash();
    this.world.fx.burst({ at: this.pos.clone().setY(0.2), count: 10, color: [0x8a7a5a, 0x6a5a3a], speed: 2.5, up: 1, life: 0.45, size: 0.4, gravity: 1 });
  }

  // -------------------------------------------------------------- abilities
  useSkill(slot) {
    const s = this.skills[slot];
    if (!s || s.cd > 0 || (this.state !== 'free' && !(this.state === 'attack' && this.hitDone))) return;
    s.cd = SKILLS[s.id].cd * (1 - 0.1 * (s.lv - 1));
    this.anim.cancel(0.05); this.trail.stop();
    this['skill_' + s.id](s.lv);
  }

  skill_leap(lv) {
    const f = this.autoAim(8);
    const to = f ? f.pos.clone().sub(this.pos).setY(0) : fwd(this.yaw).multiplyScalar(5);
    if (to.length() > 7) to.setLength(7);
    if (f && to.length() > 1.2) to.setLength(to.length() - 1.0);
    this.state = 'leap'; this.t = 0; this.iframes = 0.7; this.leapLv = lv;
    this.leapFrom = this.pos.clone(); this.leapTo = this.pos.clone().add(to); this.leapTime = 0.55;
    this.anim.once('swordAttackJump', 0.75, { fade: 0.05 });
    this.anim.kick(-0.2);
    this.world.rings.circle(this.leapTo, 3.2, this.leapTime, this.element === 'steel' ? 0xffd76b : this.el.slash); // gold or element colour: the player's own mark
    sfx.dashFoe(0);
  }
  landLeap() {
    const lv = this.leapLv, at = this.pos.clone();
    this.state = 'free'; this.t = 1;
    this.anim.kick(-0.3);
    this.world.rings.shock(at, { color: this.el.slash, to: 7, life: 0.5 });
    this.world.rings.shock(at, { color: 0xffffff, to: 3.5, life: 0.3 });
    this.world.fx.burst({ at: at.clone().setY(0.2), count: 50, color: [0x7a6a4a, 0x5a4a2a, ...this.el.spark], speed: 8, up: 4, life: 0.8, size: 0.4, gravity: 10 });
    this.world.shake.add(0.6); sfx.boom(0); sfx.thump(0);
    this.world.hitArc(at, this.yaw, 3.2 + 0.3 * lv, Math.PI * 2, this.dmg(22 + 10 * lv), 2, this.hitOpts());
  }

  skill_whirl(lv) {
    this.state = 'whirl'; this.t = 0; this.whirlLv = lv; this.whirlTicks = 0; this.iframes = 0.3;
    this.anim.once('Run_swordAttack', 1.25, { fade: 0.05 });
    this.trail.start(1.6, this.el.trail);
    this.whirlSound = sfx.whir();
  }

  skill_throw(lv) {
    const f = this.autoAim(10);
    this.anim.once('Run_swordAttack', 0.4, { fade: 0.05, windup: 0.08, part: 0.3, onStrike: () => this.world.throwBlade(this, lv, f) });
    this.state = 'cast'; this.t = 0; this.castTime = 0.38;
    this.anim.kick(0.12);
  }

  skill_nova(lv) {
    this.state = 'cast'; this.t = 0; this.castTime = 0.6;
    this.anim.once('Jump', 0.6, { fade: 0.05, events: [[0.28, () => this.nova(lv)]] });
    this.anim.kick(-0.25);
  }
  nova(lv) {
    const at = this.pos.clone(), e = this.el;
    const color = this.element === 'steel' ? 0xfff0c0 : e.slash;
    for (let i = 0; i < 3; i++) setTimeout(() => this.world.rings.shock(at, { color, to: 5.5 + i * 1.5, life: 0.45 + i * 0.1 }), i * 80);
    this.world.fx.burst({ at: at.clone().setY(1), count: 90, color: e.spark, speed: 11, up: 2, life: 0.8, size: 0.35, gravity: 2 });
    this.world.flash(this.element === 'fire' ? '#ff8a40' : this.element === 'frost' ? '#bfefff' : this.element === 'storm' ? '#c8c0ff' : '#fff2d0', 0.35, 0.35);
    this.world.shake.add(0.5); sfx.nova();
    // the nova always applies the element at full strength, even when the blade is steel
    const opts = this.element === 'steel' ? {} : { element: this.element, level: Math.max(1, this.elementLv) };
    this.world.hitArc(at, this.yaw, 5.5 + 0.5 * lv, Math.PI * 2, this.dmg(18 + 8 * lv), 1.6, opts);
  }

  // -------------------------------------------------------------- damage
  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    if (this.hp > before) this.world.number(this.pos.clone().setY(2.2), `+${Math.round(this.hp - before)}`, 'heal');
  }
  hurt(dmg, from) {
    if (this.dead || this.iframes > 0) return false;
    const armor = 1 - 0.06 * this.gear.armor;
    const n = Math.round(dmg * armor);
    this.hp -= n; this.iframes = 0.6; this.flash = 1;
    this.vel.addScaledVector(this.pos.clone().sub(from).setY(0).normalize(), 7);
    this.world.number(this.pos.clone().setY(2.1), `-${n}`, 'hurt');
    this.world.onHeroHurt(n);
    sfx.hurt();
    this.anim.kick(-0.18);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.state = 'dead'; this.trail.stop(); this.anim.die('Death'); this.world.onHeroDeath(); }
    return true;
  }

  // -------------------------------------------------------------- frame
  update(dt, input) {
    this.rollCd = Math.max(0, this.rollCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    for (const s of this.skills) if (s) s.cd = Math.max(0, s.cd - dt);
    this.t += dt;
    const m = input.move();
    const want = new THREE.Vector3(m.x, 0, m.y), mag = Math.min(1, want.length());

    if (!this.dead) {
      if (input.take('skill1')) this.useSkill(0);
      if (input.take('skill2')) this.useSkill(1);
      if (input.take('dash') && this.rollCd <= 0 && (this.state === 'free' || (this.state === 'attack' && this.hitDone))) this.startRoll(want);
      if (input.take('attack')) {
        if (this.state === 'free') { if (this.t > 0.6) this.step = 0; this.startAttack(); }
        else if (this.state === 'attack') this.queued = true;
      }
    } else input.clear();

    const move = new THREE.Vector3();
    let twistWant = 0;
    if (this.state === 'free' && !this.dead) {
      move.copy(want).multiplyScalar(SPEED);
      if (mag > 0.1) this.face(Math.atan2(want.x, want.z));
      this.speed += (mag - this.speed) * (1 - Math.exp(-12 * dt));
    } else this.speed += (0 - this.speed) * (1 - Math.exp(-14 * dt));

    if (this.state === 'attack') {
      const c = COMBO[this.step];
      move.copy(want).multiplyScalar(SPEED * 0.15);
      // the body sweeps through the swing: twist from one side to the other across the strike
      if (c.twist) { const k = Math.min(1, Math.max(0, (this.t - c.windup + 0.05) / 0.2)); twistWant = c.twist * (k < 0.01 ? 1 : 1 - 2 * k); }
      if (c.hop) this.y = Math.max(0, Math.sin(Math.min(1, this.t / c.length) * Math.PI) * c.hop * (this.t > c.windup * 0.5 ? 1 : 0));
      if (this.hitDone && this.queued && this.t > c.windup + 0.12) { this.y = 0; this.step = (this.step + 1) % COMBO.length; this.startAttack(); }
      else if (this.t >= c.length) { this.y = 0; this.state = 'free'; this.t = 0; this.step = (this.step + 1) % COMBO.length; this.anim.loop(mag > 0.1 ? 'loco' : 'Idle_swordRight', 0.15); }
    }
    if (this.lunge > 0) { this.lunge -= dt; move.addScaledVector(fwd(this.yaw), 4.2); }

    if (this.state === 'roll') {
      move.copy(this.rollDir).multiplyScalar(ROLL_SPEED * (1 - this.t / ROLL_TIME * 0.6));
      if (this.t >= ROLL_TIME) { this.state = 'free'; this.t = 1; this.anim.kick(0.1); }
    }
    if (this.state === 'leap') {
      const k = Math.min(1, this.t / this.leapTime);
      const p = this.leapFrom.clone().lerp(this.leapTo, k);
      this.pos.x = p.x; this.pos.z = p.z; this.y = Math.sin(k * Math.PI) * 2.4;
      if (Math.random() < 0.8) this.world.fx.burst({ at: this.pos.clone().setY(this.y + 1), count: 2, color: this.el.spark, speed: 1, up: 0, life: 0.3, size: 0.3, gravity: 0 });
      if (k >= 1) { this.y = 0; this.landLeap(); }
    }
    if (this.state === 'whirl') {
      move.copy(want).multiplyScalar(SPEED * 0.6);
      twistWant = this.t * 22; // spin the whole body
      const every = 0.22, ticks = 5 + this.whirlLv;
      if (this.whirlTicks < ticks && this.t >= 0.08 + this.whirlTicks * every) {
        this.whirlTicks++;
        this.world.hitArc(this.pos, this.yaw, 3.1 * this.weaponDef.reach, Math.PI * 2, this.dmg(8 + 3 * this.whirlLv), 1.2, this.hitOpts());
        this.world.slashes.slash(this.pos, this.yaw + this.whirlTicks * 2.4, { radius: 3 * this.weaponDef.reach, arc: Math.PI * 1.5, color: this.el.slash, life: 0.25, height: 0.9 });
        this.world.fx.burst({ at: this.pos.clone().setY(0.8), count: 10, color: this.el.spark, speed: 7, up: 1, life: 0.35, size: 0.22, gravity: 2 });
      }
      if (this.t >= every * ticks + 0.1) { this.state = 'free'; this.t = 1; this.trail.stop(); twistWant = 0; this.twist = 0; try { this.whirlSound?.stop(); } catch { /* ended */ } }
    }
    if (this.state === 'cast' && this.t >= this.castTime) { this.state = 'free'; this.t = 1; }

    if (this.state === 'free' && !this.dead) {
      this.anim.loop(this.speed > 0.08 ? 'loco' : 'Idle_swordRight', 0.2);
      if (this.speed > 0.3) { this.stepT -= dt * (0.8 + this.speed); if (this.stepT <= 0) { this.stepT = 0.36; sfx.step(); } }
    }

    this.vel.multiplyScalar(Math.exp(-8 * dt));
    this.pos.addScaledVector(move, dt).addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z), R = this.world.radius - 0.6;
    if (r > R) { this.pos.x *= R / r; this.pos.z *= R / r; }
    this.pos.y = this.y;

    let dy = this.targetYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const turnStep = dy * (1 - Math.exp(-16 * dt));
    this.yaw += turnStep; this.turn = dt > 0 ? turnStep / dt : 0;
    this.twist = this.state === 'whirl' ? twistWant : this.twist + (twistWant - this.twist) * (1 - Math.exp(-25 * dt));
    this.object3d.rotation.y = this.yaw + this.twist;

    this.anim.update(dt, this.state === 'free' ? this.speed : this.state === 'roll' ? 1.2 : 0, this.turn);
    this.trail.update(dt);

    // the blade glows in its element and sheds motes; a light follows it
    const tip = this.trail.tip(new THREE.Vector3());
    this.bladeLight.position.copy(tip);
    if (this.elementLv && this.el.mote && Math.random() < 0.35 + 0.2 * this.elementLv) {
      const at = this.trail.along(Math.random(), new THREE.Vector3());
      this.world.fx.burst({ at, count: 1, color: this.el.mote, speed: 0.4, up: this.element === 'fire' ? 1.2 : 0.3, life: 0.5, size: 0.16 + 0.04 * this.elementLv, gravity: this.element === 'frost' ? 0.6 : -1 });
    }

    this.flash = Math.max(0, this.flash - dt * 5);
    for (const mtl of this.k.bodyMats) if (mtl.emissive) mtl.emissive.setRGB(this.flash * 0.9, this.flash * 0.15, this.flash * 0.1);
    this.object3d.visible = !(this.iframes > 0 && this.state === 'free' && !this.dead && Math.floor(this.iframes * 20) % 2 === 0 && this.flash < 0.5);
  }
}
