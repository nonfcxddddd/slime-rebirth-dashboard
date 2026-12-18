// Long-term history kept as plain text (tab-separated), one encrypted file per month:
//   history/2026-12.tsv.enc
// Each line inside:  type <TAB> time <TAB> key <TAB> value
//   d  2026-12-16          DailyActiveUsers                     1946        daily metric
//   b  2026-12-16          DailyActiveUsers|Platform|Phone      812         daily breakdown
//   f  2026-12-16          Tutorial|10|Completed                712         funnel step users that day
//   s  2026-12-15          ForwardD1Retention                   0.0871;14;0.125;0.213;54;0.0795
//                                                                value;similar pct;similar p50;similar p90;genre pct;genre p50
//   i  2026-12-17T13:30Z   PeakConcurrentPlayers                106         intraday (30 min / 1 h)
// Newer values for the same (type, time, key) replace older ones, so late Roblox revisions are kept.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptText, decryptText } from './crypto.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'history');
const clean = (s) => String(s).replace(/[\t\r\n]+/g, ' ');

export function row(type, time, key, value) {
  return { type, time, key: clean(key), value: clean(value) };
}

function monthOf(time) {
  return time.slice(0, 7); // YYYY-MM
}

function parse(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [type, time, key, value] = line.split('\t');
    map.set(`${type}\t${time}\t${key}`, value);
  }
  return map;
}

function serialize(map) {
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([k, v]) => `${k}\t${v}`).join('\n') + '\n';
}

function fileFor(month) {
  return path.join(DIR, `${month}.tsv.enc`);
}

function readMonth(month, password) {
  const f = fileFor(month);
  if (!fs.existsSync(f)) return { text: '', map: new Map() };
  const text = decryptText(fs.readFileSync(f, 'utf8'), password);
  return { text, map: parse(text) };
}

// Merges rows into the month files. Returns the months whose content changed.
export function saveRows(rows, password) {
  fs.mkdirSync(DIR, { recursive: true });
  const byMonth = new Map();
  for (const r of rows) {
    if (!r.time || r.value === '' || r.value === 'null' || r.value === 'undefined' || r.value === 'NaN') continue;
    const m = monthOf(r.time);
    if (!byMonth.has(m)) byMonth.set(m, []);
    byMonth.get(m).push(r);
  }
  const changed = [];
  for (const [month, list] of byMonth) {
    const { text, map } = readMonth(month, password);
    for (const r of list) map.set(`${r.type}\t${r.time}\t${r.key}`, r.value);
    const next = serialize(map);
    if (next !== text) {
      fs.writeFileSync(fileFor(month), encryptText(next, password));
      changed.push(month);
    }
  }
  return changed;
}

// Reads every month. Returns rows as { type, time, key, value } objects.
export function loadAll(password) {
  if (!fs.existsSync(DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.tsv.enc')).sort()) {
    const { map } = readMonth(f.slice(0, 7), password);
    for (const [k, value] of map) {
      const [type, time, key] = k.split('\t');
      out.push({ type, time, key, value });
    }
  }
  return out;
}

export function hasRow(rows, type, time, key) {
  return rows.some((r) => r.type === type && r.time === time && r.key === key);
}
