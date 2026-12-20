import * as THREE from 'three';
import { smoothstep } from './world.js';

export class Particles {
  constructor(scene, max = 900) {
    this.max = max; this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.grav = new Float32Array(max); this.n = 0;
    const g = new THREE.BufferGeometry(); this.pa = new THREE.BufferAttribute(this.pos, 3); this.ca = new THREE.BufferAttribute(this.col, 3);
    this.pa.setUsage(THREE.DynamicDrawUsage); this.ca.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pa); g.setAttribute('color', this.ca);
    this.mesh = new THREE.Points(g, new THREE.PointsMaterial({ size: .22, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
    this.mesh.frustumCulled = false; scene.add(this.mesh); this.cursor = 0; g.setDrawRange(0, max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
  }
  emit(x, y, z, vx, vy, vz, color, life = .8, grav = 12) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max; const c = new THREE.Color(color);
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.col.set([c.r, c.g, c.b], i * 3); this.life[i] = life; this.grav[i] = grav;
  }
  burst(p, n, color, { speed = 3, life = .7, grav = 12, up = 1.5, spread = .3 } = {}) {
    for (let k = 0; k < n; k++) { const c = Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color;
      this.emit(p.x + (Math.random() - .5) * spread, p.y + (Math.random() - .5) * spread, p.z + (Math.random() - .5) * spread, (Math.random() - .5) * speed * 2, Math.random() * speed + up, (Math.random() - .5) * speed * 2, c, life * (.6 + Math.random() * .6), grav); }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue; this.life[i] -= dt; const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      this.vel[j + 1] -= this.grav[i] * dt; this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.pa.needsUpdate = true; this.ca.needsUpdate = true;
  }
}

const C = (h) => new THREE.Color(h);
const NIGHT = C(0x10152e), DAY = C(0x8aa6c8), WARM = C(0xb8506a), STORM = C(0x454c5c);
const ZONE_SKY = {
  bedwars: { sky: C(0x6fd0ff), fog: C(0xbfeaff), amb: 1.0, sun: 1.6, stars: 0 },
  dragon: { sky: C(0x14062a), fog: C(0x2a0f4a), amb: .6, sun: 0, stars: 1 },
};

export class Environment {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera; this.tod = 9; this.dayLen = 540; this.rain = 0; this.rainTarget = 0; this.weatherTimer = 120 + Math.random() * 200;
    this.zoneMix = { bedwars: 0, dragon: 0 }; this.flash = 0; this.viewDist = 120;
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6a5a48, .8); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 1.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 1; sc.far = 220; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .06;
    scene.add(this.sun); scene.add(this.sun.target);
    this.moon = new THREE.DirectionalLight(0x6a86ff, 0); scene.add(this.moon); scene.add(this.moon.target);
    this.glow = new THREE.PointLight(0xb040ff, 0, 90); scene.add(this.glow);
    scene.background = new THREE.Color(0x7bb8f0); scene.fog = new THREE.Fog(0x7bb8f0, 40, 140);
    // sun/moon discs
    const disc = (color, size) => { const m = new THREE.Mesh(new THREE.CircleGeometry(size / 2, 32), new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false, transparent: true })); m.renderOrder = -10; scene.add(m); return m; };
    this.sunMesh = disc(0xfff0b0, 60); this.moonMesh = disc(0xdfe8ff, 40);
    // stars
    const sp = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u); sp.set([r * Math.cos(a) * 480, Math.abs(u) * 480 * .95 + 20, r * Math.sin(a) * 480], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); this.stars.renderOrder = -9; scene.add(this.stars);
    // clouds
    this.clouds = new THREE.Group(); const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .85, emissive: 0x888888 });
    for (let i = 0; i < 26; i++) { const c = new THREE.Group(); const n = 3 + (Math.random() * 4 | 0); for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), cm); m.scale.set(6 + Math.random() * 6, 2 + Math.random(), 5 + Math.random() * 4); m.position.set(k * 8 - n * 4, Math.random() * 1.5, (Math.random() - .5) * 6); c.add(m); }
      c.position.set((Math.random() - .5) * 460, 58 + Math.random() * 6, (Math.random() - .5) * 460); this.clouds.add(c); }
    this.cm = cm; scene.add(this.clouds);
    // rain
    const rn = 900; this.rainPos = new Float32Array(rn * 6); this.rainN = rn; for (let i = 0; i < rn; i++) this._resetDrop(i, true);
    const rg = new THREE.BufferGeometry(); this.rainAttr = new THREE.BufferAttribute(this.rainPos, 3); rg.setAttribute('position', this.rainAttr);
    this.rainMesh = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaac4ff, transparent: true, opacity: .5, fog: true })); this.rainMesh.frustumCulled = false; this.rainMesh.visible = false; scene.add(this.rainMesh);
    this.shadowsOn = true; this.tmpC = new THREE.Color();
  }
  _resetDrop(i, init) { const cx = this.camera.position.x, cy = this.camera.position.y, cz = this.camera.position.z; const x = cx + (Math.random() - .5) * 44, y = cy + (init ? (Math.random() - .3) * 30 : 18 + Math.random() * 6), z = cz + (Math.random() - .5) * 44; this.rainPos.set([x, y, z, x - .15, y - .9, z - .1], i * 6); }

  setFogDistance(d) { this.viewDist = d; }
  get hour() { return this.tod; }
  get sunElev() { return Math.sin((this.tod - 6) / 24 * Math.PI * 2); }
  get isNight() { return this.sunElev < -.05; }
  get daylight() { return smoothstep(-.12, .25, this.sunElev); }

  update(dt, game) {
    const zone = game.zone; const tt = game.timeFrozen ? 0 : dt; this.tod = (this.tod + tt * 24 / this.dayLen) % 24;
    // weather
    if (game.settings.weather && zone !== 'bedwars' && zone !== 'dragon') { this.weatherTimer -= dt; if (this.weatherTimer <= 0) { this.rainTarget = this.rainTarget > 0 ? 0 : (Math.random() < .6 ? .5 + Math.random() * .5 : 0); this.weatherTimer = this.rainTarget ? 50 + Math.random() * 70 : 130 + Math.random() * 240; } } else if (zone === 'bedwars' || zone === 'dragon') this.rainTarget = 0;
    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * .4);
    // zone mix
    for (const k of ['bedwars', 'dragon']) { const tg = zone === k ? 1 : 0; this.zoneMix[k] += (tg - this.zoneMix[k]) * Math.min(1, dt * 1.2); }
    const e = this.sunElev; const d = this.daylight; this.scene.environmentIntensity = .1 + .6 * d * (1 - this.zoneMix.dragon * .5); const warm = Math.max(0, 1 - Math.abs(e) / .28) * (1 - this.rain * .6);
    const sky = this.tmpC.copy(NIGHT).lerp(DAY, d); sky.lerp(WARM, warm * .5); sky.lerp(STORM, this.rain * .75 * (.25 + d * .75));
    let fogC = sky.clone().lerp(new THREE.Color(0xffffff), .12 * d); let amb = .55 + .4 * d; let sunI = 1.7 * d * (1 - this.rain * .55); let starO = (1 - d) * (1 - this.rain);
    const bw = this.zoneMix.bedwars, dr = this.zoneMix.dragon;
    if (bw > .01) { sky.lerp(ZONE_SKY.bedwars.sky, bw); fogC.lerp(ZONE_SKY.bedwars.fog, bw); amb += (ZONE_SKY.bedwars.amb - amb) * bw; sunI += (ZONE_SKY.bedwars.sun - sunI) * bw; starO *= 1 - bw; }
    if (dr > .01) { sky.lerp(ZONE_SKY.dragon.sky, dr); fogC.lerp(ZONE_SKY.dragon.fog, dr); amb += (ZONE_SKY.dragon.amb - amb) * dr; sunI *= 1 - dr; starO += (1 - starO) * dr; }
    if (this.flash > 0) { this.flash -= dt * 3; amb += this.flash * 1.5; sky.lerp(new THREE.Color(0xddddff), Math.min(1, this.flash)); }
    this.scene.background.copy(sky); this.scene.fog.color.copy(fogC);
    const fogNear = this.viewDist * (.35 - this.rain * .15 - dr * .12), fogFar = this.viewDist * (1 - this.rain * .35 - dr * .2); this.scene.fog.near = fogNear; this.scene.fog.far = fogFar;
    this.hemi.intensity = amb; this.hemi.color.copy(sky).lerp(new THREE.Color(0xffffff), .55); this.hemi.groundColor.setRGB(.35 + d * .15, .3 + d * .15, .25 + d * .1);
    // sun & moon direction
    const ang = (this.tod - 6) / 24 * Math.PI * 2; const sdir = new THREE.Vector3(Math.cos(ang) * .8, Math.sin(ang), .35).normalize(); const cam = this.camera.position;
    const ppos = game.player ? game.player.pos : cam; const tx = Math.round(ppos.x / 4) * 4, tz = Math.round(ppos.z / 4) * 4, ty = Math.round(ppos.y / 4) * 4;
    this.sun.target.position.set(tx, ty, tz); this.sun.position.set(tx + sdir.x * 90, ty + sdir.y * 90 + 10, tz + sdir.z * 90);
    this.sun.intensity = Math.max(0, sunI); this.sun.color.setRGB(1, .93 - warm * .3, .85 - warm * .45); this.sun.visible = sunI > .02; this.sun.castShadow = this.shadowsOn && sdir.y > .08;
    this.moon.position.set(tx - sdir.x * 60, ty - sdir.y * 60 + 20, tz - sdir.z * 60); this.moon.target.position.set(tx, ty, tz);
    this.moon.intensity = (1 - d) * .45 * (1 - dr) + dr * .35; this.moon.color.setHex(dr > .5 ? 0xa060ff : 0x6a86ff);
    this.sunMesh.position.copy(cam).addScaledVector(sdir, 420); this.sunMesh.lookAt(cam); this.sunMesh.visible = sdir.y > -.1 && dr < .5;
    this.moonMesh.position.copy(cam).addScaledVector(sdir, -420); this.moonMesh.lookAt(cam); this.moonMesh.visible = sdir.y < .1 || dr > .5; if (dr > .5) this.moonMesh.position.set(cam.x + 200, cam.y + 260, cam.z - 300);
    this.stars.position.copy(cam); this.stars.material.opacity = Math.min(1, starO);
    // dragon arena glow
    if (dr > .05 && game.dragonCenter) { this.glow.position.set(game.dragonCenter.x, 45, game.dragonCenter.z); this.glow.intensity = dr * 1.2 * (1.5 + Math.sin(performance.now() * .002) * .4); } else this.glow.intensity = 0;
    // clouds
    this.cm.emissive.setScalar(.25 + d * .35); this.cm.color.copy(new THREE.Color(1, 1, 1).lerp(new THREE.Color(.45, .47, .52), this.rain * .8 + (1 - d) * .5)); this.cm.opacity = .85 - dr * .75;
    for (const c of this.clouds.children) { c.position.x += dt * 1.6; if (c.position.x - cam.x > 240) c.position.x -= 480; if (c.position.z - cam.z > 240) c.position.z -= 480; if (c.position.x - cam.x < -240) c.position.x += 480; if (c.position.z - cam.z < -240) c.position.z += 480; }
    if (bw > .5) this.clouds.position.y = -20; else this.clouds.position.y = 0;
    // rain
    this.rainMesh.visible = this.rain > .05; if (this.rainMesh.visible) {
      this.rainMesh.material.opacity = .15 + this.rain * .4; const sp = 34 * dt; const cx = cam.x, cy = cam.y, cz = cam.z;
      for (let i = 0; i < this.rainN; i++) { const o = i * 6; this.rainPos[o + 1] -= sp; this.rainPos[o + 4] -= sp; if (this.rainPos[o + 1] < cy - 12 || Math.abs(this.rainPos[o] - cx) > 24 || Math.abs(this.rainPos[o + 2] - cz) > 24) this._resetDrop(i, false); }
      this.rainAttr.needsUpdate = true; const vis = Math.floor(this.rainN * this.rain); this.rainMesh.geometry.setDrawRange(0, vis * 2);
    }
    if (this.rain > .6 && Math.random() < dt * .04) { this.flash = 1; setTimeout(() => game.audio.sfx('thunder'), 500 + Math.random() * 1500); }
  }
}
