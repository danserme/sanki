import * as THREE from 'three';
import { Batch, mat } from './batch.js';
import { rng } from './path.js';

const PAINT = 0xff00ff;
const T = (f) => { const b = new Batch(); f(b); return b; };
const sph = (r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b);

/* Side profile extruded across the width: enough for a boxy Soviet saloon. */
function extrude(points, width) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
  g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2);
  return g; // nose towards -z
}

// Cars face -z. "glow" parts go to the unlit batch.
export const lada = T((b) => {
  const I = mat(0, 0, 0);
  b.add(extrude([[-2.02, .35], [2.0, .35], [2.03, .86], [1.95, .95], [.98, .98], [-.72, .98], [-1.95, .9], [-2.05, .8]], 1.52), I, PAINT, 1);
  b.add(extrude([[-.78, .98], [-.3, 1.42], [.82, 1.44], [1.3, .98]], 1.3), I, 0x0b1018, 0);
  b.add(extrude([[-.36, 1.38], [-.26, 1.46], [.8, 1.48], [.9, 1.38]], 1.34), I, PAINT, 1);
  for (const x of [-.67, .67]) { b.rod([x, .98, -.76], [x, 1.42, -.3], .035, PAINT); b.rod([x, .98, .3], [x, 1.42, .28], .035, PAINT); b.rod([x, .98, 1.28], [x, 1.42, .84], .05, PAINT); }
  b.box(0, .5, -2.1, 1.6, .1, .08, 0x9aa3ad, .6); b.box(0, .5, 2.08, 1.6, .1, .08, 0x9aa3ad, .6);
  b.box(0, .76, -2.06, .9, .15, .04, 0x20242a);
  const wheel = new THREE.CylinderGeometry(.31, .31, .2, 12);
  for (const x of [-.7, .7]) for (const z of [-1.28, 1.25]) { b.add(wheel, mat(x, .31, z, 0, 0, Math.PI / 2), 0x101114); b.add(new THREE.CylinderGeometry(.16, .16, .22, 8), mat(x, .31, z, 0, 0, Math.PI / 2), 0x8d949c); }
});
export const ladaGlow = T((b) => {
  for (const x of [-.56, .56]) {
    b.add(new THREE.CylinderGeometry(.11, .11, .05, 10), mat(x, .76, -2.1, Math.PI / 2), 0xffe2a8, 0, 6);
    b.box(x, .74, 2.08, .26, .13, .04, 0xff1808, 0, null, 2.4);
  }
});
export const plow = T((b) => { // ZiL snow plough
  b.box(0, .75, 0, 2.1, .3, 6.2, 0x23262b); b.box(0, 1.8, -1.9, 2.1, 1.7, 1.7, 0xe07a1c, .8); b.box(0, 1.3, -3, 1.7, .9, .9, 0xe07a1c, .8);
  b.box(0, 2.15, -2.74, 1.8, .7, .06, 0x0b1018); b.box(0, 1.9, 1.2, 2.3, 1.5, 3.8, 0xe07a1c, .9);
  b.box(0, .55, -3.9, 3, .95, .12, 0xd9dde2, .4);
  for (const x of [-.95, .95]) for (const z of [-2.5, .9, 2.2]) b.add(new THREE.CylinderGeometry(.5, .5, .36, 12), mat(x, .5, z, 0, 0, Math.PI / 2), 0x101114);
});
export const plowGlow = T((b) => {
  for (const x of [-.8, .8]) { b.add(sph(.13, 8, 6), mat(x, 1.2, -3.46), 0xffe2a8, 0, 6); b.box(x, 1, 3.14, .24, .16, .04, 0xff1808, 0, null, 2.4); }
  b.add(sph(.16, 8, 6), mat(0, 2.8, -1.9), 0xff8a10, 0, 5);
});
export const tram = T((b) => {
  b.box(0, 1.0, 0, 2.5, 1.1, 15, 0xa3231c); b.box(0, 1.62, 0, 2.52, .16, 15.02, 0xe8dcc0); b.box(0, 3.0, 0, 2.5, .5, 15, 0xe8dcc0, 1);
  for (let i = 0; i <= 8; i++) for (const x of [-1.22, 1.22]) b.box(x, 2.2, -7.4 + i * 1.85, .07, 1.15, .22, 0xe8dcc0);
  b.box(0, 3.35, 0, 1.8, .25, 11, 0x8d949c, 1);
  b.rod([0, 3.4, 1], [0, 4.6, -.3], .04, 0x333333); b.rod([0, 4.6, -.3], [0, 5.5, .8], .04, 0x333333); b.rod([-.8, 5.5, .8], [.8, 5.5, .8], .04, 0x333333);
  b.box(0, .35, 0, 2, .4, 12, 0x15171b);
  // passengers
  const r = rng(4);
  for (let i = 0; i < 13; i++) { const x = r() < .5 ? -.75 : .75, z = -6.4 + i; b.add(sph(.17, 7, 5), mat(x, 2.25, z), 0x15110d); b.box(x, 1.85, z, .5, .5, .35, 0x1c1712); }
});
export const tramGlow = T((b) => {
  b.box(0, 2.72, 0, 1.4, .04, 14, 0xffd48a, 0, null, 2.5);
  b.box(0, 2.2, 0, .06, 1.05, 14.4, 0xffb765, 0, null, .75); // warm back-light seen through both sides
  for (const z of [-7.51, 7.51]) { b.box(0, 2.25, z, 2, .9, .03, 0xffc67d, 0, null, .9); b.box(0, 2.95, z, 1.1, .25, .04, 0xe9ff9a, 0, null, 1.4); for (const x of [-.8, .8]) b.add(sph(.13, 8, 6), mat(x, 1.1, z), z < 0 ? 0xfff0c8 : 0xff1808, 0, z < 0 ? 6 : 2.5); }
});

