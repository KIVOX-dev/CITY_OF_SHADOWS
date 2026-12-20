// Walk-in buildings. plan() reserves the walls as invisible solid blocks (and furnishes the inside); render() draws them.
// The ground floor is a real room with a doorway; the floors above are facade only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B } from './blocks.js';
import { GY } from './world.js';
import { makeAds } from './billboards.js';

// each district has its own walls: glass-dark towers downtown, brick in Eastside, pale villas in West Hills
const WALLS = {
  central: [0x4a5468, 0x2f5d66, 0x8a8f9c, 0x5d4a66, 0xa89a86, 0x2e3a52, 0x6e4a44], east: [0x9a5a44, 0x7e5142, 0xb89070, 0x6f5a52, 0x8a3f38, 0x76785a],
  neon: [0x5a4a78, 0x2f6a78, 0x9a3f6e, 0x39527a, 0xc0746a, 0x3f8a80], port: [0x6a6e70, 0x7a6a52, 0x56646a, 0x84583f, 0x8a8478], hills: [0xd9d2c4, 0xc9c0b0, 0xbfc6c8, 0xd6c6a8, 0xd8b8a8],
};
// how the upper floors look, so that neighbours do not match
const STYLES = {
  central: ['curtain', 'bands', 'setback', 'grid', 'setback', 'curtain'], neon: ['balcony', 'curtain', 'bands', 'grid', 'brick'],
  east: ['brick', 'balcony', 'grid'], port: ['brick', 'bands', 'grid'], hills: ['balcony', 'bands', 'brick'],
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
    const inset = w >= 10 ? 3 : 2, a = x0 + inset, b = x1 - inset; solid(a, back - 1, b);
    for (let x = a; x < b; x += 2) kit('kitchencounter_straight_A', x + 1, back - 1, 0, 1, facing);
    kit('menu', a + .7, back - 1, 1, .6, facing); kit('food_burger', cx + 1.2, back - 1, 1, .5); kit('ketchup', cx - 1.2, back - 1, 1, .45); kit('mustard', cx - 1.6, back - 1, 1, .45);
    for (const x of [x0 + 1, x1 - 1]) { solid(x, back); solid(x, back - 1); kit('crate_buns', x + .5, back, 0, .5); kit('crate_tomatoes', x + .5, back - 1, 0, .5); }
    keeper = { x: cx, z: row(back) + .5 };
  } else if (type === 'diner') {
    for (const x of w >= 12 ? [x0 + 2, x0 + 4, x1 - 4, x1 - 2] : [x0 + 1, x1 - 1]) {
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
    const a = w >= 10 ? 4 : 2; solid(x0 + a, back - 1, x1 - a);
    box(cx, .5, row(back - 1) + .5, w - a * 2, 1, .9, 0x6a4a3a); box(cx, 1.03, row(back - 1) + .5, w - a * 2 + .3, .08, 1.1, 0xe8d8c0);
    box(cx - 1, 1.35, row(back - 1) + .5, .7, .5, .08, 0x20242c); keeper = { x: cx, z: row(back) + .5 };
    for (const x of [x0 + 1, x1 - 1]) { solid(x, 0); kit('chair_A', x + .5, 0, 0, .85, x < cx ? Math.PI / 2 : -Math.PI / 2); }
  }
  return { door: { x: door0 + .5, z: fz + front }, keeper, bed, facing, h: Math.max(5, height) };
}

