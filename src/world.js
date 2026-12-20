import * as THREE from 'three';
import { B, BLOCKS, ATLAS } from './blocks.js';

export const W = 448, D = 448, H = 64, CS = 16, GY = 24, SEA = 17;
export const CITY = { x0: 104, z0: 76, size: 296, period: 24, tile: 8, cells: 12 };
// you stay in town and on the beach: the fields beyond are closed off
export const BOUNDS = { x1: CITY.x0 + CITY.size + 3, z0: CITY.z0 - 4, z1: CITY.z0 + CITY.size + 3 };
export const inBounds = (x, z) => x < BOUNDS.x1 && z > BOUNDS.z0 + 1 && z < BOUNDS.z1;
export const SHORE = 80, SAND = 100; // the ocean starts west of SHORE, the beach west of SAND
export const DISTRICTS = { beach: 'NEON COAST BEACH', neon: 'NEON COAST', central: 'CENTRAL VESPER', hills: 'WEST HILLS', port: 'IRON PORT', east: 'EASTSIDE', wild: 'REDWOOD OUTSKIRTS' };
export function district(x, z) {
  if (x < CITY.x0) return 'beach'; if (x > CITY.x0 + CITY.size || z < CITY.z0 || z > CITY.z0 + CITY.size) return 'wild';
  if (Math.abs(x - 252) < 56 && Math.abs(z - 224) < 56) return 'central';
  return x < 176 ? 'neon' : z < 164 ? 'hills' : z > 284 ? 'port' : 'east';
}

function hash3(x, y, z, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
const sm = (t) => t * t * (3 - 2 * t);
export function noise2(x, z, s = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = sm(x - xi), zf = sm(z - zi);
  const a = hash3(xi, 0, zi, s), b = hash3(xi + 1, 0, zi, s), c = hash3(xi, 0, zi + 1, s), d = hash3(xi + 1, 0, zi + 1, s);
  return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
}
export function fbm(x, z, s = 0, oct = 4) { let v = 0, a = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += noise2(x * f, z * f, s + i) * a; n += a; a *= .5; f *= 2; } return v / n; }
function noise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
  const L = (a, b, t) => a + (b - a) * t; const h = (i, j, k) => hash3(xi + i, yi + j, zi + k, s);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), xf), L(h(0, 1, 0), h(1, 1, 0), xf), yf), L(L(h(0, 0, 1), h(1, 0, 1), xf), L(h(0, 1, 1), h(1, 1, 1), xf), yf), zf);
}
export const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const FACES = [
  { dir: [-1, 0, 0], c: [{ p: [0, 1, 0], uv: [0, 1] }, { p: [0, 0, 0], uv: [0, 0] }, { p: [0, 1, 1], uv: [1, 1] }, { p: [0, 0, 1], uv: [1, 0] }] },
  { dir: [1, 0, 0], c: [{ p: [1, 1, 1], uv: [0, 1] }, { p: [1, 0, 1], uv: [0, 0] }, { p: [1, 1, 0], uv: [1, 1] }, { p: [1, 0, 0], uv: [1, 0] }] },
  { dir: [0, -1, 0], c: [{ p: [1, 0, 1], uv: [1, 0] }, { p: [0, 0, 1], uv: [0, 0] }, { p: [1, 0, 0], uv: [1, 1] }, { p: [0, 0, 0], uv: [0, 1] }] },
  { dir: [0, 1, 0], c: [{ p: [0, 1, 1], uv: [1, 1] }, { p: [1, 1, 1], uv: [0, 1] }, { p: [0, 1, 0], uv: [1, 0] }, { p: [1, 1, 0], uv: [0, 0] }] },
  { dir: [0, 0, -1], c: [{ p: [1, 0, 0], uv: [0, 0] }, { p: [0, 0, 0], uv: [1, 0] }, { p: [1, 1, 0], uv: [0, 1] }, { p: [0, 1, 0], uv: [1, 1] }] },
  { dir: [0, 0, 1], c: [{ p: [0, 0, 1], uv: [0, 0] }, { p: [1, 0, 1], uv: [1, 0] }, { p: [0, 1, 1], uv: [0, 1] }, { p: [1, 1, 1], uv: [1, 1] }] },
];
const AO = [.55, .72, .86, 1];

