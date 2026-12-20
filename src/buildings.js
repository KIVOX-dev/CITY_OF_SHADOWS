// Walk-in buildings. plan() reserves the walls as invisible solid blocks (and furnishes the inside); render() draws them.
// The ground floor is a real room with a doorway; the floors above are facade only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B } from './blocks.js';
import { GY } from './world.js';

// each district has its own walls: glass-dark towers downtown, brick in Eastside, pale villas in West Hills
const WALLS = {
  central: [0x4a5468, 0x3b4658, 0x56607a, 0x5d5a66], east: [0x9a5a44, 0x7e5142, 0xa8785a, 0x6f5a52], neon: [0x5a4a78, 0x2f6a78, 0x7a3f66, 0x39527a],
  port: [0x6a6e70, 0x7a6a52, 0x56646a, 0x84583f], hills: [0xd9d2c4, 0xc9c0b0, 0xbfc6c8, 0xd6c6a8],
};
const TRIM = 0xcfc8bc, ROOF = 0x3a363c;
const SECTOR = 96; // meshes are built per sector, so what is out of sight is not drawn
const AWNING = [0xe0446a, 0x1f9fb0, 0xf08a2a, 0x7a52c0];
const NEON = [0xff3fa4, 0x2ee6e6, 0xb46bff, 0xffb13b];

// o: { x0, z0, w, d, height, front: -1 (faces north) | 1 (faces south), type: 'shop'|'house'|'diner'|'office', n }
export function planBuilding(world, meta, o) {
  const { x0, z0, w, d, height, front, type } = o; const y = GY + 1; const x1 = x0 + w - 1, z1 = z0 + d - 1;
  const fz = front > 0 ? z1 : z0, door0 = x0 + (w >> 1) - 1;
  // walls, ceiling and the solid upper floors
  world.fill(x0, y, z0, x1, y + 3, z1, B.BARRIER); world.fill(x0 + 1, y, z0 + 1, x1 - 1, y + 3, z1 - 1, B.AIR);
  world.fill(x0, y + 4, z0, x1, GY + Math.max(5, height), z1, B.BARRIER);
  world.fill(door0, y, fz, door0 + 1, y + 2, fz, B.AIR);
  world.fill(x0 + 1, GY, z0 + 1, x1 - 1, GY, z1 - 1, type === 'house' ? B.PLANKS : B.CONC_TAN);
  world.set(door0, GY, fz, B.CONC_TAN, false); world.set(door0 + 1, GY, fz, B.CONC_TAN, false);
  const palette = WALLS[o.where] || WALLS.east; const color = palette[o.n % palette.length];
  meta.structures.push({ ...o, color, awning: AWNING[o.n % AWNING.length], neon: NEON[o.n % NEON.length], door0, fz });

  // furniture: rows are counted from the front wall towards the back
  const row = (i) => fz - front * (1 + i), back = d - 3, cx = x0 + w / 2;
  const solid = (a, i, b = a) => world.fill(a, y, row(i), b, y, row(i), B.BARRIER);
  const kit = (m, x, i, up = 0, s = 1, ry = 0, dz = 0) => meta.kit.push({ m: 'diner/' + m, x, y: y + up, z: row(i) + .5 + dz, ry, s });
  const box = (bx, by, bz, bw, bh, bd, c) => meta.boxes.push({ x: bx, y: y + by, z: bz, w: bw, h: bh, d: bd, c });
  const facing = front > 0 ? 0 : Math.PI; let keeper = null, bed = null;
  if (type === 'shop') {
    const a = x0 + 3, b = x1 - 3; solid(a, back - 1, b);
    for (let x = a; x < b; x += 2) kit('kitchencounter_straight_A', x + 1, back - 1, 0, 1, facing);
    kit('menu', a + .7, back - 1, 1, .6, facing); kit('food_burger', cx + 1.2, back - 1, 1, .5); kit('ketchup', cx - 1.2, back - 1, 1, .45); kit('mustard', cx - 1.6, back - 1, 1, .45);
    for (const x of [x0 + 1, x1 - 1]) { solid(x, back); solid(x, back - 1); kit('crate_buns', x + .5, back, 0, .5); kit('crate_tomatoes', x + .5, back - 1, 0, .5); }
    keeper = { x: cx, z: row(back) + .5 };
  } else if (type === 'diner') {
    for (const x of [x0 + 2, x0 + 4, x1 - 4, x1 - 2]) {
      solid(x, back - 1); kit('table_round_B', x + .5, back - 1, 0, .65); kit('food_burger', x + .3, back - 1, .65, .4); kit('ketchup', x + .75, back - 1, .65, .4);
      kit('chair_A', x + .5, back - 1, 0, .75, 0, -front * -.95); kit('chair_A', x + .5, back - 1, 0, .75, Math.PI, front * -.95);
    }
  } else if (type === 'house') {
    const bx = x0 + 1; solid(bx, back, bx + 1); const bz = row(back) + .5;
    box(bx + 1, .25, bz, 2, .5, .95, 0x8a5a3a); box(bx + 1.1, .58, bz, 1.75, .18, .9, 0xd8486a); box(bx + .35, .68, bz, .45, .16, .7, 0xffffff);
    bed = { x: bx + 1, z: bz };
    solid(x1 - 2, back); kit('table_round_B', x1 - 1.5, back, 0, .65); kit('food_burger', x1 - 1.5, back, .65, .45); kit('chair_A', x1 - 2.6, back, 0, .75, Math.PI / 2);
    box(cx, .02, row(1) + .5, 3.4, .04, 1.8, 0x4a78b0);
  } else {
    solid(x0 + 4, back - 1, x1 - 4);
    box(cx, .5, row(back - 1) + .5, w - 8, 1, .9, 0x6a4a3a); box(cx, 1.03, row(back - 1) + .5, w - 7.7, .08, 1.1, 0xe8d8c0);
    box(cx - 1, 1.35, row(back - 1) + .5, .7, .5, .08, 0x20242c); keeper = { x: cx, z: row(back) + .5 };
    for (const x of [x0 + 1, x1 - 1]) { solid(x, 0); kit('chair_A', x + .5, 0, 0, .85, x < cx ? Math.PI / 2 : -Math.PI / 2); }
  }
  return { door: { x: door0 + .5, z: fz + front }, keeper, bed, facing, h: Math.max(5, height) };
}

