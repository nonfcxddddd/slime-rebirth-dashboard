// Daily deep pull: every analytics metric that has data for this game, split by every useful dimension.
// Output (explore) is encrypted by tools/deep-pull.mjs. Logs only counts and metric/dimension names, never values.
import fs from 'node:fs';
import { queryMetric, dimensionValues, daysAgo } from './roblox.mjs';

const HERE = new URL('..', import.meta.url);
const readJson = (rel) => JSON.parse(fs.readFileSync(new URL(rel, HERE), 'utf8'));

const SINCE = '2026-10-25T00:00:00Z';   // the game's first analytics day
const CARD_DAYS = 30;
const TOP_ITEMS = 12;

const PLAYER = [
  'DailyActiveUsers', 'MonthlyActiveUsers', 'Visits', 'AveragePlayTimeMinutesPerDAU', 'AverageSessionLengthMinutes',
  'TotalPlayTimeHours', 'ForwardD1Retention', 'ForwardD7Retention', 'ForwardD30Retention', 'DauMauStickiness',
  'DailyRevenue', 'PayingUsers', 'PayingUsersCVR', 'AverageRevenuePerPayingUser', 'AverageRevenuePerUser',
];
const ACQ = ['ClickCVR', 'QualifiedEndToEndCVR', 'EndToEndCVR', 'ImpressionCVR', 'UniqueUsersWithPlaySessions', 'QualifiedUniqueUsersWithPlaySessions', 'UniqueUsersWithClicks', 'UniqueUsersWithImpressions'];
const ACQ_DIMS = ['AcquisitionSource', 'FunnelSource', 'Platform', 'AgeGroupV2', 'IsNewUser'];
const PERF = [
  'ClientFpsAvg', 'ClientCrashRate15m', 'ClientCrashCount', 'ClientMemoryUsageAvg', 'ClientMemoryUsagePercentageAvg', 'OomUnexpectedExits',
  'ServerFrameRateAvg', 'ServerCrashCount', 'CpuTimeAvg', 'MemoryUsageAvg', 'SessionDurationSecondsAvg', 'PeakConcurrentPlayers', 'ClientCpuTimeAvg',
];
const PERF_DIMS = ['Place', 'PlaceVersion', 'Platform', 'OperatingSystem', 'MemoryGroup', 'ClientCpuTimeCategory', 'ClientCpuTimeSubCategory',
  'CpuTimeCategory', 'CpuTimeSubCategory', 'MemoryUsageCategory', 'MemoryUsageSubCategory', 'CrashType', 'ServerAgeBucket'];
const OTHER_CARDS = {
  TotalAbuseReports: ['AbuseCategory', 'AbuseChannel'],
  UniqueAbuseReportSubmittersPer1000PlaytimeHours: ['AbuseCategory', 'AbuseChannel'],
  ThumbnailImpressions: ['ThumbnailAsset'], ThumbnailQualifiedPlays: ['ThumbnailAsset'], ThumbnailQualifiedPTR: ['ThumbnailAsset'],
  ThumbnailL7QualifiedPTR: ['ThumbnailAsset'], ThumbnailAverageSessionLengthMinutes: ['ThumbnailAsset'], ThumbnailWinningSegments: ['ThumbnailAsset'],
  ItemMonetizationRevenue: ['ProductKey', 'ProductType', 'SalesLocation', 'CollectibleItemType'],
  DataStoreRequests: ['DataStoreOperation', 'DataStoreStatus'],
  DataStoreRequestsByEndpoint: ['DataStoreOperation'],
  MemoryStoreRequests: ['MemoryStoreOperation', 'MemoryStoreStatus'],
  SponsoredAdsImpressions: ['CampaignId'], SponsoredAdsClicks: ['CampaignId'], SponsoredAdsSpendUsd: ['CampaignId'],
};
// Dimensions tried first when the query budget is tight (the rest follow, in this order).
const PLAYER_T1 = ['Country', 'Platform', 'OperatingSystem', 'AgeGroupV2', 'IsNewUser', 'AcquisitionSource', 'Gender', 'Locale'];
const ECON_DIMS = ['IsNewUser', 'PayerStatus', 'Platform'];

