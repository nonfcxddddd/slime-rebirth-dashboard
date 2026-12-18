// Runs in GitHub Actions every 5 minutes (or locally for a test). Each run is one of two kinds:
//   quick run (most runs): takes the last published snapshot, refreshes Discord (server totals, last 24 hours)
//     and the game's players-now number, and republishes. No Roblox analytics calls, no history change.
//   full run (about once an hour, or when started by hand): pulls fresh data from Roblox and Discord,
//     adds it to the encrypted text history in history/ (a few times a day), and publishes.
// Either way it writes site/ = the dashboard page + data.enc (encrypted snapshot) for GitHub Pages.
// Needs env ROBLOX_API_KEY and DASHBOARD_PASSWORD. Logs only counts, never data: Actions logs are public.
// FULL=1 forces a full run. PREVIOUS_SNAPSHOT=<file> reads the last snapshot from a file (local tests).
// Side files: players.enc (player scan, from the players workflow) and explore.enc (daily full Roblox pull, from the
// deep workflow) arrive in scan/ through the Actions cache; when one is missing, the copy already on the site is kept.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDashboard, buildLive, funnelNames, funnelSteps, breakdownDaily, pool } from './collect.mjs';
import { publicStats } from './roblox.mjs';
import { collectEconomy, mergeEconomyHistory } from './economy.mjs';
import { saveRows, loadAll, row } from './store.mjs';
import { encryptText, decryptText } from './crypto.mjs';
import { discordEnabled, collectDiscord, discordDashboard, discordLive, discordHistoryRows, mergeHourly, mergeRecent, hourlyFromHistory, sampleOf, utcMidnight } from './discord.mjs';
import { daysAgo, isoDay } from './roblox.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const LAUNCH = '2026-10-25T00:00:00Z';
const HISTORY_HOURS = [2, 10, 18]; // UTC hours when the history files are updated
const FULL_EVERY_MS = 55 * 60e3;   // a run does the full Roblox pull when the last one is older than this
const HISTORY_MAX_GAP_MS = 9 * 36e5; // ...and saves history if the last save is older than this (a late run skipped a slot)

if (!PASSWORD) { console.error('DASHBOARD_PASSWORD is not set'); process.exit(1); }
if (!process.env.ROBLOX_API_KEY) { console.error('ROBLOX_API_KEY is not set'); process.exit(1); }

const t0 = Date.now();
const seriesFrom = new Date(Math.max(Date.parse(LAUNCH), Date.now() - 700 * 86400e3)).toISOString();
const historyDir = path.join(ROOT, 'history');
const hasHistory = fs.existsSync(historyDir) && fs.readdirSync(historyDir).some((f) => f.endsWith('.tsv.enc'));

const SIDE_FILES = ['players.enc', 'explore.enc'];
const SCAN_DIR = path.join(ROOT, process.env.SCAN_DIR || 'scan');
function siteUrl(file) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return null;
  const [owner, name] = repo.split('/');
  // The query string skips the CDN copy, so this is the file the last run published.
  return `https://${owner.toLowerCase()}.github.io/${name}/${file}?run=${Date.now()}`;
}

async function writeSite(snapshot) {
  fs.rmSync(SITE, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'public'), SITE, { recursive: true });
  const blob = encryptText(JSON.stringify(snapshot), PASSWORD);
  fs.writeFileSync(path.join(SITE, 'data.enc'), blob);
  const side = [];
  for (const file of SIDE_FILES) {
    const fresh = path.join(SCAN_DIR, file);
    if (fs.existsSync(fresh)) { fs.copyFileSync(fresh, path.join(SITE, file)); side.push(`${file} ${(fs.statSync(fresh).size / 1024).toFixed(0)} KB`); continue; }
    const url = siteUrl(file);
    if (!url) continue;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.startsWith('SLIMEENC1.')) continue;
      fs.writeFileSync(path.join(SITE, file), text);
      side.push(`${file} kept from the site`);
    } catch { /* not published yet */ }
  }
  console.log(`site: data.enc ${(blob.length / 1024).toFixed(0)} KB${side.length ? ', ' + side.join(', ') : ''}, built in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// The last published snapshot carries everything between runs (no commit every 5 minutes).
async function previousSnapshot() {
  try {
    if (process.env.PREVIOUS_SNAPSHOT) return JSON.parse(decryptText(fs.readFileSync(process.env.PREVIOUS_SNAPSHOT, 'utf8'), PASSWORD));
    const repo = process.env.GITHUB_REPOSITORY;
    if (!repo) return null;
    const [owner, name] = repo.split('/');
    // The query string skips the CDN copy, so this is the file the last run published.
    const res = await fetch(`https://${owner.toLowerCase()}.github.io/${name}/data.enc?run=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return JSON.parse(decryptText(await res.text(), PASSWORD));
  } catch { return null; } // none yet, or made with another password: do a full run
}
const prev = await previousSnapshot();
const prevRobloxAt = prev ? Date.parse(prev.robloxAt || '') : NaN;
const fullDue = process.env.FULL === '1' || process.env.FORCE_HISTORY === '1' || !hasHistory || !prev || !prev.dashboard
  || !Number.isFinite(prevRobloxAt) || Date.now() - prevRobloxAt >= FULL_EVERY_MS;