export const yolkaGlow = T((b) => {
  const cols = [0xff3020, 0xffb020, 0x30a0ff, 0x40e060, 0xff50a0];
  for (let i = 0; i < 90; i++) { const t = i / 90, a = i * 2.4, R = (1 - t) * 2.75 + .15; b.add(sph(.075, 6, 4), mat(Math.cos(a) * R, 1.7 + t * 9.3, Math.sin(a) * R), cols[i % 5], 0, 3.4); }
  const star = new THREE.OctahedronGeometry(.42); b.add(star, mat(0, 11.9, 0), 0xff2412, 0, 4); b.add(star, mat(0, 11.9, 0, 0, 0, .78), 0xff2412, 0, 4);
});

/* Lamp: arm reaches towards -x. */
export const lamp = T((b) => { b.rod([0, -.5, 0], [0, 7.6, 0], .13, 0x6d7177, 0, null, 1, .08); b.rod([0, 7.5, 0], [-1.9, 8.1, 0], .05, 0x6d7177, .8); b.box(-2.1, 8.1, 0, .75, .14, .28, 0x55595f, 1); });
export const lampHead = T((b) => b.box(-2.12, 8.01, 0, .55, .07, .22, 0xffffff));

export const block = T((b) => { b.box(0, .29, 0, 2.3, .58, .5, 0x8d9094, 1); for (const x of [-.7, .7]) b.rod([x, .58, 0], [x, .68, 0], .03, 0x5a4030); });
export const barrier = T((b) => {
  for (const x of [-.95, .95]) { b.box(x, .5, 0, .08, 1.0, .08, 0x777b80); b.box(x, .05, 0, .1, .1, .7, 0x777b80, .7); }
  for (let i = 0; i < 8; i++) b.box(-.98 + i * .28, .85, 0, .28, .24, .05, i % 2 ? 0xd8dce2 : 0xc3241a, .1);
});
export const barrierGlow = T((b) => b.add(sph(.1, 8, 6), mat(.95, 1.12, 0), 0xff3a10, 0, 5));
export const dumpster = T((b) => { b.box(0, .68, 0, 1.6, 1.05, 1.1, 0x35614c, 0); b.box(0, 1.22, 0, 1.7, .1, 1.2, 0x2b4d3d, 1); b.add(sph(1, 9, 6), mat(0, 1.2, 0, 0, 0, 0, .72, .26, .46), 0xdfe8f5, 1); for (const x of [-.6, .6]) b.add(sph(.12, 6, 5), mat(x, .1, .4), 0x111111); });
export const bench = T((b) => { for (const x of [-.7, .7]) b.box(x, .22, 0, .1, .45, .45, 0x777b80); b.box(0, .47, 0, 1.8, .07, .45, 0x5e7f59, 1); b.box(0, .85, .24, 1.8, .32, .05, 0x5e7f59, .4); });
export const rocket = T((b) => { // the playground rocket every yard had
  const C = [0xc3241a, 0x2f6fb0, 0xe0b030];
  const R = [1, 1.05, 1.0, .85, .55]; R.forEach((r, i) => b.add(new THREE.TorusGeometry(r, .035, 5, 16), mat(0, .5 + i * 1.05, 0, Math.PI / 2), C[i % 3], .6));
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; let p = [Math.cos(a), 0, Math.sin(a)]; R.forEach((r, i) => { const q = [Math.cos(a) * r, .5 + i * 1.05, Math.sin(a) * r]; b.rod(p, q, .03, C[k % 3], .5); p = q; }); b.rod(p, [0, 5.9, 0], .03, C[k % 3], .5); }
  for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283; b.rod([Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8], [Math.cos(a), 1.7, Math.sin(a)], .05, C[0], .5); }
});
export const swing = T((b) => { for (const x of [-1.3, 1.3]) { b.rod([x, 0, -.8], [x, 2.3, 0], .04, 0x2f6fb0, .5); b.rod([x, 0, .8], [x, 2.3, 0], .04, 0x2f6fb0, .5); } b.rod([-1.3, 2.3, 0], [1.3, 2.3, 0], .04, 0x2f6fb0, .8); for (const x of [-.6, .6]) { b.rod([x - .2, 2.3, 0], [x - .2, .5, .3], .012, 0x888888); b.rod([x + .2, 2.3, 0], [x + .2, .5, .3], .012, 0x888888); b.box(x, .5, .3, .5, .04, .22, 0xc3241a, 1); } });
export const kiosk = T((b) => { b.box(0, .5, 0, 2.6, 1.0, 2.2, 0x2d6a8c, 0); b.box(0, 2.45, 0, 2.9, .35, 2.5, 0xb9c4cc, 1); for (const x of [-1.25, 1.25]) for (const z of [-1.05, 1.05]) b.box(x, 1.6, z, .09, 1.3, .09, 0xb9c4cc); b.box(0, 1.6, 0, 2.3, 1.2, .3, 0x3a2a1a); });
export const kioskGlow = T((b) => { b.box(0, 1.62, .98, 2.4, 1.15, .02, 0xffc070, 0, null, .85); b.box(0, 1.62, -.98, 2.4, 1.15, .02, 0xffc070, 0, null, .85); b.box(1.2, 1.62, 0, .02, 1.15, 2, 0xffc070, 0, null, .85); b.box(-1.2, 1.62, 0, .02, 1.15, 2, 0xffc070, 0, null, .85); });
export const kioskGoods = T((b) => { const r = rng(9); for (const z of [-1.0, 1.0]) for (let i = 0; i < 26; i++) b.box(-1.05 + (i % 9) * .26, 1.2 + (i / 9 | 0) * .34, z, .2, .25, .02, [0x8a2a20, 0x24506a, 0xb08a3a, 0x3a5a3a, 0xc8b8a0][r() * 5 | 0]); });
export const busStop = T((b) => { b.box(0, 1.2, -.9, 4, 2.4, .12, 0x7d8590); b.box(-2, 1.2, 0, .12, 2.4, 1.8, 0x7d8590); b.box(2, 1.2, 0, .12, 2.4, 1.8, 0x7d8590); b.box(0, 2.5, .1, 4.6, .16, 2.4, 0x5a87a0, 1); b.box(0, .5, -.55, 3, .08, .4, 0x5e7f59, .4); for (let i = 0; i < 9; i++) b.box(-1.7 + i * .42, 1.35, -.82, .34, 1.2, .03, i % 2 ? 0x2f6fb0 : 0xe0b030); });
export const garage = T((b) => { b.box(0, 1.15, 0, 3.2, 2.3, 5.6, 0x6a5548); b.box(0, 2.38, 0, 3.4, .16, 5.8, 0x444444, 1); b.box(0, 1.0, 2.82, 2.6, 2, .06, PAINT); b.box(0, 1.0, 2.86, .04, 2, .03, 0x111111); });
export const fence = T((b) => { // PO-2, the concrete diamond fence
  b.box(0, 1.2, 0, 2.46, 2.4, .1, 0x7f8388, 0); b.box(0, 2.42, 0, 2.5, .1, .2, 0x7f8388, 1);
  const g = new THREE.ConeGeometry(.29, .16, 4); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const s of [1, -1]) b.add(g, mat(-.9 + i * .6, .4 + j * .54, s * .11, s * Math.PI / 2), 0x8b9096, .3);
  b.box(1.25, 1.25, 0, .16, 2.5, .2, 0x6c7075, 1);
});
export const person = T((b) => { b.box(-.1, .4, 0, .15, .8, .2, 0x15161c); b.box(.1, .4, 0, .15, .8, .2, 0x15161c); b.add(new THREE.CylinderGeometry(.2, .32, .95, 9), mat(0, 1.12, 0), PAINT); b.add(sph(.145, 9, 7), mat(0, 1.72, 0), 0xc99a78); b.add(sph(.18, 9, 7), mat(0, 1.8, -.01, 0, 0, 0, 1, .75, 1), 0x3a2c22, .5); for (const x of [-.29, .29]) b.rod([x * .8, 1.5, 0], [x * 1.15, .9, .08], .07, PAINT); });

