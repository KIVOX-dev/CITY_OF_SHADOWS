import { WEAPONS, WEAPON_ORDER, SHOP } from './weapons.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(g) {
    this.g = g; this.current = null; this.sayT = 0; this.bannerT = 0;
    document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.current && this.current !== 'pause') this.closeAll(); });
    $('shopClose').onclick = () => this.closeAll(); $('travelClose').onclick = () => this.closeAll(); $('controlsClose').onclick = () => { $('controls').classList.add('hidden'); if (this.g.started) this.openPause(); else this.g.menuOpen(); };
    this.buildSettings();
  }
  get open() { return !!this.current; }

  // ------------------------------------------------------------- HUD
  show(v) { $('hud').classList.toggle('hidden', !v); }
  refreshHUD() {
    const p = this.g.player; if (!p) return;
    $('hpFill').style.width = Math.max(0, p.hp) + '%'; $('armorFill').style.width = p.armor + '%'; $('armorBar').classList.toggle('hidden', p.armor <= 0);
    $('money').textContent = '$' + Math.floor(p.money).toLocaleString();
    const w = WEAPONS[p.weapon]; $('weapon').innerHTML = `<b>${w.name}</b>${w.melee ? '' : `<span>${p.ammo[p.weapon]}</span>`}`;
    const level = this.g.police ? this.g.police.level : 0; $('stars').innerHTML = level ? '★'.repeat(level) + `<i>${'★'.repeat(5 - level)}</i>` : '';
  }
  setPrompt(t) { const el = $('prompt'); if (el.textContent !== t) el.textContent = t; }
  toast(msg, type = 'info') { const c = $('toasts'); const d = document.createElement('div'); d.className = 'toast ' + type; d.textContent = msg; c.appendChild(d); while (c.children.length > 4) c.firstChild.remove(); setTimeout(() => d.remove(), type === 'music' ? 3500 : 4200); }
  say(name, text) { const s = $('say'); s.classList.remove('hidden'); s.innerHTML = `<b>${name}</b>${text}`; this.sayT = 5; }
  floatText(t) { const d = document.createElement('div'); d.className = 'float'; d.textContent = t; $('hud').appendChild(d); setTimeout(() => d.remove(), 1200); }
  damageFlash() { const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 80); }
  banner(big, small, color = '#fff') { const b = $('banner'); $('bnBig').textContent = big; $('bnBig').style.color = color; $('bnSmall').textContent = small || ''; b.classList.add('show'); this.bannerT = 3.2; }
  fade(on) { $('fade').classList.toggle('on', on); }
  setRadio(txt) { const r = $('radio'); r.classList.toggle('hidden', !txt); r.textContent = txt || ''; }
  setSpeed(v) { const s = $('speed'); if (v === null) s.classList.add('hidden'); else { s.classList.remove('hidden'); s.textContent = Math.round(Math.abs(v) * 3.6) + ' km/h'; } }
  tick(dt) {
    if (this.sayT > 0) { this.sayT -= dt; if (this.sayT <= 0) $('say').classList.add('hidden'); }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('show'); }
  }

  // ------------------------------------------------------------- mission
  refreshMission() {
    const m = this.g.city.mission, el = $('mission'); if (!m) { el.classList.add('hidden'); return; } el.classList.remove('hidden');
    el.innerHTML = `<div class="t">${m.story ? 'STORY' : 'JOB'}${m.reward ? ' · $' + m.reward : ''}</div>${m.text}<div class="d" id="mdist"></div>`;
  }
  updateMissionDist() { const m = this.g.city.mission; const e = $('mdist'); if (!m || !e) return; let s = ''; if (m.dist !== undefined) s += `📍 ${Math.round(m.dist)} m `; if (m.timeLeft !== undefined) s += `⏱ ${Math.max(0, Math.ceil(m.timeLeft))}s`; e.textContent = s; }
  deathScreen(secs, cb) { let s = secs; const tick = () => { $('deathText').textContent = `Back on your feet in ${s}…`; }; tick(); $('death').classList.remove('hidden'); clearInterval(this._dt); this._dt = setInterval(() => { s--; tick(); if (s <= 0) { clearInterval(this._dt); cb(); } }, 1000); }
  hideDeath() { $('death').classList.add('hidden'); clearInterval(this._dt); }

  // ------------------------------------------------------------- panels
  closeAll() { for (const id of ['shop', 'travel', 'pause', 'controls', 'bigmap', 'cheats']) $(id).classList.add('hidden'); this.current = null; if (this.g.started) { this.g.uiOpen = false; this.g.requestPointer(); } }
  _open(id) { for (const other of ['shop', 'travel', 'pause', 'controls', 'bigmap', 'cheats']) $(other).classList.add('hidden'); $(id).classList.remove('hidden'); this.current = id; this.g.uiOpen = true; this.g.releasePointer(); this.g.audio.sfx('open'); this.g.player.lmb = false; this.g.player.rmb = false; }
  openShop(name) { this._open('shop'); $('shopTitle').textContent = '🛒 ' + name; this.renderShop(); }
  renderShop() {
    const p = this.g.player, list = $('shopBuy'); list.innerHTML = '';
    for (const item of SHOP) {
      const owned = item.weapon && p.weapons.has(item.weapon); const d = document.createElement('div'); d.className = 'item';
      d.innerHTML = `<span class="ic">${item.icon}</span><div class="nm">${item.label}</div><div class="pr">$${item.price}</div><button>${owned ? 'Owned' : 'Buy'}</button>`;
      const b = d.querySelector('button'); b.disabled = owned || p.money < item.price || (item.ammoFor && !p.weapons.has(item.ammoFor));
      b.onclick = () => { if (p.buy(item)) { this.g.audio.sfx('coin'); this.renderShop(); } };
      list.appendChild(d);
    }
  }
  openTravel() {
    if (this.g.police.level) { this.toast('No fast travel while wanted.', 'warn'); return; }
    this._open('travel'); const L = $('destList'); L.innerHTML = '';
    for (const [k, e, t, s] of [['city', '🏙', 'Vesper Plaza', 'Central Vesper: missions and shops'], ['neon', '🌃', 'Neon Coast', 'Nightlife by the water'], ['beach', '🌴', 'The Beach', 'Palms, sand and the ocean'], ['hills', '🏘', 'West Hills', 'Low villas in the north'], ['port', '⚓', 'Iron Port', 'The old docks district']]) {
      const d = document.createElement('div'); d.className = 'dest'; d.innerHTML = `<div class="e">${e}</div><div><b>${t}</b><span>${s}</span></div>`; d.onclick = () => { this.closeAll(); this.g.travel(k); }; L.appendChild(d);
    }
  }
  openPause() { this._open('pause'); }
  openCheats() { this._open('cheats'); const i = $('cheatInput'); i.value = ''; setTimeout(() => i.focus(), 30); }
  openMap() { this._open('bigmap'); this.g.map.drawBig(); }

  // hold Tab: flick the mouse towards a weapon, let go to draw it
  wheel(show) {
    const el = $('wheel'), p = this.g.player;
    if (!show) { if (this.wheelAim) { el.classList.add('hidden'); const id = this.wheelPick; this.wheelAim = null; if (id) p.select(id); } return; }
    this.wheelAim = [0, 0]; this.wheelPick = p.weapon; el.classList.remove('hidden'); this.drawWheel();
  }
  aimWheel(dx, dy) {
    const a = this.wheelAim; a[0] += dx; a[1] += dy; const len = Math.hypot(a[0], a[1]); if (len > 90) { a[0] *= 90 / len; a[1] *= 90 / len; }
    if (len < 30) return; const turn = (Math.atan2(a[0], -a[1]) / (Math.PI * 2) + 1) % 1; const id = WEAPON_ORDER[Math.round(turn * WEAPON_ORDER.length) % WEAPON_ORDER.length];
    if (id !== this.wheelPick && this.g.player.weapons.has(id)) { this.wheelPick = id; this.drawWheel(); }
  }
  drawWheel() {
    const p = this.g.player;
    $('wheel').innerHTML = WEAPON_ORDER.map((id, i) => { const a = i / WEAPON_ORDER.length * Math.PI * 2, w = WEAPONS[id]; const cls = !p.weapons.has(id) ? 'none' : id === this.wheelPick ? 'sel' : ''; return `<div class="slice ${cls}" style="left:${170 + Math.sin(a) * 125}px;top:${170 - Math.cos(a) * 125}px"><b>${w.name}</b>${w.melee || !p.weapons.has(id) ? '' : `<span>${p.ammo[id]}</span>`}</div>`; }).join('') + `<div class="mid">${WEAPONS[this.wheelPick].name}</div>`;
  }
  openControls() { $('controls').classList.remove('hidden'); this.current = 'controls'; this.g.uiOpen = true; }

  buildSettings() {
    const g = this.g, box = $('settingsBox'); const S = g.settings; box.innerHTML = '';
    const slider = (label, key, min, max, step) => { const d = document.createElement('div'); d.className = 'opt'; d.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${S[key]}"><span style="width:44px;text-align:right">${S[key]}</span>`; const inp = d.querySelector('input'), val = d.querySelector('span'); inp.oninput = () => { S[key] = parseFloat(inp.value); val.textContent = S[key]; g.applySettings(); }; box.appendChild(d); };
    const check = (label, key) => { const d = document.createElement('div'); d.className = 'opt'; d.innerHTML = `<label>${label}</label><input type="checkbox" ${S[key] ? 'checked' : ''}>`; d.querySelector('input').onchange = (e) => { S[key] = e.target.checked; g.applySettings(); }; box.appendChild(d); };
    slider('Master volume', 'master', 0, 1, .05); slider('Music volume', 'music', 0, 1, .05); slider('Effects volume', 'sfx', 0, 1, .05); slider('Ambience volume', 'ambient', 0, 1, .05);
    slider('Field of view', 'fov', 60, 110, 1); slider('Mouse sensitivity', 'sens', .3, 3, .05); slider('Render distance', 'view', 3, 12, 1);
    check('Shadows', 'shadows'); check('Weather (rain & storms)', 'weather'); check('Show FPS (F3)', 'showFps'); check('High resolution', 'hiDpi');
  }


}
