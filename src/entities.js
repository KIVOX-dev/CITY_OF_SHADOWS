import * as THREE from 'three';
import { W, D, GY } from './world.js';
import { makePerson, randomLook } from './people.js';

const V = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
export const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Entity {
  constructor(g, { w = .6, h = 1.8 } = {}) {
    this.g = g; this.pos = new V(); this.vel = new V(); this.w = w; this.h = h; this.group = new THREE.Group(); this.alive = true;
    this.hp = 40; this.onGround = false; this.hittable = false; this.yaw = 0; this.inWater = false; this.type = 'entity';
    g.scene.add(this.group);
  }
  physics(dt, { gravity = 28, autoJump = false } = {}) {
    const w = this.g.world, p = this.pos, v = this.vel;
    this.inWater = w.isLiquid(Math.floor(p.x), Math.floor(p.y + .4), Math.floor(p.z));
    v.y -= gravity * (this.inWater ? .2 : 1) * dt;
    if (this.inWater) { const k = Math.max(0, 1 - 3 * dt); v.x *= k; v.z *= k; v.y *= k; }
    if (v.y < -50) v.y = -50;
    let blocked = false;
    const nx = p.x + v.x * dt; if (!w.boxCollides(nx, p.y, p.z, this.w, this.h)) p.x = nx; else { v.x = 0; blocked = true; }
    const nz = p.z + v.z * dt; if (!w.boxCollides(p.x, p.y, nz, this.w, this.h)) p.z = nz; else { v.z = 0; blocked = true; }
    if (blocked && autoJump && this.onGround) v.y = 9;
    const ny = p.y + v.y * dt; this.onGround = false;
    if (!w.boxCollides(p.x, ny, p.z, this.w, this.h)) p.y = ny;
    else { if (v.y < 0) { p.y = Math.floor(ny) + 1; this.onGround = true; } else p.y = Math.floor(ny + this.h) - this.h - .001; v.y = 0; }
    p.x = Math.max(.5, Math.min(W - .5, p.x)); p.z = Math.max(.5, Math.min(D - .5, p.z));
    if (p.y < -20) this.onVoid && this.onVoid();
  }
  sync() { this.group.position.copy(this.pos); this.group.rotation.y = this.yaw; }
  dispose() { this.g.scene.remove(this.group); }
  distTo(p) { return Math.hypot(this.pos.x - p.x, this.pos.y - p.y, this.pos.z - p.z); }
  update() { }
}

// A person on foot who can be hurt and falls over.
export class Human extends Entity {
  constructor(g, look, hp = 40) {
    super(g, { w: .6, h: 1.8 }); this.hittable = true; this.hp = hp; this.dead = 0; this.hurtCool = 0;
    this.model = makePerson(look); this.group.add(this.model.group);
  }
  hurt(dmg, from) {
    if (this.dead || this.hurtCool > 0) return; this.hurtCool = .08; this.hp -= dmg;
    this.g.fx.burst(new V(this.pos.x, this.pos.y + 1.2, this.pos.z), 6, 0xcc2222, { speed: 2, life: .4 });
    this.onHurt(from); if (this.hp <= 0) this.die();
  }
  onHurt() { }
  die() { this.dead = .001; this.hittable = false; this.interact = null; this.vel.set(0, 0, 0); this.model.play('Die', .1, true); }
  // returns true while lying down; the body is removed after a few seconds
  fallen(dt) {
    this.hurtCool -= dt; if (!this.dead) return false; this.dead += dt; this.model.update(dt); if (this.dead > 6) this.alive = false; this.sync(); return true;
  }
  walk(dt, tx, tz, speed) {
    const want = Math.atan2(tx - this.pos.x, tz - this.pos.z); this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 8);
    this.vel.x = Math.sin(this.yaw) * speed; this.vel.z = Math.cos(this.yaw) * speed;
  }
  animate(dt, speed, idle = 'Idle') {
    this.model.play(speed > 3 ? 'Running' : speed > .4 ? 'Walking' : idle, .2);
    this.model.mixer.timeScale = speed > 3 ? speed / 5 : speed > .4 ? Math.max(.8, speed / 1.5) : 1; this.model.update(dt);
  }
}

const CHAT = ['Nice day for a walk on the shore!', 'Heard the gun shop has new stock.', 'Watch out, the cops are jumpy today.', 'Need cash? Check the mission desk.', 'The beach is west of town. Lovely at sunset.', 'Be careful driving — I love my toes.', 'Press R in a car to change the radio.', 'Rain again? Good night for the lo-fi station.', 'Somebody keeps stealing taxis around here.'];

