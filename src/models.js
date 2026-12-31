// Hero models: things you look at up close, so they get real shape and surface.
import * as THREE from 'three';
import { Batch, mat } from './batch.js';
import { uTime } from './materials.js';
import { rng } from './path.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const ball = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b);

/* ---------- surfaces ---------- */
/** Cloth, felt and fur: a little weave, and a cold rim so shapes read at night. */
export const cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
cloth.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 w=sin(vO*420.); diffuseColor.rgb*=1.+.05*w.x*w.y*smoothstep(4.,1.5,vViewPosition.z); }')
    .replace('#include <opaque_fragment>', '{ float f=pow(1.-max(0.,dot(normalize(normal),normalize(vViewPosition))),2.6); outgoingLight+=(diffuseColor.rgb*.55+.05)*vec3(.55,.68,1.)*f; }\n#include <opaque_fragment>');
};
/** Peel, metal and glaze: a highlight plus a warm inner glow so pickups stay readable. */
export const shiny = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: 0x6a6258 });
shiny.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO;
      float hp(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float pores(vec3 p){ vec3 i=floor(p), f=fract(p)-.5; return smoothstep(.42,.05,length(f-(hp(i)-.5)*.4)); }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float peel=step(vColor.b*4.,vColor.r)*step(.3,vColor.r); { float h=pores(vO*62.+7.)*peel; vec3 g=vec3(dFdx(h),dFdy(h),0.); normal=normalize(normal+g*.55*smoothstep(14.,3.,vViewPosition.z)); }`)
    .replace('#include <opaque_fragment>', '{ float mx=max(vColor.r,max(vColor.g,vColor.b)), metal=step(mx-min(vColor.r,min(vColor.g,vColor.b)),.22*mx); vec3 rf=reflect(-normalize(vViewPosition),normalize(normal)); float band=smoothstep(-.1,.12,rf.y)*(1.-.55*smoothstep(.25,.7,rf.y))+.5*smoothstep(.75,.95,rf.y); outgoingLight*=mix(1.,.22+1.1*band,metal); outgoingLight+=metal*band*vec3(.16,.19,.26);\n float f=pow(1.-max(0.,dot(normalize(normal),normalize(vViewPosition))),2.2); outgoingLight+=diffuseColor.rgb*(.30+.5*f)*(.25+.75*peel)+vec3(.5,.62,.85)*f*.22*(1.-peel); float hot=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)); outgoingLight*=1.15/(1.+1.15*hot); }\n#include <opaque_fragment>');
};
export const glass = new THREE.MeshPhongMaterial({ color: 0xcfe4ff, transparent: true, opacity: .2, shininess: 120, specular: 0xffffff, depthWrite: false, side: THREE.DoubleSide, flatShading: true });
glass.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float f=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.); outgoingLight=min(outgoingLight,vec3(.75))*.8+vec3(.4,.5,.62)*f*.5; diffuseColor.a=mix(.10,.6,f); }\n#include <opaque_fragment>'); };
export const brewMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: 0x55483a });
brewMat.onBeforeCompile = (sh) => { // light soaks through tea: bright at the edges, deep in the middle
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float f=1.-abs(dot(normalize(normal),normalize(vViewPosition))); outgoingLight+=diffuseColor.rgb*(.1+1.1*f*f)+vec3(.16,.06,0.)*f; outgoingLight*=vec3(.62,.50,.3); float hot=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)); outgoingLight*=1.2/(1.+1.2*hot); }\n#include <opaque_fragment>');
};
export const steam = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime },
  // Billboarded around the vertical axis, whatever the glass is doing
  vertexShader: `varying vec2 v; void main(){ v=uv; vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.); c.x+=position.x*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*c; }`,
  fragmentShader: `varying vec2 v; uniform float uTime; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ float x=(v.x-.5)*2.+(n(vec2(v.y*3.-uTime*1.3,uTime*.4))-.5)*1.3*v.y; float w=.22+.5*v.y; float a=smoothstep(w,0.,abs(x))*smoothstep(0.,.12,v.y)*smoothstep(1.,.25,v.y)*(.35+.9*n(vec2(x*3.,v.y*4.-uTime*1.6))); gl_FragColor=vec4(vec3(1.,.86,.7)*a*.42,1.); }`,
});

/* ---------- helpers ---------- */
/** Tapered limb with rounded ends. */
function limb(b, a, c, r1, r2, color, snow = 0) { b.rod(a, c, r1, color, snow, null, 1, r2, 14); b.add(ball(r1), mat(...a), color, snow); b.add(ball(r2), mat(...c), color, snow); }
const TUFT = new THREE.ConeGeometry(1, 1, 4, 1, true).translate(0, .5, 0);
{ const N = TUFT.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, N.getX(i) * .35, .9, N.getZ(i) * .35); }
/** Short combed pile over part of an ellipsoid: dense tufts lying almost flat, in soft clumps. */
function fur(b, r, c, rad, n, len, colors, keep = () => true, lay = [0, -.3, 0]) {
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), L = V(...lay), N = V(0, 0, 0); n = Math.round(n * 2.6);
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996, k = Math.sqrt(1 - y * y), d = V(Math.cos(a) * k, y, Math.sin(a) * k);
    if (!keep(d)) continue;
    const p = V(c[0] + d.x * rad[0], c[1] + d.y * rad[1], c[2] + d.z * rad[2]); N.set(d.x / rad[0], d.y / rad[1], d.z / rad[2]).normalize();
    const clump = Math.sin(p.x * 70 + p.y * 41) * Math.sin(p.y * 63 - p.z * 52); // neighbours lean together
    const t = L.clone().addScaledVector(N, -L.dot(N)); if (t.lengthSq() < .01) t.set(N.y, -N.x, 0);
    const dir = N.clone().multiplyScalar(.55 + clump * .15).add(t.normalize().multiplyScalar(.8)).add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(.45)).normalize();
    const l = len * .62 * (.8 + r() * .5); m.compose(p.addScaledVector(N, -l * .12), q.setFromUnitVectors(UP, dir), V(l * .42, l, l * .42)); b.add(TUFT, m, colors[r() * colors.length | 0], 0, .95 + clump * .14 + r() * .12);
  }
}
const FUR = [0x7d5539, 0x744d33, 0x865c3f], SHEEP = [0xd6ccba, 0xcdc2af, 0xddd4c4];

/* ---------- the person ---------- */
const COAT = 0x3f6590, SEAM = 0x2c4a6d, WOOL = 0xb01c16, SKIN = 0xe0a884;
export function riderParts() {
  const r = rng(31), torso = new Batch(), head = new Batch(), limbs = {}; // limbs are separate so they can flop about in a fall

  // Quilted jacket: a lathe with diamond padding pushed into it
  const prof = [[.02, .0], [.25, -.015], [.292, .02], [.298, .07], [.282, .14], [.25, .2], [.236, .235], [.252, .28], [.268, .36], [.272, .44], [.256, .52], [.21, .59], [.15, .64], [.1, .67]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([x, y]) => V(x, y, 0))), g = new THREE.LatheGeometry(curve.getPoints(72).map((p) => new THREE.Vector2(Math.max(.001, p.x), p.y)), 64), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), pad = Math.sqrt(Math.abs(Math.sin(y * 34 + a * 6) * Math.sin(y * 34 - a * 6))), k = 1 + .062 * pad * (y > .02 && y < .6 ? 1 : 0);
    P.setXYZ(i, x * k * 1.05, y, z * k * .82);
  }
  g.computeVertexNormals(); torso.add(g, mat(0, 0, 0), COAT);
  torso.add(new THREE.TorusGeometry(.243, .021, 8, 36), mat(0, .235, 0, Math.PI / 2, 0, 0, 1.06, .84, 1.5), 0x4a2c1a);
  torso.box(0, .235, -.212, .07, .06, .02, 0xc9a54a);
  for (const y of [.33, .42, .51]) torso.add(ball(.014, 8, 6), mat(0, y, -.232 + (y > .5 ? .02 : 0)), 0xc9a54a);
  for (let i = 0; i < 150; i++) { const a = i / 150 * 6.283; fur(torso, r, [Math.cos(a) * .305, .03, Math.sin(a) * .24], [.012, .03, .012], 3, .045, SHEEP, undefined, [Math.cos(a) * .8, -.2, Math.sin(a) * .8]); }
  fur(torso, r, [0, .625, .015], [.185, .055, .155], 230, .06, SHEEP, (d) => d.y > -.7, [0, .15, 0]); // sheepskin collar
  // Scarf: two loose knitted turns and the knot the tail hangs from
  torso.add(knitWrap(.142, .043, 1), mat(0, .672, .0, Math.PI / 2 + .1, .05, 0, 1.04, 1, 1), WOOL); torso.add(knitWrap(.128, .039, 2.4), mat(0, .728, -.004, Math.PI / 2 - .07, -.06, 0, 1.04, 1, 1), 0xc4281f);
  torso.add(knitWrap(.03, .03, .6), mat(.055, .69, .165, .3, .2, .5), WOOL);
  for (const s of [-1, 1]) {
    const arm = limbs[s < 0 ? 'armL' : 'armR'] = new Batch(), fore = limbs[s < 0 ? 'foreL' : 'foreR'] = new Batch();
    const S = [s * .235, .535, 0], E = [s * .345, .335, -.13], W = [s * .225, .355, -.385];
    limb(arm, S, E, .096, .08, COAT); limb(fore, E, W, .08, .064, COAT);
    fur(fore, r, [W[0], W[1], W[2] - .005], [.074, .074, .04], 70, .036, SHEEP);
    fore.add(ball(.07), mat(s * .205, .355, -.46, .1, s * .3, 0, .85, 1, 1.2), WOOL); limb(fore, [s * .165, .39, -.44], [s * .135, .42, -.475], .03, .025, WOOL);
    fore.add(new THREE.TorusGeometry(.064, .008, 6, 18), mat(s * .21, .355, -.43, 0, s * .3, 0, .9, 1.05, 1), 0xe6d8c0);
  }

  // Head: rosy, pleased with itself
  head.add(ball(.142, 24, 18), mat(0, .03, -.015, 0, 0, 0, .96, 1.1, .98), SKIN); head.add(ball(.022, 12, 9), mat(0, .012, -.158, 0, 0, 0, .95, .85, 1), 0xe39a7c);
  for (const s of [-1, 1]) {
    head.add(ball(.034, 14, 10), mat(s * .076, -.012, -.108, 0, -s * .6, 0, 1, .8, .32), 0xe59078); head.add(ball(.0155, 12, 9), mat(s * .049, .044, -.143, 0, 0, 0, 1, 1.25, .7), 0x1a1310); head.add(ball(.005, 6, 5), mat(s * .049 - .005, .052, -.153), 0xffffff, 0, 2);
    head.rod([s * .032, .079, -.146], [s * .072, .075, -.134], .006, 0x5a3a24);
  }
  head.add(new THREE.TorusGeometry(.03, .0045, 6, 14, Math.PI), mat(0, -.035, -.142, .15, 0, Math.PI), 0x9a4a3a);
  // Ushanka: stitched crown, fur band, flaps tied under the chin
  head.add(ball(.176, 28, 16), mat(0, .14, .005, 0, 0, 0, 1, .86, 1.03), 0x5f4634);
  for (const a of [0, Math.PI / 2]) head.add(new THREE.TorusGeometry(.176, .006, 6, 36, Math.PI), mat(0, .14, .005, 0, a, 0, 1.01, .87, 1.03), 0x3d2b1f);
  const band = [.168, .06, .172]; head.add(ball(1, 24, 12), mat(0, .115, .005, 0, 0, 0, ...band), 0x6b442b); fur(head, r, [0, .115, .005], band, 420, .05, FUR, (d) => Math.abs(d.y) < .9, [0, .25, 0]);
  head.add(ball(1), mat(0, .165, -.155, -.25, 0, 0, .105, .062, .035), 0x6b442b); fur(head, r, [0, .165, -.155], [.11, .066, .04], 150, .042, FUR, (d) => d.z < .3, [0, .3, 0]);
  for (const s of [-1, 1]) { head.add(ball(1), mat(s * .152, -.015, .015, 0, 0, s * .12, .035, .115, .08), 0x6b442b); fur(head, r, [s * .155, -.015, .015], [.04, .12, .086], 170, .042, FUR, undefined, [0, -.45, 0]); head.rod([s * .14, -.12, -.02], [s * .05, -.165, -.09], .007, 0x3d2b1f); }
  head.add(ball(1), mat(0, .01, .125, 0, 0, 0, .13, .1, .045), 0x6b442b); fur(head, r, [0, .01, .125], [.135, .105, .05], 230, .045, FUR, (d) => d.z > -.3, [0, -.5, 0]);

  // Wool trousers, felt valenki in rubber galoshes
  for (const s of [-1, 1]) {
    const K = [s * .165, .265, -.43], A = [s * .17, .1, -.74];
    const thigh = limbs[s < 0 ? 'thighL' : 'thighR'] = new Batch(), shin = limbs[s < 0 ? 'shinL' : 'shinR'] = new Batch();
    limb(thigh, [s * .11, .08, -.05], K, .118, .095, 0x2b3040); limb(shin, K, [s * .168, .2, -.55], .095, .085, 0x2b3040);
    limb(shin, [s * .168, .215, -.53], A, .1, .086, 0x77716c); shin.add(new THREE.TorusGeometry(.1, .018, 8, 22), new THREE.Matrix4().compose(V(s * .168, .222, -.518), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, .115, .21).normalize()), V(1, 1, 1)), 0x8b847d);
    shin.add(ball(1, 20, 14), mat(s * .178, .165, -.835, .42, 0, 0, .083, .145, .088), 0x77716c); // foot, toes up
    shin.add(ball(1, 20, 14), mat(s * .178, .155, -.868, .42, 0, 0, .087, .152, .068), 0x16171b);
    shin.add(ball(1, 14, 8), mat(s * .178, .275, -.835, .42, 0, 0, .05, .02, .04), 0xe8eef7);
  }
  return { torso, head, limbs };
}
/** Avoska: a knotted string bag looped over the backrest. The net is shrink-wrapped onto whatever is inside. */
export function avoska() {
  const g = new THREE.Group(), R = .056, CORD = 0xcfc4a6, neck = V(0, -.13, .06);
  const packed = [[-.05, .0, .0], [.055, .004, -.012], [.004, .004, .072], [.0, .078, -.018], [-.052, .086, .05], [.058, .082, .052], [.004, .158, .02], [.004, .098, .098]];
  const stages = []; const fb = new Batch(); peelInto(fb, R, 16, 12); const fruitGeo = fb.geometry();
  for (let n = 0; n <= packed.length; n++) {
    const group = new THREE.Group(), net = new Batch(), top = neck.y, inside = packed.slice(0, n), high = n ? Math.max(...inside.map((p) => p[1])) : 0, floor = n ? top - .1 - high - R * 2 : top - .17;
    const fr = inside.map(([x, y, z]) => V(x, floor + R + y, z + neck.z)), cen = V(0, 0, neck.z);
    const at = (a, t) => { // t: 0 at the gathered neck, 1 at the bottom
      const y = top + (floor - .008 - top) * t, ux = Math.cos(a), uz = Math.sin(a); let r = .012 + (n ? .02 * Math.sin(t * 3.1) : .016 * Math.sin(t * 3.1) * (1.4 + Math.sin(a * 3)));
      for (const f of fr) { const dy = Math.abs(y - f.y), rr = R + .005; if (dy < rr) r = Math.max(r, (f.x - cen.x) * ux + (f.z - cen.z) * uz + Math.sqrt(rr * rr - dy * dy)); else { const e = Math.max(0, 1 - (dy - rr) / .1); r = Math.max(r, ((f.x - cen.x) * ux + (f.z - cen.z) * uz + rr * .35) * e * e); } }
      return [ux * r * (t > .985 ? .25 : 1), y, neck.z + uz * r * (t > .985 ? .25 : 1)];
    };
    const S = 11, ROW = 12; for (let i = 0; i < S; i++) for (const d of [1, -1]) for (let j = 0; j < ROW; j++) { const q = (k) => at((i + d * k * .5) / S * 6.2832, (k / ROW) ** .85); net.rod(q(j), q(j + 1), .0027, CORD, 0, null, .9 + (i % 3) * .06, .0027, 4); if (d > 0 && j % 1 === 0) net.add(KNOT, mat(...q(j + 1)), CORD, 0, 1.08); }
    // Neck binding and two handles over the rail
    for (let k = 0; k < 4; k++) net.add(new THREE.TorusGeometry(.0135, .0036, 5, 12), mat(0, top + .006 - k * .006, neck.z, Math.PI / 2 + .1), CORD);
    for (const x of [-.03, .034]) for (const o of [0, .008]) { const c = new THREE.CatmullRomCurve3([V(0, top, neck.z), V(x * .8 + o, -.065, .042), V(x + o, .0, .028), V(x + o, .05, .02), V(x + o, .058, -.002), V(x + o, .045, -.026), V(x * .9 + o, -.02, -.032), V(x * .5, -.05, -.026)]); net.add(new THREE.TubeGeometry(c, 26, .0038, 5), mat(0, 0, 0), CORD); }
    const m = new THREE.Mesh(net.geometry(), cloth); m.castShadow = true; group.add(m);
    fr.forEach((p, i) => { const f = new THREE.Mesh(fruitGeo, shiny); f.position.copy(p); f.rotation.set(i * 1.3, i * 2.1, i * .7); f.castShadow = true; group.add(f); });
    group.visible = n === 0; g.add(group); stages.push(group);
  }
  g.userData.fill = (n) => stages.forEach((q, i) => { q.visible = i === Math.min(n, packed.length); });
  return g;
}
const KNOT = new THREE.OctahedronGeometry(.0052);

/* ---------- scarf ---------- */
export function scarfMaterial() {
  const c = document.createElement('canvas'), W = 256, H = 1024; c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(8), rows = 118, cols = 20, h = H * .9 / rows, w = W / cols;
  for (let j = 0; j < rows; j++) { const t = j / rows, st = t > .7 ? (t - .7) / .3 * 9 : -1, cream = st >= 0 && [1, 3, 5, 6].includes(Math.floor(st)), navy = Math.floor(st) === 4; for (let i = 0; i < cols; i++) {
    const rib = i % 4 < 2, k = (rib ? 1 : .66) * (.9 + r() * .16), base = cream ? [238, 226, 200] : navy ? [38, 58, 96] : [186, 34, 28]; g.fillStyle = `rgb(${base.map((v) => v * .42 | 0)})`; g.fillRect(i * w, j * h, w + 1, h + 1);
    g.strokeStyle = `rgb(${base.map((v) => Math.min(255, v * k) | 0)})`; g.lineWidth = w * .4; g.lineCap = 'round'; g.beginPath(); g.moveTo((i + .2) * w, j * h - 1); g.lineTo((i + .5) * w, (j + .85) * h); g.lineTo((i + .8) * w, j * h - 1); g.stroke(); // V stitch
  } }
  for (let i = 0; i < 17; i++) { const x = (i + .5) * W / 17; g.strokeStyle = i % 3 ? '#b8241e' : '#e9dcc0'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, H * .895); g.quadraticCurveTo(x + (r() - .5) * 14, H * .95, x + (r() - .5) * 10, H * (.975 + r() * .02)); g.stroke(); }
  const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) if (!d.data[i + 3]) { d.data[i] = 170; d.data[i + 1] = 60; d.data[i + 2] = 50; d.data[i + 3] = 1; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, alphaTest: .35, alphaToCoverage: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .07 });
}
/** One ribbed, knitted turn around the neck. */
function knitWrap(R, r, seed) {
  const g = new THREE.TorusGeometry(R, r, 18, 150), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(y, x), q = Math.hypot(x, y), b = Math.atan2(z, q - R), k = 1 + .1 * Math.sign(Math.sin(b * 7)) * Math.abs(Math.sin(b * 7)) ** .6 + .05 * Math.sin(a * 62 + Math.cos(b * 7) * 1.4) + .1 * Math.sin(a * 3 + seed), n = R + (q - R) * k; P.setXYZ(i, Math.cos(a) * n, Math.sin(a) * n, z * k * 1.2 + .012 * Math.sin(a * 2 + seed)); }
  g.computeVertexNormals(); return g;
}

/* ---------- snowmen ---------- */
const COAL = 0x15161a;
/** Hand-packed snow: palm-sized dents and grain on the white parts, nothing on coal or cloth. */
export const packed = new THREE.MeshLambertMaterial({ vertexColors: true });
packed.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; float hp(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hp(i),hp(i+vec3(1,0,0)),f.x),mix(hp(i+vec3(0,1,0)),hp(i+vec3(1,1,0)),f.x),f.y),mix(mix(hp(i+vec3(0,0,1)),hp(i+vec3(1,0,1)),f.x),mix(hp(i+vec3(0,1,1)),hp(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float sn=step(vColor.r,vColor.b)*step(.12,vColor.r); { float E=.012; vec3 p=vO*7.; float h=n3(p)*.62+n3(p*2.7)*.3+n3(p*9.)*.1; vec3 dx=dFdx(vViewPosition), dy=dFdy(vViewPosition); vec3 g=normalize(dx)*dFdx(h)/max(length(dx),1e-4)+normalize(dy)*dFdy(h)/max(length(dy),1e-4);
        normal=normalize(normal+g*.017*sn*smoothstep(26.,4.,vViewPosition.z)); diffuseColor.rgb*=mix(1.,.86+.2*h,sn); }`)
    .replace('#include <opaque_fragment>', '{ float hot=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)); outgoingLight*=1.05/(1.+.75*hot); }\n#include <opaque_fragment>');
};
function snowball(b, x, y, z, R, seed) {
  const g = new THREE.SphereGeometry(R, 34, 24), P = g.attributes.position, n = (x, y, z) => Math.sin(x * 3.1 + seed) * Math.sin(y * 3.7 - seed) * .5 + Math.sin(x * 7.3 - z * 5.1 + seed * 2) * .28 + Math.sin(y * 13 + z * 11 + seed) * Math.sin(x * 12) * .16;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / R, v = P.getY(i) / R, w = P.getZ(i) / R, k = R * (1 + .085 * n(u, v, w)); P.setXYZ(i, u * k * 1.03, v * k * .94, w * k); }
  g.computeVertexNormals(); const from = b.c.length, at = b.p.length; b.add(g, mat(x, y, z), 0xe2eaf5);
  for (let i = at; i < b.p.length; i += 3) { const t = Math.min(1, Math.max(0, (b.p[i + 1] - y + R) / (R * .75))), k = .58 + .42 * t; b.c[from + i - at] *= k * .97; b.c[from + i - at + 1] *= k; b.c[from + i - at + 2] *= .5 + .5 * k; } // cool shade where the balls meet
}
export function snowmanModels() {
  return [0, 1, 2].map((v) => {
    const b = new Batch(), r = rng(60 + v), lean = [.02, -.03, .035][v];
    snowball(b, 0, .4, 0, .53, v); snowball(b, lean, 1.06, .01, .385, v + 3); snowball(b, lean * 2, 1.6, .02, .275, v + 7);
    { const skirt = grid(26, 26, (p, q) => { const x = (p - .5) * 2.1, z = (q - .5) * 2.1, d = Math.hypot(x, z), t = Math.max(0, 1 - d / (.84 + .1 * Math.sin(Math.atan2(z, x) * 3 + v * 2) + .05 * Math.sin(Math.atan2(z, x) * 7))); return [x, .3 * t * t * (3 - 2 * t) * (1 + .15 * Math.sin(x * 11 + z * 8)) - .05 * (1 - t) ** 2, z]; }); b.add(skirt, mat(0, 0, 0), 0xc3cede); }
    const hx = lean * 2, F = (a, y, R, r = .275) => { const k = Math.sqrt(Math.max(0, r * r - y * y)); return [hx + Math.sin(a) * k * 1.02, 1.6 + y, .02 + Math.cos(a) * k * 1.02 + R]; };
    for (const s of [-1, 1]) b.add(new THREE.IcosahedronGeometry(.034, 0), mat(...F(s * .36, .075, 0), r(), r(), r()), COAL);
    for (let i = -3; i <= 3; i++) b.add(new THREE.IcosahedronGeometry(.017, 0), mat(...F(i * .15, -.115 + Math.abs(i) * .017, 0), i, i * 2, 0), COAL);
    // Carrot: bent, with growth rings
    const pr = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pr.push(new THREE.Vector2(Math.max(.001, .05 * (1 - t) ** .8 * (1 + .07 * Math.sin(t * 34))), t * .36)); } const cg = new THREE.LatheGeometry(pr, 12), CP = cg.attributes.position; for (let i = 0; i < CP.count; i++) CP.setX(i, CP.getX(i) + CP.getY(i) ** 2 * .35); cg.computeVertexNormals(); b.add(cg, mat(hx, 1.6, .27, Math.PI / 2 - .06, 0, 0), 0xea6a1a);
    for (let i = 0; i < 3; i++) b.add(new THREE.IcosahedronGeometry(.036, 0), mat(lean, 1.24 - i * .15, .355 + .035 * Math.sin(i * 1.6), i, i, 0), COAL);
    // Twig arms with fingers
    for (const s of [-1, 1]) { const up = (v + (s > 0)) % 2 ? .42 : .1, S = [lean + s * .33, 1.12, .02], E = [s * .66, 1.16 + up * .35, .08], T = [s * .92, 1.2 + up, .12]; b.rod(S, E, .024, 0x3a2a1f, .4, null, 1, .018, 6); b.rod(E, T, .018, 0x3a2a1f, .4, null, 1, .01, 6); for (const [dx, dy] of [[.1, .12], [.16, .02], [.02, .16]]) b.rod(T, [T[0] + s * dx, T[1] + dy, T[2] + .03], .009, 0x3a2a1f, 0, null, 1, .004, 5); b.rod(E, [E[0] + s * .06, E[1] + .13, E[2]], .009, 0x3a2a1f, 0, null, 1, .004, 5);
      if (v === 1 && s > 0) { b.rod([T[0], .0, T[2] + .04], [T[0], 1.75, T[2] + .04], .02, 0x8a6238, 0, null, 1, .02, 8); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = .02 + .11 * Math.sqrt(i / 26); b.rod([T[0] + Math.cos(a) * .02, 1.68, T[2] + .04 + Math.sin(a) * .02], [T[0] + Math.cos(a) * q, 2.12 - r() * .06, T[2] + .04 + Math.sin(a) * q], .006, 0x7a5a34, .3, null, 1, .003, 4); } b.add(new THREE.TorusGeometry(.03, .01, 6, 12), mat(T[0], 1.74, T[2] + .04, Math.PI / 2), 0x9a3020); } }
    if (v !== 2) { // knitted scarf, tails to one side
      const C = v ? 0x2a5b8c : 0xb3261d; b.add(knitWrap(.215, .052, v), mat(hx * .8, 1.36, .015, Math.PI / 2 + .05), C); for (const [x0, l] of [[.075, .46], [.165, .37]]) { // tails lie on the belly
        const g = new THREE.PlaneGeometry(1, 1, 6, 22), Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const u = Q.getX(i), t = .5 - Q.getY(i), y = 1.35 - t * l, x = hx + x0 + t * .05 + u * .088, z = Math.sqrt(Math.max(.01, .41 ** 2 - (y - 1.06) ** 2 - (x - lean) ** 2)); Q.setXYZ(i, x, y, z + .018 + .012 * (1 - 4 * u * u)); }
        g.computeVertexNormals(); const at = b.c.length, k = new THREE.Color(0xe9dcc0); b.add(g, mat(0, 0, 0), C); for (let i = 0; i < Q.count; i++) { const row = i / 7 | 0, f = [15, 16, 19, 20].includes(row) ? k : null; if (f) { b.c[at + i * 3] = f.r; b.c[at + i * 3 + 1] = f.g; b.c[at + i * 3 + 2] = f.b; } }
        for (let q = 0; q < 6; q++) { const e = 22 * 7 + q, X = Q.getX(e) + .007, Y = Q.getY(e), Z = Q.getZ(e); b.rod([X, Y + .005, Z], [X + .004, Y - .06, Z + .006], .005, C); }
      }
    }
    if (v === 0) { // dented enamel bucket
      const m = mat(hx - .02, 1.8, 0, -.12, .3, .16); b.add(new THREE.CylinderGeometry(.155, .215, .32, 28, 1, true), m.clone().multiply(mat(0, .14, 0)), 0x5c7f8f); b.add(new THREE.CylinderGeometry(.155, .155, .01, 28), m.clone().multiply(mat(0, .3, 0)), 0x5c7f8f, 1); b.add(new THREE.TorusGeometry(.215, .013, 8, 32), m.clone().multiply(mat(0, -.02, 0, Math.PI / 2)), 0x33474f); b.add(new THREE.TorusGeometry(.157, .009, 8, 28), m.clone().multiply(mat(0, .3, 0, Math.PI / 2)), 0x33474f); b.add(new THREE.TorusGeometry(.2, .006, 6, 24, Math.PI), m.clone().multiply(mat(0, .0, .06, -2.5)), 0x9aa3ad); b.add(ball(1, 16, 8), m.clone().multiply(mat(0, .31, 0, 0, 0, 0, .14, .05, .14)), 0xe6edf7);
    } else if (v === 1) { b.add(ball(.24, 24, 14), mat(hx, 1.76, 0, -.1, 0, 0, 1, .72, 1), 0x4a3a30); fur(b, r, [hx, 1.74, 0], [.25, .06, .25], 260, .06, FUR, (d) => Math.abs(d.y) < .9, [0, .3, 0]); for (const s of [-1, 1]) { b.add(ball(1), mat(hx + s * .25, 1.62, 0, 0, 0, s * .2, .04, .13, .09), 0x6b442b); fur(b, r, [hx + s * .255, 1.62, 0], [.045, .135, .095], 120, .05, FUR); } }
    else { const m = mat(hx, 1.8, -.01, -.1, 0, -.14); b.add(ball(.225, 24, 14), m.clone().multiply(mat(0, .0, 0, 0, 0, 0, 1, .95, 1)), 0x2f7a5a); for (let i = 0; i < 3; i++) b.add(knitWrap(.215 - i * .004, .03, i), m.clone().multiply(mat(0, -.05 + i * .035, 0, Math.PI / 2)), i === 1 ? 0xe9dcc0 : 0x2f7a5a); fur(b, r, [m.elements[12] + .03, 2.05, -.03], [.055, .055, .055], 90, .06, SHEEP, undefined, [0, .3, 0]); }
    return b.geometry();
  });
}

