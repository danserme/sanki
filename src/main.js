import '@fontsource/marck-script/cyrillic-400.css'; import '@fontsource/marck-script/latin-400.css';
import '@fontsource/poppins/latin-400.css'; import '@fontsource/poppins/latin-500.css'; import '@fontsource/poppins/latin-600.css';
import '@fontsource/montserrat/cyrillic-400.css'; import '@fontsource/montserrat/cyrillic-500.css'; import '@fontsource/montserrat/cyrillic-600.css';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Path, clamp, lerp, smooth } from './path.js';
import { World } from './world.js';
import { Rider } from './rider.js';
import { Sound } from './audio.js';
import { GRADE, Spray, makeSky, makeSnowfall } from './fx.js';
import { buildSigns, halo, uTime } from './materials.js';
import { buildTrees } from './models.js';
import { lang, setLang, t } from './i18n.js';
import { nameText } from '../shared/names.js';
import { getConsent, initAnalytics, runEnd, runStart, scoreSaved, setConsent } from './analytics.js';
import { beginRun, fetchBoard, getName, renderBoard, reroll, submit } from './board.js';

const $ = (id) => document.getElementById(id), body = document.body;
const store = { get best() { return +localStorage.getItem('sanki.best') || 0; }, set best(v) { localStorage.setItem('sanki.best', v); } };
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x141f3c, .0052);
const camera = new THREE.PerspectiveCamera(62, 1, .12, 1200);
scene.add(new THREE.HemisphereLight(0x4a74c8, 0x1c2742, .8));
const moon = new THREE.DirectionalLight(0x7fa8f5, .5); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -.0012; moon.shadow.normalBias = .04;
Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 40, bottom: -14, near: 1, far: 120 }); scene.add(moon, moon.target);
const beamLight = new THREE.SpotLight(0xffc88a, 150, 46, .42, .85, 1.55); scene.add(beamLight, beamLight.target);
const sky = makeSky(); scene.add(sky);
const flakes = makeSnowfall(coarse ? 2200 : 4200); scene.add(flakes);
const spray = new Spray(scene), rider = new Rider(scene), sound = new Sound();

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .7, .82); composer.addPass(bloom);
composer.addPass(new OutputPass()); const grade = new ShaderPass(GRADE); composer.addPass(grade);

let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  bloom.setSize(w * ratio / 2, h * ratio / 2); camera.aspect = w / h; camera.updateProjectionMatrix(); grade.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize);

/* ---------- state ---------- */
let path, world, mode = 'menu', kind = 'endless', view = 0, time = 0;
const S = {}; // the sled
const input = { l: 0, r: 0, u: 0, d: 0, touch: 0, lift: 0, jump: 0 };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), vel = new THREE.Vector3(), prevPos = new THREE.Vector3();
let camInit = false, shake = 0;

