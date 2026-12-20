// Weapons and what the shops sell.
export const WEAPONS = {
  fist: { name: 'Fists', dmg: 8, range: 2.4, cd: .45, melee: true, anim: 'Punch' },
  bat: { name: 'Baseball Bat', dmg: 20, range: 3, cd: .6, melee: true, anim: 'Swing' },
  pistol: { name: 'Pistol', dmg: 24, range: 70, cd: .32, spread: .012, pellets: 1, anim: 'Aim', sound: 'gun' },
  smg: { name: 'SMG', dmg: 14, range: 60, cd: .09, spread: .035, pellets: 1, auto: true, anim: 'Aim', sound: 'gun' },
  shotgun: { name: 'Shotgun', dmg: 13, range: 26, cd: .9, spread: .09, pellets: 7, anim: 'Aim2', sound: 'shotgun' },
};
export const WEAPON_ORDER = ['fist', 'bat', 'pistol', 'smg', 'shotgun'];

export const SHOP = [
  { id: 'burger', icon: '🍔', label: 'Burger (+30 health)', price: 12, heal: 30 },
  { id: 'medkit', icon: '➕', label: 'Med kit (full health)', price: 60, heal: 100 },
  { id: 'armor', icon: '🛡️', label: 'Body armour', price: 250, armor: 100 },
  { id: 'bat', icon: '🏏', label: 'Baseball bat', price: 80, weapon: 'bat' },
  { id: 'pistol', icon: '🔫', label: 'Pistol + 36 rounds', price: 300, weapon: 'pistol', ammo: 36 },
  { id: 'smg', icon: '🔫', label: 'SMG + 120 rounds', price: 900, weapon: 'smg', ammo: 120 },
  { id: 'shotgun', icon: '💥', label: 'Shotgun + 20 shells', price: 750, weapon: 'shotgun', ammo: 20 },
  { id: 'a_pistol', icon: '📦', label: 'Pistol rounds ×36', price: 40, ammoFor: 'pistol', ammo: 36 },
  { id: 'a_smg', icon: '📦', label: 'SMG rounds ×120', price: 90, ammoFor: 'smg', ammo: 120 },
  { id: 'a_shotgun', icon: '📦', label: 'Shotgun shells ×20', price: 70, ammoFor: 'shotgun', ammo: 20 },
];