// ---- quick run: Discord + players now, on top of the last snapshot ----------------
if (!fullDue) {
  const prevDiscord = prev.dashboard.discord || null;
  const [stats, discordResult] = await Promise.all([
    publicStats().catch((e) => ({ error: e.message })),
    discordEnabled()
      ? collectDiscord({ sinceMs: Date.now() - 86400e3 }).then((fresh) => ({ fresh }), (error) => ({ error }))
      : Promise.resolve(null),
  ]);
  const game = Array.isArray(stats) ? stats[0] : null;
  if (game) prev.live = { ...(prev.live || {}), game, generatedAt: new Date().toISOString() };
  if (discordResult) {
    const fresh = discordResult.fresh;
    const d = discordLive({
      fresh, prev: prevDiscord, error: discordResult.error,
      hourly: mergeHourly(prevDiscord && prevDiscord.hourly, sampleOf(fresh)),
      recent: mergeRecent(prevDiscord && prevDiscord.recent, sampleOf(fresh)),
    });
    Object.assign(prev.dashboard.breakdowns ||= {}, d.breakdowns);
    prev.dashboard.discord = d.discord;
  }
  console.log(`quick run (full Roblox pull ${Math.round((Date.now() - prevRobloxAt) / 60e3)} min ago): players now ${game ? 'ok' : 'failed'}; `
    + (discordResult ? (discordResult.fresh ? `discord ${discordResult.fresh.requests} requests` : `discord failed (${discordResult.error.message})`) : 'discord not set up'));
  prev.generatedAt = new Date().toISOString();
  await writeSite(prev);
  process.exit(0);
}
console.log(`full run${prev ? '' : ' (no earlier snapshot to build on)'}`);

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

const economyJob = collectEconomy().catch((e) => ({ economy: { errors: { all: e.message } }, rows: [] }));
const [dashboard, live, discordResult, economyResult] = await Promise.all([buildDashboard(30, { seriesFrom }), buildLive(), discordJob, economyJob]);
const ecoErrors = Object.keys((economyResult.economy && economyResult.economy.errors) || {});
console.log(`economy: ${(economyResult.economy.currencies || []).length} currencies, ${economyResult.rows.length} history rows${ecoErrors.length ? ', failed: ' + ecoErrors.join(', ') : ''}`);
const discordFresh = discordResult && discordResult.fresh;
if (discordResult) {
  console.log(discordFresh
    ? `discord: ${discordFresh.requests} requests${discordBackfill ? ' (first 60-day read)' : ''}${discordFresh.notes.length ? '; notes: ' + discordFresh.notes.join('; ') : ''}`
    : `discord: failed (${discordResult.error.message})`);
} else console.log('discord: not set up (no DISCORD_BOT_TOKEN)');

// Discord checks: hourly points come from history + the last snapshot; the last 48 hours of checks from the snapshot.
const prevDiscord = (prev && prev.dashboard && prev.dashboard.discord) || null;
const discordHourly = discordResult ? mergeHourly(hourlyFromHistory(historyBefore), prevDiscord && prevDiscord.hourly, sampleOf(discordFresh)) : [];
const discordRecent = discordResult ? mergeRecent(prevDiscord && prevDiscord.recent, sampleOf(discordFresh)) : [];
const failed = Object.keys(dashboard.errors);
console.log(`fetched: ${Object.keys(dashboard.series).length} series, ${failed.length} failed${failed.length ? ' (' + failed.join(', ') + ')' : ''}`);
if (!dashboard.series.DailyActiveUsers || !dashboard.series.DailyActiveUsers.length) {
  console.error('No data came back from Roblox. Check that ROBLOX_API_KEY is valid and has universe-analytics read access.');
  process.exit(1);
}

// ---- history ------------------------------------------------------------
const backfill = !hasHistory;
const prevHistoryAt = prev ? Date.parse(prev.historyAt || '') : NaN;
const doHistory = backfill || discordBackfill && !!discordFresh || process.env.FORCE_HISTORY === '1' || HISTORY_HOURS.includes(new Date().getUTCHours())
  || Number.isFinite(prevHistoryAt) && Date.now() - prevHistoryAt >= HISTORY_MAX_GAP_MS;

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
  rows.push(...economyResult.rows.map((r) => row(r.type, r.time, r.key, String(r.value))));

  const changed = saveRows(rows, PASSWORD);
  console.log(`history: ${rows.length} rows checked${backfill ? ' (first full backfill)' : ''}, months changed: ${changed.join(', ') || 'none'}`);
} else {
  console.log('history: not due this hour');
}

// ---- merge history into the page's daily series (keeps data Roblox no longer serves, e.g. performance > 28 days) ----
const history = loadAll(PASSWORD);
const fromHistory = {};
for (const r of history) {
  if (r.type !== 'd' || r.key.startsWith('Econ')) continue; // the economy keeps its own daily lists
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
  const d = discordDashboard({ fresh: discordFresh, historyRows: history, hourly: discordHourly, recent: discordRecent, prev: prevDiscord, error: discordResult.error });
  Object.assign(dashboard.series, d.series);
  Object.assign(dashboard.breakdowns, d.breakdowns);
  dashboard.discord = d.discord;
} else {
  dashboard.discord = { status: 'off' };
}

// ---- economy: fresh 30 days + history ----------------------------------------
dashboard.economy = mergeEconomyHistory(economyResult.economy, history);

// ---- site -----------------------------------------------------------------
const nowIso = new Date().toISOString();
const historyAt = doHistory ? nowIso : (prev && prev.historyAt) || null;
await writeSite({ version: 1, generatedAt: nowIso, robloxAt: nowIso, historyAt, dashboard, live: { ...live, log: [] } });
