// Telegram ping when someone opens the game: where they are, what they're on, where they came from, and
// every run they took, in order. Ported from the portfolio's visit-notify.
//
// The page (src/analytics.js) POSTs {"id","source","touch","framed","optedOut","webdriver","tz","view"} when a
// page opens, after every run, about once a minute while the visitor is active and when the tab is hidden.
// "view" is one page view with its own id and running totals:
//   {"vid","path","query","lang","at","ms","runs":[{"k":"endless"|"stroll","m","f","ms","why"}],"saved":{"name":[i,j],"rank"}}
// The server keeps every view of the session in Netlify Blobs and merges updates into it, taking the larger of
// each total, so stale tabs and beacons that arrive out of order never wipe out newer data. Writes are
// compare-and-swap, so only one request sends the first message; the others edit it.
//
// Location comes from Netlify's IP geolocation. The IP itself is never stored or forwarded.
// Set in Netlify → Site configuration → Environment variables (same bot as the portfolio works fine):
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
import { getStore } from '@netlify/blobs';
import { nameText, validName } from '../../shared/names.js';

// only used to label the message; "bot" has to end a word so phones like Cubot don't count
const BOT_UA = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|embedly|phantomjs|selenium|puppeteer|playwright|curl\/|wget\/|python-|axios\//i;
const NOT_BOT_UA = /cubot/i;
const MAX_VIEWS = 60;
const MAX_ACTIONS_SHOWN = 150;
const MAX_RUNS = 200;
// a gap this long between updates counts as leaving and coming back
const AWAY_AFTER = 30 * 60 * 1000;
// how long a first sendMessage may be in flight before another request takes over
const SEND_LEASE = 20 * 1000;
const TELEGRAM_LIMIT = 4000;
const OPTED_OUT = "🙈 Opted out of Clarity";

const flag = (code) =>
  code && /^[A-Z]{2}$/.test(code)
    ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)))
    : "🌍";

const clip = (value, max) => String(value || "").slice(0, max);

// first match wins, so in-app browsers and Chrome look-alikes come before Chrome and Safari
const BROWSERS = [
  [/LinkedInApp/, "LinkedIn app"],
  [/Instagram/, "Instagram app"],
  [/FBAN|FBAV/, "Facebook app"],
  [/Telegram/, "Telegram app"],
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/YaBrowser/, "Yandex"],
  [/Firefox\/|FxiOS/, "Firefox"],
  [/Chrome\/|CriOS/, "Chrome"],
  [/Safari\//, "Safari"],
];

