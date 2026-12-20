import * as THREE from 'three';

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7, COBBLE: 8,
  COAL_ORE: 9, IRON_ORE: 10, GOLD_ORE: 11, DIAMOND_ORE: 12, WATER: 13, BRICK: 14, GLASS: 15,
  ASPHALT: 16, ROADLINE_X: 17, CONCRETE: 18, WINDOW: 19, OBSIDIAN: 20, BED: 21,
  WOOL_RED: 22, WOOL_BLUE: 23, WOOL_GREEN: 24, WOOL_YELLOW: 25, ENDSTONE: 26, LAMP: 27,
  SIDEWALK: 28, ROOF: 29, BEDROCK: 30, SNOW: 31, CONC_BLUE: 32, CONC_RED: 33, CONC_TAN: 34,
  PORTAL: 35, ROADLINE_Z: 36, CONC_WHITE: 37, BARRIER: 38, TREE: 39,
};

// tile indices in 8x8 atlas
const T = {
  grass_top: 0, grass_side: 1, dirt: 2, stone: 3, sand: 4, log_side: 5, log_top: 6, leaves: 7,
  planks: 8, cobble: 9, coal: 10, iron: 11, gold: 12, diamond: 13, water: 14, brick: 15, glass: 16,
  asphalt: 17, line_x: 18, conc_gray: 19, window: 20, obsidian: 21, bed_top: 22, bed_side: 23,
  wool_red: 24, wool_blue: 25, wool_green: 26, wool_yellow: 27, endstone: 28, lamp: 29,
  sidewalk: 30, roof: 31, bedrock: 32, snow: 33, conc_blue: 34, conc_red: 35, conc_tan: 36,
  portal: 37, line_z: 38, conc_white: 39,
};

// layer: 0 opaque, 1 transparent, 2 emissive
function def(name, tiles, o = {}) {
  const t = Array.isArray(tiles) ? tiles : [tiles, tiles, tiles]; // top,bottom,side
  return Object.assign({
    name, tiles: t, solid: true, opaque: true, layer: 0, hardness: 1, tool: null, minTier: 0, drop: undefined, mat: 'stone',
  }, o);
}

