import * as THREE from 'three';
import { Batch, Quads, mat } from './batch.js';
import * as P from './props.js';
import * as M from './materials.js';
import * as Mo from './models.js';
import { MURALS, muralUV } from './murals.js';
import { clamp, lerp, rng, ZONE_LEN } from './path.js';

export const CHUNK = 60;
const AHEAD = 7, LAMP_STEP = 30, LIGHTS = 9;
const CAR_COLORS = [0x8a1f1a, 0xd8d2c0, 0x2d5a7c, 0x3f6048, 0xb98a2a, 0x7b8087, 0x54301f];
const COATS = [0x2a3448, 0x4a2a26, 0x2b2b30, 0x56503c, 0x3a4a42, 0x6a2430];
// Offsets of the ground mesh columns; denser on the road.
const COLS = [-150, -115, -85, -62, -46, -36, -29, -23, -18.5, -15, -12.5, -11, -10, -9.2, -8.4, -7.6, -6.8, -6, -5.2, -4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2, 5.2, 6, 6.8, 7.6, 8.4, 9.2, 10, 11, 12.5, 15, 18.5, 23, 30, 42, 60, 85];

export class World {
  /** `pickups`: mandarins and tea. `obstacles`: everything you can hit, traffic included. */
  constructor(scene, path, { pickups = true, obstacles = true, ramps = true } = {}) {
    this.pickups = pickups; this.obstacles = obstacles; this.ramps = ramps;
    this.tea = Mo.teaModel(); this.snowmen = Mo.snowmanModels(); this.carSnow = Mo.carSnowModels(); this.muralN = Math.random() * MURALS | 0;
    this.scene = scene; this.path = path; this.chunks = new Map(); this.movers = [];
    this.safe = [{ s: -200, d: 0 }, { s: 0, d: 0 }]; this.lane = 0; this.nextRow = 70; this.nextTea = 240; this.trafficT = 2; this.tramT = 1;
    this.lights = Array.from({ length: LIGHTS }, () => { const l = new THREE.PointLight(0xffffff, 0, 34, 1.7); scene.add(l); return l; });
    this.group = new THREE.Group(); scene.add(this.group);
    this.geo = { lada: P.lada.geometry(), plow: P.plow.geometry(), tram: P.tram.geometry(), ladaGlow: P.ladaGlow.geometry(), plowGlow: P.plowGlow.geometry(), tramGlow: P.tramGlow.geometry(), mandarin: Mo.mandarinModel() };
  }
  dispose() {
    for (const k of [...this.chunks.keys()]) this.drop(k);
    for (const m of this.movers) this.removeMover(m);
    Object.values(this.geo).forEach((g) => g.dispose());
    this.tea.traverse((o) => o.geometry?.dispose()); [...this.snowmen, ...this.carSnow.flat()].forEach((g) => g.dispose());
    this.lights.forEach((l) => { this.scene.remove(l); l.dispose(); });
    this.scene.remove(this.group);
  }
  drop(i) {
    const c = this.chunks.get(i); this.chunks.delete(i); this.group.remove(c.group);
    c.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
  }
  /** Matrix of an object standing at (s, d), rotated by yaw relative to the street. */
  frame(s, d, yaw = 0, h = null, scale = 1, pitch = false, o = this.origin) {
    const p = this.path.at(s, d);
    const y = p.y + (h ?? this.path.ground(s, d));
    return mat(p.x - o.x, y - o.y, p.z - o.z, pitch ? -Math.atan(this.path.slope(s)) * Math.cos(yaw) : 0, -p.th + yaw, 0, scale);
  }
  update(s, dt, time, playing) {
    const i0 = Math.floor(s / CHUNK) - 1;
    for (const k of this.chunks.keys()) if (k < i0) this.drop(k);
    let budget = this.chunks.size ? 1 : 99;
    for (let i = Math.max(-2, i0); i <= i0 + 1 + AHEAD && budget; i++) if (!this.chunks.has(i)) { this.build(i); budget--; }
    this.updateLights(s);
    for (const c of this.chunks.values()) for (const it of c.items) if (!it.taken) { it.mesh.rotation.y = time * 1.8 + it.s; it.mesh.position.y = it.y + Math.sin(time * 2.4 + it.s) * 0.08; }
    this.updateMovers(s, dt, playing);
  }
  updateLights(s) {
    const near = [];
    for (const c of this.chunks.values()) for (const l of c.lamps) if (l.s > s - 26) near.push(l);
    near.sort((a, b) => a.s - b.s);
    this.lights.forEach((L, i) => {
      const l = near[i]; if (!l) { L.intensity = 0; return; }
      const limit = near[LIGHTS] ? near[LIGHTS].s : 1e9;
      L.position.copy(l.pos); L.color.set(l.color);
      // Fade at both ends of the pool so lights never pop.
      L.intensity = l.power * clamp((limit - l.s) / 14, 0, 1) * clamp((l.s - (s - 26)) / 10, 0, 1);
    });
  }

