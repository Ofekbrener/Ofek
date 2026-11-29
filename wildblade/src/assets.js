// Loads the Quaternius models (CC0) and assembles the knight, its gear and the creatures.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const FILES = {
  knight: 'hero/KnightCharacter', helmet1: 'hero/Helmet1', helmet2: 'hero/Helmet2', helmet3: 'hero/Helmet3', pads: 'hero/ShoulderPads',
  w_short: 'hero/ShortSword', w_sword: 'hero/Sword', w_katana: 'hero/Katana', w_big: 'weapons/Sword_Big', w_claymore: 'weapons/Claymore', w_golden: 'weapons/Sword_Golden',
  rat: 'foes/Rat', spider: 'foes/Spider', snake: 'foes/Snake_angry', frog: 'foes/Frog', wasp: 'foes/Wasp', wolf: 'foes/Wolf', raptor: 'foes/Velociraptor', trex: 'foes/Trex',
};
export const NATURE = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_Autumn_1', 'CommonTree_Autumn_2', 'PineTree_1', 'PineTree_2', 'Willow_1',
  'Rock_Moss_1', 'Rock_Moss_2', 'Rock_Moss_3', 'Rock_Moss_4', 'Bush_1', 'Bush_2', 'BushBerries_1', 'Flowers', 'Grass', 'Grass_2', 'Plant_1', 'Plant_3', 'TreeStump_Moss', 'WoodLog_Moss'];
export const lib = { gltf: {}, nature: {} };

/** One place that turns a path into a parsed glTF, so a host can swap how files arrive. */
export async function loadGLB(loader, path) { return loader.loadAsync(path); }

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const jobs = [...Object.entries(FILES).map(([k, f]) => [k, `assets/models/${f}.glb`, lib.gltf]), ...NATURE.map(n => [n, `assets/models/nature/${n}.glb`, lib.nature])];
  let done = 0;
  await Promise.all(jobs.map(([k, path, into]) => loadGLB(loader, path).then(g => { into[k] = g; onProgress(++done / jobs.length); })));
}

/** Clips by short name: 'HumanArmature|Run_swordAttack' -> 'Run_swordAttack'. */
export function clipsOf(gltf) {
  const out = {};
  for (const c of gltf.animations) out[c.name.split('|').pop().replace(/^(Rat|Spider|Snake|Frog|Wasp|Velociraptor|TRex)_/, '')] = c;
  return out;
}

function prep(root, emissive = true) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone();
    if (emissive && o.material.emissive) o.material.emissive = new THREE.Color(0);
  });
  return root;
}

// ---------------------------------------------------------------- the knight
export const WEAPONS = [
  { key: 'w_short', name: 'Short Sword', scale: 0.01, dmg: 1.0, reach: 1.0 },
  { key: 'w_sword', name: 'Knight Sword', scale: 0.01, dmg: 1.25, reach: 1.08 },
  { key: 'w_katana', name: 'Katana', scale: 0.01, dmg: 1.5, reach: 1.16 },
  { key: 'w_big', name: 'Greatsword', scale: 0.0085, dmg: 1.8, reach: 1.26 },
  { key: 'w_claymore', name: 'Crimson Claymore', scale: 0.008, dmg: 2.15, reach: 1.34 },
  { key: 'w_golden', name: 'Golden Blade', scale: 0.009, dmg: 2.6, reach: 1.42 },
];
export const ARMOR = [
  { name: 'Leather Coif', hp: 0 },
  { name: 'Iron Helm', piece: 'helmet1', hp: 25 },
  { name: 'Visored Helm', piece: 'helmet2', hp: 50 },
  { name: 'Horned Helm', piece: 'helmet3', hp: 75 },
  { name: 'Pauldrons', piece: 'helmet3', pads: true, hp: 110 },
];

function bone(root, name) { return root.getObjectByName(name.replace('.', '')) ?? root.getObjectByName(name); }

/** Places a piece modelled at the origin onto a bone, centred on a point (in the bind pose). */
function fitToBone(root, piece, boneName, target, lift = 0) {
  root.add(piece);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(piece), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const t = root.worldToLocal(target.clone()), cl = root.worldToLocal(c.clone());
  piece.position.add(t.sub(cl)).add(new THREE.Vector3(0, s.y * lift / (root.getWorldScale(new THREE.Vector3()).y || 1), 0));
  root.updateMatrixWorld(true);
  bone(root, boneName).attach(piece);
}

