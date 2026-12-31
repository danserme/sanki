import * as THREE from 'three';
import { Batch, mat } from './batch.js';
import { solid } from './materials.js';
import { avoska, cloth, riderParts, scarfMaterial } from './models.js';
import { Ragdoll } from './ragdoll.js';

const mesh = (f) => { const b = new Batch(); f(b); const m = new THREE.Mesh(b.geometry(), solid); m.castShadow = true; return m; };

const steel = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0xaebfd6 });
const P3 = (x, y, z) => new THREE.Vector3(x, y, z), at0 = new THREE.Matrix4();
/** Bent tube with rounded ends through a list of points. */
function tube(b, pts, r, color, n = pts.length * 4) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); b.add(new THREE.TubeGeometry(c, n, r, 10), at0, color);
  for (const e of [pts[0], pts[pts.length - 1]]) b.add(new THREE.SphereGeometry(r, 10, 8), mat(e.x, e.y, e.z), color);
}
/** Classic sanki: each side is one steel tube, bent from the runner round the front curl, back under the seat and up into the backrest. */
function sledModel() {
  const STEEL = 0xc3ccd6, WELD = 0x8b949e, WOOD = [0xc8963e, 0x2f6fb0, 0xc8963e, 0xb0302a, 0xc8963e];
  const seat = mesh((b) => {
    const plank = (w, h, d) => { // eased edges and round ends, lying flat
      const q = w * .32, o = new THREE.Shape(), x = w / 2, y = d / 2; o.moveTo(-x + q, -y); o.lineTo(x - q, -y); o.quadraticCurveTo(x, -y, x, -y + q); o.lineTo(x, y - q); o.quadraticCurveTo(x, y, x - q, y); o.lineTo(-x + q, y); o.quadraticCurveTo(-x, y, -x, y - q); o.lineTo(-x, -y + q); o.quadraticCurveTo(-x, -y, -x + q, -y);
      return new THREE.ExtrudeGeometry(o, { depth: h - .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelOffset: -.006, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -h / 2 + .006);
    };
    WOOD.forEach((c, i) => b.add(plank(.088, .026, 1.24 - Math.abs(i - 2) * .035), mat(-.212 + i * .106, .302, .02, -Math.PI / 2), c));
    b.add(plank(.09, .024, .56), mat(0, .6, .7, 0, 0, Math.PI / 2), WOOD[0]); b.add(plank(.07, .022, .53), mat(0, .478, .678, 0, 0, Math.PI / 2), WOOD[3]);
    b.box(0, .315, -.885, .12, .12, .07, 0x2a2d31); // lantern on the front bar
  });
  const m = new Batch();
  for (const e of [-1, 1]) {
    const x = e * .27, pts = [P3(x, .05, .74), P3(x, .026, .66)];
    for (let z = .55; z > -.5; z -= .15) pts.push(P3(x, .02, z));
    for (let k = 0; k <= 16; k++) { const a = k / 16 * Math.PI; pts.push(P3(x * (1 - .06 * k / 16), .175 - .155 * Math.cos(a), -.52 - .36 * Math.sin(a) ** .92)); } // the curl
    for (let z = -.4; z < .5; z += .1) { const f = Math.min(1, (z + .52) / .4); pts.push(P3(x * .94, .33 - .062 * f * f * (3 - 2 * f), z)); }
    pts.push(P3(x * .94, .27, .57), P3(x * .94, .29, .625), P3(x * .94, .34, .652), P3(x * .94, .47, .677), P3(x * .94, .645, .7));
    tube(m, pts, .0165, STEEL, 150);
    for (const y of [.478, .6]) m.add(new THREE.SphereGeometry(.011, 8, 6), mat(x * .9, y, .715 - (.6 - y) * .18), 0xe8eef4);
  }
  for (const z of [-.3, .42]) { // hoops from runner to runner carry the seat
    const y = z < 0 ? .272 : .266, h = [[-.27, .02], [-.262, .12], [-.25, y - .05], [-.21, y], [-.1, y + .004], [.1, y + .004], [.21, y], [.25, y - .05], [.262, .12], [.27, .02]]; tube(m, h.map(([a, c]) => P3(a, c, z)), .0135, STEEL, 60);
    for (const e of [-1, 1]) m.add(new THREE.CylinderGeometry(.021, .026, .03, 10), mat(e * .27, .034, z), WELD);
    for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(.0105, 8, 6), mat(-.212 + i * .106, .3155, z, 0, 0, 0, 1, .5, 1), 0xe8eef4); // bolts
  }
  tube(m, [P3(-.257, .24, -.853), P3(-.12, .245, -.862), P3(.12, .245, -.862), P3(.257, .24, -.853)], .0145, STEEL, 20);
  for (const e of [-1, 1]) m.add(new THREE.TorusGeometry(.02, .005, 6, 14), mat(e * .2, .243, -.862, 0, Math.PI / 2, 0), WELD);
  const frame = new THREE.Mesh(m.geometry(), steel); frame.castShadow = true; seat.add(frame);
  const cord = (list) => mesh((b) => { for (const l of list) tube(b, l.map((p) => P3(...p)), .0085, 0xd8cdb0, 28); });
  const rope = cord([-1, 1].map((e) => [[e * .2, .25, -.88], [e * .215, .36, -.8], [e * .215, .53, -.56], [e * .2, .72, -.3]])), slack = cord([[[-.2, .25, -.88], [-.24, .1, -.98], [-.16, .03, -1.12], [.02, .02, -1.2], [.17, .03, -1.08], [.23, .1, -.96], [.2, .25, -.88]]]);
  slack.visible = false; seat.add(rope, slack); seat.userData = { rope, slack }; return seat;
}

