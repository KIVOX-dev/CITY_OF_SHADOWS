// Clothed people built from a modular kit (public/models/people, see CREDITS.txt): one body plus hair, top, trousers and shoes
// on a shared skeleton. Each look is merged into a single skinned mesh with vertex colours, so a person costs one draw call.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The kit is drawn cartoon-style, so it is re-proportioned towards an adult: smaller head, longer legs and arms.
const HEAD = .6, LEGS = 1.6, ARMS = 1.2;
const LOWER_LEG = /^(lowerleg|foot)/, LOWER_ARM = /^(lowerarm|wrist|hand)/;
const ANIMS = ['General', 'MovementBasic', 'Simulation', 'CombatRanged', 'CombatMelee'];
const PARTS = {
  hair: ['hair_short', 'hair_tousled', 'hair_long', 'hair_bun', 'hair_ponytail', 'hair_balding'],
  top: ['top_tee', 'top_long'], bottom: ['bottom_trousers', 'bottom_shorts'], boots: ['boots_low', 'boots_tall'], beard: ['beard_short'], hat: ['hat_cap'],
};
// body meshes a part covers, so skin never pokes through the clothes
const HIDES = {
  top_tee: ['torso', 'armUpperL', 'armUpperR'], top_long: ['torso', 'armUpperL', 'armUpperR', 'armLowerL', 'armLowerR'],
  bottom_trousers: ['legUpperL', 'legUpperR', 'legLowerL', 'legLowerR'], bottom_shorts: ['legUpperL', 'legUpperR'], boots_low: ['footL', 'footR'], boots_tall: ['footL', 'footR'],
};
const SKIN = [0xf0c8a0, 0xe0ac80, 0xc68e63, 0x9a6440, 0x6e452c];
const HAIR = [0x1c1410, 0x3a2a20, 0x5b3a22, 0x8a5a2a, 0xc9a050, 0x7a2e1a];
const TROUSERS = [0x2b3550, 0x3d4250, 0x6b5236, 0xc9b48a, 0x222226, 0x3f6a8a];
const SHIRTS = [0xff5f8f, 0x3fc6d8, 0xf6e27a, 0xf3eee2, 0x8f6ad8, 0xff8a4a, 0x55c27a, 0x3f7ca8];
const pick = (a) => a[(Math.random() * a.length) | 0];

let kit = null, shape = null; const cache = new Map();
const material = new THREE.MeshLambertMaterial({ vertexColors: true });

export async function loadPeople(loader, base = '/models/people') {
  try {
    const names = Object.values(PARTS).flat();
    const [body, parts, anims] = await Promise.all([
      loader.loadAsync(`${base}/Body.glb`),
      Promise.all(names.map((n) => loader.loadAsync(`${base}/parts/${n}.glb`))),
      Promise.all(ANIMS.map((n) => loader.loadAsync(`${base}/anim/Rig_Medium_${n}.glb`))),
    ]);
    // where the hips, neck and shoulders are before re-proportioning
    body.scene.updateMatrixWorld(true); const at = (re) => { let p = null; body.scene.traverse((o) => { if (!p && o.isBone && re.test(o.name)) p = o.getWorldPosition(new THREE.Vector3()); }); return p; };
    shape = { hips: at(/^upperleg/).y, ankle: at(/^foot/).y, neck: at(/^head$/), shoulder: Math.abs(at(/^upperarm/).x) };
    shape.lift = (shape.hips - shape.ankle) * (LEGS - 1); // how much taller the longer legs make them
    shape.pivot = at(/^hips$/).y - shape.hips + shape.ankle; // keeps planted feet on the ground in crouched poses
    // the clips carry bone offsets, so lengthen those to match
    const clips = {};
    for (const g of anims) for (const c of g.animations) {
      for (const t of c.tracks) { const [bone, prop] = t.name.split('.'); if (prop !== 'position') continue;
        t.values = t.values.slice(); // clips share arrays, so copy before stretching
        if (bone === 'hips') { for (let i = 1; i < t.values.length; i += 3) t.values[i] = t.values[i] * LEGS - shape.pivot * (LEGS - 1); }
        else { const k = LOWER_LEG.test(bone) ? LEGS : LOWER_ARM.test(bone) ? ARMS : 1; if (k !== 1) for (let i = 0; i < t.values.length; i++) t.values[i] *= k; } }
      clips[c.name] = c;
    }
    kit = { body, parts: Object.fromEntries(names.map((n, i) => [n, parts[i]])), clips };
  } catch (e) { console.warn('People kit failed to load', e); }
  return hasPeople();
}
export const hasPeople = () => !!kit;

export function randomLook(shirt) {
  return {
    parts: { hair: pick(PARTS.hair), top: pick(PARTS.top), bottom: pick(PARTS.bottom), boots: pick(PARTS.boots), beard: Math.random() < .2 ? 'beard_short' : null, hat: Math.random() < .12 ? 'hat_cap' : null },
    colors: { skin: pick(SKIN), hair: pick(HAIR), shirt: shirt ?? pick(SHIRTS), trousers: pick(TROUSERS), boots: pick([0x2a2220, 0x6b4a30, 0xf3eee2]), belt: 0x3a2a20, linen: 0xf6f1e6, hat: pick(SHIRTS) },
  };
}

