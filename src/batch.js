import * as THREE from 'three';

const SNOW = new THREE.Color(0xdfe8f5);
const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

/** Collects many small coloured shapes into one mesh, so a whole block is one draw call. */
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  get empty() { return this.i.length === 0; }
  /** snow: 0..1, how much snow settles on upward faces. */
  add(geo, m, color, snow = 0, gain = 1) {
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3;
    nm.getNormalMatrix(m); c.set(color).multiplyScalar(gain);
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(m);
      n.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
      let t = snow * Math.min(1, Math.max(0, (n.y - 0.25) / 0.4));
      if (color === 0xff00ff) t = t > 0.6 ? 1 : 0; // paint marker must stay pure
      this.c.push(c.r + (SNOW.r - c.r) * t, c.g + (SNOW.g - c.g) * t, c.b + (SNOW.b - c.b) * t);
    }
    if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  box(x, y, z, w, h, d, color, snow = 0, parent = null, gain = 1) {
    _m.makeScale(w, h, d).setPosition(x, y, z);
    if (parent) _m.premultiply(parent);
    return this.add(UNIT_BOX, _m.clone(), color, snow, gain);
  }
  /** A tube between two points. */
  rod(a, b, r, color, snow = 0, parent = null, gain = 1, r2 = r, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
    const g = new THREE.CylinderGeometry(r2, r, len, seg, 1);
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1));
    if (parent) m.premultiply(parent);
    this.add(g, m, color, snow, gain); g.dispose();
    return this;
  }
  /** Stamp a prebuilt batch, optionally tinting it. */
  stamp(t, m, tint = null) {
    const base = this.p.length / 3;
    nm.getNormalMatrix(m); if (tint) c.set(tint);
    for (let k = 0; k < t.p.length; k += 3) {
      v.set(t.p[k], t.p[k + 1], t.p[k + 2]).applyMatrix4(m);
      n.set(t.n[k], t.n[k + 1], t.n[k + 2]).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
      // Pure magenta in a template marks "paint", replaced by the tint.
      if (tint && t.c[k] > 0.99 && t.c[k + 1] < 0.01 && t.c[k + 2] > 0.99) this.c.push(c.r, c.g, c.b);
      else this.c.push(t.c[k], t.c[k + 1], t.c[k + 2]);
    }
    for (const k of t.i) this.i.push(base + k);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

/** Quads with custom attributes: facades and signs. */
export class Quads {
  constructor(extra) { this.p = []; this.n = []; this.x = []; this.i = []; this.extra = extra; }
  get empty() { return this.i.length === 0; }
  // corners: bl, br, tr, tl
  quad(corners, normal, extras) {
    const b = this.p.length / 3;
    corners.forEach((q, k) => { this.p.push(q.x, q.y, q.z); this.n.push(normal.x, normal.y, normal.z); this.x.push(...extras[k]); });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute(this.extra[0], new THREE.Float32BufferAttribute(this.x, this.extra[1]));
    g.setIndex(this.i);
    return g;
  }
}
