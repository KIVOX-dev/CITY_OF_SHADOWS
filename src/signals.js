// Traffic lights: two phases, north-south and east-west, shared by every junction.
import * as THREE from 'three';
import { GY } from './world.js';
import { Poles } from './poles.js';

const PHASES = [[8, 'green', 'red'], [2, 'yellow', 'red'], [1, 'red', 'red'], [8, 'red', 'green'], [2, 'red', 'yellow'], [1, 'red', 'red']];
const LAMPS = { red: [0xff2a2a, 1.02], yellow: [0xffc21a, .67], green: [0x28f070, .32] };

export class Signals {
  constructor(g) {
    this.g = g; this.t = 0; this.ns = 'green'; this.ew = 'red'; this.nodes = new Set(); this.mats = { ns: {}, ew: {} };
    const rc = g.meta.city.roadCenters.map((v) => v + .5), rz = g.meta.city.roadZ.map((v) => v + .5), last = rc.length - 1; const heads = [];
    for (let a = 0; a <= last; a++) for (let b = 0; b <= last; b++) {
      if ((a === 0 || a === last) && (b === 0 || b === last)) continue; // corners are just bends
      this.nodes.add(a + ',' + b);
      // one signal per approach, on the driver's right just before the junction
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const na = a - dx, nb = b - dz; if (na < 0 || nb < 0 || na > last || nb > last) continue;
        heads.push({ x: rc[a] - dx * 3.7 - dz * 3.7, z: rz[b] - dz * 3.7 + dx * 3.7, ry: Math.atan2(-dx, -dz), axis: dx ? 'ew' : 'ns' });
      }
    }
    const dummy = new THREE.Object3D();
    const instances = (geometry, material, list, y, out = 0) => {
      const im = new THREE.InstancedMesh(geometry, material, list.length); g.scene.add(im);
      list.forEach((h, i) => { (h.parts ||= []).push([im, i]); dummy.position.set(h.x + Math.sin(h.ry) * out, GY + 1 + y, h.z + Math.cos(h.ry) * out); dummy.rotation.set(0, h.ry, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    };
    const dark = new THREE.MeshLambertMaterial({ color: 0x262a30 });
    instances(new THREE.CylinderGeometry(.09, .12, 2.9, 8), dark, heads, 1.45);
    instances(new THREE.BoxGeometry(.42, 1.15, .3), dark, heads, 3.35);
    for (const axis of ['ns', 'ew']) {
      const list = heads.filter((h) => h.axis === axis);
      for (const [name, [color, up]] of Object.entries(LAMPS)) { const m = new THREE.MeshBasicMaterial({ color }); this.mats[axis][name] = m; instances(new THREE.SphereGeometry(.13, 10, 8), m, list, 2.68 + up, .15); for (const h of list) (h.lights ||= []).push([m, 2.68 + up]); }
    }
    this.poles = new Poles(g, [...heads, ...g.meta.city.lamps]); // posts stop cars, until hit hard enough
    this.update(0);
  }

  update(dt) {
    this.poles.update(dt); this.t += dt; let t = this.t % PHASES.reduce((s, p) => s + p[0], 0);
    for (const [len, ns, ew] of PHASES) { if (t < len) { this.ns = ns; this.ew = ew; break; } t -= len; }
    for (const axis of ['ns', 'ew']) for (const [name, m] of Object.entries(this.mats[axis])) m.color.set(LAMPS[name][0]).multiplyScalar(this[axis] === name ? 1 : .12);
  }

  // How fast a car `along` blocks short of junction (a,b) may go: it stops at the line on red or a fresh yellow.
  limit(a, b, dir, along) {
    if (!this.nodes.has(a + ',' + b)) return Infinity; const light = dir % 2 === 0 ? this.ew : this.ns;
    if (light === 'green' || along < (light === 'yellow' ? 7.5 : 5) || along > 16) return Infinity;
    return Math.max(0, (along - 6) * 1.8);
  }
}
