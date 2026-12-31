// Leaderboard client: a dice-rolled display name, saving a run, and the list.
import { nameText, rollName, validName } from '../shared/names.js';
import { makeId } from './analytics.js';

const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode: lasts for this visit */ } };
let name = (() => { try { const n = JSON.parse(load('sanki.name')); return validName(n) ? n : null; } catch { return null; } })();
let player = load('sanki.player'); let token = null;

export const getName = () => name ?? reroll();
export function reroll() { let n; do n = rollName(); while (name && (n[0] === name[0] || n[1] === name[1])); name = n; save('sanki.name', JSON.stringify(n)); return n; }

const call = async (path, opt = {}) => {
  const res = await fetch(path, { ...opt, signal: AbortSignal.timeout(9000) }), type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('json')) throw new Error(String(res.status)); return res.json();
};
/** Ask for a signed start time. Scores are checked against it. */
export function beginRun() { const p = token = call('/api/run', { method: 'POST' }).then((r) => r.token).catch(() => null); return p; }
export async function submit(m, fruit) {
  const t = await token; if (!t) throw new Error('offline');
  if (!player) { player = makeId(); save('sanki.player', player); }
  return call('/api/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, player, name: getName(), m, fruit }) });
}
export const fetchBoard = () => call('/api/scores', player ? { headers: { 'x-player': player } } : {});

export function renderBoard(list, board, lang, unit) {
  const fmt = new Intl.NumberFormat(lang), row = (r) => {
    const li = document.createElement('li'), add = (c, x) => { const e = document.createElement('span'); e.className = c; e.textContent = x; li.append(e); };
    if (r.me) { li.className = 'me'; li.setAttribute('aria-current', 'true'); } add('rank', r.rank); add('who', nameText(r.name, lang)); add('score', `${fmt.format(r.m)} ${unit}`); return li;
  };
  const rows = board.top.map(row); if (board.me && board.me.rank > board.top.length) { const li = row(board.me); li.classList.add('apart'); rows.push(li); }
  list.replaceChildren(...rows);
}
