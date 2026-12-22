// Realistic people: Microsoft Rocketbox avatars (MIT, public/models/rocketbox, see CREDITS.txt). Every avatar is rigged to the
// same 3ds Max "Bip01" skeleton, so one set of clips drives them all. Rocketbox has no fighting or dying clips, so those poses
// are layered on top of the idle clip in code (see POSES).
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = '/models/rocketbox';
const ids = (pre, n) => Array.from({ length: n }, (_, i) => `${pre}_${String(i + 1).padStart(2, '0')}`);
export const POLICE = [...ids('Police_Male', 7), 'Police_Female_01'];
const CIVILIANS = [...ids('Male_Adult', 21), ...ids('Female_Adult', 17), ...ids('Business_Male', 4), ...ids('Business_Female', 2)];
const female = (name) => name.includes('Female');
// clips per sex; the game asks for these names
const CLIPS = { Idle: 'idle', Walking: 'walk', Running: 'run', Wave: 'wave', ThumbsUp: 'dance', Sit: 'sit' };
const pick = (a) => a[(Math.random() * a.length) | 0];

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const manager = new THREE.LoadingManager();
// the FBX files point at .tga textures on the artist's disk; skip those, the converted maps are applied below
manager.setURLModifier((url) => (/\.fbx$/i.test(url) ? url : BLANK));
manager.addHandler(/\.tga$/i, { load: () => new THREE.Texture(), setPath() { return this; }, setCrossOrigin() { return this; } });
const fbx = new FBXLoader(manager);
const textures = new THREE.TextureLoader();

const avatars = new Map(); // name -> { scene, rootY } once loaded
const loading = new Map(); // name -> promise
let clips = null; const ready = { civ: [], police: [] };

function tex(url, srgb) {
  const t = textures.load(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t;
}
function materialFor(name, old) {
  const dir = `${BASE}/${name}`, part = old.name.split('_').pop(); // body | head | opacity, or the avatar code when one map covers everything
  if (part === 'opacity') return new THREE.MeshStandardMaterial({ map: tex(`${dir}/opacity.png`, true), alphaTest: .45, side: THREE.DoubleSide, roughness: .9 });
  const k = part === 'body' || part === 'head' ? part + '_' : '';
  return new THREE.MeshStandardMaterial({ map: tex(`${dir}/${k}color.jpg`, true), normalMap: tex(`${dir}/${k}normal.jpg`, false), roughness: .72, metalness: 0 });
}

function loadAvatar(name) {
  if (!loading.has(name)) loading.set(name, fbx.loadAsync(`${BASE}/${name}/${name}.fbx`).then((scene) => {
    scene.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
      o.material = Array.isArray(o.material) ? o.material.map((m) => materialFor(name, m)) : materialFor(name, o.material);
    });
    avatars.set(name, { scene, rootY: scene.getObjectByName('Bip01').position.y });
    (POLICE.includes(name) ? ready.police : ready.civ).push(name);
  }).catch((e) => console.warn('Avatar failed to load', name, e)));
  return loading.get(name);
}

// Keep the bone rotations and the root's height. Drop the walk's forward drift (the game moves the body itself) and the
// per-bone offsets and scales, which belong to the actor the clip was recorded on.
function prepare(clip) {
  const tracks = [];
  for (const t of clip.tracks) {
    const [bone, prop] = t.name.split('.');
    if (bone === 'Bip01_Footsteps') continue;
    if (prop === 'quaternion') tracks.push(t);
    else if (bone === 'Bip01' && prop === 'position') { const v = t.values.slice(); for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 2] = 0; } tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times, v)); }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// A few avatars before the game starts (the player, the story cast, police and a crowd); the rest stream in afterwards.
export async function loadPeople(_loader, first = []) {
  try {
    const sets = await Promise.all(['m', 'f'].flatMap((s) => Object.values(CLIPS).map((c) => fbx.loadAsync(`${BASE}/anim/${s}_${c}.fbx`).then((o) => [`${s}_${c}`, prepare(o.animations[0])]))));
    clips = Object.fromEntries(sets);
    const start = [...new Set([...first, ...POLICE.slice(0, 3), ...[...CIVILIANS].sort(() => Math.random() - .5).slice(0, 8)])];
    await Promise.all(start.map(loadAvatar));
    (async () => { for (const n of [...CIVILIANS, ...POLICE]) await loadAvatar(n); })();
  } catch (e) { console.warn('People failed to load', e); }
  return hasPeople();
}
export const hasPeople = () => !!clips && ready.civ.length > 0;

// A look is just an avatar name. Pass 'police' for an officer; anything else (an old shirt tint) means a random civilian.
export function randomLook(kind) { return kind === 'police' ? pick(ready.police.length ? ready.police : ready.civ) : pick(ready.civ); }

