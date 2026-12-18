// Builds the data bundles the dashboard page reads.
import { queryMetric, dimensionValues, getJson, publicStats, daysAgo, UNIVERSE_ID } from './roblox.mjs';

// Runs async jobs with a small concurrency so we stay under the API rate limit.
async function pool(jobs, size = 2) {
  const out = new Array(jobs.length);
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); }
  }));
  return out;
}

const pts = (r) => (r.ok && r.values[0] ? r.values[0].dataPoints.map((p) => ({ t: p.time.slice(0, 10), v: p.value })) : []);
const hourPts = (r) => (r.ok && r.values[0] ? r.values[0].dataPoints.map((p) => ({ t: p.time, v: p.value })) : []);

// Daily series shown on the page. maxDays = how far back Roblox keeps that metric.
export const DAILY = [
  // players
  ['DailyActiveUsers'], ['MonthlyActiveUsers'], ['Visits'], ['AveragePlayTimeMinutesPerDAU'],
  ['AverageSessionLengthMinutes'], ['TotalPlayTimeHours'], ['DauMauStickiness'],
  ['ForwardD1Retention'], ['ForwardD7Retention'], ['ForwardD30Retention'],
  // money
  ['DailyRevenue'], ['PayingUsers'], ['PayingUsersCVR'], ['AverageRevenuePerPayingUser'], ['AverageRevenuePerUser'],
  // acquisition
  ['UniqueUsersWithImpressions'], ['UniqueUsersWithClicks'], ['UniqueUsersWithPlaySessions'],
  ['ClickCVR'], ['ImpressionCVR'], ['QualifiedEndToEndCVR'],
  ['RFYPlayThroughRate'], ['RFYD1Playtime'], ['RFYD2To7PlayDays'],
  ['ThumbnailImpressions', 27], ['ThumbnailQualifiedPTR', 27],
  ['SponsoredAdsImpressions'], ['SponsoredAdsClicks'], ['SponsoredAdsSpendUsd'],
  // performance
  ['ClientCrashRate15m', 27], ['ClientFpsAvg', 27], ['ServerFrameRateAvg', 27], ['OomUnexpectedExits', 27],
  ['ClientMemoryUsagePercentageAvg', 27], ['PeakConcurrentPlayers', 27], ['ServerCrashCount', 27],
  ['MatchmakingSignalsEstimatePingAvg'],
  // safety
  ['TotalAbuseReports'], ['UniqueAbuseReportSubmittersPer1000PlaytimeHours'],
];

// Metrics Roblox can rank against similar games (percentile).
export const SCORECARD = [
  'ForwardD1Retention', 'ForwardD7Retention', 'ForwardD30Retention', 'AveragePlayTimeMinutesPerDAU',
  'AverageSessionLengthMinutes', 'DauMauStickiness', 'PayingUsersCVR', 'AverageRevenuePerPayingUser',
  'AverageRevenuePerUser', 'ClickCVR', 'QualifiedEndToEndCVR', 'ClientCrashRate15m', 'ClientFpsAvg',
  'DailyActiveUsers', 'RFYPlayThroughRate',
];

async function breakdownTotals(metric, dim, days, limit) {
  const r = await queryMetric({ metric, granularity: 'None', breakdown: [dim], startTime: daysAgo(days), endTime: daysAgo(0), limit });
  if (!r.ok) return { error: r.error, items: [] };
  const items = r.values.map((s) => ({
    key: s.breakdowns[0] ? s.breakdowns[0].value : '?',
    label: s.breakdowns[0] ? s.breakdowns[0].displayValue || s.breakdowns[0].value : '?',
    v: s.dataPoints[0] ? s.dataPoints[0].value : 0,
  })).sort((a, b) => b.v - a.v);
  return { items };
}

async function breakdownSeries(metric, dim, days) {
  const r = await queryMetric({ metric, granularity: 'OneDay', breakdown: [dim], startTime: daysAgo(days), endTime: daysAgo(0) });
  if (!r.ok) return { error: r.error, series: [] };
  return {
    series: r.values.map((s) => ({
      key: s.breakdowns[0] ? s.breakdowns[0].value : '?',
      label: s.breakdowns[0] ? s.breakdowns[0].displayValue || s.breakdowns[0].value : '?',
      points: s.dataPoints.map((p) => ({ t: p.time.slice(0, 10), v: p.value })),
    })),
  };
}

async function scorecard(metric) {
  const r = await getJson(`/universe-analytics-insights/v2/universes/${UNIVERSE_ID}/insights/benchmark-scorecard?metric=${metric}`);
  const j = r.json || {};
  if (r.status !== 200 || !j.availableBenchmarks || !j.availableBenchmarks.length) return null;
  const sim = j.availableBenchmarks.find((b) => b.benchmarkType === 'BENCHMARK_TYPE_SIMILARITY');
  const gen = j.availableBenchmarks.find((b) => b.benchmarkType === 'BENCHMARK_TYPE_GENRE');
  const pick = (b) => b && { percentile: b.currentPercentile, p50: b.percentileMap && b.percentileMap['50'], p90: b.percentileMap && b.percentileMap['90'], genre: b.genre };
  return { date: (j.metricTime || '').slice(0, 10), value: j.currentValue, change: j.percentChange, similar: pick(sim), genre: pick(gen) };
}

