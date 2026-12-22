// GTA-style radar (turns with you) and a full-screen city map you can click to set a waypoint.
import { W, D, CITY, SHORE, SAND, district } from './world.js';
import { route } from './route.js';

const S = 3; // pixels per block in the pre-drawn map
const COLORS = { central: '#8b93b5', east: '#b07a68', neon: '#9a78c0', port: '#8d8f86', hills: '#c9c2a8' };
const NAMES = [['CENTRAL VESPER', 252, 224], ['WEST HILLS', 252, 118], ['IRON PORT', 252, 332], ['EASTSIDE', 352, 224], ['NEON COAST', 140, 224], ['BEACH', 90, 224]];

export class CityMap {
  constructor(g) {
    this.g = g; this.range = 60; this.base = this.draw(g.meta);
    this.radar = document.getElementById('minimap'); this.big = document.getElementById('bigmapCanvas');
    this.big.addEventListener('click', (e) => { const r = this.big.getBoundingClientRect(); g.waypoint = { x: (e.clientX - r.left) / r.width * this.view.size + this.view.x, z: (e.clientY - r.top) / r.height * this.view.size + this.view.z }; g.audio.sfx('click'); this.drawBig(); });
    this.big.addEventListener('contextmenu', () => { g.waypoint = null; this.drawBig(); });
  }

  draw(meta) {
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = D * S; const c = cv.getContext('2d'); c.scale(S, S);
    const rect = (x, z, w, d, col) => { c.fillStyle = col; c.fillRect(x, z, w, d); };
    rect(0, 0, W, D, '#3d4a3c'); rect(0, 0, SHORE, D, '#24679a'); rect(SHORE, 0, SAND - SHORE, D, '#c9b785');
    rect(CITY.x0, CITY.z0, CITY.size, CITY.size, '#353b46'); // pavements and alleys
    for (const b of meta.city.buildings) if (b.type === 'park') rect(b.x - 8, b.z - 8, 16, 16, '#4f8a52');
    for (const a of meta.city.gardens) rect(a.x, a.z, a.w, a.d, '#4f8a52');
    for (let k = 0; k <= CITY.cells; k++) { rect(CITY.x0 + k * CITY.period, CITY.z0, CITY.tile, CITY.size, '#8c93a3'); rect(CITY.x0, CITY.z0 + k * CITY.period, CITY.size, CITY.tile, '#8c93a3'); }
    // dashed centre lines, broken at the junctions
    for (let k = 0; k <= CITY.cells; k++) for (let a = CITY.tile; a < CITY.size - CITY.tile; a += 4) {
      if (a % CITY.period < CITY.tile) continue; const mid = k * CITY.period + CITY.tile / 2 - .4;
      rect(CITY.x0 + mid, CITY.z0 + a, .8, 2, '#d8c173'); rect(CITY.x0 + a, CITY.z0 + mid, 2, .8, '#d8c173');
    }
    // every building as it stands, with a shadow so that it reads as height
    for (const s of meta.structures) rect(s.x0 + 1, s.z0 + 1, s.w, s.d, '#15171d');
    for (const s of meta.structures) { rect(s.x0, s.z0, s.w, s.d, COLORS[district(s.x0, s.z0)] || '#999'); rect(s.x0 + 1, s.z0 + 1, s.w - 2, s.d - 2, '#' + s.color.toString(16).padStart(6, '0')); }
    for (const s of meta.landmarks) rect(s.x - 8, s.z - 8, 16, 16, '#d9a93a');
    rect(meta.city.plaza.x - 8, meta.city.plaza.z - 8, 16, 16, '#5d7fa8');
    return cv;
  }

  // things worth a mark: [x, z, letter, colour, stays at the edge of the radar when far away]
  marks() {
    const g = this.g, m = g.meta, out = [];
    for (const s of m.city.shops) out.push([s.keeper.x, s.keeper.z, '$', '#46c26a']);
    for (const h of m.city.houses) out.push([h.x, h.z, 'H', g.player.owned.has(h.id) ? '#46c26a' : '#e8e8e8']);
    for (const s of m.landmarks) out.push([s.x, s.z, '★', '#ffcf4a']);
    out.push([m.city.plaza.boardX, m.city.plaza.boardZ, '!', '#ffd23a']);
    for (const e of g.entities) if (e.alive && !e.dead && ((e.type === 'car' && e.chase) || e.type === 'cop')) out.push([e.pos.x, e.pos.z, '●', Math.floor(performance.now() / 300) % 2 ? '#3f7bff' : '#ff3b3b']);
    for (const e of g.entities) if (e.alive && !e.dead && e.type === 'thug') out.push([e.pos.x, e.pos.z, '●', '#ff3030', true]);
    if (g.waypoint) out.push([g.waypoint.x, g.waypoint.z, '◆', '#d05cff', true]);
    const mis = g.city.mission; if (mis && mis.mark) out.push([mis.mark.x, mis.mark.z, '●', '#ffe14a', true]);
    return out;
  }

