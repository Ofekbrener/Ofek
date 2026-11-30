// Loads the Quaternius Ultimate Space models (CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const MODELS = ['Enemy_ExtraSmall', 'Enemy_Small', 'Enemy_Flying', 'Enemy_Large', 'Mech_FinnTheFrog', 'Mech_RaeTheRedPanda', 'GeodesicDome',
  'Tree_Spiral_1', 'Tree_Spiral_2', 'Tree_Light_1', 'Tree_Light_2', 'Tree_Blob_1', 'Tree_Lava_1', 'Tree_Swirl_1', 'Rock_Large_1', 'Rock_Large_2', 'Rock_Large_3',
  'Rock_1', 'Rock_2', 'Rock_3', 'Plant_1', 'Plant_2', 'Grass_1', 'Grass_2', 'Bush_1', 'Planet_3', 'Planet_7', 'SolarPanel_Ground', 'Rover_1', 'House_Cylinder',
  'Building_L', 'Roof_Radar', 'Spaceship_FinnTheFrog', 'Astronaut_FinnTheFrog'];
export const lib = {};

/** One place that turns a path into a parsed glTF, so a host can swap how files arrive. */
export async function loadGLB(loader, path) { return loader.loadAsync(path); }

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(MODELS.map(n => loadGLB(loader, `assets/models/${n}.glb`).then(g => { lib[n] = g; onProgress(++done / MODELS.length); })));
}

const sizes = {};
/** A copy of a model scaled so its height is `height` metres. Skinned models get their own skeleton. */
export function model(name, height, { shadow = true } = {}) {
  const g = lib[name];
  const root = g.animations.length ? cloneSkinned(g.scene) : g.scene.clone(true);
  const box = (sizes[name] ??= new THREE.Box3().setFromObject(g.scene));
  const size = box.getSize(new THREE.Vector3());
  const group = new THREE.Group(); group.add(root);
  group.scale.setScalar(height / size.y);
  const mats = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = !g.animations.length;
    if (g.animations.length) { o.material = o.material.clone(); mats.push(o.material); if (o.material.emissive) o.material.emissive = new THREE.Color(0); }
  });
  const clips = {};
  for (const c of g.animations) clips[c.name.split('|').pop()] = c;
  return { group, root, clips, mats, width: Math.max(size.x, size.z) * height / size.y };
}
