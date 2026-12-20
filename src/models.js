import * as THREE from 'three';

export function makeLabel(text, { scale = 4, color = '#fff', bg = 'rgba(10,12,24,.65)', glow = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d');
  c.font = 'bold 54px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = Math.min(500, c.measureText(text).width + 40); c.fillStyle = bg; c.beginPath(); c.roundRect((512 - w) / 2, 14, w, 100, 22); c.fill();
  if (glow) { c.shadowColor = '#ff3fa4'; c.shadowBlur = 20; } c.fillStyle = color; c.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); sp.scale.set(scale, scale / 4, 1); sp.renderOrder = 5; return sp;
}
