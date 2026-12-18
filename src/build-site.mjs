// Runs in GitHub Actions every hour (or locally for a test):
//   1. pulls fresh data from Roblox,
//   2. adds it to the encrypted text history in history/ (a few times a day),
//   3. writes site/ = the dashboard page + data.enc (encrypted snapshot) for GitHub Pages.
// Needs env ROBLOX_API_KEY and DASHBOARD_PASSWORD. Logs only counts, never data: Actions logs are public.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDashboard, buildLive, funnelNames, funnelSteps, breakdownDaily, pool } from './collect.mjs';
import { saveRows, loadAll, row } from './store.mjs';
import { encryptText, decryptText } from './crypto.mjs';
import { discordEnabled, collectDiscord, discordDashboard, discordHistoryRows, mergeHourly, hourlyFromHistory, sampleOf, utcMidnight } from './discord.mjs';
import { daysAgo, isoDay } from './roblox.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const LAUNCH = '2026-10-25T00:00:00Z';
const HISTORY_HOURS = [2, 10, 18]; // UTC hours when the history files are updated

if (!PASSWORD) { console.error('DASHBOARD_PASSWORD is not set'); process.exit(1); }
if (!process.env.ROBLOX_API_KEY) { console.error('ROBLOX_API_KEY is not set'); process.exit(1); }

const t0 = Date.now();
const seriesFrom = new Date(Math.max(Date.parse(LAUNCH), Date.now() - 700 * 86400e3)).toISOString();

// Discord runs alongside Roblox (different API). The first run reads 60 days back, later runs 8 days.
let historyBefore;
try { historyBefore = loadAll(PASSWORD); } catch {
  console.error('The files in history/ were encrypted with a different DASHBOARD_PASSWORD, so they cannot be opened.');
  console.error('Set the old password again, or delete history/ in the repo to start a new history with the new password.');
  process.exit(1);
}
const discordBackfill = discordEnabled() && !historyBefore.some((r) => r.type === 'd' && r.key === 'DiscordMessages');
const discordJob = discordEnabled()
  ? collectDiscord({ sinceMs: utcMidnight(Date.now()) - (discordBackfill ? 60 : 8) * 86400e3, maxPagesPerChannel: discordBackfill ? 300 : 60 })
    .then((fresh) => ({ fresh }), (error) => ({ error }))
  : Promise.resolve(null);

const [dashboard, live, discordResult] = await Promise.all([buildDashboard(30, { seriesFrom }), buildLive(), discordJob]);
const discordFresh = discordResult && discordResult.fresh;
if (discordResult) {
  console.log(discordFresh
    ? `discord: ${discordFresh.requests} requests${discordBackfill ? ' (first 60-day read)' : ''}${discordFresh.notes.length ? '; notes: ' + discordFresh.notes.join('; ') : ''}`
    : `discord: failed (${discordResult.error.message})`);
} else console.log('discord: not set up (no DISCORD_BOT_TOKEN)');

// Hourly Discord checks: the last published snapshot carries them between runs (no commit every hour).
async function previousHourly() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return [];
  const [owner, name] = repo.split('/');
  try {
    const res = await fetch(`https://${owner.toLowerCase()}.github.io/${name}/data.enc`, { cache: 'no-store' });
    if (!res.ok) return [];
    const snap = JSON.parse(decryptText(await res.text(), PASSWORD));
    return (snap.dashboard && snap.dashboard.discord && snap.dashboard.discord.hourly) || [];
  } catch { return []; }
}
const discordHourly = discordResult ? mergeHourly(hourlyFromHistory(historyBefore), await previousHourly(), sampleOf(discordFresh)) : [];
const failed = Object.keys(dashboard.errors);
console.log(`fetched: ${Object.keys(dashboard.series).length} series, ${failed.length} failed${failed.length ? ' (' + failed.join(', ') + ')' : ''}`);
if (!dashboard.series.DailyActiveUsers || !dashboard.series.DailyActiveUsers.length) {
  console.error('No data came back from Roblox. Check that ROBLOX_API_KEY is valid and has universe-analytics read access.');
  process.exit(1);
}

// ---- history ------------------------------------------------------------
const historyDir = path.join(ROOT, 'history');
const backfill = !fs.existsSync(historyDir) || !fs.readdirSync(historyDir).some((f) => f.endsWith('.tsv.enc'));
const doHistory = backfill || discordBackfill && !!discordFresh || process.env.FORCE_HISTORY === '1' || HISTORY_HOURS.includes(new Date().getUTCHours());