function newRun(k, playing) {
  kind = k; if (world) world.dispose();
  path = new Path((Math.random() * 0xffffffff) >>> 0); world = new World(scene, path, { pickups: playing && k === 'endless', obstacles: !playing || k === 'endless', ramps: playing }); // Just ride is an empty road; the menu keeps its parked cars, without pickups or ramps
 
  Object.assign(S, { s: playing ? 0 : 20, d: 0, y: null, vy: 0, v: playing ? 4 : 9, head: 0, dir: 0, steer: 0, slip: 0, air: false, airT: 0, warmth: 100, fruit: 0, near: 0, streak: 0, streakT: 0, inv: 0, zone: -1, over: 0, coldSaid: false, gPrev: null });
  world.update(S.s, 0, 0, playing); rider.reset(); rider.clearTrack(); camInit = false; place(); prevPos.copy(rider.root.position);
}
/** The controls, for the first seconds of a ride. */
let keysT; function showKeys() { const e = $('keys'); e.classList.add('show'); clearTimeout(keysT); keysT = setTimeout(() => e.classList.remove('show'), 7000); }
function start(k) {
  sound.start(); newRun(k, true); mode = 'run'; showKeys(); if (k === 'endless') beginRun();
  { const run = S.run = { t: performance.now() }; runStart(k, () => ({ m: Math.floor(S.s), f: S.fruit, ms: performance.now() - run.t })); } body.className = (k === 'stroll' ? 'stroll' : '') + (sound.muted ? ' muted' : ''); $('panel').hidden = true;
  $('best').textContent = store.best ? `${t('best')} ${store.best} ${t('m')}` : ''; document.activeElement?.blur();
}
function toMenu() { runEnd('quit'); sound.suspend(false); newRun('stroll', false); mode = 'menu'; body.className = 'menu' + (sound.muted ? ' muted' : ''); $('panel').hidden = true; }
function panel(title, text, stats, go) {
  $('pTitle').textContent = title; $('pText').textContent = text; $('pGo').firstElementChild.textContent = go;
  $('pStats').replaceChildren(...stats.map(([v, l]) => { const e = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = l; b.textContent = v; e.append(a, b); return e; }));
  $('save').hidden = $('pEnd').hidden = true; $('saveMsg').textContent = '';
  $('panel').hidden = false; $('panel').focus({ preventScroll: true }); // Enter resumes or restarts from anywhere
}
function pause(on = mode === 'run') {
  if (on && mode === 'run') { mode = 'paused'; sound.suspend(true); panel(t('paused'), $('keys').textContent, score(Math.floor(S.s)), t('resume')); $('pEnd').hidden = kind !== 'endless' || S.s < 1; }
  else if (!on && mode === 'paused') { mode = 'run'; sound.suspend(false); $('panel').hidden = true; document.activeElement?.blur(); last = performance.now(); }
}
const score = (m) => kind === 'stroll' ? [[m, t('distance')]] : [[m, t('distance')], [S.fruit, t('fruit')], [S.near, t('close')]];
/** Stop by choice, from the pause screen: the score counts like any other. */
function endRide() { if (mode !== 'paused') return; sound.suspend(false); last = performance.now(); finish('quit'); }
function finish(why) {
  const m = Math.floor(S.s), rec = m > store.best; if (rec) store.best = m; mode = 'over'; body.classList.add('over');
  panel(t({ cold: 'frozen', quit: 'done' }[why] ?? 'crash'), rec ? t('newBest') : t('why')[why] ?? '', score(m), t('again'));
  if (m > 0) offerSave(m, S.fruit); runEnd(why);
}
/* ---------- name, score, leaderboard ---------- */
const PIPS = { 1: [[12, 12]], 2: [[8, 8], [16, 16]], 3: [[8, 8], [12, 12], [16, 16]], 4: [[8, 8], [16, 8], [8, 16], [16, 16]], 5: [[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]], 6: [[8, 7.5], [16, 7.5], [8, 12], [16, 12], [8, 16.5], [16, 16.5]] };
let face = 5, rolling = 0, pending = null;
const drawDie = (n) => { face = n; $('pips').innerHTML = PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.35"/>`).join(''); };
const showName = (n = getName()) => { $('nick').textContent = nameText(n, lang); };
function roll() {
  clearInterval(rolling); let k = calm ? 1 : 8; $('bDice').classList.remove('roll'); void $('bDice').offsetWidth; $('bDice').classList.add('roll');
  rolling = setInterval(() => { drawDie(1 + (face + (Math.random() * 5 | 0)) % 6); showName(reroll()); if (--k <= 0) clearInterval(rolling); }, 55);
}
function offerSave(m, fruit) { pending = { m, fruit }; $('save').hidden = false; $('bSave').disabled = $('bDice').disabled = false; showName(); }
async function saveScore() {
  if (!pending) return; const p = pending; pending = null; clearInterval(rolling); $('bSave').disabled = $('bDice').disabled = true; $('saveMsg').textContent = t('saving');
  const mine = () => mode === 'over' && $('save').hidden === false && !pending; // still on the same end screen?
  try {
    const b = await submit(p.m, p.fruit); scoreSaved(getName(), b.me?.rank ?? 0); if (!mine()) return;
    $('save').hidden = true; const best = b.me && b.me.m > p.m; $('saveMsg').textContent = b.me ? t(best ? 'keptBest' : 'saved').replace('{n}', b.me.rank).replace('{m}', b.me.m) : ''; openBoard(b);
  } catch (e) {
    if (!mine()) return; const gone = e.message === 'offline'; $('saveMsg').textContent = t(gone ? 'offline' : 'saveFail'); if (!gone) offerSave(p.m, p.fruit);
  }
}
let shown = 0, opener = null;
async function openBoard(data) {
  const id = ++shown; opener = document.activeElement; $('board').hidden = false; $('bList').replaceChildren(); $('bMsg').textContent = t('loading'); $('bBack').focus({ preventScroll: true });
  try { const b = data ?? await fetchBoard(); if (id !== shown) return; renderBoard($('bList'), b, lang, t('m')); $('bMsg').textContent = b.top.length ? (data ? $('saveMsg').textContent : '') : t('empty'); $('bList').querySelector('.me')?.scrollIntoView({ block: 'nearest' }); }
  catch { if (id === shown) $('bMsg').textContent = t('offline'); }
}
function closeBoard() { shown++; $('board').hidden = true; (mode === 'over' ? $('pGo') : opener?.isConnected ? opener : $('bRun')).focus({ preventScroll: true }); }
function askConsent() {
  if (getConsent()) return; const box = document.createElement('aside'), row = document.createElement('div'), root = document.documentElement; box.className = 'consent'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Cookies');
  const fit = new ResizeObserver(() => { if (box.offsetHeight) root.style.setProperty('--bar', `${box.offsetHeight}px`); });
  const done = (v) => { fit.disconnect(); box.remove(); root.classList.remove('asking'); root.style.removeProperty('--bar'); setConsent(v); };
  const p = document.createElement('p'), btn = (k, v) => { const b = document.createElement('button'); b.dataset.t = k; b.textContent = t(k); b.onclick = () => done(v); return b; };
  p.dataset.t = 'consent'; p.textContent = t('consent'); row.append(btn('no', 'denied'), btn('yes', 'granted')); box.append(p, row); root.classList.add('asking'); body.append(box); fit.observe(box);
}
let toastT; function toast(x) { const e = $('toast'); e.textContent = x; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function announce(x) { const e = $('place'); e.textContent = x; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 2300); }

/* ---------- controls ---------- */
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!$('board').hidden) { if (e.code === 'Escape') closeBoard(); else if (e.code === 'Tab') { e.preventDefault(); $('bBack').focus(); } return; }
  if (KEY[e.code]) { input[KEY[e.code]] = 1; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Space' && mode === 'run') { input.jump = .14; e.preventDefault(); }
  if (e.code === 'KeyC' && mode === 'run') view ^= 1;
  if (e.code === 'KeyM') mute();
  if (e.code === 'Escape' || e.code === 'KeyP') pause(mode === 'run');
  if ((e.code === 'Enter' || e.code === 'KeyR') && !(e.target.closest?.('button, a') && e.code === 'Enter')) { if (mode === 'menu') start('endless'); else if (mode === 'over') start(kind); else if (mode === 'paused') pause(false); }
});
addEventListener('keyup', (e) => { if (KEY[e.code]) input[KEY[e.code]] = 0; });
addEventListener('blur', () => { input.l = input.r = input.u = input.d = 0; pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
const cv = $('view'); let tp = null;
cv.addEventListener('pointerdown', (e) => { if (mode !== 'run') return; if (tp) { input.jump = .14; return; } tp = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => { if (!tp || e.pointerId !== tp.id) return; const dx = e.clientX - tp.x; tp.far = Math.max(tp.far, Math.hypot(dx, e.clientY - tp.y));
  // gentle near the middle; the hardest turn takes about a third of a phone's width and stays softer than the keyboard's
  const x = clamp(dx / Math.min(170, innerWidth * .36), -1, 1); input.touch = Math.sign(x) * Math.abs(x) ** 1.4 * .8;
  // up tucks, down brakes. It takes a clear move to start, less to hold; the origin trails a long drag so easing back lets go at once
  tp.y = clamp(tp.y, e.clientY - 64, e.clientY + 64); const dy = tp.y - e.clientY, hold = input.lift * dy > 0;
  input.lift = Math.abs(dy) > (hold ? 22 : 38) ? Math.sign(dy) : 0; });
const up = (e) => { if (!tp || e.pointerId !== tp.id) return; if (tp.far < 12 && performance.now() - tp.t < 260) input.jump = .14; tp = null; input.touch = input.lift = 0; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function mute() { body.classList.toggle('muted', sound.toggle()); }
$('bMute').onclick = (e) => { mute(); e.currentTarget.blur(); }; $('bCam').onclick = (e) => { view ^= 1; e.currentTarget.blur(); }; $('bPause').onclick = () => pause();
$('bRun').onclick = () => start('endless'); $('bStroll').onclick = () => start('stroll');
$('pGo').onclick = () => (mode === 'paused' ? pause(false) : start(kind)); $('pMenu').onclick = toMenu; $('pEnd').onclick = endRide;
$('bBoard').onclick = () => openBoard(); $('bBack').onclick = closeBoard; $('bDice').onclick = roll; $('save').onsubmit = (e) => { e.preventDefault(); saveScore(); };
function applyLang(l) { setLang(l); $('keys').textContent = t(coarse ? 'touch' : 'keys'); $('bLang').textContent = t('other'); }
$('bLang').onclick = () => applyLang(lang === 'ru' ? 'en' : 'ru');

/* ---------- simulation ---------- */
const surface = (s, d) => path.ground(s, d) + world.rampHeight(s, d);
function step(dt) {
  const auto = mode === 'menu', dead = mode !== 'run' && !auto;
  let steer = 0, tuck = 0, brake = 0;
  if (auto) { steer = clamp((world.safeAt(S.s + 12) - S.d) * .22 - S.head * 1.6, -1, 1); }
  else if (!dead) { steer = clamp(input.r - input.l + input.touch, -1, 1); tuck = input.u || +(input.lift > 0); brake = input.d || +(input.lift < 0); }
  S.steer += (steer - S.steer) * (1 - Math.exp(-(steer ? 8 : 11) * dt)); S.tuck = tuck; S.brake = brake;

  const w = path.width(S.s), k = path.curvature(S.s), deep = smooth(-.3, 1.4, Math.abs(S.d) - w);
  if (dead) S.v *= Math.exp(-2.6 * dt);
  else if (auto) S.v += (10 - S.v) * (1 - Math.exp(-1.5 * dt)); // an even glide behind the menu
  else {
    // The hill gets quicker the further you go; snowbanks and brakes eat speed.
    const top = (kind === 'stroll' ? 15 : lerp(16.5, 28, 1 - Math.exp(-S.s / 2400))) * (tuck ? 1.2 : 1), g = 9.8 * path.slope(S.s) * (tuck ? 8 : 6.4);
    if (!S.air) { S.v += (g * (1 - (S.v / top) ** 2) * .62 - S.slip * 2.4 - deep * S.v * 1.1 - brake * 11 * Math.min(1, S.v / 4)) * dt; S.v = Math.max(S.v, deep > .5 ? 3 : brake ? 1.2 : 2.5); }
  }
  // Heading turns with the runners; actual travel lags behind it, which is the slide.
  const ds = S.v * Math.cos(S.dir) / Math.max(.5, 1 - k * S.d) * dt, rate = lerp(1.55, 1.0, clamp(S.v / 30, 0, 1)) * (S.air ? .35 : 1) * (brake ? 1.25 : 1);
  S.head += (S.steer * rate - S.head * (steer ? .75 : 2.1)) * dt - k * ds * .4; S.head = clamp(S.head, -.95, .95);
  const grip = S.air ? .3 : brake ? 2.6 : 4.3; S.dir += (S.head - S.dir) * (1 - Math.exp(-grip * dt)) - k * ds * .3; S.slip = S.air ? 0 : Math.abs(S.head - S.dir) * Math.min(1, S.v / 9);
  S.s += ds; S.d += S.v * Math.sin(S.dir) * dt;
  if (Math.abs(S.d) > w) { const sg = Math.sign(S.d); S.d -= sg * deep * 3.2 * dt; if (Math.abs(S.d) > w + 1.5) { S.d = sg * (w + 1.5); S.dir = -sg * .1; if (S.head * sg > 0) S.head *= Math.exp(-6 * dt); } }

  // Vertical: hops, ramps and landing
  const g = surface(S.s, S.d); S.y ??= g;
  input.jump = Math.max(0, input.jump - dt);
  if (!S.air) {
    const climb = S.gPrev === null || dt === 0 ? 0 : clamp((g - S.gPrev) / dt, -6, 6);
    if (input.jump && !dead) { S.vy = 4.5 + Math.max(0, climb * .7); S.air = true; S.airT = 0; input.jump = 0; S.y = g + .02; sound.play('jump'); }
    else if (S.y - g > .3 && S.vy > .4) { S.air = true; S.airT = 0; }
    else { S.y = g; S.vy = climb; }
  }
  if (S.air) {
    S.vy -= 10.5 * dt; S.y += S.vy * dt; S.airT += dt;
    if (S.y <= g) { S.air = false; S.y = g; if (S.airT > .5) { sound.play('land'); shake = Math.max(shake, .28); puff(24, 2.6, .3); } if (S.airT > .95 && mode === 'run') toast(`${S.airT.toFixed(1)} ${t('air')}`); S.vy = 0; }
  }
  S.gPrev = g; S.inv = Math.max(0, S.inv - dt);

  world.update(S.s, dt, time, mode === 'run' || auto);
  if (!dead && !auto) { collide(dt); if (mode !== 'run') return; pickups(); progress(dt); }
}
function puff(n, sp, size) { const p = rider.root.position; spray.emit(p.x, p.y + .08, p.z, vel.x * .55, .9, vel.z * .55, sp, size, n); }
function collide() {
  const test = (h, live) => {
    const ds = Math.abs(h.s - S.s) - h.hl - .75, dd = Math.abs(h.d - S.d) - h.hw - .3;
    if (ds < 0 && dd < 0 && S.y - path.ground(h.s, h.d) < h.h - .08 && !h.hit) {
      if (S.inv) return; h.hit = true;
      if (h.soft) { if (h.mesh) h.mesh.visible = false; S.v *= .72; S.streak = 0; sound.play('puff'); toast(t('puff')); shake = .3; puff(70, 5, .5); return; }
      if (dd > -.24 || S.v < 5) { S.v *= .6; const sg = Math.sign(S.d - h.d) || 1; S.d = h.d + sg * (h.hw + .42); S.dir = sg * .16; S.head = sg * .1; S.streak = 0; sound.play('scrape'); shake = .4; h.hit = false; h.passed = true; S.inv = .35; return; }
      crash(h.type, h);
    } else if (!h.passed && !h.soft && S.s > h.s + h.hl) {
      h.passed = true; if (S.s - h.s < h.hl + 3 && dd < .75 && S.v > 9 && !h.hit) { S.near++; S.streak = Math.min(9, S.streak + 1); S.streakT = 4; S.warmth = Math.min(100, S.warmth + 2); sound.play(live ? 'horn' : 'near'); toast(S.streak > 1 ? `${t('near')} ×${S.streak}` : t('near')); }
    }
  };
  for (const c of world.chunks.values()) if (c.s0 < S.s + 12 && c.s0 > S.s - 75) for (const h of c.hazards) { test(h); if (mode !== 'run') return; }
  for (const m of world.movers) if (m.type !== 'tram') { test(m, true); if (mode !== 'run') return; }
}
/* What a falling rider can land on or run into, in world space. */
const boxList = [], rp = {}, fallEnv = {
  road(p, R) { // nearest road point; R.s from the last call makes one correction enough
    R.s ??= S.s; const q = path.at(R.s, 0, rp); R.fx = Math.sin(q.th); R.fz = -Math.cos(q.th); R.s += (p.x - q.x) * R.fx + (p.z - q.z) * R.fz;
    path.at(R.s, 0, q); R.d = (q.z - p.z) * R.fx * -1 + (p.x - q.x) * -R.fz; R.y = q.y + surface(R.s, R.d); return R;
  },
  floor(p) { return this.road(p, this.tmp ??= { s: S.s }).y; },
  boxes() {
    boxList.length = 0; const add = (h) => {
      if (h.soft || Math.abs(h.s - S.s) > 22) return; const y = path.at(h.s, 0, rp).y + path.ground(h.s, h.d), car = h.type === 'car';
      boxList.push({ s: h.s, d: h.d, hl: h.hl, hw: h.hw, top: y + h.h * (car ? .62 : 1) }); if (car) boxList.push({ s: h.s, d: h.d, hl: h.hl * .5, hw: h.hw * .85, top: y + h.h });
    };
    for (const c of world.chunks.values()) if (Math.abs(c.s0 + 30 - S.s) < 70) c.hazards.forEach(add); world.movers.forEach(add); return boxList;
  },
  thump(p, v, snow, u) { if (snow) spray.emit(p.x, p.y, p.z, u.x * .35, .7 + v * .16, u.z * .35, 1.6 + v * .5, .3, Math.min(22, 5 + v * 3 | 0)); if (v > 3 && time - (S.thumpT ?? 0) > .16) { S.thumpT = time; sound.play('land'); shake = Math.max(shake, .22); } },
};
function crash(why, h) {
  mode = 'crash'; S.why = why; S.over = 0; S.streak = 0; const a = pt.th + S.dir; fallEnv.tmp = null;
  if (h.moving) h.v = 0; // the driver slams the brakes
  rider.crash(fallEnv, { speed: S.v, side: Math.sign(S.d - h.d) || 1, fwd: new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), top: h.h }); S.v = 0; sound.play('crash'); shake = 1; puff(60, 5, .45);
}
function pickups() {
  for (const c of world.chunks.values()) if (c.s0 < S.s + 5 && c.s0 > S.s - 65) for (const it of c.items) {
    if (it.taken || Math.abs(it.s - S.s) > 1.25 || Math.abs(it.d - S.d) > 1.15 || Math.abs(it.h - (S.y - path.ground(S.s, S.d)) - .5) > 1.35) continue;
    it.taken = true; it.mesh.visible = false;
    if (it.kind === 'tea') { S.warmth = Math.min(100, S.warmth + 46); S.coldSaid = false; sound.play('tea'); toast(t('tea')); } else { S.fruit++; S.warmth = Math.min(100, S.warmth + 1.2); S.chain = time - (S.chainT ?? 0) < 1 ? (S.chain ?? 0) + 1 : 0; S.chainT = time; sound.play('pick', S.chain); }
  }
}
function progress(dt) {
  if ((S.streakT -= dt) < 0) S.streak = 0;
  if (kind === 'endless') {
    S.warmth -= dt * lerp(1.75, 2.9, 1 - Math.exp(-S.s / 3500));
    if (S.warmth < 28 && !S.coldSaid) { S.coldSaid = true; toast(t('cold')); }
    if (S.warmth <= 0) { S.warmth = 0; mode = 'crash'; S.why = 'cold'; S.over = .4; sound.play('freeze'); }
  }
  const zi = path.zoneIndex(S.s); if (zi !== S.zone) { S.zone = zi; announce(t('zones')[path.zone(zi)]); }
}
const pt = {}, look = {};
const lie = { rise: 0, roll: 0 }; // how the sled sits on the snow; eased, so a ramp's lip doesn't snap it
function place(dt = 0) {
  path.at(S.s, S.d, pt); const y = S.y ?? surface(S.s, S.d);
  rider.root.position.set(pt.x, pt.y + y, pt.z); const sl = path.slope(S.s), rise = S.air ? clamp(S.vy * .05, -.25, .3) : clamp((surface(S.s + .5, S.d) - surface(S.s - .5, S.d)), -.35, .4), roll = S.air ? 0 : clamp(surface(S.s, S.d + .35) - surface(S.s, S.d - .35), -.5, .5) / .7;
  const e = dt ? 1 - Math.exp(-16 * dt) : 1; lie.rise += (rise - lie.rise) * e; lie.roll += (roll - lie.roll) * e;
  rider.root.rotation.set(-Math.atan(sl) + lie.rise, -(pt.th + S.head), lie.roll * .8, 'YXZ');
}

/* ---------- camera ---------- */
const tmp = new THREE.Vector3(), fallCam = new THREE.Vector3(), V1 = new THREE.Vector3(), fw = new THREE.Vector3();
function moveCamera(dt) {
  let p = rider.root.position; const menu = mode === 'menu', yaw = pt.th + S.dir * .55; fw.set(Math.sin(yaw), 0, -Math.cos(yaw));
  const portrait = camera.aspect < .8, fast = clamp(S.v / 30, 0, 1);
  if (menu) { // slow orbit, always with the street ahead in frame
    const a = pt.th + .55 + Math.sin(time * .07) * .28, sh = portrait ? 0 : -1.5; const ahead = portrait ? .9 : 3.2, far = portrait ? 5.6 : 5.4, bx = Math.sin(pt.th) * 1.7, bz = -Math.cos(pt.th) * 1.7; tmp.set(p.x - Math.sin(a) * far - bx, p.y + 1.75, p.z + Math.cos(a) * far - bz);
    if (!camInit) camPos.copy(tmp); camPos.addScaledVector(vel, dt).lerp(tmp, 1 - Math.exp(-6 * dt)); camLook.set(p.x + Math.sin(pt.th) * ahead + Math.cos(pt.th) * sh, p.y + (portrait ? .1 : 1.4), p.z - Math.cos(pt.th) * ahead + Math.sin(pt.th) * sh);
  } else if (view === 1 && mode === 'run') {
    camPos.set(p.x - fw.x * .5, p.y + 1.3, p.z - fw.z * .5); tmp.set(p.x + fw.x * 12, p.y - .95, p.z + fw.z * 12); camLook.copy(tmp);
  } else {
    const fall = rider.fall; if (fall) { p = fallCam.lerp(tmp.copy(p).lerp(fall.centre, .75), 1 - Math.exp(-7 * dt)); } else fallCam.copy(p);
    const back = (portrait ? 5.6 : fall ? 3.9 : 4.5) + fast * .9, q = path.at(S.s + 11, S.d * .82, look); tmp.set(p.x - fw.x * back, p.y + (fall ? 2.3 : 2.15 - fast * .15), p.z - fw.z * back);
    const gy = path.at(S.s - back, S.d).y + path.ground(S.s - back, S.d) + .7; tmp.y = Math.max(tmp.y, gy);
    if (!camInit) camPos.copy(tmp); else { // follow stiffly along the street, softly across it
      const kx = 1 - Math.exp(-11 * dt); camPos.addScaledVector(vel, dt * .92); camPos.lerp(tmp, kx);
    }
    const target = fw.set(q.x, q.y + 1.15 + (S.air ? S.y * .3 : 0), q.z); if (mode === 'crash' || mode === 'over') { if (fall) target.copy(fall.centre).setY(fall.centre.y + .35); else target.set(p.x, p.y + .5, p.z).lerp(V1.set(q.x, q.y + 1, q.z), .35); }
    if (!camInit) camLook.copy(target); camLook.addScaledVector(vel, dt * .92).lerp(target, 1 - Math.exp(-9 * dt));
  }
  camInit = true; rider.head.visible = rider.torso.visible = rider.scarf.visible = !(view === 1 && mode === 'run');
  camera.position.copy(camPos); shake *= Math.exp(-5 * dt);
  if (!calm) { const j = shake * .22 + (S.air || menu ? 0 : fast * fast * .011); camera.position.x += Math.sin(time * 71) * j; camera.position.y += Math.sin(time * 87 + 1) * j; }
  camera.up.set(0, 1, 0); camera.lookAt(camLook); if (!menu && !calm) camera.rotateZ(-S.steer * .035 * (.4 + fast));
  const fov = (menu ? 50 : 60 + fast * 15 + (S.tuck ? 4 : 0)) + (portrait ? 12 : 0); camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
}

/* ---------- frame ---------- */
const seen = {}; const put = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };
function simulate(dt) {
  if (mode === 'crash' && rider.fall && !calm) dt *= lerp(.4, 1, smooth(.08, .4, S.over)); // a beat of slow motion on impact
  time += dt; uTime.value = time;
  for (let left = dt; left > 1e-5;) { const h = Math.min(left, 1 / 90); step(h); left -= h; }
  place(dt); const p = rider.root.position; if (dt) vel.copy(p).sub(prevPos).divideScalar(dt); if (vel.lengthSq() > 4000) vel.set(0, 0, 0); prevPos.copy(p);
  if (mode === 'crash') { S.over += dt; if (S.over > (rider.fall ? 2.5 : 1.7)) { if (kind === 'stroll') { S.s += 6; S.d = world.safeAt(S.s); S.v = 4; S.dir = S.head = 0; S.y = null; S.gPrev = null; S.inv = 2.5; rider.reset(); mode = 'run'; } else finish(S.why); } }
  rider.update(dt, { steer: S.steer, tuck: S.tuck, brake: S.brake, air: S.air, speed: S.v, fruit: S.fruit }, time); rider.root.updateMatrixWorld(true); rider.updateScarf(dt, vel, time);
  rider.mark(p, rider.root.rotation.y, !S.air, () => p.y);
  if (!S.air && S.v > 4) { const a = S.slip * 9 + (S.brake ? 2 : 0) + S.v * .025 + smooth(-.5, 1, Math.abs(S.d) - path.width(S.s)) * 3; let n = Math.floor(a * dt * 60); if (Math.random() < a * dt * 60 - n) n++; const side = Math.sign(S.dir - S.head) || 1, cx = Math.cos(pt.th), cz = Math.sin(pt.th); if (n) spray.emit(p.x, p.y + .03, p.z, vel.x * .45 + cx * side * S.slip * 7, .6 + S.slip * 2.6, vel.z * .45 + cz * side * S.slip * 7, 1.3, .2, Math.min(n, 6)); }
  spray.update(dt); moveCamera(dt);
}
function draw() {
  const p = rider.root.position, c = camera.position;
  sky.position.copy(c); const far = sky.userData.far, th = path.heading(S.s) * .3; far.position.set(Math.sin(th) * 620 + 60, -38, -Math.cos(th) * 620); far.rotation.y = -th;
  flakes.material.uniforms.uCam.value.copy(c).addScaledVector(camera.getWorldDirection(tmp), 12);
  moon.target.position.copy(p); moon.position.set(p.x + 22, p.y + 46, p.z + 20);
  beamLight.intensity = 150 * (rider.fall ? Math.max(.12, 1 - S.over * 2.5) : 1);
  const a = pt.th + S.head; beamLight.position.set(p.x + Math.sin(a) * 1.1, p.y + .75, p.z - Math.cos(a) * 1.1); beamLight.target.position.set(p.x + Math.sin(a) * 14, p.y - 1.1, p.z - Math.cos(a) * 14);
  const us = innerHeight * ratio / (2 * Math.tan(camera.fov * Math.PI / 360)); halo.uniforms.uScale.value = flakes.material.uniforms.uScale.value = spray.mat.uniforms.uScale.value = sky.userData.dots.uniforms.uScale.value = us;
  const cold = kind === 'endless' && mode !== 'menu' ? smooth(38, 0, S.warmth) : 0; grade.uniforms.uCold.value = cold; grade.uniforms.uSpeed.value = clamp((S.v - 14) / 16, 0, 1);
  put('dist', Math.floor(S.s)); put('kmh', Math.round(S.v * 3.6)); put('fruit', S.fruit); $('warmFill').style.transform = `scaleX(${S.warmth / 100})`; $('warm').classList.toggle('low', S.warmth < 28);
  let car = 0; for (const m of world.movers) car = Math.max(car, 1 - Math.hypot(m.s - S.s, m.d - S.d) / 45); sound.drive({ speed: S.v, slip: S.slip, air: S.air, brake: S.brake, car: Math.max(0, car), live: mode === 'run' || mode === 'menu' });
  composer.render();
}
let last = performance.now(), slow = 0, avg = 16;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now;
  if (mode !== 'paused') { simulate(Math.min(raw / 1000, .05)); draw(); }
  // Drop resolution, not frame rate, on weaker machines.
  if (raw < 400) { avg += (raw - avg) * Math.min(.3, raw / 400); slow = avg > 20 ? slow + raw : 0; } // slow: ms spent below 50 fps
  if (slow > 1100 && ratio > .8) { ratio = Math.max(.8, ratio * (avg > 32 ? .68 : .82)); slow = 0; avg = 16; resize(); }
}
async function boot() {
  applyLang(lang); drawDie(5); initAnalytics(); askConsent(); body.classList.toggle('muted', sound.muted);
  await Promise.all(['68px "Marck Script"', '600 48px Montserrat'].flatMap((f) => [document.fonts.load(f, 'Санки'), document.fonts.load(f, 'Sanki')])).catch(() => {});
  buildSigns(); buildTrees(); resize(); newRun('stroll', false); last = performance.now(); requestAnimationFrame(frame);
}
boot();
if (import.meta.env.DEV) window.__sanki = { S, input, get world() { return world; }, get path() { return path; }, get mode() { return mode; }, get avg() { return avg; }, get ratio() { return ratio; }, finish, info: renderer.info, camera, composer, rider, start, simulate, draw };
