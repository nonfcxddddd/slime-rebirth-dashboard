// Community Discord stats through a read-only bot (REST only, no always-on connection).
// Needs env DISCORD_BOT_TOKEN. DISCORD_GUILD_ID is optional while the bot is in a single server.
// Privacy: message text and user ids are only held in memory to count them; nothing but counts,
// channel names and server totals is returned, stored or logged.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* env may come from the shell */ }

const API = 'https://discord.com/api/v10';
const DAY = 86400e3;
const EPOCH = 1420070400000n; // Discord ids start counting here
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const token = () => (process.env.DISCORD_BOT_TOKEN || '').trim();
export const discordEnabled = () => !!token();

export const idFromMs = (ms) => ((BigInt(Math.floor(ms)) - EPOCH) << 22n).toString();
export const msFromId = (id) => Number((BigInt(id) >> 22n) + EPOCH);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export const utcMidnight = (ms) => Math.floor(ms / DAY) * DAY;

let requests = 0;
async function dc(pathname) {
  for (let attempt = 0; attempt < 8; attempt++) {
    requests++;
    const res = await fetch(API + pathname, {
      headers: { Authorization: `Bot ${token()}`, 'User-Agent': 'DiscordBot (https://github.com, 1.0)' },
    });
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      await sleep((Number(j.retry_after) || Number(res.headers.get('retry-after')) || 1) * 1000 + 250);
      continue;
    }
    if (res.status >= 500) { await sleep(1000 * 2 ** attempt); continue; }
    if (res.headers.get('x-ratelimit-remaining') === '0') await sleep(Number(res.headers.get('x-ratelimit-reset-after') || 1) * 1000 + 100);
    if (!res.ok) {
      const err = new Error(`Discord ${res.status} on ${pathname.split('?')[0].replace(/\d{15,}/g, ':id')}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }
  throw new Error('Discord kept rate-limiting');
}

async function pool(jobs, size) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => {
    while (i < jobs.length) await jobs[i++]();
  }));
}

async function resolveGuild() {
  if (process.env.DISCORD_GUILD_ID) return process.env.DISCORD_GUILD_ID.trim();
  const list = await dc('/users/@me/guilds?limit=200');
  if (list.length === 1) return list[0].id;
  const slime = list.filter((g) => /slime/i.test(g.name));
  if (slime.length === 1) return slime[0].id;
  throw new Error(list.length ? `the bot is in ${list.length} servers: set DISCORD_GUILD_ID` : 'the bot has not been added to a server yet');
}

const TEXT = new Set([0, 5]);        // text, announcement
const FORUM = new Set([15, 16]);     // forum, media
const PEOPLE_TYPES = new Set([0, 19]); // normal message, reply (skips join/pin/boost system lines)
const USER_JOIN = 7;                 // the line Discord posts in the system channel when someone joins
const BIG = (id) => BigInt(id || 0);

// Counts everything from `sinceMs` (a UTC midnight for daily counts) up to now.
// Returns { guild, days: {day: {messages, active, joins}}, channelDays: {channelId: {day: n}},
//           forumPostDays: {channelId: {day: n}}, channelNames: {id: '#name'}, active7d, completeFrom, notes,
//           recent: {from, to, messages, active, joins, channels: {channelId: n}} = the last 24 hours }
export async function collectDiscord({ sinceMs, maxPagesPerChannel = 60 } = {}) {
  requests = 0;
  const notes = [];
  const guildId = await resolveGuild();
  const g = await dc(`/guilds/${guildId}?with_counts=true`);
  const now = Date.now();
  const recentMs = Math.max(sinceMs, now - DAY);
  const recent = { from: new Date(recentMs).toISOString(), to: new Date(now).toISOString(), messages: 0, active: 0, joins: 0, channels: {} };
  const recentAuthors = new Set();
  const guild = {
    name: g.name, members: g.approximate_member_count ?? null, online: g.approximate_presence_count ?? null,
    boosts: g.premium_subscription_count || 0, tier: g.premium_tier || 0, at: new Date(now).toISOString(),
  };

  const channels = await dc(`/guilds/${guildId}/channels`);
  const channelNames = {};
  for (const c of channels) if (TEXT.has(c.type) || FORUM.has(c.type)) channelNames[c.id] = '#' + c.name;
  const sinceId = BIG(idFromMs(sinceMs));
  const sinceIso = new Date(sinceMs).toISOString();

  // Threads (forum posts and threads under text channels) that may hold messages in the window.
  const threads = new Map();
  try {
    const a = await dc(`/guilds/${guildId}/threads/active`);
    for (const t of a.threads || []) threads.set(t.id, t);
  } catch (e) { notes.push(`active threads: ${e.message}`); }
  let hidden = 0;
  await pool(channels.filter((c) => TEXT.has(c.type) || FORUM.has(c.type)).map((c) => async () => {
    let before = '';
    for (let page = 0; page < 20; page++) {
      let r;
      try { r = await dc(`/channels/${c.id}/threads/archived/public?limit=100${before ? '&before=' + encodeURIComponent(before) : ''}`); } catch (e) {
        if (e.status === 403) { hidden++; return; }
        notes.push(`archived threads: ${e.message}`); return;
      }
      const list = r.threads || [];
      for (const t of list) threads.set(t.id, t);
      const last = list[list.length - 1];
      if (!r.has_more || !last || last.thread_metadata.archive_timestamp < sinceIso) break;
      before = last.thread_metadata.archive_timestamp;
    }
  }), 4);

  const days = {};
  const authorsByDay = {};
  const channelDays = {};
  const forumPostDays = {};
  const bump = (obj, a, b, n = 1) => { const o = (obj[a] ||= {}); o[b] = (o[b] || 0) + n; };
  const dayRow = (d) => (days[d] ||= { messages: 0, active: 0, joins: 0 });

  // New forum posts = threads created in the window under a forum channel.
  for (const t of threads.values()) {
    if (!FORUM.has((channels.find((c) => c.id === t.parent_id) || {}).type)) continue;
    const created = msFromId(t.id);
    if (created >= sinceMs) bump(forumPostDays, t.parent_id, dayOf(created));
  }

  // Read newest-first so a capped channel loses its oldest days, never the latest ones.
  let completeFrom = sinceMs;
  const sources = [
    ...channels.filter((c) => TEXT.has(c.type) && BIG(c.last_message_id) > sinceId).map((c) => ({ id: c.id, parent: c.id })),
    ...[...threads.values()].filter((t) => BIG(t.last_message_id) > sinceId).map((t) => ({ id: t.id, parent: t.parent_id })),
  ];
  let truncated = 0;
  const unreadable = new Set();
  const botPosts = {}, joiners = [];
  const joinedAt = new Map(); // user id -> latest join line in the window (memory only)
  await pool(sources.map((src) => async () => {
    let before = '';
    for (let page = 0; ; page++) {
      if (page >= maxPagesPerChannel) {
        truncated++;
        completeFrom = Math.max(completeFrom, utcMidnight(msFromId(before)) + DAY);
        return;
      }
      let batch;
      try { batch = await dc(`/channels/${src.id}/messages?limit=100${before ? '&before=' + before : ''}`); } catch (e) {
        if (e.status === 403) { hidden++; unreadable.add(src.id); return; }
        throw e;
      }
      let reachedStart = false;
      for (const m of batch) {
        const t = msFromId(m.id);
        if (t < sinceMs) { reachedStart = true; continue; }
        if (m.type === USER_JOIN && m.author && !m.author.bot) { joinedAt.set(m.author.id, Math.max(t, joinedAt.get(m.author.id) || 0)); continue; }
        if (m.author?.bot || m.webhook_id) (botPosts[src.id] ||= []).push({ t, who: new Set((m.mentions || []).map((u) => u.id)) });
        if (m.author?.bot || m.webhook_id || !PEOPLE_TYPES.has(m.type)) continue;
        const d = dayOf(t);
        dayRow(d).messages++;
        (authorsByDay[d] ||= new Set()).add(m.author.id);
        bump(channelDays, src.parent, d);
        if (t >= recentMs) { recent.messages++; recentAuthors.add(m.author.id); recent.channels[src.parent] = (recent.channels[src.parent] || 0) + 1; }
      }
      if (reachedStart || batch.length < 100) return;
      before = batch[batch.length - 1].id; // oldest in this page
    }
  }), 4);

  // People who joined (and are still here). Needs the "Server Members Intent" switch on the bot.
  const check = { all: 0, allHit: 0, day: 0, dayHit: 0 };
  try {
    let after = '0';
    for (let page = 0; page < 300; page++) {
      const batch = await dc(`/guilds/${guildId}/members?limit=1000&after=${after}`);
      for (const m of batch) {
        if (m.user?.bot || !m.joined_at) continue;
        const t = Date.parse(m.joined_at);
        if (t >= sinceMs) dayRow(dayOf(t)).joins++;
        if (t >= recentMs) recent.joins++;
        if (t >= sinceMs) joiners.push({ id: m.user.id, t });
        if (t >= sinceMs) { check.all++; if (joinedAt.has(m.user.id)) check.allHit++; }
        if (t >= recentMs) { check.day++; if (joinedAt.has(m.user.id)) check.dayHit++; }
      }
      if (batch.length < 1000) break;
      after = batch[batch.length - 1].user.id;
    }
  } catch (e) {
    notes.push(e.status === 403 ? 'joins: turn on "Server Members Intent" for the bot' : `joins: ${e.message}`);
    recent.joins = null;
  }
  // Temporary: does counting the join lines give the same answer as the member list? The log is public: shares only.
  const share = (a, b) => (b ? Math.round((100 * a) / b) + '%' : 'n/a');
  console.log(`joins check: system channel ${g.system_channel_id ? 'set' : 'not set'}, join lines ${(g.system_channel_flags || 0) & 1 ? 'off' : 'on'}, ${unreadable.has(g.system_channel_id) ? 'hidden from the bot' : 'readable'}`
    + `; listed joiners with a join line: ${share(check.dayHit, check.day)} (24 h), ${share(check.allHit, check.all)} (whole window)`
    + `; join lines vs listed joiners: ${share([...joinedAt.values()].filter((t) => t >= recentMs).length, check.day)} (24 h), ${share(joinedAt.size, check.all)} (whole window)`);
  const best = (hit) => Object.values(botPosts).map((posts) => ({ s: joiners.filter((j) => posts.some((x) => hit(x, j))).length, n: posts.length })).sort((a, b) => b.s - a.s || a.n - b.n)[0] || { s: 0, n: 0 };
  const byMention = best((x, j) => x.who.has(j.id) && Math.abs(x.t - j.t) < 600e3), byTime = best((x, j) => Math.abs(x.t - j.t) < 15e3);
  console.log(`welcome-bot check: best channel mentions ${share(byMention.s, joiners.length)} of joiners (posts vs joiners ${share(byMention.n, joiners.length)}); posts within 15 s of ${share(byTime.s, joiners.length)} (posts vs joiners ${share(byTime.n, joiners.length)})`);
  recent.active = recentAuthors.size;
  if (completeFrom > recentMs) recent.partial = true; // a very busy channel was cut short

  // Fill every day in the window (a quiet day is a real 0), and count distinct writers.
  for (let t = utcMidnight(sinceMs); t <= now; t += DAY) dayRow(dayOf(t));
  for (const [d, set] of Object.entries(authorsByDay)) dayRow(d).active = set.size;
  const todayMs = utcMidnight(now);
  const week = new Set();
  for (const [d, set] of Object.entries(authorsByDay)) {
    const t = Date.parse(d + 'T00:00:00Z');
    if (t < todayMs && t >= todayMs - 7 * DAY) for (const a of set) week.add(a);
  }
  const active7d = sinceMs <= todayMs - 7 * DAY ? week.size : null;
  if (hidden) notes.push(`${hidden} channels/threads are hidden from the bot`);
  if (truncated) notes.push(`${truncated} busy channels were cut short; counts start ${dayOf(completeFrom)}`);

  return { guild, days, channelDays, forumPostDays, channelNames, active7d, completeFrom, notes, requests, recent };
}

// Server totals only (2 small requests): used by the local server's half-hourly check.
export async function guildNow() {
  const guildId = await resolveGuild();
  const g = await dc(`/guilds/${guildId}?with_counts=true`);
  return { name: g.name, members: g.approximate_member_count ?? null, online: g.approximate_presence_count ?? null, at: new Date().toISOString() };
}

// ---- turning counts into the page's data and into history rows ----------------
const hourKey = (ms) => new Date(Math.floor(ms / 36e5) * 36e5).toISOString();
const KEEP_HOURLY_DAYS = 35;

// Joins lists of checks [{t, members, online}] into one point per hour: members = the latest check
// (later lists win), online = the highest check in that hour (checks come every 5-10 minutes).
export function mergeHourly(...lists) {
  const m = new Map();
  for (const list of lists) for (const p of list || []) {
    const ms = Date.parse(p.t);
    if (!Number.isFinite(ms)) continue;
    const k = hourKey(ms);
    const o = m.get(k);
    const online = p.online == null ? o?.online ?? null : Math.max(p.online, o?.online ?? 0);
    m.set(k, { t: k, members: p.members ?? o?.members ?? null, online });
  }
  const cutoff = Date.now() - KEEP_HOURLY_DAYS * DAY;
  return [...m.values()].filter((p) => Date.parse(p.t) >= cutoff).sort((a, b) => (a.t < b.t ? -1 : 1));
}

// Every check of the last 48 hours as it came (for the "right now" charts). Not saved to history/.
const KEEP_RECENT_MS = 48 * 36e5;
export function mergeRecent(...lists) {
  const m = new Map();
  for (const list of lists) for (const p of list || []) {
    const ms = Date.parse(p.t);
    if (Number.isFinite(ms)) m.set(new Date(ms).toISOString(), { t: new Date(ms).toISOString(), members: p.members ?? null, online: p.online ?? null });
  }
  const cutoff = Date.now() - KEEP_RECENT_MS;
  return [...m.values()].filter((p) => Date.parse(p.t) >= cutoff).sort((a, b) => (a.t < b.t ? -1 : 1));
}

export function hourlyFromHistory(rows) {
  const m = new Map();
  for (const r of rows) {
    if (r.type !== 'i' || (r.key !== 'DiscordMembers' && r.key !== 'DiscordOnline')) continue;
    const p = m.get(r.time) || { t: r.time };
    p[r.key === 'DiscordMembers' ? 'members' : 'online'] = Number(r.value);
    m.set(r.time, p);
  }
  return [...m.values()];
}

export function sampleOf(fresh) {
  return fresh && fresh.guild ? [{ t: fresh.guild.at, members: fresh.guild.members, online: fresh.guild.online }] : [];
}

// Daily members (last check of the day) and online peak, complete UTC days only.
function dailyFromHourly(hourly) {
  const today = dayOf(Date.now());
  const members = new Map(), peak = new Map();
  for (const p of hourly) {
    const d = p.t.slice(0, 10);
    if (d >= today) continue;
    if (p.members != null) members.set(d, p.members); // sorted, so the last one of the day wins
    if (p.online != null) peak.set(d, Math.max(peak.get(d) ?? 0, p.online));
  }
  return { members, peak };
}

// Days of `fresh` whose message counts are complete (inside the window, not cut short, not today).
function freshDays(fresh) {
  const today = dayOf(Date.now());
  return Object.keys(fresh.days).filter((d) => d < today && Date.parse(d + 'T00:00:00Z') >= fresh.completeFrom).sort();
}
function freshJoinDays(fresh) {
  const today = dayOf(Date.now());
  return Object.keys(fresh.days).filter((d) => d < today).sort();
}
const joinsWork = (fresh) => !fresh.notes.some((n) => n.startsWith('joins:'));

export function discordHistoryRows(fresh, hourly, row) {
  const rows = [];
  if (fresh) {
    for (const d of freshDays(fresh)) {
      rows.push(row('d', d, 'DiscordMessages', fresh.days[d].messages), row('d', d, 'DiscordActiveMembers', fresh.days[d].active));
      for (const [id, byDay] of Object.entries(fresh.channelDays)) if (byDay[d]) rows.push(row('b', d, `DiscordMessages|Channel|${id}`, byDay[d]));
    }
    if (joinsWork(fresh)) for (const d of freshJoinDays(fresh)) rows.push(row('d', d, 'DiscordJoins', fresh.days[d].joins));
    for (const [id, byDay] of Object.entries(fresh.forumPostDays)) for (const [d, n] of Object.entries(byDay)) if (d < dayOf(Date.now())) rows.push(row('b', d, `DiscordForumPosts|Channel|${id}`, n));
    const today = dayOf(Date.now());
    for (const [id, name] of Object.entries(fresh.channelNames)) rows.push(row('l', today, `Channel|${id}`, name));
  }
  const { members, peak } = dailyFromHourly(hourly);
  for (const [d, v] of members) rows.push(row('d', d, 'DiscordMembers', v));
  for (const [d, v] of peak) rows.push(row('d', d, 'DiscordOnlinePeak', v));
  for (const p of hourly) {
    const t = p.t.slice(0, 16) + 'Z';
    if (p.members != null) rows.push(row('i', t, 'DiscordMembers', p.members));
    if (p.online != null) rows.push(row('i', t, 'DiscordOnline', p.online));
  }
  return rows;
}

// What the page gets: { series, breakdowns, discord }. Fresh counts win over history.
export function discordDashboard({ fresh = null, historyRows = [], hourly = [], recent = [], prev = null, error = null } = {}) {
  const series = {};
  const put = (k, d, v) => (series[k] ||= new Map()).set(d, v);
  const perChannel = { DiscordMessages: {}, DiscordForumPosts: {} };
  const labels = {};
  for (const r of historyRows) {
    if (r.type === 'd' && r.key.startsWith('Discord')) put(r.key, r.time, Number(r.value));
    else if (r.type === 'b' && r.key.startsWith('Discord')) {
      const [metric, , id] = r.key.split('|');
      if (perChannel[metric]) (perChannel[metric][id] ||= {})[r.time] = Number(r.value);
    } else if (r.type === 'l' && r.key.startsWith('Channel|')) labels[r.key.slice(8)] = r.value;
  }
  if (fresh) {
    const days = freshDays(fresh);
    for (const d of days) { put('DiscordMessages', d, fresh.days[d].messages); put('DiscordActiveMembers', d, fresh.days[d].active); }
    if (joinsWork(fresh)) for (const d of freshJoinDays(fresh)) put('DiscordJoins', d, fresh.days[d].joins);
    for (const d of days) for (const [id, byDay] of Object.entries(fresh.channelDays)) (perChannel.DiscordMessages[id] ||= {})[d] = byDay[d] || 0;
    for (const [id, byDay] of Object.entries(fresh.forumPostDays)) Object.assign((perChannel.DiscordForumPosts[id] ||= {}), byDay);
    Object.assign(labels, fresh.channelNames);
  }
  const { members, peak } = dailyFromHourly(hourly);
  for (const [d, v] of members) put('DiscordMembers', d, v);
  for (const [d, v] of peak) put('DiscordOnlinePeak', d, v);

  const out = {};
  for (const [k, m] of Object.entries(series)) out[k] = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([t, v]) => ({ t, v }));

  const todayMs = utcMidnight(Date.now());
  const sumSince = (byId, nDays) => {
    const from = dayOf(todayMs - nDays * DAY), to = dayOf(todayMs);
    return Object.entries(byId).map(([id, byDay]) => ({
      key: id, label: labels[id] || '#ห้องที่ไม่มีแล้ว',
      v: Object.entries(byDay).reduce((a, [d, n]) => a + (d >= from && d < to ? n : 0), 0),
    })).filter((x) => x.v > 0);
  };
  const live = discordLive({ fresh, prev, hourly, recent, error, labels });
  const breakdowns = {
    discordChannels: { items: sumSince(perChannel.DiscordMessages, 7) },
    discordForumPosts: { items: sumSince(perChannel.DiscordForumPosts, 30) },
    ...live.breakdowns,
  };
  return { series: out, breakdowns, discord: live.discord };
}

// The "right now" part of the page (server totals, last 24 hours, checks of the last 48 hours).
// The 5-minute run uses only this; on a failed check the last good numbers stay, with the error shown.
export function discordLive({ fresh = null, prev = null, hourly = [], recent = [], error = null, labels = {} } = {}) {
  const p = prev && typeof prev === 'object' ? prev : {};
  if (!fresh) {
    return {
      breakdowns: {},
      discord: { ...p, status: 'error', error: error ? String(error.message || error).slice(0, 200) : 'no data', hourly, recent },
    };
  }
  const names = { ...labels, ...fresh.channelNames };
  const r = fresh.recent || null;
  const items = r ? Object.entries(r.channels).map(([id, v]) => ({ key: id, label: names[id] || '#ห้องที่ไม่มีแล้ว', v })).filter((x) => x.v > 0) : [];
  const active7d = fresh.active7d ?? p.guild?.active7d ?? null;
  return {
    breakdowns: r ? { discordChannels24h: { items } } : {},
    discord: {
      status: 'ok', guild: { ...fresh.guild, active7d }, hourly, recent, notes: fresh.notes,
      last24h: r ? { from: r.from, to: r.to, messages: r.messages, active: r.active, joins: r.joins, partial: !!r.partial } : p.last24h ?? null,
    },
  };
}
