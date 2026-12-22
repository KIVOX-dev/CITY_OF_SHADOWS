import * as THREE from 'three';
import { GY, W, D, SEA } from './world.js';
import { Entity, Pedestrian, Shopkeeper, MissionGiver, Dancer, Thug, angDiff } from './entities.js';
import { Signals } from './signals.js';
import { makeLabel } from './models.js';
import { makeCar, CAR_KINDS } from './scenery.js';
import { randomLook } from './people.js';
import { PLAYER_LOOK } from './player.js';

const V = THREE.Vector3; const rand = (a, b) => a + Math.random() * (b - a); const pick = (a) => a[(Math.random() * a.length) | 0];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; const DIR_YAW = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];
const TRAFFIC = CAR_KINDS.filter((k) => k !== 'police'); const TRAFFIC_MAX = 24, PEOPLE = 30;

// Cars are solid to each other: each is three circles along its length. Returns how far a car at (x, z) facing `yaw`
// overlaps car `b`, and which way out: { depth, x, z }, or null.
const BODY = [-1.35, 0, 1.35], RADIUS = 1.1;
function overlap(x, z, yaw, b) {
  if (Math.abs(x - b.pos.x) > 5 || Math.abs(z - b.pos.z) > 5) return null; let hit = null;
  for (const i of BODY) for (const j of BODY) {
    const dx = x + Math.sin(yaw) * i - b.pos.x - Math.sin(b.yaw) * j, dz = z + Math.cos(yaw) * i - b.pos.z - Math.cos(b.yaw) * j, d = Math.hypot(dx, dz), depth = RADIUS * 2 - d;
    if (depth > 0 && (!hit || depth > hit.depth)) hit = { depth, x: d > .001 ? dx / d : 1, z: d > .001 ? dz / d : 0 };
  }
  return hit;
}

// how far the body of a car at (x, z) facing `yaw` is into the post at p
function poleDepth(x, z, yaw, p) {
  let deepest = 0;
  for (const i of BODY) deepest = Math.max(deepest, RADIUS + .1 - Math.hypot(x + Math.sin(yaw) * i - p.x, z + Math.cos(yaw) * i - p.z));
  return deepest;
}

// points round the body that must stay out of walls: corners, ends and the middle of each side
const HULL = [[-.95, 2], [.95, 2], [-.95, -2], [.95, -2], [0, 2.1], [0, -2.1], [-.95, 0], [.95, 0]];

