// Everything you see in the town that is a 3D model rather than blocks: KayKit buildings, roads and cars, trees, palms,
// portals, fountain and neon. gen.js decides where things go and puts invisible collision blocks under them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GY, W, D, SEA, SAND, BOUNDS } from './world.js';
import { renderBuildings } from './buildings.js';
import { makePerson } from './people.js';
import { LANDMARKS, ModelKit } from './landmarks.js';

const MODELS = ['road_straight', 'road_straight_crossing', 'road_junction', 'road_tsplit', 'road_corner',
  'car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi', 'car_police', 'streetlight', 'bench', 'bush',
  'diner/table_round_A_decorated', 'diner/table_round_B', 'diner/chair_A', 'diner/chair_stool', 'diner/food_burger', 'diner/kitchencounter_straight_A', 'diner/menu', 'diner/ketchup', 'diner/mustard', 'diner/crate_buns', 'diner/crate_tomatoes'];
export const CAR_KINDS = ['sedan', 'hatchback', 'stationwagon', 'taxi', 'police'];
const lib = {};

export async function loadScenery() {
  const loader = new GLTFLoader();
  await Promise.all(MODELS.map(async (n) => {
    try { const g = await loader.loadAsync(`/models/${n.includes('/') ? n : 'city/' + n}.gltf`); g.scene.updateMatrixWorld(true); lib[n] = g.scene; }
    catch (e) { console.warn('City model failed to load: ' + n, e); }
  }));
  for (const k of CAR_KINDS) if (lib['car_' + k]) glaze(lib['car_' + k]);
}

// The car bodies are one painted mesh. Window triangles all use the same two swatches of the colour atlas, so split
// those into see-through glass, which lets you see who is driving.
const WINDOW = ['112,112,96', '96,96,80'];
function glaze(root) {
  const bodies = []; root.traverse((o) => { if (o.isMesh && !/_wheel_/.test(o.name) && o.material.map) bodies.push(o); });
  for (const body of bodies) {
    const image = body.material.map.image, cv = document.createElement('canvas'); cv.width = image.width; cv.height = image.height;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0); const data = c.getImageData(0, 0, cv.width, cv.height).data;
    const geo = body.geometry, uv = geo.attributes.uv, index = geo.index.array, solid = [], glass = [];
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]]; const u = (uv.getX(tri[0]) + uv.getX(tri[1]) + uv.getX(tri[2])) / 3, v = (uv.getY(tri[0]) + uv.getY(tri[1]) + uv.getY(tri[2])) / 3;
      const p = (Math.floor(v * cv.height) * cv.width + Math.floor(u * cv.width)) * 4; const key = [data[p], data[p + 1], data[p + 2]].map((n) => (n >> 4) << 4).join(',');
      (WINDOW.includes(key) ? glass : solid).push(...tri);
    }
    if (!glass.length) continue;
    const pane = geo.clone(); pane.setIndex(glass); geo.setIndex(solid);
    body.material = body.material.clone(); body.material.side = THREE.DoubleSide;
    body.add(new THREE.Mesh(pane, new THREE.MeshLambertMaterial({ color: 0xbfe6f5, transparent: true, opacity: .28, depthWrite: false })));
  }
}

// A person in the driver's seat (left-hand side, front).
function seatDriver(group, look) {
  const person = makePerson(look, 1.5); if (!person) return null;
  person.play('Sit', 0); person.update(.5); group.add(person.group);
  person.group.updateMatrixWorld(true); const head = new THREE.Vector3(); person.group.getObjectByName('Bip01_Head').getWorldPosition(head); group.worldToLocal(head);
  person.group.position.set(.34 - head.x, .86 - head.y, -.05 - head.z); return person.group;
}

export function makeCar(kind) {
  const src = lib['car_' + kind] || lib.car_sedan; const group = new THREE.Group(), wheels = [];
  if (src) {
    const root = SkeletonUtils.clone(src); root.scale.setScalar(4); root.position.y = .24; group.add(root);
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; if (/_wheel_/.test(o.name)) wheels.push(o); });
  }
  let shown = null, driver = null;
  // show whoever is at the wheel; null empties the seat
  const seat = (look) => { if (look === shown) return; shown = look; if (driver) driver.removeFromParent(); driver = look ? seatDriver(group, look) : null; };
  return { group, wheels, spin: 3.5, seat };
}

