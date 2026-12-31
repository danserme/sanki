// The endless street. Everything in the game lives in "road space":
//   s = metres along the street, d = metres right of its centre line.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const ZONE_LEN = 420;
export const ZONES = {
  avenue: { w: 8 },
  yards: { w: 5.6 },
  works: { w: 6.4 },
  river: { w: 6.2 },
};
const PAD = 200; // metres of street that exist behind the start line

export class Path {
  constructor(seed) {
    this.seed = seed;
    const r = rng(seed);
    this.ph = Array.from({ length: 6 }, () => r() * 6.283);
    this.x = [0]; this.z = [0]; this.y = [0]; this.th = [this.heading(-PAD)];
    this.zones = [];
    this.zr = rng(seed ^ 0x5a17);
  }
  heading(s) {
    const p = this.ph, k = smooth(-20, 260, s);
    // Bounded sum of sines: it winds, but can never loop back over itself.
    return k * (0.5 * Math.sin(s / 118 + p[0]) + 0.3 * Math.sin(s / 47 + p[1]) + 0.28 * Math.sin(s / 290 + p[2]));
  }
  slope(s) {
    return 0.075 + 0.03 * Math.sin(s / 71 + this.ph[3]) + 0.018 * Math.sin(s / 23 + this.ph[4]);
  }
  ensure(i) {
    while (this.x.length <= i + 1) {
      const n = this.x.length, s = n - PAD, th = this.heading(s - 0.5);
      this.x.push(this.x[n - 1] + Math.sin(th));
      this.z.push(this.z[n - 1] - Math.cos(th));
      this.y.push(this.y[n - 1] - this.slope(s));
      this.th.push(this.heading(s));
    }
  }
  /** World position + heading of road point (s, d). */
  at(s, d = 0, out = {}) {
    const f = Math.max(0, s + PAD), i = Math.floor(f), t = f - i;
    this.ensure(i);
    const th = lerp(this.th[i], this.th[i + 1], t);
    out.th = th;
    out.x = lerp(this.x[i], this.x[i + 1], t) + Math.cos(th) * d;
    out.z = lerp(this.z[i], this.z[i + 1], t) + Math.sin(th) * d;
    out.y = lerp(this.y[i], this.y[i + 1], t);
    return out;
  }
  curvature(s) { return (this.heading(s + 1) - this.heading(s - 1)) / 2; }

  zoneIndex(s) { return Math.max(0, Math.floor(s / ZONE_LEN)); }
  zone(i) {
    while (this.zones.length <= i) {
      const n = this.zones.length;
      if (n < 4) { this.zones.push(['avenue', 'yards', 'river', 'works'][n]); continue; }
      const pool = Object.keys(ZONES).filter((z) => z !== this.zones[n - 1] && z !== this.zones[n - 2]);
      this.zones.push(pool[Math.floor(this.zr() * pool.length)]);
    }
    return this.zones[i];
  }
  zoneAt(s) { return this.zone(this.zoneIndex(s)); }
  /** Blend weight of a zone type at s, so terrain changes are gradual. */
  weight(s, name) {
    const i = this.zoneIndex(s), local = s - i * ZONE_LEN;
    const here = +(this.zone(i) === name);
    if (local > ZONE_LEN - 30) return lerp(here, +(this.zone(i + 1) === name), smooth(-30, 30, local - ZONE_LEN));
    if (local < 30 && i > 0) return lerp(+(this.zone(i - 1) === name), here, smooth(-30, 30, local));
    return here;
  }
  width(s) {
    let w = 0;
    for (const n in ZONES) w += ZONES[n].w * this.weight(s, n);
    return w;
  }
  /** Snow surface height above the street datum (ramps are added separately). */
  ground(s, d) {
    const w = this.width(s), a = Math.abs(d), e = a - w;
    let h = 0.018 * Math.sin(s * 0.9 + d) * smooth(0, 3, a);
    // Ploughed bank along the kerb, then the yard level.
    h += 1.05 * smooth(-1.7, 1.1, e) - 0.65 * smooth(1.2, 3.6, e);
    // Shovelled clods along the crest
    if (e > -.9 && e < 3.4) h += (.16 * Math.sin(s * 1.13 + d) * Math.sin(s * .37) + .1 * Math.sin(s * 2.05 - d * 1.7)) * smooth(-.9, .5, e) * (1 - smooth(1.6, 3.4, e));
    if (e > 1) h += (0.13 * Math.sin(s * 0.21 + d * 0.6) + 0.1 * Math.sin(s * 0.53 - d * 0.35)) * smooth(1, 6, e);
    if (d < 0 && e > 7) h -= 11 * smooth(8, 34, e) * this.weight(s, 'river');
    return h;
  }
}