// ---------------------------------------------------------------- drawing
export function renderBuildings(structures, boxes, group) {
  const neon = new Map(), sectors = new Map(); const col = new THREE.Color(); const ads = makeAds();
  const sector = (x, z) => { const key = Math.floor(x / SECTOR) + ',' + Math.floor(z / SECTOR); if (!sectors.has(key)) sectors.set(key, { x: (Math.floor(x / SECTOR) + .5) * SECTOR, z: (Math.floor(z / SECTOR) + .5) * SECTOR, walls: [], detail: [], glass: [], inside: [], lit: [], boards: [] }); return sectors.get(key); };
  const piece = (list, x, y, z, w, h, d, c) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
  };
  // one flat quad, for windows: a sixth of the triangles of a box
  const quad = (list, x, y, z, w, h, ry, c) => {
    const g = new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z); col.set(c); const a = new Float32Array(12);
    for (let i = 0; i < 4; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
  };
  const Y = GY + 1;
  // a lit advert facing `ry`, on a dark frame; (x, z) is the surface it hangs on
  const board = (sec, [u, v, uw, vh], x, y, z, w, h, ry) => {
    const nx = Math.round(Math.sin(ry)), nz = Math.round(Math.cos(ry));
    piece(sec.walls, x + nx * .14, y, z + nz * .14, nx ? .16 : w + .3, h + .3, nz ? .16 : w + .3, 0x16161c);
    const g = new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x + nx * .23, y, z + nz * .23); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * uw, v + uv.getY(i) * vh);
    sec.boards.push(g);
  };
  for (const s of structures) {
    const { x0, z0, w, d, front, door0, fz, color } = s; const sec = sector(x0, z0); const { walls, detail, glass, inside, lit } = sec; let k = s.n * 7; const x1 = x0 + w, z1 = z0 + d; const height = Math.max(5, s.height); const zf = fz + .5 + front * .5; // outer face of the front wall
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
    const top = Y + height; const list = STYLES[s.where] || STYLES.east; let style = s.type === 'house' ? 'grid' : list[(s.n + (s.n >> 3)) % list.length];
    if (style === 'setback' && (height < 20 || w < 12)) style = 'curtain';
    const chance = (p) => (k = (k * 37 + 11) % 101) < p;
    // one window on the face at z (dir 'z') or x (dir 'x'); `out` is which way the face looks
    const pane = (dir, x, y, z, out, w, h, p, warm = 0xffd68a) => {
      const on = chance(p), ry = dir === 'z' ? (out > 0 ? 0 : Math.PI) : out * Math.PI / 2;
      const at = (list2, off, ww, hh, c) => (dir === 'z' ? quad(list2, x, y, z + out * off, ww, hh, ry, c) : quad(list2, x + out * off, y, z, ww, hh, ry, c));
      at(detail, .05, w + .3, h + .3, TRIM); at(on ? lit : glass, .09, w, h, on ? warm : 0x2e4a6a);
    };
    // the four faces of a tier, as [direction, fixed coordinate, outward, from, to]
    const faces = (ax0, az0, ax1, az1) => [['z', az0, -1, ax0, ax1], ['z', az1, 1, ax0, ax1], ['x', ax0, -1, az0, az1], ['x', ax1, 1, az0, az1]];
    const put = (dir, a, y, c, out, w, h, p, warm) => (dir === 'z' ? pane(dir, a, y, c, out, w, h, p, warm) : pane(dir, c, y, a, out, w, h, p, warm));
    const tier = (ax0, az0, ax1, az1, from, to, look) => {
      piece(walls, (ax0 + ax1) / 2, (from + to) / 2, (az0 + az1) / 2, ax1 - ax0, to - from, az1 - az0, color);
      piece(walls, (ax0 + ax1) / 2, to + .2, (az0 + az1) / 2, ax1 - ax0 + .4, .4, az1 - az0 + .4, look === 'brick' ? color : TRIM);
      piece(walls, (ax0 + ax1) / 2, to + .45, (az0 + az1) / 2, ax1 - ax0 - .6, .1, az1 - az0 - .6, ROOF);
      for (const [dir, c, out, lo, hi] of faces(ax0, az0, ax1, az1)) {
        const span = hi - lo, mid = (lo + hi) / 2;
        const strip = (a, y, len, h, depth, colour) => (dir === 'z' ? piece(detail, a, y, c + out * depth / 2, len, h, depth, colour) : piece(detail, c + out * depth / 2, y, a, depth, h, len, colour));
        if (look === 'curtain') {
          for (let a = lo + 1.3; a < hi - .9; a += 1.9) { for (let y = from + 1; y < to - 1.6; y += 3) put(dir, a, y + .9, c, out, 1.25, 2.5, 30, 0x9fd8ff); strip(a + .95, (from + to) / 2, .18, to - from, .4, TRIM); }
        } else if (look === 'bands') {
          for (let y = from + 1.6; y < to - .8; y += 3) { const n = Math.max(1, Math.round((span - 1) / 3.2)), w = (span - 1) / n; for (let i = 0; i < n; i++) put(dir, lo + .5 + w * (i + .5), y, c, out, w - .14, 1.3, 40, 0xfff0c8); strip(mid, y - 1.2, span + .3, .35, .36, TRIM); }
        } else if (look === 'brick') {
          for (let y = from + 1.6; y < to - .8; y += 3) { for (let a = lo + 1.8; a < hi - 1.4; a += 3.1) { put(dir, a - .42, y, c, out, .6, 1.5, 38); put(dir, a + .42, y, c, out, .6, 1.5, 38); strip(a, y + 1, 1.9, .25, .3, 0x3a2c28); strip(a, y - .9, 1.9, .14, .34, TRIM); } }
          for (const a of [lo + .25, hi - .25]) strip(a, (from + to) / 2, .5, to - from, .3, TRIM);
        } else {
          for (let y = from + 1.6, floor = 0; y < to - .8; y += 3, floor++) for (let a = lo + 1.6, i = 0; a < hi - 1; a += 2.6, i++) {
            put(dir, a, y, c, out, 1.2, 1.6, dir === 'z' ? 42 : 34, floor % 3 ? 0xffd68a : 0x9fd8ff);
            if (look === 'balcony' && (i + floor) % 2 === 0) { strip(a, y - 1.02, 2.1, .14, .9, TRIM); const rail = (off, colour) => (dir === 'z' ? piece(detail, a, y - .5, c + out * off, 2.1, .08, .08, colour) : piece(detail, c + out * off, y - .5, a, .08, .08, 2.1, colour)); rail(.86, 0x26262c); for (const d of [-1, -.34, .34, 1]) (dir === 'z' ? piece(detail, a + d, y - .76, c + out * .86, .07, .5, .07, 0x26262c) : piece(detail, c + out * .86, y - .76, a + d, .07, .5, .07, 0x26262c)); }
          }
        }
      }
    };
    piece(walls, mx, Y + 4.15, mz, w + .3, .3, d + .3, TRIM);
    const waist = style === 'setback' ? Y + Math.max(15, Math.round(height * .6)) : top;
    tier(x0, z0, x1, z1, Y + 4, waist, style === 'setback' ? 'bands' : style);
    let roof = waist, rx0 = x0, rx1 = x1, rz0 = z0, rz1 = z1;
    if (waist < top) { rx0 += 2.5; rx1 -= 2.5; rz0 += 1; rz1 -= 1; tier(rx0, rz0, rx1, rz1, waist + .5, top, 'curtain'); roof = top; piece(walls, mx, top + 2.5, mz, .35, 4, .35, TRIM); piece(walls, mx, top + 5.5, mz, .12, 2, .12, 0xd8384a); }
    // rooftop: a water tank, plant boxes or an aerial
    else if (s.type !== 'house') {
      const kind = s.n % 4, px = rx0 + 2.5 + (s.n % 3), pz = (rz0 + rz1) / 2;
      if (kind === 0) { for (const dx of [-.9, .9]) for (const dz of [-.9, .9]) piece(walls, px + dx, roof + 1.2, pz + dz, .18, 1.6, .18, 0x3a2c28); piece(walls, px, roof + 3, pz, 2.4, 2.2, 2.4, 0x8a5a3a); piece(walls, px, roof + 4.25, pz, 2.7, .3, 2.7, ROOF); }
      else if (kind === 1) for (const dx of [0, 2.2, 6].filter((v) => v < w - 4)) piece(walls, rx0 + 2.5 + dx, roof + 1, pz, 1.5, 1, 1.3, 0x9aa0a6);
      else if (kind === 2) { piece(walls, rx1 - 2, roof + 2.6, pz, .14, 4.4, .14, 0x9aa0a6); for (const y of [3, 3.8, 4.6]) piece(walls, rx1 - 2, roof + y, pz, 1.4 - y * .2, .08, .08, 0x9aa0a6); }
      else piece(walls, mx, roof + 1.5, mz, w * .4, 2, d * .5, color);
    }
    // adverts: on the street front, up a side wall, or standing on a low roof
    if (s.type !== 'house') {
      const ry = front > 0 ? 0 : Math.PI, wide = ads.wide[(s.n * 3 + (s.n >> 2)) % ads.wide.length], tall = ads.tall[(s.n + (s.n >> 2)) % ads.tall.length];
      if (height >= 13 && s.n % 3 !== 1) { const bw = Math.min(9, w - 1.4); board(sec, wide, mx, Y + 9.4, zf, bw, bw / 2, ry); }
      if (height >= 14 && s.n % 4 < 2) { const side = s.n % 4; board(sec, tall, side ? x1 : x0, Y + 9.6, mz, 4, 8, side ? Math.PI / 2 : -Math.PI / 2); }
      if (height < 13 && s.n % 3 !== 2) {
        const bz = zf - front * 1.2, bw = Math.min(8.4, w - .6); for (const dx of [-bw * .38, bw * .38]) piece(walls, mx + dx, top + 1.2, bz - front * .1, .25, 2, .25, 0x26262c);
        board(sec, wide, mx, top + 1.8 + bw / 4, bz, bw, bw / 2, ry);
      }
    }
    // awning and neon sign line
    if (s.type === 'shop' || s.type === 'diner') for (let x = x0 + .5, i = 0; x < x1; x += 1, i++) piece(walls, x, Y + 3.55, zf + front * .5, 1, .12, 1, i % 2 ? TRIM : s.awning);
    if (!neon.has(s.neon)) neon.set(s.neon, []); const tube = neon.get(s.neon); tube.push(new THREE.BoxGeometry(w - 1, .14, .14).translate(mx, waist - .4, zf + front * .12));
  }
  for (const b of boxes) piece(sector(b.x, b.z).walls, b.x, b.y, b.z, b.w, b.h, b.d, b.c);

  const solid = new THREE.MeshLambertMaterial({ vertexColors: true }), indoor = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x55504a });
  const pane = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .45, depthWrite: false }), window = new THREE.MeshBasicMaterial({ vertexColors: true });
  const parts = [];
  for (const s of sectors.values()) {
    const own = new THREE.Group(); group.add(own); parts.push({ group: own, x: s.x, z: s.z });
    for (const [list, material, shadow] of [[s.walls, solid, true], [s.detail, solid, false], [s.inside, indoor, false], [s.glass, pane, false], [s.lit, window, false]]) {
      if (!list.length) continue; const m = new THREE.Mesh(mergeGeometries(list), material); m.castShadow = shadow; m.receiveShadow = true; own.add(m);
    }
    if (s.boards.length) own.add(new THREE.Mesh(mergeGeometries(s.boards), ads.material));
  }
  const tubes = [];
  for (const [color, list] of neon) { const m = new THREE.MeshBasicMaterial({ color }); group.add(new THREE.Mesh(mergeGeometries(list), m)); tubes.push({ m, base: new THREE.Color(color) }); }
  return { tubes, sectors: parts, window };
}
