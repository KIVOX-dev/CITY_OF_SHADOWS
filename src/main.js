import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildAtlas, B } from './blocks.js';
import { World, GY, CS, district, DISTRICTS, inBounds } from './world.js';
import { generateStructures } from './gen.js';
import { audio, THEME_NAMES } from './audio.js';
import { Particles, Environment } from './fx.js';
import { loadPeople } from './people.js';
import { loadScenery, Scenery } from './scenery.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Player, PLAYER_LOOK } from './player.js';
import { CityManager } from './city.js';
import { Police } from './police.js';
import { UI } from './ui.js';
import { CityMap } from './map.js';
import { Story, CAST } from './story.js';
import { setupCheats } from './cheats.js';
import { WEAPON_ORDER } from './weapons.js';
import { setupTouch, isTouch } from './touch.js';

const $ = (id) => document.getElementById(id);
const V = THREE.Vector3; const rand = (a, b) => a + Math.random() * (b - a);
const SAVE_KEY = 'cityofshadows_save_v1', SET_KEY = 'blockworld_settings_v1';
const DEFAULTS = { master: .8, music: .6, sfx: .85, ambient: .6, fov: 78, sens: 1, view: 9, shadows: true, weather: true, showFps: false, hiDpi: true };
const RADIO = [null, { theme: 'city_day', name: 'Wave FM' }, { theme: 'city_night', name: 'Neon Drive' }, { theme: 'lofi', name: 'Low Tide' }];

const g = { entities: [], frame: 0, started: false, uiOpen: false, paused: false, zone: 'city', radio: 1, shakeAmt: 0, godMode: false, musicLock: 0 };
window.game = g;
try { g.settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SET_KEY) || '{}') }; } catch (e) { g.settings = { ...DEFAULTS }; }
if (isTouch() && !localStorage.getItem(SET_KEY)) Object.assign(g.settings, { hiDpi: false, shadows: false, view: 6, weather: false });

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene(); { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; }
const camera = new THREE.PerspectiveCamera(78, 1, .08, 700);
g.renderer = renderer; g.scene = scene; g.camera = camera; g.audio = audio;
function resize() { renderer.setPixelRatio(g.settings.hiDpi ? Math.min(devicePixelRatio, 2) : 1); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

g.applySettings = () => {
  const s = g.settings; audio.vol = { master: s.master, music: s.music, sfx: s.sfx, ambient: s.ambient }; audio.applyVolumes(); camera.fov = s.fov; camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = s.shadows; if (g.env) { g.env.shadowsOn = s.shadows; g.env.sun.castShadow = s.shadows; g.env.setFogDistance(s.view * CS + 8); } 
  $('fps').classList.toggle('hidden', !s.showFps); renderer.setPixelRatio(s.hiDpi ? Math.min(devicePixelRatio, 2) : 1);
  try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (e) { /* */ }
};

// ---------------------------------------------------------------- helpers exposed on game
g.addEntity = (e) => { g.entities.push(e); return e; };
g.shake = (a) => { g.shakeAmt = Math.max(g.shakeAmt, a); };
g.requestPointer = () => { if (g.started && !g.uiOpen && !g.paused && document.pointerLockElement !== canvas) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { /* */ } } };
g.releasePointer = () => { if (document.pointerLockElement) document.exitPointerLock(); };

// nearest person along a line of fire
g.pickEntity = (o, d, maxD, filter) => {
  let best = null, bt = maxD;
  for (const e of g.entities) {
    if (!e.alive || !filter(e)) continue; const hw = e.w / 2 + .12, x0 = e.pos.x - hw, x1 = e.pos.x + hw, y0 = e.pos.y - .05, y1 = e.pos.y + e.h + .05, z0 = e.pos.z - hw, z1 = e.pos.z + hw;
    let tmin = 0, tmax = bt; const slab = (o_, d_, a, b) => { if (Math.abs(d_) < 1e-8) return o_ >= a && o_ <= b; let t1 = (a - o_) / d_, t2 = (b - o_) / d_; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); return tmin <= tmax; };
    if (slab(o.x, d.x, x0, x1) && slab(o.y, d.y, y0, y1) && slab(o.z, d.z, z0, z1) && tmin < bt) { bt = tmin; best = e; }
  }
  return best;
};

// bullet streaks
const tracers = [];
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: .8 });
g.tracer = (from, to) => { const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), tracerMat); scene.add(line); tracers.push({ line, t: .06 }); };
function updateTracers(dt) { for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; if (t.t <= 0) { scene.remove(t.line); t.line.geometry.dispose(); tracers.splice(i, 1); } } }

