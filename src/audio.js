/* Everything you hear is synthesised: wind, runners on snow, and a music box somewhere above the roofs. */
export class Sound {
  constructor() { this.ctx = null; this.muted = localStorage.getItem('sanki.mute') === '1'; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const x = this.ctx = new C(), out = this.out = x.createGain(); out.gain.value = this.muted ? 0 : .8;
    const comp = x.createDynamicsCompressor(); out.connect(comp).connect(x.destination);
    const len = x.sampleRate * 3, nb = this.noise = x.createBuffer(1, len, x.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = x.createBufferSource(); s.buffer = nb; s.loop = true; const b = x.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = x.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 3); return { b, g }; };
    this.wind = loop('bandpass', 380, .8); this.hiss = loop('bandpass', 2600, .6); this.rumble = loop('lowpass', 130, .5); this.car = loop('lowpass', 420, .8);
    // Echo for the music
    this.mus = x.createGain(); this.mus.gain.value = .5; const dl = x.createDelay(2), fb = x.createGain(), lp = x.createBiquadFilter(); dl.delayTime.value = .46; fb.gain.value = .46; lp.type = 'lowpass'; lp.frequency.value = 1900;
    this.mus.connect(out); this.mus.connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(out);
    this.next = x.currentTime + .4; this.step = 0; this.timer = setInterval(() => this.schedule(), 120);
  }
  toggle() { this.muted = !this.muted; localStorage.setItem('sanki.mute', this.muted ? '1' : '0'); if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : .8, this.ctx.currentTime, .08); return this.muted; }
  suspend(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  note(f, t, dur, vol, type = 'triangle', dest = this.mus, attack = .008) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + .05); return o;
  }
  schedule() {
    const x = this.ctx; if (x.state !== 'running') return;
    if (this.next < x.currentTime - 1) this.next = x.currentTime + .1;
    const hz = (m) => 440 * 2 ** ((m - 69) / 12), ch = [[45, 57, 60, 64, 71], [41, 57, 60, 65, 72], [48, 55, 60, 64, 71], [43, 55, 59, 62, 69], [45, 57, 60, 64, 67], [38, 57, 62, 65, 69], [40, 56, 59, 64, 71], [45, 57, 60, 64, 69]];
    while (this.next < x.currentTime + .4) {
      const s = this.step % 16, bar = Math.floor(this.step / 16) % ch.length, c = ch[bar], t = this.next;
      if (s === 0) for (const [i, m] of c.entries()) for (const det of [-5, 5]) { const o = this.note(hz(m), t, 6.2, i ? .018 : .045, i ? 'sawtooth' : 'triangle', this.pad(), 1.5); o.detune.value = det; }
      if ([0, 3, 6, 8, 11, 14].includes(s) && Math.random() < .62) { const m = c[1 + (Math.random() * 4 | 0)] + (Math.random() < .55 ? 24 : 12); this.note(hz(m), t, 1.7, .055, 'sine'); this.note(hz(m) * 3.01, t, .35, .011, 'sine'); }
      this.next += .27; this.step++;
    }
  }
  pad() { if (!this._pad) { this._pad = this.ctx.createBiquadFilter(); this._pad.type = 'lowpass'; this._pad.frequency.value = 520; this._pad.connect(this.mus); } return this._pad; }
  drive({ speed, slip, air, brake, car, live }) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = Math.min(1, speed / 30), set = (p, v) => p.setTargetAtTime(v, t, .09);
    set(this.wind.g.gain, .03 + k * k * .34 + (air ? .07 : 0)); set(this.wind.b.frequency, 260 + k * 700 + Math.sin(t * .7) * 70);
    const on = live && !air ? 1 : 0; set(this.hiss.g.gain, on * (k * .055 + Math.min(1, slip) * .16 + (brake ? .12 * Math.min(1, speed / 6) : 0))); set(this.hiss.b.frequency, 1900 + k * 1500 - slip * 700);
    set(this.rumble.g.gain, on * k * .4); set(this.car.g.gain, car * .6);
  }
  burst(f, dur, vol, type = 'lowpass') { if (!this.ctx) return; const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur); }
  play(name, p = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, N = (f, d, v, ty, at = 0) => this.note(f, t + at, d, v, ty, this.out);
    if (name === 'pick') N(660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][p % 8] / 12), .3, .11, 'sine');
    if (name === 'tea') [523, 659, 784, 1047].forEach((f, i) => N(f, .7, .1, 'triangle', i * .08));
    if (name === 'near') { this.burst(900, .28, .22, 'bandpass'); N(988, .18, .05, 'sine'); }
    if (name === 'jump') this.burst(700, .16, .22); if (name === 'land') { this.burst(230, .3, .8); this.burst(2200, .22, .15, 'bandpass'); }
    if (name === 'puff') { this.burst(900, .4, .6); N(330, .15, .1, 'square'); }
    if (name === 'scrape') this.burst(1500, .3, .35, 'bandpass');
    if (name === 'crash') { this.burst(170, .9, 1.4); this.burst(1200, .5, .5); [196, 185, 155].forEach((f, i) => N(f, .9, .1, 'triangle', .25 + i * .22)); }
    if (name === 'horn') { N(415, .5, .06, 'sawtooth'); N(330, .5, .06, 'sawtooth'); }
    if (name === 'freeze') [784, 659, 523, 392, 330].forEach((f, i) => N(f, 1.4, .08, 'sine', i * .2));
  }
}
