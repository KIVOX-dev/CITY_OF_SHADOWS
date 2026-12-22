// Traffic-light and lamp posts. A car going fast enough knocks one over: it bends, topples, lies there for ten seconds
// and is gone. It is put back once you are far away.
import * as THREE from 'three';
import { GY } from './world.js';

const STUB = .8, LIE = 10, V = THREE.Vector3;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const dark = new THREE.MeshLambertMaterial({ color: 0x262a30 }), grey = new THREE.MeshLambertMaterial({ color: 0x8b929c }), bulb = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });

// the loose copy that falls: a stub, and above it the rest of the post on a hinge
function wreck(pole) {
  const root = new THREE.Group(), tip = new THREE.Group(), bend = new THREE.Group(), top = new THREE.Group();
  root.position.set(pole.x, GY + 1, pole.z); root.add(tip); tip.add(bend); bend.position.y = STUB; bend.add(top); top.rotation.y = pole.ry;
  const add = (to, geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; to.add(m); };
  if (pole.lights) { // traffic light
    add(tip, new THREE.CylinderGeometry(.11, .12, STUB, 8), dark, 0, STUB / 2, 0);
    add(top, new THREE.CylinderGeometry(.09, .11, 2.1, 8), dark, 0, 1.05, 0);
    add(top, new THREE.BoxGeometry(.42, 1.15, .3), dark, 0, 2.55, 0);
    for (const [material, y] of pole.lights) add(top, new THREE.SphereGeometry(.13, 10, 8), material, 0, y - STUB, .15);
  } else { // street lamp, arm over the road
    add(tip, new THREE.CylinderGeometry(.12, .15, STUB, 8), grey, 0, STUB / 2, 0);
    add(top, new THREE.CylinderGeometry(.08, .12, 3.8, 8), grey, 0, 1.9, 0);
    add(top, new THREE.BoxGeometry(.95, .1, .1), grey, -.45, 3.8, 0);
    add(top, new THREE.SphereGeometry(.17, 8, 6), bulb, -.85, 3.75, 0);
  }
  return { root, tip, bend };
}

export class Poles {
  constructor(g, list) { this.g = g; this.list = list; this.down = new Set(); }
  // dx, dz: the way the car was going
  knock(pole, dx, dz) {
    pole.gone = true; this.down.add(pole);
    // hide the post where it stood, remembering how to put it back
    pole.saved = (pole.parts || []).map(([mesh, i]) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); mesh.setMatrixAt(i, HIDDEN); mesh.instanceMatrix.needsUpdate = true; return m; });
    pole.fall = { ...wreck(pole), axis: new V(dz, 0, -dx).normalize(), t: 0 }; this.g.scene.add(pole.fall.root);
  }
  update(dt) {
    for (const pole of this.down) {
      const f = pole.fall;
      if (f) {
        f.t += dt; const k = Math.min(1, f.t / .6) ** 2;
        f.tip.quaternion.setFromAxisAngle(f.axis, .9 * k); f.bend.quaternion.setFromAxisAngle(f.axis, .8 * k);
        if (f.t > LIE) this.remove(pole);
      } else if (Math.hypot(pole.x - this.g.player.pos.x, pole.z - this.g.player.pos.z) > 100) this.restore(pole);
    }
  }
  remove(pole) { if (!pole.fall) return; pole.fall.root.removeFromParent(); pole.fall.root.traverse((o) => o.isMesh && o.geometry.dispose()); pole.fall = null; }
  restore(pole) {
    this.remove(pole); (pole.parts || []).forEach(([mesh, i], n) => { mesh.setMatrixAt(i, pole.saved[n]); mesh.instanceMatrix.needsUpdate = true; });
    pole.gone = false; this.down.delete(pole);
  }
  reset() { for (const pole of [...this.down]) this.restore(pole); }
}
