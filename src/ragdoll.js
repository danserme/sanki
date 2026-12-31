// The fall. Thirteen points joined by bones, thrown off the sled and left to physics: he goes over whatever
// he hit, or bounces off it, and ends up in the snow a different way every time.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), K = 1.22; // K: the rider's scale
// Where each joint sits on the seated rider, and which part of the model carries it
const J = [
  ['torso', [-.12, .08, -.02], .13, 1], ['torso', [.12, .08, -.02], .13, 1], ['torso', [-.235, .535, 0], .12, 1], ['torso', [.235, .535, 0], .12, 1], ['head', [0, .1, 0], .19, 1.1],
  ['torso', [-.345, .335, -.13], .085, 2], ['torso', [.345, .335, -.13], .085, 2], ['torso', [-.21, .355, -.44], .075, 2.6], ['torso', [.21, .355, -.44], .075, 2.6],
  ['legs', [-.165, .265, -.43], .1, 1.6], ['legs', [.165, .265, -.43], .1, 1.6], ['legs', [-.175, .12, -.8], .1, 1.8], ['legs', [.175, .12, -.8], .1, 1.8],
];
const HL = 0, HR = 1, SL = 2, SR = 3, HEAD = 4;
const RIGID = [[HL, HR], [HL, SL], [HL, SR], [HR, SL], [HR, SR], [SL, SR], [HEAD, SL], [HEAD, SR], [SL, 5], [SR, 6], [5, 7], [6, 8], [HL, 9], [HR, 10], [9, 11], [10, 12]];
// Joint limits, as the closest and furthest two points may get
const LIMIT = [[HEAD, HL, .72, 9], [HEAD, HR, .72, 9], [9, 10, .22, .7], [11, 12, .2, .95], [HL, 11, .4, 9], [HR, 12, .4, 9], [SL, 7, .26, 9], [SR, 8, .26, 9], [SL, 9, .36, 9], [SR, 10, .36, 9], [SR, 9, .4, 9], [SL, 10, .4, 9], [HEAD, 7, .27, 9], [HEAD, 8, .27, 9], [7, HL, .24, 9], [8, HR, .24, 9], [7, HR, .27, 9], [8, HL, .27, 9], [7, 8, .16, 9], [5, HL, .26, 9], [6, HR, .26, 9], [11, HEAD, .5, 9], [12, HEAD, .5, 9]];
export const BONES = { armL: [SL, 5], armR: [SR, 6], foreL: [5, 7], foreR: [6, 8], thighL: [HL, 9], thighR: [HR, 10], shinL: [9, 11], shinR: [10, 12] };

const REST = J.map(([part, p]) => (part === 'head' ? V(p[0], p[1] + .775, p[2] - .02) : V(...p)));
const up = V(0, 0, 0), right = V(0, 0, 0), front = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), n = V(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), scale = V(K, K, K);
function frame(p, out) { // how the trunk is turned, from hips and shoulders
  up.copy(p[SL]).add(p[SR]).sub(p[HL]).sub(p[HR]).normalize(); right.copy(p[SR]).sub(p[SL]).add(p[HR]).sub(p[HL]); right.addScaledVector(up, -right.dot(up)).normalize();
  front.crossVectors(up, right).normalize(); return out.setFromRotationMatrix(m4.makeBasis(right, up, a.crossVectors(right, up)));
}
const restInv = frame(REST, new THREE.Quaternion()).invert();

export class Ragdoll {
  /** `parts`: the rider's torso, head and legs groups, still in the riding pose. `env`: ground, obstacles and effects (main.js). */
  constructor(parts, env, { speed, side, fwd, top }) {
    this.env = env; this.t = 0; this.acc = 0; this.still = 0; this.asleep = false; this.side = side; this.hits = 0;
    this.p = J.map(([part, p]) => parts[part].localToWorld(V(...p))); this.road = this.p.map(() => ({ s: null, d: 0 })); this.touch = this.p.map(() => false);
    this.vel = V(0, 0, 0); this.turn = new THREE.Quaternion(); this.centre = V(0, 0, 0); this.mid();
    // Thrown forward and just high enough to clear a car boot; the head leads, the boots catch
    const go = Math.min(11, 3.6 + speed * .3), lift = 1.4 + 4.1 * Math.sqrt(Math.min(1.35, Math.max(.1, top - .3))) * Math.min(1, .55 + speed / 30), pitch = 2.6 + Math.random() * 2.2 + speed * .05, lat = V(-fwd.z, 0, fwd.x);
    const spin = (Math.random() - .5) * 3 + side * 1.6;
    this.o = this.p.map((p) => { a.copy(p).sub(this.centre); const v = fwd.clone().multiplyScalar(go + a.y * pitch - a.dot(lat) * spin); v.y = lift - a.dot(fwd) * pitch * .8; v.addScaledVector(lat, side * (.7 + Math.random() * .9) + a.dot(fwd) * spin); return p.clone().addScaledVector(v, -this.h); });
  }
  h = 1 / 120;
  mid() { this.centre.copy(this.p[HL]).add(this.p[HR]).add(this.p[SL]).add(this.p[SR]).multiplyScalar(.25); }

