// "City of Shadows": the Prologue and Act I (Missions 1-5), after the user's story bible.
// Written as a script: each step awaits dialogue, choices and places. Starting a new game drops the old script.
import { GY } from './world.js';
import { Entity, Thug } from './entities.js';
import { makePerson, randomLook } from './people.js';

const $ = (id) => document.getElementById(id);
const look = (hair, top, shirt, extra = {}) => ({ parts: { hair, top, bottom: 'bottom_trousers', boots: 'boots_low', beard: extra.beard ? 'beard_short' : null }, colors: { skin: extra.skin ?? 0xc68e63, hair: extra.hair ?? 0x1c1410, shirt, trousers: extra.trousers ?? 0x1c1f2a, boots: 0x141416, belt: 0x15100c, linen: 0xe8e2d6 } });
const CAST = {
  daniel: look('hair_short', 'top_long', 0x23262e, { beard: true }),
  suit: look('hair_balding', 'top_long', 0x101014),
  ryan: look('hair_tousled', 'top_long', 0x8a2431),
  mom: look('hair_bun', 'top_long', 0x55606e, { hair: 0x4a4038, skin: 0xe0ac80 }),
  marcus: look('hair_short', 'top_tee', 0x151515, { beard: true, skin: 0x9a6440 }),
  mike: look('hair_short', 'top_tee', 0x6a7a52, { skin: 0x9a6440, trousers: 0x3a3020 }),
  morgan: look('hair_ponytail', 'top_long', 0x33415c, { skin: 0xe0ac80, hair: 0x3a2a20 }),
};

class Actor extends Entity {
  constructor(g, x, z, lookName) {
    super(g); this.type = 'actor'; this.pos.set(x, GY + 1, z);
    this.model = makePerson(CAST[lookName] || randomLook()); this.group.add(this.model.group); this.sync();
  }
  update(dt) {
    const p = this.g.player.pos; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 9) this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.model.update(dt); this.sync();
  }
}

export class Story {
  constructor(g) { this.g = g; this.run = 0; this.actors = []; this.line = null; this.locked = false; }
  get talking() { return !!this.line || this.locked; }

  // ------------------------------------------------------------ script helpers
  // every wait checks that the script it belongs to is still the current one
  wait(executor) { const run = this.run; return new Promise((resolve) => executor((v) => { if (run === this.run) resolve(v); })); }
  sleep(s) { return this.wait((done) => setTimeout(done, s * 1000)); }
  say(name, text, options) {
    return this.wait((done) => {
      this.line = { options, done, since: performance.now() };
      $('dlgName').textContent = name; $('dlgText').textContent = text;
      const tch = document.body.classList.contains('touch'); const ch = $('dlgChoices'); ch.innerHTML = (options || []).map((o, i) => `<div data-i="${i}">${tch ? '' : `<b>${i + 1}</b> `}${o}</div>`).join('');
      if (tch) for (const d of ch.children) { const pick = (ev) => { ev.preventDefault(); ev.stopPropagation(); this.input('Digit' + (+d.dataset.i + 1)); }; d.addEventListener('touchend', pick); d.addEventListener('click', pick); }
      $('dlgHint').textContent = tch ? (options ? 'Tap an answer' : 'Tap to continue ▶') : options ? `Press 1-${options.length}` : 'E to continue'; $('dlg').classList.remove('hidden');
    });
  }
  choose(name, text, options) { return this.say(name, text, options); }
  input(code) {
    const l = this.line; if (!l || performance.now() - l.since < 250) return;
    let value;
    if (l.options) { const i = parseInt(code.replace(/^(Digit|Numpad)/, ''), 10) - 1; if (!(i >= 0 && i < l.options.length)) return; value = i; }
    else if (!['KeyE', 'Space', 'Enter', 'Click'].includes(code)) return;
    this.line = null; $('dlg').classList.add('hidden'); this.g.audio.sfx('click'); l.done(value);
  }
  async card(text, seconds) { $('card').textContent = text; $('card').classList.add('on'); await this.sleep(seconds); }
  uncard() { $('card').classList.remove('on'); }
  actor(x, z, who) { const a = this.g.addEntity(new Actor(this.g, x, z, who)); this.actors.push(a); return a; }
  dismiss(...list) { for (const a of list) a.alive = false; }
  // put an objective on the map and wait for the player to get there
  goto(text, x, z, { r = 3, car = false } = {}) {
    return this.wait((done) => { this.g.city.mission = { type: 'story', story: true, text, target: { x, z, r }, needCar: car, done }; this.g.ui.refreshMission(); this.g.audio.sfx('mission'); });
  }
  takedown(text, x, z) {
    return this.wait((done) => { const thug = this.g.addEntity(new Thug(this.g, x, z)); this.g.city.mission = { type: 'story', story: true, text, thug, done }; this.g.ui.refreshMission(); this.g.audio.sfx('mission'); });
  }
  title(name, small) { this.g.ui.banner(name, small, '#e0252f'); this.g.audio.sfx('mission'); }
  rain(on) { const e = this.g.env; e.rainTarget = on ? .9 : 0; e.rain = on ? Math.max(e.rain, .6) : e.rain; e.weatherTimer = on ? 1e9 : 90; }
  place(x, z, yaw) { const p = this.g.player; p.pos.set(x, GY + 1.05, z); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = 0; }