export function buildKnight() {
  const g = lib.gltf.knight;
  const root = prep(cloneSkinned(g.scene));
  const group = new THREE.Group(); group.add(root);
  // measure the original scene: a freshly cloned skinned mesh reports bind-pose bounds at the wrong scale
  const h = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3()).y;
  group.scale.setScalar(1.75 / h);
  const hand = bone(root, 'MiddleHand.R');
  let weapon = null, helm = null, pads = null, weaponMats = [];
  const bodyMats = []; root.traverse(o => { if (o.isMesh) bodyMats.push(o.material); });

  const knight = {
    group, root, clips: clipsOf(g), hand, bodyMats,
    get weapon() { return weapon; }, get weaponMats() { return weaponMats; },
    setWeapon(tier) {
      if (weapon) hand.remove(weapon);
      const w = WEAPONS[tier];
      weapon = prep(lib.gltf[w.key].scene.clone(true));
      weapon.rotation.set(0, 0, Math.PI / 2); weapon.position.set(0, 0.003, 0); weapon.scale.setScalar(w.scale);
      weapon.traverse(o => { if (o.isMesh) o.castShadow = false; });
      hand.add(weapon);
      weaponMats = []; weapon.traverse(o => { if (o.isMesh) weaponMats.push(o.material); });
      return weapon;
    },
    setArmor(tier) {
      const a = ARMOR[tier];
      if (helm) { helm.parent?.remove(helm); helm = null; }
      if (pads) { pads.parent?.remove(pads); pads = null; }
      // fit in the bind pose so the piece lines up with the bone
      const saved = []; root.traverse(o => { if (o.isBone) saved.push([o, o.quaternion.clone(), o.position.clone()]); });
      root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); });
      root.updateMatrixWorld(true);
      if (a.piece) {
        helm = prep(lib.gltf[a.piece].scene.clone(true));
        fitToBone(root, helm, 'Head', bone(root, 'Head').getWorldPosition(new THREE.Vector3()), 0.3);
      }
      if (a.pads) {
        pads = prep(lib.gltf.pads.scene.clone(true));
        const l = bone(root, 'UpperArm.L').getWorldPosition(new THREE.Vector3()), r = bone(root, 'UpperArm.R').getWorldPosition(new THREE.Vector3());
        fitToBone(root, pads, 'Torso', l.add(r).multiplyScalar(0.5), 0.1);
      }
      for (const [b, q, p] of saved) { b.quaternion.copy(q); b.position.copy(p); }
    },
  };
  return knight;
}

// ---------------------------------------------------------------- creatures
// height (m), hp, speed (m/s), damage, reach, wind-up (s), score; move/attack: behaviour names
export const FOES = {
  rat:    { height: 0.55, hp: 16, speed: 3.4, damage: 6, reach: 1.1, windup: 0.4, score: 6, move: 'walk', attack: 'bite', clips: { idle: 'Idle', walk: 'Run', attack: 'Attack', death: 'Death' } },
  spider: { height: 0.8, hp: 30, speed: 2.6, damage: 9, reach: 1.5, windup: 0.55, score: 10, move: 'walk', attack: 'bite', clips: { idle: 'Idle', walk: 'Walk', attack: 'Attack', death: 'Death' } },
  snake:  { height: 0.6, hp: 26, speed: 2.0, damage: 11, reach: 3.4, windup: 0.7, score: 12, move: 'walk', attack: 'lunge', clips: { idle: 'Idle', walk: 'Walk', attack: 'Attack', death: null } },
  frog:   { height: 0.7, hp: 34, speed: 2.4, damage: 10, reach: 2.6, windup: 0.6, score: 12, move: 'hop', attack: 'pounce', clips: { idle: 'Idle', walk: 'Jump', attack: 'Attack', death: 'Death' } },
  wasp:   { height: 0.8, hp: 22, speed: 3.0, damage: 9, reach: 5.5, windup: 0.75, score: 14, move: 'fly', attack: 'dive', clips: { idle: 'Flying', walk: 'Flying', attack: 'Attack', death: 'Death' } },
  wolf:   { height: 1.1, hp: 60, speed: 4.0, damage: 13, reach: 4.0, windup: 0.6, score: 20, move: 'circle', attack: 'lunge', clips: { idle: 'Idle', walk: 'Gallop', attack: 'Attack', death: 'Death', hit: 'Idle_HitReact_Left' } },
  raptor: { height: 1.4, hp: 80, speed: 3.6, damage: 16, reach: 6.5, windup: 0.8, score: 30, move: 'walk', attack: 'pounce', clips: { idle: 'Idle', walk: 'Run', attack: 'Attack', death: 'Death' } },
  trex:   { height: 4.2, hp: 900, speed: 2.2, damage: 26, reach: 3.6, windup: 0.95, score: 300, move: 'walk', attack: 'boss', boss: true, clips: { idle: 'Idle', walk: 'Walk', attack: 'Attack', death: 'Death', run: 'Run' } },
};

const sizes = {};
export function buildFoe(kind) {
  const d = FOES[kind], g = lib.gltf[kind];
  const root = prep(cloneSkinned(g.scene));
  const box = (sizes[kind] ??= new THREE.Box3().setFromObject(g.scene)), size = box.getSize(new THREE.Vector3());
  const group = new THREE.Group(); group.add(root);
  group.scale.setScalar(d.height / size.y);
  const mats = []; root.traverse(o => { if (o.isMesh) mats.push(o.material); });
  const radius = Math.max(size.x, size.z) * (d.height / size.y) * 0.42;
  return { group, root, mats, clips: clipsOf(g), radius };
}

export function nature(name, scale = 1) {
  const o = lib.nature[name].scene.clone(true);
  o.scale.setScalar(scale);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}
