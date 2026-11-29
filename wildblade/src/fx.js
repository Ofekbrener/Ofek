// Visual feedback: particles, the sword trail, camera shake, screen flash,
// damage numbers, ground telegraphs and shockwave rings.
import * as THREE from 'three';
import { gsap } from 'gsap';

// ---------------------------------------------------------------- particles
// One Points object for every spark, ember and puff. CPU-simulated, GPU-drawn.
const MAX = 1800;
const VERT = `
  attribute float size; attribute vec4 tint;
  varying vec4 vTint;
  void main() {
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (360.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  varying vec4 vTint;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vTint.rgb * (0.6 + a), vTint.a * a);
  }`;

export function createParticles(scene) {
  const pos = new Float32Array(MAX * 3), tint = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  const P = []; // live particles
  const col = new THREE.Color();

  function spawn(o) { if (P.length < MAX) P.push(o); }

  return {
    /** count, at, color (hex or [hex,hex]), speed, up, life, size, gravity, drag, spread (0..1 of a sphere) */
    burst({ at, count = 12, color = 0xffc26b, speed = 5, up = 2, life = 0.5, size = 0.25, gravity = 9, drag = 2.5, dir = null, cone = 1 }) {
      for (let i = 0; i < count; i++) {
        let v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        if (dir) v.lerp(dir, 1 - cone).normalize();
        const s = speed * (0.4 + Math.random() * 0.8);
        const c = Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color;
        col.setHex(c);
        spawn({ p: at.clone(), v: v.multiplyScalar(s).add(new THREE.Vector3(0, up * Math.random(), 0)), life: life * (0.6 + Math.random() * 0.6), age: 0,
          size: size * (0.6 + Math.random() * 0.8), r: col.r, g: col.g, b: col.b, gravity, drag });
      }
    },
    /** A slow rising mote (torch embers, ambient). */
    mote(at, color = 0xff8a3a, life = 2.4, size = 0.12) {
      col.setHex(color);
      spawn({ p: at.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4), life, age: 0, size, r: col.r, g: col.g, b: col.b, gravity: -0.2, drag: 0.3 });
    },
    update(dt) {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const q = P[i];
        q.age += dt;
        if (q.age >= q.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
        q.v.multiplyScalar(Math.exp(-q.drag * dt));
        q.v.y -= q.gravity * dt;
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < 0.03 && q.gravity > 0) { q.p.y = 0.03; q.v.y *= -0.3; q.v.x *= 0.6; q.v.z *= 0.6; }
      }
      for (const q of P) {
        const k = q.age / q.life, a = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9;
        pos[n * 3] = q.p.x; pos[n * 3 + 1] = q.p.y; pos[n * 3 + 2] = q.p.z;
        tint[n * 4] = q.r; tint[n * 4 + 1] = q.g; tint[n * 4 + 2] = q.b; tint[n * 4 + 3] = a;
        size[n] = q.size * (1 - k * 0.5);
        n++;
      }
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate = true; geo.attributes.tint.needsUpdate = true; geo.attributes.size.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- sword trail
// A ribbon between the guard and the tip of the real blade, sampled every frame
// while the strike is live. Older samples fade, so the arc reads as speed.
export function createSwordTrail(scene, sword) {
  const N = 28;
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  scene.add(mesh);

  // blade axis from the sword geometry: the longest box axis, tip = the end far from the grip
  const box = new THREE.Box3();
  sword.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
  const size = box.getSize(new THREE.Vector3());
  const axis = size.x > size.y ? (size.x > size.z ? 'x' : 'z') : (size.y > size.z ? 'y' : 'z');
  const far = Math.abs(box.max[axis]) > Math.abs(box.min[axis]) ? box.max[axis] : box.min[axis];
  const near = far === box.max[axis] ? box.min[axis] : box.max[axis];
  const tipL = new THREE.Vector3(), guardL = new THREE.Vector3();
  tipL[axis] = near + (far - near) * 1.12; guardL[axis] = near + (far - near) * 0.18;

  const samples = [];
  let color = new THREE.Color(0xffd27a), live = false, power = 1;
  return {
    start(p = 1, hex = 0xffd27a) { live = true; power = p; color = new THREE.Color(hex); },
    stop() { live = false; },
    update(dt) {
      for (const s of samples) s.life -= dt / 0.2;
      while (samples.length && samples[0].life <= 0) samples.shift();
      if (live) {
        sword.updateWorldMatrix(true, false);
        const a = guardL.clone().applyMatrix4(sword.matrixWorld), b = tipL.clone().applyMatrix4(sword.matrixWorld);
        // fill the gap since last frame so a fast swing still draws a smooth arc at low frame rates
        const last = samples[samples.length - 1];
        if (last && last.life > 0.8) for (const k of [0.33, 0.66]) samples.push({ a: last.a.clone().lerp(a, k), b: last.b.clone().lerp(b, k), life: last.life + (1 - last.life) * k });
        samples.push({ a, b, life: 1 });
        while (samples.length > N) samples.shift();
      }
      mesh.visible = samples.length > 1;
      if (!mesh.visible) return;
      const off = N - samples.length;
      for (let i = 0; i < N; i++) {
        const j = Math.max(0, i - off), s = samples[j];
        const k = i < off ? 0 : Math.max(0, s.life) * ((j + 1) / samples.length);
        pos.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], i * 6);
        const c = 1.2 + 0.5 * Math.min(1.6, power); // above the bloom threshold, so the arc glows
        col.set([color.r * c, color.g * c, color.b * c, k * 0.35, color.r * c * 1.3, color.g * c * 1.3, color.b * c * 1.3, Math.min(1, k * 1.2)], i * 8);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
    tip(out) { sword.updateWorldMatrix(true, false); return out.copy(tipL).applyMatrix4(sword.matrixWorld); },
    along(k, out) { sword.updateWorldMatrix(true, false); return out.copy(guardL).lerp(tipL, k).applyMatrix4(sword.matrixWorld); },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------- rings and telegraphs
const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
export function createRings(scene) {
  const live = [];
  return {
    /** An expanding ring on the ground (impact, spawn, spin). */
    shock(at, { color = 0xffc26b, from = 0.3, to = 3, life = 0.35, opacity = 0.9 } = {}) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.06, at.z);
      scene.add(m); live.push({ m, t: 0, from, to, life, opacity });
    },
    /** A red sector that fills up during an enemy wind-up. Returns a handle to remove. */
    telegraph(at, yaw, radius, arc, time) {
      const g = new THREE.CircleGeometry(radius, 32, Math.PI / 2 - arc / 2, arc);
      const base = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.18, depthWrite: false }));
      const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.4, depthWrite: false }));
      const grp = new THREE.Group(); grp.add(base, fill);
      // the sector faces the attacker's forward, (sin yaw, cos yaw)
      grp.rotation.set(-Math.PI / 2, 0, yaw + Math.PI); grp.position.set(at.x, 0.05, at.z); grp.renderOrder = 2;
      fill.scale.setScalar(0.01);
      scene.add(grp);
      const h = { grp, fill, t: 0, time, done: false, follow(p, y) { grp.position.set(p.x, 0.05, p.z); grp.rotation.z = y + Math.PI; } };
      live.push({ tele: h });
      return h;
    },
    /** A lane on the ground for straight dashes; the fill runs from the attacker outward. */
    lane(at, yaw, length, width, time) {
      const g = new THREE.PlaneGeometry(width, length); g.translate(0, length / 2, 0);
      const base = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.18, depthWrite: false }));
      const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.42, depthWrite: false }));
      const grp = new THREE.Group(); grp.add(base, fill);
      grp.rotation.set(-Math.PI / 2, 0, yaw + Math.PI); grp.position.set(at.x, 0.05, at.z);
      fill.scale.set(1, 0.01, 1); scene.add(grp);
      const h = { grp, fill, t: 0, time, done: false, axis: 'y', follow(p) { grp.position.set(p.x, 0.05, p.z); } };
      live.push({ tele: h });
      return h;
    },
    /** A disc that fills from the centre: where a leap or a stomp lands. */
    circle(at, radius, time, color = 0xff3a3a) {
      const g = new THREE.CircleGeometry(radius, 40);
      const base = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false }));
      const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, depthWrite: false }));
      const edge = new THREE.Mesh(new THREE.RingGeometry(radius * 0.94, radius, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
      const grp = new THREE.Group(); grp.add(base, fill, edge);
      grp.rotation.x = -Math.PI / 2; grp.position.set(at.x, 0.05, at.z);
      fill.scale.setScalar(0.01); scene.add(grp);
      const h = { grp, fill, t: 0, time, done: false };
      live.push({ tele: h });
      return h;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const r = live[i];
        if (r.tele) {
          const h = r.tele; h.t += dt;
          const k = Math.min(1, h.t / h.time);
          if (h.axis === 'y') h.fill.scale.set(1, Math.max(0.01, k), 1); else h.fill.scale.setScalar(Math.max(0.01, k));
          if (h.done || h.t > h.time + 0.6) { r.tele.grp.parent?.remove(r.tele.grp); live.splice(i, 1); }
          continue;
        }
        r.t += dt; const k = r.t / r.life;
        if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); live.splice(i, 1); continue; }
        const e = 1 - Math.pow(1 - k, 3);
        r.m.scale.setScalar(r.from + (r.to - r.from) * e);
        r.m.material.opacity = r.opacity * (1 - k);
      }
    },
  };
}