export class World {
  constructor(scene, atlasTex) {
    this.scene = scene; this.data = new Uint8Array(W * D * H); this.mods = new Map(); this.chunks = new Map();
    this.dirty = new Set(); this.recording = false; this.meta = {};
    const common = { map: atlasTex, vertexColors: true };
    this.matOpaque = new THREE.MeshLambertMaterial({ ...common, alphaTest: .5 });
    this.matTrans = new THREE.MeshLambertMaterial({ ...common, transparent: true, depthWrite: false });
    this.matEmit = new THREE.MeshBasicMaterial({ ...common, transparent: true, alphaTest: .05 });
    this.group = new THREE.Group(); scene.add(this.group);
  }
  idx(x, y, z) { return x + W * (z + D * y); }
  inb(x, y, z) { return x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < H; }
  get(x, y, z) { return this.inb(x, y, z) ? this.data[x + W * (z + D * y)] : 0; }
  set(x, y, z, b, record = true) {
    if (!this.inb(x, y, z)) return; const i = x + W * (z + D * y); if (this.data[i] === b) return; this.data[i] = b;
    if (record && this.recording) this.mods.set(i, b);
    const cx = x >> 4, cz = z >> 4; this.dirty.add(cx + ',' + cz);
    if ((x & 15) === 0) this.dirty.add(cx - 1 + ',' + cz); if ((x & 15) === 15) this.dirty.add(cx + 1 + ',' + cz);
    if ((z & 15) === 0) this.dirty.add(cx + ',' + (cz - 1)); if ((z & 15) === 15) this.dirty.add(cx + ',' + (cz + 1));
  }
  solid(x, y, z) { if (x < 0 || z < 0 || x >= W || z >= D) return true; if (y < 0) return false; if (y >= H) return false; return BLOCKS[this.data[x + W * (z + D * y)]].solid; }
  isLiquid(x, y, z) { return this.get(x, y, z) === B.WATER; }
  fill(x0, y0, z0, x1, y1, z1, b) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, b, false); }
  groundY(x, z) { for (let y = H - 1; y >= 0; y--) { const id = this.get(x | 0, y, z | 0); if (BLOCKS[id].solid) return y; } return 0; }
  surfaceY(x, z) { for (let y = H - 1; y >= 0; y--) { const id = this.get(x | 0, y, z | 0); if (id !== B.AIR && id !== B.LEAVES) return y; } return 0; }
  skyExposed(x, y, z) { for (let yy = y + 1; yy < H; yy++) if (BLOCKS[this.get(x, yy, z)].opaque) return false; return true; }

  boxCollides(x, y, z, w, h) {
    const hw = w / 2; const x0 = Math.floor(x - hw), x1 = Math.floor(x + hw - 1e-6), y0 = Math.floor(y), y1 = Math.floor(y + h - 1e-6), z0 = Math.floor(z - hw), z1 = Math.floor(z + hw - 1e-6);
    for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) if (this.solid(xx, yy, zz)) return true;
    return false;
  }

  raycast(origin, dir, maxDist = 6) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = sx ? Math.abs(1 / dir.x) : Infinity, tdy = sy ? Math.abs(1 / dir.y) : Infinity, tdz = sz ? Math.abs(1 / dir.z) : Infinity;
    let tmx = sx ? ((sx > 0 ? x + 1 - origin.x : origin.x - x) * tdx) : Infinity;
    let tmy = sy ? ((sy > 0 ? y + 1 - origin.y : origin.y - y) * tdy) : Infinity;
    let tmz = sz ? ((sz > 0 ? z + 1 - origin.z : origin.z - z) * tdz) : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 100; i++) {
      const id = this.get(x, y, z); const bd = BLOCKS[id];
      if (id !== B.AIR && !bd.liquid && !bd.portal) return { x, y, z, nx, ny, nz, id, dist: t };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
      if (t > maxDist) return null;
    }
    return null;
  }

  // ------------------------------------------------------------- terrain
  // Flat ground everywhere, sloping down to a beach and ocean on the west side.
  terrainHeight(x) {
    if (x >= SHORE) return GY; return x >= SHORE - 24 ? Math.round(SEA + 1 + (x - SHORE + 24) / 24 * (GY - SEA - 1)) : Math.round(SEA - Math.min(6, (SHORE - 24 - x) / 4));
  }

  async generate(onProgress) {
    const tick = (p, label) => onProgress && onProgress(p, label); const yieldUI = () => new Promise((r) => setTimeout(r, 0));
    tick(.02, 'Shaping the land…');
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const h = this.terrainHeight(x); const beach = x < SAND;
        for (let y = 0; y <= h; y++) {
          let b = B.STONE;
          if (y === 0) b = B.BEDROCK;
          else if (y === h) b = beach ? B.SAND : B.GRASS;
          else if (y >= h - 3) b = beach ? B.SAND : B.DIRT;
          this.data[x + W * (z + D * y)] = b;
        }
        for (let y = h + 1; y <= SEA; y++) this.data[x + W * (z + D * y)] = B.WATER;
      }
      if (x % 16 === 0) { tick(.02 + .3 * x / W, 'Shaping the land…'); await yieldUI(); }
    }
    return this;
  }

  // ------------------------------------------------------------- meshing
  async buildAllMeshes(onProgress) {
    const total = (W / CS) * (D / CS); let n = 0;
    for (let cz = 0; cz < D / CS; cz++) for (let cx = 0; cx < W / CS; cx++) {
      this.buildChunk(cx, cz); n++;
      if (n % 6 === 0) { onProgress && onProgress(n / total); await new Promise((r) => setTimeout(r, 0)); }
    }
    this.dirty.clear();
  }

  buildChunk(cx, cz) {
    const key = cx + ',' + cz; let ch = this.chunks.get(key);
    if (!ch) { ch = { group: new THREE.Group(), meshes: [null, null, null], cx, cz }; ch.group.position.set(cx * CS, 0, cz * CS); this.group.add(ch.group); this.chunks.set(key, ch); ch.group.userData.center = new THREE.Vector3(cx * CS + 8, 0, cz * CS + 8); }
    const buckets = [{ p: [], n: [], u: [], c: [], i: [] }, { p: [], n: [], u: [], c: [], i: [] }, { p: [], n: [], u: [], c: [], i: [] }];
    const x0 = cx * CS, z0 = cz * CS; const data = this.data;
    const op = (x, y, z) => { if (y < 0) return false; if (y >= H) return false; if (x < 0 || z < 0 || x >= W || z >= D) return false; return BLOCKS[data[x + W * (z + D * y)]].opaque; };
    for (let y = 0; y < H; y++) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const x = x0 + lx, z = z0 + lz; const id = data[x + W * (z + D * y)]; if (id === 0 || BLOCKS[id].hidden) continue;
      const bd = BLOCKS[id]; const bk = buckets[bd.layer];
      for (let f = 0; f < 6; f++) {
        const F = FACES[f]; const nx = x + F.dir[0], ny = y + F.dir[1], nz = z + F.dir[2];
        const nid = ny >= H ? 0 : (ny < 0 || nx < 0 || nz < 0 || nx >= W || nz >= D) ? 1 : data[nx + W * (nz + D * ny)];
        if (nid !== 0) { const nb = BLOCKS[nid]; if (nb.opaque) continue; if (nid === id && (bd.layer === 1 || id === B.LEAVES)) continue; if (bd.layer === 2 && nb.layer === 2) continue; }
        const tile = f === 3 ? bd.tiles[0] : f === 2 ? bd.tiles[1] : bd.tiles[2]; const col = tile & 7, row = tile >> 3;
        const ndx = bk.p.length / 3; const aos = [];
        const vh = 1;
        for (const c of F.c) {
          let ly = c.p[1]; if (id === B.WATER && ly === 1 && this.get(x, y + 1, z) !== B.WATER) ly = .88;
          bk.p.push(lx + c.p[0], y + ly, lz + c.p[2]); bk.n.push(F.dir[0], F.dir[1], F.dir[2]);
          bk.u.push((col * ATLAS.TILE + ATLAS.PAD + c.uv[0] * 64) / ATLAS.SIZE, 1 - (row * ATLAS.TILE + ATLAS.PAD + (1 - c.uv[1]) * 64) / ATLAS.SIZE);
          // ambient occlusion
          let ao = 3;
          if (bd.layer !== 1) {
            const ax = F.dir[0] === 0 ? [c.p[0] * 2 - 1, 0, 0] : null, ay = F.dir[1] === 0 ? [0, c.p[1] * 2 - 1, 0] : null, az = F.dir[2] === 0 ? [0, 0, c.p[2] * 2 - 1] : null;
            const axes = [ax, ay, az].filter(Boolean); const a = axes[0], b2 = axes[1];
            const s1 = op(nx + a[0], ny + a[1], nz + a[2]), s2 = op(nx + b2[0], ny + b2[1], nz + b2[2]), cr = op(nx + a[0] + b2[0], ny + a[1] + b2[1], nz + a[2] + b2[2]);
            ao = (s1 && s2) ? 0 : 3 - (s1 + s2 + cr);
          }
          aos.push(ao); const v = bd.layer === 2 ? 1 : AO[ao] * vh; bk.c.push(v, v, v);
        }
        if (aos[0] + aos[3] > aos[1] + aos[2]) bk.i.push(ndx, ndx + 1, ndx + 3, ndx, ndx + 3, ndx + 2); else bk.i.push(ndx, ndx + 1, ndx + 2, ndx + 2, ndx + 1, ndx + 3);
      }
    }
    const mats = [this.matOpaque, this.matTrans, this.matEmit];
    for (let l = 0; l < 3; l++) {
      const bk = buckets[l]; let m = ch.meshes[l];
      if (m) { ch.group.remove(m); m.geometry.dispose(); ch.meshes[l] = m = null; }
      if (!bk.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(bk.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(bk.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(bk.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(bk.c, 3)); g.setIndex(bk.i);
      g.computeBoundingSphere();
      m = new THREE.Mesh(g, mats[l]); m.castShadow = l === 0; m.receiveShadow = l !== 2; if (l === 1) m.renderOrder = 1; ch.group.add(m); ch.meshes[l] = m;
    }
  }

  flush(max = 6) {
    let n = 0; for (const key of this.dirty) { const [cx, cz] = key.split(',').map(Number); if (cx >= 0 && cz >= 0 && cx < W / CS && cz < D / CS) this.buildChunk(cx, cz); this.dirty.delete(key); if (++n >= max) break; }
  }

  updateVisibility(px, pz, viewChunks) {
    const r = viewChunks * CS + 12;
    for (const ch of this.chunks.values()) { const c = ch.group.userData.center; ch.group.visible = Math.hypot(c.x - px, c.z - pz) < r; }
  }

  exportMods() { const out = []; for (const [i, b] of this.mods) out.push(i, b); return out; }
  importMods(arr) { for (let k = 0; k < arr.length; k += 2) { const i = arr[k], b = arr[k + 1]; this.data[i] = b; this.mods.set(i, b); } }
}