export class Pedestrian extends Human {
  constructor(g, a, b) {
    super(g, randomLook()); this.type = 'npc'; this.lines = g.meta.city.lines; this.linesZ = g.meta.city.linesZ; this.a = a; this.b = b; this.pos.set(this.lines[a] + .5, GY + 1, this.linesZ[b] + .5);
    this.name = pick(['Alex', 'Sam', 'Riley', 'Jordan', 'Casey', 'Morgan', 'Quinn', 'Avery', 'Rowan', 'Sky']);
    this.pickTarget(); this.speed = rand(1.2, 1.8); this.pause = 0; this.talk = 0; this.panic = 0; this.interactLabel = `Talk to ${this.name}`;
  }
  pickTarget() { const opts = []; const n = this.lines.length; if (this.a > 0) opts.push([this.a - 1, this.b]); if (this.a < n - 1) opts.push([this.a + 1, this.b]); if (this.b > 0) opts.push([this.a, this.b - 1]); if (this.b < n - 1) opts.push([this.a, this.b + 1]); const [a, b] = pick(opts); this.target = { a, b }; }
  interact() { const p = this.g.player; this.talk = 3; this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.g.ui.say(this.name, pick(CHAT)); this.g.audio.sfx('ding'); this.model.play('Wave', .2, true); }
  onHurt() { this.panic = 8; this.g.police.crime(1); }
  update(dt) {
    if (this.fallen(dt)) return;
    this.talk -= dt; this.panic -= dt; const tx = this.lines[this.target.a] + .5, tz = this.linesZ[this.target.b] + .5; const d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    let speed = 0;
    if ((this.talk > 0 || this.pause > 0) && this.panic <= 0) { this.pause -= dt; this.vel.x *= .8; this.vel.z *= .8; }
    else if (d < .8) { this.a = this.target.a; this.b = this.target.b; this.pickTarget(); if (Math.random() < .25) this.pause = rand(1, 4); }
    else { speed = this.panic > 0 ? 4.5 : this.speed; this.walk(dt, tx, tz, speed); }
    this.physics(dt, { autoJump: true });
    if (!(this.talk > 0 && this.model.current === 'Wave')) this.animate(dt, speed); else this.model.update(dt);
    this.sync();
  }
}

export class Dancer extends Entity {
  constructor(g, x, y, z, face = 0) { super(g); this.type = 'dancer'; this.pos.set(x, y, z); this.yaw = face; this.model = makePerson(randomLook()); this.group.add(this.model.group); this.model.play('ThumbsUp', 0); this.model.mixer.update(Math.random() * 3); this.sync(); }
  update(dt) { this.model.update(dt); }
}

export class Shopkeeper extends Entity {
  constructor(g, x, y, z, name, tint, face = 0) {
    super(g); this.type = 'shopkeeper'; this.name = name; this.pos.set(x, y, z); this.yaw = face;
    this.model = makePerson(randomLook(tint)); this.group.add(this.model.group); this.interactLabel = `Shop: ${name}`; this.wave = 0;
  }
  interact() { this.g.audio.sfx('open'); this.g.ui.openShop(this.name); this.wave = 2; }
  update(dt) {
    const p = this.g.player; const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (d < 7) this.yaw += angDiff(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z)) * Math.min(1, dt * 5);
    this.wave -= dt; this.model.play(this.wave > 0 ? 'Wave' : 'Idle', .25); this.model.update(dt); this.sync();
  }
}

export class MissionGiver extends Shopkeeper {
  constructor(g, x, y, z) { super(g, x, y, z, 'Mission Desk', 0xffdd33, 0); this.type = 'missiongiver'; this.interactLabel = 'Talk: Dispatcher (missions)'; }
  interact() { this.g.audio.sfx('open'); this.g.city.talkDispatcher(); this.wave = 2; }
}

// A driver who has just been pulled out: hits the ground, gets up and runs.
export class Ejected extends Human {
  constructor(g, x, z, police) {
    super(g, police ? { parts: { hair: 'hair_short', top: 'top_long', bottom: 'bottom_trousers', boots: 'boots_low', hat: 'hat_cap' }, colors: { shirt: 0x1f3a8a, trousers: 0x141c3a, hat: 0x141c3a } } : randomLook());
    this.type = 'npc'; this.pos.set(x, GY + 1, z); this.downT = 1.8; this.life = 0; this.model.play('Die', .1, true);
  }
  onHurt() { this.g.police.crime(1); }
  update(dt) {
    if (this.fallen(dt)) return; this.downT -= dt; this.life += dt; const p = this.g.player.pos; let speed = 0;
    if (this.downT > 0) { this.model.update(dt); return this.sync(); }
    if (this.life < 9) { speed = 4.6; this.walk(dt, this.pos.x * 2 - p.x, this.pos.z * 2 - p.z, speed); }
    else { this.vel.x *= .8; this.vel.z *= .8; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 25) this.alive = false; }
    this.physics(dt, { autoJump: true }); this.animate(dt, speed); this.sync();
  }
}

// The mark of a "take down" job: runs away from you.
export class Thug extends Human {
  constructor(g, x, z) { super(g, { parts: { hair: 'hair_balding', beard: 'beard_short', top: 'top_long', bottom: 'bottom_trousers', boots: 'boots_tall' }, colors: { skin: 0xc68e63, hair: 0x1c1410, shirt: 0xd01f2e, trousers: 0x1c1c20, boots: 0x111111 } }, 90); this.type = 'thug'; this.pos.set(x, GY + 1, z); }
  die() { super.die(); this.g.city.onTakedown(this); }
  update(dt) {
    if (this.fallen(dt)) return; const p = this.g.player.pos; const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); let speed = 0;
    if (d < 20) { speed = 4.2; this.walk(dt, this.pos.x * 2 - p.x, this.pos.z * 2 - p.z, speed); } else { this.vel.x *= .8; this.vel.z *= .8; }
    this.physics(dt, { autoJump: true }); this.animate(dt, speed); this.sync();
  }
}