export class Car extends Entity {
  constructor(g, a, b, dir, kind) {
    super(g, { w: 2, h: 1.5 }); this.type = 'car'; this.rc = g.meta.city.roadCenters.map((v) => v + .5); this.rz = g.meta.city.roadZ.map((v) => v + .5); this.model = makeCar(kind); this.group.add(this.model.group); this.kind = kind;
    this.a = a; this.b = b; this.dir = dir; this.ta = a + DIRS[dir][0]; this.tb = b + DIRS[dir][1]; this.speed = 0; this.cruise = rand(7, 10); this.driver = false; this.parked = false; this.parkedT = 0; this.occupied = true; this.chase = false; this.rank = Math.random(); this.waited = 0; this.push = 0;
    this.driverLook = randomLook(kind === 'police' ? 'police' : undefined);
    this.pos.set(this.rc[a], GY + 1, this.rz[b]); this.snapLane(); this.yaw = DIR_YAW[dir]; this.hornT = 0;
  }
  lane(dir) { const L = 1.5; return dir === 0 ? { z: this.rz[this.b] + L } : dir === 2 ? { z: this.rz[this.b] - L } : dir === 1 ? { x: this.rc[this.a] - L } : { x: this.rc[this.a] + L }; }
  snapLane() { const l = this.lane(this.dir); if (l.x !== undefined) this.pos.x = l.x; if (l.z !== undefined) this.pos.z = l.z; }
  get interactLabel() { return this.occupied ? 'Pull the driver out' : 'Get in'; }
  interact() { if (this.occupied) this.g.player.carjack(this); else this.g.player.enterCar(this); }
  groundAt(x, z) { return this.g.world.groundY(Math.floor(x), Math.floor(z)) + 1; }
  update(dt) {
    this.hornT -= dt;
    if (this.driver) this.driveUpdate(dt);
    else if (this.parked) { this.speed *= Math.max(0, 1 - 3 * dt); this.pos.addScaledVector(new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.speed * dt); this.parkedT += dt; }
    else this.aiUpdate(dt);
    for (const w of this.model.wheels) w.rotation.x += this.speed * dt * this.model.spin;
    this.model.seat(this.driver ? PLAYER_LOOK : this.occupied ? this.driverLook : null);
    this.sync();
  }
  // is the point p in this car's path, within r blocks?
  sees(p, r) { const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z, front = dx * fx + dz * fz; return front > 0 && front < r && Math.abs(dx * fz - dz * fx) < 2.4; }
  aiUpdate(dt) {
    const g = this.g, pl = g.player; const f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let want = this.chase ? 15 : this.cruise;
    const ahead = (p, r) => this.sees(p, r); this.push -= dt; let queued = false;
    for (const e of g.entities) { if (e === this || !e.alive) continue; if (e.type === 'car' && ahead(e.pos, 7)) {
        // Cars crossing a junction can each find the other in their path; one of the two goes first. A longer tangle
        // (three or more cars) is pushed through after waiting longer than any red light.
        const traffic = !e.driver && !e.parked;
        if (!(traffic && (this.push > 0 || (this.rank < e.rank && e.sees(this.pos, 7))))) { want = Math.min(want, e.driver ? 0 : Math.max(0, e.speed - 1)); queued ||= traffic; }
      } if (!this.chase && this.push <= 0 && e.type === 'npc' && !e.dead && ahead(e.pos, 5)) { want = 0; queued = true; } }
    if (!this.chase) want = Math.min(want, g.signals.limit(this.ta, this.tb, this.dir, Math.abs(this.dir % 2 === 0 ? this.rc[this.ta] - this.pos.x : this.rz[this.tb] - this.pos.z)));
    if (this.chase) { if (this.distTo(pl.pos) < 4.5) want = 0; } else if (!pl.vehicle && ahead(pl.pos, 7)) want = 0;
    this.waited = queued && this.speed < .5 ? this.waited + dt : 0; if (this.waited > 17) { this.push = 2.5; this.waited = 0; }
    this.speed += Math.sign(want - this.speed) * Math.min(Math.abs(want - this.speed), (want < this.speed ? 18 : 6) * dt);
    this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt;
    const l = this.lane(this.dir); if (l.x !== undefined) this.pos.x += (l.x - this.pos.x) * Math.min(1, dt * 3); if (l.z !== undefined) this.pos.z += (l.z - this.pos.z) * Math.min(1, dt * 3);
    const tx = this.rc[this.ta], tz = this.rz[this.tb]; const there = this.dir === 0 ? this.pos.x >= tx : this.dir === 2 ? this.pos.x <= tx : this.dir === 1 ? this.pos.z >= tz : this.pos.z <= tz;
    if (there) {
      this.a = this.ta; this.b = this.tb; const n = this.rc.length; const opts = [];
      for (let d = 0; d < 4; d++) { const na = this.a + DIRS[d][0], nb = this.b + DIRS[d][1]; if (na >= 0 && na < n && nb >= 0 && nb < n && (this.chase || d !== (this.dir + 2) % 4)) opts.push(d); }
      const toPlayer = (d) => Math.hypot(this.rc[this.a + DIRS[d][0]] - pl.pos.x, this.rz[this.b + DIRS[d][1]] - pl.pos.z);
      this.dir = this.chase ? opts.reduce((best, d) => (toPlayer(d) < toPlayer(best) ? d : best)) : pick(opts); this.ta = this.a + DIRS[this.dir][0]; this.tb = this.b + DIRS[this.dir][1];
    }
    this.yaw += angDiff(this.yaw, DIR_YAW[this.dir]) * Math.min(1, dt * 4); this.pos.y = GY + 1;
  }
  // would the body at (x, z) facing `yaw` be inside a wall, the sea or off the map?
  stuckAt(x, z, yaw) {
    const w = this.g.world, fx = Math.sin(yaw), fz = Math.cos(yaw);
    return HULL.some(([lx, lz]) => { const px = x - fz * lx + fx * lz, pz = z + fx * lx + fz * lz; return px < 2 || pz < 2 || px > W - 2 || pz > D - 2 || w.isLiquid(Math.floor(px), SEA, Math.floor(pz)) || this.groundAt(px, pz) > this.pos.y + 1.05; });
  }
  // if it has ended up in a wall anyway, ease it out to the nearest clear spot
  free() {
    if (!this.stuckAt(this.pos.x, this.pos.z, this.yaw)) return;
    for (let r = .25; r <= 5; r += .25) for (let i = 0; i < 16; i++) {
      const x = this.pos.x + Math.sin(i * Math.PI / 8) * r, z = this.pos.z + Math.cos(i * Math.PI / 8) * r;
      if (!this.stuckAt(x, z, this.yaw)) { this.pos.x = x; this.pos.z = z; this.speed = 0; return; }
    }
  }
  driveUpdate(dt) {
    this.free();
    const g = this.g, inp = g.player.input, w = g.world; const fwd = (inp.w ? 1 : 0) - (inp.s ? 1 : 0); const steer = (inp.a ? 1 : 0) - (inp.d ? 1 : 0);
    const max = (inp.shift ? 30 : 22) * (g.cheat.fast ? 1.8 : 1); if (fwd > 0) this.speed += (this.speed < 0 ? 28 : 12) * dt; else if (fwd < 0) this.speed -= (this.speed > 0 ? 28 : 8) * dt; else this.speed *= Math.max(0, 1 - .8 * dt);
    if (inp.space) this.speed *= Math.max(0, 1 - 4 * dt); this.speed = Math.max(-8, Math.min(max, this.speed)); if (Math.abs(this.speed) < .05 && !fwd) this.speed = 0;
    const turned = this.yaw + steer * dt * 1.7 * Math.min(1, Math.abs(this.speed) / 4) * Math.sign(this.speed || 1);
    if (steer && !this.stuckAt(this.pos.x, this.pos.z, turned)) this.yaw = turned; // never swing a corner into a wall
    const f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const nx = this.pos.x + f.x * this.speed * dt, nz = this.pos.z + f.z * this.speed * dt;
    let gy = 0, edge = false; const r = new V(-f.z, 0, f.x);
    const steps = Math.max(1, Math.ceil(Math.abs(this.speed * dt) / .8));
    for (let i = 1; i <= steps; i++) for (const [lx, lz] of HULL) {
      const k = this.speed * dt * i / steps, x = this.pos.x + f.x * k + r.x * lx + f.x * lz, z = this.pos.z + f.z * k + r.z * lx + f.z * lz; gy = Math.max(gy, this.groundAt(x, z));
      // cars stop at the waterline and at the edge of the map
      edge ||= x < 2 || z < 2 || x > W - 2 || z > D - 2 || w.isLiquid(Math.floor(x), SEA, Math.floor(z));
    }
    // another car is as solid as a wall; driving out of an overlap is always allowed
    let other = null;
    for (let i = 1; i <= steps && !other; i++) {
      const x = this.pos.x + (nx - this.pos.x) * i / steps, z = this.pos.z + (nz - this.pos.z) * i / steps;
      for (const e of g.entities) {
        if (e === this || e.type !== 'car' || !e.alive || Math.abs(e.pos.y - this.pos.y) > 1.6) continue;
        const next = overlap(x, z, this.yaw, e); if (next && next.depth > (overlap(this.pos.x, this.pos.z, this.yaw, e)?.depth || 0) + .001) { other = e; break; }
      }
    }
    // posts stop a car too
    let post = false;
    for (const p of g.signals.poles.list) {
      if (p.gone || Math.abs(p.x - nx) > 5 || Math.abs(p.z - nz) > 5) continue;
      const now = poleDepth(this.pos.x, this.pos.z, this.yaw, p); let hit = false;
      for (let i = 1; i <= steps && !hit; i++) hit = poleDepth(this.pos.x + (nx - this.pos.x) * i / steps, this.pos.z + (nz - this.pos.z) * i / steps, this.yaw, p) > now + .001;
      if (!hit) continue;
      if (Math.abs(this.speed) < 6) { post = true; continue; } // only nudged
      const way = Math.sign(this.speed); g.signals.poles.knock(p, f.x * way, f.z * way); this.speed *= .7;
      g.audio.sfx('hit', this.pos); g.shake(.25); g.fx.burst(new V(p.x, GY + 2, p.z), 10, 0x999999, { speed: 4 });
    }
    if (other) { // shunt it, and bounce off
      const push = this.speed * .06; if (!w.boxCollides(other.pos.x + f.x * push, other.pos.y, other.pos.z + f.z * push, other.w, other.h)) { other.pos.x += f.x * push; other.pos.z += f.z * push; other.sync(); }
      if (Math.abs(this.speed) > 6) { g.audio.sfx('hit', this.pos); g.shake(.25); if (Math.abs(this.speed) > 14) g.player.hurt(8, null, 0, true); g.fx.burst(this.pos, 8, 0x999999, { speed: 3 }); }
      this.speed = -this.speed * .25; gy = this.pos.y;
    }
    else if (gy > this.pos.y + 1.05 || edge || post) { if (Math.abs(this.speed) > 6) { g.audio.sfx('hit', this.pos); g.shake(.25); if (Math.abs(this.speed) > 14) g.player.hurt(8, null, 0, true); g.fx.burst(this.pos, 8, 0x999999, { speed: 3 }); } this.speed = -this.speed * .25; gy = this.pos.y; } // a blocked car must not creep up what it hit
    else { this.pos.x = nx; this.pos.z = nz; }
    if (gy > this.pos.y) this.pos.y += Math.min(gy - this.pos.y, 8 * dt + (gy - this.pos.y) * .3); else this.pos.y += Math.max(gy - this.pos.y, -20 * dt);
    // run into people
    if (Math.abs(this.speed) > 7) for (const e of g.entities) { if (!e.alive || !e.hittable || Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > 2.3 || Math.abs(e.pos.y - this.pos.y) > 2) continue; e.hurt(Math.abs(this.speed) * 3, this.pos); g.audio.sfx('hit', e.pos); }
    g.audio.setEngine(Math.min(1, Math.abs(this.speed) / 26), Math.max(0, fwd));
    if (inp.horn && this.hornT <= 0) { this.hornT = .5; g.audio.sfx('horn', this.pos); }
  }
}