// ---------------------------------------------------------------- poses Rocketbox has no clips for
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _w = new THREE.Quaternion(), ID = new THREE.Quaternion();
// turn `bone` so the line to `child` points along world `dir`, by weight w
function point(bone, child, dir, w) {
  bone.getWorldPosition(_v); child.getWorldPosition(_c); _c.sub(_v).normalize();
  _q.setFromUnitVectors(_c, _v.copy(dir).normalize()); _q.slerpQuaternions(ID, _q, w);
  bone.getWorldQuaternion(_w); _w.premultiply(_q); bone.parent.getWorldQuaternion(_p).invert(); bone.quaternion.copy(_p.multiply(_w)); bone.updateMatrixWorld(true);
}
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
function arm(r, side, dir, w, bend = dir) { point(r[side + 'Upper'], r[side + 'Fore'], dir, w); point(r[side + 'Fore'], r[side + 'Hand'], bend, w); }
// r: the rig's bones and the body's frame in world space (f forward, u up, s to the character's right)
const POSES = {
  Aim(r, t, w) { arm(r, 'R', _a.copy(r.f).addScaledVector(r.s, -.2), w); },
  Aim2(r, t, w) { arm(r, 'R', _a.copy(r.f).addScaledVector(r.s, -.15), w); arm(r, 'L', _b.copy(r.f).addScaledVector(r.s, .9).addScaledVector(r.u, -.25), w, _d.copy(r.f).addScaledVector(r.s, .8)); },
  Punch(r, t, w) { const k = Math.sin(Math.PI * Math.min(1, t / .42)); arm(r, 'R', _a.copy(r.f).addScaledVector(r.u, .12).addScaledVector(r.s, -.15), w * k); },
  Swing(r, t, w) {
    const a = THREE.MathUtils.lerp(1.3, -.5, ease(t / .45)), k = w * (t < .6 ? 1 : Math.max(0, 1 - (t - .6) / .2));
    _a.copy(r.f).multiplyScalar(Math.cos(a)).addScaledVector(r.u, Math.sin(a)); arm(r, 'R', _a, k); arm(r, 'L', _a, k, _b.copy(_a).addScaledVector(r.s, .3));
  },
  Die(r, t, w) {
    const k = ease(t / .55); r.pivot.rotation.x = -Math.PI / 2 * k; r.pivot.position.y = .14 * k;
    arm(r, 'R', _a.copy(r.s).addScaledVector(r.u, .3), w * k); arm(r, 'L', _b.copy(r.s).negate().addScaledVector(r.u, .3), w * k);
  },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const BASES = { Aim: 'Idle', Aim2: 'Idle', Punch: 'Idle', Swing: 'Idle', Die: 'Idle', Jump: 'Running' };

// Same shape as before: { group, mixer, actions, play, update, current }.
export function makePerson(look, height = 1.8) {
  const name = avatars.has(look) ? look : randomLook(); const av = avatars.get(name); if (!av || !clips) return null;
  const root = SkeletonUtils.clone(av.scene); const pivot = new THREE.Group(); pivot.add(root); root.scale.setScalar(.01 * height / 1.8);
  const holder = new THREE.Group(); holder.add(pivot);
  const bone = (n) => root.getObjectByName('Bip01_' + n);
  const rig = { pivot, RUpper: bone('R_UpperArm'), RFore: bone('R_Forearm'), RHand: bone('R_Hand'), LUpper: bone('L_UpperArm'), LFore: bone('L_Forearm'), LHand: bone('L_Hand'), f: new THREE.Vector3(), u: new THREE.Vector3(0, 1, 0), s: new THREE.Vector3() };
  // the clips were recorded on a different body: scale the root's height to this one so feet stay on the ground
  const sex = female(name) ? 'f' : 'm', mixer = new THREE.AnimationMixer(root), actions = {};
  const fit = (clip) => { const ratio = av.rootY / clips[sex + '_idle'].tracks.find((t) => t.name === 'Bip01.position').values[1];
    return new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.map((t) => (t.name === 'Bip01.position' ? new THREE.VectorKeyframeTrack(t.name, t.times, t.values.map((v, i) => (i % 3 === 1 ? v * ratio : v))) : t))); };
  for (const [game, c] of Object.entries(CLIPS)) actions[game] = mixer.clipAction(fit(clips[`${sex}_${c}`]));
  for (const [game, base] of Object.entries(BASES)) actions[game] = mixer.clipAction(fit(clips[`${sex}_${CLIPS[base]}`]).clone());
  actions.Jump.timeScale = .4;

  // weapons hang here: on the right palm, at world scale whatever the rig's centimetres
  const slot = new THREE.Object3D(); slot.name = 'handslotr'; rig.RHand.add(slot); slot.position.set(9, 1, 3);
  holder.updateMatrixWorld(true); slot.scale.setScalar(1 / slot.getWorldScale(_v).x);

  let cur = null, pose = null, poseT = 0, leaving = null, leaveT = 0;
  const api = {
    group: holder, mixer, actions, kind: 'person', avatar: name,
    play(next, fade = .25, once = false) {
      const a = actions[next]; if (!a || (cur === next && !once)) return; const prev = cur === next ? null : actions[cur];
      a.reset(); a.enabled = true; if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat);
      a.fadeIn(fade).play(); if (prev) prev.fadeOut(fade);
      if (pose && pose !== next) { leaving = pose; leaveT = poseT; } pose = POSES[next] ? next : null; poseT = 0;
      if (next === 'Die') a.timeScale = 0; else { pivot.rotation.x = 0; pivot.position.y = 0; }
      cur = next;
    },
    update(dt) {
      mixer.update(dt); if (!pose && !leaving) return;
      holder.updateMatrixWorld(true); holder.getWorldQuaternion(_w);
      rig.f.set(0, 0, 1).applyQuaternion(_w); rig.s.set(-1, 0, 0).applyQuaternion(_w);
      if (leaving) { leaveT += dt; const w = 1 - Math.min(1, leaveT / .15); if (w <= 0 || leaving === 'Die') leaving = null; else POSES[leaving](rig, leaveT, w); }
      if (pose) { poseT += dt; POSES[pose](rig, poseT, Math.min(1, poseT / .1 + (pose === 'Die' ? 1 : 0))); }
    },
    get current() { return cur; },
  };
  api.play('Idle'); mixer.update(Math.random() * 3); return api;
}