// ---------------------------------------------------------------- drawing
export function renderBuildings(structures, boxes, group) {
  const neon = new Map(), sectors = new Map(); const col = new THREE.Color();
  const sector = (x, z) => { const key = Math.floor(x / SECTOR) + ',' + Math.floor(z / SECTOR); if (!sectors.has(key)) sectors.set(key, { x: (Math.floor(x / SECTOR) + .5) * SECTOR, z: (Math.floor(z / SECTOR) + .5) * SECTOR, walls: [], glass: [], inside: [], lit: [] }); return sectors.get(key); };
  const piece = (list, x, y, z, w, h, d, c) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
  };
  const Y = GY + 1;
  for (const s of structures) {
    const { x0, z0, w, d, front, door0, fz, color } = s; const { walls, glass, inside, lit } = sector(x0, z0); let k = s.n * 7; const x1 = x0 + w, z1 = z0 + d; const height = Math.max(5, s.height); const zf = fz + .5 + front * .5; // outer face of the front wall
    const mx = x0 + w / 2, mz = z0 + d / 2; const backZ = front > 0 ? z0 : z1 - 1;
    // ground floor: back and side walls, then the front with display windows and the doorway
    piece(walls, mx, Y + 2, backZ + .5, w, 4, 1, color);
    for (const x of [x0, x1 - 1]) piece(walls, x + .5, Y + 2, mz, .99, 3.99, d - 2, color);
    for (const x of [x0, door0 - 1, door0 + 2, x1 - 1]) piece(walls, x + .5, Y + 2, fz + .5, 1, 4, 1, TRIM);
    for (const [a, b] of [[x0 + 1, door0 - 1], [door0 + 3, x1 - 1]]) {
      if (b <= a) continue; const cx = (a + b) / 2, len = b - a;
      piece(walls, cx, Y + .35, fz + .5, len, .7, .7, color); piece(glass, cx, Y + 1.85, fz + .5, len, 2.3, .08, 0x9fe0f5); piece(walls, cx, Y + 3.5, fz + .5, len, 1, 1, color);
      for (let x = a; x <= b; x += 2) piece(walls, x, Y + 1.85, fz + .5, .1, 2.3, .16, TRIM);
    }
    piece(walls, door0 + 1, Y + 3.5, fz + .5, 2, 1, 1, color);
    // inside walls are lit, so rooms are not gloomy
    piece(inside, mx, Y + 2, backZ + .5 + front * .52, w - 2, 4, .04, TRIM); piece(inside, mx, Y + 3.98, mz, w - 2, .06, d - 2, 0xf2ece0);
    for (const x of [x0 + 1.02, x1 - 1.02]) piece(inside, x, Y + 2, mz, .04, 4, d - 2, TRIM);
    for (let x = x0 + 3; x < x1 - 2; x += 4) piece(inside, x, Y + 3.9, mz, .9, .08, .5, 0xfff6c8);
    // upper floors
    const top = Y + height; piece(walls, mx, (Y + 4 + top) / 2, mz, w, top - Y - 4, d, color);
    piece(walls, mx, Y + 4.15, mz, w + .3, .3, d + .3, TRIM); piece(walls, mx, top + .2, mz, w + .4, .4, d + .4, TRIM); piece(walls, mx, top + .45, mz, w - .6, .1, d - .6, ROOF);
    for (let y = Y + 5.6; y < top - .8; y += 3) {
      for (let x = x0 + 1.6; x < x1 - 1; x += 2.6) for (const z of [z0, z1]) { piece(walls, x, y, z, 1.5, 1.9, .12, TRIM); const on = (k = (k * 37 + 11) % 101) < 42; piece(on ? lit : glass, x, y, z + (z === z0 ? -.07 : .07), 1.2, 1.6, .04, on ? (k % 3 ? 0xffd68a : 0x9fd8ff) : 0x2e4a6a); }
      for (let z = z0 + 1.6; z < z1 - 1; z += 2.6) for (const x of [x0, x1]) { piece(walls, x, y, z, .12, 1.9, 1.5, TRIM); const on = (k = (k * 37 + 11) % 101) < 34; piece(on ? lit : glass, x + (x === x0 ? -.07 : .07), y, z, .04, 1.6, 1.2, on ? 0xffd68a : 0x2e4a6a); }
    }
    // awning and neon sign line
    if (s.type === 'shop' || s.type === 'diner') for (let x = x0 + .5, i = 0; x < x1; x += 1, i++) piece(walls, x, Y + 3.55, zf + front * .5, 1, .12, 1, i % 2 ? TRIM : s.awning);
    if (!neon.has(s.neon)) neon.set(s.neon, []); const tube = neon.get(s.neon); tube.push(new THREE.BoxGeometry(w - 1, .14, .14).translate(mx, top - .4, zf + front * .12));
  }
  for (const b of boxes) piece(sector(b.x, b.z).walls, b.x, b.y, b.z, b.w, b.h, b.d, b.c);

  const solid = new THREE.MeshLambertMaterial({ vertexColors: true }), indoor = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x55504a });
  const pane = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .45, depthWrite: false }), window = new THREE.MeshBasicMaterial({ vertexColors: true });
  const parts = [];
  for (const s of sectors.values()) {
    const own = new THREE.Group(); group.add(own); parts.push({ group: own, x: s.x, z: s.z });
    for (const [list, material, shadow] of [[s.walls, solid, true], [s.inside, indoor, false], [s.glass, pane, false], [s.lit, window, false]]) {
      if (!list.length) continue; const m = new THREE.Mesh(mergeGeometries(list), material); m.castShadow = shadow; m.receiveShadow = true; own.add(m);
    }
  }
  const tubes = [];
  for (const [color, list] of neon) { const m = new THREE.MeshBasicMaterial({ color }); group.add(new THREE.Mesh(mergeGeometries(list), m)); tubes.push({ m, base: new THREE.Color(color) }); }
  return { tubes, sectors: parts, window };
}