/* ---------- snow on and around parked cars ---------- */
function grid(nx, nz, f) {
  const pos = [], aR = [], idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, y, z, e = .5] = f(i / nx, j / nz); pos.push(x, y, z); aR.push(z + 40, x + 50, x + 50 - e); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; idx.push(a, c, c + 1, a, c + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Wind-packed drift hugging the bodywork, plus pillows on roof, bonnet and boot. Unlike one blob per side. */
export function carSnowModels() {
  return [0, 1, 2].map((s) => {
    const wob = (x, z) => Math.sin(z * 2.3 + s * 2) * .5 + Math.sin(z * 4.9 - x * 3 + s) * .3 + Math.sin(x * 6.1 + z * 7.7) * .2, lee = s % 2 ? 1 : -1;
    const drift = grid(44, 64, (u, v) => { const x = (u - .5) * 3.5, z = (v - .5) * 6.2, dx = Math.max(0, Math.abs(x) - .74), dz = Math.max(0, Math.abs(z) - 2.02), d = Math.hypot(dx, dz), side = .5 + .5 * lee * Math.sign(x) * Math.min(1, dx * 5), reach = .5 + .2 * side + .1 * wob(x, z), top = .27 + .2 * side + .09 * wob(x + 4, z), t = Math.max(0, 1 - d / Math.max(.3, reach)); return [x, top * t * t * (3 - 2 * t) * (1 + .12 * Math.sin(z * 9 + x * 5) * (1 - t)) - .055 * (1 - t) ** 2, z, -2 + 2.5 * Math.min(1, t * 2.4)]; });
    const pillow = (x0, x1, z0, z1, base, thick) => grid(20, 22, (u, v) => { const a = Math.abs(u * 2 - 1), c = Math.abs(v * 2 - 1), e = Math.max(0, 1 - a ** 5) ** .5 * Math.max(0, 1 - c ** 5) ** .5, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v, droop = (a ** 8 + c ** 8) * .045; return [x, base(z) + thick * e * (1 + .28 * wob(x, z)) - droop, z]; });
    return [drift, pillow(-.71, .71, -.34, .96, () => 1.465, .19), pillow(-.77, .77, -1.98, -.7, (z) => .9 + (z + 1.98) * .065, .14), pillow(-.76, .76, 1.12, 2.0, (z) => 1.0 - (z - 1.12) * .05, .16)];
  });
}

/* ---------- pickups ---------- */
function peelInto(b, R, a = 36, c = 26) {
  const g = new THREE.SphereGeometry(R, a, c), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { // squashed, dimpled at the stalk, faintly lobed
    const x = P.getX(i) / R, y = P.getY(i) / R, z = P.getZ(i) / R, q = Math.hypot(x, z), t = Math.atan2(z, x), lobes = 1 + .014 * Math.cos(t * 10) * q, dip = Math.exp(-q * q * 14) * (y > 0 ? .17 : .1);
    P.setXYZ(i, x * R * lobes * 1.04, (y * .82 - Math.sign(y) * dip) * R, z * R * lobes * 1.04);
  }
  g.computeVertexNormals(); b.add(g, mat(0, 0, 0), 0xff7d12);
}
function leaf(b, m, L) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 8), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 2, t = P.getY(i) + .5, w = Math.sin(Math.PI * t ** .8) * .24; P.setXYZ(i, x * w * L, (.25 * Math.sin(t * 2.6) + Math.abs(x) * w * .5) * L, -t * L); }
  g.computeVertexNormals(); b.add(g, m, 0x3f9a34); g.index.array.reverse(); g.computeVertexNormals(); b.add(g, m.clone().multiply(mat(0, -.004, 0)), 0x2c7428); b.rod([0, .004, 0], [0, .22 * L, -L * .9], .004, 0x8fc06a, 0, m);
}
export function mandarinModel() {
  const b = new Batch(); peelInto(b, .27);
  b.add(new THREE.CylinderGeometry(.018, .024, .1, 8), mat(.005, .225, 0, .12, 0, -.15), 0x6a5a2c); for (let i = 0; i < 5; i++) b.add(ball(.03, 8, 5), mat(Math.cos(i * 1.257) * .032, .185, Math.sin(i * 1.257) * .032, 0, 0, 0, 1, .3, 1), 0x4f8a34);
  leaf(b, mat(0, .235, 0, .12, .5, 0), .34); leaf(b, mat(0, .23, 0, .0, 2.5, 0), .27);
  return b.geometry();
}
/** A faceted glass in its railway holder (podstakannik), with lemon, spoon and steam. */
export function teaModel() {
  const metal = new Batch(), brew = new Batch(), SILVER = 0xc9d0d8, DARK = 0x8a929c;
  brew.add(new THREE.CylinderGeometry(.158, .135, .43, 32), mat(0, .28, 0), 0xb0560a); brew.add(new THREE.CylinderGeometry(.157, .157, .006, 24), mat(0, .497, 0), 0xe07a1c, 0, 1);
  brew.add(new THREE.CylinderGeometry(.085, .085, .016, 24), mat(.045, .505, .02, .1), 0xf2c21c); brew.add(new THREE.CylinderGeometry(.071, .071, .02, 24), mat(.045, .506, .02, .1), 0xf6dc78);
  for (let i = 0; i < 8; i++) brew.box(.045 + Math.cos(i * .785) * .036, .518, .02 + Math.sin(i * .785) * .036, .003, .003, .003, 0xf2c21c);
  // Holder: solid base, pierced arcade, rim
  metal.add(new THREE.LatheGeometry([[0, 0], [.2, 0], [.205, .018], [.17, .035], [.165, .06], [.182, .085], [.182, .1]].map(([x, y]) => new THREE.Vector2(x, y)), 36), mat(0, 0, 0), SILVER);
  metal.add(new THREE.TorusGeometry(.184, .011, 8, 40), mat(0, .1, 0, Math.PI / 2), SILVER); metal.add(new THREE.TorusGeometry(.19, .012, 8, 40), mat(0, .335, 0, Math.PI / 2), SILVER); metal.add(new THREE.TorusGeometry(.187, .006, 6, 40), mat(0, .3, 0, Math.PI / 2), DARK);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 6.283, p = (d, y) => [Math.cos(a + d) * .186, y, Math.sin(a + d) * .186]; metal.rod(p(0, .1), p(0, .25), .007, SILVER);
    for (const s of [-1, 1]) { metal.rod(p(0, .23), p(s * .16, .275), .006, SILVER); metal.rod(p(s * .16, .275), p(s * .26, .3), .006, SILVER); }
    metal.add(new THREE.TorusGeometry(.02, .005, 5, 12), mat(...p(.26, .19), 0, Math.PI / 2 - a - .26), DARK);
  }
  const star = new THREE.OctahedronGeometry(.045); metal.add(star, mat(0, .2, .19, 0, 0, 0, 1, 1.2, .35), SILVER); metal.add(star, mat(0, .2, .19, 0, 0, Math.PI / 2, 1, 1.2, .35), SILVER);
  const h = [[.185, .325], [.27, .335], [.325, .29], [.325, .2], [.28, .135], [.215, .12], [.183, .125]].map(([x, y]) => V(x, y, 0)); metal.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(h), 28, .014, 8), mat(0, 0, 0), SILVER); metal.add(ball(.022, 10, 8), mat(.285, .352, 0), SILVER);
  metal.rod([-.03, .1, .02], [-.13, .74, -.05], .008, SILVER); metal.add(ball(1, 12, 8), mat(-.135, .765, -.053, -.1, 0, .15, .024, .045, .008), SILVER);
  const outer = new THREE.CylinderGeometry(.186, .15, .56, 16, 1, true), geo = { metal: metal.geometry(), brew: brew.geometry(), outer, puff: new THREE.PlaneGeometry(.42, .62, 1, 10).translate(0, .82, 0), rim: new THREE.TorusGeometry(.186, .006, 6, 32).rotateX(Math.PI / 2).translate(0, .605, 0) };
  const rimM = new THREE.MeshBasicMaterial({ color: 0xc8dcf5, transparent: true, opacity: .6 }), g = new THREE.Group();
  g.add(new THREE.Mesh(geo.brew, brewMat), new THREE.Mesh(geo.metal, shiny)); const o = new THREE.Mesh(outer, glass); o.position.y = .325; o.renderOrder = 2; const s = new THREE.Mesh(geo.puff, steam); s.renderOrder = 5; g.add(o, new THREE.Mesh(geo.rim, rimM), s);
  g.traverse((m) => { m.userData.shared = true; }); return g;
}

