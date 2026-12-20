// Cheat codes, GTA style: press ~ (the key above Tab) or F1 in game, type a code and press Enter.
import * as THREE from 'three';
import { Car } from './city.js';
import { WEAPON_ORDER } from './weapons.js';

const toggle = (g, key, name) => { g.cheat[key] = !g.cheat[key]; return `${name} ${g.cheat[key] ? 'ON' : 'OFF'}`; };

const CHEATS = [
  ['HEALTH', 'Full health and armour', (g) => { g.player.hp = 100; g.player.armor = 100; return 'Health and armour full'; }],
  ['MONEY', '$100,000', (g) => { g.player.addMoney(100000); return '+$100,000'; }],
  ['GUNS', 'All weapons and ammo', (g) => { const p = g.player; for (const id of WEAPON_ORDER) p.weapons.add(id); Object.assign(p.ammo, { pistol: 500, smg: 999, shotgun: 200 }); return 'All weapons'; }],
  ['CAR', 'A car in front of you', (g) => {
    const p = g.player; if (p.vehicle) return 'Get out of the car first';
    // ahead if there is room, otherwise the nearest open spot around you
    let spot = null; for (const d of [5, 4, 7]) for (const turn of [0, .8, -.8, 1.6, -1.6, 2.4, -2.4, 3.14]) { const x = p.pos.x + Math.sin(p.yaw + turn) * d, z = p.pos.z + Math.cos(p.yaw + turn) * d; if (!spot && !g.world.boxCollides(x, p.pos.y + .1, z, 2.6, 1.5)) spot = [x, z]; }
    if (!spot) return 'No room here: step outside';
    const [x, z] = spot;
    const car = g.addEntity(new Car(g, 0, 0, 0, ['sedan', 'taxi', 'hatchback', 'stationwagon'][(Math.random() * 4) | 0]));
    car.pos.copy(new THREE.Vector3(x, p.pos.y, z)); car.yaw = p.yaw; car.parked = true; car.occupied = false; return 'Car delivered. Press F';
  }],
  ['NOCOPS', 'Police ignore you (on/off)', (g) => { const msg = toggle(g, 'noCops', 'Never wanted'); g.police.reset(); return msg; }],
  ['WANTED', 'Five stars', (g) => { g.cheat.noCops = false; g.police.cool = 0; g.police.crime(5); return 'Five stars'; }],
  ['CLEAR', 'Lose your wanted stars', (g) => { g.police.reset(); return 'Wanted level cleared'; }],
  ['GOD', 'Cannot be hurt (on/off)', (g) => { g.godMode = !g.godMode; return `God mode ${g.godMode ? 'ON' : 'OFF'}`; }],
  ['FAST', 'Super speed on foot and in cars (on/off)', (g) => toggle(g, 'fast', 'Super speed')],
  ['JUMP', 'Super jump (on/off)', (g) => toggle(g, 'jump', 'Super jump')],
  ['DAY', 'Midday', (g) => { g.env.tod = 12; return 'Midday'; }],
  ['NIGHT', 'Midnight', (g) => { g.env.tod = 0; return 'Midnight'; }],
  ['RAIN', 'Start raining', (g) => { g.env.rainTarget = 1; g.env.weatherTimer = 120; return 'Rain'; }],
  ['SUN', 'Stop the rain', (g) => { g.env.rainTarget = 0; g.env.rain = 0; g.env.weatherTimer = 300; return 'Clear skies'; }],
];

export function runCheat(g, text) {
  const hit = CHEATS.find((c) => c[0] === text.trim().toUpperCase());
  if (!hit) { g.ui.toast('No such cheat code.', 'warn'); g.audio.sfx('error'); return false; }
  g.ui.toast('🎮 ' + hit[2](g), 'good'); g.audio.sfx('levelup'); g.ui.refreshHUD(); return true;
}

export function setupCheats(g) {
  g.cheat = {};
  const input = document.getElementById('cheatInput'), list = document.getElementById('cheatList');
  const run = (text) => { g.ui.closeAll(); runCheat(g, text); };
  for (const [code, what] of CHEATS) { const d = document.createElement('div'); d.innerHTML = `<b>${code}</b><span>${what}</span>`; d.onclick = () => run(code); list.appendChild(d); }
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') run(input.value); else if (e.key === 'Escape') g.ui.closeAll(); else if (e.code === 'Backquote') { e.preventDefault(); g.ui.closeAll(); } });
}