// Bake the body plus its parts into one geometry skinned to `bones` (the clone's own skeleton order).
function bake(look, master) {
  const index = new Map(master.bones.map((b, i) => [b.name, i])); const pieces = [];
  const hidden = new Set(); for (const id of Object.values(look.parts)) for (const h of HIDES[id] || []) hidden.add('skin_' + h);
  const add = (mesh) => {
    const src = mesh.geometry, n = src.attributes.position.count, out = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const override = look.colors[mesh.material.name]; const c = override != null ? new THREE.Color(override) : mesh.material.color;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(mesh.bindMatrix);
      let head = 0; for (let k = 0; k < 4; k++) if (mesh.skeleton.bones[src.attributes.skinIndex.getComponent(i, k)].name === 'head') head += src.attributes.skinWeight.getComponent(i, k);
      if (head > 0) v.lerp(v.clone().sub(shape.neck).multiplyScalar(HEAD).add(shape.neck), Math.min(1, head));
      const side = Math.abs(v.x) - shape.shoulder; if (side > 0 && v.y > shape.hips && head < .5) v.x = Math.sign(v.x) * (shape.shoulder + side * ARMS);
      if (v.y > shape.hips && Math.abs(v.x) < shape.shoulder && head < .5) v.x *= .8; // slimmer chest and waist
      if (head < .5) v.z *= .85;
      v.y = v.y < shape.ankle ? v.y : v.y < shape.hips ? shape.ankle + (v.y - shape.ankle) * LEGS : v.y + shape.lift;
      v.toArray(pos, i * 3);
      v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
      c.toArray(col, i * 3);
      for (let k = 0; k < 4; k++) { const bone = mesh.skeleton.bones[src.attributes.skinIndex.getComponent(i, k)]; si[i * 4 + k] = index.get(bone.name) ?? 0; sw[i * 4 + k] = src.attributes.skinWeight.getComponent(i, k); }
    }
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    out.setIndex(src.index ? Array.from(src.index.array) : [...Array(n).keys()]); pieces.push(out);
  };
  kit.body.scene.updateMatrixWorld(true);
  kit.body.scene.traverse((o) => { if (o.isSkinnedMesh && !hidden.has(o.name) && !hidden.has(o.parent.name)) add(o); });
  for (const id of Object.values(look.parts)) if (id) kit.parts[id].scene.traverse((o) => { if (o.isSkinnedMesh) add(o); });
  const merged = mergeGeometries(pieces); merged.computeBoundingBox(); return merged;
}

// Same shape as the other character models: { group, mixer, actions, play, update, current }.
export function makePerson(look, height = 1.8) {
  if (!kit) return null;
  const root = SkeletonUtils.clone(kit.body.scene); const old = []; root.traverse((o) => { if (o.isSkinnedMesh) old.push(o); });
  const master = old[0].skeleton; const key = JSON.stringify(look);
  if (!cache.has(key)) cache.set(key, bake(look, master));
  const mesh = new THREE.SkinnedMesh(cache.get(key), material); mesh.castShadow = true; mesh.frustumCulled = false;
  old.forEach((o) => o.removeFromParent()); root.add(mesh);
  for (const b of master.bones) { if (b.name === 'hips') b.position.y += shape.lift; else if (LOWER_LEG.test(b.name)) b.position.multiplyScalar(LEGS); else if (LOWER_ARM.test(b.name)) b.position.multiplyScalar(ARMS); }
  root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(master.bones), new THREE.Matrix4()); // bone inverses from the new pose
  const holder = new THREE.Group(); root.scale.setScalar(height / cache.get(key).boundingBox.max.y); holder.add(root);

  const mixer = new THREE.AnimationMixer(root); const actions = {};
  for (const [name, clip] of Object.entries({ Idle: 'Idle_A', Walking: 'Walking_A', Running: 'Running_A', Jump: 'Jump_Idle', Wave: 'Waving', ThumbsUp: 'Cheering', Die: 'Death_A', Aim: 'Ranged_1H_Aiming', Aim2: 'Ranged_2H_Aiming', Punch: 'Melee_Unarmed_Attack_Punch_A', Swing: 'Melee_1H_Attack_Chop', Sit: 'Sit_Chair_Idle' })) if (kit.clips[clip]) actions[name] = mixer.clipAction(kit.clips[clip]);
  let cur = null;
  const api = {
    group: holder, mixer, actions, kind: 'person',
    play(name, fade = .25, once = false) {
      const a = actions[name]; if (!a || (cur === name && !once)) return; const prev = cur === name ? null : actions[cur];
      a.reset(); a.enabled = true; if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat);
      a.fadeIn(fade).play(); if (prev) prev.fadeOut(fade); cur = name;
    },
    update(dt) { mixer.update(dt); },
    get current() { return cur; },
  };
  api.play('Idle'); return api;
}
