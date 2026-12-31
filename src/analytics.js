// Two things, as on the portfolio: Microsoft Clarity, and one Telegram message per visit
// (netlify/functions/visit-notify.mjs). Clarity stays cookieless until the visitor says OK and stops
// if they say no. Nothing is sent from localhost.
import Clarity from '@microsoft/clarity';

const CLARITY_PROJECT_ID = '101fmgr731f';
const CONSENT_KEY = 'sanki.consent', VISIT_KEY = 'sanki.visit';
const EVERY = 60000, IDLE_AFTER = 60000;
const local = /^(localhost|127\.0\.0\.1|\[::1\]|)$|\.localhost$/.test(location.hostname);

const read = (store, key) => { try { return window[store].getItem(key); } catch { return null; } };
const write = (store, key, v) => { try { window[store].setItem(key, v); } catch { /* storage can be blocked */ } };
export const makeId = () => { try { return crypto.randomUUID(); } catch { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`; } };

/* ---------- Clarity ---------- */
let started = false;
const clarity = (f) => { if (started) try { f(); } catch { /* blocked by the browser */ } };
const applyConsent = (on) => clarity(() => Clarity.consentV2({ ad_Storage: 'denied', analytics_Storage: on ? 'granted' : 'denied' }));
function startClarity() {
  if (local || started) return;
  try { Clarity.init(CLARITY_PROJECT_ID); started = true; } catch { /* blocked */ }
}
export const getConsent = () => read('localStorage', CONSENT_KEY);
export function setConsent(choice) {
  const was = getConsent(); write('localStorage', CONSENT_KEY, choice);
  if (choice === 'granted') { startClarity(); applyConsent(true); }
  else if (started) { applyConsent(false); if (was !== 'denied') setTimeout(() => location.reload(), 150); } // the only way to unload the recorder
}
export function event(name) { clarity(() => Clarity.event(name)); }

/* ---------- the visit ---------- */
const framed = () => { try { return window.top !== window.self; } catch { return true; } };
function source() {
  const q = new URLSearchParams(location.search), tagged = q.get('utm_source') || q.get('ref'); if (tagged) return tagged;
  try { const ref = new URL(document.referrer); if (ref.host !== location.host) return ref.host.replace(/^www\./, ''); } catch { /* no referrer */ }
  try { const a = location.ancestorOrigins; if (a?.length) return new URL(a[a.length - 1]).host.replace(/^www\./, ''); } catch { /* not supported */ }
  return framed() ? 'another site (embedded)' : '';
}
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
let visit = null, view = null, run = null, poll = null, since = 0, lastActive = 0, changed = false, timer = 0;

function send() {
  write('sessionStorage', VISIT_KEY, JSON.stringify({ id: visit.id, source: visit.source }));
  const body = JSON.stringify({ ...visit, view: { ...view, lang: document.documentElement.lang }, touch: navigator.maxTouchPoints > 1, framed: framed(), optedOut: getConsent() === 'denied', webdriver: navigator.webdriver === true, tz: tz() });
  let queued = false; try { queued = navigator.sendBeacon?.('/api/visit', new Blob([body], { type: 'text/plain' })); } catch { /* fall through */ }
  if (!queued) fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => {});
}
// Only time with the tab in front counts, and at most a minute after the last input
function settle() {
  const now = Math.min(performance.now(), lastActive + IDLE_AFTER);
  if (since && now > since) { view.ms = Math.round(view.ms + now - since); changed = true; }
  if (run && poll) { const p = poll(); if (p.m > run.m) changed = true; run.m = Math.max(run.m, p.m); run.f = Math.max(run.f, p.f); run.ms = Math.max(run.ms, p.ms); }
  since = document.visibilityState === 'visible' && performance.now() - lastActive < IDLE_AFTER ? performance.now() : 0;
}
function flush() { if (!visit) return; settle(); if (changed) { changed = false; send(); } }
function wake() {
  const idle = performance.now() - lastActive >= IDLE_AFTER; if (idle) settle(); lastActive = performance.now(); if (!since) settle();
  timer ||= setInterval(() => { flush(); if (performance.now() - lastActive >= IDLE_AFTER) { clearInterval(timer); timer = 0; } }, EVERY);
}
/** A run has begun. `progress` reports {m, f, ms} whenever an update is about to go out. */
export function runStart(kind, progress) { event(`start_${kind}`); if (!view) return; runEnd('quit'); run = { k: kind, m: 0, f: 0, ms: 0, why: '' }; poll = progress; view.runs.push(run); changed = true; }
export function runEnd(why) { if (!run) return; settle(); run.why = why; run = poll = null; changed = true; event(`end_${why}`); flush(); }
export function scoreSaved(name, rank) { event('score_saved'); if (!view) return; view.saved = { name, rank, n: (view.saved?.n ?? 0) + 1 }; changed = true; flush(); }

export function initAnalytics() {
  if (getConsent() !== 'denied') { startClarity(); applyConsent(getConsent() === 'granted'); }
  if (local) return;
  try {
    visit = JSON.parse(read('sessionStorage', VISIT_KEY)) || { id: makeId(), source: source() };
    view = { vid: makeId(), path: location.pathname, query: location.search, at: Date.now(), ms: 0, runs: [], saved: null };
    lastActive = performance.now(); send();
    for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) document.addEventListener(e, wake, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { flush(); clearInterval(timer); timer = 0; } else wake(); });
    addEventListener('pagehide', flush); wake();
  } catch { /* analytics must never stop the game */ }
}