/* ---------- trees ---------- */
let treeTex;
/** Atlas: fir bough | frosted birch twigs | birch bark | fir bark */
export const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, alphaToCoverage: true });
treeMat.onBeforeCompile = (sh) => { // snowy twigs scatter light: never shade the underside black
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal*=faceDirection;\n#include <normal_fragment_maps>');
};
function paintTrees() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), r = rng(77), R = (a, b) => a + r() * (b - a);
  g.lineCap = 'round'; const line = (x, y, a, b, w, s) => { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke(); };
  g.save(); g.beginPath(); g.rect(0, 0, 400, 512); g.clip(); // bough: stem at the bottom, tip at the top
  const twigs = []; for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const t = i / 26, L = (1 - t) ** .75 * 178 * R(.8, 1.05) + 16; twigs.push([200, 505 - t * 465, 200 + s * L * .86, 505 - t * 465 - L * .52]); }
  twigs.push([200, 505, 200, 14]);
  const tone = ['#16332a', '#1d4034', '#12291f', '#28503d'];
  for (const [x, y, a, b] of twigs) { const L = Math.hypot(a - x, b - y), ux = (a - x) / L, uy = (b - y) / L; line(x, y, a, b, 4, '#33261b'); for (let k = 0; k < L; k += 2.6) for (const s of [-1, 1]) { const n = R(11, 19) * (1 - .35 * k / L), px = x + ux * k, py = y + uy * k; line(px, py, px + (ux * .75 - uy * s * .75) * n, py + (uy * .75 + ux * s * .75) * n, 2.5, tone[r() * 4 | 0]); } }
  for (const [x, y, a, b] of twigs) for (let k = 0; k < 15; k++) { const t = R(.12, .98), q = R(4, 11) * (1.15 - t * .5); g.fillStyle = ['#e9f1fb', '#dbe7f6', '#c6d6ec'][r() * 3 | 0]; g.beginPath(); g.ellipse(x + (a - x) * t + R(-4, 4), y + (b - y) * t + R(-4, 4), q * 1.25, q * .75, Math.atan2(b - y, a - x), 0, 7); g.fill(); }
  g.restore();
  const sprig = (x, y, a, L, w, d) => { const X = x + Math.cos(a) * L, Y = y + Math.sin(a) * L; line(x, y, X, Y, w, d > 2 ? '#aeb6c6' : '#d3deef'); line(x, y - w * .4, X, Y - w * .4, w * .55, '#f4f8ff'); if (d) for (let k = 0; k < (d > 1 ? 4 : 3); k++) { const t = R(.2, 1); sprig(x + (X - x) * t, y + (Y - y) * t, a + R(-.95, .95), L * R(.45, .72), w * .7, d - 1); } };
  g.save(); g.beginPath(); g.rect(408, 0, 360, 512); g.clip(); for (const a of [-1.57, -1.95, -1.2]) sprig(588, 508, a, 175, 4.6, 3); g.restore();
  const bark = g.createLinearGradient(776, 0, 896, 0); bark.addColorStop(0, '#b9bdc6'); bark.addColorStop(.4, '#eceef0'); bark.addColorStop(1, '#b3b7c0'); g.fillStyle = bark; g.fillRect(776, 0, 120, 512);
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < .6 ? '#2a2829' : '#8d8d92'; g.beginPath(); g.ellipse(R(776, 896), R(0, 512), R(3, 22), R(1, 3.4), 0, 0, 7); g.fill(); }
  g.fillStyle = '#3a2c22'; g.fillRect(904, 0, 120, 512); for (let i = 0; i < 500; i++) line(R(904, 1024), R(0, 512), R(904, 1024), R(0, 512), .01, '#000'); for (let i = 0; i < 260; i++) { const x = R(904, 1024), y = R(0, 512); line(x, y, x + R(-4, 4), y + R(10, 34), R(1, 4), r() < .5 ? '#241a13' : '#57453a'); }
  // Bleed colour under the transparent texels so mip levels don't get dark fringes
  const d = g.getImageData(0, 0, 1024, 512), A = d.data; for (let i = 0; i < A.length; i += 4) if (A[i + 3] < 8) { const fir = (i / 4) % 1024 < 404; A[i] = fir ? 70 : 190; A[i + 1] = fir ? 98 : 202; A[i + 2] = fir ? 100 : 222; A[i + 3] = 1; }
  treeTex = new THREE.DataTexture(new Uint8Array(A.buffer), 1024, 512); treeTex.flipY = true; treeTex.colorSpace = THREE.SRGBColorSpace; treeTex.generateMipmaps = true; treeTex.minFilter = THREE.LinearMipmapLinearFilter; treeTex.magFilter = THREE.LinearFilter; treeTex.anisotropy = 4; treeTex.needsUpdate = true; treeMat.map = treeTex;
}
class Leafy { // indexed mesh with uv + tint
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, v, k) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(k, k, k * 1.02); return this.p.length / 3 - 1; }
  tube(pts, radii, u0, u1, seg = 9) {
    let prev; pts.forEach((p, i) => { const t = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(), a = V(1, 0, .01).cross(t).normalize(), b = t.clone().cross(a), row = []; for (let k = 0; k <= seg; k++) { const w = k / seg * 6.283, n = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); row.push(this.v(p.clone().addScaledVector(n, radii[i]), n, u0 + (u1 - u0) * (k / seg), (i * .37) % 1, 1)); } if (prev) for (let k = 0; k < seg; k++) this.i.push(prev[k], row[k], row[k + 1], prev[k], row[k + 1], prev[k + 1]); prev = row; });
  }
  /** Card bent along its length and folded along its spine, so it has body from every side. */
  bough(o, dir, L, W, droop, fold, u0, u1, shade, seg = 3) {
    const side = V(-dir.z, 0, dir.x).normalize(); let prev;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg, c = o.clone().addScaledVector(dir, L * t); c.y -= droop * L * t * t; const row = [-1, 0, 1].map((s) => { const p = c.clone().addScaledVector(side, s * W / 2); p.y -= Math.abs(s) * fold * W * (1 - t * .5); const n = V(dir.x * .35 + side.x * s * .5, .8, dir.z * .35 + side.z * s * .5).normalize(); return this.v(p, n, u0 + (u1 - u0) * (s + 1) / 2, .01 + .98 * t, shade * (.72 + .38 * t)); });
      if (prev) for (const k of [0, 1]) this.i.push(prev[k], prev[k + 1], row[k + 1], prev[k], row[k + 1], row[k]); prev = row;
    }
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.i); return g; }
}
const FIR = [0, .39], TWIG = [.4, .748], BIRCH = [.762, .872], BARK = [.886, .996];
function firModel(seed) {
  const r = rng(seed), b = new Leafy(), H = 8 + r() * 3, lean = (r() - .5) * .3, at = (y) => V(lean * (y / H) ** 2, y, 0);
  b.tube([-.5, H * .3, H * .65, H].map(at), [.21, .15, .08, .015], ...BARK);
  for (let y = 1.0, k = 0; y < H - .25; k++) {
    const t = (y - 1) / (H - 1), len = ((1 - t) ** .82 * 2.35 + .28) * (.88 + r() * .24), n = Math.round(9 - t * 4);
    for (let i = 0; i < n; i++) { const a = (i + (k % 2) * .5 + (r() - .5) * .4) / n * 6.283, rise = -.12 + t * .75, L = len * (.8 + r() * .35); b.bough(at(y + (r() - .5) * .2), V(Math.cos(a), rise, Math.sin(a)).normalize(), L, L * .74 + .12, .24 * (1 - t), .3, ...FIR, .62 + t * .4 + r() * .14); }
    y += .55 - t * .2;
  }
  for (let i = 0; i < 3; i++) b.bough(at(H - .5), V(Math.cos(i * 2.1) * .3, 1, Math.sin(i * 2.1) * .3).normalize(), .75, .32, 0, .1, ...FIR, 1);
  return b.geometry();
}
function birchModel(seed) {
  const r = rng(seed), b = new Leafy(), H = 8.4 + r() * 2.4, bx = (r() - .5) * 1.3, bz = (r() - .5) * .9, trunk = (t) => V(bx * t * t + Math.sin(t * 5 + seed) * .1, -.4 + t * H, bz * t * t + Math.cos(t * 4 + seed) * .08), T = [0, .12, .25, .4, .55, .7, .85, 1];
  b.tube(T.map(trunk), T.map((t) => .15 * (1 - t) ** .75 + .012), ...BIRCH, 10);
  const N = 19; for (let i = 0; i < N; i++) {
    const t = .3 + .68 * i / (N - 1), o = trunk(t), a = i * 2.4 + r() * .5, L = (1.1 - t) * 3.1 * (.8 + r() * .4) + .5, d = V(Math.cos(a) * .62, .85, Math.sin(a) * .62).normalize(), q = (k) => { const p = o.clone().addScaledVector(d, L * k); p.y -= L * .34 * k * k * k; return p; };
    b.tube([0, .33, .66, 1].map(q), [.042, .03, .018, .006].map((w) => w * (1.25 - t * .6)), ...BIRCH, 5);
    for (let k = 0; k < 6; k++) { const w = .28 + k * .145, p = q(Math.min(1, w)), e = a + (k % 2 ? 1 : -1) * (.5 + r() * .7), l = .95 + r() * .75; b.bough(p, V(Math.cos(e) * .8, .28 - r() * .3, Math.sin(e) * .8).normalize(), l, l * .8, .62, .12, ...TWIG, .85 + r() * .25, 3); }
  }
  return b.geometry();
}
export const TREES = { p: [], b: [] };
export function buildTrees() { paintTrees(); TREES.p = [21, 22, 23].map(firModel); TREES.p.forEach((g) => g.computeBoundingBox()); TREES.b = [4, 5, 6].map(birchModel); }

