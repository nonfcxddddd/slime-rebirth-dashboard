// Checks the language dictionaries against the code:  node tools/i18n-check.mjs
//  (a) dictionary entries missing en or ja (or with different {placeholders} than the Thai key)
//  (b) tr('...') keys used in public/*.js that are in no dictionary
//  (c) Thai string literals in app.js / extra.js / index.html that are not passed through tr() and not in a dictionary
//      (put /*keep*/ in front of a literal that must stay Thai on purpose, e.g. the language names)
//  (d) Thai strings in metrics-th.js (exports + every literal in the file) that are missing from DICT_METRICS
//  (e) Thai labels written by the data side (src/players.mjs, src/discord.mjs, src/deep.mjs) that are in no dictionary
// Exit code 1 when anything is reported.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const TH = /[\u0E00-\u0E7F]/;
const read = (p) => fs.readFileSync(p, 'utf8');

/* ---------- small JS tokenizer: string/template literals with the text that precedes them ---------- */
function tokens(src) {
  const out = [];
  const stack = []; // 'code' contexts for ${ } inside templates: { depth }
  let i = 0, line = 1;
  let ctx = { type: 'code', braces: 0 };
  const prevCode = () => src.slice(Math.max(0, i - 24), i).trimEnd();
  const lit = (q, start) => {
    // reads a quoted/template literal body from src[start] (just after the opening quote); returns {body, end, hasExpr, exprs}
    let j = start, body = '';
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === '\\') { body += c + src[j + 1]; j++; continue; }
      if (q === '`' && c === '$' && src[j + 1] === '{') return { body, end: j, expr: true };
      if (c === q) return { body, end: j, closed: true };
      if (c === '\n' && q !== '`') return { body, end: j, closed: true };
      body += c;
    }
    return { body, end: j, closed: true };
  };
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '\n') line++;
    if (ctx.type === 'code') {
      if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
      if (c === '"' || c === "'") {
        const before = prevCode();
        const r = lit(c, i + 1);
        out.push({ body: r.body, quote: c, before, line });
        i = r.end + 1; continue;
      }
      if (c === '`') {
        const before = prevCode();
        let r = lit('`', i + 1);
        const parts = [r.body];
        let j = r.end;
        const tok = { quote: '`', before, line, hasExpr: false, parts };
        out.push(tok);
        if (r.expr) { tok.hasExpr = true; stack.push({ ...ctx }); ctx = { type: 'code', braces: 0, tpl: tok }; i = j + 2; continue; }
        i = j + 1; continue;
      }
      if (c === '{') ctx.braces++;
      if (c === '}') {
        if (ctx.braces === 0 && ctx.tpl) {
          // back into the template literal
          const tok = ctx.tpl; ctx = stack.pop();
          const r = lit('`', i + 1);
          tok.parts.push(r.body);
          if (r.expr) { stack.push({ ...ctx }); ctx = { type: 'code', braces: 0, tpl: tok }; i = r.end + 2; continue; }
          i = r.end + 1; continue;
        }
        ctx.braces--;
      }
    }
    i++;
  }
  for (const t of out) t.body = t.quote === '`' ? t.parts.join('${}') : t.body;
  return out;
}
const unescape = (q, body) => { try { return new Function(`return ${q === '`' ? '`' : q}${body.replace(/`/g, '\\`')}${q === '`' ? '`' : q}`)(); } catch { return body; } };
const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/* ---------- dictionaries ---------- */
async function loadDict(file, name) {
  const p = path.join(PUB, file);
  if (!fs.existsSync(p)) return null;
  const m = await import(pathToFileURL(p).href + '?t=' + Date.now());
  return m[name] || {};
}
const UI = await loadDict('i18n-ui.js', 'DICT_UI');
const MET = await loadDict('i18n-metrics.js', 'DICT_METRICS');
if (!UI) { console.log('public/i18n-ui.js is missing'); process.exit(1); }
const inDict = (k) => k in UI || (MET && k in MET);

const ALL = process.argv.includes('--all');
// Thai that is intentionally not translated: the month abbreviations only ever shown in Thai mode (en/ja use Intl).
const ALLOW = new Set(['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']);
const issues = { a: [], b: [], c: [], d: [], e: [] };

// (a)
for (const [name, D] of [['DICT_UI', UI], ['DICT_METRICS', MET]]) {
  if (!D) continue;
  for (const [k, v] of Object.entries(D)) {
    for (const l of ['en', 'ja']) {
      if (!v || typeof v[l] !== 'string' || !v[l].trim()) { issues.a.push(`${name}: no ${l} for "${k}"`); continue; }
      if (placeholders(v[l]) !== placeholders(k)) issues.a.push(`${name}: {placeholders} differ in ${l} for "${k}" -> "${v[l]}"`);
    }
  }
}

// (b) + (c)
const jsFiles = fs.readdirSync(PUB).filter((f) => f.endsWith('.js') && !/^i18n-(ui|metrics)\.js$/.test(f));
const usedKeys = new Map();
for (const f of jsFiles) {
  const src = read(path.join(PUB, f));
  for (const t of tokens(src)) {
    if (!TH.test(t.body)) {
      // keys without Thai are legal (they only fill placeholders); nothing to check
      continue;
    }
    const isTr = /(^|[^\w$.])tr\($/.test(t.before);
    const text = unescape(t.quote, t.body.replace(/\$\{\}/g, '${}'));
    if (isTr) {
      if (t.hasExpr) { issues.b.push(`${f}:${t.line}: tr() key built with \${}: ${text.slice(0, 70)}`); continue; }
      usedKeys.set(text, f);
      if (!inDict(text)) issues.b.push(`${f}:${t.line}: tr key not in a dictionary: "${text}"`);
      continue;
    }
    if (!['app.js', 'extra.js'].includes(f)) continue;
    if (/\/\*keep\*\/$/.test(t.before) || ALLOW.has(text)) continue;
    if (t.hasExpr) { issues.c.push(`${f}:${t.line}: Thai in a template literal (use tr('… {x}', { x })): ${text.replace(/\n/g, ' ').slice(0, 70)}`); continue; }
    if (inDict(text)) continue; // a table value that is translated where it is displayed
    issues.c.push(`${f}:${t.line}: Thai literal not in tr() or a dictionary: "${text}"`);
  }
}
// index.html
{
  const html = read(path.join(PUB, 'index.html'));
  for (const m of html.matchAll(/data-i18n(?:-aria|-title)?="([^"]*)"/g)) if (!inDict(m[1])) issues.c.push(`index.html: data-i18n value not in a dictionary: "${m[1]}"`);
  for (const m of html.matchAll(/<([a-z0-9]+)([^>]*)>([^<]*)</gi)) {
    if (TH.test(m[3]) && !/data-i18n(?!-)/.test(m[2])) issues.c.push(`index.html: <${m[1]}> has Thai text without data-i18n: "${m[3].trim().slice(0, 50)}"`);
  }
  for (const m of html.matchAll(/<([a-z0-9]+)([^>]*)>/gi)) {
    for (const a of m[2].matchAll(/\s(aria-label|title|placeholder|alt)="([^"]*)"/g)) {
      if (TH.test(a[2]) && !new RegExp(`data-i18n-(${a[1] === 'aria-label' ? 'aria' : a[1]})="`).test(m[2])) issues.c.push(`index.html: <${m[1]}> ${a[1]}="${a[2]}" has no data-i18n-${a[1] === 'aria-label' ? 'aria' : a[1]}`);
    }
  }
}

