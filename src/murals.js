// Smalti mosaics for the blind end walls. Each scene is drawn as flat colour, then laid tile by tile.
import { rng } from './path.js';

export const MURALS = 6;
const W = 96, H = 144, K = 7, TAU = 6.2832;
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (g, x, y, a, b, t, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, TAU); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const path = (g, c, w, d) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); };
const shape = (g, c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); };
const rays = (g, x, y, r0, r1, n, c1, c2) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; poly(g, i % 2 ? c1 : c2, [x + r0 * Math.cos(a), y + r0 * Math.sin(a)], [x + r1 * Math.cos(a), y + r1 * Math.sin(a)], [x + r1 * Math.cos(b), y + r1 * Math.sin(b)], [x + r0 * Math.cos(b), y + r0 * Math.sin(b)]); } };
const bands = (g, y0, y1, cols) => cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, y0 + (y1 - y0) * i / cols.length, W, (y1 - y0) / cols.length + 1); });

const SCENES = [
  (g) => { // Cosmonaut
    bands(g, 0, H, ['#12305c', '#163a69', '#1c4877', '#235a86', '#2c6d92', '#3a8199']);
    rays(g, 74, 24, 11, 22, 24, '#d99a2b', '#1c4877'); dot(g, 74, 24, 10, '#f0c04a'); for (const [x, y] of [[12, 14], [30, 26], [18, 48], [46, 10], [86, 60], [8, 76]]) { dot(g, x, y, 1.6, '#f2ead6'); }
    path(g, '#f2ead6', 2.4, 'M6 92C28 116 82 66 92 44');
    shape(g, '#d4502a', 'M20 144V108Q22 90 48 90T76 108V144Z'); shape(g, '#a93a1f', 'M20 144V108Q21 98 30 94V144Z'); shape(g, '#efe5cf', 'M43 92H53V144H43Z'); path(g, '#f0c04a', 3, 'M24 118H40M56 118H72');
    dot(g, 48, 66, 27, '#efe5cf'); dot(g, 48, 66, 24, '#c9bfa9'); dot(g, 48, 66, 20, '#122844'); oval(g, 48, 69, 12, 15, 0, '#d79b70'); shape(g, '#3a2418', 'M36 63Q38 51 48 51T60 63Q54 57 48 58T36 63Z');
    path(g, '#122844', 1.8, 'M40 66H44M52 66H56M43 77Q48 81 53 77'); path(g, '#a86d48', 1.6, 'M48 67V72'); path(g, '#ffffff', 2.4, 'M33 58Q36 50 42 48');
  },
  (g) => { // Chemist and the atom
    bands(g, 0, H, ['#e0a63a', '#d9912f', '#cf7a2a', '#c1602a', '#a94628', '#8a3526']);
    for (const t of [0, 1.05, 2.1]) { g.strokeStyle = '#f4ead4'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(48, 40, 38, 13, t, 0, TAU); g.stroke(); } dot(g, 48, 40, 8, '#b02a20'); dot(g, 84, 40, 3.5, '#143b5e'); dot(g, 30, 9, 3.5, '#143b5e'); dot(g, 31, 71, 3.5, '#143b5e');
    for (const [x, h] of [[8, 52], [18, 40], [82, 48]]) { g.fillStyle = '#5c2620'; g.fillRect(x, H - h, 7, h); g.fillStyle = '#efe5cf'; g.fillRect(x, H - h + 7, 7, 4); }
    shape(g, '#eee6d4', 'M26 144V118Q28 104 48 103T72 118V144Z'); shape(g, '#cfc6b2', 'M26 144V118Q27 110 34 107V144Z'); poly(g, '#1f6272', [42, 103], [54, 103], [48, 120]); oval(g, 48, 90, 11, 14, 0, '#dca57b'); shape(g, '#5a3220', 'M36 92Q34 74 48 74T60 92Q58 82 48 82T36 92Z'); path(g, '#1a2b3a', 1.7, 'M41 91H45M51 91H55M44 98H52');
    path(g, '#eee6d4', 8, 'M70 122L80 104'); shape(g, '#bfe0e4', 'M76 78H84V88L92 104H68L76 88Z'); shape(g, '#1f7f8c', 'M73 95H87L92 104H68Z');
  },
  (g) => { // Storks over the Dvina
    bands(g, 0, 88, ['#8fc0cf', '#a7cdd2', '#c4d8cd', '#e2dcb4', '#edc983']); rays(g, 48, 62, 16, 60, 32, '#f0d592', '#e6c27a'); dot(g, 48, 62, 15, '#d8492a');
    poly(g, '#24584a', [0, 88], [8, 62], [16, 84], [24, 56], [32, 86], [38, 88]); poly(g, '#1b463d', [58, 88], [68, 58], [76, 82], [84, 52], [96, 84], [96, 88]); bands(g, 88, H, ['#1d5a80', '#2c7397', '#1d5a80', '#174a6d', '#2c7397', '#123c5b']); path(g, '#d8492a', 2, 'M36 98H60M40 108H56M44 118H52');
    for (const [x, y, s] of [[36, 37, .8], [68, 17, .5]]) { g.save(); g.translate(x, y); g.scale(s, s); shape(g, '#fbf6ea', 'M-22 2Q-6 -8 8 0L24 -5L26 -2L10 6Q-4 10 -22 2Z'); shape(g, '#fbf6ea', 'M-8 0Q-20 -18 -30 -22Q-12 -24 4 0Z'); shape(g, '#1b2026', 'M-30 -22L-20 -11L-14 -16Q-22 -23 -30 -22Z'); path(g, '#c93a22', 2.4, 'M25 -4L38 -7M-20 3L-34 9'); g.restore(); }
    path(g, '#a9bf5a', 2.4, 'M8 144Q10 122 18 112M16 144Q18 130 12 116M84 144Q82 124 90 110'); for (const [x, y] of [[18, 111], [12, 115], [90, 109]]) oval(g, x, y, 2.4, 6, .2, '#6b3a20');
  },
  (g) => { // Woven ornament
    g.fillStyle = '#efe7d5'; g.fillRect(0, 0, W, H); const R = '#b3261d', D = '#7d1a17';
    const rh = (x, y, r, c) => poly(g, c, [x, y - r], [x + r, y], [x, y + r], [x - r, y]);
    for (const y of [8, 136]) { g.fillStyle = R; g.fillRect(0, y - 8, W, 16); for (let x = 0; x <= W; x += 12) rh(x, y, 5, '#efe7d5'); }
    for (const y of [24, 120]) for (let x = 6; x < W; x += 12) { rh(x, y, 6, R); rh(x, y, 2.5, '#efe7d5'); }
    rh(48, 72, 47, D); rh(48, 72, 42, '#efe7d5'); rh(48, 72, 36, R); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, q = (r, t) => [48 + r * Math.cos(a + t), 72 + r * Math.sin(a + t)]; poly(g, i % 2 ? '#e2ab3c' : '#efe7d5', [48, 72], q(15, -.3), q(27, 0), q(15, .3)); } rh(48, 72, 6, D);
    for (const x of [0, 96]) for (const y of [48, 96]) { rh(x, y, 17, R); rh(x, y, 11, '#efe7d5'); rh(x, y, 6, '#1d4f7a'); }
  },
  (g) => { // Winter sport
    bands(g, 0, H, ['#173f73', '#1f5590', '#3272a8', '#5b97bd', '#8dbccd', '#b9d5d8']); rays(g, 20, 22, 9, 17, 16, '#f0c04a', '#1f5590'); dot(g, 20, 22, 8, '#f4d27a');
    poly(g, '#e9f0f2', [0, 92], [30, 58], [52, 84], [74, 50], [96, 78], [96, 144], [0, 144]); poly(g, '#a9c6d6', [30, 58], [52, 84], [40, 92]); poly(g, '#a9c6d6', [74, 50], [96, 78], [82, 88]); poly(g, '#f8f8f2', [0, 104], [96, 128], [96, 144], [0, 144]);
    path(g, '#7a2a1c', 3, 'M10 112L84 131Q92 132 91 125'); path(g, '#1b2c4a', 9, 'M44 106L60 98L66 118'); path(g, '#162440', 9, 'M42 107L52 111L58 121'); path(g, '#c8321f', 15, 'M42 104L56 78'); path(g, '#e8b13c', 5, 'M38 92L50 98'); path(g, '#c8321f', 7, 'M56 80L74 88'); path(g, '#5a3a22', 2, 'M70 66L84 124M66 84L22 104'); dot(g, 62, 66, 8, '#dca57b'); shape(g, '#e8b13c', 'M53 64Q54 53 64 54T70 63L53 67Z'); path(g, '#e8b13c', 5, 'M52 74Q40 70 26 76');
    for (const [x, y] of [[46, 18], [66, 32], [84, 14], [38, 40], [10, 56]]) path(g, '#f5f6f0', 1.7, `M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}M${x - 3} ${y - 3}L${x + 3} ${y + 3}M${x + 3} ${y - 3}L${x - 3} ${y + 3}`);
  },
  (g) => { // Zubr in the Belarusian forest
    bands(g, 0, H, ['#c9502a', '#d8702f', '#e39238', '#e9b04c', '#e6c572', '#d2c98a']); dot(g, 66, 40, 20, '#f3dc92'); dot(g, 66, 40, 15, '#f8ebbd');
    for (const [x, y, s, c] of [[10, 100, 40, '#1d4a3d'], [30, 96, 52, '#26604a'], [90, 100, 56, '#1d4a3d'], [74, 96, 34, '#2f7055']]) for (let i = 0; i < 4; i++) poly(g, c, [x, y - s - i * -s * .2], [x + 6 + i * 4, y - s * .62 + i * s * .2], [x - 6 - i * 4, y - s * .62 + i * s * .2]);
    bands(g, 96, H, ['#3c7a4e', '#2c6142', '#3c7a4e', '#214c37']); shape(g, '#5a3019', 'M12 122V104Q14 86 34 80Q50 66 62 78Q78 80 84 96Q88 110 78 118Q70 120 66 112L62 132H53L50 114Q36 116 30 112L27 132H18Z'); shape(g, '#3a1d10', 'M50 74Q66 68 76 82Q88 94 82 112Q76 124 70 114Q56 112 50 96Q46 82 50 74Z'); path(g, '#f0e6cc', 3, 'M64 84Q58 74 64 70M80 86Q88 80 85 73'); dot(g, 76, 97, 1.8, '#f0e6cc'); path(g, '#8a5530', 2, 'M20 98Q32 86 44 82M24 106Q34 98 44 98');
  },
];

