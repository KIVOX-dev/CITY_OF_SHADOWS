// The adverts of Vesper City. Every brand is made up; the pictures are painted on canvases when the city is built.
import * as THREE from 'three';

// [headline, small print, icon, background top, background bottom, ink]
const WIDE = [
  ['VESPER CITY', 'LIVE. FIGHT. RULE.', '🌃', '#14103a', '#7a1f6a', '#ffd76a'],
  ['MIDNIGHT COLA', 'Stay up. Stay sharp.', '🥤', '#8a0f22', '#e0446a', '#ffffff'],
  ['VALE BUTCHERS', 'Prime cuts. No questions.', '🥩', '#2a0a0a', '#6e1616', '#f4e3c1'],
  ['NEON COAST', 'Where the night never ends', '🌴', '#0b3d5c', '#ff5fa2', '#eafcff'],
  ['BURGER BARN', 'Two for $5 after dark', '🍔', '#f08a2a', '#c43d1e', '#fff6d8'],
  ['IRON PORT FREIGHT', 'We move anything', '🚢', '#1d2b33', '#4a6b74', '#ffcf4a'],
  ['SOL PHARMACY', 'Open all night', '💊', '#0f6b5a', '#2ec4a0', '#ffffff'],
  ['RADIO 88.7', 'The sound of the streets', '📻', '#241046', '#2f7fd0', '#7ff6ff'],
];
const TALL = [
  ['HOTEL', 'CORAL', '🛏', '#10233f', '#1f9fb0', '#ffffff'],
  ['CASINO', 'LUCKY 9', '🎲', '#3a0a3f', '#b0207a', '#ffe27a'],
  ['MOTORS', 'APEX', '🚗', '#111418', '#c0392b', '#ffffff'],
  ['CINEMA', 'ORPHEUM', '🎬', '#1a1230', '#7a52c0', '#ffd76a'],
];

function paint(c, [title, small, icon, top, bottom, ink], w, h) {
  const fill = c.createLinearGradient(0, 0, 0, h); fill.addColorStop(0, top); fill.addColorStop(1, bottom); c.fillStyle = fill; c.fillRect(0, 0, w, h);
  c.shadowBlur = 0; c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.textAlign = 'center'; c.textBaseline = 'middle';
  // largest size up to `size` at which the text still fits across the board
  const write = (text, y, size, font, colour) => { let s = size; do { c.font = font.replace('#', s); s -= 2; } while (c.measureText(text).width > w - 44 && s > 12); c.fillStyle = colour; c.fillText(text, w / 2, y); };
  const wide = w > h; c.shadowColor = ink; c.shadowBlur = 14;
  write(icon, h * (wide ? .24 : .2), wide ? 84 : 110, '#px sans-serif', ink);
  write(title, h * (wide ? .58 : .52), wide ? 70 : 62, '900 #px Impact, "Arial Black", sans-serif', ink);
  c.shadowBlur = 0; write(small, h * (wide ? .82 : .72), wide ? 32 : 46, 'italic 700 #px Georgia, serif', '#ffffff');
}

// All adverts share one texture: wide boards (2:1) in two rows of four, tall ones (1:2) below. Each entry is [u, v, width, height].
export function makeAds() {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const put = (ad, x, y, w, h) => { c.save(); c.translate(x, y); paint(c, ad, w, h); c.restore(); return [x / W, 1 - (y + h) / H, w / W, h / H]; };
  const wide = WIDE.map((ad, i) => put(ad, (i % 4) * 512, Math.floor(i / 4) * 256, 512, 256)), tall = TALL.map((ad, i) => put(ad, i * 256, 512, 256, 512));
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return { material: new THREE.MeshBasicMaterial({ map }), wide, tall };
}
