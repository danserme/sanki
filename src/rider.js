import * as THREE from 'three';
import { Batch, mat } from './batch.js';
import { solid } from './materials.js';
import { avoska, cloth, riderParts, scarfMaterial } from './models.js';
import { Ragdoll } from './ragdoll.js';

const mesh = (f) => { const b = new Batch(); f(b); const m = new THREE.Mesh(b.geometry(), solid); m.castShadow = true; return m; };

/** A person on classic wooden sanki. Faces -z. */
export class Rider {
  constructor(scene) {
    this.root = new THREE.Group(); scene.add(this.root);
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.sled = mesh((b) => {
      const steel = 0xb4bcc6;
      for (const x of [-.27, .27]) {
        let p = [x, .02, .62]; for (const q of [[x, .02, -.5], [x, .07, -.68], [x, .18, -.8], [x, .31, -.82]]) { b.rod(p, q, .02, steel); p = q; }
        for (const z of [-.45, .05, .5]) b.rod([x, .02, z], [x * .92, .27, z], .017, steel);
        b.rod([x * .92, .27, -.6], [x * .92, .27, .62], .017, steel); b.rod([x * .92, .27, -.6], [x, .31, -.82], .017, steel);
      }
      b.rod([-.27, .31, -.82], [.27, .31, -.82], .02, steel);
      [0xc8963e, 0x2f6fb0, 0xc8963e, 0xb0302a, 0xc8963e].forEach((c, i) => b.box(-.22 + i * .11, .3, .02, .085, .03, 1.2, c));
      b.rod([-.25, .31, .6], [-.25, .62, .7], .016, steel); b.rod([.25, .31, .6], [.25, .62, .7], .016, steel); b.box(0, .6, .7, .52, .08, .03, 0xc8963e);
      b.rod([-.24, .3, -.81], [-.2, .72, -.3], .009, 0xd8cdb0); b.rod([.24, .3, -.81], [.2, .72, -.3], .009, 0xd8cdb0);
      // Lantern lashed to the front
      b.box(0, .38, -.86, .13, .15, .1, 0x2a2d31);
    });
    this.lantern = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5.6, 3) })); this.lantern.position.set(0, .38, -.92);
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
    this.N = 13; this.sp = Array.from({ length: this.N }, () => new THREE.Vector3()); this.sq = this.sp.map((v) => v.clone());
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
    const a = this.head.localToWorld(new THREE.Vector3(.055, -.09, .19)), L = .1;
    if (!this.scarfInit) { this.sp.forEach((p, i) => { p.copy(a); p.z += i * L; this.sq[i].copy(p); }); this.scarfInit = true; }
    const h = Math.min(dt, .033);
    this.sp[0].copy(a);
    for (let i = 1; i < this.N; i++) {
      const p = this.sp[i], q = this.sq[i], old = p.clone(), f = i / this.N;
      // Integrate relative to the rider: what the scarf feels is the wind.
      p.addScaledVector(p.clone().sub(q).sub(vel.clone().multiplyScalar(h)), .9).addScaledVector(vel, h);
      p.addScaledVector(vel, -h * h * 5.5); p.y -= 5 * h * h; p.x += Math.sin(time * 9 + i * .9) * 26 * f * h * h; p.y += Math.sin(time * 12 + i * .7) * 22 * f * h * h;
      q.copy(old);
    }
    // Lies on the back instead of passing through it
    const back = new THREE.Vector3(); if (this.fall) back.copy(this.fall.centre); else this.body.localToWorld(back.set(0, .4, 0));
    for (let it = 0; it < 5; it++) for (let i = 1; i < this.N; i++) {
      const p = this.sp[i], o = this.sp[i - 1], d = p.clone().sub(o), l = d.length() || 1e-4; if (l > L) p.copy(o).addScaledVector(d, L / l);
      const dx = p.x - back.x, dz = p.z - back.z, q = Math.hypot(dx, dz) || 1e-4, R = .375; if (Math.abs(p.y - back.y) < .55 && q < R) { p.x = back.x + dx / q * R; p.z = back.z + dz / q * R; }
      if (this.fall && it === 4) { const y = this.fall.env.floor(p) + .03; if (p.y < y) { p.y = y; this.sq[i].lerp(p, .5); } }
    }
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