// ---------------------------------------------------------------- camera shake
// Trauma model: events add trauma (0..1), it decays, shake = trauma^2.
// Summed sines at unrelated rates give a smooth shake, never a per-frame jitter.
export function createShake() {
  let trauma = 0, t = 0;
  const off = new THREE.Vector3();
  return {
    add(v) { trauma = Math.min(1, trauma + v); },
    update(dt) {
      trauma = Math.max(0, trauma - 1.6 * dt); t += dt;
      const s = trauma * trauma;
      off.set(0.35 * s * (Math.sin(t * 41) * 0.6 + Math.sin(t * 67) * 0.4), 0.28 * s * (Math.sin(t * 53) * 0.6 + Math.sin(t * 29) * 0.4), 0.2 * s * Math.sin(t * 37));
      return off;
    },
    get roll() { return trauma * trauma * 0.04 * Math.sin(t * 31); },
  };
}

// ---------------------------------------------------------------- screen and numbers
const flashEl = () => document.getElementById('flash');
export function flash(color = '#fff', strength = 0.35, time = 0.18) {
  const el = flashEl(); if (!el) return;
  el.style.background = color;
  gsap.fromTo(el, { opacity: strength }, { opacity: 0, duration: time, ease: 'power2.out', overwrite: true });
}

const v = new THREE.Vector3();
/** A number that pops out of a world point, arcs up and fades. */
export function damageNumber(camera, at, text, kind = '') {
  const layer = document.getElementById('damage-layer'); if (!layer) return;
  v.copy(at).project(camera);
  if (v.z > 1) return;
  const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
  const el = document.createElement('div');
  el.className = 'dmg ' + kind; el.textContent = text;
  layer.appendChild(el);
  const drift = (Math.random() - 0.5) * 60;
  gsap.set(el, { x, y, xPercent: -50, yPercent: -50, scale: 0.2 });
  gsap.timeline({ onComplete: () => el.remove() })
    .to(el, { scale: kind === 'crit' ? 1.5 : 1.15, duration: 0.12, ease: 'back.out(3)' })
    .to(el, { scale: 1, duration: 0.1 })
    .to(el, { x: x + drift, y: y - 70, opacity: 0, duration: 0.6, ease: 'power1.in' }, 0.12);
}

