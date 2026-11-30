// The battlefield: a violet alien valley, a glowing canyon path from the portal
// to the colony dome, hexagonal build platforms beside it, and alien flora.
import * as THREE from 'three';
import { model } from './assets.js';

// The path winds down the board (portrait friendly): portal at the top, dome at the bottom.
const PATH_POINTS = [[-6, -17], [-6, -10], [-1, -9.5], [5.5, -9], [5.5, -4], [0, -3.2], [-5.5, -2.5], [-5.5, 2.5], [0, 3.2], [5.5, 4], [5.5, 8.5], [0.5, 9.5], [0, 13]];

export function buildMap(scene) {
  const curve = new THREE.CatmullRomCurve3(PATH_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const length = curve.getLength();
  const samples = curve.getSpacedPoints(400);

  // ---- ground: violet soil with craters and veins of light
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3a6e'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 7000; i++) { g.fillStyle = `hsl(${255 + Math.random() * 30}, ${25 + Math.random() * 20}%, ${24 + Math.random() * 16}%)`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  for (let i = 0; i < 40; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, r = 10 + Math.random() * 40; const gr = g.createRadialGradient(x, y, r * 0.3, x, y, r); gr.addColorStop(0, 'rgba(30,20,50,.55)'); gr.addColorStop(0.8, 'rgba(30,20,50,.2)'); gr.addColorStop(1, 'rgba(120,100,170,.25)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); tex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // ---- the path: a sunken lane with glowing edges, built as a ribbon along the curve
  const W = 1.25, pos = [], edgeL = [], edgeR = [], uv = [], idx = [];
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i], t = curve.getTangentAt(i / (samples.length - 1)), n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const l = p.clone().addScaledVector(n, W), r = p.clone().addScaledVector(n, -W);
    pos.push(l.x, 0.02, l.z, r.x, 0.02, r.z); uv.push(0, i / 12, 1, i / 12);
    edgeL.push(l.clone().setY(0.05)); edgeR.push(r.clone().setY(0.05));
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx); pg.computeVertexNormals();
  const lc = document.createElement('canvas'); lc.width = 64; lc.height = 256; const lg = lc.getContext('2d');
  lg.fillStyle = '#2a2240'; lg.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 32) { lg.fillStyle = '#3a3058'; lg.fillRect(4, y + 2, 56, 28); }
  lg.fillStyle = 'rgba(90,240,220,.35)'; for (let y = 0; y < 256; y += 64) lg.fillRect(28, y + 10, 8, 20); // lane arrows of light
  const ltex = new THREE.CanvasTexture(lc); ltex.wrapT = THREE.RepeatWrapping; ltex.colorSpace = THREE.SRGBColorSpace;
  const lane = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: ltex, roughness: 0.6, metalness: 0.2, emissive: 0x2ad8c8, emissiveMap: ltex, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  lane.receiveShadow = true; scene.add(lane);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x5affe8 });
  for (const e of [edgeL, edgeR]) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(e), edgeMat));

  // ---- build platforms: hexes on a grid near the path but off it
  const pads = [];
  const distToPath = (x, z) => { let m = 1e9; for (const p of samples) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(m); };
  const hexGeo = new THREE.CylinderGeometry(0.95, 1.0, 0.25, 6);
  const rimGeo = new THREE.TorusGeometry(0.92, 0.05, 6, 6);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x8a90a8, roughness: 0.5, metalness: 0.4 });
  for (let z = -13; z <= 11; z += 2.3) for (let x = -8; x <= 8; x += 2.3) {
    const ox = x + ((Math.round((z + 13) / 2.3)) % 2 ? 1.15 : 0);
    const d = distToPath(ox, z);
    if (d < 2.15 || d > 3.6 || Math.abs(ox) > 7.3) continue;
    if (pads.some(p => Math.hypot(p.x - ox, p.z - z) < 2.2)) continue;
    const mesh = new THREE.Mesh(hexGeo, padMat); mesh.position.set(ox, 0.12, z); mesh.receiveShadow = true; mesh.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0x5affe8, transparent: true, opacity: 0.6 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.14; mesh.add(rim);
    mesh.userData.pad = pads.length;
    scene.add(mesh);
    pads.push({ x: ox, z, mesh, rim, tower: null });
  }

  // ---- the colony dome at the end, under a shield bubble
  const dome = model('GeodesicDome', 2.6); dome.group.position.set(0, 0, 14.4); scene.add(dome.group);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.3, 24), padMat); base.position.set(0, 0.15, 14.4); base.receiveShadow = true; scene.add(base);
  const shieldMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(0x5affe8) }, hit: { value: 0 }, time: { value: 0 }, health: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = position; vN = normalize(normalMatrix * normal); vV = normalize(-(viewMatrix * w).xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 color; uniform float hit, time, health; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float hex = step(0.92, fract(vP.y * 3.0 + sin(vP.x * 4.0 + time) * 0.1));
        vec3 c = mix(vec3(1.0, 0.25, 0.3), color, health); gl_FragColor = vec4(c * (0.6 + hit * 2.0), (f * 0.8 + hex * 0.12) * (0.5 + 0.5 * health) + hit * 0.25); }`,
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(3.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), shieldMat);
  shield.position.set(0, 0, 14.4); scene.add(shield);
  for (const [n, x, z, s] of [['SolarPanel_Ground', -3.8, 15, 1], ['SolarPanel_Ground', 3.8, 15, 1], ['House_Cylinder', 3.6, 17.6, 1.2], ['Building_L', -4.2, 17.8, 1.1], ['Roof_Radar', 0, 18, 1.4], ['Rover_1', 5.6, 13, 0.9]]) {
    const o = model(n, s); o.group.position.set(x, 0, z); o.group.rotation.y = Math.random() * 6; scene.add(o.group);
  }

  // ---- the portal where invaders come through
  const portal = new THREE.Group(); portal.position.copy(curve.getPointAt(0)).setY(0);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x3a2a5a, emissive: 0xff4ad8, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.18, 10, 32), ringMat); ring.position.y = 1.7; portal.add(ring);
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0xff7ae8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  swirl.position.y = 1.7; portal.add(swirl);
  portal.lookAt(curve.getPointAt(0.02).setY(0));
  scene.add(portal);

  // ---- alien flora away from the path and pads
  const flora = ['Tree_Spiral_1', 'Tree_Spiral_2', 'Tree_Light_1', 'Tree_Light_2', 'Tree_Blob_1', 'Tree_Lava_1', 'Tree_Swirl_1'];
  const rocks = ['Rock_Large_1', 'Rock_Large_2', 'Rock_Large_3', 'Rock_1', 'Rock_2', 'Rock_3'];
  const small = ['Plant_1', 'Plant_2', 'Grass_1', 'Grass_2', 'Bush_1'];
  const free = (x, z, r) => distToPath(x, z) > r + 1.4 && !pads.some(p => Math.hypot(p.x - x, p.z - z) < r + 1.1) && Math.hypot(x, z - 14.4) > 4.2;
  let placed = 0;
  for (let i = 0; i < 600 && placed < 70; i++) {
    const x = (Math.random() - 0.5) * 30, z = -24 + Math.random() * 46;
    const kind = Math.random();
    const name = kind < 0.4 ? flora[(Math.random() * flora.length) | 0] : kind < 0.65 ? rocks[(Math.random() * rocks.length) | 0] : small[(Math.random() * small.length) | 0];
    const h = kind < 0.4 ? 2 + Math.random() * 2.2 : kind < 0.65 ? 0.6 + Math.random() * 1.6 : 0.4 + Math.random() * 0.5;
    if (!free(x, z, h * 0.4)) continue;
    const o = model(name, h, { shadow: kind < 0.65 });
    if (!free(x, z, o.width * 0.55)) continue; // wide rocks need more room than their height suggests
    o.group.position.set(x, 0, z); o.group.rotation.y = Math.random() * 6.28;
    scene.add(o.group); placed++;
  }
  // planets in the sky
  for (const [n, x, y, z, s] of [['Planet_3', -40, 26, -70, 22], ['Planet_7', 34, 18, -60, 12]]) { const o = model(n, s, { shadow: false }); o.group.position.set(x, y, z); scene.add(o.group); }

  return { curve, length, pads, shield, shieldMat, portal, swirl, ring };
}
