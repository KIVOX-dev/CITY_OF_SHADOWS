import { B } from './blocks.js';
import { planBuilding } from './buildings.js';
import { LANDMARKS } from './landmarks.js';
import { W, D, GY, CITY, SAND, BOUNDS, inBounds, district } from './world.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const NAMES_TALL = ['Sky Tower', 'Apex Plaza', 'Nova Offices', 'Coral Hotel', 'Titan Center', 'Aurora Tower', 'Ocean Bank', 'Zenith Hall'];
// what each kind of building is like inside (see interiors.js)
const SHOP_THEME = { 'Corner Store': 'grocery', 'Eastside Market': 'produce', 'Burger Barn': 'burger', 'Tool Depot': 'hardware', 'Fresh Foods': 'produce', 'Gear Garage': 'garage', 'Surf Shack': 'surf', 'Night Owl': 'bar', 'Lucky Mart': 'lucky', 'Port Supplies': 'hardware', 'Sol Pharmacy': 'pharmacy', 'Vesper Arms': 'guns', 'Kite Deli': 'deli', 'Midnight Goods': 'pawn' };
const OFFICE_THEME = { 'Sky Tower': 'corporate', 'Apex Plaza': 'plaza', 'Nova Offices': 'tech', 'Coral Hotel': 'hotel', 'Titan Center': 'security', 'Aurora Tower': 'gallery', 'Ocean Bank': 'bank', 'Zenith Hall': 'hall' };
const BUSINESSES = [['Maple Cafe', 'cafe'], ['Harbor Lofts', 'lobby'], ['Cut & Shave', 'barber'], ['Iron Gym', 'gym'], ['Spin Cycle', 'laundry'], ['Page Turner Books', 'books'], ['La Terraza', 'restaurant'], ['The Blue Note', 'pub'], ['Petal Florist', 'florist'], ['NetNode Cafe', 'internet'], ['Brick Court', 'lobby'], ['Sunset Grill', 'restaurant']];
const ICONS = { cafe: '☕ ', lobby: '🏠 ', barber: '✂ ', gym: '💪 ', laundry: '🧺 ', books: '📚 ', restaurant: '🍽 ', pub: '🍺 ', florist: '🌸 ', internet: '💻 ', butcher: '🥩 ' };
const NAMES_SHOP = ['Corner Store', 'Eastside Market', 'Burger Barn', 'Tool Depot', 'Fresh Foods', 'Gear Garage', 'Surf Shack', 'Night Owl', 'Lucky Mart', 'Port Supplies', 'Sol Pharmacy', 'Vesper Arms', 'Kite Deli', 'Midnight Goods'];
const NAMES_HOUSE = ['Willow House', 'Oak Cottage', 'Pine Villa', 'Birch Home'];
// half width, half depth and height of each building model, in model units (1 unit = 4 blocks)
export function sidewalkLines() {
  const out = []; for (let k = 0; k < CITY.cells; k++) { const c = CITY.x0 + CITY.tile + CITY.period * k; out.push(c - 1, c + 16); } return out;
}

function tree(world, meta, x, z, palm, s = 1, ry = 0) {
  if (world.get(x, GY + 1, z) !== B.AIR) return;
  world.fill(x, GY + 1, z, x, GY + 3, z, B.TREE); meta.trees.push({ x, z, palm, s, ry });
}

// Pavement café: a table with two chairs and lunch on it (KayKit Restaurant Bits).
function cafe(world, meta, x, z, ry = 0) {
  const cx = x + .5, cz = z + .5, y = GY + 1, s = .75; const at = (m, dx, dz, up, r, size = s) => meta.kit.push({ m: 'diner/' + m, x: cx + dx, y: y + up, z: cz + dz, ry: r, s: size });
  world.fill(x, y, z, x, y, z, B.BARRIER);
  at('table_round_B', 0, 0, 0, ry, .7); at('food_burger', -.3, .15, .7, ry, .45); at('ketchup', .35, -.2, .7, 0, .5); at('menu', .1, -.45, .7, ry, .45);
  const dx = Math.cos(ry) * 1.25, dz = -Math.sin(ry) * 1.25; at('chair_A', dx, dz, 0, ry - Math.PI / 2); at('chair_A', -dx, -dz, 0, ry + Math.PI / 2);
}

