// Fully procedural audio: adaptive music themes, SFX and ambience (Web Audio, no asset files).
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
const pick = (a) => a[(Math.random() * a.length) | 0];
const PENT = [0, 2, 4, 7, 9];
const MINPENT = [0, 3, 5, 7, 10];

export const THEME_NAMES = {
  menu: 'Neon Shore Theme', city_day: 'Wave FM — Sunny Streets', city_night: 'Neon Drive', lofi: 'Low Tide (Rain Radio)',
  wild_day: 'Meadow Echoes', wild_night: 'Long Night', cave: 'Deep Below', bedwars: 'Bed Rush', dragon: 'Wrath of the Ender Wyrm',
  victory: 'Victory!', defeat: 'Fallen',
};

export class AudioEngine {
  constructor() {
    this.ctx = null; this.vol = { master: .8, music: .6, sfx: .8, ambient: .6 }; this.muted = false;
    this.theme = null; this.themeName = null; this.step = 0; this.nextTime = 0; this.intensity = 0; this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.amb = {}; this.engine = null; this.lastSfx = {}; this.onTheme = null;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.vol.master;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.sfxBus = ctx.createGain(); this.ambBus = ctx.createGain();
    this.musicBus.connect(this.master); this.sfxBus.connect(this.master); this.ambBus.connect(this.master);
    this.applyVolumes();
    // reverb
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this._impulse(2.4, 2.6);
    this.revGain = ctx.createGain(); this.revGain.gain.value = .5; this.reverb.connect(this.revGain); this.revGain.connect(this.master);
    // noise buffer
    const len = ctx.sampleRate * 2; this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._startAmbience();
    this._timer = setInterval(() => this._schedule(), 40);
  }