g.sleep = () => { g.ui.fade(true); setTimeout(() => { g.env.tod = 6.3; g.player.hp = 100; g.ui.refreshHUD(); g.ui.fade(false); g.ui.toast('☀ Good morning! You slept through the night.', 'good'); audio.sfx('levelup'); }, 700); };
g.radioOn = () => { if (RADIO[g.radio]) { audio.setTheme(RADIO[g.radio].theme, 1.5); g.ui.setRadio('📻 ' + RADIO[g.radio].name + '  [R]'); } else g.ui.setRadio('📻 Radio off  [R]'); g.radioLockT = 2; };
g.cycleRadio = () => { if (g.player.vehicle) { g.radio = (g.radio + 1) % RADIO.length; g.radioOn(); audio.sfx('click'); } };
g.radioOff = () => { g.ui.setRadio(null); g.ui.setSpeed(null); };

// ---------------------------------------------------------------- zones
function computeZone() {
  const p = g.player.pos; g.district = district(p.x, p.z); return g.district === 'beach' ? 'beach' : g.district === 'wild' ? 'wild' : 'city';
}

// ---------------------------------------------------------------- music director
function pickTheme() {
  if (!g.started) return 'menu'; const p = g.player; if (p.vehicle && RADIO[g.radio]) return RADIO[g.radio].theme;
  if (g.env.rain > .4) return 'lofi'; const night = g.env.isNight;
  if (g.zone === 'wild') return night ? 'wild_night' : 'wild_day'; return night ? 'city_night' : 'city_day';
}
let musicT = 0, wantT = null, wantN = 0;
function updateMusic(dt) {
  if (!audio.ctx) return; musicT -= dt; if (musicT > 0) return; musicT = 1; if (g.radioLockT > 0) { g.radioLockT--; return; }
  audio.setIntensity(Math.min(1, g.police.level * .45));
  const want = pickTheme(); if (want === audio.themeName) { wantN = 0; return; } if (wantT === want) wantN++; else { wantT = want; wantN = 0; } if (wantN >= 1 || !audio.themeName) { audio.setTheme(want, 3); wantN = 0; }
}
let ambT = 0;
function updateAmbience(dt) {
  if (!audio.ctx) return; ambT -= dt; if (ambT > 0) return; ambT = .5; const night = g.env.isNight, z = g.zone;
  audio.setAmbience({ wind: z === 'beach' ? .6 : z === 'wild' ? .4 : .2, rain: g.env.rain, city: z === 'city' ? .7 : 0, water: z === 'beach' ? .8 : 0, cave: 0, birds: !night && g.env.rain < .3 ? (z === 'city' ? .3 : .8) : 0, crickets: night ? .7 : 0, owl: night && z === 'wild', thunder: g.env.rain > .6 });
}

// ---------------------------------------------------------------- travel / death
const places = () => ({ city: g.meta.spawn, beach: { x: 96.5, y: GY + 1, z: 224.5 }, neon: { x: 127.5, y: GY + 1, z: 224.5 }, hills: { x: 247.5, y: GY + 1, z: 103.5 }, port: { x: 247.5, y: GY + 1, z: 344.5 } });
g.travel = (dest) => {
  const p = g.player; if (g.travelling) return; g.travelling = true; g.ui.fade(true); g.ui.closeAll(); g.ui.hideDeath(); p.vehicle && p.exitCar();
  setTimeout(() => {
    const sp = places()[dest] || g.meta.spawn; p.pos.set(sp.x, sp.y + .1, sp.z); p.vel.set(0, 0, 0); p.yaw = dest === 'beach' ? -Math.PI / 2 : 0;
    g.zone = computeZone(); audio.setTheme(pickTheme(), 1.2); g.ui.refreshHUD();
    setTimeout(() => { g.ui.fade(false); g.travelling = false; g.requestPointer(); }, 350);
  }, 520);
};
g.onPlayerDeath = () => {
  const p = g.player; const loss = Math.min(200, Math.floor(p.money * .1)); p.money -= loss; g.police.reset(); g.city.fail('you went down'); g.ui.refreshHUD();
  g.ui.toast(`Hospital bill: $${loss}`, 'warn'); g.ui.deathScreen(4, () => g.respawn());
};
g.respawn = () => {
  const p = g.player; const h = p.home || g.meta.spawn; p.alive = true; p.hp = 100; p.pos.set(h.x, (h.y ?? GY + 1) + .1, h.z); p.vel.set(0, 0, 0); p.invuln = 3; p.avatar.play('Idle', 0); g.ui.hideDeath(); g.ui.refreshHUD();
};