  update(dt) {
    if (this.asleep) return; this.acc += dt;
    while (this.acc >= this.h) { this.acc -= this.h; this.step(this.h); }
    const c = a.copy(this.centre).clone(); this.mid(); if (dt) this.vel.copy(this.centre).sub(c).divideScalar(dt);
    this.still = this.t > 1.5 && this.vel.lengthSq() < .004 ? this.still + dt : 0; if (this.still > .8) { this.asleep = true; this.vel.set(0, 0, 0); }
  }
  step(h) {
    this.t += h; const { p, o } = this, air = !this.touch[HL] && !this.touch[SL] && !this.touch[HR] && !this.touch[SR];
    for (let i = 0; i < p.length; i++) {
      a.copy(p[i]).sub(o[i]).multiplyScalar(Math.exp(-.35 * h)); o[i].copy(p[i]); p[i].add(a); p[i].y -= 10.2 * h * h;
    }
    frame(p, this.turn);
    if (air && this.t < 1.4) for (const [i, k] of [[7, -1], [8, 1]]) { const w = this.t * 15 + k * 1.3; p[i].addScaledVector(up, Math.sin(w) * 34 * h * h).addScaledVector(right, (k * 12 + Math.cos(w) * 16) * h * h); } // arms windmilling
    for (let it = 0; it < 9; it++) {
      for (const [i, j, rest] of BONE_LENGTHS) this.pull(i, j, rest, 1);
      for (const [i, j, lo, hi] of LIMIT) { const d = p[i].distanceTo(p[j]) / K; if (d < lo) this.pull(i, j, lo * K, .5); else if (d > hi) this.pull(i, j, hi * K, .5); }
      // Knees fold forwards, elbows backwards
      for (const [i, j, k, sg] of [[HL, 9, 11, 1], [HR, 10, 12, 1], [SL, 5, 7, -1], [SR, 6, 8, -1]]) { const e = sg * (p[j].x * front.x + p[j].y * front.y + p[j].z * front.z - ((p[i].x + p[k].x) * front.x + (p[i].y + p[k].y) * front.y + (p[i].z + p[k].z) * front.z) / 2) - .03; if (e < 0) { p[j].addScaledVector(front, -e * sg * .3); p[k].addScaledVector(front, e * sg * .15); } }
    }
    const boxes = this.env.boxes(); for (let i = 0; i < p.length; i++) this.collide(i, h, boxes);
  }
  pull(i, j, rest, k) {
    const A = this.p[i], B = this.p[j], wa = J[i][3], wb = J[j][3]; n.copy(B).sub(A); const l = n.length() || 1e-5; n.multiplyScalar(k * (l - rest) / l / (wa + wb)); A.addScaledVector(n, wa); B.addScaledVector(n, -wb);
  }
  collide(i, h, boxes) {
    const p = this.p[i], R = this.env.road(p, this.road[i]), r = J[i][2] * K; this.touch[i] = false;
    for (const x of boxes) {
      const s0 = R.s - x.s, d0 = R.d - x.d, ds = x.hl + r - Math.abs(s0), dd = x.hw + r - Math.abs(d0), dy = x.top + r - p.y; if (ds <= 0 || dd <= 0 || dy <= 0) continue;
      // Out through the nearest face, a little per step so nothing pops
      if (dy <= ds && dy <= dd) n.set(0, 1, 0); else if (ds < dd) n.set(R.fx, 0, R.fz).multiplyScalar(Math.sign(s0) || -1); else n.set(-R.fz, 0, R.fx).multiplyScalar(Math.sign(d0) || 1);
      this.contact(i, Math.min(dy, ds, dd, .07), h, 3.2, .18);
    }
    const sink = .045, dy = R.y + r - sink - p.y; if (dy > 0) { n.set(0, 1, 0); this.contact(i, dy, h, 7, .06, true); }
  }
  /** Push point i out along n, stop it moving in, rub off the rest. */
  contact(i, depth, h, rub, bounce, snow) {
    const p = this.p[i], o = this.o[i]; b.copy(p).sub(o); const into = b.dot(n); b.addScaledVector(n, -into).multiplyScalar(Math.exp(-rub * h)); if (into < 0) b.addScaledVector(n, -into * bounce); else b.addScaledVector(n, into);
    p.addScaledVector(n, depth); o.copy(p).sub(b); this.touch[i] = true;
    if (-into / h > 2.2 && this.hits < 14) { this.hits++; this.env.thump(p, -into / h, !!snow, this.vel); }
  }
  /** World matrix for a part of the model. `trunk` parts follow the torso; limbs follow their bone. */
  matrix(name, out) {
    frame(this.p, this.turn); q.copy(this.turn).multiply(restInv); let from = HL, base = a;
    if (BONES[name]) { const [i, j] = BONES[name]; from = i; a.copy(REST[j]).sub(REST[i]).applyQuaternion(q).normalize(); b.copy(this.p[j]).sub(this.p[i]).normalize(); q.premultiply(Q2.setFromUnitVectors(a, b)); out.compose(this.p[i], q, scale); base = REST[from]; }
    else if (name === 'head') { // the neck gives a little: aim from between the shoulders to the head
      a.copy(REST[HEAD]).addScaledVector(REST[SL], -.5).addScaledVector(REST[SR], -.5).applyQuaternion(q).normalize(); b.copy(this.p[HEAD]).addScaledVector(this.p[SL], -.5).addScaledVector(this.p[SR], -.5).normalize(); q.premultiply(Q2.setFromUnitVectors(a, b)); out.compose(this.p[HEAD], q, scale); base = V(0, .1, 0);
    } else { a.copy(this.p[HL]).add(this.p[HR]).add(this.p[SL]).add(this.p[SR]).multiplyScalar(.25); out.compose(a, q, scale); base = TRUNK; }
    return out.multiply(m4.makeTranslation(-base.x, -base.y, -base.z));
  }
}
const Q2 = new THREE.Quaternion(), TRUNK = REST[HL].clone().add(REST[HR]).add(REST[SL]).add(REST[SR]).multiplyScalar(.25);
const BONE_LENGTHS = RIGID.map(([i, j]) => [i, j, REST[i].distanceTo(REST[j]) * K]);
