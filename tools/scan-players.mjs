import fs from 'node:fs';
// Hourly player scan (GitHub Actions). READ ONLY. Logs counts and timings only - never ids, names or values.
// Env: ROBLOX_API_KEY, DASHBOARD_PASSWORD, SCAN_DIR (default scan), SCAN_MINUTES (50),
//      READ_RATE (150 entry reads/min), LIST_RATE (60 list requests/min), READERS (3, max 4)
import path from 'node:path';
import { encryptText } from '../src/crypto.mjs';
import {
  DS_PLAYERS, DS_PURCHASES, stats, sleep, nowSec, configureLimits, isSlowed, listKeys, readEntry, readPlayer, runPool,
  loadState, saveState, saveText, writeSummary, summarize, readTimeFlags, abnormalAt, dropPlayer, ensureRow, I,
  analyze, computeTop, assemble, resolveNames, slimData,
} from '../src/players.mjs';

const DAY = 86400;
const password = process.env.DASHBOARD_PASSWORD || '';
if (!password) { console.error('DASHBOARD_PASSWORD is empty'); process.exit(1); }
const dir = path.resolve(process.env.SCAN_DIR || 'scan');
const stateFile = path.join(dir, 'state.enc');
const outFile = path.join(dir, 'players.enc');
const minutes = Number(process.env.SCAN_MINUTES) || 50;
const readRate = Number(process.env.READ_RATE) || 150;
const listRate = Number(process.env.LIST_RATE) || 60;
const readers = Math.min(4, Math.max(1, Number(process.env.READERS) || 3));
configureLimits({ readPerMin: readRate, listPerMin: listRate });

const t0 = Date.now();
const endAt = t0 + minutes * 60000;
const reserve = Math.min(210000, minutes * 60000 * 0.3);   // kept for profiles, names, output
const mainEnd = endAt - reserve;
const left = () => endAt - Date.now();
const log = (...a) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, ...a);

let state;
try { state = loadState(stateFile, password); } catch (e) {
  // Usually the dashboard password was changed: the old scan cannot be opened, so start a new one (it rebuilds in a few days).
  console.error('::warning::cannot open scan/state.enc (password changed or file damaged), starting a new scan:', e.message);
  fs.rmSync(stateFile, { force: true });
  state = loadState(stateFile, password);
}
state.runs++;
log(`state loaded: ${state.rows.size} players known, ${state.purch.size} purchases`);

const c = { read: 0, new: 0, gone: 0, listPages: 0, listed: 0, purchNew: 0, purchPages: 0, invDone: 0, reread: 0, empty: 0, profFetched: 0, saves: 0 };
let fatal = false;
let lastCheckpoint = Date.now();
const checkpoint = (force) => {
  if (!force && Date.now() - lastCheckpoint < 20 * 60000) return;
  const size = saveState(state, stateFile, password);
  lastCheckpoint = Date.now(); c.saves++;
  log(`state saved (${size} chars)`);
};

// ------------------------------------------------------------ one profile read -> state
async function readAndStore(uid, isRe) {
  const r = await readPlayer(uid);
  if (r.status === 404) { dropPlayer(state, uid); c.gone++; return; }
  if (r.status === 401 || r.status === 403) { fatal = true; return; }
  if (r.status !== 200 || !r.value || typeof r.value !== 'object') { if (r.status === 200) { ensureRow(state, uid)[I.readAt] = nowSec(); c.empty++; } return; }
  const now = nowSec();
  const old = state.rows.get(uid);
  const oldCopy = old && old[I.readAt] > 0 ? Float64Array.from(old) : null;
  const s = summarize(r.value, uid);
  s.uid = uid;
  writeSummary(state, s, now);
  readTimeFlags(state, s, oldCopy, oldCopy ? oldCopy[I.readAt] : 0, now);
  if (state.cache.has(uid) && r.value.Data) {
    state.cache.set(uid, { t: now, data: slimData(r.value.Data, 0), meta: { created: s.created, lastUpdate: s.lastUpdate, sessions: s.sessions } });
  }
  c.read++; if (isRe) c.reread++;
}