/* ---------- ramps ---------- */
export const RAMP = { len: 6.4, w: 1.95, h: 1.3 };
export const rampShape = (t) => RAMP.h * t ** 1.35;
/** A shovelled snow hill: dished run-up, crisp lip, lumpy shoulders. */
export function rampGeometry(seed) {
  const r = rng(seed), A = r() * 6, xs = [], zs = [], pos = [], aR = [], idx = []; for (let i = 0; i <= 36; i++) xs.push(-3.7 + i * 7.4 / 36); for (let j = 0; j <= 34; j++) zs.push(j < 28 ? j / 27 : 1 + (j - 27) / 7 * .2);
  for (const t of zs) for (const x of xs) {
    const a = Math.abs(x), edge = a < RAMP.w ? 1 : Math.max(0, 1 - (a - RAMP.w) / (.5 + t * 1.1)), over = t > 1 ? Math.max(0, 1 - ((t - 1) / .2) ** .7) : 1;
    let y = rampShape(Math.min(1, t)) * edge * edge * (3 - 2 * edge) * over;
    if (t <= 1) y += .22 * Math.exp(-(((a - RAMP.w - .12) / .22) ** 2)) * t * (.75 + .25 * Math.sin(t * 19 + x + A)); // banked edges keep you on it
    if (a > RAMP.w) y += (.09 * Math.sin(x * 5 + t * 23 + A) + .06 * Math.sin(x * 9 - t * 31)) * edge * (1 - edge) * 4 * over;
    pos.push(x + (a > RAMP.w ? .06 * Math.sin(t * 27 + A) : 0), y - .11 * Math.max(0, 1 - edge * over * 2.2) ** 2 - .035 * Math.max(0, 1 - t * 7), RAMP.len / 2 - t * RAMP.len); { const sh = Math.min(1, edge * over * 3) * Math.min(1, t * 4); aR.push(t * RAMP.len + seed % 50, x, a < RAMP.w ? 2.1 + (1 - Math.min(1, t * 4)) : a + 2 - 2.2 * sh); }
  }
  const n = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* ---------- icicles ---------- */
export const ice = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: .62, shininess: 110, specular: 0xffffff, depthWrite: false });
ice.onBeforeCompile = (sh) => { // clear core, bright edges, like real ice against the dusk
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float f=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),1.7); outgoingLight=outgoingLight*.7+vec3(.42,.56,.80)*f*.55; diffuseColor.a=mix(.30,.9,f); }\n#include <opaque_fragment>');
};
const icicles = [1, 2, 3].map((k) => { // rippled taper, thick at the root, needle tip
  const p = []; for (let i = 0; i <= 22; i++) { const t = i / 22; p.push(new THREE.Vector2(Math.max(.0005, ((1 - t) ** 1.25 * .8 + .2 * Math.exp(-t * 14)) * (1 + .11 * Math.sin(t * (26 + k * 5) + k) * (1 - t))), -t)); }
  return new THREE.LatheGeometry(p.reverse(), 9);
});
/** Clusters along a horizontal edge from x0 to x1: one long spike, shorter neighbours, bare gaps. */
export function icicleRow(b, crust, r, m, x0, x1, y, z, max = .85, density = .55) {
  for (let x = x0 + r() * 1.2; x < x1; x += (.9 + r() * 1.9) / density * .5) {
    const n = 2 + (r() * 5 | 0), L = max * (.35 + r() * .65), c = (n - 1) / 2 + (r() - .5);
    for (let i = 0; i < n; i++) {
      const X = x + (i - c) * (.085 + r() * .05); if (X < x0 || X > x1) continue;
      const l = L * Math.exp(-Math.abs(i - c) * .75) * (.75 + r() * .4) + .05, w = .018 + l * .036;
      b.add(icicles[r() * 3 | 0], m.clone().multiply(mat(X, y + .015, z + (r() - .5) * .05, (r() - .5) * .05, r() * 6, (r() - .5) * .05, w, l, w)), 0xbcd6f2);
    }
    crust.add(ball(1, 10, 6), m.clone().multiply(mat(x, y + .02, z, 0, 0, 0, .05 + n * .038, .028, .05)), 0xdfe8f5);
  }
}