// Metrics whose daily values are counts to add up; everything else is an average / rate / level (shown as the 30-day mean).
const ADDITIVE = /^(Visits|TotalPlayTimeHours|DailyRevenue|ItemMonetizationRevenue|ClientCrashCount|ServerCrashCount|OomUnexpectedExits|TotalAbuseReports|ThumbnailImpressions|ThumbnailQualifiedPlays|SponsoredAds.*|Economy.*|DataStore.*Requests.*|MemoryStore.*Requests.*|TotalSessionsEndedInBucket|UniqueUsersWith.*|QualifiedUniqueUsersWithPlaySessions)$/;
const RANK_BY = (metric) => (PERF.includes(metric) ? 'PeakConcurrentPlayers' : 'DailyActiveUsers');

const rnd = (v) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(7)) : v);
const day = (t) => t.slice(0, 10);
const short = (m) => String(m || 'error').slice(0, 200);
const keyOf = (b) => (b ? b.value : '?');
const labelOf = (b) => (b ? b.displayValue || b.value : '?');

export function makeRunner({ log = () => {} } = {}) {
  const state = { queries: 0 };
  // One query, plus one retry if Roblox says the date range is too long or reaches before its retention.
  async function q(args) {
    state.queries++;
    let r = await queryMetric(args);
    if (!r.ok && typeof r.error === 'string') {
      const m1 = r.error.match(/maximum allowed range of ([\d.]+) days/);
      const m2 = r.error.match(/only available from (\d{4}-\d\d-\d\d)/);
      let start = null;
      if (m1) start = daysAgo(Math.floor(Number(m1[1])));
      else if (m2) start = m2[1] + 'T00:00:00Z';
      if (start) { state.queries++; r = await queryMetric({ ...args, startTime: start }); }
    }
    return r;
  }
  return { q, state, log };
}

function retentionDays(m) { const n = parseInt(m.retention, 10); return Number.isFinite(n) ? n : 28; }
function startFor(m, days) { const ret = retentionDays(m); return daysAgo(Math.min(days, ret - 1)); }

// Everything the planner decides before any query runs.
export async function plan({ maxQueries, eventCap }) {
  // The catalog is Roblox's list of metrics and dimensions (no game numbers), so it lives in git.
  // data/probe.json (local only) says which metrics have data; without it every metric is tried and the
  // totals step below drops the empty ones before any breakdown is queried.
  const catalog = readJson('src/analytics-catalog.json');
  const probe = fs.existsSync(new URL('data/probe.json', HERE)) ? readJson('data/probe.json') : null;
  const withData = new Set(probe ? probe.filter((p) => p.ok && p.points > 0).map((p) => p.metric) : catalog.map((m) => m.metric));
  const cat = new Map();
  for (const m of catalog) if (!cat.has(m.metric)) cat.set(m.metric, m);
  const dimsOf = (metric) => (cat.get(metric) ? cat.get(metric).dimensions.filter((d) => !d.filterOnly).map((d) => d.name) : []);

  const totals = [...cat.keys()].filter((m) => withData.has(m) && !/CohortRetention$/.test(m));

  const cards = []; // { prio, metric, dim }
  const add = (prio, metric, dim) => { if (withData.has(metric) && dimsOf(metric).includes(dim)) cards.push({ prio, metric, dim }); };
  for (const m of PERF) for (const d of PERF_DIMS) add(0, m, d);
  for (const [m, dims] of Object.entries(OTHER_CARDS)) for (const d of dims) add(0, m, d);
  for (const m of ACQ) for (const d of ACQ_DIMS) add(1, m, d);
  for (const m of PLAYER) for (const d of dimsOf(m)) add(PLAYER_T1.includes(d) ? 1 : 2, m, d);
  cards.sort((a, b) => a.prio - b.prio); // stable: keeps the order above inside a priority

  const fixed = totals.length + 1 /*currency list*/ + 2 /*cohorts*/ + 1 /*sessions*/ + 1 /*event names*/ + 0;
  return { cards, totals, fixed, eventCap, maxQueries, cat, withData };
}