// A burger stand: a counter you can buy from, with stools in front and crates behind.
function burgerStand(world, meta, x, z) {
  const y = GY + 1; world.fill(x, y, z, x + 3, y, z, B.BARRIER);
  for (let i = 0; i < 2; i++) meta.kit.push({ m: 'diner/kitchencounter_straight_A', x: x + 1 + i * 2, y, z: z + .5, ry: Math.PI, s: 1 });
  for (const [m, dx] of [['food_burger', .6], ['ketchup', 1.6], ['mustard', 2], ['food_burger', 3.3]]) meta.kit.push({ m: 'diner/' + m, x: x + dx, y: y + 1, z: z + .5, ry: 0, s: .5 });
  for (const dx of [.6, 2, 3.4]) meta.kit.push({ m: 'diner/chair_stool', x: x + dx, y, z: z - .7, ry: 0, s: .9 });
  meta.kit.push({ m: 'diner/crate_buns', x: x - .2, y, z: z + 2, ry: .3, s: .5 }, { m: 'diner/crate_tomatoes', x: x + 4, y, z: z + 2.1, ry: -.2, s: .5 });
  meta.city.shops.push({ type: 'general', name: 'Burger Stand', keeper: { x: x + 2, z: z + 1.8 }, face: Math.PI });
  meta.city.labels.push({ text: '🍔 Burger Stand', x: x + 1.5, y: y + 3.6, z: z + .5, scale: 3 });
}

function ground(world, x0, z0, x1, z1, b) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { for (let y = GY - 3; y <= GY; y++) world.set(x, y, z, y === GY ? b : B.STONE, false); for (let y = GY + 1; y < GY + 30; y++) world.set(x, y, z, B.AIR, false); }
}

// Ways of filling a 16 x 16 block. A lot is [x, z, width, depth, faces: -1 north | 1 south]; a garden is [x, z] of open ground.
const LAYOUTS = [
  { lots: [[1, 1, 14, 7, -1], [1, 8, 14, 7, 1]] },
  { lots: [[0, 1, 16, 7, -1], [0, 9, 7, 6, 1], [9, 9, 7, 6, 1]] },
  { lots: [[0, 1, 7, 6, -1], [9, 1, 7, 7, -1], [0, 8, 7, 7, 1], [9, 9, 7, 6, 1]] },
  { lots: [[0, 1, 16, 8, -1], [0, 9, 10, 6, 1]], garden: [13, 12] },
  { lots: [[8, 1, 8, 7, -1], [1, 8, 14, 7, 1]], garden: [3, 4] },
  { lots: [[1, 1, 12, 7, -1], [3, 8, 13, 7, 1]] },
];