/** All scenes side by side, three across and two down. */
export function paintMurals() {
  const out = document.createElement('canvas'); out.width = W * K * 3; out.height = H * K * 2; const q = out.getContext('2d'), r = rng(5);
  q.fillStyle = '#4a4b4e'; q.fillRect(0, 0, out.width, out.height);
  SCENES.forEach((draw, n) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); draw(g);
    g.strokeStyle = '#d9cfb8'; g.lineWidth = 4; g.strokeRect(0, 0, W, H); const px = g.getImageData(0, 0, W, H).data, ox = (n % 3) * W * K, oy = (n / 3 | 0) * H * K;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (r() < .004) continue; // the odd tile has dropped out over sixty winters
      const i = (y * W + x) * 4, j = .8 + r() * .34, w = r() < .02 ? 28 : 0, s = K - 1.1 - r() * .9;
      q.save(); q.translate(ox + (x + .5) * K, oy + (y + .5) * K); q.rotate((r() - .5) * .22); q.fillStyle = `rgb(${px[i] * j + w | 0},${px[i + 1] * j + w | 0},${px[i + 2] * j + w | 0})`; q.fillRect(-s / 2, -s / 2, s, s); q.restore();
    }
  });
  return out;
}
export function muralUV(n) { const u = (n % 3) / 3, v = 1 - ((n / 3 | 0) + 1) / 2, e = .0015; return [[u + e, v + e], [u + 1 / 3 - e, v + e], [u + 1 / 3 - e, v + .5 - e], [u + e, v + .5 - e]]; }