// ------------------------------------------------------------ 1. purchases (list + read what is new)
async function scanPurchases(until) {
  const pl = state.purchList;
  if (pl.at && nowSec() - pl.at < 6 * 3600 && !pl.token) return;
  while (Date.now() < until && !fatal) {
    const page = await listKeys(DS_PURCHASES, pl.token);
    if (page.status !== 200) { if (page.status === 400) pl.token = ''; break; }
    c.purchPages++;
    const fresh = page.ids.filter((k) => k && !state.purch.has(k));
    let i = 0;
    await runPool(readers, async () => {
      while (i < fresh.length && Date.now() < until + 60000) {
        const key = fresh[i++];
        const r = await readEntry(DS_PURCHASES, key);
        if (r.status !== 200 || !r.value || typeof r.value !== 'object') continue;
        const v = r.value;
        let t = Number(v.ObservedAtUnix) || 0; if (t > 1e11) t = Math.floor(t / 1000);
        state.purch.set(key, [Number(v.PlayerId) || 0, String(v.Kind || ''), String(v.EntitlementKey || ''), t, String(v.State || '')]);
        c.purchNew++;
      }
    });
    pl.token = page.next;
    if (!page.next) { pl.at = nowSec(); break; }
  }
}

// ------------------------------------------------------------ 5. when did the abnormal value appear? (revision search by time)
async function investigate(maxCount, until) {
  const todo = [...state.flags].filter(([u, f]) => !f.inv && state.rows.has(u)).slice(0, maxCount);
  for (const [uid, f] of todo) {
    if (Date.now() > until || fatal) break;
    const row = state.rows.get(uid);
    let lo = row[I.created] > 0 ? row[I.created] : nowSec() - 60 * DAY, hi = nowSec(), ok = true;
    for (let step = 0; step < 9 && hi - lo > 3600; step++) {
      const mid = Math.floor((lo + hi) / 2);
      const r = await readPlayer(uid, new Date(mid * 1000).toISOString().replace('.000Z', 'Z'));
      if (r.status === 404) { lo = mid; continue; }          // no revision that old: not (known to be) abnormal there
      if (r.status !== 200 || !r.value) { ok = false; break; }
      if (abnormalAt(summarize(r.value, uid), f)) hi = mid; else lo = mid;
    }
    if (ok) { f.since = hi; f.inv = 1; c.invDone++; }
  }
}

// ------------------------------------------------------------ 2. main loop: list + read
const unread = [];
for (const [u, r] of state.rows) if (r[I.readAt] === 0) unread.push(u);
let due = [], dueBuiltAt = 0;
function buildDue() {
  const now = nowSec();
  const a = [];
  for (const [u, r] of state.rows) {
    if (!(r[I.readAt] > 0)) continue;
    const age = now - r[I.readAt], act = now - r[I.lastUpdate];
    const thr = act <= DAY ? 3600 : act <= 7 * DAY ? 6 * 3600 : 7 * DAY;
    if (age > thr) a.push([u, r[I.lastUpdate]]);
  }
  a.sort((x, y) => y[1] - x[1]);
  due = a.slice(0, 30000).map((x) => x[0]).reverse(); // pop() = most recently active
  dueBuiltAt = Date.now();
}