  applyVolumes() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, .05);
    this.musicBus.gain.setTargetAtTime(this.vol.music, t, .05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, .05);
    this.ambBus.gain.setTargetAtTime(this.vol.ambient, t, .05);
  }
  setVolume(k, v) { this.vol[k] = v; this.applyVolumes(); }
  toggleMute() { this.muted = !this.muted; this.applyVolumes(); return this.muted; }

  _impulse(sec, decay) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  _noiseSrc(loop = false) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; }

  // ------------------------------------------------------------------ instruments
  _env(dest, t, a, d, peak, sus = 0, rel = .05, hold = 0) {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(.0001, peak * sus || .0001), t + a + d);
    if (hold) g.gain.setValueAtTime(Math.max(.0001, peak * sus || .0001), t + a + d + hold);
    g.gain.linearRampToValueAtTime(0, t + a + d + hold + rel);
    g.connect(dest); return g;
  }
  _osc(type, freq, t, dur, dest) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (dest) o.connect(dest); o.start(t); o.stop(t + dur); return o; }
  _filter(type, f, q, dest) { const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; if (dest) fl.connect(dest); return fl; }

  pad(bus, t, notes, dur, vol = .1, type = 'sawtooth', cutoff = 1200) {
    const lp = this._filter('lowpass', cutoff, .6, bus);
    const g = this._env(lp, t, dur * .35, dur * .3, vol, .8, dur * .35, dur * .1);
    notes.forEach((n) => { [-7, 7].forEach((det) => { const o = this._osc(type, mtof(n), t, dur + .1, g); o.detune.value = det; }); });
  }
  pluck(bus, t, note, dur = .5, vol = .15, type = 'triangle', cut = 3000) {
    const lp = this._filter('lowpass', cut, 1, bus); lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(300, t + dur);
    const g = this._env(lp, t, .005, dur, vol, .001, .05); this._osc(type, mtof(note), t, dur + .1, g);
  }
  piano(bus, t, note, dur = 1.4, vol = .13) {
    const g = this._env(bus, t, .005, dur, vol, .001, .1);
    [[1, 1], [2, .4], [3, .15], [4, .07]].forEach(([m, a]) => { const gg = this.ctx.createGain(); gg.gain.value = a; gg.connect(g); this._osc(m === 1 ? 'triangle' : 'sine', mtof(note) * m, t, dur + .2, gg); });
  }
  bell(bus, t, note, vol = .08) {
    const g = this._env(bus, t, .003, 2.2, vol, .001, .2);
    const m = this.ctx.createOscillator(), mg = this.ctx.createGain(); m.frequency.value = mtof(note) * 3.5; mg.gain.setValueAtTime(mtof(note) * 1.5, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.5);
    const c = this.ctx.createOscillator(); c.frequency.value = mtof(note); m.connect(mg); mg.connect(c.frequency); c.connect(g); c.start(t); m.start(t); c.stop(t + 2.5); m.stop(t + 2.5);
  }
  bass(bus, t, note, dur = .4, vol = .22, type = 'sawtooth', cut = 500) {
    const lp = this._filter('lowpass', cut, 3, bus); lp.frequency.setValueAtTime(cut * 2.5, t); lp.frequency.exponentialRampToValueAtTime(cut * .5, t + dur);
    const g = this._env(lp, t, .01, dur * .9, vol, .3, .05); this._osc(type, mtof(note), t, dur + .1, g);
    const s = this.ctx.createGain(); s.gain.value = .7; s.connect(g); this._osc('sine', mtof(note - 12), t, dur + .1, s);
  }
  lead(bus, t, note, dur = .3, vol = .1, type = 'square', cut = 2500) {
    const lp = this._filter('lowpass', cut, 2, bus); const g = this._env(lp, t, .01, dur * .6, vol, .5, .08, dur * .2);
    const o = this._osc(type, mtof(note), t, dur + .2, g); const o2 = this._osc(type, mtof(note), t, dur + .2, g); o2.detune.value = 9; o.detune.value = -9;
    const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + dur + .3);
  }
  kick(bus, t, vol = .5) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .35);
  }
  snare(bus, t, vol = .25) {
    const n = this._noiseSrc(); const f = this._filter('highpass', 1500, .7, this._env(bus, t, .002, .16, vol, .001, .02)); n.connect(f); n.start(t, Math.random()); n.stop(t + .2);
    const g = this._env(bus, t, .002, .09, vol * .6, .001, .01); this._osc('triangle', 190, t, .15, g);
  }
  hat(bus, t, vol = .07, open = false) {
    const n = this._noiseSrc(); const f = this._filter('highpass', 7500, .5, this._env(bus, t, .001, open ? .22 : .04, vol, .001, .01)); n.connect(f); n.start(t, Math.random()); n.stop(t + .3);
  }
  taiko(bus, t, vol = .55, pitch = 90) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(pitch * 1.6, t); o.frequency.exponentialRampToValueAtTime(pitch * .5, t + .35);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .75);
    const n = this._noiseSrc(); const f = this._filter('lowpass', 900, 1, this._env(bus, t, .002, .12, vol * .5, .001, .02)); n.connect(f); n.start(t, Math.random()); n.stop(t + .2);
  }
  brass(bus, t, note, dur = 1.2, vol = .12) {
    const lp = this._filter('lowpass', 400, 1.2, bus); lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(2200, t + dur * .35); lp.frequency.linearRampToValueAtTime(600, t + dur);
    const g = this._env(lp, t, .08, dur * .5, vol, .7, .25, dur * .2); [-6, 0, 6].forEach((d) => { const o = this._osc('sawtooth', mtof(note), t, dur + .4, g); o.detune.value = d; });
  }
  choir(bus, t, notes, dur = 4, vol = .07) {
    const g = this._env(bus, t, dur * .4, dur * .2, vol, .9, dur * .4, dur * .1);
    notes.forEach((n) => { const o = this._osc('sawtooth', mtof(n), t, dur + .2, null);
      [[700, 8], [1100, 10], [2600, 12]].forEach(([f, q]) => { const bp = this._filter('bandpass', f, q, g); o.connect(bp); }); });
  }
  sub(bus, t, note, dur, vol = .2) { const g = this._env(bus, t, dur * .3, dur * .4, vol, .8, dur * .3); this._osc('sine', mtof(note), t, dur + .1, g); }

  // ------------------------------------------------------------------ themes (each returns schedule function)
  _themes() {
    const A = this;
    const arpPick = (root, scale, oct = 0) => root + 12 * oct + pick(scale);
    return {
      menu: { bpm: 76, run(s, bar, t, b, d) {
        const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]][bar % 4]; const sp = d;
        if (s === 0) A.pad(b, t, prog.map((n) => n - 12), sp * 16, .09, 'triangle', 900);
        if (s % 2 === 0 && Math.random() < .8) A.piano(b, t, prog[(s / 2) % 3] + (s % 8 === 0 ? 12 : 12 * ((s / 2) % 2)), 1.6, .1);
        if (s === 8 && Math.random() < .6) A.bell(b, t, arpPick(prog[0], PENT, 2), .05);
      } },
      city_day: { bpm: 112, run(s, bar, t, b, d, int) {
        const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]]; const root = [45, 41, 36, 43][bar % 4]; const ch = chords[bar % 4];
        if (s % 4 === 0) A.kick(b, t, .42); if (s === 4 || s === 12) A.snare(b, t, .2); A.hat(b, t, s % 2 ? .04 : .07, s === 14);
        if ([0, 3, 6, 10, 12].includes(s)) A.bass(b, t, root + (s === 12 ? 7 : 0), d * 1.6, .2, 'sawtooth', 600);
        if ([2, 5, 8, 11, 14].includes(s)) A.pluck(b, t, ch[(s / 2 | 0) % 4] + 12, .25, .09, 'square', 2200);
        if (s === 0) A.pad(b, t, ch, d * 16, .05, 'sawtooth', 900);
        if (bar % 2 === 1 && [1, 5, 9, 13].includes(s) && Math.random() < .75) A.lead(b, t, arpPick(60, PENT, 1), d * 1.8, .06, 'triangle', 3500);
      } },
      city_night: { bpm: 96, run(s, bar, t, b, d) {
        const roots = [38, 34, 41, 36]; const r = roots[bar % 4]; const ch = [[r + 12, r + 15, r + 19], [r + 12, r + 16, r + 19]][0];
        if (s % 8 === 0) A.kick(b, t, .4); if (s === 8) A.snare(b, t, .17); if (s % 2 === 0) A.hat(b, t, .035);
        if (s % 2 === 0) A.bass(b, t, r + (s % 8 === 6 ? 12 : 0), d * 1.7, .18, 'sawtooth', 420);
        A.pluck(b, t, ch[(s * 3 % 3 + (s >> 2)) % 3] + 12 + (s % 4 === 3 ? 12 : 0), .3, .06, 'sawtooth', 1800);
        if (s === 0) A.pad(b, t, ch.map((n) => n + 12), d * 16, .06, 'sawtooth', 1100);
        if (bar % 4 === 3 && s % 4 === 0 && Math.random() < .8) A.lead(b, t, arpPick(r + 36, MINPENT), d * 3, .05, 'sawtooth', 2800);
      } },
      lofi: { bpm: 70, run(s, bar, t, b, d) {
        const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [55, 59, 62, 65]]; const ch = chords[bar % 4];
        const sw = s % 2 ? d * .35 : 0; t += sw;
        if (s === 0 || s === 10) A.kick(b, t, .3); if (s === 4 || s === 12) A.snare(b, t, .1); if (s % 2 === 0) A.hat(b, t, .03);
        if (s === 0 || s === 6 || s === 8) ch.forEach((n, i) => A.piano(b, t + i * .012, n, 1.8, .06));
        if (s % 4 === 2 && Math.random() < .5) A.piano(b, t, arpPick(ch[0], PENT, 1), 1.2, .08);
        if (s % 4 === 0) A.bass(b, t, ch[0] - 24, d * 3, .16, 'sine', 400);
      } },
      wild_day: { bpm: 66, run(s, bar, t, b, d) {
        const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]; const ch = chords[bar % 4];
        if (s === 0) A.pad(b, t, ch.map((n) => n - 12), d * 16, .08, 'triangle', 800);
        if (s % 4 === 0 && Math.random() < .55) A.piano(b, t, arpPick(ch[0], PENT, 1 + (Math.random() < .3 ? 1 : 0)), 2, .085);
        if (s === 6 && Math.random() < .4) A.bell(b, t, arpPick(ch[0], PENT, 2), .045);
        if (bar % 4 === 2 && s === 0) A.pluck(b, t, ch[2] + 12, 1, .05, 'sine', 1400);
      } },
      wild_night: { bpm: 54, run(s, bar, t, b, d, int) {
        const r = [45, 43, 41, 40][bar % 4];
        if (s === 0) { A.sub(b, t, r - 12, d * 16, .16); A.pad(b, t, [r, r + 3, r + 7], d * 16, .05, 'sawtooth', 450); }
        if (s % 8 === 4 && Math.random() < .5) A.bell(b, t, arpPick(r + 24, MINPENT), .06);
        if (s === 12 && Math.random() < .35) A.piano(b, t, arpPick(r + 12, MINPENT, 1), 3, .07);
        if (bar % 8 === 7 && s === 8) A.taiko(b, t, .2, 60);
      } },
      cave: { bpm: 40, run(s, bar, t, b, d) {
        if (s === 0) { A.sub(b, t, 33 + (bar % 3) * 2, d * 16, .18); A.pad(b, t, [45 + (bar % 2) * 3, 52], d * 16, .04, 'triangle', 300); }
        if (s === 8 && Math.random() < .4) A.bell(b, t, arpPick(69, MINPENT), .045);
        if (s === 5 && Math.random() < .2) A.taiko(b, t, .15, 45);
      } },
      bedwars: { bpm: 140, run(s, bar, t, b, d) {
        const r = [40, 40, 43, 38][bar % 4]; const ch = [r + 12, r + 15, r + 19];
        if (s % 4 === 0) A.kick(b, t, .5); if (s === 4 || s === 12) A.snare(b, t, .24); A.hat(b, t, s % 2 ? .06 : .035, s === 14);
        if (s % 2 === 0 || s === 3 || s === 11) A.bass(b, t, r + (s === 6 ? 12 : s === 10 ? 7 : 0), d * 1.7, .22, 'sawtooth', 700);
        A.pluck(b, t, ch[s % 3] + 12 * ((s >> 2) % 2), .2, .07, 'square', 2600);
        if (s === 0) A.pad(b, t, ch.map((n) => n + 12), d * 16, .05, 'sawtooth', 1400);
        if (s % 8 === 0 && bar % 2) A.lead(b, t, arpPick(r + 36, MINPENT), d * 4, .06, 'sawtooth', 3200);
      } },
      dragon: { bpm: 100, run(s, bar, t, b, d, int) {
        const r = [38, 38, 36, 34][bar % 4];
        if (s === 0) { A.choir(b, t, [r + 12, r + 19, r + 24], d * 16, .06); A.sub(b, t, r - 12, d * 16, .22); }
        if (s % 8 === 0) A.taiko(b, t, .6, 70); if (s === 4 || s === 12 || (int > .5 && s % 2 === 0)) A.taiko(b, t, .35, 100);
        if ([0, 6, 10].includes(s)) A.brass(b, t, r + 12 + (s === 10 ? 3 : s === 6 ? 7 : 0), d * 6, .1);
        if (int > .6 && s % 2 === 1) A.hat(b, t, .05);
        if (bar % 4 === 3 && s === 12) A.brass(b, t, r + 24, d * 4, .1);
      } },
      victory: { bpm: 120, once: true, run(s, bar, t, b, d) {
        const mel = [60, 64, 67, 72, 71, 72, 76, 79]; if (bar > 2) return;
        if (bar === 0 && s % 2 === 0) A.brass(b, t, mel[(s / 2) % 8] , d * 2, .1);
        if (bar === 1 && s === 0) { A.pad(b, t, [60, 64, 67, 72], d * 16, .1, 'sawtooth', 1800); A.brass(b, t, 79, d * 8, .12); A.kick(b, t, .5); }
        if (bar === 0 && s % 4 === 0) A.kick(b, t, .4); if (bar === 0 && s % 4 === 2) A.hat(b, t, .06);
        if (bar === 1 && s % 4 === 0) A.bell(b, t, 84 - (s / 2), .07);
      } },
      defeat: { bpm: 56, once: true, run(s, bar, t, b, d) {
        if (bar > 1) return; if (bar === 0 && s === 0) { A.pad(b, t, [48, 51, 55], d * 16, .1, 'triangle', 700); A.sub(b, t, 36, d * 16, .2); }
        if (bar === 0 && s % 4 === 0) A.piano(b, t, [67, 63, 60, 55][s / 4], 2, .1);
      } },
    };
  }

  // ------------------------------------------------------------------ music control
  setTheme(name, fade = 2.2) {
    if (!this.ctx || name === this.themeName) return; if (!this.defs) this.defs = this._themes();
    const def = this.defs[name]; if (!def) return; const t = this.ctx.currentTime;
    if (this.theme) { const old = this.theme; old.bus.gain.cancelScheduledValues(t); old.bus.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { try { old.bus.disconnect(); } catch (e) { /* */ } }, fade * 1500 + 2500); }
    const bus = this.ctx.createGain(); bus.gain.value = 0; bus.gain.setTargetAtTime(1, t, fade / 3); bus.connect(this.musicBus);
    const send = this.ctx.createGain(); send.gain.value = name === 'dragon' || name === 'cave' ? .55 : .3; bus.connect(send); send.connect(this.reverb);
    this.theme = { def, bus, name }; this.themeName = name; this.step = 0; this.nextTime = t + .15; this.themeOnce = false;
    if (this.onTheme) this.onTheme(name, THEME_NAMES[name]);
  }
  setIntensity(v) { this.intensity += (v - this.intensity) * .1; }
  stopMusic() { if (this.theme) { this.theme.bus.gain.setTargetAtTime(0, this.ctx.currentTime, .4); this.theme = null; this.themeName = null; } }

  _schedule() {
    if (!this.ctx || !this.theme) return; const ctx = this.ctx; const th = this.theme; const def = th.def;
    if (ctx.state !== 'running') return;
    const dur = 60 / def.bpm / 4; // sixteenth
    while (this.nextTime < ctx.currentTime + .3) {
      const s = this.step % 16, bar = (this.step / 16) | 0; const t = this.nextTime;
      if (!(def.once && bar > 4)) {
        def.run(s, bar, t, th.bus, dur, this.intensity);
        // adaptive combat layer on any non-boss theme
        if (this.intensity > .35 && this.themeName !== 'dragon' && this.themeName !== 'bedwars' && !def.once) this._combat(th.bus, s, t, dur);
      }
      this.nextTime += dur; this.step++;
    }
  }
  _combat(b, s, t, d) {
    const k = Math.min(1, (this.intensity - .35) / .5);
    if (s % 4 === 0) this.kick(b, t, .3 * k); if (s === 4 || s === 12) this.snare(b, t, .16 * k); if (s % 2 === 0) this.hat(b, t, .04 * k);
    if (s % 8 === 0) this.taiko(b, t, .25 * k, 75);
  }

  // ------------------------------------------------------------------ SFX
  _pan(pos, base = 1) {
    if (!pos) return { gain: base, pan: 0 };
    const l = this.listener; const dx = pos.x - l.x, dy = pos.y - l.y, dz = pos.z - l.z; const dist = Math.hypot(dx, dy, dz);
    const gain = base / (1 + dist * dist * .012); if (gain < .01) return null;
    const rx = Math.cos(l.yaw), rz = -Math.sin(l.yaw); const pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / Math.max(dist, 1) * .9));
    return { gain, pan };
  }
  _out(pos, base = 1) {
    const p = this._pan(pos, base); if (!p) return null; const g = this.ctx.createGain(); g.gain.value = p.gain;
    if (this.ctx.createStereoPanner) { const sp = this.ctx.createStereoPanner(); sp.pan.value = p.pan; g.connect(sp); sp.connect(this.sfxBus); } else g.connect(this.sfxBus);
    return g;
  }
  _burst(out, t, { dur = .1, type = 'lowpass', f = 1000, q = 1, vol = .3, f2 = 0 }) {
    const n = this._noiseSrc(); const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = this._env(out, t, .002, dur, vol, .001, .02); n.connect(fl); fl.connect(g); n.start(t, Math.random() * 1.5); n.stop(t + dur + .1);
  }
  _tone(out, t, { f = 440, f2 = 0, dur = .15, type = 'sine', vol = .2, a = .003 }) {
    const g = this._env(out, t, a, dur, vol, .001, .02); const o = this._osc(type, f, t, dur + .1, g); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  }

  sfx(name, pos = null, opt = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return; const ctx = this.ctx; const t = ctx.currentTime;
    const now = performance.now(); if (this.lastSfx[name] && now - this.lastSfx[name] < (opt.throttle ?? 40)) return; this.lastSfx[name] = now;
    const o = this._out(pos, opt.vol ?? 1); if (!o) return; const R = Math.random;
    switch (name) {
      case 'step': { const m = opt.mat || 'stone';
        if (m === 'grass') this._burst(o, t, { dur: .09, f: 600 + R() * 200, vol: .22 });
        else if (m === 'sand') this._burst(o, t, { dur: .11, type: 'highpass', f: 2200, vol: .14 });
        else if (m === 'wood') { this._tone(o, t, { f: 180 + R() * 30, f2: 100, dur: .08, type: 'triangle', vol: .22 }); this._burst(o, t, { dur: .05, f: 1500, type: 'bandpass', vol: .1 }); }
        else if (m === 'water') this._burst(o, t, { dur: .25, type: 'bandpass', f: 900, f2: 400, q: 2, vol: .25 });
        else this._burst(o, t, { dur: .06, type: 'bandpass', f: 1300 + R() * 300, q: 2, vol: .25 }); break; }
      case 'mine': { const m = opt.mat || 'stone'; if (m === 'wood') this._tone(o, t, { f: 220 + R() * 40, f2: 120, dur: .09, type: 'square', vol: .1 }); else if (m === 'glass') this._tone(o, t, { f: 2200, dur: .05, vol: .08 }); else this._burst(o, t, { dur: .07, type: 'bandpass', f: 1500, q: 3, vol: .25 }); break; }
      case 'break': { const m = opt.mat || 'stone'; if (m === 'glass') { for (let i = 0; i < 5; i++) this._tone(o, t + i * .015, { f: 2500 + R() * 2500, dur: .1, vol: .08 }); } else if (m === 'wood') { this._tone(o, t, { f: 200, f2: 70, dur: .18, type: 'triangle', vol: .3 }); this._burst(o, t, { dur: .12, f: 1200, vol: .2 }); } else this._burst(o, t, { dur: m === 'grass' ? .12 : .18, f: m === 'grass' ? 900 : 2400, f2: 300, vol: .45 }); break; }
      case 'place': this._tone(o, t, { f: 260, f2: 160, dur: .08, type: 'triangle', vol: .22 }); this._burst(o, t, { dur: .06, f: 1000, vol: .18 }); break;
      case 'jump': this._burst(o, t, { dur: .08, type: 'highpass', f: 800, vol: .1 }); break;
      case 'land': this._burst(o, t, { dur: .12, f: 400, vol: .3 }); break;
      case 'hurt': this._tone(o, t, { f: 300, f2: 110, dur: .22, type: 'sawtooth', vol: .28 }); this._burst(o, t, { dur: .1, f: 1500, vol: .2 }); break;
      case 'hit': this._burst(o, t, { dur: .09, type: 'bandpass', f: 900, q: 1.5, vol: .5 }); this._tone(o, t, { f: 140, f2: 70, dur: .1, type: 'square', vol: .12 }); break;
      case 'swing': this._burst(o, t, { dur: .15, type: 'bandpass', f: 600, f2: 2400, q: 1, vol: .12 }); break;
      case 'eat': for (let i = 0; i < 3; i++) this._burst(o, t + i * .11, { dur: .07, f: 1100, type: 'bandpass', q: 2, vol: .3 }); break;
      case 'pickup': this._tone(o, t, { f: 600, f2: 1200, dur: .09, type: 'sine', vol: .14 }); break;
      case 'coin': this._tone(o, t, { f: 988, dur: .07, type: 'square', vol: .1 }); this._tone(o, t + .07, { f: 1319, dur: .3, type: 'square', vol: .1 }); break;
      case 'click': this._tone(o, t, { f: 700, f2: 500, dur: .04, type: 'square', vol: .08 }); break;
      case 'open': this._tone(o, t, { f: 400, f2: 800, dur: .1, vol: .1 }); break;
      case 'error': this._tone(o, t, { f: 160, dur: .15, type: 'square', vol: .12 }); break;
      case 'craft': this._tone(o, t, { f: 523, dur: .08, type: 'triangle', vol: .15 }); this._tone(o, t + .08, { f: 784, dur: .12, type: 'triangle', vol: .15 }); break;
      case 'mission': [523, 659, 784, 1047].forEach((f, i) => this._tone(o, t + i * .09, { f, dur: .25, type: 'triangle', vol: .13 })); break;
      case 'portal': this._tone(o, t, { f: 120, f2: 900, dur: 1.2, type: 'sawtooth', vol: .15 }); this._burst(o, t, { dur: 1.1, type: 'bandpass', f: 400, f2: 3000, q: 4, vol: .3 }); break;
      case 'explode': this._burst(o, t, { dur: .9, f: 1800, f2: 80, vol: .9 }); this._tone(o, t, { f: 90, f2: 30, dur: .8, vol: .6 }); break;
      case 'fireball': this._burst(o, t, { dur: .5, type: 'bandpass', f: 500, f2: 1800, q: 2, vol: .35 }); this._tone(o, t, { f: 300, f2: 120, dur: .5, type: 'sawtooth', vol: .1 }); break;
      case 'roar': { const g = this._env(o, t, .15, 1.2, .5, .5, .8, .4); const lp = this._filter('lowpass', 700, 3, g); lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1500, t + .6); lp.frequency.linearRampToValueAtTime(250, t + 2);
        const oo = this._osc('sawtooth', 90, t, 2.6, lp); oo.frequency.linearRampToValueAtTime(55, t + 2.2); const o2 = this._osc('square', 93, t, 2.6, lp); o2.frequency.linearRampToValueAtTime(58, t + 2.2);
        this._burst(o, t, { dur: 2, type: 'bandpass', f: 600, f2: 200, q: 1.5, vol: .5 }); break; }
      case 'flap': this._burst(o, t, { dur: .35, f: 300, f2: 120, vol: .4 }); break;
      case 'zombie': { const f = 100 + R() * 25; const g = this._env(o, t, .05, .5, .22, .4, .3); const lp = this._filter('lowpass', 500, 4, g); const oo = this._osc('sawtooth', f, t, 1.1, lp); oo.frequency.linearRampToValueAtTime(f * .7, t + .9); break; }
      case 'pig': this._tone(o, t, { f: 420, f2: 260, dur: .13, type: 'square', vol: .12 }); this._tone(o, t + .15, { f: 380, f2: 220, dur: .15, type: 'square', vol: .1 }); break;
      case 'horn': { const g = this._env(o, t, .01, .3, .2, .9, .08, .3); [349, 440].forEach((f) => this._osc('sawtooth', f, t, .8, g)); break; }
      case 'bed': this._tone(o, t, { f: 200, f2: 50, dur: .9, type: 'sawtooth', vol: .35 }); this._burst(o, t, { dur: .6, f: 1500, f2: 100, vol: .5 }); break;
      case 'bow': this._burst(o, t, { dur: .12, type: 'bandpass', f: 1200, q: 3, vol: .3 }); this._tone(o, t, { f: 220, f2: 90, dur: .12, type: 'triangle', vol: .2 }); break;
      case 'splash': this._burst(o, t, { dur: .35, type: 'bandpass', f: 1200, f2: 300, q: 1.5, vol: .5 }); break;
      case 'thunder': this._burst(o, t, { dur: 3.5, f: 500, f2: 60, vol: 1.1 }); break;
      case 'crystal': for (let i = 0; i < 6; i++) this._tone(o, t + i * .02, { f: 1800 + R() * 3000, dur: .4, vol: .08 }); this._burst(o, t, { dur: .4, f: 3000, f2: 400, vol: .4 }); break;
      case 'levelup': [392, 523, 659, 784, 1047].forEach((f, i) => this._tone(o, t + i * .08, { f, dur: .3, type: 'square', vol: .1 })); break;
      case 'gun': this._burst(o, t, { dur: .16, f: 3500, f2: 200, vol: .55 }); this._tone(o, t, { f: 180, f2: 45, dur: .12, type: 'square', vol: .18 }); break;
      case 'shotgun': this._burst(o, t, { dur: .45, f: 2600, f2: 90, vol: .9 }); this._tone(o, t, { f: 110, f2: 35, dur: .3, type: 'sawtooth', vol: .3 }); break;
      case 'ding': this._tone(o, t, { f: 1568, dur: .5, vol: .1 }); break;
      case 'door': this._burst(o, t, { dur: .12, f: 400, vol: .2 }); break;
      case 'siren': for (let i = 0; i < 4; i++) this._tone(o, t + i * .5, { f: i % 2 ? 700 : 950, dur: .45, type: 'sawtooth', vol: .04 }); break;
    }
  }

  // ------------------------------------------------------------------ engine (cars)
  startEngine() {
    if (!this.ctx || this.engine) return; const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0; const lp = this._filter('lowpass', 500, 1, g); g.connect(this.sfxBus);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 40; const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 20;
    const og = ctx.createGain(); og.gain.value = .5; o1.connect(lp); o2.connect(og); og.connect(lp); o1.start(); o2.start();
    g.gain.setTargetAtTime(.12, ctx.currentTime, .3); this.engine = { g, lp, o1, o2 };
  }
  setEngine(speed01, throttle) {
    if (!this.engine) return; const t = this.ctx.currentTime; const f = 38 + speed01 * 90 + throttle * 12;
    this.engine.o1.frequency.setTargetAtTime(f, t, .08); this.engine.o2.frequency.setTargetAtTime(f / 2, t, .08);
    this.engine.lp.frequency.setTargetAtTime(350 + speed01 * 900 + throttle * 300, t, .1); this.engine.g.gain.setTargetAtTime(.08 + speed01 * .08 + throttle * .04, t, .1);
  }
  stopEngine() { if (!this.engine) return; const e = this.engine; this.engine = null; e.g.gain.setTargetAtTime(0, this.ctx.currentTime, .15); setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (x) { /* */ } }, 600); }

  // ------------------------------------------------------------------ ambience
  _loopNoise(type, f, q, vol) {
    const ctx = this.ctx; const n = this._noiseSrc(true); const fl = this._filter(type, f, q, null); const g = ctx.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(g); g.connect(this.ambBus); n.start();
    return { g, fl, vol };
  }
  _startAmbience() {
    this.amb.wind = this._loopNoise('bandpass', 400, .6, .3); this.amb.rain = this._loopNoise('highpass', 3200, .4, .35);
    this.amb.city = this._loopNoise('lowpass', 220, .8, .3); this.amb.water = this._loopNoise('bandpass', 800, 1, .15); this.amb.cave = this._loopNoise('lowpass', 120, 2, .4);
    // wind LFO
    const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = .12; lg.gain.value = 180; lfo.connect(lg); lg.connect(this.amb.wind.fl.frequency); lfo.start();
    this._ambTimer = setInterval(() => this._ambEvents(), 700);
    this.ambState = { wind: 0, rain: 0, city: 0, water: 0, cave: 0, birds: 0, crickets: 0, siren: 0 };
  }
  setAmbience(s) { this.ambState = Object.assign(this.ambState || {}, s); const t = this.ctx?.currentTime; if (!t) return;
    for (const k of ['wind', 'rain', 'city', 'water', 'cave']) this.amb[k]?.g.gain.setTargetAtTime((s[k] ?? 0) * this.amb[k].vol, t, .8); }
  _ambEvents() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.ambState) return; const s = this.ambState; const t = this.ctx.currentTime; const R = Math.random;
    if (s.birds > 0 && R() < .35 * s.birds) { const o = this.ctx.createGain(); o.gain.value = .35 * s.birds; o.connect(this.ambBus); const base = 2200 + R() * 1800; for (let i = 0; i < 2 + (R() * 3 | 0); i++) this._tone(o, t + i * .11, { f: base, f2: base * (1.2 + R() * .4), dur: .08, vol: .05 }); }
    if (s.crickets > 0 && R() < .6 * s.crickets) { const o = this.ctx.createGain(); o.gain.value = .3 * s.crickets; o.connect(this.ambBus); for (let i = 0; i < 4; i++) this._tone(o, t + i * .06, { f: 4300, dur: .04, vol: .035 }); }
    if (s.city > .3 && R() < .05) { const o = this.ctx.createGain(); o.gain.value = .3; o.connect(this.ambBus); this._tone(o, t, { f: 330, f2: 300, dur: .35, type: 'sawtooth', vol: .04 }); }
    if (s.thunder && R() < .12) this.sfx('thunder', null, { vol: .6 });
    if (s.owl && R() < .06) { const o = this.ctx.createGain(); o.gain.value = .3; o.connect(this.ambBus); this._tone(o, t, { f: 420, f2: 380, dur: .35, vol: .06 }); this._tone(o, t + .5, { f: 400, f2: 340, dur: .5, vol: .06 }); }
  }
}

export const audio = new AudioEngine();