export const BLOCKS = [];
BLOCKS[B.AIR] = { name: 'Air', solid: false, opaque: false, layer: 0, hardness: 0, tiles: [0, 0, 0] };
BLOCKS[B.GRASS] = def('Grass', [T.grass_top, T.dirt, T.grass_side], { hardness: .6, drop: 'dirt', mat: 'grass' });
BLOCKS[B.DIRT] = def('Dirt', T.dirt, { hardness: .5, mat: 'grass' });
BLOCKS[B.STONE] = def('Stone', T.stone, { hardness: 1.5, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.SAND] = def('Sand', T.sand, { hardness: .5, mat: 'sand' });
BLOCKS[B.LOG] = def('Log', [T.log_top, T.log_top, T.log_side], { hardness: 2, tool: 'axe', mat: 'wood' });
BLOCKS[B.LEAVES] = def('Leaves', T.leaves, { opaque: false, hardness: .2, drop: 'leaves', mat: 'grass' });
BLOCKS[B.PLANKS] = def('Planks', T.planks, { hardness: 2, tool: 'axe', mat: 'wood' });
BLOCKS[B.COBBLE] = def('Cobblestone', T.cobble, { hardness: 2, tool: 'pickaxe', minTier: 1 });
BLOCKS[B.COAL_ORE] = def('Coal Ore', T.coal, { hardness: 3, tool: 'pickaxe', minTier: 1, drop: 'coal' });
BLOCKS[B.IRON_ORE] = def('Iron Ore', T.iron, { hardness: 3, tool: 'pickaxe', minTier: 2, drop: 'raw_iron' });
BLOCKS[B.GOLD_ORE] = def('Gold Ore', T.gold, { hardness: 3, tool: 'pickaxe', minTier: 3, drop: 'raw_gold' });
BLOCKS[B.DIAMOND_ORE] = def('Diamond Ore', T.diamond, { hardness: 3.5, tool: 'pickaxe', minTier: 3, drop: 'diamond' });
BLOCKS[B.WATER] = def('Water', T.water, { solid: false, opaque: false, layer: 1, hardness: 999, drop: null, liquid: true });
BLOCKS[B.BRICK] = def('Bricks', T.brick, { hardness: 2, tool: 'pickaxe', minTier: 1 });
BLOCKS[B.GLASS] = def('Glass', T.glass, { opaque: false, layer: 1, hardness: .3, drop: null, mat: 'glass' });
BLOCKS[B.ASPHALT] = def('Asphalt', T.asphalt, { hardness: 2, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.ROADLINE_X] = def('Road Line', T.line_x, { hardness: 2, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.ROADLINE_Z] = def('Road Line', T.line_z, { hardness: 2, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.CONCRETE] = def('Concrete', T.conc_gray, { hardness: 1.8, tool: 'pickaxe', minTier: 1 });
BLOCKS[B.CONC_BLUE] = def('Blue Concrete', T.conc_blue, { hardness: 1.8, tool: 'pickaxe', minTier: 1, drop: 'concrete' });
BLOCKS[B.CONC_RED] = def('Red Concrete', T.conc_red, { hardness: 1.8, tool: 'pickaxe', minTier: 1, drop: 'concrete' });
BLOCKS[B.CONC_TAN] = def('Tan Concrete', T.conc_tan, { hardness: 1.8, tool: 'pickaxe', minTier: 1, drop: 'concrete' });
BLOCKS[B.CONC_WHITE] = def('White Concrete', T.conc_white, { hardness: 1.8, tool: 'pickaxe', minTier: 1, drop: 'concrete' });
BLOCKS[B.WINDOW] = def('Window', T.window, { hardness: .4, drop: null, mat: 'glass' });
BLOCKS[B.OBSIDIAN] = def('Obsidian', T.obsidian, { hardness: Infinity });
BLOCKS[B.BED] = def('Bed', [T.bed_top, T.planks, T.bed_side], { hardness: .4, drop: 'bed', mat: 'wood', bed: true });
BLOCKS[B.WOOL_RED] = def('Red Wool', T.wool_red, { hardness: .8, mat: 'grass', team: 0 });
BLOCKS[B.WOOL_GREEN] = def('Green Wool', T.wool_green, { hardness: .8, mat: 'grass', team: 1 });
BLOCKS[B.WOOL_YELLOW] = def('Yellow Wool', T.wool_yellow, { hardness: .8, mat: 'grass', team: 2 });
BLOCKS[B.WOOL_BLUE] = def('Blue Wool', T.wool_blue, { hardness: .8, mat: 'grass', team: 3 });
BLOCKS[B.ENDSTONE] = def('End Stone', T.endstone, { hardness: 3, tool: 'pickaxe', minTier: 1 });
BLOCKS[B.LAMP] = def('Lamp', T.lamp, { layer: 2, hardness: .3, drop: 'lamp', mat: 'glass' });
BLOCKS[B.SIDEWALK] = def('Sidewalk', T.sidewalk, { hardness: 1.5, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.ROOF] = def('Roof Tile', T.roof, { hardness: 1.5, tool: 'pickaxe', minTier: 1, drop: 'cobble' });
BLOCKS[B.BEDROCK] = def('Bedrock', T.bedrock, { hardness: Infinity });
BLOCKS[B.SNOW] = def('Snow', [T.snow, T.dirt, T.snow], { hardness: .4, drop: null, mat: 'sand' });
BLOCKS[B.PORTAL] = def('Portal', T.portal, { solid: false, opaque: false, layer: 2, hardness: Infinity, portal: true });

// drawn by 3D models (scenery.js), so the block itself is invisible
BLOCKS[B.BARRIER] = def('Wall', 0, { opaque: false, hidden: true, hardness: Infinity });
BLOCKS[B.TREE] = def('Tree', 0, { opaque: false, hidden: true, hardness: 2, tool: 'axe', drop: 'log', mat: 'wood' });

export const WOOL_BY_TEAM = [B.WOOL_RED, B.WOOL_GREEN, B.WOOL_YELLOW, B.WOOL_BLUE];

// ---------------- Texture atlas ----------------
const clampB = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

export const ATLAS = { TILE: 72, PAD: 4, INNER: 64, SIZE: 576 };
export function buildAtlas() {
  const A = ATLAS; const cv = document.createElement('canvas'); cv.width = cv.height = A.SIZE; const g = cv.getContext('2d');
  const small = document.createElement('canvas'); small.width = small.height = 16; const sg = small.getContext('2d');
  const big = document.createElement('canvas'); big.width = big.height = A.INNER; const bg = big.getContext('2d');
  const SMOOTH = new Set([T.grass_top, T.grass_side, T.dirt, T.stone, T.sand, T.leaves, T.water, T.obsidian, T.bedrock, T.endstone, T.snow, T.log_side, T.log_top, T.portal, T.coal, T.iron, T.gold, T.diamond, T.wool_red, T.wool_blue, T.wool_green, T.wool_yellow]);
  const SOFT = new Set([T.grass_top, T.grass_side, T.dirt, T.sand, T.asphalt, T.sidewalk, T.conc_tan]); // flat, not pixelated
  function tile(idx, fn, seed = idx * 977 + 13) {
    const r = rng(seed); const img = sg.createImageData(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = fn(x, y, r) || [255, 0, 255, 255]; const o = (y * 16 + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3] ?? 255;
    }
    sg.putImageData(img, 0, 0); bg.clearRect(0, 0, A.INNER, A.INNER); bg.imageSmoothingEnabled = SMOOTH.has(idx); bg.imageSmoothingQuality = 'high'; bg.drawImage(small, 0, 0, 16, 16, 0, 0, A.INNER, A.INNER);
    // fine grain detail so close-ups look like real surfaces instead of flat pixels
    const d = bg.getImageData(0, 0, A.INNER, A.INNER); const grid = []; for (let i = 0; i < 17 * 17; i++) grid.push(r());
    const vn = (x, y, sc) => { const fx = x / sc, fy = y / sc; const x0 = Math.floor(fx), y0 = Math.floor(fy); const tx = fx - x0, ty = fy - y0; const gi = (xx, yy) => grid[((yy % 16) * 17 + (xx % 16))]; return (gi(x0, y0) * (1 - tx) + gi(x0 + 1, y0) * tx) * (1 - ty) + (gi(x0, y0 + 1) * (1 - tx) + gi(x0 + 1, y0 + 1) * tx) * ty; };
    for (let y = 0; y < A.INNER; y++) for (let x = 0; x < A.INNER; x++) { const o = (y * A.INNER + x) * 4; if (d.data[o + 3] < 8) continue; const n = ((vn(x, y, 4) - .5) * 20 + (vn(x, y, 11) - .5) * 16 + (r() - .5) * 14) * (SOFT.has(idx) ? .2 : 1); d.data[o] = clampB(d.data[o] + n); d.data[o + 1] = clampB(d.data[o + 1] + n); d.data[o + 2] = clampB(d.data[o + 2] + n); }
    bg.putImageData(d, 0, 0);
    const ox = (idx % 8) * A.TILE + A.PAD, oy = ((idx / 8) | 0) * A.TILE + A.PAD; g.imageSmoothingEnabled = false; g.drawImage(big, 0, 0, 64, 64, ox, oy, 64, 64);
    // gutter: replicate edge pixels outward (prevents mip-map seams)
    g.drawImage(big, 0, 0, 1, 64, ox - A.PAD, oy, A.PAD, 64); g.drawImage(big, 63, 0, 1, 64, ox + 64, oy, A.PAD, 64); g.drawImage(big, 0, 0, 64, 1, ox, oy - A.PAD, 64, A.PAD); g.drawImage(big, 0, 63, 64, 1, ox, oy + 64, 64, A.PAD);
    g.drawImage(big, 0, 0, 1, 1, ox - A.PAD, oy - A.PAD, A.PAD, A.PAD); g.drawImage(big, 63, 0, 1, 1, ox + 64, oy - A.PAD, A.PAD, A.PAD); g.drawImage(big, 0, 63, 1, 1, ox - A.PAD, oy + 64, A.PAD, A.PAD); g.drawImage(big, 63, 63, 1, 1, ox + 64, oy + 64, A.PAD, A.PAD);
  }
  const noisy = (base, amt = 18) => (x, y, r) => { const [R, G, B_] = hex(base); const d = (r() - .5) * amt * 2; return [R + d, G + d, B_ + d]; };
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const stoneBase = noisy(0x7d7d7d, 14);
  const oreTile = (col) => (x, y, r) => {
    const base = stoneBase(x, y, r);
    const spots = [[3, 3], [4, 3], [3, 4], [10, 5], [11, 5], [10, 6], [6, 11], [7, 11], [6, 12], [12, 11], [4, 8], [13, 2]];
    if (spots.some(([a, b]) => a === x && b === y)) return hex(col).map((v) => v + (r() - .5) * 24);
    return base;
  };
  const wool = (c) => (x, y, r) => { const [R, G, B_] = hex(c); const d = ((x + y) % 2 ? 6 : -6) + (r() - .5) * 14; return [R + d, G + d, B_ + d]; };
  const conc = (c) => (x, y, r) => { const [R, G, B_] = hex(c); const d = (r() - .5) * 10; const edge = (x === 0 || y === 0) ? -14 : 0; return [R + d + edge, G + d + edge, B_ + d + edge]; };

  tile(T.grass_top, noisy(0x6aa84a, 2));
  tile(T.grass_side, noisy(0x649c46, 2));
  tile(T.dirt, noisy(0x866043, 14));
  tile(T.stone, stoneBase);
  tile(T.sand, noisy(0xe8d9a8, 2));
  tile(T.log_side, (x, y, r) => { const d = (x % 4 === 0 ? -16 : 0) + (r() - .5) * 10; return [104 + d, 80 + d, 48 + d]; });
  tile(T.log_top, (x, y, r) => { const ring = Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 3 === 0 ? -18 : 0; return [166 + ring, 134 + ring, 82 + ring + (r() - .5) * 8]; });
  tile(T.leaves, (x, y, r) => { const v = r(); if (v < .18) return [0, 0, 0, 0]; const d = (r() - .5) * 40; return [48 + d, 130 + d, 44 + d]; });
  tile(T.planks, (x, y, r) => { const line = y % 4 === 3 ? -22 : 0; const d = (r() - .5) * 10; return [176 + line + d, 140 + line + d, 84 + line + d]; });
  tile(T.cobble, (x, y, r) => { const cell = ((x >> 2) + (y >> 2) * 3 + ((y >> 2) % 2 ? 1 : 0)) % 4; const d = [-10, 6, -4, 12][cell] + (r() - .5) * 14; const e = (x % 4 === 0 || y % 4 === 0) ? -18 : 0; return [125 + d + e, 125 + d + e, 125 + d + e]; });
  tile(T.coal, oreTile(0x1b1b1b)); tile(T.iron, oreTile(0xd8af93)); tile(T.gold, oreTile(0xfcee4b)); tile(T.diamond, oreTile(0x5decf5));
  tile(T.water, (x, y, r) => { const d = (r() - .5) * 20 + Math.sin(x * .8 + y * .5) * 8; return [50 + d, 110 + d, 220 + d / 2, 175]; });
  tile(T.brick, (x, y, r) => { const row = y >> 2; const off = row % 2 ? 4 : 0; const mortar = (y % 4 === 3) || ((x + off) % 8 === 7); const d = (r() - .5) * 14; return mortar ? [190 + d, 185 + d, 175 + d] : [160 + d, 70 + d, 55 + d]; });
  tile(T.glass, (x, y, r) => { const edge = x === 0 || y === 0 || x === 15 || y === 15; if (edge) return [200, 230, 240, 230]; const gl = (x + y === 5 || x + y === 6 || x + y === 9) ? 90 : 0; return [190, 225, 245, 40 + gl]; });
  tile(T.asphalt, noisy(0x3a3c40, 8));
  tile(T.line_x, (x, y, r) => (y >= 6 && y <= 9 && x < 12) ? [240, 200, 40 + (r() * 10)] : noisy(0x3a3c40, 8)(x, y, r));
  tile(T.line_z, (x, y, r) => (x >= 6 && x <= 9 && y < 12) ? [240, 200, 40 + (r() * 10)] : noisy(0x3a3c40, 8)(x, y, r));
  tile(T.conc_gray, conc(0xa6a8ab)); tile(T.conc_blue, conc(0x4b6a9b)); tile(T.conc_red, conc(0xa5503f));
  tile(T.conc_tan, conc(0xcbb98b)); tile(T.conc_white, conc(0xe9e9e4));
  tile(T.window, (x, y, r) => { const frame = x < 1 || y < 1 || x > 14 || y > 14 || x === 7 || y === 7; if (frame) return [60, 64, 72]; const sh = (x + y) < 12 ? 40 : 0; return [58 + sh, 112 + sh, 170 + sh]; });
  tile(T.obsidian, (x, y, r) => { const d = (r() - .5) * 16; const v = ((x * 5 + y * 3) % 11 === 0) ? 40 : 0; return [24 + d + v, 14 + d + v / 2, 40 + d + v]; });
  tile(T.bed_top, (x, y, r) => y < 6 ? [235, 235, 235] : [200 + (r() * 10), 40, 40]);
  tile(T.bed_side, (x, y, r) => y < 8 ? [200 + r() * 10, 40, 40] : [150, 110, 60]);
  tile(T.wool_red, wool(0xd03a3a)); tile(T.wool_blue, wool(0x3a5fd0)); tile(T.wool_green, wool(0x3ab04a)); tile(T.wool_yellow, wool(0xe8c93a));
  tile(T.endstone, noisy(0xe0e0a8, 14));
  tile(T.lamp, (x, y, r) => { const edge = x === 0 || y === 0 || x === 15 || y === 15; return edge ? [140, 100, 40] : [255, 225 + r() * 20, 140]; });
  tile(T.sidewalk, (x, y, r) => { const j = 0; const d = (r() - .5) * 3; return [168 + j + d, 166 + j + d, 160 + j + d]; });
  tile(T.roof, (x, y, r) => { const d = (r() - .5) * 8 + (y % 4 === 0 ? -16 : 0); return [90 + d, 62 + d, 58 + d]; });
  tile(T.bedrock, noisy(0x303030, 24));
  tile(T.snow, noisy(0xf2f6fa, 6));
  tile(T.portal, (x, y, r) => { const s = Math.sin(x * .7 + y * .4) * Math.cos(y * .6 - x * .3); const v = 120 + s * 70 + r() * 30; return [v * .85, 40 + s * 30, v + 40, 215]; });

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.anisotropy = 8;
  return { canvas: cv, texture: tex };
}

export function tileUV(tile) { return { col: tile % 8, row: (tile / 8) | 0 }; }