const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
function painted(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry; const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const ball = (r, x, y, z, color) => painted(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), color);
function treeGeometry() {
  return mergeGeometries([painted(new THREE.CylinderGeometry(.2, .34, 3.2, 8).translate(0, 1.6, 0), 0x6b4a2e),
    ball(1.7, 0, 4.1, 0, 0x3f9a3a), ball(1.2, 1.1, 3.6, .4, 0x4cad42), ball(1.15, -.9, 3.7, -.6, 0x37862f), ball(1.1, .1, 5.2, -.1, 0x55b84a)]);
}
function palmGeometry() {
  const parts = []; let x = 0;
  for (let i = 0; i < 7; i++) { const lean = i * i * .012; parts.push(painted(new THREE.CylinderGeometry(.2 - i * .012, .25 - i * .012, .95, 8).translate(x + lean / 2, .45 + i * .9, 0), i % 2 ? 0x8a6a46 : 0x7a5c3c)); x += lean; }
  for (let k = 0; k < 8; k++) {
    const frond = new THREE.PlaneGeometry(3.4, .9, 6, 1).translate(1.7, 0, 0).rotateX(-Math.PI / 2); const p = frond.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) / 3.4; p.setY(i, Math.sin(t * Math.PI) * .7 - t * t * 1.3); p.setZ(i, p.getZ(i) * (1 - t * .85)); }
    frond.computeVertexNormals(); parts.push(painted(frond.rotateY(k * Math.PI / 4).translate(x, 6.4, 0), k % 2 ? 0x2f9a48 : 0x43b457));
  }
  return mergeGeometries(parts);
}