  // ------------------------------------------------------------ start / stop
  reset() {
    this.run++; this.line = null; this.locked = false; this.dismiss(...this.actors); this.actors = [];
    const g = this.g, p = g.player; p.eyeH = 1.62; p.view = 3; g.timeFrozen = false;
    $('dlg').classList.add('hidden'); $('card').classList.remove('on'); $('watch').classList.add('hidden');
  }

  async start() {
    this.reset(); const g = this.g, p = g.player;
    const steps = [() => this.prologue(), () => this.homecoming(), () => this.butcher(), () => this.garage(), () => this.rainChase(), () => this.redThread()];
    if (p.stats.act < steps.length) { g.timeFrozen = true; g.env.tod = 20.5; }
    if (p.stats.act > 0) $('watch').classList.remove('hidden');
    for (let i = p.stats.act; i < steps.length; i++) {
      await steps[i](); p.stats.act = i + 1; g.save(true); await this.sleep(i ? 3.5 : .5);
    }
    g.timeFrozen = false;
  }

  // a spot k rows inside the front wall of the family apartment
  home(k, side = 0) { const h = this.g.meta.city.home; return [h.door.x + .5 + side, h.door.z + .5 - h.front * k]; }
  get facingDoor() { return this.g.meta.city.home.front > 0 ? 0 : Math.PI; }

  // ------------------------------------------------------------ the script
  async prologue() {
    const g = this.g, p = g.player; this.locked = true; this.rain(true);
    p.stats.flags = {}; this.place(...this.home(5.3, .4), this.facingDoor); p.view = 1; p.eyeH = 1.05; p.pitch = .05;
    await this.card('FOURTEEN YEARS AGO\n\nEastside. Rain.', 3); this.uncard(); this.locked = false;
    const daniel = this.actor(...this.home(3.4), 'daniel'), a = this.actor(...this.home(2.2, -1.6), 'suit'), b = this.actor(...this.home(2.2, 1.6), 'suit');
    await this.say('Alex, age 11', 'Dad is putting on his dark coat. He pours a glass of water and never drinks it. A brass pocket watch goes down on the kitchen table.');
    await this.say('Man in an expensive coat', 'Take your time, Mr. Carter. We are in no hurry at all.');
    const c = await this.choose('Alex, age 11', 'They are polite. That is what scares you.', ['Creep down two steps', 'Pick up the watch', 'Stay very still']);
    p.stats.flags.prologue = ['crept', 'watch', 'still'][c];
    if (c === 0) this.place(...this.home(4.6, .4), this.facingDoor);
    if (c === 1) await this.say('Alex, age 11', 'The brass is still warm from his hand. You hold it against your pyjamas.');
    await this.say('Daniel Carter', 'Count to a hundred, then go to sleep. I\'ll be home before you finish.');
    this.locked = true; this.dismiss(daniel, a, b);
    for (const n of [1, 2, 3, 4, 5, 9, 16, 27, 41, 58, 73, 88, 99]) await this.card(String(n), n < 5 ? .7 : .22);
    await this.card('⌚ 11:47\n\nThe watch has stopped.\nDaniel never comes home.', 4);
    await this.card('CITY OF SHADOWS\n\nFourteen years later', 3.5);
    p.eyeH = 1.62; p.view = 3; this.rain(false); $('watch').classList.remove('hidden');
    const s = g.meta.spawn; this.place(s.x, s.z, 0); this.uncard(); this.locked = false;
  }

