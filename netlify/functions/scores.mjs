// Leaderboard.
//   POST /api/run     → {"token"}: a signed start time, fetched when a run begins
//   POST /api/scores  ← {"token","player","name":[i,j],"m","fruit"}: saves a finished run, returns the board
//   GET  /api/scores  → the board; an "x-player" header marks that player's own row
// The board is one JSON blob, written with compare-and-swap so simultaneous saves can't lose each other.
// Players are random ids made in the browser. Only a hash is stored, and it is never sent out.
// The game runs in the browser, so scores can't be made cheat-proof; the signed start time rules out
// distances nobody could have covered in the time that passed.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { validName } from '../../shared/names.js';

const KEEP = 500, SHOW = 20;
const TOP_SPEED = 37; // m/s: a little above the fastest the sled can go (src/main.js)
const TOKEN_LIFE = 6 * 60 * 60 * 1000;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const hash = (player) => createHash('sha256').update(`sanki:${player}`).digest('hex').slice(0, 24);
const validPlayer = (p) => typeof p === 'string' && /^[\w-]{16,64}$/.test(p);

// Signing key: created once and kept in Blobs, so there is nothing to configure
let key;
async function signingKey(store) {
  if (key) return key;
  const fresh = randomBytes(32).toString('hex');
  const made = await store.set('signing-key', fresh, { onlyIfNew: true });
  return (key = made.modified ? fresh : await store.get('signing-key'));
}
const sign = (text, k) => createHmac('sha256', k).update(text).digest('base64url');
function startedAt(token, k) {
  const [at, nonce, mac] = String(token || '').split('.');
  if (!at || !nonce || !mac) return 0;
  const want = Buffer.from(sign(`${at}.${nonce}`, k)), got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got) ? Number(at) : 0;
}

function view(entries, me) {
  const row = (e, i) => ({ rank: i + 1, name: e.n, m: e.m, fruit: e.f, me: e.p === me });
  const mine = me ? entries.findIndex((e) => e.p === me) : -1;
  return { top: entries.slice(0, SHOW).map(row), me: mine < 0 ? null : row(entries[mine], mine), total: entries.length };
}

export default async (req, context) => {
  // Test deploys get their own board
  const store = getStore({ name: context?.deploy?.context === 'production' ? 'leaderboard' : 'leaderboard-test', consistency: 'strong' });
  const path = new URL(req.url).pathname;

  if (path === '/api/run') {
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const text = `${Date.now()}.${randomBytes(6).toString('hex')}`;
    return json({ token: `${text}.${sign(text, await signingKey(store))}` });
  }

  if (req.method === 'GET') {
    const player = req.headers.get('x-player');
    const board = await store.get('board', { type: 'json' });
    return json(view(board?.entries ?? [], validPlayer(player) ? hash(player) : null));
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  let body;
  try { body = JSON.parse(await req.text()); } catch { return json({ error: 'bad request' }, 400); }
  const { token, player, name, m, fruit } = body ?? {};
  if (!validPlayer(player) || !validName(name) || !Number.isInteger(m) || m < 1 || !Number.isInteger(fruit) || fruit < 0) return json({ error: 'bad request' }, 400);
  const start = startedAt(token, await signingKey(store)), now = Date.now(), ran = now - start;
  if (!start || ran < 0 || ran > TOKEN_LIFE) return json({ error: 'expired' }, 403);
  if (m > (ran / 1000) * TOP_SPEED + 40 || fruit > m / 2 + 10) return json({ error: 'implausible' }, 422);

  const p = hash(player);
  for (let attempt = 0; attempt < 8; attempt++) {
    const saved = await store.getWithMetadata('board', { type: 'json' });
    const entries = saved?.data?.entries ?? [], old = entries.find((e) => e.p === p);
    // One row per player: their best run, under the name they picked last
    const mine = old && old.m >= m ? { ...old, n: name } : { p, n: name, m, f: fruit, at: now };
    const next = [...entries.filter((e) => e.p !== p), mine].sort((a, b) => b.m - a.m || a.at - b.at).slice(0, KEEP);
    const res = await store.setJSON('board', { entries: next }, saved?.etag ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
    if (res.modified) return json(view(next, p));
    await new Promise((r) => setTimeout(r, 25 + Math.random() * 120));
  }
  return json({ error: 'busy' }, 503);
};

export const config = { path: ['/api/scores', '/api/run'], rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