/** A person on classic wooden sanki. Faces -z. */
export class Rider {
  constructor(scene) {
    this.root = new THREE.Group(); scene.add(this.root);
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.sled = sledModel(); this.rope = this.sled.userData.rope; this.slack = this.sled.userData.slack;
    this.lantern = new THREE.Mesh(new THREE.SphereGeometry(.042, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5.6, 3) })); this.lantern.position.set(0, .315, -.925); this.lantern.scale.z = .5;
    this.sled.add(this.lantern);
    this.body = new THREE.Group(); this.body.position.set(0, .34, .16);
    const parts = riderParts(), part = (b) => { const m = new THREE.Mesh(b.geometry(), cloth); m.castShadow = true; return m; };
    this.torso = part(parts.torso); this.legs = new THREE.Group(); this.limbs = {};
    for (const k in parts.limbs) { this.limbs[k] = part(parts.limbs[k]); (/arm|fore/.test(k) ? this.torso : this.legs).add(this.limbs[k]); }
    this.head = new THREE.Group(); this.head.position.set(0, .775, -.02); this.head.add(part(parts.head));
    this.bag = avoska(); this.bag.position.set(.15, .592, .7); this.sled.add(this.bag);
    this.body.add(this.torso, this.legs, this.head);
    this.tilt.add(this.sled, this.body);
    this.root.scale.setScalar(1.22); this.doll = new THREE.Group(); scene.add(this.doll); this.fall = null; // body parts move in here during a fall

    // Scarf: a verlet chain, skinned as a smooth knitted band with a little body to it
    this.N = 13; this.sp = Array.from({ length: this.N }, () => new THREE.Vector3()); [this.sx, this.sq, this.sb] = [0, 1, 2].map(() => this.sp.map((v) => v.clone())); // now, one step ago, last drawn from
    this.SR = 42; this.SC = 6; const nv = (this.SR + 1) * (this.SC + 1), uv = [], idx = [], g = new THREE.BufferGeometry();
    for (let j = 0; j <= this.SR; j++) for (let i = 0; i <= this.SC; i++) { uv.push(i / this.SC, 1 - j / this.SR); if (i && j) { const a = j * (this.SC + 1) + i, b = a - this.SC - 1; idx.push(b - 1, a - 1, a, b - 1, a, b); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.curve = new THREE.CatmullRomCurve3(this.sp, false, 'centripetal');
    this.scarf = new THREE.Mesh(g, scarfMaterial()); this.scarf.frustumCulled = false; this.scarf.castShadow = true; scene.add(this.scarf);

    // Runner tracks
    this.TN = 420; this.tk = 0; this.last = new THREE.Vector3(1e9, 0, 0);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.TN * 24), 3)); tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.TN * 24).map((_, i) => +(i % 3 === 1)), 3));
    const ti = []; for (let i = 0; i < this.TN * 2; i++) { const a = i * 4; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(ti);
    this.track = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x0a1222, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })); this.track.frustumCulled = false; scene.add(this.track);
    this.prevL = null; this.reset();
  }
  reset() {
    this.rope.visible = true; this.slack.visible = false;
    if (this.fall) {
      for (const [k, m] of this.pieces()) { m.matrixAutoUpdate = true; (k === 'torso' || k === 'head' ? this.body : /arm|fore/.test(k) ? this.torso : this.legs).add(m); }
      this.fall = null;
    }
    this.body.position.set(0, .34, .16); this.body.rotation.set(0, 0, 0); this.sled.position.set(0, 0, 0); this.sled.rotation.set(0, 0, 0); this.tilt.rotation.set(0, 0, 0); this.scarfInit = false; this.prevL = null;
  }
  pieces() { return [['torso', this.torso], ['head', this.head], ...Object.entries(this.limbs)]; }
  clearTrack() { this.track.geometry.attributes.position.array.fill(0); this.track.geometry.attributes.position.needsUpdate = true; this.prevL = null; }

  mark(pos, yaw, grounded, up) {
    if (!grounded) { this.prevL = null; return; }
    if (this.prevL && pos.distanceToSquared(this.last) < .16) return;
    this.last.copy(pos);
    const cx = Math.cos(yaw), cz = -Math.sin(yaw), at = (o) => [pos.x + cx * o, up(o) + .025, pos.z + cz * o], now = [at(-.36), at(-.29), at(.29), at(.36)];
    if (this.prevL) { const a = this.track.geometry.attributes.position, k = this.tk * 24; a.array.set([...this.prevL[0], ...this.prevL[1], ...now[0], ...now[1], ...this.prevL[2], ...this.prevL[3], ...now[2], ...now[3]], k); a.needsUpdate = true; this.tk = (this.tk + 1) % this.TN; }
    this.prevL = now;
  }
