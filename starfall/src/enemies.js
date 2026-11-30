// Invaders. They follow the canyon path from the portal to the dome.
// Blobs hover low, wisps fly high (mortars cannot hit them), brutes walk,
// and every fifth wave a walker mech comes through.
import * as THREE from 'three';
import { model } from './assets.js';
import { createAnimator } from './anim.js';
import { sfx } from './audio.js';

export const ENEMIES = {
  blip:   { model: 'Enemy_ExtraSmall', height: 0.85, hp: 16, speed: 2.5, reward: 4, hover: 0.5, air: false, leak: 1, move: 'Fast_Flying', hit: 'HitReact', death: 'Death' },
  glob:   { model: 'Enemy_Small', height: 1.15, hp: 42, speed: 1.6, reward: 7, hover: 0.45, air: false, leak: 1, move: 'Flying_Idle', hit: 'HitReact', death: 'Death' },
  wisp:   { model: 'Enemy_Flying', height: 1.1, hp: 30, speed: 2.1, reward: 8, hover: 2.3, air: true, leak: 1, move: 'Fast_Flying', hit: 'HitReact', death: 'Death' },
  brute:  { model: 'Enemy_Large', height: 1.9, hp: 210, speed: 0.95, reward: 20, hover: 0, air: false, leak: 2, move: 'Run', hit: 'HitReact', death: 'Death' },
  walker: { model: 'Mech_FinnTheFrog', height: 3.4, hp: 1400, speed: 0.6, reward: 150, hover: 0, air: false, leak: 6, move: 'Walk', hit: 'HitRecieve_1', death: 'Death', boss: true },
};

const barGeo = new THREE.PlaneGeometry(1, 0.12);
const barBg = new THREE.MeshBasicMaterial({ color: 0x14101e, transparent: true, opacity: 0.8, depthTest: false });

export class Enemy {
  constructor(scene, world, kind, hpScale) {
    this.scene = scene; this.world = world; this.kind = kind; this.d = ENEMIES[kind];
    const m = model(this.d.model, this.d.height);
    this.object3d = m.group; this.mats = m.mats;
    this.anim = createAnimator(m.root, m.clips, { walk: this.d.move, walkRate: 1 });
    this.anim.loop(this.d.move, 0);
    scene.add(this.object3d);
    this.hp = this.maxHp = Math.round(this.d.hp * hpScale);
    this.air = this.d.air; this.s = 0; this.alive = true; this.slow = 0; this.slowT = 0; this.flash = 0; this.t = Math.random() * 10;
    this.lane = (Math.random() - 0.5) * 1.1 * (this.d.boss ? 0 : 1); // spread across the lane
    this.pos = new THREE.Vector3();
    this.radius = Math.max(0.3, this.d.height * 0.35);
    // health bar: shown once hurt
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(barGeo, barBg); this.fill = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x6aff8a, depthTest: false }));
    bg.renderOrder = 20; this.fill.renderOrder = 21; this.fill.position.z = 0.001;
    this.bar.add(bg, this.fill); this.bar.scale.setScalar(this.d.boss ? 2 : 0.8); this.bar.visible = false;
    scene.add(this.bar);
    this.place(0);
  }

  get speed() { return this.d.speed * (1 - this.slow); }
  center() { return this.pos.clone().setY(this.pos.y + this.d.height * 0.5); }

  place(dt) {
    const C = this.world.map.curve, L = this.world.map.length;
    const u = Math.min(1, this.s / L);
    const p = C.getPointAt(u), t = C.getTangentAt(u);
    const n = new THREE.Vector3(-t.z, 0, t.x);
    this.pos.copy(p).addScaledVector(n, this.lane);
    this.pos.y = this.d.hover + (this.d.hover ? Math.sin(this.t * 3) * 0.12 : 0);
    this.object3d.position.copy(this.pos);
    const yaw = Math.atan2(t.x, t.z);
    this.object3d.rotation.y += Math.atan2(Math.sin(yaw - this.object3d.rotation.y), Math.cos(yaw - this.object3d.rotation.y)) * Math.min(1, dt * 8);
  }

  /** Where this invader will be in `secs` seconds, for leading shots. */
  lead(secs) {
    const C = this.world.map.curve, L = this.world.map.length;
    const u = Math.min(1, (this.s + this.speed * secs) / L);
    const p = C.getPointAt(u), t = C.getTangentAt(u);
    return p.addScaledVector(new THREE.Vector3(-t.z, 0, t.x), this.lane).setY(this.pos.y + this.d.height * 0.4);
  }

  hit(dmg, power = 1) {
    if (!this.alive) return;
    this.hp -= dmg; this.flash = 1;
    this.anim.kick(-0.15 * power);
    if (power > 1.4 && this.d.hit && !this.d.boss) this.anim.once(this.d.hit, 0.3, { fade: 0.04 });
    if (this.hp <= 0) this.die();
  }

  chill(amount, secs) { this.slow = Math.max(this.slow, amount); this.slowT = Math.max(this.slowT, secs); }

  die() {
    this.alive = false; this.dying = 0;
    this.scene.remove(this.bar);
    this.anim.die(this.d.death);
    const at = this.center();
    this.world.fx.burst({ at, count: 22 + 14 * this.d.height, color: [0xff7ae8, 0xffd0f8, 0x9affea, 0xffffff], speed: 6, up: 3, life: 0.7, size: 0.3, gravity: 7 });
    this.world.rings.shock(this.pos, { color: 0xff7ae8, to: 1.6 * Math.max(1, this.d.height), life: 0.35 });
    sfx.pop(this.world.pan(this.pos), this.d.height);
    this.world.onKill(this);
  }

  update(dt) {
    this.t += dt;
    if (!this.alive) {
      this.dying += dt;
      if (this.d.hover > 0.3) this.pos.y = Math.max(0, this.pos.y - dt * 3);
      this.object3d.position.copy(this.pos);
      if (this.dying > 0.9) this.object3d.scale.multiplyScalar(Math.exp(-6 * dt));
      this.anim.update(dt, 0, 0);
      if (this.dying > 1.6) { this.scene.remove(this.object3d); this.gone = true; }
      return;
    }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    this.s += this.speed * dt;
    this.place(dt);
    this.anim.timeScale = 1 - this.slow * 0.7;
    this.anim.update(dt, 0.5, 0);
    if (this.s >= this.world.map.length) { this.alive = false; this.gone = true; this.scene.remove(this.object3d); this.scene.remove(this.bar); this.world.onLeak(this); return; }
    // bar faces the camera, above the head
    const hurt = this.hp < this.maxHp;
    this.bar.visible = hurt;
    if (hurt) {
      this.bar.position.copy(this.pos).setY(this.pos.y + this.d.height + 0.35);
      this.bar.quaternion.copy(this.world.camera.quaternion);
      const k = Math.max(0, this.hp / this.maxHp);
      this.fill.scale.x = k; this.fill.position.x = -(1 - k) / 2;
      this.fill.material.color.setHSL(0.33 * k, 0.9, 0.55);
    }
    this.flash = Math.max(0, this.flash - dt * 8);
    const ice = this.slow > 0 ? 0.35 : 0;
    for (const m of this.mats) if (m.emissive) m.emissive.setRGB(this.flash, this.flash + ice * 0.7, this.flash + ice);
  }
}
