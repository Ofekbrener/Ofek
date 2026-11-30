// Animation layer shared by the knight and the skeletons.
//  - loops cross-fade (0.2 s), and walk/run play together weighted by speed
//  - one-shots can have a wind-up: the first part of the clip plays slowly,
//    then the strike plays fast (anticipation, then snap)
//  - a damped spring squashes and stretches the body while keeping its volume
//  - the body leans into speed and turns, and dips forward on a strike
import * as THREE from 'three';

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export function createAnimator(root, clips, { walk, run = walk, runSpeed = 1, walkRate = 1.15 } = {}) {
  const mixer = new THREE.AnimationMixer(root);
  const cache = {};
  const act = n => (cache[n] ??= mixer.clipAction(clips[n]));
  const walkA = act(walk), runA = act(run);
  let base = null, baseName = '', shot = null, locoOn = false, locoW = 0, locoRun = 0, dead = false;
  const spring = { y: 0, v: 0 };
  const pose = { lean: 0, tilt: 0, dip: 0 };
  const rest = { s: root.scale.clone(), r: root.rotation.clone() };

  function loop(name, fade = 0.2, timeScale = 1) {
    if (dead) return;
    if (name === 'loco') {
      if (!locoOn) {
        locoOn = true;
        if (locoW === 0) { walkA.reset().play(); runA.reset().play(); walkA.setEffectiveWeight(0); runA.setEffectiveWeight(0); }
        if (base) base.fadeOut(fade);
        base = null; baseName = 'loco';
      }
      return;
    }
    if (baseName === name) { if (base) base.timeScale = timeScale; return; }
    locoOn = false;
    const next = act(name);
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    next.timeScale = timeScale;
    if (base) base.fadeOut(fade);
    base = next; baseName = name;
  }

  /**
   * Plays a clip once over `length` seconds. With `windup`, the first `part` of
   * the clip plays over `windup` seconds, then the rest snaps through.
   * `onStrike` fires when the strike starts; `events` = [[time, fn]] in seconds.
   */
  function once(name, length, { fade = 0.1, windup = 0, part = 0.3, onStrike = null, events = [] } = {}) {
    if (dead) return null;
    const a = act(name), d = clips[name].duration;
    if (shot && shot !== a) shot.fadeOut(fade);
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    const strike = Math.max(0.08, length - windup);
    a.userData = { t: 0, length, windup, fast: d * (windup ? 1 - part : 1) / strike, onStrike, events: events.slice().sort((x, y) => x[0] - y[0]) };
    a.timeScale = windup ? (d * part) / windup : a.userData.fast;
    a.setEffectiveWeight(1).fadeIn(fade).play();
    shot = a;
    return a;
  }

  return {
    mixer, loop, once,
    get busy() { return !!shot; },
    get shotName() { return shot ? shot.getClip().name : ''; },
    /** Kick the squash spring: + stretches tall, - squashes flat. */
    kick(v) { spring.v += v * 30; },
    dip(v) { pose.dip = Math.max(pose.dip, v); },
    cancel(fade = 0.08) { if (shot) { shot.fadeOut(fade); shot = null; } },
    die(clip = 'Death_A') {
      if (dead) return;
      const a = act(clip);
      a.reset().setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.fadeIn(0.12).play();
      if (shot) shot.fadeOut(0.12);
      if (base) base.fadeOut(0.12);
      locoOn = false; base = a; baseName = clip; shot = null; dead = true;
    },
    revive(idle = 'Idle') { dead = false; mixer.stopAllAction(); base = null; baseName = ''; locoOn = false; locoW = 0; loop(idle, 0); },
    set timeScale(v) { mixer.timeScale = v; },
    has: n => !!clips[n],
    update(dt, speed = 0, turn = 0) {
      // walk/run blend, phase-locked so the feet never skip
      locoW = Math.min(1, Math.max(0, locoW + (locoOn ? dt : -dt) / 0.18));
      locoRun += (smooth(0.35, 0.8, speed) - locoRun) * (1 - Math.exp(-10 * dt));
      if (locoW > 0) {
        const wd = walkA.getClip().duration, rd = runA.getClip().duration;
        const period = (wd / walkRate) * (1 - locoRun) + (rd / ((0.85 + speed * 0.3) * runSpeed)) * locoRun;
        walkA.timeScale = wd / period; runA.timeScale = rd / period;
        if (runA !== walkA) { runA.time = (walkA.time / wd) * rd; walkA.setEffectiveWeight(locoW * (1 - locoRun)); runA.setEffectiveWeight(locoW * locoRun); }
        else { walkA.setEffectiveWeight(locoW); walkA.timeScale = (wd / period); }
      } else if (walkA.isRunning()) { walkA.stop(); runA.stop(); }

      if (shot) {
        const u = shot.userData;
        u.t += dt;
        if (u.windup > 0 && u.t >= u.windup) { u.windup = 0; shot.timeScale = u.fast; u.onStrike?.(); }
        while (u.events.length && u.t >= u.events[0][0]) u.events.shift()[1]();
        if (u.t >= u.length - 0.08) { shot.fadeOut(0.14); shot = null; }
      }
      mixer.update(dt);

      // squash and stretch: a damped spring, substepped so it is the same at any frame rate
      for (let n = Math.min(20, Math.ceil(dt / 0.008)), h = dt / Math.max(1, n), i = 0; i < n; i++) {
        spring.v += (-300 * spring.y - 13 * spring.v) * h;
        spring.y = Math.max(-0.35, Math.min(0.35, spring.y + spring.v * h));
      }
      const sy = 1 + spring.y, sxz = 1 / Math.sqrt(sy);
      root.scale.set(rest.s.x * sxz, rest.s.y * sy, rest.s.z * sxz);
      const k = 1 - Math.exp(-10 * dt);
      pose.lean += ((dead ? 0 : speed * 0.14) - pose.lean) * k;
      pose.tilt += ((dead ? 0 : Math.max(-0.18, Math.min(0.18, -turn * 0.04 * Math.min(1, speed * 1.5)))) - pose.tilt) * k;
      pose.dip *= Math.exp(-8 * dt);
      root.rotation.set(rest.r.x + pose.lean + pose.dip, rest.r.y, rest.r.z + pose.tilt);
    },
  };
}
