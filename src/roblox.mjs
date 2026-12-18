// Roblox data client: Open Cloud Analytics API (needs ROBLOX_API_KEY) + public game stats (no key).
// The API key is read from ../.env and only ever sent to apis.roblox.com.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* env may come from the shell */ }

export const UNIVERSE_ID = process.env.UNIVERSE_ID || '10772985974';
const API = 'https://apis.roblox.com';

function key() {
  const k = (process.env.ROBLOX_API_KEY || '').trim();
  if (!k) throw new Error('ROBLOX_API_KEY is empty in .env');
  return k;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Roblox allows 30 analytics queries per minute per key owner: space them out (shared by this process).
const QUERY_GAP_MS = 2200;
let nextQueryAt = 0;
async function paceQuery(urlPath) {
  if (!urlPath.startsWith('/analytics-query-api/v1/universes/') || urlPath.includes('/operations/')) return;
  const now = Date.now();
  const at = Math.max(now, nextQueryAt);
  nextQueryAt = at + QUERY_GAP_MS;
  if (at > now) await sleep(at - now);
}

async function call(method, urlPath, body) {
  for (let attempt = 0; attempt < 8; attempt++) {
    await paceQuery(urlPath);
    const res = await fetch(API + urlPath, {
      method,
      headers: { 'x-api-key': key(), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      const ra = Number(res.headers.get('retry-after'));
      await sleep(ra > 0 ? ra * 1000 : Math.min(60000, 5000 * 2 ** attempt));
      continue;
    }
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
    return { status: res.status, json };
  }
  return { status: 429, json: { error: { message: 'rate limited' } } };
}

// Runs a metrics query and polls the long-running operation until done.
export async function queryMetric({ metric, granularity = 'OneDay', startTime, endTime, breakdown, filter, limit }) {
  const body = { metric, granularity, startTime, endTime };
  if (breakdown) body.breakdown = breakdown;
  if (filter) body.filter = filter;
  if (limit) body.limit = limit;
  let { status, json } = await call('POST', `/analytics-query-api/v1/universes/${UNIVERSE_ID}/metrics`, body);
  for (let i = 0; i < 30 && json && json.done === false && json.path; i++) {
    await sleep(1500);
    ({ status, json } = await call('GET', `/analytics-query-api/${json.path}`));
  }
  if (status >= 400 || json.error) {
    const err = json.error || json;
    return { ok: false, status, error: err.message || JSON.stringify(err).slice(0, 300), code: err.code };
  }
  return { ok: true, values: (json.response && json.response.values) || [] };
}

export async function dimensionValues({ metric, dimensions, startTime, endTime }) {
  let { status, json } = await call('POST', `/analytics-query-api/v1/universes/${UNIVERSE_ID}/dimension-values`,
    { metric, dimensions, startTime, endTime });
  for (let i = 0; i < 30 && json && json.done === false && json.path; i++) {
    await sleep(1500);
    ({ status, json } = await call('GET', `/analytics-query-api/${json.path}`));
  }
  if (status >= 400 || json.error) return { ok: false, status, error: (json.error && json.error.message) || JSON.stringify(json).slice(0, 300) };
  return { ok: true, values: (json.response && json.response.values) || [] };
}

export async function getJson(urlPath) {
  return call('GET', urlPath);
}

export async function postJson(urlPath, body) {
  return call('POST', urlPath, body);
}

// Public stats: no key, works for anyone.
export async function publicStats(universeIds = [UNIVERSE_ID]) {
  const ids = universeIds.join(',');
  const [games, votes] = await Promise.all([
    fetch(`https://games.roblox.com/v1/games?universeIds=${ids}`).then((r) => r.json()),
    fetch(`https://games.roblox.com/v1/games/votes?universeIds=${ids}`).then((r) => r.json()),
  ]);
  return (games.data || []).map((g) => {
    const v = (votes.data || []).find((x) => x.id === g.id) || {};
    return {
      universeId: g.id, rootPlaceId: g.rootPlaceId, name: g.name, playing: g.playing, visits: g.visits,
      favorites: g.favoritedCount, upVotes: v.upVotes, downVotes: v.downVotes, created: g.created, updated: g.updated,
    };
  });
}

export function isoDay(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x.toISOString().replace('.000Z', 'Z');
}
export function daysAgo(n) {
  return isoDay(Date.now() - n * 86400000);
}
