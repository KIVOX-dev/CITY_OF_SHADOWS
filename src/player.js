import * as THREE from 'three';
import { B, BLOCKS } from './blocks.js';
import { GY } from './world.js';
import { Entity, Ejected } from './entities.js';
import { makePerson } from './people.js';
import { WEAPONS, WEAPON_ORDER } from './weapons.js';

const V = THREE.Vector3; const rand = (a, b) => a + Math.random() * (b - a);
// Alex Carter: black leather jacket, short beard
export const PLAYER_LOOK = { parts: { hair: 'hair_short', top: 'top_long', bottom: 'bottom_trousers', boots: 'boots_low', beard: 'beard_short' }, colors: { skin: 0xc68e63, hair: 0x140e0a, shirt: 0x1b1b20, trousers: 0x202634, boots: 0x101012, belt: 0x3a2a20, linen: 0xd8d2c4 } };
export const newStats = () => ({ act: 0, flags: {}, kills: 0, missions: 0, story: 0, deaths: 0, busted: 0, playTime: 0 });

// simple gun and bat shapes, built pointing along +z, in the character model's own units
function weaponModel(id) {
  const g = new THREE.Group(); const metal = new THREE.MeshLambertMaterial({ color: 0x2a2d33 }), wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2a });
  const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); };
  const box = (w, h, d, m, x, y, z) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  if (id === 'bat') add(new THREE.CylinderGeometry(.11, .055, 1.3, 10), wood, 0, .5, 0);
  else if (id === 'pistol') { box(.13, .17, .55, metal, 0, .08, .2); box(.11, .3, .15, metal, 0, -.1, 0); }
  else if (id === 'smg') { box(.15, .2, .8, metal, 0, .08, .25); box(.11, .3, .15, metal, 0, -.1, 0); box(.1, .4, .14, metal, 0, -.16, .35); }
  else if (id === 'shotgun') { box(.12, .12, 1.2, metal, 0, .1, .5); box(.14, .18, .45, wood, 0, .02, -.1); box(.12, .1, .35, wood, 0, 0, .6); }
  return g;
}

export class Player extends Entity {
  constructor(g) {
    super(g, { w: .6, h: 1.8 }); this.type = 'player';
    this.yaw = 0; this.pitch = 0; this.vehicle = null;
    this.input = { w: 0, a: 0, s: 0, d: 0, space: 0, shift: 0, ctrl: 0, horn: 0 }; this.lmb = false; this.rmb = false;
    this.eyeH = 1.62; this.view = 3; this.camDist = 3.8; this.camOrbit = 0; this.camYaw = 0; this.camIdle = 9; this.faceYaw = 0; this.promptTarget = null;
    this.atkCd = 0; this.attackT = 0; this.stepT = 0; this.bob = 0;
    this.camera = g.camera; this.camera.rotation.order = 'YXZ'; g.scene.add(this.camera);
    this.avatar = makePerson(PLAYER_LOOK); g.scene.add(this.avatar.group); this.hand = this.avatar.group.getObjectByName('handslotr'); this.weaponMesh = null; this.meshFor = 'fist';
    this.reset();
  }
  reset() {
    this.alive = true; this.hp = 100; this.armor = 0; this.money = 250; this.owned = new Set(); this.home = null;
    this.weapons = new Set(['fist']); this.ammo = { pistol: 0, smg: 0, shotgun: 0 }; this.weapon = 'fist'; this.stats = newStats(); this.sinceHurt = 0; this.invuln = 0; this.triggered = false; this.jack = null;
  }

  // ---------------------------------------------------------------- weapons and money
  select(id) { if (!this.weapons.has(id) || this.weapon === id) return; this.weapon = id; this.atkCd = .25; this.g.audio.sfx('click'); this.g.ui.refreshHUD(); }
  cycle(step) { const owned = WEAPON_ORDER.filter((w) => this.weapons.has(w)); this.select(owned[(owned.indexOf(this.weapon) + step + owned.length) % owned.length]); }
  buy(item) {
    if (this.money < item.price) return false;
    this.money -= item.price;
    if (item.heal) this.hp = Math.min(100, this.hp + item.heal);
    if (item.armor) this.armor = item.armor;
    if (item.weapon) { this.weapons.add(item.weapon); this.weapon = item.weapon; }
    if (item.ammo) this.ammo[item.weapon || item.ammoFor] += item.ammo;
    this.g.ui.refreshHUD(); return true;
  }
  addMoney(n) { this.money += n; this.g.audio.sfx('coin'); this.g.ui.refreshHUD(); this.g.ui.floatText(`+$${n}`); }