export async function buildExplore({ maxQueries = 340, eventCap = 40, log = console.log } = {}) {
  const run = makeRunner({ log });
  const { q, state } = run;
  const errors = {};
  const started = Date.now();
  const P = await plan({ maxQueries, eventCap });
  const econPlanned = 12;

  const from = daysAgo(CARD_DAYS).slice(0, 10);
  const to = daysAgo(1).slice(0, 10);
  const end = daysAgo(0);

  const explore = { version: 1, generatedAt: new Date().toISOString(), from, to, cards: [], totals: {}, cohort: { daily: [], weekly: [] }, sessionBuckets: [], customEvents: [], journeys: [], errors };

  // Small concurrency just hides network latency; roblox.mjs spaces the queries itself.
  async function pool(jobs, size = 2) {
    let i = 0;
    await Promise.all(Array.from({ length: size }, async () => { while (i < jobs.length) { const k = i++; await jobs[k](); } }));
  }

  // 1. totals, no breakdown, as far back as Roblox keeps each metric
  await pool(P.totals.map((metric) => async () => {
    const m = P.cat.get(metric);
    const start = retentionDays(m) >= 1000 ? SINCE : startFor(m, 9999);
    const r = await q({ metric, granularity: 'OneDay', startTime: start, endTime: end });
    if (!r.ok) { errors[`total|${metric}`] = short(r.error); log(`  fail total ${metric}`); return; }
    if (r.values[0]) explore.totals[metric] = r.values[0].dataPoints.map((p) => ({ t: day(p.time), v: rnd(p.value) }));
  }));
  log(`totals: ${Object.keys(explore.totals).length} metrics (${state.queries} queries so far)`);

  // Only metrics that returned data get breakdowns; the rest of the budget goes to cards in priority order.
  const hasData = (metric) => (explore.totals[metric] || []).some((p) => p.v);
  const wanted = P.cards.filter((c) => hasData(c.metric) || /CohortRetention$/.test(c.metric));
  const budget = Math.max(0, maxQueries - state.queries - (P.fixed - P.totals.length) - econPlanned - eventCap);
  const cards = wanted.slice(0, budget);
  const dropped = wanted.slice(budget);
  log(`plan: ${cards.length}/${wanted.length} breakdown cards + ${econPlanned} economy + up to ${eventCap} custom events (limit ${maxQueries} queries)`);
  if (dropped.length) log(`over budget, skipped ${dropped.length} cards: ${[...new Set(dropped.map((c) => c.metric))].join(', ')}`);

  // 2. breakdown cards
  const raw = new Map(); // id -> { metric, dim, series: [{key,label,points}] }
  await pool(cards.map(({ metric, dim }) => async () => {
    const id = `${metric}|${dim}`;
    // PlaceVersion only works together with Place: the key is then 'place|version'
    const bdims = dim === 'PlaceVersion' ? ['Place', 'PlaceVersion'] : [dim];
    const r = await q({ metric, granularity: 'OneDay', breakdown: bdims, startTime: startFor(P.cat.get(metric), CARD_DAYS), endTime: end });
    if (!r.ok) { errors[id] = short(r.error); log(`  fail ${id}`); return; }
    const series = r.values.map((s) => ({ key: s.breakdowns.map(keyOf).join('|'), label: s.breakdowns.map(labelOf).join(' · '), points: s.dataPoints.map((p) => ({ t: day(p.time), v: rnd(p.value) })) }));
    raw.set(id, { metric, dim, series });
  }));
  log(`cards fetched: ${raw.size}/${cards.length} (${state.queries} queries so far)`);

  // 3. economy per currency: earned / spent split by new-vs-old, payer status, platform
  const econRaw = [];
  const cur = await dimensionValues({ metric: 'EconomyTransactionAmount', dimensions: ['CurrencyType'], startTime: daysAgo(30), endTime: end });
  state.queries++;
  const currencies = cur.ok ? ((cur.values[0] && cur.values[0].values) || []).map((x) => x.value) : [];
  if (!cur.ok) errors['currencies'] = short(cur.error);
  const econJobs = [];
  for (const c of currencies) for (const dim of ECON_DIMS) econJobs.push(async () => {
    const id = `EconomyTransactionAmount|${dim}|${c}`;
    const r = await q({ metric: 'EconomyTransactionAmount', granularity: 'OneDay', breakdown: ['FlowType', dim], filter: [{ dimension: 'CurrencyType', values: [c], operation: 'In' }], startTime: daysAgo(CARD_DAYS), endTime: end });
    if (!r.ok) { errors[id] = short(r.error); log(`  fail ${id}`); return; }
    for (const flow of ['Source', 'Sink']) {
      const series = r.values.filter((s) => (s.breakdowns.find((b) => b.dimension === 'FlowType') || {}).value === flow).map((s) => {
        const b = s.breakdowns.find((x) => x.dimension === dim);
        return { key: keyOf(b), label: labelOf(b), points: s.dataPoints.map((p) => ({ t: day(p.time), v: rnd(Math.abs(p.value)) })) };
      });
      econRaw.push({ id: `EconomyTransactionAmount[${c}:${flow}]|${dim}`, metric: 'EconomyTransactionAmount', dim, currency: c, flow, series });
    }
  });
  await pool(econJobs);

  // 4. rank + cut the cards to the top items
  const refTotals = {}; // refMetric -> dim -> Map(key -> mean)
  const meanOf = (pts) => (pts.length ? pts.reduce((a, p) => a + p.v, 0) / pts.length : 0);
  const sumOf = (pts) => pts.reduce((a, p) => a + p.v, 0);
  for (const { metric, dim, series } of raw.values()) {
    if (metric !== 'DailyActiveUsers' && metric !== 'PeakConcurrentPlayers') continue;
    (refTotals[metric] ||= {})[dim] = new Map(series.map((s) => [s.key, meanOf(s.points)]));
  }
  const finish = (id, metric, dim, series, extra = {}) => {
    const additive = ADDITIVE.test(metric);
    const ref = additive ? null : (refTotals[RANK_BY(metric)] || {})[dim];
    const items = series.map((s) => ({ key: s.key, label: s.label, total: rnd(additive ? sumOf(s.points) : meanOf(s.points)), points: s.points }));
    items.sort((a, b) => (ref ? (ref.get(b.key) || 0) - (ref.get(a.key) || 0) : b.total - a.total));
    if (!items.length) return;
    explore.cards.push({ id, metric, dim, kind: 'daily', ...extra, items: items.slice(0, TOP_ITEMS) });
  };
  for (const [id, { metric, dim, series }] of raw) finish(id, metric, dim, series);
  for (const e of econRaw) finish(e.id, e.metric, e.dim, e.series, { currency: e.currency, flow: e.flow });

  // 5. session length buckets (last 7 days)
  {
    const r = await q({ metric: 'TotalSessionsEndedInBucket', granularity: 'None', breakdown: ['SessionTimeBucket'], startTime: daysAgo(7), endTime: end });
    if (!r.ok) errors['sessionBuckets'] = short(r.error);
    else explore.sessionBuckets = r.values.map((s) => ({ key: keyOf(s.breakdowns[0]), label: labelOf(s.breakdowns[0]), v: rnd(s.dataPoints[0] ? s.dataPoints[0].value : 0) }))
      .sort((a, b) => (parseFloat(a.key) || 0) - (parseFloat(b.key) || 0));
  }

  // 6. cohort retention: series b = days (or weeks) since install, time = cohort start
  async function cohort(metric, dim, gran, days) {
    const r = await q({ metric, granularity: gran, breakdown: [dim], startTime: daysAgo(days), endTime: end });
    if (!r.ok) { errors[`cohort|${metric}`] = short(r.error); return []; }
    const by = new Map();
    for (const s of r.values) {
      const n = Number(keyOf(s.breakdowns[0]));
      for (const p of s.dataPoints) {
        const c = day(p.time);
        if (!by.has(c)) by.set(c, []);
        by.get(c).push({ day: n, v: rnd(p.value) });
      }
    }
    return [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([c, points]) => ({ cohort: c, points: points.sort((a, b) => a.day - b.day) }));
  }
  explore.cohort.daily = await cohort('DailyCohortRetention', 'CohortDay', 'OneDay', 10);
  explore.cohort.weekly = await cohort('WeeklyCohortRetention', 'CohortWeek', 'OneWeek', 70);

  // 7. custom events (average value per user per day), first eventCap names
  const names = await dimensionValues({ metric: 'CustomEventAvgPerUserValue', dimensions: ['CustomEventName'], startTime: daysAgo(30), endTime: end });
  state.queries++;
  if (!names.ok) errors['customEventNames'] = short(names.error);
  else {
    const list = ((names.values[0] && names.values[0].values) || []).map((x) => x.value).slice(0, eventCap);
    log(`custom events: ${list.length} of ${((names.values[0] && names.values[0].values) || []).length}`);
    const out = new Array(list.length);
    await pool(list.map((name, i) => async () => {
      const r = await q({ metric: 'CustomEventAvgPerUserValue', granularity: 'OneDay', filter: [{ dimension: 'CustomEventName', values: [name], operation: 'In' }], startTime: daysAgo(CARD_DAYS), endTime: end });
      if (!r.ok) { errors[`event|${name}`] = short(r.error); return; }
      out[i] = { name, points: r.values[0] ? r.values[0].dataPoints.map((p) => ({ t: day(p.time), v: rnd(p.value) })) : [] };
    }));
    explore.customEvents = out.filter(Boolean);
  }

  // journeys: the catalog has no journey metrics for this game, so there is nothing to pull
  explore.journeys = [];

  const stats = { queries: state.queries, seconds: Math.round((Date.now() - started) / 1000), cards: explore.cards.length, failed: Object.keys(errors) };
  return { explore, stats };
}