/** Thrown off the sled. `env` is what he can land on. */
  crash(env, hit) {
    this.rope.visible = false; this.slack.visible = true; // he let go
    this.root.updateMatrixWorld(true); this.fall = new Ragdoll({ torso: this.torso, head: this.head, legs: this.legs }, env, hit); this.fall.speed = hit.speed;
    for (const [, m] of this.pieces()) { this.doll.add(m); m.matrixAutoUpdate = false; } this.pose();
  }
  pose() { for (const [k, m] of this.pieces()) this.fall.matrix(k, m.matrix); this.doll.updateMatrixWorld(true); }

  update(dt, st, time) {
    const k = 1 - Math.exp(-9 * dt);
    this.bag.rotation.z += (st.steer * .5 + Math.sin(time * 5) * .05 - this.bag.rotation.z) * k; this.bag.rotation.x = Math.sin(time * 6.3) * .06;
    this.bag.userData.fill(Math.ceil(st.fruit / 4));
    if (this.fall) {
      const F = this.fall, t = F.t, e = 1 - Math.exp(-5 * t), hop = Math.max(0, t * (2 + F.speed * .05) - 5.4 * t * t); F.update(dt); this.pose();
      // The sled kicks back, hops and settles on its side
      const over = e * 1.42 + Math.sin(Math.min(Math.max(0, t - .45), .5) * 6.28) * .09; this.sled.rotation.set(hop * -.5, F.side * -.75 * e, F.side * over); this.sled.position.set(0, hop + Math.sin(over) * .27, (.35 + F.speed * .025) * e);
    } else {
      this.tilt.rotation.z += (-st.steer * .16 - this.tilt.rotation.z) * k;
      this.torso.rotation.z += (-st.steer * .34 - this.torso.rotation.z) * k; this.head.position.x = Math.sin(-this.torso.rotation.z) * .82;
      const lean = st.tuck ? -.42 : st.brake ? .34 : -.04 + Math.sin(time * 2.1) * .015; this.torso.rotation.x += (lean - this.torso.rotation.x) * k;
      this.head.position.z = -.02 + Math.sin(this.torso.rotation.x) * .8; this.head.position.y = .775 * Math.cos(this.torso.rotation.x);
      this.head.rotation.y += (-st.steer * .45 - this.head.rotation.y) * k; this.head.rotation.z = this.torso.rotation.z * .6;
      this.legs.position.y += ((st.air ? .12 : st.brake ? -.1 : 0) - this.legs.position.y) * k;
      this.body.position.y = .34 + (st.air ? .05 : Math.sin(time * 31) * .006 * Math.min(1, st.speed / 15));
    }
  }
  updateScarf(dt, vel, time) {
    if (this.fall) vel = this.fall.vel;
    // Simulated around the rider at a fixed 60 steps a second, then blended, so it moves the same on any screen
    const o0 = this.fall ? this.fall.centre : this.root.position, a = this.head.localToWorld(new THREE.Vector3(.055, -.09, .19)).sub(o0), L = .1, h = 1 / 60, X = this.sx, Q = this.sq, B = this.sb;
    if (!this.scarfInit) { X.forEach((p, i) => { p.copy(a); p.z += i * L; Q[i].copy(p); B[i].copy(p); }); this.scarfInit = true; this.scarfT = 0; }
    this.scarfT = Math.min(this.scarfT + dt, .1);
    const back = new THREE.Vector3(); if (!this.fall) this.body.localToWorld(back.set(0, .4, 0)).sub(o0); // the middle of his back
    const old = new THREE.Vector3(), d = new THREE.Vector3();
    for (; this.scarfT >= h; this.scarfT -= h) {
      const T = time - this.scarfT; X.forEach((p, i) => B[i].copy(p)); X[0].copy(a); Q[0].copy(a);
      for (let i = 1; i < this.N; i++) { // what it feels is the wind of the ride
        const p = X[i], q = Q[i], f = i / this.N; old.copy(p); p.addScaledVector(d.copy(p).sub(q), .84).addScaledVector(vel, -h * h * 5.5);
        p.y -= 5 * h * h; p.x += Math.sin(T * 5.2 - i * .55) * 13 * f * h * h; p.y += Math.sin(T * 6.7 - i * .5) * 11 * f * h * h; q.copy(old);
      }
      // Lies on the back instead of passing through it
      for (let it = 0; it < 5; it++) for (let i = 1; i < this.N; i++) {
        const p = X[i], o = X[i - 1], l = d.copy(p).sub(o).length() || 1e-4; if (l > L) p.copy(o).addScaledVector(d, L / l);
        const dx = p.x - back.x, dz = p.z - back.z, q = Math.hypot(dx, dz) || 1e-4, R = .375; if (Math.abs(p.y - back.y) < .55 && q < R) { p.x = back.x + dx / q * R; p.z = back.z + dz / q * R; }
        if (this.fall && it === 4) { const y = this.fall.env.floor(d.copy(p).add(o0)) + .03 - o0.y; if (p.y < y) { p.y = y; Q[i].lerp(p, .5); } }
      }
    }
    const u = this.scarfT / h; for (let i = 0; i < this.N; i++) this.sp[i].copy(B[i]).lerp(X[i], u).add(o0);
    d.copy(a).add(o0).sub(this.sp[0]); for (let i = 0; i < 4; i++) this.sp[i].addScaledVector(d, 1 - i / 4); // stays tied at the neck
    const P = this.scarf.geometry.attributes.position, c = new THREE.Vector3(), t = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion);
    for (let j = 0, k = 0; j <= this.SR; j++) {
      const f = j / this.SR; this.curve.getPoint(f, c); this.curve.getTangent(f, t);
      w.copy(right).addScaledVector(t, -right.dot(t)).normalize(); n.crossVectors(t, w).normalize();
      const tw = f * (.55 * Math.sin(time * 2.3 - f * 3) + .35), W = .062 + .034 * Math.min(1, f * 5); w.multiplyScalar(Math.cos(tw)).addScaledVector(n, Math.sin(tw)).normalize(); n.crossVectors(t, w).normalize();
      for (let i = 0; i <= this.SC; i++, k++) { const u = i / this.SC * 2 - 1, e = (1 - u * u) * .022 + .012 * f * Math.sin(u * 3 + f * 16 - time * 9); P.setXYZ(k, c.x + w.x * u * W + n.x * e, c.y + w.y * u * W + n.y * e, c.z + w.z * u * W + n.z * e); }
    }
    P.needsUpdate = true; this.scarf.geometry.computeVertexNormals();
  }
}