// ---------------------------------------------------------------- save / load
function save(quiet) {
  if (!g.started) return; const p = g.player; let pos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
  if (p.vehicle || !p.alive) pos = { ...g.meta.spawn };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, player: p.serialize(), pos, yaw: p.yaw, tod: g.env.tod, t: Date.now() })); if (!quiet) g.ui.toast('💾 Game saved.', 'good'); } catch (e) { g.ui.toast('Could not save (storage full?)', 'warn'); }
}
const hasSave = () => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } };

// ---------------------------------------------------------------- input
function bindInput() {
  const inp = () => g.player.input;
  const MOVE = { KeyW: 'w', KeyS: 's', KeyA: 'a', KeyD: 'd', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'ctrl', ControlRight: 'ctrl', KeyH: 'horn' };
  addEventListener('keydown', (e) => {
    const k = e.code; if (k === 'Tab' || k === 'Space' && g.started) e.preventDefault(); if (!g.started || e.repeat) return; const p = g.player;
    if ((k === 'Backquote' || k === 'F1') && (!g.ui.current || g.ui.current === 'pause') && !g.menuSettings) { e.preventDefault(); if (p.alive) openCheats(); return; }
    if (g.ui.current === 'bigmap' && (k === 'KeyM' || k === 'KeyP')) { g.ui.closeAll(); return; }
    if (k === 'Escape' && g.ui.current === 'pause') { g.paused = false; g.ui.closeAll(); return; }
    if (g.ui.open) { if (g.ui.current === 'shop' && k === 'KeyE') g.ui.closeAll(); return; }
    if (g.story.talking) { g.story.input(k); return; }
    if (MOVE[k]) { inp()[MOVE[k]] = 1; if (k.startsWith('Control')) e.preventDefault(); }
    // GTA layout: F gets in and out of cars, E talks and shops (and is the horn at the wheel)
    else if (k === 'KeyF') { if (p.alive) p.useCar(); }
    else if (k === 'KeyE') { if (p.vehicle) inp().horn = 1; else if (p.alive) p.interact(); }
    else if (k === 'Tab') { if (p.alive && !p.vehicle) g.ui.wheel(true); }
    else if (k === 'KeyM' || k === 'KeyP') { if (p.alive) g.ui.openMap(); }
    else if (k === 'KeyZ') { g.map.range = g.map.range === 60 ? 110 : 60; }
    else if (k === 'KeyC') { g.lookBack = true; }
    else if (k === 'KeyT') { if (p.alive && p.stats.act > 0) g.ui.openTravel(); }
    else if (k === 'KeyV') { p.view = p.view === 1 ? 3 : p.view === 3 ? 2 : 1; }
    else if (k === 'KeyN') { const m = audio.toggleMute(); g.ui.toast(m ? '🔇 Audio muted' : '🔊 Audio on', 'info'); }
    else if (k === 'F3') { g.settings.showFps = !g.settings.showFps; g.applySettings(); e.preventDefault(); }
    else if (k === 'KeyR' || k === 'KeyQ') { if (p.vehicle) { g.radio = (g.radio + 1) % RADIO.length; g.radioOn(); audio.sfx('click'); } }
    else if (k.startsWith('Digit')) { const id = WEAPON_ORDER[parseInt(k.slice(5)) - 1]; if (id) p.select(id); }
  });
  addEventListener('keyup', (e) => { if (!g.started) return; if (MOVE[e.code]) inp()[MOVE[e.code]] = 0; if (e.code === 'KeyE') inp().horn = 0; if (e.code === 'KeyC') g.lookBack = false; if (e.code === 'Tab') g.ui.wheel(false); });
  addEventListener('blur', () => { if (g.player) { g.lookBack = false; g.ui.wheel(false); Object.keys(g.player.input).forEach((k) => { g.player.input[k] = 0; }); g.player.lmb = g.player.rmb = false; } });
  addEventListener('mousemove', (e) => { if (!g.started || document.pointerLockElement !== canvas || g.uiOpen) return; const p = g.player; if (g.ui.wheelAim) { g.ui.aimWheel(e.movementX, e.movementY); return; } const s = .0022 * g.settings.sens; p.yaw -= e.movementX * s; p.pitch = Math.max(-1.3, Math.min(1.3, p.pitch - e.movementY * s)); });
  addEventListener('mousedown', (e) => { if (!g.started) return; audio.init(); if (g.uiOpen || g.paused) return; if (document.pointerLockElement !== canvas) { g.requestPointer(); return; } if (g.story.talking) { g.story.input('Click'); return; } if (e.button === 0) g.player.lmb = true; else if (e.button === 2) g.player.rmb = true; });
  addEventListener('mouseup', (e) => { if (!g.started) return; if (e.button === 0) g.player.lmb = false; else if (e.button === 2) g.player.rmb = false; });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('wheel', (e) => { if (!g.started || g.uiOpen || g.player.vehicle) return; g.player.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { if (g.started && document.pointerLockElement !== canvas && !g.uiOpen && !g.travelling && g.player.alive) { g.paused = true; g.ui.openPause(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && g.started && !g.uiOpen) { g.paused = true; g.ui.openPause(); } });
  setInterval(() => save(true), 30000); addEventListener('beforeunload', () => save(true));
}

function openCheats() { g.paused = false; g.ui.openCheats(); }

// ---------------------------------------------------------------- game start / menu
function beginGame(cont) {
  audio.init(); g.applySettings(); const p = g.player;
  p.vehicle && p.exitCar(); g.story.reset(); g.cheat = {}; g.godMode = false; g.police.reset(); g.city.reset(); p.reset(); g.env.tod = 17; p.pos.set(g.meta.spawn.x, g.meta.spawn.y + .1, g.meta.spawn.z); p.yaw = 0; p.pitch = 0; p.avatar.play('Idle', 0);
  if (cont && hasSave()) { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); p.load(s.player); if (inBounds(s.pos.x, s.pos.z) && g.world.get(Math.floor(s.pos.x), Math.floor(s.pos.y + .5), Math.floor(s.pos.z)) !== B.BARRIER) p.pos.set(s.pos.x, s.pos.y + .1, s.pos.z); p.yaw = s.yaw || 0; g.env.tod = s.tod ?? 17; } catch (e) { console.warn(e); } }
  else { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ } }
  g.started = true; g.paused = false; $('menu').classList.add('hidden'); g.ui.show(true); g.ui.hideDeath(); g.ui.refreshHUD(); g.ui.refreshMission(); g.zone = computeZone();
  audio.setTheme(pickTheme(), 1.5); g.uiOpen = false; g.requestPointer();
  g.story.start();
}
g.menuOpen = () => { $('menu').classList.remove('hidden'); $('btnContinue').disabled = !hasSave(); };
function toMenu() { save(true); g.story.reset(); g.player.vehicle && g.player.exitCar(); g.police.reset(); g.started = false; g.paused = false; g.uiOpen = false; g.ui.closeAll(); g.ui.show(false); g.ui.hideDeath(); g.releasePointer(); audio.setTheme('menu', 2); g.menuOpen(); }

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock(); let fpsT = 0, fpsN = 0, mmT = 0, visT = 0, menuAng = 0;
const sweep = () => { if (g.entities.some((e) => !e.alive)) g.entities = g.entities.filter((e) => e.alive || (e.dispose(), false)); };
function loop() {
  requestAnimationFrame(loop); const dt = Math.min(clock.getDelta(), .05); g.frame++;
  const p = g.player; if (!p) return;
  if (!g.started) {
    menuAng += dt * .08; const c = g.meta.spawn; camera.position.set(c.x + Math.cos(menuAng) * 62, GY + 38 + Math.sin(menuAng * 2) * 4, c.z + Math.sin(menuAng) * 62); camera.lookAt(c.x, GY + 6, c.z); g.zone = 'city'; g.env.update(dt, g); g.scenery.update(g.env.daylight, c, 150); g.fx.update(dt); p.avatar.group.visible = false;
    for (const e of g.entities) if (e.alive && (e.type === 'npc' || e.type === 'car')) e.update(dt); sweep(); g.world.updateVisibility(c.x, c.z, 9); audio.listener = { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: 0 }; renderer.render(scene, camera); return;
  }
  if (!g.paused) {
    g.zone = computeZone(); if (g.story.talking) { for (const key in p.input) p.input[key] = 0; p.lmb = p.rmb = false; } p.update(dt);
    for (const e of g.entities.slice()) if (e.alive && !e.far) e.update(dt); sweep();
    g.city.update(dt); g.police.update(dt); updateTracers(dt); g.env.update(dt, g); g.scenery.update(g.env.daylight, p.pos, g.settings.view * CS); g.fx.update(dt);
    if (p.vehicle) g.ui.setSpeed(p.vehicle.speed);
    visT -= dt; if (visT <= 0) { visT = .5; g.world.updateVisibility(p.pos.x, p.pos.z, g.settings.view); }
    g.map.drawRadar(); mmT -= dt; if (mmT <= 0) { mmT = .3; g.ui.updateMissionDist(); const h = Math.floor(g.env.tod), m = Math.floor((g.env.tod % 1) * 60); $('zone').textContent = DISTRICTS[g.district] || 'VESPER CITY'; $('clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${g.env.rain > .3 ? '🌧' : g.env.isNight ? '🌙' : '☀'}`; }
    g.ui.tick(dt); updateMusic(dt); updateAmbience(dt);
  }
  if (g.shakeAmt > .001) { camera.position.x += (Math.random() - .5) * g.shakeAmt * .5; camera.position.y += (Math.random() - .5) * g.shakeAmt * .5; g.shakeAmt *= Math.pow(.02, dt); }
  audio.listener = { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: p.yaw };
  renderer.render(scene, camera);
  fpsN++; fpsT += dt; if (fpsT >= .5) { if (g.settings.showFps) $('fps').textContent = `${Math.round(fpsN / fpsT)} FPS · ${g.entities.length} ents`; fpsN = 0; fpsT = 0; }
}

// ---------------------------------------------------------------- boot
async function boot() {
  const bar = $('loadBar'), txt = $('loadText'); const set = (f, t) => { bar.style.width = Math.round(f * 100) + '%'; if (t) txt.textContent = t; };
  resize(); set(.02, 'Loading characters…'); const [people] = await Promise.all([loadPeople(null, [PLAYER_LOOK, ...Object.values(CAST)]), loadScenery()]); if (!people) throw new Error('characters failed to load');
  const atlas = buildAtlas();
  g.world = new World(scene, atlas.texture); g.fx = new Particles(scene); g.env = new Environment(scene, camera);
  await g.world.generate((f, t) => set(.05 + f * .35, t)); set(.42, 'Building the city…'); await new Promise((r) => setTimeout(r, 10));
  g.meta = generateStructures(g.world, (f, t) => set(.4 + f * .2, t)); set(.62, 'Meshing the world…');
  await g.world.buildAllMeshes((f) => set(.62 + f * .33, 'Meshing the world…'));
  set(.96, 'Waking up the city…');
  g.scenery = new Scenery(g); g.police = new Police(g); g.ui = new UI(g); g.player = new Player(g); g.city = new CityManager(g); g.map = new CityMap(g); g.story = new Story(g); g.save = save; setupCheats(g); if (isTouch()) setupTouch(g);
  audio.onTheme = (n, name) => { if (g.started) g.ui.toast('♪ ' + (name || THEME_NAMES[n]), 'music'); };
  g.city.populate(); g.player.pos.set(g.meta.spawn.x, g.meta.spawn.y, g.meta.spawn.z); g.applySettings(); bindInput();
  $('btnNew').onclick = () => beginGame(false); $('btnContinue').onclick = () => beginGame(true); $('btnSettings').onclick = () => { $('menu').classList.add('hidden'); g.ui.buildSettings(); $('pause').classList.remove('hidden'); g.ui.current = 'pause'; $('btnResume').textContent = 'Back'; g.menuSettings = true; };
  $('btnControls').onclick = () => { $('menu').classList.add('hidden'); g.ui.openControls(); };
  $('btnResume').onclick = () => { if (g.menuSettings) { g.menuSettings = false; $('pause').classList.add('hidden'); g.ui.current = null; g.uiOpen = false; $('btnResume').textContent = 'Resume'; g.menuOpen(); return; } g.paused = false; g.ui.closeAll(); };
  $('btnSave').onclick = () => save(); $('btnCheats').onclick = () => { if (!g.menuSettings) openCheats(); }; $('btnQuit').onclick = () => { toMenu(); };
  document.addEventListener('click', () => audio.init(), { once: false });
  $('loading').classList.add('hidden'); g.menuOpen(); loop();
  // menu music needs a gesture: start on first interaction
  const first = () => { audio.init(); audio.setTheme('menu', 1); removeEventListener('pointerdown', first); removeEventListener('keydown', first); }; addEventListener('pointerdown', first); addEventListener('keydown', first);
}
boot().catch((e) => { console.error(e); $('loadText').textContent = 'Error: ' + e.message; });