export async function funnelNames() {
  const names = await dimensionValues({ metric: 'FunnelUserTotalCount', dimensions: ['FunnelName'], startTime: daysAgo(90), endTime: daysAgo(0) });
  if (!names.ok) return { error: names.error, list: [] };
  return { list: ((names.values[0] && names.values[0].values) || []).map((x) => x.value) };
}

// Users who reached each step of one funnel between startTime and endTime.
export async function funnelSteps(name, startTime, endTime) {
  const r = await queryMetric({
    metric: 'FunnelUserTotalCount', granularity: 'None', breakdown: ['FunnelStep'],
    filter: [{ dimension: 'FunnelName', values: [name], operation: 'In' }], startTime, endTime,
  });
  if (!r.ok) return { name, error: r.error, steps: [] };
  const steps = r.values.map((s) => ({
    step: s.breakdowns[0] ? s.breakdowns[0].value : '?',
    label: s.breakdowns[0] ? s.breakdowns[0].displayValue || s.breakdowns[0].value : '?',
    users: s.dataPoints[0] ? s.dataPoints[0].value : 0,
  })).sort((a, b) => (parseFloat(a.step) || 0) - (parseFloat(b.step) || 0));
  return { name, steps };
}

async function funnels() {
  const names = await funnelNames();
  if (names.error) return { error: names.error, list: [] };
  return { list: await pool(names.list.map((name) => () => funnelSteps(name, daysAgo(30), daysAgo(0))), 2) };
}

// One value per day per dimension value, for the long-term history.
export async function breakdownDaily(metric, dim, startTime) {
  const r = await queryMetric({ metric, granularity: 'OneDay', breakdown: [dim], startTime, endTime: daysAgo(0) });
  if (!r.ok) return { error: r.error, rows: [] };
  const rows = [];
  for (const s of r.values) {
    const b = s.breakdowns[0];
    if (!b) continue;
    for (const p of s.dataPoints) rows.push({ t: p.time.slice(0, 10), value: b.value, label: b.displayValue || '', v: p.value });
  }
  return { rows };
}
export { pool };

// opts.seriesFrom (ISO date): fetch the daily series from that date instead of `days` back
// (breakdowns, funnels and scorecards still cover `days`).
export async function buildDashboard(days = 30, opts = {}) {
  const started = Date.now();
  const errors = {};
  const series = {};
  const dailyJobs = DAILY.map(([metric, maxDays]) => async () => {
    const start = maxDays ? daysAgo(Math.min(opts.seriesFrom ? maxDays : days, maxDays)) : (opts.seriesFrom || daysAgo(days));
    const r = await queryMetric({ metric, granularity: 'OneDay', startTime: start, endTime: daysAgo(0) });
    if (!r.ok) errors[metric] = r.error;
    series[metric] = pts(r);
  });
  await pool(dailyJobs, 2);

  const [newVsReturning, byPlatform, byCountry, byAge, bySource, revBySource, topProducts, d1ByPlatform] = await pool([
    () => breakdownSeries('DailyActiveUsers', 'IsNewUser', days),
    () => breakdownTotals('DailyActiveUsers', 'Platform', Math.min(days, 7)),
    () => breakdownTotals('DailyActiveUsers', 'Country', Math.min(days, 7), 10),
    () => breakdownTotals('DailyActiveUsers', 'AgeGroupV2', Math.min(days, 7)),
    () => breakdownTotals('UniqueUsersWithPlaySessions', 'AcquisitionSource', days),
    () => breakdownTotals('DailyRevenue', 'RevenueSource', days),
    () => breakdownTotals('ItemMonetizationRevenue', 'ProductKey', days, 12),
    () => breakdownSeries('ForwardD1Retention', 'Platform', Math.min(days, 14)),
  ], 2);

  const cards = {};
  await pool(SCORECARD.map((m) => async () => { const c = await scorecard(m); if (c) cards[m] = c; }), 3);

  const fun = await funnels();

  return {
    generatedAt: new Date().toISOString(),
    tookMs: Date.now() - started,
    universeId: UNIVERSE_ID,
    range: { days, start: daysAgo(days).slice(0, 10), end: daysAgo(1).slice(0, 10) },
    series,
    breakdowns: { newVsReturning, byPlatform, byCountry, byAge, bySource, revBySource, topProducts, d1ByPlatform },
    scorecards: cards,
    funnels: fun,
    errors,
  };
}

// Near-real-time numbers: players online now, and the last 48 h at 30-min / 1-h steps.
export async function buildLive() {
  const [stats, ccu, robux] = await Promise.all([
    publicStats().catch((e) => ({ error: e.message })),
    queryMetric({ metric: 'PeakConcurrentPlayers', granularity: 'HalfHour', startTime: daysAgo(2), endTime: new Date(Date.now() + 3600e3).toISOString() }),
    queryMetric({ metric: 'ItemMonetizationRevenue', granularity: 'OneHour', startTime: daysAgo(2), endTime: new Date(Date.now() + 3600e3).toISOString() }),
  ]);
  const game = Array.isArray(stats) ? stats[0] : null;
  return {
    generatedAt: new Date().toISOString(),
    game,
    ccu48h: hourPts(ccu),
    robux48h: hourPts(robux),
    errors: { ccu: ccu.ok ? undefined : ccu.error, robux: robux.ok ? undefined : robux.error, stats: game ? undefined : stats.error },
  };
}