  build(i) {
    const path = this.path, s0 = i * CHUNK, mid = s0 + CHUNK / 2, r = rng(path.seed ^ Math.imul(i + 77, 0x9e3779b1));
    const o = path.at(s0, 0, {}); this.origin = o;
    const c = { group: new THREE.Group(), items: [], hazards: [], ramps: [], lamps: [], s0 };
    c.group.position.set(o.x, o.y, o.z);
    const B = { c, r, s0, zone: path.zoneAt(mid), solid: new Batch(), glow: new Batch(), ice: new Batch(), trees: {}, beam: new Batch(), fac: new Quads(['aF', 4]), sign: new Quads(['uv', 2]), signC: [], mural: new Quads(['uv', 2]), hp: [], hc: [], hs: [] };
    this.B = B;
    this.chunks.set(i, c); // registered first: hazards look at neighbours
    this.ground(B); this.lamps(B); this[B.zone](B); this.course(B);

    const add = (g, m, opt = {}) => { const q = new THREE.Mesh(g, m); Object.assign(q, opt); c.group.add(q); return q; };
    if (!B.solid.empty) add(B.solid.geometry(), M.solid, { receiveShadow: true, castShadow: true });
    if (!B.glow.empty) add(B.glow.geometry(), M.glow);
    if (!B.beam.empty) add(B.beam.geometry(), M.beam, { renderOrder: 5 });
    if (!B.ice.empty) add(B.ice.geometry(), Mo.ice, { renderOrder: 3 });
    for (const [k, ms] of Object.entries(B.trees)) {
      const q = new THREE.InstancedMesh(Mo.TREES[k[0]][k[1]], Mo.treeMat, ms.length); ms.forEach((m, j) => q.setMatrixAt(j, m)); q.userData.kind = k; q.castShadow = true; q.computeBoundingSphere(); c.group.add(q);
    }
    if (!B.fac.empty) add(B.fac.geometry(), M.facade);
    if (!B.mural.empty) add(B.mural.geometry(), M.mural);
    if (!B.sign.empty) { const g = B.sign.geometry(); g.setAttribute('color', new THREE.Float32BufferAttribute(B.signC, 3)); add(g, M.sign, { renderOrder: 4 }); }
    if (B.hp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.hp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.hc, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(B.hs, 2));
      const q = new THREE.Points(g, M.halo); q.renderOrder = 6; q.frustumCulled = false; c.group.add(q);
    }
    this.group.add(c.group);
  }
  ground({ c, s0 }) {
    const { path, origin: o } = this, rows = 41, pos = [], aR = [], idx = [], nx = COLS.length, p = {};
    for (let j = 0; j < rows; j++) {
      const s = s0 + (j / (rows - 1)) * CHUNK, w = path.width(s);
      for (const d of COLS) { path.at(s, d, p); pos.push(p.x - o.x, p.y - o.y + path.ground(s, d), p.z - o.z); aR.push(s, d, w); }
    }
    for (let j = 0; j < rows - 1; j++) for (let k = 0; k < nx - 1; k++) { const a = j * nx + k, b = a + nx; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 3)); g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.snow); m.receiveShadow = true; c.group.add(m);
  }
  haloAt(m, x, y, z, color, size, gain = 1, blink = 0) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(m), k = new THREE.Color(color).multiplyScalar(gain);
    this.B.hp.push(v.x, v.y, v.z); this.B.hc.push(k.r, k.g, k.b); this.B.hs.push(size, blink);
    return v;
  }
  lamps(B) {
    const o = this.origin, cone = new THREE.CylinderGeometry(.25, 3.6, 7.6, 20, 1, true);
    for (let s = B.s0 + 8; s < B.s0 + CHUNK; s += LAMP_STEP) {
      const n = Math.round((s - 8) / LAMP_STEP), side = n % 2 ? 1 : -1, z = this.path.zoneAt(s), w = this.path.width(s);
      if (z === 'river' && n % 3 === 0) continue; // darker stretch
      const m = this.frame(s, side * (w + 2.2), side > 0 ? 0 : Math.PI);
      const color = z === 'yards' ? 0xffbf78 : z === 'works' ? 0xd7f0d8 : 0xffab50;
      B.solid.stamp(P.lamp, m); B.glow.stamp(tintGlow(P.lampHead, color, 7), m);
      const v = this.haloAt(m, -2.1, 8, 0, color, 5.5, .55);
      B.beam.add(cone, new THREE.Matrix4().makeTranslation(v.x, v.y - 3.9, v.z), color, 0, .05);
      B.c.lamps.push({ s, color, power: 165, pos: new THREE.Vector3(v.x + o.x, v.y + o.y - .4, v.z + o.z) });
    }
    cone.dispose();
  }

  /** A panel block: len along x (front faces local +z), depth along z. */
  block(m, len, depth, floors, style, opts = {}) {
    const { B } = this, r = B.r, seed = r() * 50, H = floors * 2.8 + .9, base = -4, x = len / 2, z = depth / 2;
    const V = (a, b, c) => new THREE.Vector3(a, b, c).applyMatrix4(m), N = (a, c) => new THREE.Vector3(a, 0, c).transformDirection(m);
    const wall = (a, b, nrm, L, st, off) => B.fac.quad([V(a[0], base, a[1]), V(b[0], base, b[1]), V(b[0], H, b[1]), V(a[0], H, a[1])], nrm, [[0, base], [L, base], [L, H], [0, H]].map(([u, v]) => [u, v, seed + off, st]));
    wall([-x, z], [x, z], N(0, 1), len, style, 0); wall([x, -z], [-x, -z], N(0, -1), len, style, 5);
    wall([x, z], [x, -z], N(1, 0), depth, -style, 0); wall([-x, -z], [-x, z], N(-1, 0), depth, -style, 0);
    const S = B.solid;
    S.box(0, H + .1, 0, len + .5, .35, depth + .5, 0x4a4d52, 1, m);
    for (let k = 8; k < len; k += 16) { S.box(-x + k, H + .9, 0, 2, 1.4, 2.2, 0x6d6a66, 1, m); S.rod([-x + k + 3, H, 1], [-x + k + 3, H + 3, 1], .03, 0x33363a, 0, m); S.rod([-x + k + 2.4, H + 2.7, 1], [-x + k + 3.6, H + 2.7, 1], .02, 0x33363a, 0, m); }
    const bays = Math.floor(len / 3.2 + .01), tint = [0x5a87a0, 0xa8694a, 0x6f8a62, 0x9a9a92][r() * 4 | 0];
    for (const [side, zz] of [[1, z], [-1, -z]]) for (let k = 0; k < bays; k++) {
      const col = k % 5, bxs = side > 0 ? -x + (k + .5) * 3.2 : x - (k + .5) * 3.2;
      if (col === 2) { // entrance with canopy and a bulb
        if (side < 0 && !opts.rear) continue;
        S.box(bxs, 1.2, zz + side * .06, 1.3, 2.3, .12, 0x4a3324, 0, m); S.box(bxs, 2.75, zz + side * .8, 2.6, .16, 1.7, 0x7d8086, 1, m); Mo.icicleRow(B.ice, S, r, m, bxs - 1.25, bxs + 1.25, 2.67, zz + side * 1.62, .4, 1);
        B.glow.box(bxs, 2.6, zz + side * .5, .22, .1, .22, 0xffd9a0, 0, m, 4); this.haloAt(m, bxs, 2.5, zz + side * .7, 0xffc070, 2.4, .5);
      } else if (col === 1 || col === 3) for (let f = 1; f < floors; f++) {
        const y = .9 + f * 2.8;
        S.box(bxs, y + .02, zz + side * .5, 2.7, .12, 1, 0x7d8086, 0, m);
        const glazed = r() < .3;
        S.box(bxs, y + .5, zz + side * .97, 2.7, .85, .06, r() < .25 ? COATS[r() * 6 | 0] : tint, 0, m); S.box(bxs, y + .95, zz + side * .97, 2.72, .07, .14, 0xdfe8f5, 0, m);
        for (const e of [-1.33, 1.33]) S.box(bxs + e, y + .5, zz + side * .5, .06, .85, .95, tint, 0, m);
        if (glazed) { for (const e of [-1.33, 0, 1.33]) S.box(bxs + e, y + 1.75, zz + side * .97, .06, 1.6, .06, 0xb8b2a6, 0, m); S.box(bxs, y + 2.55, zz + side * .5, 2.75, .08, 1.05, 0x7d8086, 1, m); }
      }
    }
    if (opts.mural) for (const e of [-1, 1]) {
      const X = e * (x + .06), w = Math.min(depth - 1, 10.5), h = Math.min(H - 3, w * 1.5);
      B.mural.quad([V(X, 2, e * w / 2), V(X, 2, -e * w / 2), V(X, 2 + h, -e * w / 2), V(X, 2 + h, e * w / 2)], N(e, 0), muralUV(this.muralN++ % MURALS));
    }
    return H;
  }
  sign(id, m, x, y, z, h, color, gain = 2) {
    const q = M.SIGNS[id], w = h * q.ratio / 2, V = (a, b) => new THREE.Vector3(x + a, y + b, z).applyMatrix4(m), k = new THREE.Color(color).multiplyScalar(gain);
    this.B.sign.quad([V(-w, 0), V(w, 0), V(w, h), V(-w, h)], new THREE.Vector3(0, 1, 0), [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]]);
    for (let i = 0; i < 4; i++) this.B.signC.push(k.r, k.g, k.b);
  }
  // yaw that turns an object's +z front towards the street
  face(side) { return side > 0 ? -Math.PI / 2 : Math.PI / 2; }
  sprinkle(B, n, f) { for (let k = 0; k < n; k++) { const s = B.s0 + B.r() * CHUNK, side = B.r() < .5 ? -1 : 1; f(s, side, this.path.width(s)); } }
  tree(s, d, kind) { const r = this.B.r; this.plant((kind ?? (r() < .5 ? 'p' : 'b')) + (r() * 3 | 0), this.frame(s, d, r() * 6, null, .8 + r() * .45)); }
  plant(key, m) { (this.B.trees[key] ??= []).push(m); }
  walkers(B, n) { this.sprinkle(B, n, (s, side, w) => { const m = this.frame(s, side * (w + 3.6 + B.r() * 2), B.r() < .5 ? 0 : Math.PI); B.solid.stamp(P.person, m, COATS[B.r() * 6 | 0]); }); }

  avenue(B) {
    const { r, s0 } = B, w = 8;
    for (const side of [-1, 1]) {
      const fl = r() < .6 ? 9 : 5, tramSide = side < 0 ? 7 : 0;
      const m = this.frame(s0 + 27, side * (w + 14 + tramSide + (fl > 5 ? 6 : 6)), this.face(side), 0);
      this.block(m, 48, 12, fl, fl > 5 ? 2 : 1, { mural: r() < .6 });
      const shop = [['bread', 0xff5a30], ['milk', 0x5ab4ff], ['food', 0xff3c28], ['cafe', 0x4affc0], ['cinema', 0xff4a90], ['books', 0xffc040], ['flowers', 0xff6ab0], ['prod', 0xff4a28]][r() * 8 | 0];
      // Ground-floor shop, glazed from end to end
      B.solid.box(0, 1.9, 7.2, 30, 3.8, 2.6, 0x7d8086, 0, m); B.solid.box(0, 3.95, 7.3, 31, .3, 3.2, 0x5b5f66, 1, m);
      for (let k = 0; k < 9; k++) if (r() < .85) B.glow.box(-12.8 + k * 3.2, 1.95, 8.52, 2.8, 2.5, .05, [0xffc27a, 0xffe0b0, 0xd8ecff][r() * 3 | 0], 0, m, .5 + r() * .5);
      for (let k = 0; k < 26; k++) B.solid.box(-13.5 + r() * 27, 1.2, 8.58, .3 + r() * .5, .5 + r() * 1.1, .03, 0x241a14, 0, m);
      this.sign(shop[0], m, 0, 4.25, 8.9, 2, shop[1], 2.6);
      if (r() < .4) { const id = r() < .5 ? 'glory' : 'peace'; this.sign(id, m, 0, fl * 2.8 + 1.4, 5, 3, 0xff2a18, 2.4); }
    }
    // Tram track, wires and poles
    for (const d of [-w - 6.2, -w - 4.8]) for (let k = 0; k < 12; k++) { const m = this.frame(s0 + 2.5 + k * 5, d, 0, .5, 1, true); B.solid.box(0, 0, 0, .08, .1, 5.1, 0x3b3f46, 0, m); }
    for (let k = 0; k < 6; k++) { const m = this.frame(s0 + 5 + k * 10, -w - 5.5, 0, 5.9, 1, true); B.solid.box(0, 0, 0, .025, .025, 10.1, 0x101216, 0, m); }
    // Garlands over the road
    for (const s of [s0 + 14, s0 + 44]) {
      const cols = [0xffc060, 0xffc060, 0xff4a30, 0x60b0ff];
      const m = this.frame(s, 0, 0, 0); let prev = null;
      for (let k = 0; k <= 28; k++) { const x = -10.2 + k * 20.4 / 28, y = 6.2 + 1.5 * ((x / 10.2) ** 2); B.glow.box(x, y, 0, .1, .13, .1, cols[k % 4], 0, m, 4); if (prev) B.solid.rod(prev, [x, y + .08, 0], .012, 0x101216, 0, m, 1, .012, 3); prev = [x, y + .08, 0]; }
    }
    if (r() < .5) { const s = s0 + 57, m = this.frame(s, w + 9, 0); this.plant('p0', m.clone().multiply(mat(0, 0, 0, 0, 0, 0, 11.9 / Mo.TREES.p[0].boundingBox.max.y))); B.glow.stamp(P.yolkaGlow, m); this.haloAt(m, 0, 11.9, 0, 0xff3018, 4, .7); this.haloAt(m, 0, 5, 0, 0xffa040, 9, .16); }
    if (r() < .7) { const m = this.frame(s0 + 34, w + 5, this.face(1)); B.solid.stamp(P.busStop, m); this.sign(`stop${r() * 5 | 0}`, m, 0, 2.65, 1.3, .55, 0xffffff, .9); for (let k = 0; k < 3; k++) B.solid.stamp(P.person, this.frame(s0 + 33 + k * 1.1, w + 4.8 + r() * .6, this.face(1)), COATS[r() * 6 | 0]); }
    if (r() < .6) this.kiosk(B, s0 + 50, w + 5.2, 1);
    for (let k = 0; k < 4; k++) this.tree(s0 + 6 + k * 14, w + 7.4 + r(), 'b');
    this.walkers(B, 6);
  }
  kiosk(B, s, d, side) { const m = this.frame(s, d, this.face(side)); B.solid.stamp(P.kiosk, m); B.glow.stamp(P.kioskGlow, m); B.solid.stamp(P.kioskGoods, m); this.sign('press', m, 0, 2.25, 1.3, .5, 0xffffff, 1); this.haloAt(m, 0, 1.6, 1.2, 0xffb060, 4, .35); }
  yards(B) {
    const { r, s0 } = B, w = 5.6;
    for (const side of [-1, 1]) {
      if (r() < .72) { // block end-on or along the street
        const along = r() < .6;
        if (along) this.block(this.frame(s0 + 28, side * (w + 14 + r() * 3), this.face(side), 0), 48, 11, 5, r() < .5 ? 1 : 2, { rear: true, mural: r() < .4 });
        else for (const q of [12, 42]) this.block(this.frame(s0 + q, side * (w + 6 + 24), 0, 0), 48, 11, r() < .7 ? 5 : 9, 1, { rear: true });
      } else {
        for (let k = 0; k < 9; k++) B.solid.stamp(P.garage, this.frame(s0 + 12 + k * 3.35, side * (w + 9), this.face(side)), [0x3f6048, 0x5a4a3a, 0x2d5a7c, 0x6e3026][r() * 4 | 0]);
        this.block(this.frame(s0 + 28, side * (w + 27), this.face(side), 0), 48, 12, 9, 2);
      }
      const q = s0 + 10 + r() * 36, d = side * (w + 5.4);
      B.solid.stamp(r() < .5 ? P.rocket : P.swing, this.frame(q, d, r() * 3));
      B.solid.stamp(P.bench, this.frame(q + 5, side * (w + 3.4), this.face(side)));
    }
    this.sprinkle(B, 5, (s, side, W) => this.tree(s, side * (W + 4.4 + r() * 2.4), 'b'));
    if (r() < .4) this.pipeArch(B, s0 + 52, w);
    this.walkers(B, 4);
  }
  pipeArch(B, s, w) { // overground heating main stepping over the road
    const m = this.frame(s, 0, 0, 0), S = B.solid, x = w + 3.4, silver = 0x9aa4b0;
    for (const z of [-.4, .4]) {
      S.rod([-x, 5.2, z], [x, 5.2, z], .32, silver, 1, m, 1, .32, 10); for (const e of [-1, 1]) { S.rod([e * x, -.5, z], [e * x, 5.3, z], .32, silver, 0, m, 1, .32, 10); S.rod([e * x, 1.1, z], [e * (x + 32), 1.1, z], .32, silver, 1, m, 1, .32, 10); }
      for (let k = -4; k <= 4; k++) S.rod([k * 2, 5.2, z], [k * 2 + .07, 5.2, z], .35, 0x5c646e, 0, m, 1, .35, 10);
    }
    Mo.icicleRow(B.ice, S, B.r, m, -x + .5, x - .5, 4.88, .4, .95, .6); Mo.icicleRow(B.ice, S, B.r, m, -x + .5, x - .5, 4.88, -.4, .8, .4);
  }
  works(B) {
    const { r, s0 } = B, w = 6.4;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 24; k++) B.solid.stamp(P.fence, this.frame(s0 + 1.25 + k * 2.5, side * (w + 6), Math.PI / 2));
      const kind = r();
      if (kind < .4) { // storage tanks
        for (let k = 0; k < 3; k++) { const m = this.frame(s0 + 10 + k * 19, side * (w + 20), 0, 0); B.solid.rod([0, -4, 0], [0, 9, 0], 7.5, 0x9aa2aa, 1, m, 1, 7.5, 28); B.solid.add(new THREE.ConeGeometry(7.6, 1.2, 28), m.clone().multiply(mat(0, 9.6, 0)), 0x9aa2aa, 1); this.haloAt(m, 0, 10.8, 0, 0xff2010, 2.6, .9, .5); for (let j = 0; j < 12; j++) B.solid.box(7.6 * Math.cos(j * .16), 1 + j * .7, 7.6 * Math.sin(j * .16), .8, .08, 1.2, 0x555b62, 1, m); }
      } else if (kind < .75) { // distillation columns, dotted with lights
        const m = this.frame(s0 + 30, side * (w + 24), 0, 0);
        for (let k = 0; k < 5; k++) { const z = -20 + k * 10, h = 14 + r() * 22, x = r() * 7 - 3; B.solid.rod([x, -4, z], [x, h, z], 1.1 + r(), 0x7f8790, 1, m, 1, 1, 14); for (let y = 4; y < h; y += 4) { B.solid.add(new THREE.CylinderGeometry(2.5, 2.5, .12, 12), m.clone().multiply(mat(x, y, z)), 0x4a5058, 1); for (const a of [0, 2, 4]) { const X = x + 2.4 * Math.cos(a), Z = z + 2.4 * Math.sin(a); B.glow.box(X, y + 1, Z, .18, .18, .18, 0xffe0a0, 0, m, 5); this.haloAt(m, X, y + 1, Z, 0xffc880, 2, .5); } } this.haloAt(m, x, h + .5, z, 0xff2010, 3.4, 1, .4); }
        for (let k = 0; k < 3; k++) B.solid.rod([-3, 3 + k * 2, -24], [-3, 3 + k * 2, 24], .35, 0x9aa4b0, 1, m, 1, .35, 8);
      } else { const m = this.frame(s0 + 30, side * (w + 18), this.face(side), 0); this.block(m, 48, 14, 4, 1); this.sign('chem', m, 0, 13, 7.2, 3.2, 0xff2a18, 2.4); }
    }
    this.pipeArch(B, s0 + 20, w); if (r() < .5) this.pipeArch(B, s0 + 46, w);
    this.sprinkle(B, 4, (s, side, W) => this.tree(s, side * (W + 4), 'b'));
  }
  river(B) {
    const { r, s0 } = B, w = 6.2;
    for (let k = 0; k < 24; k++) this.tree(s0 + r() * CHUNK, w + 5 + r() * r() * 34, r() < .75 ? 'p' : 'b');
    for (let k = 0; k < 5; k++) this.tree(s0 + r() * CHUNK, -(w + 5.5 + r() * 4), 'b');
    const m = this.frame(s0 + 30, 0, 0, 0);
    // Railing on the bank, city lights across the frozen Dvina
    for (let k = 0; k < 30; k++) { const f = this.frame(s0 + 1 + k * 2, -(w + 3.9), 0, null, 1, true); B.solid.box(0, .5, 0, .07, 1.1, .07, 0x4a5a6a, 0, f); B.solid.box(0, 1.0, 0, .06, .07, 2.05, 0x4a5a6a, 1, f); }
    for (let k = 0; k < 4; k++) this.block(this.frame(s0 + k * 15, -(135 + r() * 30), this.face(-1), -9), 13, 11, r() < .5 ? 9 : 12, 2);
    for (let k = 0; k < 7; k++) this.haloAt(m, -118 - r() * 12, -5 + r() * 3, -28 + k * 8.5, 0xff9a48, 7, .5);
    if (r() < .5) B.solid.stamp(P.bench, this.frame(s0 + 25, -(w + 3), Math.PI / 2));
    this.walkers(B, 2);
  }

  /** Obstacles and pickups: a safe line wanders down the street, everything else is built around it. */
  course(B) {
    const { c, r, s0 } = B, end = s0 + CHUNK;
    if (this.nextRow < s0) this.nextRow = s0;
    while (this.nextRow < end) {
      const s = this.nextRow, w = this.path.width(s) - 1.5, zone = this.path.zoneAt(s), hard = smoothHard(s);
      const traffic = this.path.weight(s, 'avenue') > 0.02, lo = traffic ? -1 : -w;
      const gap = lerp(34, 19, hard) + r() * 9, prev = this.lane;
      this.lane = clamp(prev + (r() * 2 - 1) * lerp(3.5, 6, hard), lo + .5, w - .5);
      if (prev < lo) this.lane = lo + .6;
      this.safe.push({ s, d: this.lane }); if (this.safe.length > 80) this.safe.shift();
      const roll = r();
      if (roll < .15 && s > 130) { this.addRamp(B, s, this.lane); for (let k = 0; k < 4; k++) this.item(B, 'mandarin', s + 6 + k * 3, this.lane, 2.7 + Math.sin(k / 3 * 3.14) * .7); this.nextRow += 24; }
      else {
        const free = lerp(2.0, 1.45, hard), tries = 1 + (r() < .35 + hard * .5) + (r() < hard * .7);
        const placed = [];
        for (let k = 0; k < tries; k++) {
          const type = this.pick(zone, r), hw = HAZ[type].hw;
          for (let t = 0; t < 8; t++) {
            const d = lo + hw + r() * (w + 1 - lo - 2 * hw + .4);
            if (Math.abs(d - this.lane) < free + hw || placed.some((q) => Math.abs(q.d - d) < q.hw + hw + .5)) continue;
            placed.push({ d, hw }); this.hazard(B, type, s + r() * 3, d); break;
          }
        }
        if (r() < .5) for (let k = 0; k < 5; k++) { const t = k / 5; this.item(B, 'mandarin', s - gap * .5 + k * 2.6, lerp(prev, this.lane, .5 + t * .5), .55); }
      }
      if (s > this.nextTea) { this.item(B, 'tea', s + 7, clamp(this.lane + (r() - .5) * 2, lo, w), .35); this.nextTea = s + 300 + r() * 110; }
      this.nextRow += gap;
    }
  }
  pick(zone, r) {
    const t = { avenue: ['car', 'barrier', 'block', 'snowman', 'car'], yards: ['car', 'dumpster', 'snowman', 'snowman', 'car'], works: ['block', 'barrier', 'block', 'dumpster', 'car'], river: ['snowman', 'block', 'snowman', 'barrier'] }[zone];
    return t[r() * t.length | 0];
  }
  hazard(B, type, s, d) {
    if (!this.obstacles) return;
    const h = { ...HAZ[type], type, s, d }, r = B.r, yaw = type === 'car' ? (r() < .5 ? 0 : Math.PI) + (r() - .5) * .12 : type === 'snowman' ? (r() - .5) * .9 : (r() - .5) * .25;
    const m = this.frame(s, d, yaw, null, 1, true);
    if (type === 'car') { B.solid.stamp(P.lada, m, CAR_COLORS[r() * 7 | 0]); for (const g of this.carSnow[r() * 3 | 0]) { const q = new THREE.Mesh(g, M.snow); q.userData.shared = true; q.applyMatrix4(m); q.receiveShadow = true; B.c.group.add(q); } for (const x of [-.56, .56]) B.glow.box(x, .74, 2.1, .2, .1, .03, 0xa01008, 0, m, .5); }
    else if (type === 'snowman') { // its own mesh, because it can be knocked over
      const q = new THREE.Mesh(this.snowmen[r() * 3 | 0], Mo.packed); q.userData.shared = true; q.applyMatrix4(m); q.castShadow = true; B.c.group.add(q); h.mesh = q;
    } else { B.solid.stamp(P[type], m); if (type === 'barrier') { B.glow.stamp(P.barrierGlow, m); this.haloAt(m, .95, 1.12, 0, 0xff3a10, 2.6, 1, .9); } }
    B.c.hazards.push(h);
  }
  addRamp(B, s, d) {
    if (!this.ramps) return;
    const m = this.frame(s, d, 0, null, 1, true), hill = new THREE.Mesh(Mo.rampGeometry(Math.round(s)), M.snow); hill.applyMatrix4(m); hill.receiveShadow = hill.castShadow = true; B.c.group.add(hill);
    B.c.ramps.push({ s, d });
  }
  item(B, kind, s, d, h) {
    if (!this.pickups) return;
    const p = this.path.at(s, d), o = this.origin, mesh = kind === 'tea' ? this.tea.clone() : new THREE.Mesh(this.geo[kind], Mo.shiny);
    const it = { kind, s, d, h, y: p.y - o.y + this.path.ground(s, d) + h, mesh, taken: false };
    mesh.userData.shared = true; mesh.position.set(p.x - o.x, it.y, p.z - o.z); if (kind === 'tea') mesh.scale.setScalar(1.55);
    B.c.group.add(mesh); B.c.items.push(it);
    if (kind === 'tea') this.haloAt(new THREE.Matrix4(), mesh.position.x, it.y + .4, mesh.position.z, 0xff9a40, 4.2, .3);
  }
  /** Where the guaranteed-clear line runs at s. */
  safeAt(s) {
    const q = this.safe; for (let i = 1; i < q.length; i++) if (q[i].s >= s) return lerp(q[i - 1].d, q[i].d, clamp((s - q[i - 1].s) / (q[i].s - q[i - 1].s), 0, 1));
    return q[q.length - 1].d;
  }
  rampHeight(s, d) {
    for (const c of this.chunks.values()) for (const q of c.ramps) { const t = (s - q.s + Mo.RAMP.len / 2) / Mo.RAMP.len; if (t >= 0 && t <= 1 && Math.abs(d - q.d) < Mo.RAMP.w + .3) return Mo.rampShape(t); }
    return 0;
  }

  /* Traffic: cars and ploughs climbing towards you, trams alongside. */
  addMover(type, s, d, v) {
    const g = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = m === M.solid; g.add(q); return q; };
    if (type === 'tram') { add(this.geo.tram, M.solid); add(this.geo.tramGlow, M.glow); }
    else if (type === 'plow') { add(this.geo.plow, M.solid); add(this.geo.plowGlow, M.glow); }
    else {
      const t = new Batch(); t.stamp(P.lada, mat(0, 0, 0), CAR_COLORS[Math.random() * 7 | 0]); add(t.geometry(), M.solid).userData.own = true; add(this.geo.ladaGlow, M.glow);
    }
    const hp = type === 'tram' ? [[-.8, 1.1, -7.6], [.8, 1.1, -7.6]] : type === 'plow' ? [[-.8, 1.2, -3.6], [.8, 1.2, -3.6], [0, 2.8, -1.9]] : [[-.56, .76, -2.2], [.56, .76, -2.2]];
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp.flat(), 3));
    hg.setAttribute('color', new THREE.Float32BufferAttribute(hp.flatMap((_, i) => i === 2 ? [1.6, .6, .1] : [1.1, .85, .5]), 3)); hg.setAttribute('aS', new THREE.Float32BufferAttribute(hp.flatMap((_, i) => i === 2 ? [6, 1.6] : [4.2, 0]), 2));
    const pt = new THREE.Points(hg, M.halo); pt.frustumCulled = false; pt.renderOrder = 6; pt.userData.own = true; g.add(pt);
    this.scene.add(g);
    const dim = { tram: { hl: 7.6, hw: 1.3, h: 3.2 }, plow: { hl: 3.9, hw: 1.5, h: 2.6 }, car: { hl: 2.05, hw: .8, h: 1.42 } }[type];
    this.movers.push({ type, s, d, v, group: g, ...dim, hard: true, moving: true });
  }
  removeMover(m) { this.scene.remove(m.group); m.group.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); }
  updateMovers(s, dt, playing) {
    const path = this.path, ahead = s + 330, zi = path.zoneIndex(ahead), start = zi * ZONE_LEN + 34, inAvenue = path.zone(zi) === 'avenue' && ahead > start + 20 && ahead < (zi + 1) * ZONE_LEN - 30;
    this.trafficT -= dt; this.tramT -= dt;
    if (inAvenue && this.trafficT < 0 && playing && this.obstacles) { this.trafficT = 2.2 + Math.random() * 2.6; this.addMover(Math.random() < .18 ? 'plow' : 'car', ahead, -4.1, -8.5); }
    if (inAvenue && this.tramT < 0) { this.tramT = 16; this.addMover('tram', ahead, -13.5, -7); }
    for (const m of this.movers) {
      const limit = (Math.floor(m.s / ZONE_LEN)) * ZONE_LEN + 34; // stop line: traffic never leaves the avenue
      let v = m.v; const room = m.s - m.hl - limit; if (room < 12) v *= clamp(room / 12, 0, 1);
      for (const q of this.movers) if (q !== m && q.d === m.d && q.s < m.s && m.s - q.s < m.hl + q.hl + 4) v = 0;
      m.s += v * dt; m.cur = v;
      const p = path.at(m.s, m.d); m.group.position.set(p.x, p.y + (m.type === 'tram' ? .45 : path.ground(m.s, m.d)), p.z);
      m.group.rotation.set(Math.atan(path.slope(m.s)), -p.th + Math.PI, 0, 'YXZ');
    }
    this.movers = this.movers.filter((m) => { if (m.s > s - 30) return true; this.removeMover(m); return false; });
  }
}
const smoothHard = (s) => 1 - Math.exp(-Math.max(0, s - 100) / 2600);
// hl/hw: half length/width. h: height you must clear. soft: bursts instead of stopping you.
export const HAZ = {
  car: { hl: 2.05, hw: .8, h: 1.4, hard: true }, snowman: { hl: .45, hw: .5, h: 1.7, soft: true },
  block: { hl: .3, hw: 1.15, h: .55, hard: true }, barrier: { hl: .15, hw: 1.05, h: .95, hard: true }, dumpster: { hl: .6, hw: .85, h: 1.3, hard: true },
};
const cache = new Map();
function tintGlow(t, color, gain) {
  if (!cache.has(color)) { const k = new THREE.Color(color).multiplyScalar(gain), b = new Batch(); b.p = t.p; b.n = t.n; b.i = t.i; b.c = t.c.map((_, i) => [k.r, k.g, k.b][i % 3]); cache.set(color, b); }
  return cache.get(color);
}