// ---------------------------------------------------------------- slash arcs
// A crescent of light that sweeps through the swing's path. The trail shows the
// blade; the arc shows the attack's reach and direction from the top-down camera.
const SLASH_VERT = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SLASH_FRAG = `
  uniform float progress, start, len, inner, outer, flip; uniform vec3 color;
  varying vec2 vP;
  void main(){
    float a = atan(vP.y, vP.x); if (a < start) a += 6.2831853;
    float t = clamp((a - start) / len, 0.0, 1.0); if (flip > 0.5) t = 1.0 - t;
    float r = (length(vP) - inner) / (outer - inner);
    float tail = smoothstep(progress - 0.6, progress, t);
    float head = tail * (1.0 - smoothstep(progress, progress + 0.04, t));
    float edge = pow(clamp(r, 0.0, 1.0), 2.2) * (1.0 - smoothstep(0.9, 1.0, r)); // crisp outer rim, soft inside
    float fade = 1.0 - smoothstep(0.7, 1.25, progress);
    vec3 c = mix(color * 0.7, vec3(1.0, 0.97, 0.9), tail * tail * r); // hot white at the leading edge
    gl_FragColor = vec4(c * (0.8 + 1.1 * r), head * edge * fade * 0.95);
  }`;
export function createSlashes(scene) {
  const live = [];
  return {
    /** at: center (feet), yaw: facing, tilt: roll around the forward axis (0 flat, PI/2 vertical chop). */
    slash(at, yaw, { radius = 2.2, arc = 2.4, tilt = 0, flip = false, color = 0xffd27a, life = 0.2, height = 1.0 } = {}) {
      const inner = radius * 0.5, start = -Math.PI / 2 - arc / 2;
      const geo = new THREE.RingGeometry(inner, radius, 40, 1, start, arc);
      const mat = new THREE.ShaderMaterial({ vertexShader: SLASH_VERT, fragmentShader: SLASH_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { progress: { value: 0 }, start: { value: 0 }, len: { value: arc }, inner: { value: inner }, outer: { value: radius }, flip: { value: flip ? 1 : 0 }, color: { value: new THREE.Color(color) } } });
      // atan() returns -PI..PI; keep the arc start in that range
      if (start < -Math.PI) mat.uniforms.start.value = start + 2 * Math.PI;
      else mat.uniforms.start.value = start;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      const roll = new THREE.Group(); roll.rotation.z = tilt; roll.add(mesh);
      const g = new THREE.Group(); g.position.set(at.x, height, at.z); g.rotation.y = yaw; g.add(roll);
      g.renderOrder = 6; scene.add(g);
      live.push({ g, mat, t: 0, life });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i]; s.t += dt;
        s.mat.uniforms.progress.value = s.t / s.life;
        if (s.t > s.life * 1.3) { scene.remove(s.g); s.mat.dispose(); s.g.children[0].children[0].geometry.dispose(); live.splice(i, 1); }
      }
    },
  };
}