let listerRunning = true;
async function lister() {
  const L = state.list;
  const nowS = nowSec();
  if (L.passDone && nowS < L.nextPassAt) { listerRunning = false; return; }
  if (L.passDone) { L.passDone = false; L.token = ''; L.passStart = nowS; }
  if (!L.passStart) L.passStart = nowS;
  let fails = 0;
  while (Date.now() < mainEnd && !fatal) {
    const page = await listKeys(DS_PLAYERS, L.token);
    if (page.status !== 200) {
      if (page.status === 400) { L.token = ''; }   // stale token: restart the pass
      if (++fails >= 3) break;
      await sleep(5000); continue;
    }
    fails = 0; c.listPages++; L.pages++; L.lastListedAt = nowSec();
    for (const k of page.ids) {
      const m = /^Player_(\d+)$/.exec(k);
      if (!m) continue;
      const uid = Number(m[1]);
      c.listed++;
      if (!state.rows.has(uid)) { ensureRow(state, uid); unread.push(uid); c.new++; }
    }
    L.token = page.next;
    if (!page.next) { L.passDone = true; L.lastPassEnd = nowSec(); L.nextPassAt = L.lastPassEnd + 7 * DAY; break; }
  }
  listerRunning = false;
}

let seq = 0, readStart = 0;
async function reader() {
  while (Date.now() < mainEnd && !fatal) {
    if (!due.length && Date.now() - dueBuiltAt > 10 * 60000) buildDue();
    let uid, isRe = false;
    if (due.length && (!unread.length || seq++ % 5 === 4)) { uid = due.pop(); isRe = true; }
    else if (unread.length) uid = unread.pop();
    else if (listerRunning) { await sleep(1000); continue; }
    else break;
    if (!readStart) readStart = Date.now();
    await readAndStore(uid, isRe);
    checkpoint(false);
  }
}

// ------------------------------------------------------------ run
await investigate(20, t0 + (mainEnd - t0) * 0.3);
log(`investigations: ${c.invDone}`);
await scanPurchases(Date.now() + (mainEnd - Date.now()) * 0.25);
log(`purchases: ${c.purchPages} pages, ${c.purchNew} new, ${state.purch.size} known`);
buildDue();
const loopStart = Date.now();
await Promise.all([lister(), runPool(readers, reader)]);
const loopMin = (Date.now() - loopStart) / 60000;
const loopReads = c.read;
log(`scan loop done: ${c.read} reads (${c.reread} re-reads), ${c.new} new players, ${c.listPages} list pages, ${c.gone} deleted, ${stats.r429} x429`);
if (fatal) console.error('API key rejected (401/403) - stopping early');
checkpoint(true);

// ------------------------------------------------------------ 3. analysis, flags, selection
const now = nowSec();
let an = analyze(state, now);
const top = computeTop(an, 100);
const flaggedUids = [...state.flags.keys()].filter((u) => state.rows.has(u));
const rank = new Map();   // best (lowest) rank across the top lists; flagged first
for (const u of flaggedUids) rank.set(u, -1);
for (const k of Object.keys(top)) top[k].forEach((e, i) => { if (!rank.has(e.uid) || rank.get(e.uid) > i) rank.set(e.uid, i); });
const PROFILE_CAP = Number(process.env.PROFILE_CAP) || 400;
const selection = [...rank].sort((a, b) => a[1] - b[1]).slice(0, PROFILE_CAP).map((x) => x[0]);
// profile data for the selected players: keep cache only for them, fetch what is missing
for (const u of [...state.cache.keys()]) if (!rank.has(u) || !selection.includes(u)) state.cache.delete(u);
const missing = selection.filter((u) => !(state.cache.get(u) && state.cache.get(u).data));
for (const u of selection) if (!state.cache.has(u)) state.cache.set(u, { t: 0, data: null, meta: {} }); // mark so scan-time reads refresh them
{
  let i = 0;
  const fetchUntil = endAt - Math.min(60000, minutes * 60000 * 0.1);
  await runPool(readers, async () => {
    while (i < missing.length && Date.now() < fetchUntil && !fatal) {
      const uid = missing[i++];
      await readAndStore(uid, false);
      c.profFetched++;
    }
  });
  an = analyze(state, nowSec());   // values may have changed
}
// players that were dropped (404) while fetching leave the selection
const selectionLive = selection.filter((u) => state.rows.has(u));