// Towers beyond the wall, so the city seems to carry on to the horizon. One instanced mesh with painted windows.
function skyline(group) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const c = cv.getContext('2d'); const glow = cv.cloneNode(); const e = glow.getContext('2d');
  c.fillStyle = '#545b70'; c.fillRect(0, 0, 64, 128); e.fillStyle = '#000'; e.fillRect(0, 0, 64, 128);
  let k = 5; for (let y = 6; y < 122; y += 10) for (let x = 5; x < 58; x += 11) { const on = (k = (k * 37 + 11) % 101) < 35; c.fillStyle = on ? '#e8c580' : '#273247'; c.fillRect(x, y, 7, 6); if (on) { e.fillStyle = '#ffd68a'; e.fillRect(x, y, 7, 6); } }
  const tex = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const material = new THREE.MeshLambertMaterial({ map: tex(cv), emissiveMap: tex(glow), emissive: 0xffffff });
  const spots = []; let n = 3; const rnd = () => (n = (n * 73 + 29) % 997) / 997;
  for (let ring = 0; ring < 2; ring++) {
    const off = 14 + ring * 26;
    for (let x = SAND + 10; x < BOUNDS.x1 + off; x += 22) spots.push([x, BOUNDS.z0 - off], [x, BOUNDS.z1 + off]);
    for (let z = BOUNDS.z0; z <= BOUNDS.z1; z += 22) spots.push([BOUNDS.x1 + off, z]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), material, spots.length); const o = new THREE.Object3D();
  spots.forEach(([x, z], i) => { o.position.set(x + rnd() * 4, GY + .9, z + rnd() * 4); o.scale.set(12 + rnd() * 6, 12 + rnd() * 26, 12 + rnd() * 6); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  group.add(mesh); return material;
}

// A pair of glazed doors in every doorway. They swing inwards when you walk up; the doorway itself is never blocked.
function doorLeaf() {
  const part = (w, h, d, x, y, z, color) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  const wood = 0x5a3522, glass = 0x35566e, brass = 0xe0b04a;
  return mergeGeometries([
    part(.12, 2.96, .12, .06, 1.48, 0, wood), part(.12, 2.96, .12, .92, 1.48, 0, wood), part(.74, .18, .12, .49, 2.87, 0, wood), part(.74, .14, .12, .49, 1.12, 0, wood),
    part(.74, 1.05, .09, .49, .525, 0, wood), part(.74, 1.59, .05, .49, 1.985, 0, glass), part(.06, .3, .22, .84, 1.3, 0, brass),
  ]);
}
class Doors {
  constructor(structures, group) {
    this.list = []; for (const s of structures) for (const side of [0, 1]) this.list.push({ x: s.door0 + side * 2, z: s.fz + .5 + s.front * .35, cx: s.door0 + 1, side, front: s.front, open: 0 });
    this.mesh = new THREE.InstancedMesh(doorLeaf(), new THREE.MeshLambertMaterial({ vertexColors: true }), this.list.length); this.mesh.frustumCulled = false; group.add(this.mesh);
    this.dummy = new THREE.Object3D(); this.moving = new Set(); this.list.forEach((d, i) => this.pose(d, i));
  }
  pose(d, i) {
    const o = this.dummy; o.position.set(d.x, GY + 1, d.z); o.rotation.y = d.side ? Math.PI - d.front * d.open * 1.6 : d.front * d.open * 1.6; o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(at) {
    if (!at) return;
    this.list.forEach((d, i) => { const near = Math.abs(at.x - d.cx) < 3 && Math.abs(at.z - d.z) < 3.4; if (near || d.open > 0) this.moving.add(i); });
    for (const i of this.moving) {
      const d = this.list[i]; const near = Math.abs(at.x - d.cx) < 3 && Math.abs(at.z - d.z) < 3.4;
      d.open = near ? Math.min(1, d.open + .08) : Math.max(0, d.open - .05); this.pose(d, i); if (!near && !d.open) this.moving.delete(i);
    }
  }
}

export class Scenery {
  constructor(g) {
    this.group = new THREE.Group(); g.scene.add(this.group); const meta = g.meta; const dummy = new THREE.Object3D();
    const place = (o, m) => { dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(0, o.ry || 0, 0); dummy.scale.set(o.s, o.sy ?? o.s, o.s); dummy.updateMatrix(); return dummy.matrix.clone().multiply(m); };
    // models, one instanced mesh per kind and sector, so distant streets can be skipped
    const byName = {}; for (const o of meta.kit) (byName[o.m + '|' + Math.floor(o.x / 96) + '|' + Math.floor(o.z / 96)] ||= []).push(o);
    this.sectors = [];
    const lampAt = new Map(meta.city.lamps.map((l) => [l.x + ',' + l.z, l]));
    for (const [key, list] of Object.entries(byName)) {
      const [name, sx, sz] = key.split('|'); if (!lib[name]) continue; const own = new THREE.Group(); this.group.add(own); this.sectors.push({ group: own, x: (+sx + .5) * 96, z: (+sz + .5) * 96 });
      lib[name].traverse((mesh) => {
        if (!mesh.isMesh) return; const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
        list.forEach((o, i) => im.setMatrixAt(i, place(o, mesh.matrixWorld)));
        if (name === 'streetlight') list.forEach((o, i) => { const lamp = lampAt.get(o.x + ',' + o.z); if (lamp) (lamp.parts ||= []).push([im, i]); });
        im.castShadow = !name.startsWith('road') && !name.startsWith('diner'); im.receiveShadow = true; own.add(im);
      });
    }
    // trees and palms
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    for (const palm of [false, true]) {
      const list = meta.trees.filter((t) => !!t.palm === palm); if (!list.length) continue;
      const im = new THREE.InstancedMesh(palm ? palmGeometry() : treeGeometry(), mat, list.length); im.castShadow = true; this.group.add(im);
      list.forEach((t, i) => im.setMatrixAt(i, place({ x: t.x + .5, y: GY + 1, z: t.z + .5, ry: t.ry, s: t.s }, new THREE.Matrix4())));
    }
    for (const f of meta.fountains) {
      const grp = new THREE.Group(); grp.position.set(f.x, GY + 1, f.z); const stone = lambert(0xe8e2d6), water = lambert(0x4fc3e8, { transparent: true, opacity: .85 });
      const add = (geo, m, y) => { const mesh = new THREE.Mesh(geo, m); mesh.position.y = y; mesh.castShadow = true; grp.add(mesh); };
      add(new THREE.CylinderGeometry(2.4, 2.6, .9, 24, 1, true), lambert(0xe8e2d6, { side: THREE.DoubleSide }), .45); add(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2), water, .7);
      add(new THREE.CylinderGeometry(.25, .4, 2.6, 12), stone, 1.3); add(new THREE.CylinderGeometry(1, .3, .35, 16), stone, 2.6); add(new THREE.SphereGeometry(.3, 12, 8), water, 3); this.group.add(grp);
    }
    const landmarkKit = new ModelKit();
    for (const l of LANDMARKS) {
      const raw = new THREE.Group(); l.build(landmarkKit, raw); const model = landmarkKit.batch(raw, l.id); // one mesh per colour
      model.position.set(l.x + .5, GY + 1, l.z + .5); model.rotation.y = l.ry; model.scale.setScalar(l.scale); this.group.add(model);
    }
    // sea and open country carry on past the edges of the map, so there is never a void to look into
    const sheet = (x0, z0, x1, z1, y, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), lambert(color)); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); this.group.add(m); };
    sheet(-400, -400, 0, D + 400, SEA + .85, 0x2a6f9e); sheet(W, -400, W + 400, D + 400, GY + 1, 0x4a4d56);
    for (const [z0, z1] of [[-400, 0], [D, D + 400]]) { sheet(0, z0, 56, z1, SEA + .85, 0x2a6f9e); sheet(56, z0, W, z1, GY + .9, 0x4a4d56); }
    this.backdrop = skyline(this.group);
    // walk-in buildings, their neon and the lamp bulbs
    this.doors = new Doors(meta.structures, this.group);
    const built = renderBuildings(meta.structures, meta.boxes, this.group); this.neon = built.tubes; this.window = built.window; this.sectors.push(...built.sectors);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), meta.city.lamps.length);
    meta.city.lamps.forEach((l, i) => { dummy.position.set(l.x - Math.cos(l.ry) * .85, GY + 4.55, l.z + Math.sin(l.ry) * .85); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); });
    meta.city.lamps.forEach((l, i) => (l.parts ||= []).push([bulbs, i]));
    this.bulbs = bulbs.material; this.group.add(bulbs);
  }

  update(daylight, at, range) {
    this.doors.update(at);
    if (at) for (const s of this.sectors) s.group.visible = Math.hypot(s.x - at.x, s.z - at.z) < range + 52;
    this.window.color.setScalar(1.05 - daylight * .55); this.backdrop.emissiveIntensity = 1 - daylight * .85;
    for (const n of this.neon) n.m.color.copy(n.base).multiplyScalar(1.25 - daylight * .45);
    this.bulbs.color.setRGB(1, .93, .65).multiplyScalar(1.2 - daylight * .7);
  }
}