  // ---------------------------------------------------------------- damage
  hurt(dmg, from, ignoreKnock, ignoreArmor = false) {
    if (!this.alive || this.g.godMode || dmg <= 0) return; if (this.invuln > 0 && !ignoreArmor) return;
    if (!ignoreArmor && this.armor > 0) { const soak = Math.min(this.armor, dmg * .7); this.armor -= soak; dmg -= soak; }
    this.hp -= dmg; this.sinceHurt = 0; this.invuln = .25; this.g.ui.damageFlash(); this.g.audio.sfx('hurt'); this.g.shake(.18); this.g.ui.refreshHUD();
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }
  die() { if (!this.alive) return; this.alive = false; this.stats.deaths++; if (this.vehicle) this.exitCar(true); this.lmb = false; this.avatar.play('Die', .1, true); this.g.onPlayerDeath(); }

  // ---------------------------------------------------------------- vehicles
  // Walk round to the driver's door, haul the driver out, then climb in.
  carjack(car) {
    if (this.jack || car.driver) return; const g = this.g; const left = new V(Math.cos(car.yaw), 0, -Math.sin(car.yaw));
    car.speed = 0; car.parked = true; car.parkedT = 0; car.occupied = false; const police = car.kind === 'police'; car.chase = false;
    this.pos.set(car.pos.x + left.x * 1.5, GY + 1, car.pos.z + left.z * 1.5); this.vel.set(0, 0, 0); this.faceYaw = Math.atan2(-left.x, -left.z);
    const out = new Ejected(g, car.pos.x + left.x * 2.7, car.pos.z + left.z * 2.7, police); out.yaw = this.faceYaw; out.sync(); g.addEntity(out);
    g.audio.sfx('door'); g.audio.sfx('hit', car.pos); this.avatar.play('Punch', .08, true); this.jack = { car, t: .9 };
    if (police) g.police.crime(2); else if (g.entities.some((e) => (e.type === 'cop' && !e.dead) || (e.type === 'car' && e.kind === 'police' && e.occupied && e.distTo(this.pos) < 30)) || g.entities.some((e) => e !== out && e.type === 'npc' && e.distTo(this.pos) < 12)) g.police.crime(1);
  }
  enterCar(car) {
    if (car.driver) return; car.chase = false; car.occupied = false;
    this.vehicle = car; car.driver = true; car.parked = false; this.camOrbit = 0; this.pitch = 0; this.yaw = this.camYaw = car.yaw; this.avatar.group.visible = false;
    this.g.audio.startEngine(); this.g.ui.toast('🚗 WASD steer · Space brake · Shift boost · H horn · R radio · E horn · F exit', 'info'); this.g.audio.sfx('door'); this.g.radioOn();
  }
  exitCar() {
    const car = this.vehicle; if (!car) return; this.vehicle = null; car.driver = false; car.parked = true; car.parkedT = 0; this.g.audio.stopEngine();
    const r = new V(-Math.cos(car.yaw), 0, Math.sin(car.yaw)); const w = this.g.world; let placed = false;
    for (const s of [2.5, -2.5, 3.5, -3.5]) { const x = car.pos.x + r.x * s, z = car.pos.z + r.z * s; const y = GY + 1; if (!w.boxCollides(x, y, z, .6, 1.8)) { this.pos.set(x, y, z); placed = true; break; } }
    if (!placed) this.pos.set(car.pos.x, car.pos.y + 2.5, car.pos.z); this.vel.set(0, 0, 0); this.g.audio.sfx('door'); this.g.radioOff();
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.g; this.invuln -= dt; this.atkCd -= dt; this.attackT -= dt; this.sinceHurt += dt; this.stats.playTime += dt;
    if (!this.alive) { this.avatar.update(dt); this.camera.position.y += dt * .6; this.camera.lookAt(this.pos.x, this.pos.y + .3, this.pos.z); return; }
    // a little health comes back once the trouble is over
    if (this.hp < 40 && this.sinceHurt > 6) { this.hp = Math.min(40, this.hp + dt * 4); g.ui.refreshHUD(); }
    if (this.jack) {
      this.jack.t -= dt; this.avatar.group.visible = true; this.avatar.group.position.copy(this.pos); this.avatar.group.rotation.y = this.faceYaw; this.avatar.update(dt); this.updateCamera(dt); g.ui.setPrompt('');
      if (this.jack.t <= 0) { const { car } = this.jack; this.jack = null; this.enterCar(car); } return;
    }
    if (this.vehicle) { this.pos.copy(this.vehicle.pos); this.updateCamera(dt); this.updatePrompt(); return; }
    const inp = this.input; const fwd = inp.w - inp.s, str = inp.d - inp.a; const crouch = inp.ctrl && !this.inWater;
    const sprint = inp.shift && fwd > 0 && !crouch; const base = crouch ? 1.7 : sprint ? 6.8 : 4.4; const spd = (this.inWater ? base * .6 : base) * (g.cheat.fast ? 2.2 : 1);
    const f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), r = new V(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); const wish = new V().addScaledVector(f, fwd).addScaledVector(r, str); if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(spd);
    const k = Math.min(1, dt * (this.onGround ? 14 : this.inWater ? 6 : 3)); this.vel.x += (wish.x - this.vel.x) * k; this.vel.z += (wish.z - this.vel.z) * k;
    if (inp.space) { if (this.inWater) this.vel.y = Math.min(3.2, this.vel.y + 22 * dt); else if (this.onGround) { this.vel.y = g.cheat.jump ? 19 : 8.7; g.audio.sfx('jump'); this.onGround = false; } }
    this.physics(dt, { autoJump: false });
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 1.2) { this.stepT -= dt * (hs / 4.4); this.bob += dt * hs * 1.9; if (this.stepT <= 0) { this.stepT = .42; g.audio.sfx('step', null, { mat: this.groundMat(), vol: crouch ? .4 : 1 }); } }
    this.updateCamera(dt); this.updatePrompt(); this.attack(); this.updateAvatar(dt, hs);
  }
  groundMat() { const b = BLOCKS[this.g.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y - .2), Math.floor(this.pos.z))]; return b ? b.mat || 'stone' : 'stone'; }

  attack() {
    const g = this.g, w = WEAPONS[this.weapon];
    if (!this.lmb) { this.triggered = false; return; }
    if (g.uiOpen || this.atkCd > 0 || (!w.auto && !w.melee && this.triggered)) return;
    this.triggered = true; this.atkCd = w.cd; this.attackT = w.melee ? w.cd : .5;
    if (w.melee) {
      this.avatar.play(w.anim, .08, true); g.audio.sfx('swing');
      const eye = this.eyePos(); const dir = this.look().setY(0).normalize(); let best = null, bd = w.range;
      for (const e of g.entities) { if (!e.alive || !e.hittable) continue; const dx = e.pos.x - eye.x, dz = e.pos.z - eye.z, d = Math.hypot(dx, dz); if (d < bd && (dx * dir.x + dz * dir.z) / (d || 1) > .4) { best = e; bd = d; } }
      if (best) { best.hurt(w.dmg, this.pos); g.audio.sfx('hit', best.pos); if (best.dead) this.stats.kills++; }
      return;
    }
    if (this.ammo[this.weapon] <= 0) { g.audio.sfx('error'); g.ui.toast('Out of ammo — visit a shop.', 'warn'); this.atkCd = .6; return; }
    this.ammo[this.weapon]--; g.audio.sfx(w.sound, null, { throttle: 30 }); g.shake(.04); g.ui.refreshHUD();
    const muzzle = new V(this.pos.x, this.pos.y + 1.35, this.pos.z).addScaledVector(this.look(), .7);
    for (let i = 0; i < w.pellets; i++) {
      const from = this.aimOrigin(), dir = this.look(); dir.x += rand(-w.spread, w.spread); dir.y += rand(-w.spread, w.spread); dir.z += rand(-w.spread, w.spread); dir.normalize();
      const wall = g.world.raycast(from, dir, w.range); const reach = wall ? wall.dist : w.range;
      const hit = g.pickEntity(from, dir, reach, (e) => e.hittable); let d = reach;
      if (hit) { d = Math.min(reach, hit.distTo(from)); const was = hit.dead; hit.hurt(w.dmg, this.pos); if (!was && hit.dead) this.stats.kills++; }
      const end = from.clone().addScaledVector(dir, d); g.tracer(muzzle, end); if (!hit && wall) g.fx.burst(end, 3, 0xcccccc, { speed: 1.2, life: .25 });
    }
    // gunfire in town gets noticed
    if (g.zone === 'city' && g.entities.some((e) => (e.type === 'npc' || e.type === 'cop') && !e.dead && e.distTo(this.pos) < 18)) { for (const e of g.entities) if (e.type === 'npc') e.panic = 6; if (!g.police.level) g.police.crime(1); }
  }

  updateAvatar(dt, hs) {
    const a = this.avatar, w = WEAPONS[this.weapon];
    a.group.visible = this.view !== 1 && !(this.view === 3 && this.camDist < 1); a.group.position.copy(this.pos);
    // face where you run; face the crosshair while attacking or aiming
    const aiming = this.lmb || this.rmb || this.attackT > 0; const want = aiming ? this.yaw : hs > .6 ? Math.atan2(this.vel.x, this.vel.z) : this.faceYaw;
    const turn = Math.atan2(Math.sin(want - this.faceYaw), Math.cos(want - this.faceYaw)); this.faceYaw += turn * Math.min(1, dt * 12); a.group.rotation.y = this.faceYaw;
    if (!(w.melee && this.attackT > 0)) a.play(!this.onGround && !this.inWater ? 'Jump' : hs > 5 ? 'Running' : hs > .6 ? 'Walking' : !w.melee && aiming ? w.anim : 'Idle', .15);
    a.update(dt);
    if (this.meshFor !== this.weapon) { if (this.weaponMesh) this.weaponMesh.removeFromParent(); this.meshFor = this.weapon; this.weaponMesh = this.weapon === 'fist' ? null : weaponModel(this.weapon); if (this.weaponMesh) this.hand.add(this.weaponMesh); }
    if (this.weaponMesh) {
      // keep the gun level and pointing where the character faces, whatever the wrist is doing
      a.group.updateMatrixWorld(true); const hand = this.hand.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.weaponMesh.quaternion.copy(hand).multiply(a.group.quaternion); if (this.weapon === 'bat' && this.attackT > 0) this.weaponMesh.rotateX(Math.PI * .5 * Math.sin((1 - this.attackT / w.cd) * Math.PI));
    }
  }

  // ---------------------------------------------------------------- camera
  eyePos(out = new V()) { return out.set(this.pos.x, this.pos.y + (this.input.ctrl ? Math.min(1.4, this.eyeH) : this.eyeH), this.pos.z); }
  look(out = new V()) { const cp = Math.cos(this.pitch); return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp); }
  updateCamera(dt) {
    const cam = this.camera, g = this.g; cam.rotation.order = 'YXZ';
    if (this.vehicle) {
      // chase camera: the mouse orbits the car, then it swings back behind once you drive on
      const c = this.vehicle; const moved = this.yaw - this.camYaw;
      if (Math.abs(moved) > 1e-5) { this.camOrbit += moved; this.camIdle = 0; } else this.camIdle += dt;
      this.camOrbit = Math.atan2(Math.sin(this.camOrbit), Math.cos(this.camOrbit));
      if (this.camIdle > 1.2 && Math.abs(c.speed) > 1) this.camOrbit *= Math.max(0, 1 - 2.5 * dt);
      this.yaw = this.camYaw = c.yaw + this.camOrbit;
      const around = this.yaw + (g.lookBack ? Math.PI : 0);
      const elev = Math.max(.08, Math.min(1.2, .3 - this.pitch * .7)); const dist = 8.5 + Math.abs(c.speed) * .05;
      const target = new V(c.pos.x, c.pos.y + 1.6, c.pos.z);
      const back = new V(-Math.sin(around) * Math.cos(elev), Math.sin(elev), -Math.cos(around) * Math.cos(elev));
      const hit = g.world.raycast(target, back, dist); const d = hit ? Math.max(1.5, hit.dist - .4) : dist;
      cam.position.lerp(target.clone().addScaledVector(back, d), Math.min(1, dt * 10)); cam.lookAt(target);
      return;
    }
    const eye = this.eyePos(); const bobY = this.onGround ? Math.sin(this.bob * 2) * .035 * Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 4) : 0;
    if (this.view === 1) { cam.position.set(eye.x, eye.y + bobY, eye.z); cam.rotation.y = this.yaw + Math.PI; cam.rotation.x = this.pitch; return; }
    const dir = this.look(); let off; const indoors = this.g.world.get(Math.floor(this.pos.x), GY + 5, Math.floor(this.pos.z)) === B.BARRIER; let far = indoors ? 2.4 : 3.8;
    if (this.view === 3) {
      // over the right shoulder, closer while aiming
      if (this.rmb && !WEAPONS[this.weapon].melee) far = 2.2;
      off = dir.clone().multiplyScalar(-far); off.x += -Math.cos(this.yaw) * .75; off.z += Math.sin(this.yaw) * .75; off.y += .25;
    } else off = dir.clone().multiplyScalar(far).add(new V(0, .3, 0));
    const len = off.length(); off.divideScalar(len);
    const hit = g.world.raycast(eye, off, len + .3); const clear = hit ? Math.max(.4, hit.dist - .3) : len;
    this.camDist = clear < this.camDist ? clear : this.camDist + (clear - this.camDist) * Math.min(1, dt * 6);
    cam.position.copy(eye).addScaledVector(off, this.camDist);
    if (this.view === 3) { cam.rotation.y = this.yaw + Math.PI; cam.rotation.x = this.pitch; } else { cam.rotation.y = this.yaw; cam.rotation.x = -this.pitch; }
  }
  // Where shots start: the point on the crosshair's line that is level with the player, so what you see is what you hit.
  aimOrigin() {
    const eye = this.eyePos(); if (this.view !== 3 || this.vehicle) return eye;
    const dir = this.look(); const t = Math.max(0, eye.clone().sub(this.camera.position).dot(dir));
    return this.camera.position.clone().addScaledVector(dir, t);
  }

  // ---------------------------------------------------------------- interaction
  updatePrompt() {
    const g = this.g; let best = null, bd = 99; const eye = this.eyePos(), look = this.look();
    if (this.vehicle) best = { interactLabel: 'Exit car', key: 'F', interact: () => this.exitCar() };
    else {
      for (const e of g.entities) { if (!e.interact || !e.alive) continue; const dx = e.pos.x - this.pos.x, dy = e.pos.y + 1 - eye.y, dz = e.pos.z - this.pos.z; const d = Math.hypot(dx, dy, dz); if (d > (e.type === 'shopkeeper' ? 4.5 : 3.4)) continue; // shopkeepers stand behind a counter
        const dot = (dx * look.x + dy * look.y + dz * look.z) / (d || 1); if (dot < .35) continue; const sc = d - dot * 2; if (sc < bd) { bd = sc; best = e; } }
      for (const s of g.city.statics) { const d = Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z); if (d < 2.6 && Math.abs(s.pos.y - this.pos.y) < 3 && d - 1 < bd) { bd = d - 1; best = s; } }
    }
    this.promptTarget = best; g.ui.setPrompt(best ? `[${best.key || (best.type === 'car' ? 'F' : 'E')}] ${best.interactLabel}` : '');
  }
  interact() { if (this.promptTarget) this.promptTarget.interact(); }
  // F: get out of the car you are in, or into the nearest one
  useCar() {
    if (this.vehicle) return this.exitCar();
    let best = null, bd = 4.2; for (const e of this.g.entities) if (e.type === 'car' && e.alive) { const d = e.distTo(this.pos); if (d < bd) { bd = d; best = e; } }
    if (best) best.interact();
  }

  // ---------------------------------------------------------------- save
  serialize() { return { hp: this.hp, armor: this.armor, money: this.money, owned: [...this.owned], home: this.home, stats: this.stats, weapons: [...this.weapons], ammo: this.ammo, weapon: this.weapon }; }
  load(d) { if (!d) return; this.hp = d.hp || 100; this.armor = d.armor || 0; this.money = d.money ?? 250; this.owned = new Set(d.owned || []); this.home = d.home || null; Object.assign(this.stats, d.stats || {}); this.weapons = new Set(d.weapons || ['fist']); Object.assign(this.ammo, d.ammo || {}); this.weapon = this.weapons.has(d.weapon) ? d.weapon : 'fist'; }
}