const OSES = [
  [/iPhone/, "iOS"],
  [/iPad/, "iPadOS"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];

const pick = (table, ua, fallback) => (table.find(([re]) => re.test(ua)) || [, fallback])[1];

const describeDevice = (ua, touch) => {
  const browser = pick(BROWSERS, ua, "Unknown browser");
  let os = pick(OSES, ua, "Unknown OS");
  // iPadOS asks for the desktop site and says it's a Mac; touch gives it away
  if (os === "macOS" && touch) os = "iPadOS";
  const kind =
    os === "iPadOS" || /Tablet/i.test(ua) || (os === "Android" && !/Mobile/.test(ua))
      ? "Tablet"
      : /Mobi|iPhone/.test(ua)
        ? "Phone"
        : "Desktop";
  return `${kind === "Desktop" ? "💻" : "📱"} ${kind} · ${os} · ${browser}`;
};

const SOURCES = [
  [/linkedin|lnkd\.in/i, "LinkedIn"],
  [/google\./i, "Google"],
  [/bing\./i, "Bing"],
  [/duckduckgo/i, "DuckDuckGo"],
  [/yandex/i, "Yandex"],
  [/instagram/i, "Instagram"],
  [/facebook|fb\.com/i, "Facebook"],
  [/(^|\.)t\.co$|twitter|x\.com/i, "X / Twitter"],
  [/t\.me|telegram/i, "Telegram"],
  [/behance/i, "Behance"],
  [/dribbble/i, "Dribbble"],
  [/github/i, "GitHub"],
  [/read\.cv/i, "Read.cv"],
  [/wallofportfolios/i, "Wall of Portfolios"],
  [/mail|outlook/i, "Email"],
];

const describeSource = (source) => {
  const raw = clip(source, 100).trim();
  if (!raw) return "Direct / unknown";
  const named = pick(SOURCES, raw, null);
  return named && named.toLowerCase() !== raw.toLowerCase() ? `${named} (${raw})` : raw;
};

const MAX_MS = 24 * 60 * 60 * 1000;

const count = (value, max) => Math.min(Math.max(Math.round(Number(value)) || 0, 0), max);

const formatTime = (ms) => {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ENDS = { car: 'hit a Zhiguli', plow: 'hit a snowplough', block: 'hit a concrete block', barrier: 'hit roadworks', dumpster: 'hit a bin', cold: 'froze', quit: 'stopped' };
const MAX_M = 10000000;

// one page view from the page, cleaned up; null if it's unusable
const cleanView = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const vid = String(raw.vid || '');
  const path = clip(raw.path, 120);
  if (!/^[\w-]{4,64}$/.test(vid) || !path) return null;
  const at = Number(raw.at);
  return {
    vid,
    path,
    query: clip(raw.query, 200).replace(/^\?/, '').trim(),
    lang: raw.lang === 'ru' ? 'ru' : 'en',
    at: Number.isFinite(at) && at > 0 ? at : Date.now(),
    ms: count(raw.ms, MAX_MS),
    runs: (Array.isArray(raw.runs) ? raw.runs : []).slice(0, MAX_RUNS).map((run) => ({
      k: run && run.k === 'stroll' ? 'stroll' : 'endless',
      m: count(run && run.m, MAX_M),
      f: count(run && run.f, MAX_M),
      ms: count(run && run.ms, MAX_MS),
      why: run && Object.hasOwn(ENDS, run.why) ? run.why : '',
    })),
    saved: raw.saved && validName(raw.saved.name) ? { name: raw.saved.name, rank: count(raw.saved.rank, 100000), n: count(raw.saved.n, 10000) } : null,
  };
};

// every total only ever grows within a view, so the larger number is always the more recent one
const mergeView = (old, next) => {
  if (!old) return next;
  const runs = [];
  for (let i = 0; i < Math.max(old.runs.length, next.runs.length); i++) {
    const a = old.runs[i], b = next.runs[i];
    runs.push(!a ? b : !b ? a : { ...b, m: Math.max(a.m, b.m), f: Math.max(a.f, b.f), ms: Math.max(a.ms, b.ms), why: b.why || a.why });
  }
  const saved = !next.saved || (old.saved && old.saved.n > next.saved.n) ? old.saved : next.saved;
  return { ...next, at: Math.min(old.at, next.at), ms: Math.max(old.ms, next.ms), runs, saved };
};

const runLine = (run) =>
  [`${run.k === 'stroll' ? '🌙 Just ride' : '🛷 Let’s go'} — ${run.m} m`, run.f ? `${run.f} 🍊` : '', run.ms >= 1000 ? formatTime(run.ms) : '', run.why ? ENDS[run.why] : ''].filter(Boolean).join(' · ');

const render = (state) => {
  const views = Object.values(state.views).sort((a, b) => a.at - b.at);
  const lines = ['❄️ Sanki'];
  if (state.bot) lines.push('🤖 Looks automated (bot, crawler or test browser)');
  lines.push(state.location || '🌍 Unknown location');
  if (state.optedOut) lines.push(OPTED_OUT);
  if (state.rest) lines.push(state.rest);
  const last = views[views.length - 1];
  if (last) lines.push(`🗣 Plays in ${last.lang === 'ru' ? 'Russian' : 'English'}`);
  if (state.returns) lines.push(`↩️ Came back ${state.returns === 1 ? 'once' : `${state.returns}×`} (longest away ${formatTime(state.longestAway)})`);
  const best = Math.max(0, ...views.flatMap((v) => v.runs.filter((r) => r.k === 'endless').map((r) => r.m)));
  if (best) lines.push(`⭐️ Best run: ${best} m`);
  const saved = views.map((v) => v.saved).filter(Boolean).pop();
  if (saved) lines.push(`🏆 On the leaderboard as ${nameText(saved.name)}${saved.rank ? ` (#${saved.rank})` : ''}`);
  const header = lines.join('\n');

  const actions = views.flatMap((v) => [`📄 ${v.path}${v.query ? `?${v.query}` : ''}${v.ms >= 1000 ? ` — ${formatTime(v.ms)}` : ''}`, ...v.runs.map(runLine)]);
  const numbered = actions.map((action, i) => `${i + 1}. ${action}`);
  const total = views.reduce((sum, v) => sum + v.ms, 0);
  const title = `Actions (${actions.length})${total >= 1000 ? ` · ${formatTime(total)} in total` : ''}`;

  // Telegram refuses messages over 4096 characters, so the earliest actions are folded away first
  let shown = numbered.slice(-MAX_ACTIONS_SHOWN);
  const build = () => {
    const hidden = numbered.length - shown.length;
    return `${header}\n\n${title}:\n${(hidden ? [`… ${plural(hidden, 'earlier action', 'earlier actions')}`] : []).concat(shown).join('\n')}`;
  };
  let text = build();
  while (text.length > TELEGRAM_LIMIT && shown.length > 1) {
    shown = shown.slice(1);
    text = build();
  }
  return text.slice(0, TELEGRAM_LIMIT);
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default async (req, context) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Netlify.env.get("TELEGRAM_CHAT_ID");
  if (!token || !chatId) return new Response(null, { status: 204 });

  let body = {};
  try {
    body = JSON.parse(await req.text()) || {};
  } catch {}

  const id = String(body.id || "");
  const incoming = [cleanView(body.view)].filter(Boolean);
  if (!/^[\w-]{8,64}$/.test(id) || !incoming.length) return new Response("Bad request", { status: 400 });

  const ua = req.headers.get("user-agent") || "";
  const bot = !ua || body.webdriver === true || (BOT_UA.test(ua) && !NOT_BOT_UA.test(ua));
  const optedOut = body.optedOut === true;

  const telegram = async (method, payload) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, disable_web_page_preview: true, ...payload }),
      })
        .then((r) => r.json())
        .catch(() => ({ ok: false, description: "network error" }));
      // flood control: wait as long as Telegram asks if that's short, then try once more
      const retryAfter = res.parameters && res.parameters.retry_after;
      if (res.ok || attempt || res.error_code !== 429 || !(retryAfter <= 5)) return res;
      await wait(retryAfter * 1000);
    }
  };

  const store = getStore({ name: "visit-sessions", consistency: "strong" });

  // read → change → write only if nobody wrote in between, otherwise read again; change() returns the new
  // state, or null to leave the blob alone
  const update = async (change) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const entry = await store.getWithMetadata(id, { type: "json" });
      const current = entry ? entry.data : null;
      const next = change(current);
      if (!next) return current;
      const res = await store.setJSON(id, next, entry && entry.etag ? { onlyIfMatch: entry.etag } : { onlyIfNew: true });
      if (res.modified) return next;
      await wait(30 + Math.random() * 120);
    }
    throw new Error("session busy");
  };

  const now = Date.now();
  const geo = (context && context.geo) || {};
  const tz = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(String(body.tz || "")) ? String(body.tz) : "";
  // how good a location is: city and country > country > region or time zone only > nothing
  const country = geo.country && geo.country.name;
  const place = [geo.city || (geo.subdivision && geo.subdivision.name), country].filter(Boolean).join(", ");
  const locationScore = geo.city && country ? 3 : country ? 2 : place || tz ? 1 : 0;
  const location = country || place
    ? `${flag(geo.country && geo.country.code)} ${place}${!geo.city && tz ? ` (${tz.replace(/_/g, " ")})` : ""}`
    : tz
      ? `🌍 ${tz.replace(/_/g, " ")} (time zone, no IP location)`
      : "";
  const rest = [describeDevice(ua, body.touch === true), `↪️ From: ${describeSource(body.source)}${body.framed === true ? " · shown in an embed" : ""}`].join("\n");

  // sends the first message for the session (this request holds the send lease) and saves its id
  const sendFirst = async (state) => {
    const sent = await telegram("sendMessage", { text: render(state) });
    if (!sent.ok) {
      console.error("visit-notify: Telegram refused the message:", sent.error_code || "", sent.description || "unknown error");
      // give the lease back so the next update tries again
      await update((s) => (s && s.sending === state.sending && !s.messageId ? { ...s, sending: 0 } : null));
      return;
    }
    const messageId = sent.result.message_id;
    const latest = await update((s) => ({ ...(s || state), messageId, sending: 0 }));
    // updates that came in while the message was on its way are folded in now
    const text = render(latest);
    if (text !== render(state)) await telegram("editMessageText", { message_id: messageId, text });
  };

  let mustSend = false;
  try {
    const state = await update((prev) => {
      const s = prev || { location, locationScore, rest, views: {}, firstAt: now, lastAt: now, returns: 0, longestAway: 0 };
      // a session that started without a usable location picks up the first better one
      if (locationScore > (s.locationScore || (s.location ? 1 : 0))) {
        s.location = location;
        s.locationScore = locationScore;
      }
      const away = now - (s.lastAt || now);
      if (away >= AWAY_AFTER) {
        s.returns = (s.returns || 0) + 1;
        s.longestAway = Math.max(s.longestAway || 0, away);
      }
      s.lastAt = Math.max(s.lastAt || 0, now);
      s.optedOut = optedOut;
      s.bot = s.bot || bot;
      for (const view of incoming) s.views[view.vid] = mergeView(s.views[view.vid], view);
      const ids = Object.keys(s.views);
      if (ids.length > MAX_VIEWS) {
        ids.sort((a, b) => s.views[a].at - s.views[b].at);
        for (const old of ids.slice(0, ids.length - MAX_VIEWS)) delete s.views[old];
      }
      mustSend = !s.messageId && !(s.sending && now - s.sending < SEND_LEASE);
      if (mustSend) s.sending = now;
      return s;
    });

    if (mustSend) {
      await sendFirst(state);
    } else if (state.messageId) {
      const edited = await telegram("editMessageText", { message_id: state.messageId, text: render(state) });
      // the message was deleted in Telegram (or is otherwise gone): start a fresh one instead of losing the visit
      if (!edited.ok && /message to edit not found|message_id_invalid|message can't be edited/i.test(edited.description || "")) {
        let takeOver = false;
        const reset = await update((s) => {
          takeOver = !!s && s.messageId === state.messageId;
          return takeOver ? { ...s, messageId: 0, sending: Date.now() } : null;
        });
        if (takeOver) await sendFirst(reset);
      }
      // "message is not modified" when nothing changed is fine to ignore
    }
    // otherwise another request is sending the first message right now and will include this update
  } catch (error) {
    console.error("visit-notify:", error.message);
  }

  return new Response(null, { status: 204 });
};

export const config = { path: "/api/visit", rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] } };