// (d)
let metricsSkipped = false;
{
  const strings = new Set();
  const walk = (v) => {
    if (typeof v === 'string') { if (TH.test(v)) strings.add(v); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  const mod = await import(pathToFileURL(path.join(PUB, 'metrics-th.js')).href);
  for (const v of Object.values(mod)) walk(v);
  for (const t of tokens(read(path.join(PUB, 'metrics-th.js')))) if (TH.test(t.body) && !t.hasExpr) strings.add(unescape(t.quote, t.body));
  if (!MET) metricsSkipped = true;
  else for (const s of strings) if (!(s in MET) && !(s in UI)) issues.d.push(`metrics-th.js: not in DICT_METRICS: "${s}"`);
  var metricsCount = strings.size;
}

// (e) data side
for (const f of ['players.mjs', 'discord.mjs', 'deep.mjs']) {
  const p = path.join(ROOT, 'src', f);
  if (!fs.existsSync(p)) continue;
  if (!MET) { metricsSkipped = true; break; }
  for (const t of tokens(read(p))) {
    if (!TH.test(t.body) || t.hasExpr) continue;
    const s = unescape(t.quote, t.body);
    if (!(s in MET) && !(s in UI)) issues.e.push(`src/${f}:${t.line}: Thai label not in a dictionary: "${s}"`);
  }
}

/* ---------- report ---------- */
const titles = {
  a: '(a) dictionary entries missing en/ja or with different placeholders',
  b: '(b) tr() keys not in any dictionary',
  c: '(c) Thai text in app.js / extra.js / index.html not passed through tr()',
  d: '(d) metrics-th.js strings missing from DICT_METRICS',
  e: '(e) data-side Thai labels (src/*.mjs) missing from the dictionaries',
};
let total = 0;
for (const k of Object.keys(issues)) {
  const list = issues[k];
  total += list.length;
  console.log(`${titles[k]}: ${list.length}`);
  list.slice(0, ALL ? Infinity : 60).forEach((x) => console.log('   ' + x));
  if (!ALL && list.length > 60) console.log(`   ... and ${list.length - 60} more (use --all)`);
}
console.log(`\nDICT_UI entries: ${Object.keys(UI).length}${MET ? `, DICT_METRICS entries: ${Object.keys(MET).length}` : ', DICT_METRICS: file not found (checks d/e skipped)'}`);
if (typeof metricsCount === 'number') console.log(`Thai strings found in metrics-th.js: ${metricsCount}`);
console.log(`tr() keys used in code: ${usedKeys.size}`);
console.log(total ? `\n${total} issue(s)` : '\nno issues');
process.exit(total ? 1 : 0);
