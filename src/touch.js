// Touch controls: floating joystick (left), look-drag (right), action buttons.
const $ = (id) => document.getElementById(id);
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export function setupTouch(g) {
  document.body.classList.add('touch');
  const root = document.createElement('div'); root.id = 'touch'; root.className = 'hidden';
  root.innerHTML = `
    <div id="stickBase"><div id="stickKnob"></div></div>
    <div class="tb" data-a="pause" id="tPause">⏸</div>
    <div class="tb" data-a="map" id="tMap">🗺</div>
    <div class="tb" data-a="view" id="tView">👁</div>
    <div class="tb" data-a="radio" id="tRadio">📻</div>
    <div class="tb big" data-a="fire" id="tFire">🔫</div>
    <div class="tb" data-a="jump" id="tJump">⤒</div>
    <div class="tb" data-a="act" id="tAct">E</div>
    <div class="tb" data-a="car" id="tCar">🚗</div>
    <div class="tb" data-a="weapon" id="tWeapon">⇄</div>
    <div class="tb" data-a="aim" id="tAim">◎</div>
    <div class="tb" data-a="crouch" id="tCrouch">⇩</div>
    <div class="tb" data-a="boost" id="tBoost">⚡</div>`;
  document.body.appendChild(root);
  const base = $('stickBase'), knob = $('stickKnob'), R = 52;
  const inp = () => g.player.input;
  let stick = null, look = null; const held = new Map(); // touch id -> action

  const setMove = (nx, ny) => {
    const i = inp(), dz = .18, car = !!g.player.vehicle; const m = Math.hypot(nx, ny);
    const f = (v) => (Math.abs(v) < dz ? 0 : car ? (v > 0 ? 1 : 0) : Math.min(1, (Math.abs(v) - dz) / (1 - dz)) * (v > 0 ? 1 : 0));
    i.w = f(-ny); i.s = f(ny); i.a = f(-nx); i.d = f(nx);
    if (!car) i.shift = m > .95 && ny < -.3 ? 1 : 0;
  };
  const endMove = () => { stick = null; base.classList.remove('on'); if (g.player) { const i = inp(); i.w = i.s = i.a = i.d = 0; if (!g.player.vehicle) i.shift = 0; } };

  const press = (a, down) => {
    const p = g.player; if (!p) return; const i = p.input;
    switch (a) {
      case 'fire': p.lmb = down; break;
      case 'aim': p.rmb = down; break;
      case 'jump': i.space = down ? 1 : 0; break;
      case 'boost': i.shift = down ? 1 : 0; break;
      case 'act': if (p.vehicle) i.horn = down ? 1 : 0; else if (down) { if (g.story.talking) g.story.input('Click'); else if (p.alive) p.interact(); } break;
      case 'car': if (down && p.alive) p.useCar(); break;
      case 'weapon': if (down && !p.vehicle) p.cycle(1); break;
      case 'crouch': if (down) { i.ctrl = i.ctrl ? 0 : 1; $('tCrouch').classList.toggle('active', !!i.ctrl); } break;
      case 'view': if (down) p.view = p.view === 1 ? 3 : p.view === 3 ? 2 : 1; break;
      case 'radio': if (down && p.vehicle) g.cycleRadio(); break;
      case 'map': if (down && p.alive) g.ui.openMap(); break;
      case 'pause': if (down) { g.paused = true; g.ui.openPause(); } break;
    }
  };

  const releaseAll = () => { for (const [, a] of held) press(a, false); held.clear(); endMove(); look = null; };

  root.addEventListener('touchstart', (e) => {
    e.preventDefault(); if (!g.started || g.uiOpen) return; audioInit();
    for (const t of e.changedTouches) {
      const b = t.target.closest && t.target.closest('.tb');
      if (b) { const a = b.dataset.a; held.set(t.identifier, a); b.classList.add('down'); press(a, true); continue; }
      if (t.clientX < innerWidth * .5 && !stick) {
        stick = { id: t.identifier, x: t.clientX, y: t.clientY }; base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px'; knob.style.transform = 'translate(-50%,-50%)'; base.classList.add('on');
      } else if (t.clientX >= innerWidth * .5 && !look) look = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
  }, { passive: false });
  root.addEventListener('touchmove', (e) => {
    e.preventDefault(); if (!g.started || g.uiOpen) return;
    for (const t of e.changedTouches) {
      if (stick && t.identifier === stick.id) {
        let dx = t.clientX - stick.x, dy = t.clientY - stick.y; const len = Math.hypot(dx, dy); if (len > R) { dx *= R / len; dy *= R / len; }
        knob.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`; setMove(dx / R, dy / R);
      } else if (look && t.identifier === look.id) {
        const p = g.player, s = .0042 * g.settings.sens; p.yaw -= (t.clientX - look.x) * s; p.pitch = Math.max(-1.3, Math.min(1.3, p.pitch - (t.clientY - look.y) * s)); look.x = t.clientX; look.y = t.clientY;
      }
    }
  }, { passive: false });
  const end = (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (held.has(t.identifier)) { const a = held.get(t.identifier); held.delete(t.identifier); press(a, false); const b = root.querySelector(`[data-a="${a}"]`); if (b && ![...held.values()].includes(a)) b.classList.remove('down'); }
      if (stick && t.identifier === stick.id) endMove();
      if (look && t.identifier === look.id) look = null;
    }
  };
  root.addEventListener('touchend', end, { passive: false }); root.addEventListener('touchcancel', end, { passive: false });

  // dialogue: tap to continue, tap a choice to pick it
  const dlg = $('dlg'); dlg.style.pointerEvents = 'auto';
  const dlgTap = (e) => { if (e.target.closest('#dlgChoices > div')) return; e.preventDefault(); g.story.input('Click'); };
  dlg.addEventListener('touchend', dlgTap); dlg.addEventListener('click', dlgTap);

  // big map needs a way out
  const bm = document.createElement('button'); bm.textContent = '✕ Close'; bm.style.cssText = 'position:fixed;top:10px;right:10px;z-index:60'; bm.onclick = () => g.ui.closeAll();
  $('bigmap').appendChild(bm);

  // fullscreen + landscape on first tap of New/Continue
  const goFull = () => { const el = document.documentElement; try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => { }); } catch (e) { /* */ } try { window.screen.orientation?.lock?.('landscape').catch(() => { }); } catch (e) { /* */ } };
  document.addEventListener('touchend', function once() { document.removeEventListener('touchend', once); goFull(); }, { passive: true });
  const rot = document.createElement('div'); rot.id = 'rotate'; rot.innerHTML = '<div><div style="font-size:60px">📱↻</div><b>Rotate your phone</b><br>City of Shadows plays in landscape</div>'; document.body.appendChild(rot);

  const audioInit = () => g.audio.init();
  // show/hide with game state, adapt buttons to context
  setInterval(() => {
    const p = g.player; const on = g.started && !g.uiOpen && !g.paused && p && p.alive;
    if (root.classList.contains('hidden') === on) { root.classList.toggle('hidden', !on); if (!on) releaseAll(); }
    if (!on) return; const car = !!p.vehicle; root.classList.toggle('incar', car); root.classList.toggle('talking', !!g.story.talking);
    $('tAct').textContent = car ? '📯' : 'E'; $('tCar').textContent = car ? '🚪' : '🚗';
  }, 150);
  window.addEventListener('orientationchange', () => setTimeout(() => window.dispatchEvent(new window.Event('resize')), 200));
}
