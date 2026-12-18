// Player-data scanner helpers (read-only!): Open Cloud data-store GETs behind a strict rate limiter,
// a compact encrypted scan state, profile summarizer, abnormal-value detection and the `players` output.
// Only GET requests are ever sent to apis.roblox.com. Logs must only ever contain counts and timings.
import fs from 'node:fs';
import path from 'node:path';
import { UNIVERSE_ID } from './roblox.mjs';
import { encryptText, decryptText } from './crypto.mjs';

export const DS_PLAYERS = 'SlimeRebirth_Production_PlayerData_v1';
export const DS_PURCHASES = 'MonetizationAudit_v1';
const BASE = 'https://apis.roblox.com';
const DAY = 86400;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const nowSec = () => Math.floor(Date.now() / 1000);
const iso = (sec) => (sec > 0 ? new Date(sec * 1000).toISOString().replace('.000Z', 'Z') : null);

// ---------------------------------------------------------------- rate limiting (shared by all requests)
export const stats = { reads: 0, lists: 0, r429: 0, http5xx: 0, netErrors: 0, notFound: 0, otherErrors: 0 };
let slowUntil = 0;   // after any 429: half the rate until this time
let pauseUntil = 0;  // honour Retry-After
class Limiter {
  constructor(perMin) { this.base = 60000 / perMin; this.next = 0; }
  async take() {
    const now = Date.now();
    const iv = this.base * (slowUntil > now ? 2 : 1);
    const at = Math.max(now, this.next, pauseUntil);
    this.next = at + iv;
    if (at > now) await sleep(at - now);
  }
}
let readLim = new Limiter(150);
let listLim = new Limiter(60);
export function configureLimits({ readPerMin = 150, listPerMin = 60 } = {}) {
  readLim = new Limiter(Math.max(1, readPerMin));
  listLim = new Limiter(Math.max(1, listPerMin));
}
export const isSlowed = () => slowUntil > Date.now();

function apiKey() {
  const k = (process.env.ROBLOX_API_KEY || '').trim();
  if (!k) throw new Error('ROBLOX_API_KEY is empty');
  return k;
}