// ------------------------------------------------------------ 6. names, output
const purchRecent = [...state.purch.values()].sort((a, b) => b[3] - a[3]).slice(0, 200).map((p) => p[0]);
const nameOrder = [...flaggedUids];
for (const k of Object.keys(top)) for (const e of top[k]) nameOrder.push(e.uid);
for (const u of purchRecent) nameOrder.push(u);
const act = [];
for (let i = 0; i < an.n; i++) if (now - an.rowsArr[i][I.lastUpdate] <= 7 * DAY) act.push([an.uids[i], an.rowsArr[i][I.lastUpdate]]);
act.sort((a, b) => b[1] - a[1]);
for (const [u] of act) nameOrder.push(u);
const nm = await resolveNames(state, nameOrder, { maxRequests: Number(process.env.NAME_REQUESTS) || 60, deadlineMs: endAt + 90000 });
log(`names: ${nm.requests} requests, ${nm.resolved} resolved, ${nm.pending} pending`);
// forget cached names nobody needs any more
{ const need = new Set(nameOrder); for (const [u, n] of state.names) if (!need.has(u) && now - n[2] > 30 * DAY) state.names.delete(u); }

an = analyze(state, nowSec());
const unreadCount = (() => { let n = 0; for (const r of state.rows.values()) if (r[I.readAt] === 0) n++; return n; })();
const L = state.list;
const scan = {
  knownPlayers: state.rows.size, readPlayers: an.n, firstPassDone: L.lastPassEnd > 0 && unreadCount === 0,
  firstPassPct: state.rows.size ? Math.round((an.n / state.rows.size) * 1000) / 10 : 0,
  listedAt: L.lastPassEnd ? new Date(L.lastPassEnd * 1000).toISOString() : null,
  readsThisRun: loopReads, ratePerMin: loopMin > 0.2 ? Math.round(loopReads / loopMin) : 0, purchasesKnown: state.purch.size,
  listing: { pages: L.pages, inProgress: !L.passDone, lastListedAt: L.lastListedAt ? new Date(L.lastListedAt * 1000).toISOString() : null },
  flaggedInvestigated: [...state.flags.values()].filter((f) => f.inv).length,
};
const nowOut = nowSec();
let out, blob, trimActive = 10000, slim = 0, trimmed = '';
for (let tries = 0; tries < 8; tries++) {
  out = assemble(state, an, { now: nowOut, scan: { ...scan, trimmed: trimmed || undefined }, top, selection: selectionLive, trimActive, slim, profileCap: PROFILE_CAP });
  blob = encryptText(JSON.stringify(out), password);
  if (blob.length <= 2_000_000) break;
  if (slim < 2) { slim++; trimmed = `profiles slimmed (level ${slim})`; }
  else if (trimActive > 1000) { trimActive = Math.floor(trimActive / 2); trimmed = `players trimmed to the ${trimActive} most recently active (+top/flagged)`; }
  else PROFILE_CAP_LOWER();
}
function PROFILE_CAP_LOWER() { selectionLive.length = Math.floor(selectionLive.length * 0.7); trimmed = 'profiles reduced'; }
saveText(outFile, blob);
const stateSize = saveState(state, stateFile, password);

log(`players.enc ${blob.length} chars, state.enc ${stateSize} chars`);
log(`summary: known=${scan.knownPlayers} read=${scan.readPlayers} (${scan.firstPassPct}%) reads=${c.read} (re=${c.reread}) profileFetch=${c.profFetched} ` +
  `new=${c.new} gone=${c.gone} listPages=${c.listPages} purchases+${c.purchNew}/${scan.purchasesKnown} flagged=${out.flagged.length} ` +
  `rate=${scan.ratePerMin}/min x429=${stats.r429} 5xx=${stats.http5xx} neterr=${stats.netErrors} slowed=${isSlowed()} ` +
  `players_out=${out.players.length} profiles_out=${Object.keys(out.profiles).length}${trimmed ? ' TRIMMED:' + trimmed : ''}`);
if (fatal) process.exit(2);
