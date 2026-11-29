// Loads the KayKit models (CC0) and builds characters from them.
// Every KayKit character shares one rig, so anims.glb animates them all.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const CHARS = ['Knight', 'Barbarian', 'Mage', 'Skeleton_Minion', 'Skeleton_Warrior', 'Skeleton_Mage'];
const PROPS = ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'barrel', 'crate_A_big'];
export const lib = { gltf: {}, clips: {}, props: {}, scale: 1 };

/** One place that turns a path into a parsed glTF, so a host can swap how files arrive. */
export async function loadGLB(loader, path) { return loader.loadAsync(path); }

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const files = [...CHARS.map(c => `assets/models/${c}.glb`), 'assets/models/anims.glb', ...PROPS.map(p => `assets/models/${p}.glb`)];
  let done = 0;
  const loaded = await Promise.all(files.map(f => loadGLB(loader, f).then(g => { onProgress(++done / files.length); return g; })));
  CHARS.forEach((c, i) => { lib.gltf[c] = loaded[i]; });
  for (const clip of loaded[CHARS.length].animations) lib.clips[clip.name] = clip;
  PROPS.forEach((p, i) => { lib.props[p] = loaded[CHARS.length + 1 + i].scene; });
  const box = new THREE.Box3().setFromObject(lib.gltf.Knight.scene);
  lib.scale = 1.8 / (box.max.y - box.min.y);
}

function prep(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone();
    o.material.emissive = new THREE.Color(0);
  });
  return root;
}

function boneOf(root, slot) {
  const want = slot.replace('.', '');
  let bone = null;
  root.traverse(o => { if (!bone && (o.name === slot || o.name === want)) bone = o; });
  return bone;
}

function attach(root, from, name, slot) {
  let src = null;
  lib.gltf[from].scene.traverse(o => { if (o.name === name) src = o; });
  const bone = boneOf(root, slot);
  if (!src || !bone) return null;
  const g = src.clone(true);
  g.visible = true;
  g.traverse(o => { o.visible = true; if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0); } });
  bone.add(g);
  return g;
}

/** The knight: sword, round shield, helmet, cape. Returns { group, root, sword, mats }. */
export function buildKnight() {
  const root = cloneSkinned(lib.gltf.Knight.scene);
  const keep = new Set(['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Head', 'Knight_LegLeft', 'Knight_LegRight', 'Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Round_Shield']);
  root.traverse(o => { if (o.isMesh) o.visible = keep.has(o.name) || keep.has(o.parent?.name); });
  prep(root);
  let sword = null;
  root.traverse(o => { if (!sword && o.name === '1H_Sword') sword = o; });
  const group = new THREE.Group();
  group.add(root);
  group.scale.setScalar(lib.scale);
  return { group, root, sword };
}

export const FOES = {
  minion: { base: 'Skeleton_Minion', weapon: ['Knight', '1H_Sword'], scale: 1.0, hp: 30, speed: 2.3, damage: 9, reach: 1.7, attack: '1H_Melee_Attack_Chop', windup: 0.55, score: 10 },
  warrior: { base: 'Skeleton_Warrior', weapon: ['Barbarian', '1H_Axe'], offhand: ['Barbarian', 'Barbarian_Round_Shield'], scale: 1.25, hp: 80, speed: 1.7, damage: 16, reach: 2.0, attack: '1H_Melee_Attack_Slice_Diagonal', windup: 0.75, score: 25 },
  mage: { base: 'Skeleton_Mage', weapon: ['Mage', '2H_Staff'], scale: 1.05, hp: 26, speed: 1.9, damage: 11, reach: 9, attack: 'Spellcast_Shoot', windup: 0.8, score: 20, ranged: true },
  champion: { base: 'Skeleton_Warrior', weapon: ['Knight', '2H_Sword'], scale: 1.9, hp: 420, speed: 1.6, damage: 24, reach: 2.8, attack: '2H_Melee_Attack_Slice', windup: 0.9, score: 200, boss: true },
};

export function buildFoe(kind) {
  const d = FOES[kind];
  const root = cloneSkinned(lib.gltf[d.base].scene);
  root.traverse(o => { if (o.isMesh) o.visible = true; });
  prep(root);
  attach(root, d.weapon[0], d.weapon[1], 'handslot.r');
  if (d.offhand) attach(root, d.offhand[0], d.offhand[1], 'handslot.l');
  const mats = [];
  root.traverse(o => { if (o.isMesh) mats.push(o.material); });
  const group = new THREE.Group();
  group.add(root);
  group.scale.setScalar(lib.scale * d.scale);
  return { group, root, mats };
}

export function prop(name, scale = 5) {
  const o = lib.props[name].clone(true);
  o.scale.setScalar(scale);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}