// The story jobs come first, in order; after that the desk hands out random ones.
const STORY = [
  { type: 'delivery', intro: 'New in town? Good. Run this package across the city.' },
  { type: 'taxi', intro: 'A club owner needs a ride. Find a car.' },
  { type: 'takedown', intro: 'A man in a red shirt has been robbing our couriers. Deal with him.' },
  { type: 'delivery', intro: 'This one is urgent. Do not stop for coffee.' },
  { type: 'heat', intro: 'I need the police busy. Earn two stars, then lose them.' },
  { type: 'taxi', intro: 'Last job: drive the boss to the meeting. Big money.', bonus: 1000 },
];

export class CityManager {
  constructor(g) { this.g = g; this.mission = null; this.cooldown = 0; this.income = 0; this.beam = null; this.statics = []; this.labels = []; }

  populate() {
    const g = this.g, m = g.meta; g.signals = new Signals(g);
    for (const c of m.city.clerks) { const e = new Shopkeeper(g, c.keeper.x, GY + 1, c.keeper.z, c.name, 0x44566c, c.face); e.interactLabel = 'Talk to the receptionist'; e.interact = () => g.ui.say(c.name, pick(['Welcome! Take a seat.', 'The mission desk in the plaza pays well.', 'Lovely sunset from the upper floors.'])); g.addEntity(e); }
    for (const l of m.city.labels) { const s = makeLabel(l.text, { scale: l.scale, glow: l.glow }); s.position.set(l.x + .5, l.y, l.z + .5); g.scene.add(s); this.labels.push(s); }
    m.city.shops.forEach((s, i) => g.addEntity(new Shopkeeper(g, s.keeper.x, GY + 1, s.keeper.z, s.name, [0xff8844, 0x44aaff, 0x66dd66][i % 3], s.face)));
    const pl = m.city.plaza; g.addEntity(new Dancer(g, pl.x - 3.5, GY + 1, pl.z + 1.5, 1.2)); g.addEntity(new Dancer(g, pl.x + 4.5, GY + 1, pl.z + 1.5, -1.2)); g.addEntity(new MissionGiver(g, pl.boardX + .5, GY + 1, pl.boardZ - .2));
    for (const h of m.city.houses) {
      if (h.home) continue; // the family apartment is not for sale
      if (h.bed) this.statics.push({ pos: new V(h.bed.x, GY + 1, h.bed.z), interactLabel: 'Rest on the bed', interact: () => { if (!g.player.owned.has(h.id)) g.ui.toast('Buy this house first — the sign is at the door.', 'warn'); else g.sleep(); } });
      this.statics.push({ pos: new V(h.door.x + .5, GY + 1, h.door.z + .5), house: h, get interactLabel() { return g.player.owned.has(h.id) ? (g.env.isNight ? `${h.name}: Sleep until morning` : `${h.name}: Set as home`) : `Buy ${h.name} — $${h.price}`; }, interact: () => this.houseInteract(h) });
    }
    for (let i = 0; i < PEOPLE; i++) this.spawnWalker(m.spawn, 4);
    for (let i = 0; i < TRAFFIC_MAX; i++) this.spawnTraffic(m.spawn);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 80, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false, fog: false })); this.beam.visible = false; g.scene.add(this.beam);
  }

  // traffic and walkers live around the player: the city is far too big to fill all at once
  spawnTraffic(at = this.g.player.pos, min = 0) {
    const g = this.g, rc = g.meta.city.roadCenters, size = rc.length; const near = (v, base) => Math.max(0, Math.min(size - 1, Math.round((v - base - 3.5) / 24) + ((Math.random() * 7) | 0) - 3));
    let a = 0, b = 0; for (let tries = 0; tries < 8; tries++) { a = near(at.x, rc[0] - 3.5); b = near(at.z, g.meta.city.roadZ[0] - 3.5); if (Math.hypot(rc[a] - at.x, g.meta.city.roadZ[b] - at.z) >= min) break; }
    const opts = []; for (let d = 0; d < 4; d++) { const na = a + DIRS[d][0], nb = b + DIRS[d][1]; if (na >= 0 && na < size && nb >= 0 && nb < size) opts.push(d); }
    const c = new Car(g, a, b, pick(opts), pick(TRAFFIC)); const x = c.pos.x, z = c.pos.z, from = rand(0, 16);
    // never on top of another car: try further along the road, and give up until later if it is full
    let free = false;
    for (let i = 0; i < 4 && !free; i++) {
      const along = (from + i * 6) % 20; c.pos.x = x + DIRS[c.dir][0] * along; c.pos.z = z + DIRS[c.dir][1] * along;
      free = !g.entities.some((e) => e.type === 'car' && e.alive && Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < 7);
    }
    c.alive = free; g.addEntity(c); return c;
  }
  spawnWalker(at, min) {
    const lines = this.g.meta.city.lines, along = (v) => lines.map((l, i) => [l, i]).filter(([l]) => Math.abs(l - v) < 55).map(([, i]) => i);
    const xs = along(at.x), zs = this.g.meta.city.linesZ.map((l, i) => [l, i]).filter(([l]) => Math.abs(l - at.z) < 55).map(([, i]) => i); if (!xs.length || !zs.length) return;
    for (let tries = 0; tries < 6; tries++) { const a = pick(xs), b = pick(zs); if (Math.hypot(lines[a] - at.x, this.g.meta.city.linesZ[b] - at.z) >= min) { this.g.addEntity(new Pedestrian(this.g, a, b)); return; } }
  }

  houseInteract(h) {
    const g = this.g, p = g.player;
    if (!p.owned.has(h.id)) { if (p.money < h.price) { g.ui.toast(`Not enough money. ${h.name} costs $${h.price}.`, 'warn'); g.audio.sfx('error'); return; } p.money -= h.price; p.owned.add(h.id); p.home = { x: h.spawn.x, y: GY + 1, z: h.spawn.z }; g.audio.sfx('levelup'); g.ui.toast(`🏠 You bought ${h.name}! It's now your home and earns $25/min.`, 'good'); g.ui.refreshHUD(); return; }
    p.home = { x: h.spawn.x, y: GY + 1, z: h.spawn.z }; if (g.env.isNight) g.sleep(); else g.ui.toast('Home set. Come back at night to sleep.', 'info');
  }

  // ------------------------------------------------------------- missions
  talkDispatcher() {
    const g = this.g, ui = g.ui;
    if (g.player.stats.act < 6 && !this.mission) return ui.say('Dispatcher', 'Settle your business at home first, Carter.');
    if (this.mission) return ui.say('Dispatcher', `Keep going: ${this.mission.text}`);
    if (this.cooldown > 0) return ui.say('Dispatcher', `Come back in ${Math.ceil(this.cooldown)}s — I'm sorting new jobs.`);
    this.newMission(); ui.say('Dispatcher', this.mission.intro || this.mission.text);
  }
  newMission() {
    const g = this.g; const bl = g.meta.city.buildings.filter((b) => b.type !== 'park'); const pl = g.player.pos;
    const step = STORY[g.player.stats.story]; const type = step ? step.type : pick(['delivery', 'taxi', 'takedown', 'heat']);
    const far = () => { const c = bl.filter((b) => Math.hypot(b.door.x - pl.x, b.door.z - pl.z) > 40); return pick(c.length ? c : bl); };
    const b = far(); const d = Math.hypot(b.door.x - pl.x, b.door.z - pl.z); let m;
    if (type === 'delivery') m = { type, text: `📦 Deliver the package to ${b.name}.`, target: { x: b.door.x + .5, z: b.door.z + .5, r: 3.5 }, reward: Math.round(80 + d * 1.5), time: d / 3 + 40 };
    else if (type === 'taxi') m = { type, text: `🚕 Drive a car to ${b.name} (arrive in the car).`, target: { x: b.door.x + .5, z: b.door.z + .5, r: 9 }, reward: Math.round(140 + d * 2), time: d / 7 + 40 };
    else if (type === 'takedown') { const thug = new Thug(g, b.door.x + .5, b.door.z + .5); g.addEntity(thug); m = { type, text: `🎯 Take down the man in the red shirt near ${b.name}.`, thug, reward: 260 }; }
    else m = { type, text: '🚨 Get two wanted stars, then lose them.', reward: 350, hot: false };
    if (step) { m.story = true; m.intro = `${step.intro} ${m.text}`; m.reward += step.bonus || 0; }
    this.mission = m; if (m.time) m.timeLeft = m.time; g.audio.sfx('mission'); g.ui.toast('New mission: ' + m.text, 'mission'); g.ui.refreshMission();
  }
  onTakedown(thug) { if (this.mission && this.mission.thug === thug) { if (this.mission.type === 'story') this.storyDone(); else this.complete(); } }
  storyDone() { const m = this.mission; this.mission = null; this.g.audio.sfx('levelup'); this.g.ui.refreshMission(); m.done(); }
  onEscaped() { if (this.mission && this.mission.type === 'heat' && this.mission.hot) this.complete(); }
  complete() {
    const m = this.mission, g = this.g; g.player.addMoney(m.reward); g.audio.sfx('levelup'); g.ui.banner('MISSION PASSED', `+$${m.reward}`, '#ffd23a');
    g.player.stats.missions++; if (m.story) g.player.stats.story++; this.mission = null; this.cooldown = 8; g.ui.refreshMission();
  }
  fail(why) { if (!this.mission || this.mission.type === 'story') return; // story objectives survive dying
    if (this.mission.thug) this.mission.thug.alive = false; this.g.ui.toast('✖ Mission failed: ' + why, 'warn'); this.g.audio.sfx('error'); this.mission = null; this.cooldown = 8; this.g.ui.refreshMission(); }
  reset() { if (this.mission && this.mission.thug) this.mission.thug.alive = false; this.g.signals?.poles.reset(); this.mission = null; this.cooldown = 0; }

  // Nobody walks through a car or stands inside somebody else.
  separate(dt) {
    const g = this.g, p = g.player, people = [], cars = [];
    if (p.alive && !p.vehicle && !p.jack) people.push(p);
    for (const e of g.entities) { if (!e.alive || e.dead) continue; if (e.type === 'car') cars.push(e); else if (['npc', 'cop', 'thug', 'dancer', 'shopkeeper', 'missiongiver', 'actor'].includes(e.type)) people.push(e); }
    const fixed = (e) => e.type === 'actor' || e.type === 'dancer' || e.type === 'shopkeeper' || e.type === 'missiongiver';
    const move = (e, dx, dz) => { if (g.world.boxCollides(e.pos.x + dx, e.pos.y, e.pos.z + dz, e.w, e.h)) return; e.pos.x += dx; e.pos.z += dz; };
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const a = people[i], b = people[j]; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), gap = .75;
      if (d >= gap || Math.abs(a.pos.y - b.pos.y) > 1.5 || (fixed(a) && fixed(b))) continue;
      const nx = d > .001 ? dx / d : 1, nz = d > .001 ? dz / d : 0, share = (gap - d) * (fixed(a) || fixed(b) ? 1 : .5);
      // apart, and a little to one side, so two walkers meeting head-on get round each other
      if (!fixed(a)) move(a, (-nx + nz) * share, (-nz - nx) * share); if (!fixed(b)) move(b, (nx - nz) * share, (nz + nx) * share);
    }
    for (const e of people) {
      if (fixed(e)) continue;
      for (const c of cars) {
        const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3 || Math.abs(e.pos.y - c.pos.y) > 1.4) continue;
        const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw); const side = dx * cos - dz * sin, along = dx * sin + dz * cos; // in the car's own frame
        const overSide = 1.15 - Math.abs(side), overAlong = 2.2 - Math.abs(along); if (overSide <= 0 || overAlong <= 0) continue;
        if (overSide < overAlong) {
          const k = overSide * (Math.sign(side) || 1); move(e, cos * k, -sin * k);
          // a walker heading into the flank slides to the nearer end and goes round
          if (e !== p) { const s = 2 * dt * (Math.sign(along) || 1); move(e, sin * s, cos * s); }
        }
        else {
          const k = overAlong * (Math.sign(along) || 1); move(e, sin * k, cos * k);
          // walkers blocked at the bumper edge round the car, so neither waits for the other for ever
          if (e !== p) { const s = 2 * dt * (Math.sign(side) || 1); move(e, cos * s, -sin * s); }
        }
      }
    }
    for (const e of people) if (e !== p) e.group.position.copy(e.pos);
    // anything that still ends up inside a car (police, a shunted or parked one) is eased out. Ordinary traffic is left
    // to its own right of way: pushing it apart would jam the junctions.
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j]; if (Math.abs(a.pos.y - b.pos.y) > 1.6) continue;
      if (![a, b].some((c) => c.driver || c.parked || c.chase)) {
        // two going the same way must not merge into one: hold the one behind until there is room
        if (a.dir !== b.dir) continue; const inside = overlap(a.pos.x, a.pos.z, a.yaw, b); if (!inside) continue;
        const [fx, fz] = DIRS[a.dir], lead = (a.pos.x - b.pos.x) * fx + (a.pos.z - b.pos.z) * fz; const rear = lead < -.01 || (lead <= .01 && a.rank > b.rank) ? a : b;
        const back = Math.min(inside.depth, 8 * dt); move(rear, -fx * back, -fz * back); rear.speed = 0; rear.sync(); continue;
      }
      const hit = overlap(a.pos.x, a.pos.z, a.yaw, b); if (!hit) continue;
      const share = a.driver ? 0 : b.driver ? 1 : .5; // the car you are driving stays put
      move(a, hit.x * hit.depth * share, hit.z * hit.depth * share); move(b, -hit.x * hit.depth * (1 - share), -hit.z * hit.depth * (1 - share)); a.sync(); b.sync();
    }
  }

  update(dt) {
    const g = this.g, p = g.player; this.separate(dt); g.signals.update(dt); this.cooldown = Math.max(0, this.cooldown - dt);
    if (p.owned.size) { this.income += dt; if (this.income >= 60) { this.income = 0; p.addMoney(25 * p.owned.size); g.ui.toast(`🏠 Property income: +$${25 * p.owned.size}`, 'info'); } }
    // name signs step out of the way instead of filling the screen when the camera is right next to them
    for (const s of this.labels) s.visible = s.position.distanceTo(g.camera.position) > 7;
    const m = this.mission; this.beam.visible = false;
    if (m) {
      if (m.timeLeft !== undefined) { m.timeLeft -= dt; if (m.timeLeft <= 0) return this.fail('time ran out'); }
      if (m.type === 'heat' && g.police.level >= 2) m.hot = true;
      const mark = m.thug ? { x: m.thug.pos.x, z: m.thug.pos.z } : m.target;
      if (mark) {
        this.beam.visible = true; this.beam.position.set(mark.x, GY + 43, mark.z); this.beam.material.opacity = .25 + Math.sin(performance.now() * .005) * .1;
        m.mark = mark; m.dist = Math.hypot(p.pos.x - mark.x, p.pos.z - mark.z);
        if (m.target && m.dist < m.target.r && Math.abs(p.pos.y - GY) < 6 && ((m.type !== 'taxi' && !m.needCar) || p.vehicle)) { if (m.type === 'story') this.storyDone(); else this.complete(); }
      }
    }
    // people and cars far out of sight are hidden and not animated
    if (g.frame % 30 === 0) for (const e of g.entities) if (['shopkeeper', 'missiongiver', 'dancer'].includes(e.type)) { e.far = e.distTo(p.pos) > 70; e.group.visible = !e.far; }
    // keep the streets around the player populated
    if (g.frame % 60 === 0) {
      const cars = g.entities.filter((e) => e.type === 'car'); const stale = cars.filter((c) => !c.driver && !c.chase && c.distTo(p.pos) > (c.parked || c.kind === 'police' ? 60 : 110)); stale.forEach((c) => { c.alive = false; });
      for (let i = cars.filter((c) => !c.chase).length - stale.length, k = 0; i < TRAFFIC_MAX && k < 4; i++, k++) this.spawnTraffic(p.pos, 45);
      const walkers = g.entities.filter((e) => e.type === 'npc'); const gone = walkers.filter((e) => e.distTo(p.pos) > 85); gone.forEach((e) => { e.alive = false; });
      for (let i = walkers.length - gone.length, k = 0; i < PEOPLE && k < 5; i++, k++) this.spawnWalker(p.pos, 30);
    }
  }
}