if (doHistory) {
  const rows = [];
  const since = backfill ? LAUNCH.slice(0, 10) : daysAgo(35).slice(0, 10);
  for (const [metric, pts] of Object.entries(dashboard.series)) {
    for (const p of pts) if (p.t >= since) rows.push(row('d', p.t, metric, p.v));
  }
  for (const [metric, c] of Object.entries(dashboard.scorecards)) {
    const s = c.similar || {}, g = c.genre || {};
    rows.push(row('s', c.date, metric, [c.value, s.percentile, s.p50, s.p90, g.percentile, g.p50].map((x) => (x == null ? '' : x)).join(';')));
  }
  for (const p of live.ccu48h) rows.push(row('i', p.t.slice(0, 16) + 'Z', 'PeakConcurrentPlayers', p.v));
  for (const p of live.robux48h) rows.push(row('i', p.t.slice(0, 16) + 'Z', 'ItemMonetizationRevenue', p.v));

  const breakdowns = [
    ['DailyActiveUsers', 'Platform'], ['DailyActiveUsers', 'Country'], ['DailyActiveUsers', 'AgeGroupV2'],
    ['DailyActiveUsers', 'IsNewUser'], ['UniqueUsersWithPlaySessions', 'AcquisitionSource'],
    ['DailyRevenue', 'RevenueSource'], ['ItemMonetizationRevenue', 'ProductKey'], ['ForwardD1Retention', 'Platform'],
  ];
  const bStart = backfill ? LAUNCH : daysAgo(35);
  const labels = new Map();
  await pool(breakdowns.map(([metric, dim]) => async () => {
    const r = await breakdownDaily(metric, dim, bStart);
    for (const x of r.rows) {
      rows.push(row('b', x.t, `${metric}|${dim}|${x.value}`, x.v));
      if (x.label && x.label !== x.value) labels.set(`${dim}|${x.value}`, x.label);
    }
  }), 2);
  const today = isoDay(Date.now()).slice(0, 10);
  for (const [k, label] of labels) rows.push(row('l', today, k, label)); // display names, e.g. product names

  // Funnels only answer for a whole range, so ask one day at a time.
  const names = await funnelNames();
  const funnelDays = backfill ? 14 : 3;
  const jobs = [];
  for (let d = 1; d <= funnelDays; d++) {
    for (const name of names.list || []) {
      jobs.push(async () => {
        const f = await funnelSteps(name, daysAgo(d), daysAgo(d - 1));
        const day = daysAgo(d).slice(0, 10);
        for (const s of f.steps) rows.push(row('f', day, `${name}|${s.step}|${s.label}`, s.users));
      });
    }
  }
  await pool(jobs, 2);

  if (discordResult) rows.push(...discordHistoryRows(discordFresh, discordHourly, row));

  const changed = saveRows(rows, PASSWORD);
  console.log(`history: ${rows.length} rows checked${backfill ? ' (first full backfill)' : ''}, months changed: ${changed.join(', ') || 'none'}`);
} else {
  console.log('history: not due this hour');
}

// ---- merge history into the page's daily series (keeps data Roblox no longer serves, e.g. performance > 28 days) ----
const history = loadAll(PASSWORD);
const fromHistory = {};
for (const r of history) {
  if (r.type !== 'd') continue;
  (fromHistory[r.key] ||= new Map()).set(r.time, Number(r.value));
}
for (const [metric, byDate] of Object.entries(fromHistory)) {
  const merged = new Map(byDate);
  for (const p of dashboard.series[metric] || []) merged.set(p.t, p.v); // fresh values win
  dashboard.series[metric] = [...merged.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([t, v]) => ({ t, v }));
}

// New vs returning players: extend the 30-day breakdown with the daily history.
const nv = dashboard.breakdowns.newVsReturning;
if (nv && nv.series) {
  const hist = {};
  for (const r of history) {
    if (r.type !== 'b' || !r.key.startsWith('DailyActiveUsers|IsNewUser|')) continue;
    (hist[r.key.split('|')[2]] ||= new Map()).set(r.time, Number(r.value));
  }
  for (const s of nv.series) {
    const merged = new Map(hist[s.key] || []);
    for (const p of s.points) merged.set(p.t, p.v);
    s.points = [...merged.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([t, v]) => ({ t, v }));
  }
}

// ---- Discord: history + this run's counts -----------------------------------
if (discordResult) {
  const d = discordDashboard({ fresh: discordFresh, historyRows: history, hourly: discordHourly, error: discordResult.error });
  Object.assign(dashboard.series, d.series);
  Object.assign(dashboard.breakdowns, d.breakdowns);
  dashboard.discord = d.discord;
} else {
  dashboard.discord = { status: 'off' };
}

// ---- site -----------------------------------------------------------------
fs.rmSync(SITE, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), SITE, { recursive: true });
const snapshot = { version: 1, generatedAt: new Date().toISOString(), dashboard, live: { ...live, log: [] } };
const blob = encryptText(JSON.stringify(snapshot), PASSWORD);
fs.writeFileSync(path.join(SITE, 'data.enc'), blob);
console.log(`site: data.enc ${(blob.length / 1024).toFixed(0)} KB, built in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
