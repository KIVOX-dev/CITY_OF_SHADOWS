// Cheat codes, GTA style: type one while playing, or press ~ (the key above Tab) or F1 to pick from the list.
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

// Vice City code names (typed from memory, so a few may be off). Where this game has the same thing they do it; the rest
// are accepted by name only.
const SAME_AS = {
  THUGSTOOLS: 'GUNS', PROFESSIONALTOOLS: 'GUNS', NUTTERTOOLS: 'GUNS', ASPIRINE: 'HEALTH', PRECIOUSPROTECTION: 'HEALTH',
  YOUWONTTAKEMEALIVE: 'WANTED', LEAVEMEALONE: 'CLEAR', PANZER: 'CAR', TRAVELINSTYLE: 'CAR', GETTHEREFAST: 'CAR', GETTHEREVERYFASTINDEED: 'CAR',
  GETTHEREAMAZINGLYFAST: 'CAR', THELASTRIDE: 'CAR', ROCKANDROLLCAR: 'CAR', RUBBISHCAR: 'CAR', AHAIRDRESSERSCAR: 'CAR',
  ALOVELYDAY: 'SUN', APLEASANTDAY: 'SUN', CATSANDDOGS: 'RAIN', ONSPEED: 'FAST',
};
const NAME_ONLY = ['ICANTTAKEITANYMORE', 'MIAMITRAFFIC', 'CANTSEEATHING', 'LIFEISPASSINGMEBY', 'BOOOOORING', 'BIGBANG', 'CHICKSWITHGUNS', 'FANNYMAGNET',
  'WELOVEOURDICK', 'STILLLIKEDRESSINGUP', 'ILIKEDRESSINGUP', 'LOOKLIKELANCE', 'MYSONISALAWYER', 'NOBODYLIKESME', 'OURGODGIVENRIGHTTOBEARARMS', 'GRIPISEVERYTHING',
  'GREENLIGHT', 'SEAWAYS', 'COMEFLYWITHME', 'WHEELSAREALLINEED', 'NASTYLIMBSCHEAT', 'DEEPFRIEDMARSBARS', 'CERTAINDEATH', 'PROGRAMMER', 'CHEATSHAVEBEENCRACKED', 'WHERESTHEFUNERAL'];
for (const [name, like] of Object.entries(SAME_AS)) CHEATS.push([name, 'Vice City code, same as ' + like, CHEATS.find((c) => c[0] === like)[2]]);
for (const name of NAME_ONLY) CHEATS.push([name, 'Vice City code (name only, no effect yet)', () => name + ': accepted, no effect in this city yet']);

export function runCheat(g, text) {
  const hit = CHEATS.find((c) => c[0] === text.trim().toUpperCase());
  if (!hit) { g.ui.toast('No such cheat code.', 'warn'); g.audio.sfx('error'); return false; }
  g.ui.toast('🎮 ' + hit[2](g), 'good'); g.audio.sfx('levelup'); g.ui.refreshHUD(); return true;
}

// GTA style: just type a code while playing, no box needed. Letters that belong to the game too (M opens the map,
// F takes a car) are held back once the typing is clearly heading for a code.
const ACTIONS = 'MPEFNTRHQCVZ';
function typing(g) {
  let typed = '', last = 0, wasMuted = false;
  addEventListener('keydown', (e) => {
    if (!g.started || e.repeat || g.ui.current === 'cheats' || !g.player.alive) return;
    if (/^(Shift|Control|Alt)/.test(e.code)) return;
    if (!/^Key[A-Z]$/.test(e.code)) { typed = ''; return; }
    if (e.timeStamp - last > 1500) typed = '';
    if (!typed) wasMuted = g.audio.muted;
    last = e.timeStamp; typed = (typed + e.code[3]).slice(-30);
    const code = CHEATS.filter((c) => typed.endsWith(c[0])).sort((a, b) => b[0].length - a[0].length)[0]; // GETTHEREFAST ends in FAST: the longer code wins
    if (code) {
      typed = ''; e.preventDefault(); e.stopImmediatePropagation();
      if (g.ui.current) { g.paused = false; g.ui.closeAll(); } // the map or pause menu that typing may have opened
      if (g.audio.muted !== wasMuted) g.audio.toggleMute();
      runCheat(g, code[0]); return;
    }
    const heading = CHEATS.some(([c]) => { for (let n = Math.min(typed.length, c.length - 1); n > 1; n--) if (typed.endsWith(c.slice(0, n))) return true; return false; });
    if (heading && ACTIONS.includes(e.code[3])) e.stopImmediatePropagation();
  }, true);
}

export function setupCheats(g) {
  g.cheat = {}; typing(g);
  const input = document.getElementById('cheatInput'), list = document.getElementById('cheatList');
  const run = (text) => { g.ui.closeAll(); runCheat(g, text); };
  for (const [code, what] of CHEATS) { const d = document.createElement('div'); d.innerHTML = `<b>${code}</b><span>${what}</span>`; d.onclick = () => run(code); list.appendChild(d); }
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') run(input.value); else if (e.key === 'Escape') g.ui.closeAll(); else if (e.code === 'Backquote') { e.preventDefault(); g.ui.closeAll(); } });
}
