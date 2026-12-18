// Slime Rebirth analytics dashboard: local web server (no packages needed).
// Run:  node server.mjs   then open http://localhost:5177
// Listens on 127.0.0.1 only, so the API key and data never leave this PC except to apis.roblox.com.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDashboard, buildLive } from './src/collect.mjs';
import { publicStats } from './src/roblox.mjs';
import { discordEnabled, collectDiscord, discordDashboard, guildNow, mergeHourly, sampleOf, utcMidnight } from './src/discord.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const CACHE = path.join(ROOT, 'data', 'cache');
const LIVE_LOG = path.join(ROOT, 'data', 'live-log.jsonl');
const PORT = Number(process.env.PORT) || 5177;
const DASH_TTL = 30 * 60e3; // daily metrics change slowly
const LIVE_TTL = 60e3;
fs.mkdirSync(CACHE, { recursive: true });

// ---- caches -------------------------------------------------------------
const dash = new Map(); // days -> { at, data, pending }
function readDisk(days) {
  try { return JSON.parse(fs.readFileSync(path.join(CACHE, `dashboard-${days}.json`), 'utf8')); } catch { return null; }
}
function refreshDash(days) {
  const entry = dash.get(days) || {};
  if (entry.pending) return entry.pending;
  entry.pending = buildDashboard(days).then((data) => {
    fs.writeFileSync(path.join(CACHE, `dashboard-${days}.json`), JSON.stringify(data));
    dash.set(days, { at: Date.now(), data });
    console.log(`[dashboard ${days}d] refreshed in ${(data.tookMs / 1000).toFixed(1)}s, errors: ${Object.keys(data.errors).length}`);
    return data;
  }).catch((e) => { console.error('[dashboard] failed:', e.message); entry.pending = null; throw e; });
  dash.set(days, entry);
  return entry.pending;
}
async function getDash(days, force) {
  let entry = dash.get(days);
  if (!entry || !entry.data) {
    const disk = readDisk(days);
    if (disk) { entry = { at: Date.parse(disk.generatedAt), data: disk }; dash.set(days, entry); }
  }
  const fresh = entry && entry.data && Date.now() - entry.at < DASH_TTL;
  if (entry && entry.data && !force) {
    if (!fresh) refreshDash(days).catch(() => {}); // serve old data now, refresh in background
    return { ...entry.data, stale: !fresh };
  }
  return refreshDash(days);
}

let live = null;
async function getLive() {
  if (live && Date.now() - live.at < LIVE_TTL) return live.data;
  const data = await buildLive();
  data.log = readLiveLog();
  live = { at: Date.now(), data };
  return data;
}

// ---- Discord (only when DISCORD_BOT_TOKEN is in .env) --------------------------
const DISCORD_LOG = path.join(ROOT, 'data', 'discord-log.jsonl');
const DISCORD_TTL = 10 * 60e3;
let discordCache = null; // { at, sinceDays, fresh }
function readDiscordLog() {
  try { return fs.readFileSync(DISCORD_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; }
}
async function getDiscord(days) {
  if (!discordEnabled()) return { series: {}, breakdowns: {}, discord: { status: 'off' } };
  const sinceDays = Math.min(Math.max(days, 8), 30);
  let fresh = null, error = null;
  if (discordCache && discordCache.sinceDays >= sinceDays && Date.now() - discordCache.at < DISCORD_TTL) fresh = discordCache.fresh;
  else {
    try {
      fresh = await collectDiscord({ sinceMs: utcMidnight(Date.now()) - sinceDays * 86400e3 });
      discordCache = { at: Date.now(), sinceDays, fresh };
      fs.appendFileSync(DISCORD_LOG, JSON.stringify(sampleOf(fresh)[0]) + '\n');
      console.log(`[discord] ${fresh.requests} requests${fresh.notes.length ? ' · ' + fresh.notes.join('; ') : ''}`);
    } catch (e) { error = e; console.error('[discord]', e.message); }
  }
  const cutoff = Date.now() - days * 86400e3;
  const hourly = mergeHourly(readDiscordLog()).filter((p) => Date.parse(p.t) >= cutoff);
  return discordDashboard({ fresh, hourly, error });
}
async function sampleDiscord() {
  try {
    const g = await guildNow();
    fs.appendFileSync(DISCORD_LOG, JSON.stringify({ t: g.at, members: g.members, online: g.online }) + '\n');
  } catch (e) { console.error('[discord sample]', e.message); }
}
if (discordEnabled()) { sampleDiscord(); setInterval(sampleDiscord, 30 * 60e3); }

// ---- per-minute log of players online (public number, no key) -----------
function readLiveLog() {
  try {
    const cutoff = Date.now() - 48 * 3600e3;
    return fs.readFileSync(LIVE_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => Date.parse(x.t) >= cutoff);
  } catch { return []; }
}
async function sampleLive() {
  try {
    const [g] = await publicStats();
    if (g) fs.appendFileSync(LIVE_LOG, JSON.stringify({ t: new Date().toISOString(), playing: g.playing, visits: g.visits, favorites: g.favorites }) + '\n');
  } catch (e) { console.error('[live sample]', e.message); }
}
sampleLive();
setInterval(sampleLive, 60e3);

// ---- http -----------------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/api/dashboard') {
      const days = [7, 30, 60, 90].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
      const [d, dc] = await Promise.all([getDash(days, url.searchParams.get('refresh') === '1'), getDiscord(days)]);
      return send(res, 200, { ...d, series: { ...d.series, ...dc.series }, breakdowns: { ...d.breakdowns, ...dc.breakdowns }, discord: dc.discord });
    }
    if (url.pathname === '/api/live') return send(res, 200, await getLive());
    // static files from /public only
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.resolve(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: 'not found' });
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Slime dashboard: http://localhost:${PORT}`);
  if (!readDisk(30)) refreshDash(30).catch(() => {}); // warm the default view on first start
});