  async homecoming() {
    const g = this.g, p = g.player; const s = g.meta.spawn;
    this.title('HOMECOMING', 'Mission 1');
    const driver = this.actor(s.x + 2.5, s.z + 1.5, 'suit');
    await this.say('Voicemail: Ryan', 'Come home. Please. Mom\'s not saying it, but we\'re in trouble.');
    await this.say('Taxi driver', 'Vesper International to here, one bag. You from Eastside? It isn\'t the same since the Vipers got desperate.');
    await this.say('Alex', 'It was never the same. (F takes a car. M opens the city map.)');
    this.dismiss(driver);
    await this.goto('Go to the old family apartment in Eastside.', ...this.home(2.5), { r: 2.2 });
    const mom = this.actor(...this.home(5, -2), 'mom'), ryan = this.actor(...this.home(4, 2), 'ryan');
    await this.say('Alex', 'You count the steps without meaning to. The same number as when you were eleven.');
    await this.say('Mom', 'You should have called first. ...Your father\'s things are gone. Don\'t ask me where.');
    await this.say('Alex', 'One photograph is left. Somebody has cut it in half.');
    const c = await this.choose('Ryan', 'Nice to see you too. Like the jacket? Don\'t ask what it cost.', ['"Ryan. Talk to me. I\'m not leaving."', '"Later. I just got in."']);
    p.stats.flags.ryan = c === 0;
    await this.say('Ryan', c === 0 ? '...Okay. I borrowed from the Vipers. To cover the rent. Marcus Vale holds court at the old butcher shop.' : 'Sure. Later. Mom, tell him where the butcher shop is. He\'ll hear about it anyway.');
    this.dismiss(mom, ryan);
  }

  async butcher() {
    const g = this.g, p = g.player, b = g.meta.city.butcher; const at = (k, side = 0) => [b.door.x + .5 + side, b.door.z + .5 - b.front * k];
    this.title('THE BUTCHER SHOP', 'Mission 2');
    const morgan = this.actor(...at(-.5, 4), 'morgan'); const marcus = this.actor(...at(3), 'marcus');
    await this.goto('Meet Marcus Vale at Vale Butchers.', ...at(1.6), { r: 1.8 });
    await this.say('Marcus Vale', 'Sit, don\'t sit. (He peels an orange, slowly. There is no weapon on the table.)');
    await this.say('Marcus Vale', 'Your brother owes me. But you are Daniel Carter\'s boy, and in this room that is worth something. He was a hero.');
    const c = await this.choose('Marcus Vale', 'So what did you come here to say?', ['"Leave my brother alone."', '"I\'m listening. What do you need?"', '"Put his debt on me."']);
    p.stats.flags.marcus = ['defiant', 'listened', 'paid'][c];
    await this.say('Marcus Vale', ['Loud. Your father was never loud. You will learn, or you won\'t.', 'Good. A man who listens lives longer. The Red Kings are squeezing my streets.', 'Then it is your debt now. I collect in favours, not money.'][c]);
    await this.say('Alex', 'Outside, a woman with a coffee has been watching the door the whole time. She looks away a second too late.');
    this.dismiss(marcus, morgan);
  }

  async garage() {
    const g = this.g, shop = g.meta.city.shops[5] || g.meta.city.shops[0];
    this.title('HOLD THIS', 'Mission 3');
    const mike = this.actor(shop.door.x + 2.5, shop.door.z + .5, 'mike');
    await this.goto(`Find Mike at ${shop.name}.`, shop.door.x + .5, shop.door.z + .5);
    await this.say('Mike Rodriguez', 'Alex?! Fourteen years. Here, hold this. (A wrench. Some things never change.)');
    await this.say('Mike Rodriguez', 'Ryan left an envelope with a man down in Iron Port. Take a car. Walking there, you\'ll be robbed twice.');
    this.dismiss(mike);
    await this.goto('Drive to the drop in Iron Port. (F to take a car)', 247.5, 344.5, { r: 9, car: true });
    await this.say('Alex', 'The envelope holds a receipt, a time, and a hand-painted shipping mark. The man who has the rest is a Viper courier at Eastside Market.');
  }

  async rainChase() {
    const g = this.g, market = g.meta.city.shops[1];
    this.title('RAIN CHASE', 'Mission 4'); this.rain(true);
    await this.say('Mike Rodriguez', 'That courier runs when he sees trouble. Don\'t let him reach the train yard.');
    await this.takedown('Chase down the man in the red shirt near Eastside Market. (Shift to sprint)', market.door.x + .5, market.door.z + .5);
    await this.say('Alex', 'His crate carries the same hand-painted mark. The delivery slip is stamped KANE HOLDINGS, a company that supposedly has nothing to do with street gangs.');
    this.rain(false);
  }

  async redThread() {
    const g = this.g;
    this.title('RED THREAD', 'Mission 5');
    await this.goto('Take the slip back to the apartment.', ...this.home(3), { r: 2.2 });
    const ryan = this.actor(...this.home(4.6, 2), 'ryan');
    await this.say('Alex', 'You pin the cut photograph to the wall, next to a map. One red thread runs to Central Vesper.');
    await this.say('Ryan', g.player.stats.flags.ryan ? 'Whatever this is, I\'m in it with you. Okay?' : 'You\'re doing that thing again. Where you don\'t tell me anything.');
    await this.say('Alex', 'Somewhere, a giant Kane Holdings billboard is still lit. The watch is still stopped.');
    this.dismiss(ryan); this.title('END OF ACT I', 'Free roam: the Dispatcher at the plaza has work.'); this.g.player.addMoney(500);
  }
}
