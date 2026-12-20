// Wanted level: crimes add stars, police cars and officers hunt you, and you shake them off by staying out of reach.
import * as THREE from 'three';
import { GY, inBounds } from './world.js';
import { Human } from './entities.js';
import { Car } from './city.js';

const V = THREE.Vector3;
const OFFICER = { parts: { hair: 'hair_short', top: 'top_long', bottom: 'bottom_trousers', boots: 'boots_low', hat: 'hat_cap' }, colors: { skin: 0xd8a478, hair: 0x2a1a10, shirt: 0x1f3a8a, trousers: 0x141c3a, boots: 0x0c0c0e, hat: 0x141c3a, linen: 0x8fb2ff, belt: 0x0c0c0e } };

export class Cop extends Human {
  constructor(g, x, z) { super(g, OFFICER, 60); this.type = 'cop'; this.pos.set(x, GY + 1, z); this.shootT = 1.5; }
  onHurt() { this.g.police.crime(1); }
  die() { super.die(); this.g.police.crime(1); }
  update(dt) {
    if (this.fallen(dt)) return; const g = this.g, pl = g.player; const level = g.police.level;
    const d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); let speed = 0; this.shootT -= dt;
    if (!level) { this.alive = d < 30; this.vel.x *= .8; this.vel.z *= .8; }
    else if (d > (level >= 2 ? 11 : 1.5)) { speed = 4.6; this.walk(dt, pl.pos.x, pl.pos.z, speed); }
    else { this.vel.x = this.vel.z = 0; this.yaw = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); }
    this.physics(dt, { autoJump: true });
    if (level >= 2 && pl.alive && d < 28 && this.shootT <= 0) {
      const from = new V(this.pos.x, this.pos.y + 1.4, this.pos.z), to = pl.eyePos().setY(pl.pos.y + 1.1); const dir = to.clone().sub(from); const len = dir.length(); dir.normalize();
      if (!g.world.raycast(from, dir, len)) { // line of sight
        this.shootT = 1.6 - level * .15; g.audio.sfx('gun', this.pos); g.tracer(from.addScaledVector(dir, .7), to);
        if (Math.random() < Math.max(.15, .65 - d * .018) * (pl.vehicle ? .4 : 1)) pl.hurt(6, this.pos);
      }
    }
    this.animate(dt, speed, level >= 2 ? 'Aim' : 'Idle'); this.sync();
  }
}

export class Police {
  constructor(g) { this.g = g; this.level = 0; this.clear = 0; this.bustT = 0; this.sirenT = 0; this.spawnT = 0; this.cool = 0; }

  crime(n) {
    if (this.g.godMode || this.g.cheat.noCops || this.cool > 0) return; const before = this.level; this.level = Math.min(5, this.level + n); this.clear = 0; this.cool = 1.2;
    if (!before) { this.g.ui.toast('🚨 You are wanted! Get away from the police to lose your stars.', 'warn'); this.g.audio.sfx('siren'); }
    this.g.ui.refreshHUD();
  }
  reset() {
    this.level = 0; this.clear = 0; this.bustT = 0;
    for (const e of this.g.entities) { if (e.type === 'cop') e.alive = false; if (e.type === 'car') e.chase = false; }
    this.g.ui.refreshHUD();
  }

  update(dt) {
    const g = this.g, pl = g.player; this.cool -= dt; if (!this.level || !pl.alive) return;
    const cars = g.entities.filter((e) => e.type === 'car' && e.chase && !e.driver), cops = g.entities.filter((e) => e.type === 'cop' && !e.dead);
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 2.5;
      if (cars.length < Math.min(3, this.level)) this.spawnCar();
      if (cops.length < Math.min(5, this.level + 1)) this.spawnCop();
      for (const c of cops) if (c.distTo(pl.pos) > 60) c.alive = false;
    }
    let near = 999, grab = false;
    for (const e of cars.concat(cops)) { const d = e.distTo(pl.pos); near = Math.min(near, d); if (d < (e.type === 'car' ? 4.5 : 1.9) && (!pl.vehicle || Math.abs(pl.vehicle.speed) < 2)) grab = true; }
    this.sirenT -= dt; if (this.sirenT <= 0 && cars.length) { this.sirenT = 2.2; g.audio.sfx('siren', cars[0].pos); }
    this.bustT = grab ? this.bustT + dt : 0; if (this.bustT > 2) return this.busted();
    this.clear = near > 32 ? this.clear + dt : 0;
    if (this.clear > 12) { this.reset(); g.ui.toast('✔ You lost the police.', 'good'); g.audio.sfx('levelup'); g.city.onEscaped(); }
  }

  spawnCar() {
    const g = this.g, rc = g.meta.city.roadCenters, rz = g.meta.city.roadZ, pl = g.player.pos; const spots = [];
    for (let a = 0; a < rc.length; a++) for (let b = 0; b < rc.length; b++) { const d = Math.hypot(rc[a] - pl.x, rz[b] - pl.z); if (d > 30 && d < 75) spots.push([a, b]); }
    if (!spots.length) return; const [a, b] = spots[(Math.random() * spots.length) | 0];
    const car = new Car(g, a, b, a + 1 < rc.length ? 0 : 2, 'police'); car.chase = true; g.addEntity(car);
  }
  spawnCop() {
    const g = this.g, pl = g.player.pos;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, d = 20 + Math.random() * 14, x = pl.x + Math.cos(a) * d, z = pl.z + Math.sin(a) * d;
      if (!inBounds(x, z) || g.world.boxCollides(x, GY + 1, z, .6, 1.8) || g.world.solid(Math.floor(x), GY + 5, Math.floor(z)) || g.world.isLiquid(Math.floor(x), GY, Math.floor(z))) continue;
      g.addEntity(new Cop(g, x, z)); return;
    }
  }
  busted() {
    const g = this.g, p = g.player; const fine = Math.min(Math.floor(p.money), 100 * this.level); p.money -= fine; p.stats.busted++;
    if (p.vehicle) p.exitCar(); this.reset(); g.ui.banner('BUSTED', `You paid a $${fine} fine`, '#5ab0ff'); g.audio.sfx('error'); g.city.fail('you were arrested');
    g.travel('city');
  }
}