// GET only. kind: 'read' (entry reads) or 'list' (list requests).
async function apiGet(kind, urlPath) {
  const lim = kind === 'list' ? listLim : readLim;
  for (let attempt = 0; attempt < 5; attempt++) {
    await lim.take();
    let res;
    try {
      res = await fetch(BASE + urlPath, { method: 'GET', headers: { 'x-api-key': apiKey() }, signal: AbortSignal.timeout(30000) });
    } catch {
      stats.netErrors++;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (kind === 'list') stats.lists++; else stats.reads++;
    if (res.status === 429) {
      stats.r429++;
      slowUntil = Date.now() + 5 * 60000;
      const ra = Number(res.headers.get('retry-after'));
      pauseUntil = Date.now() + (ra > 0 ? Math.min(ra, 60) : 5) * 1000;
      await res.text().catch(() => '');
      continue;
    }
    if (res.status >= 500) {
      stats.http5xx++;
      await res.text().catch(() => '');
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    if (res.status === 404) stats.notFound++;
    else if (res.status >= 400) stats.otherErrors++;
    return { status: res.status, json };
  }
  return { status: 0, json: null };
}

const dsBase = (ds) => `/cloud/v2/universes/${UNIVERSE_ID}/data-stores/${ds}`;
export async function listKeys(ds, pageToken) {
  const q = `maxPageSize=50${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
  const r = await apiGet('list', `${dsBase(ds)}/entries?${q}`);
  if (r.status !== 200 || !r.json) return { status: r.status, ids: [], next: '' };
  return { status: 200, ids: (r.json.dataStoreEntries || []).map((e) => String(e.id || '').replace(/^global\//, '')), next: r.json.nextPageToken || '' };
}
// atIso: optional RFC3339 time -> the revision that was current at that time.
export async function readEntry(ds, key, atIso) {
  const suffix = atIso ? `@latest:${atIso}` : '';
  const r = await apiGet('read', `${dsBase(ds)}/scopes/global/entries/${encodeURIComponent(key)}${suffix}`);
  return { status: r.status, value: r.json && r.json.value, createTime: r.json && r.json.createTime };
}
export const readPlayer = (uid, atIso) => readEntry(DS_PLAYERS, 'Player_' + uid, atIso);

export async function runPool(n, fn) {
  await Promise.all(Array.from({ length: n }, () => fn()));
}

// ---------------------------------------------------------------- summarizer
export const CURRENCIES = [
  ['Coin', 'coin'], ['Gem', 'gem'], ['Magicule', 'magicule'], ['TraitCrystal', 'traitCrystal'],
  ['Radiant_Coin', 'radiantCoin'], ['RaidTicket', 'raidTicket'], ['AscensionCore', 'ascensionCore'],
];
export const CURRENCY_FIELDS = CURRENCIES.map((c) => c[1]);
const MAPS = ['Cave', 'Great_Jura_Forest'];
const DIFFS = ['Normal', 'Hard', 'Nightmare'];
export function campaignKey(rank) {
  if (!rank) return '';
  const m = Math.floor(rank / 1000), d = Math.floor((rank % 1000) / 100), a = rank % 100;
  return `${m < MAPS.length ? MAPS[m] : 'Other'}/${d < DIFFS.length ? DIFFS[d] : 'Other'}/${a}`;
}
export function campaignLabel(rank) {
  if (!rank) return 'ยังไม่เล่น';
  const m = Math.floor(rank / 1000), d = Math.floor((rank % 1000) / 100), a = rank % 100;
  return `${m < MAPS.length ? MAPS[m].replace(/_/g, ' ') : 'Other'} · ${d < DIFFS.length ? DIFFS[d] : 'Other'} · Act ${a}`;
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function maxLeaf(v) {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object') { let m = 0; for (const x of Object.values(v)) m = Math.max(m, maxLeaf(x) || 0); return m; }
  return 0;
}
function countTrue(v) {
  if (v === true) return 1;
  if (v && typeof v === 'object') { let c = 0; for (const x of Object.values(v)) c += countTrue(x); return c; }
  return 0;
}

// profile = the data-store value ({Data, MetaData, UserIds, ...}). Returns a plain summary object.
// summary.bad lists values that are not finite numbers or are negative: [{field, value}].
export function summarize(profile, uidHint) {
  const D = (profile && profile.Data) || {};
  const M = (profile && profile.MetaData) || {};
  const bad = [];
  const num = (field, v) => {
    if (v === undefined || v === null) return 0;
    if (typeof v !== 'number' || !Number.isFinite(v)) { bad.push({ field, value: typeof v === 'number' ? String(v) : typeof v }); return 0; }
    if (v < 0) bad.push({ field, value: String(v) });
    return v;
  };
  const inv = D.Inventory || {};
  const items = isObj(inv.Item) ? inv.Item : {};
  const amount = (id) => num(id, items[id] && items[id].Amount);
  let itemKinds = 0;
  for (const v of Object.values(items)) if (v && typeof v.Amount === 'number' && v.Amount > 0) itemKinds++;
  const stats_ = isObj(D.Stats) ? D.Stats : {};
  const bp = isObj(D.BattlePass) ? D.BattlePass : {};
  const pvp = isObj(D.PvPRecord) ? D.PvPRecord : {};
  // characters
  const chars = [];
  let best = null;
  if (isObj(inv.Character)) {
    for (const [id, c] of Object.entries(inv.Character)) {
      if (!isObj(c)) continue;
      const level = num('characterLevel', c.Level), asc = num('characterAscension', c.Ascension);
      chars.push([id, level]);
      if (!best || level > best.level || (level === best.level && asc > best.ascension)) best = { id, level, ascension: asc };
    }
  }
  // campaign: furthest cleared point (difficulty first, then act), map order Cave -> Great_Jura_Forest
  let campaign = 0;
  if (isObj(D.CampaignProgress)) {
    for (const [map, acts] of Object.entries(D.CampaignProgress)) {
      if (!isObj(acts)) continue;
      const mi = MAPS.indexOf(map) >= 0 ? MAPS.indexOf(map) : 9;
      for (const [act, diffs] of Object.entries(acts)) {
        const a = Number((/(\d+)/.exec(act) || [])[1]);
        if (!a || !isObj(diffs)) continue;
        for (const [diff, rec] of Object.entries(diffs)) {
          if (isObj(rec) && !(rec.Clears > 0 || rec.BestStars > 0)) continue;
          const di = DIFFS.indexOf(diff) >= 0 ? DIFFS.indexOf(diff) : 3;
          campaign = Math.max(campaign, mi * 1000 + di * 100 + Math.min(a, 99));
        }
      }
    }
  }
  const uid = Number((profile && profile.UserIds && profile.UserIds[0]) || uidHint || 0);
  const s = {
    uid,
    level: num('level', D.Level), exp: num('exp', D.Exp),
    coin: amount('Coin'), gem: amount('Gem'), magicule: amount('Magicule'), traitCrystal: amount('TraitCrystal'),
    radiantCoin: amount('Radiant_Coin'), raidTicket: amount('RaidTicket'), ascensionCore: amount('AscensionCore'),
    robuxSpent: num('robuxSpent', stats_.RobuxSpent), coinSpent: num('coinSpent', stats_.CoinSpent), gemSpent: num('gemSpent', stats_.GemSpent),
    playSeconds: num('playSeconds', stats_.TimePlay), kills: num('kills', stats_.TotalKills),
    bpTier: num('bpTier', bp.Tier),
    bestInfinityWave: num('bestInfinityWave', maxLeaf(D.InfinityBestWave)),
    bestTempestWave: num('bestTempestWave', maxLeaf(D.TempestSurvivorsBestWave)),
    pvpWins: num('pvpWins', pvp.Wins), pvpLosses: num('pvpLosses', pvp.Losses),
    characterCount: chars.length,
    bestCharacter: best ? { id: best.id, level: best.level, ascension: best.ascension } : { id: '', level: 0, ascension: 0 },
    tutorialCompleted: D.TutorialCompleted === true,
    campaign,
    created: num('created', M.ProfileCreateTime), lastUpdate: num('lastUpdate', M.LastUpdate), sessions: num('sessions', M.SessionLoadCount),
    itemKinds, indexDiscovered: countTrue(D.Index && D.Index.Discovered),
    chars, bad,
  };
  return s;
}

// ---------------------------------------------------------------- compact row storage
const COLS = ['readAt', 'lastUpdate', 'created', 'sessions', 'level', 'exp', 'coin', 'gem', 'magicule', 'traitCrystal', 'radiantCoin',
  'raidTicket', 'ascensionCore', 'robuxSpent', 'coinSpent', 'gemSpent', 'playSeconds', 'kills', 'bpTier', 'bestInfinityWave',
  'bestTempestWave', 'pvpWins', 'pvpLosses', 'characterCount', 'bestCharId', 'bestCharLevel', 'bestCharAscension', 'tutorial',
  'campaign', 'itemKinds', 'indexDiscovered'];
export const I = Object.fromEntries(COLS.map((c, i) => [c, i]));

export function newState() {
  return {
    rows: new Map(),           // uid -> Float64Array(COLS.length)
    chars: new Map(),          // uid -> [charIdx, level, charIdx, level, ...]
    dict: [],                  // character id strings (index+1 stored in rows)
    flags: new Map(),          // uid -> {reason, field, value, thr, t, sticky, since, inv}
    names: new Map(),          // uid -> [name, displayName, fetchedAt]
    purch: new Map(),          // key -> [uid, kind, entKey, t, state]
    cache: new Map(),          // uid -> {t, data, meta}   (profile Data for top/flagged players)
    list: { token: '', passDone: false, passStart: 0, lastPassEnd: 0, nextPassAt: 0, lastListedAt: 0, pages: 0 },
    purchList: { token: '', at: 0 },
    runs: 0,
    dictIdx: new Map(),
  };
}
export function charIndex(state, id) {
  let i = state.dictIdx.get(id);
  if (!i) { state.dict.push(id); i = state.dict.length; state.dictIdx.set(id, i); }
  return i;
}
export function ensureRow(state, uid) {
  let r = state.rows.get(uid);
  if (!r) { r = new Float64Array(COLS.length); state.rows.set(uid, r); }
  return r;
}
export function writeSummary(state, s, readAt) {
  const r = ensureRow(state, s.uid);
  r[I.readAt] = readAt; r[I.lastUpdate] = s.lastUpdate; r[I.created] = s.created; r[I.sessions] = s.sessions;
  for (const f of ['level', 'exp', 'robuxSpent', 'coinSpent', 'gemSpent', 'playSeconds', 'kills', 'bpTier', 'bestInfinityWave',
    'bestTempestWave', 'pvpWins', 'pvpLosses', 'characterCount', 'campaign', 'itemKinds', 'indexDiscovered', ...CURRENCY_FIELDS]) r[I[f]] = s[f];
  r[I.bestCharId] = s.bestCharacter.id ? charIndex(state, s.bestCharacter.id) : 0;
  r[I.bestCharLevel] = s.bestCharacter.level; r[I.bestCharAscension] = s.bestCharacter.ascension;
  r[I.tutorial] = s.tutorialCompleted ? 1 : 0;
  const flat = [];
  for (const [id, lv] of s.chars) flat.push(charIndex(state, id), lv);
  if (flat.length) state.chars.set(s.uid, flat); else state.chars.delete(s.uid);
  return r;
}
export function dropPlayer(state, uid) {
  state.rows.delete(uid); state.chars.delete(uid); state.flags.delete(uid); state.names.delete(uid); state.cache.delete(uid);
}
export function rowToSummary(state, uid, r) {
  const o = { uid };
  for (const f of ['level', 'exp', ...CURRENCY_FIELDS, 'robuxSpent', 'coinSpent', 'gemSpent', 'playSeconds', 'kills', 'bpTier',
    'bestInfinityWave', 'bestTempestWave', 'pvpWins', 'pvpLosses', 'characterCount']) o[f] = r[I[f]];
  o.bestCharacter = { id: r[I.bestCharId] ? state.dict[r[I.bestCharId] - 1] : '', level: r[I.bestCharLevel], ascension: r[I.bestCharAscension] };
  o.tutorialCompleted = r[I.tutorial] === 1;
  o.campaign = campaignKey(r[I.campaign]);
  o.created = iso(r[I.created]); o.lastUpdate = iso(r[I.lastUpdate]); o.sessions = r[I.sessions];
  o.itemKinds = r[I.itemKinds]; o.indexDiscovered = r[I.indexDiscovered];
  return o;
}

// ---------------------------------------------------------------- state (de)serialisation
export function serializeState(state) {
  const uids = [...state.rows.keys()].sort((a, b) => a - b);
  const cols = {};
  for (const c of COLS) cols[c] = new Array(uids.length);
  const chars = new Array(uids.length);
  for (let i = 0; i < uids.length; i++) {
    const r = state.rows.get(uids[i]);
    for (let c = 0; c < COLS.length; c++) cols[COLS[c]][i] = r[c];
    const ch = state.chars.get(uids[i]);
    chars[i] = ch || 0;
  }
  let prev = 0;
  const deltas = uids.map((u) => { const d = u - prev; prev = u; return d; });
  return JSON.stringify({
    v: 1, list: state.list, purchList: state.purchList, runs: state.runs, dict: state.dict,
    uids: deltas, cols, chars,
    flags: [...state.flags].map(([u, f]) => [u, f]),
    names: [...state.names].map(([u, n]) => [u, ...n]),
    purch: [...state.purch].map(([k, p]) => [k, ...p]),
    cache: [...state.cache].map(([u, c]) => [u, c.t, c.meta, c.data]),
  });
}
export function deserializeState(text) {
  const j = JSON.parse(text);
  const st = newState();
  Object.assign(st.list, j.list); Object.assign(st.purchList, j.purchList); st.runs = j.runs || 0;
  st.dict = j.dict || []; st.dict.forEach((d, i) => st.dictIdx.set(d, i + 1));
  let u = 0;
  for (let i = 0; i < j.uids.length; i++) {
    u += j.uids[i];
    const r = new Float64Array(COLS.length);
    for (let c = 0; c < COLS.length; c++) r[c] = j.cols[COLS[c]][i];
    st.rows.set(u, r);
    if (j.chars[i]) st.chars.set(u, j.chars[i]);
  }
  for (const [uid, f] of j.flags || []) st.flags.set(uid, f);
  for (const [uid, n, d, t] of j.names || []) st.names.set(uid, [n, d, t]);
  for (const [k, ...p] of j.purch || []) st.purch.set(k, p);
  for (const [uid, t, meta, data] of j.cache || []) st.cache.set(uid, { t, meta, data });
  return st;
}
export function loadState(file, password) {
  if (!fs.existsSync(file)) return newState();
  return deserializeState(decryptText(fs.readFileSync(file, 'utf8'), password));
}
export function saveText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
export function saveState(state, file, password) {
  const blob = encryptText(serializeState(state), password);
  saveText(file, blob);
  return blob.length;
}

// ---------------------------------------------------------------- abnormal values
export const RISE_FACTOR = 100;
export const RISE_MIN = 100000; // a currency that rose >100x only counts when the new value is at least this big
const REASON = {
  bad: 'ค่าไม่ใช่ตัวเลข/ผิดรูปแบบ', negative: 'ค่าติดลบ', huge: 'ค่าสูงเกิน 1e12',
  outlier: 'สูงกว่า 1,000 เท่าของ p99', level: 'เลเวลสูงผิดปกติ', rise: 'เพิ่มขึ้นเกิน 100 เท่าภายใน 1 วัน',
};
// Called at read time with the previous row (if any) and the new summary.
export function readTimeFlags(state, s, oldRow, prevReadAt, now) {
  const existing = state.flags.get(s.uid);
  const bad = s.bad.find((b) => !b.value.startsWith('-'));
  if (bad) { state.flags.set(s.uid, { reason: REASON.bad, field: bad.field, value: bad.value, thr: 0, t: now, sticky: 1, since: existing && existing.field === bad.field ? existing.since : null, inv: existing && existing.field === bad.field ? existing.inv : 0 }); return; }
  const neg = s.bad.find((b) => b.value.startsWith('-'));
  if (neg) { state.flags.set(s.uid, { reason: REASON.negative, field: neg.field, value: neg.value, thr: 0, t: now, sticky: 1, since: existing && existing.field === neg.field ? existing.since : null, inv: existing && existing.field === neg.field ? existing.inv : 0 }); return; }
  if (existing && existing.sticky && (existing.reason === REASON.bad || existing.reason === REASON.negative)) state.flags.delete(s.uid); // clean again
  if (oldRow && prevReadAt > 0 && now - prevReadAt <= DAY) {
    for (const f of CURRENCY_FIELDS) {
      const o = oldRow[I[f]], n = s[f];
      if (o > 0 && n >= RISE_MIN && n > o * RISE_FACTOR) {
        state.flags.set(s.uid, { reason: REASON.rise, field: f, value: String(n), thr: n / 2, t: now, sticky: 1, since: null, inv: 0 });
        return;
      }
    }
  }
}
// Does a historical summary show the flagged problem? Used by the revision search.
export function abnormalAt(s, flag) {
  const f = flag.field;
  if (flag.reason === REASON.bad) return s.bad.some((b) => b.field === f && !b.value.startsWith('-'));
  if (flag.reason === REASON.negative) return s.bad.some((b) => b.field === f && b.value.startsWith('-'));
  const v = f === 'bestCharLevel' ? s.bestCharacter.level : s[f];
  return typeof v === 'number' && v >= flag.thr;
}

function percentileSorted(a, p) {
  if (!a.length) return 0;
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil(p * a.length) - 1))];
}

// ---------------------------------------------------------------- analysis of all rows
export function analyze(state, now) {
  const uids = [], rowsArr = [];
  for (const [u, r] of state.rows) if (r[I.readAt] > 0) { uids.push(u); rowsArr.push(r); }
  const n = uids.length;
  const sortedOf = (c) => { const a = []; for (const r of rowsArr) if (r[c] > 0) a.push(r[c]); a.sort((x, y) => x - y); return a; };
  const sorted = {};
  for (const f of CURRENCY_FIELDS) sorted[f] = sortedOf(I[f]);
  const levelSorted = sortedOf(I.level), bclSorted = sortedOf(I.bestCharLevel);
  const enough = n >= 1000;
  const p99 = {};
  for (const f of CURRENCY_FIELDS) p99[f] = enough ? percentileSorted(sorted[f], 0.99) : 0;
  const lvlCap = enough ? Math.max(percentileSorted(levelSorted, 0.999) * 3, percentileSorted(levelSorted, 0.999) + 30) : Infinity;
  const bclCap = enough ? Math.max(percentileSorted(bclSorted, 0.999) * 3, percentileSorted(bclSorted, 0.999) + 30) : Infinity;
  // static flags are recomputed every time; sticky (read-time) flags are kept until expiry/clean read
  const seen = new Set();
  const outlierSet = {}; for (const f of CURRENCY_FIELDS) outlierSet[f] = new Set();
  const setFlag = (uid, reason, field, value, thr) => {
    seen.add(uid);
    const ex = state.flags.get(uid);
    if (ex && ex.reason === reason && ex.field === field) { ex.value = String(value); return; }
    if (ex && ex.sticky) return;
    state.flags.set(uid, { reason, field, value: String(value), thr, t: now, sticky: 0, since: null, inv: 0 });
  };
  for (let i = 0; i < n; i++) {
    const r = rowsArr[i], uid = uids[i];
    let done = false;
    for (const f of CURRENCY_FIELDS) {
      const v = r[I[f]];
      if (v >= 1e12) { setFlag(uid, REASON.huge, f, v, 1e12); outlierSet[f].add(uid); done = true; break; }
      if (p99[f] > 0 && v >= p99[f] * 1000) { setFlag(uid, REASON.outlier, f, v, p99[f] * 1000); outlierSet[f].add(uid); done = true; break; }
    }
    if (done) continue;
    if (r[I.level] > lvlCap) setFlag(uid, REASON.level, 'level', r[I.level], lvlCap);
    else if (r[I.bestCharLevel] > bclCap) setFlag(uid, REASON.level, 'bestCharLevel', r[I.bestCharLevel], bclCap);
  }
  for (const [uid, f] of state.flags) {
    if (f.sticky) { if (f.reason === REASON.rise && now - f.t > 14 * DAY) state.flags.delete(uid); else seen.add(uid); }
    else if (!seen.has(uid)) state.flags.delete(uid);
  }
  return { uids, rowsArr, n, sorted, levelSorted, p99, outlierSet, enough };
}

// ---------------------------------------------------------------- output
const TOP_KEYS = [
  ['level', 'level'], ['magicule', 'magicule'], ['coin', 'coin'], ['gem', 'gem'], ['robuxSpent', 'robuxSpent'], ['playTime', 'playSeconds'],
  ['kills', 'kills'], ['bestInfinityWave', 'bestInfinityWave'], ['bestTempestWave', 'bestTempestWave'], ['pvpWins', 'pvpWins'],
  ['bpTier', 'bpTier'], ['bestCharacterLevel', 'bestCharLevel'],
];
export function computeTop(an, size = 100) {
  const top = {};
  for (const [name, f] of TOP_KEYS) {
    const c = I[f];
    const idx = [];
    for (let i = 0; i < an.n; i++) if (an.rowsArr[i][c] > 0) idx.push(i);
    idx.sort((a, b) => an.rowsArr[b][c] - an.rowsArr[a][c] || an.rowsArr[b][I.lastUpdate] - an.rowsArr[a][I.lastUpdate]);
    top[name] = idx.slice(0, size).map((i) => ({ uid: an.uids[i], value: an.rowsArr[i][c] }));
  }
  return top;
}

const bucket = (v, edges) => { for (const [max, key] of edges) if (v <= max) return key; return edges[edges.length - 1][1]; };
const LEVEL_EDGES = [[5, '1-5'], [10, '6-10'], [15, '11-15'], [20, '16-20'], [30, '21-30'], [40, '31-40'], [50, '41-50'], [60, '51-60'], [80, '61-80'], [100, '81-100'], [Infinity, '101+']];
const BP_EDGES = [[0, '0'], [5, '1-5'], [10, '6-10'], [20, '11-20'], [30, '21-30'], [50, '31-50'], [75, '51-75'], [100, '76-100'], [Infinity, '101+']];
const PLAY_EDGES = [[600, '<10 นาที'], [1800, '10-30 นาที'], [3600, '30-60 นาที'], [10800, '1-3 ชม.'], [36000, '3-10 ชม.'], [108000, '10-30 ชม.'], [Infinity, '30+ ชม.']];

export function computeDistributions(state, an, now) {
  const level = new Map(LEVEL_EDGES.map((e) => [e[1], 0]));
  const bp = new Map(BP_EDGES.map((e) => [e[1], 0]));
  const play = new Map(PLAY_EDGES.map((e) => [e[1], 0]));
  const camp = new Map();
  const seenL = new Map([['วันนี้', 0], ['1-7 วัน', 0], ['8-30 วัน', 0], ['31+ วัน', 0]]);
  for (const r of an.rowsArr) {
    level.set(bucket(r[I.level], LEVEL_EDGES), (level.get(bucket(r[I.level], LEVEL_EDGES)) || 0) + 1);
    const b = bucket(r[I.bpTier], BP_EDGES); bp.set(b, bp.get(b) + 1);
    const p = bucket(r[I.playSeconds], PLAY_EDGES); play.set(p, play.get(p) + 1);
    camp.set(r[I.campaign], (camp.get(r[I.campaign]) || 0) + 1);
    const age = now - r[I.lastUpdate];
    const k = age <= DAY ? 'วันนี้' : age <= 7 * DAY ? '1-7 วัน' : age <= 30 * DAY ? '8-30 วัน' : '31+ วัน';
    seenL.set(k, seenL.get(k) + 1);
  }
  const currencies = {};
  for (const [name, f] of CURRENCIES) {
    const ex = an.outlierSet[f];
    let a = an.sorted[f];
    if (ex.size) { a = []; for (let i = 0; i < an.n; i++) { const v = an.rowsArr[i][I[f]]; if (v > 0 && !ex.has(an.uids[i])) a.push(v); } a.sort((x, y) => x - y); }
    let total = 0; for (const v of a) total += v;
    const topShare = (frac) => { if (!a.length || !total) return 0; const k = Math.max(1, Math.ceil(a.length * frac)); let s = 0; for (let i = a.length - k; i < a.length; i++) s += a[i]; return Math.round((s / total) * 10000) / 10000; };
    currencies[name] = {
      players: a.length, total, p50: percentileSorted(a, 0.5), p90: percentileSorted(a, 0.9), p99: percentileSorted(a, 0.99), p999: percentileSorted(a, 0.999),
      max: a.length ? a[a.length - 1] : 0, top1Share: topShare(0.01), top10Share: topShare(0.1), excluded: ex.size,
    };
  }
  // characters
  const own = new Map();
  for (const [, flat] of state.chars) for (let i = 0; i < flat.length; i += 2) { const o = own.get(flat[i]) || [0, 0]; o[0]++; o[1] += flat[i + 1]; own.set(flat[i], o); }
  const characters = [...own].map(([idx, [owners, sum]]) => ({ id: state.dict[idx - 1], owners, pct: an.n ? Math.round((owners / an.n) * 1000) / 10 : 0, avgLevel: Math.round((sum / owners) * 10) / 10 }))
    .sort((a, b) => b.owners - a.owners);
  const lst = (m) => [...m].map(([key, n]) => ({ key, n }));
  return {
    level: lst(level),
    currencies,
    campaign: [...camp].sort((a, b) => a[0] - b[0]).map(([rank, n]) => ({ key: campaignKey(rank) || 'none', label: campaignLabel(rank), n })),
    bpTier: lst(bp), characters, playTime: lst(play), lastSeen: lst(seenL),
  };
}

// ---------------------------------------------------------------- usernames (public endpoint, no key, gentle pace)
export async function resolveNames(state, uids, { maxRequests = 60, deadlineMs = Infinity } = {}) {
  const now = nowSec();
  const need = [];
  const seen = new Set();
  for (const u of uids) {
    if (seen.has(u)) continue; seen.add(u);
    const c = state.names.get(u);
    if (!c || now - c[2] > 7 * DAY) need.push(u);
  }
  let requests = 0, resolved = 0;
  for (let i = 0; i < need.length && requests < maxRequests && Date.now() < deadlineMs; i += 100) {
    const batch = need.slice(i, i + 100);
    await sleep(1100);
    requests++;
    let res;
    try {
      res = await fetch('https://users.roblox.com/v1/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: batch, excludeBannedUsers: false }), signal: AbortSignal.timeout(20000),
      });
    } catch { break; }
    if (res.status === 429) { await sleep(5000); break; }
    if (!res.ok) break;
    const j = await res.json().catch(() => null);
    if (!j || !Array.isArray(j.data)) break;
    const got = new Set();
    for (const d of j.data) { state.names.set(Number(d.id), [String(d.name || ''), String(d.displayName || ''), now]); got.add(Number(d.id)); resolved++; }
    for (const u of batch) if (!got.has(u)) state.names.set(u, ['', '', now]); // not found: do not ask again for 7 days
  }
  return { requests, resolved, pending: Math.max(0, need.length - resolved) };
}

export function slimData(data, level = 0) {
  const d = { ...data };
  delete d.Settings;
  if (level >= 1) { delete d.LayoutData; delete d.CharacterLoadouts; if (d.GreatSagesGuidance) d.GreatSagesGuidance = { CompletedPhases: d.GreatSagesGuidance.CompletedPhases }; }
  if (level >= 2) { delete d.Quests; delete d.RadiantFestival; delete d.CheckinEvent; delete d.DailyLogin; delete d.MerchantPurchases; delete d.Mailbox; if (d.Index) d.Index = { Discovered: undefined }; }
  return d;
}

// Everything the page needs. `selection` = Set of uids that get a full profile; names come from state.names.
export function assemble(state, an, ctx) {
  const { now, scan, top, selection, trimActive = 10000, slim = 0, profileCap = 400 } = ctx;
  const nm = (uid) => { const c = state.names.get(uid); return { name: (c && c[0]) || null, displayName: (c && c[1]) || null }; };
  const rowOf = new Map(an.uids.map((u, i) => [u, an.rowsArr[i]]));
  const topOut = {};
  for (const k of Object.keys(top)) topOut[k] = top[k].map((e) => ({ uid: e.uid, ...nm(e.uid), value: e.value }));
  const flagged = [...state.flags].filter(([u]) => rowOf.has(u)).map(([uid, f]) => ({
    uid, ...nm(uid), reason: f.reason, field: f.field, value: Number.isFinite(Number(f.value)) ? Number(f.value) : f.value, since: f.since ? iso(f.since) : null,
  }));
  // purchases
  const purchRows = [...state.purch.values()].map(([uid, kind, key, t, st]) => ({ uid, kind, key, t, st })).sort((a, b) => b.t - a.t);
  const byUid = new Map();
  for (const p of purchRows) { if (!byUid.has(p.uid)) byUid.set(p.uid, []); byUid.get(p.uid).push(p); }
  const keyAgg = new Map();
  for (const p of purchRows) { const a = keyAgg.get(p.key) || { count: 0, b: new Set() }; a.count++; a.b.add(p.uid); keyAgg.set(p.key, a); }
  const purchases = {
    recent: purchRows.slice(0, 200).map((p) => ({ t: iso(p.t), uid: p.uid, name: nm(p.uid).name, kind: p.kind, key: p.key })),
    byKey: [...keyAgg].map(([key, a]) => ({ key, count: a.count, buyers: a.b.size })).sort((x, y) => y.count - x.count),
  };
  // players: everyone in top/flagged + active last 7 days (most recently active first, capped)
  const must = new Set();
  for (const k of Object.keys(top)) for (const e of top[k]) must.add(e.uid);
  for (const f of flagged) must.add(f.uid);
  const active = [];
  for (let i = 0; i < an.n; i++) if (now - an.rowsArr[i][I.lastUpdate] <= 7 * DAY && !must.has(an.uids[i])) active.push([an.uids[i], an.rowsArr[i][I.lastUpdate]]);
  active.sort((a, b) => b[1] - a[1]);
  const room = Math.max(0, trimActive - must.size);
  const ids = [...must, ...active.slice(0, room).map((a) => a[0])];
  const players = ids.filter((u) => rowOf.has(u)).map((uid) => ({ ...rowToSummary(state, uid, rowOf.get(uid)), ...nm(uid) }));
  const profiles = {};
  let pc = 0;
  for (const uid of selection) {
    if (pc >= profileCap) break;
    const c = state.cache.get(uid);
    if (!c || !c.data) continue;
    const r = rowOf.get(uid);
    profiles[uid] = {
      data: slimData(c.data, slim),
      meta: { created: iso(r ? r[I.created] : c.meta.created), lastUpdate: iso(c.meta.lastUpdate), sessions: c.meta.sessions },
      purchases: (byUid.get(uid) || []).slice(0, 50).map((p) => ({ t: iso(p.t), kind: p.kind, key: p.key, state: p.st })),
    };
    pc++;
  }
  const day = now - DAY, week = now - 7 * DAY;
  let activeDay = 0, activeWeek = 0, newWeek = 0, tut = 0, payers = 0, robux = 0;
  for (const r of an.rowsArr) {
    if (r[I.lastUpdate] >= day) activeDay++;
    if (r[I.lastUpdate] >= week) activeWeek++;
    if (r[I.created] >= week) newWeek++;
    if (r[I.tutorial] === 1) tut++;
    if (r[I.robuxSpent] > 0) { payers++; robux += r[I.robuxSpent]; }
  }
  return {
    version: 1, generatedAt: new Date(now * 1000).toISOString(),
    scan,
    summary: { players: an.n, activeDay, activeWeek, newPlayersWeek: newWeek, tutorialDonePct: an.n ? Math.round((tut / an.n) * 1000) / 10 : 0, payers, robuxSpentTotal: robux },
    distributions: computeDistributions(state, an, now),
    top: topOut, flagged, players, profiles, purchases,
  };
}