export function generateStructures(world, onProgress) {
  const meta = { landmarks: LANDMARKS, city: { buildings: [], shops: [], houses: [], labels: [], lamps: [], clerks: [], gardens: [] }, village: null, kit: [], boxes: [], structures: [], trees: [], fountains: [] };
  const R = rng(20240607); const P = CITY.period, T = CITY.tile, X0 = CITY.x0, Z0 = CITY.z0, last = CITY.cells * 3;
  meta.city.roadCenters = []; for (let k = 0; k <= CITY.cells; k++) meta.city.roadCenters.push(X0 + P * k + 3.5);
  meta.city.lines = sidewalkLines(); meta.city.linesZ = meta.city.lines.map((v) => v - X0 + Z0);
  meta.city.roadZ = meta.city.roadCenters.map((v) => v - X0 + Z0);

  // ------------- roads
  ground(world, X0, Z0, X0 + CITY.size - 1, Z0 + CITY.size - 1, B.SIDEWALK);
  for (let i = 0; i <= last; i++) for (let j = 0; j <= last; j++) {
    const alongZ = i % 3 === 0, alongX = j % 3 === 0; if (!alongZ && !alongX) continue;
    let m = 'road_straight', ry = 0;
    if (alongZ && alongX) {
      const w = i === 0, e = i === last, n = j === 0, s = j === last;
      if ((w || e) && (n || s)) { m = 'road_corner'; ry = w && n ? 0 : e && n ? -Math.PI / 2 : e ? Math.PI : Math.PI / 2; }
      else if (w || e || n || s) { m = 'road_tsplit'; ry = w ? 0 : e ? Math.PI : n ? -Math.PI / 2 : Math.PI / 2; }
      else m = 'road_junction';
    } else {
      const k = alongZ ? j : i; if (k % 3 === 1) m = 'road_straight_crossing'; ry = alongZ ? 0 : Math.PI / 2;
    }
    ground(world, X0 + i * T, Z0 + j * T, X0 + i * T + T - 1, Z0 + j * T + T - 1, B.ASPHALT);
    meta.kit.push({ m, x: X0 + i * T + T / 2, y: GY + 1, z: Z0 + j * T + T / 2, ry, s: 4, sy: .4 });
  }

  // ------------- blocks of the town
  let n = 0, shops = 0, houses = 0, offices = 0, diners = 0;
  const PARKS = ['3,8', '8,2', '9,9', '2,5'];
  const PLAZA = '5,5';
  for (let i = 0; i < CITY.cells; i++) for (let j = 0; j < CITY.cells; j++) {
    const x0 = X0 + T + P * i, z0 = Z0 + T + P * j, key = i + ',' + j;
    const mark = LANDMARKS.find((l) => l.cell === key);
    if (mark) {
      for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) world.set(x, GY, z, B.CONC_TAN, false);
      mark.x = x0 + 8; mark.z = z0 + 8;
      for (const [ax, az, bx, bz, h] of mark.solid) world.fill(mark.x + ax, GY + 1, mark.z + az, mark.x + bx, GY + h, mark.z + bz, B.BARRIER);
      meta.city.labels.push({ text: mark.name, x: mark.x, y: GY + 6, z: z0 - .5, scale: 4.5 });
    } else if (key === PLAZA) {
      // plaza: paving, fountain, burger stand and the mission desk
      for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) if ((x + z) % 2 === 0) world.set(x, GY, z, B.CONC_TAN, false);
      burgerStand(world, meta, x0 + 11, z0 + 12); cafe(world, meta, x0 + 2, z0 + 11); cafe(world, meta, x0 + 3, z0 + 14, .5);
      world.fill(x0 + 6, GY + 1, z0 + 10, x0 + 9, GY + 1, z0 + 13, B.BARRIER); meta.fountains.push({ x: x0 + 8, z: z0 + 12 });
      meta.city.plaza = { x: x0 + 8, z: z0 + 8, boardX: x0 + 2, boardZ: z0 + 7 };
      meta.city.labels.push({ text: '❗ MISSIONS', x: x0 + 2, y: GY + 4, z: z0 + 7, scale: 2.6, board: true });
      meta.city.labels.push({ text: 'VESPER PLAZA', x: x0 + 8, y: GY + 11, z: z0 + 8, scale: 6 });
    } else if (PARKS.includes(key)) {
      ground(world, x0, z0, x0 + 15, z0 + 15, B.GRASS);
      for (const [dx, dz] of [[2, 2], [13, 2], [2, 13], [13, 13]]) tree(world, meta, x0 + dx, z0 + dz, false, .75, R() * 6);
      for (const [dx, ry] of [[4, Math.PI / 2], [12, -Math.PI / 2]]) meta.kit.push({ m: 'bench', x: x0 + dx, y: GY + 1, z: z0 + 8, ry, s: 4 });
      cafe(world, meta, x0 + 5, z0 + 4); cafe(world, meta, x0 + 11, z0 + 11, Math.PI / 2);
      meta.city.buildings.push({ type: 'park', name: 'City Park', x: x0 + 8, z: z0 + 8, door: { x: x0 + 8, z: z0 - 1 }, h: 1 });
    } else {
      // walk-in buildings, laid out differently from block to block
      const layout = LAYOUTS[(i * 5 + j * 3 + ((i * j) % 4)) % LAYOUTS.length];
      for (const [lx, lz, w, d, front] of layout.lots) {
        const lot = { x: x0 + lx, z: z0 + lz }; const cx = lot.x + (w >> 1), cz = lot.z + (d >> 1), where = district(cx, cz), roomy = w >= 12 && d >= 7;
        let type = n % 13 === 2 && shops < NAMES_SHOP.length ? 'shop' : n % 17 === 4 && houses < NAMES_HOUSE.length ? 'house' : n % 2 ? 'diner' : 'office';
        const tall = { central: [23, 14], neon: [11, 9], east: [8, 6], port: [7, 5], hills: [6, 3] }[where] || [8, 4];
        // the family apartment is the first roomy ordinary building in Eastside
        const home = !meta.city.home && where === 'east' && type !== 'shop' && roomy; if (home) type = 'house';
        const height = type === 'house' ? 5 : tall[0] + ((R() * tall[1]) | 0);
        // its name and kind of interior come first, since the room is furnished to match
        let name, theme;
        if (home) { name = 'Carter Apartment'; theme = 'home'; }
        else if (type === 'shop') { name = NAMES_SHOP[shops]; theme = SHOP_THEME[name]; }
        else if (type === 'house') { name = NAMES_HOUSE[houses]; theme = 'house' + houses; }
        else if (type === 'office') { name = NAMES_TALL[offices % NAMES_TALL.length]; theme = OFFICE_THEME[name]; }
        else [name, theme] = BUSINESSES[diners % BUSINESSES.length];
        let sign = type === 'shop' || type === 'house' || (type === 'office' && offices < 8) || (type === 'diner' && diners < 14);
        // the butcher shop where Marcus Vale holds court
        const butcher = type === 'diner' && !meta.city.butcher && where === 'east' && roomy; if (butcher) { name = 'Vale Butchers'; theme = 'butcher'; sign = true; }
        const b = planBuilding(world, meta, { x0: lot.x, z0: lot.z, w, d, height, front, type, n, where, theme });
        if (butcher) meta.city.butcher = { door: b.door, front };
        meta.city.buildings.push({ type, name, x: cx, z: cz, door: b.door, inside: b.door, h: b.h });
        if (type === 'shop') { shops++; meta.city.shops.push({ type: 'general', name, x: cx, z: cz, keeper: b.keeper, face: b.facing, door: b.door }); }
        if (type === 'house') { const id = 'h' + houses++; meta.city.houses.push({ id, name, price: 1200 + (houses % 4) * 300, x: cx, z: cz, door: b.door, front, spawn: { x: b.door.x + .5, z: b.door.z + .5 }, bed: b.bed }); if (home) { meta.city.home = meta.city.houses[meta.city.houses.length - 1]; meta.city.home.home = true; } }
        if (type === 'office') { if (offices < 8) meta.city.clerks.push({ keeper: b.keeper, face: b.facing, name }); offices++; }
        if (type === 'diner') diners++;
        const icon = ICONS[theme] || { shop: '🛒 ', house: '🏠 ', diner: '🍽 ', office: '🏢 ' }[type];
        if (sign) meta.city.labels.push({ text: icon + name, x: lot.x + w / 2 - .5, y: GY + 5.4, z: front > 0 ? lot.z + d + .3 : lot.z - 1.3, scale: 3.4 });
        n++;
      }
      if (layout.garden) {
        const [gx, gz] = layout.garden; meta.city.gardens.push({ x: x0 + gx - 2, z: z0 + gz - 3, w: 5, d: 6 });
        for (let x = x0 + gx - 2; x <= x0 + gx + 2; x++) for (let z = z0 + gz - 3; z <= z0 + gz + 2; z++) world.set(x, GY, z, B.GRASS, false);
        tree(world, meta, x0 + gx, z0 + gz - 2, false, .7, R() * 6); cafe(world, meta, x0 + gx, z0 + gz + 1, R());
      }
    }
    // street lamps on the four corners of the block, arms out over the road
    for (const [dx, dz, ry] of [[.4, .4, 0], [15.6, .4, Math.PI], [.4, 15.6, 0], [15.6, 15.6, Math.PI]]) {
      meta.kit.push({ m: 'streetlight', x: x0 + dx, y: GY + 1, z: z0 + dz, ry, s: 4 }); meta.city.lamps.push({ x: x0 + dx, z: z0 + dz, ry });
    }
  }
  onProgress && onProgress(.4, 'Building the city…');

  // ------------- palms along the beach
  for (let z = 20; z < D - 20; z += 9) tree(world, meta, 86 + ((R() * 8) | 0), z + ((R() * 4) | 0), true, .9 + R() * .35, R() * 6);
  // ------------- edge of town: pavement instead of fields, and an invisible wall so you cannot wander off into it
  for (let x = SAND; x < W; x++) for (let z = 0; z < D; z++) if (!inBounds(x, z)) world.set(x, GY, z, B.SIDEWALK, false);
  world.fill(BOUNDS.x1, GY + 1, BOUNDS.z0, BOUNDS.x1, GY + 4, BOUNDS.z1, B.BARRIER);
  for (const z of [BOUNDS.z0, BOUNDS.z1]) world.fill(0, GY + 1, z, BOUNDS.x1, GY + 4, z, B.BARRIER);
  onProgress && onProgress(.7, 'Lighting the streets…');

  meta.spawn = { x: meta.city.plaza.x + .5, y: GY + 1, z: meta.city.plaza.z - 2.5 };
  return meta;
}