  // the way to your waypoint, or else to the current objective
  path() {
    const g = this.g, to = g.waypoint || (g.city.mission && g.city.mission.mark); if (!to) return null;
    return route(g.meta.city.roadCenters, g.meta.city.roadZ, [g.player.pos.x, g.player.pos.z], [to.x, to.z]);
  }
  line(c, points, width) {
    c.lineJoin = c.lineCap = 'round';
    for (const [colour, w] of [['#3a2c00', width + 3], ['#ffd400', width]]) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
  }

  icon(c, x, y, letter, colour, size) {
    c.font = `bold ${size}px "Trebuchet MS", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = '#000c'; c.strokeText(letter, x, y); c.fillStyle = colour; c.fillText(letter, x, y);
  }
  arrow(c, x, y, angle, s) { c.save(); c.translate(x, y); c.rotate(angle); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .75, s * .8); c.lineTo(0, s * .35); c.lineTo(-s * .75, s * .8); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke(); c.fill(); c.restore(); }

  drawRadar() {
    const g = this.g, p = g.player, cv = this.radar, c = cv.getContext('2d'), half = cv.width / 2; const range = this.range * (p.vehicle ? 1.35 : 1), k = half / range;
    const turn = p.yaw + Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
    c.fillStyle = p.pos.x < SAND ? '#24679a' : '#3d4a3c'; c.fillRect(0, 0, cv.width, cv.width); // what lies past the map's edge
    c.save(); c.translate(half, half); c.rotate(turn); c.scale(k / S, k / S); c.drawImage(this.base, -p.pos.x * S, -p.pos.z * S); c.restore();
    const path = this.path(); if (path) this.line(c, path.map(([x, z]) => { const dx = (x - p.pos.x) * k, dz = (z - p.pos.z) * k; return [half + dx * cos - dz * sin, half + dx * sin + dz * cos]; }), 5);
    for (const [x, z, letter, colour, pinned] of this.marks()) {
      const dx = (x - p.pos.x) * k, dz = (z - p.pos.z) * k; let sx = dx * cos - dz * sin, sy = dx * sin + dz * cos;
      const far = Math.max(Math.abs(sx), Math.abs(sy)) / (half - 8); if (far > 1) { if (!pinned) continue; sx /= far; sy /= far; }
      this.icon(c, half + sx, half + sy, letter, colour, pinned ? 18 : 14);
    }
    this.arrow(c, half, half, 0, 9); this.icon(c, half + sin * (half - 9), half - cos * (half - 9), 'N', '#fff', 13);
    if (g.waypoint && Math.hypot(g.waypoint.x - p.pos.x, g.waypoint.z - p.pos.z) < 7) g.waypoint = null;
  }

  drawBig() {
    const g = this.g, p = g.player, cv = this.big, c = cv.getContext('2d'); const view = this.view = { x: 56, z: 40, size: 368 }; const k = cv.width / view.size;
    c.fillStyle = '#24679a'; c.fillRect(0, 0, cv.width, cv.width); c.drawImage(this.base, view.x * S, view.z * S, view.size * S, view.size * S, 0, 0, cv.width, cv.width);
    const at = (x, z) => [(x - view.x) * k, (z - view.z) * k];
    const path = this.path(); if (path) this.line(c, path.map(([x, z]) => at(x, z)), 4);
    for (const [name, x, z] of NAMES) this.icon(c, ...at(x, z), name, '#fff', 17);
    for (const s of g.meta.landmarks) { const [x, y] = at(s.x, s.z); this.icon(c, x, y + 20, s.name.replace(/^\S+ /, ''), '#ffe08a', 13); }
    for (const [x, z, letter, colour] of this.marks()) this.icon(c, ...at(x, z), letter, colour, 17);
    this.arrow(c, ...at(p.pos.x, p.pos.z), Math.PI - p.yaw, 11);
  }
}