// ---------------------------------------------------------------- lightning
// Jagged bolts between two points, redrawn each frame while they live so they crackle.
export function createBolts(scene) {
  const live = [];
  const mat = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.LineBasicMaterial({ color: 0x7a8cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  function path(a, b, segs = 9, jag = 0.35) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const p = a.clone().lerp(b, i / segs);
      if (i > 0 && i < segs) p.add(new THREE.Vector3((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag));
      pts.push(p);
    }
    return pts;
  }
  return {
    bolt(a, b, life = 0.16) {
      const core = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path(a, b)), mat.clone());
      const halo = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path(a, b, 6, 0.6)), glow.clone());
      scene.add(core, halo);
      live.push({ core, halo, a: a.clone(), b: b.clone(), t: 0, life });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const l = live[i]; l.t += dt;
        if (l.t > l.life) { scene.remove(l.core, l.halo); l.core.geometry.dispose(); l.halo.geometry.dispose(); live.splice(i, 1); continue; }
        l.core.geometry.setFromPoints(path(l.a, l.b)); l.halo.geometry.setFromPoints(path(l.a, l.b, 6, 0.6));
        const k = 1 - l.t / l.life; l.core.material.opacity = k; l.halo.material.opacity = k * 0.7;
      }
    },
  };
}
