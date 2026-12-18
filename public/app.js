import { METRICS, PERCENTILE_BANDS, SECTIONS, LABELS, HIDE_VALUES, FUNNELS, FUNNEL_ORDER } from './metrics-th.js';
import { decryptText } from './crypto.js';
import { createExtra } from './extra.js';
import { tr, getLang, setLang, locale, regionName, ready, translateStatic } from './i18n.js';

/* =====================================================================
   small helpers
   ===================================================================== */
const $ = (sel) => document.querySelector(sel);
const SVGNS = 'http://www.w3.org/2000/svg';

function applyAttrs(e, attrs) {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.setAttribute('class', v);
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
}
function addKids(e, kids) {
  for (const k of kids.flat()) {
    if (k == null || k === false) continue;
    e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
function h(tag, attrs, ...kids) { const e = document.createElement(tag); applyAttrs(e, attrs); addKids(e, kids); return e; }
function s(tag, attrs, ...kids) { const e = document.createElementNS(SVGNS, tag); applyAttrs(e, attrs); addKids(e, kids); return e; }

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const DAY = 864e5;
const ymdToMs = (t) => { const [y, m, d] = t.split('-').map(Number); return Date.UTC(y, m - 1, d); };
// Date text follows the current language: Thai keeps "18 พ.ย.", English "Nov 18", Japanese "11月18日".
const dtfCache = {};
const dtf = (opts) => { const k = getLang() + JSON.stringify(opts); return dtfCache[k] || (dtfCache[k] = new Intl.DateTimeFormat(locale(), opts)); };
const thDateUTC = (ms) => { if (getLang() !== 'th') return dtf({ month: 'short', day: 'numeric', timeZone: 'UTC' }).format(ms); const d = new Date(ms); return `${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`; };
const thDateLocal = (ms) => { if (getLang() !== 'th') return dtf({ month: 'short', day: 'numeric' }).format(ms); const d = new Date(ms); return `${d.getDate()} ${TH_MONTHS[d.getMonth()]}`; };
const thDateFullLocal = (ms) => (getLang() !== 'th' ? dtf({ year: 'numeric', month: 'short', day: 'numeric' }).format(ms) : `${thDateLocal(ms)} ${new Date(ms).getFullYear()}`);
const pad2 = (n) => String(n).padStart(2, '0');
const hhmm = (ms) => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const thDateTimeLocal = (ms) => `${thDateLocal(ms)} ${hhmm(ms)}`;
const thYmd = (t) => thDateUTC(ymdToMs(t));

const nf = (v, max, min = 0) => v.toLocaleString(locale(), { maximumFractionDigits: max, minimumFractionDigits: min });
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
// 1.31e22 -> "1.31 × 10²²"
function sci(v) {
  const e = Math.floor(Math.log10(Math.abs(v)));
  const m = v / 10 ** e;
  return `${nf(m, 2)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
}
function plain(v) {
  const a = Math.abs(v);
  if (Number.isInteger(v) || a >= 100) return nf(v, 0);
  return nf(v, a >= 10 ? 1 : 2);
}
function fmt(v, unit) {
  if (v == null || !Number.isFinite(v)) return '–';
  switch (unit) {
    case 'percent': { const p = v * 100; const a = Math.abs(p); return nf(p, a > 0 && a < 1 ? 2 : 1, a > 0 && a < 1 ? 2 : 1) + '%'; }
    case 'robux': return 'R$' + plain(v);
    case 'usd': return '$' + plain(v);
    case 'minutes': return tr('{n} นาที', { n: plain(v) });
    case 'hours': return tr('{n} ชม.', { n: plain(v) });
    case 'days': return tr('{n} วัน', { n: plain(v) });
    case 'ms': return plain(v) + ' ms';
    case 'fps': return plain(v) + ' fps';
    case 'seconds': return tr('{n} วินาที', { n: plain(v) });
    case 'bytes': return v >= 1e9 ? nf(v / 1e9, 2) + ' GB' : v >= 1e6 ? nf(v / 1e6, 1) + ' MB' : v >= 1e3 ? nf(v / 1e3, 0) + ' KB' : nf(v, 0) + ' B';
    default: if (Math.abs(v) >= 1e15) return sci(v); return Math.abs(v) < 10 && !Number.isInteger(v) ? nf(v, 1) : nf(v, 0);
  }
}
function pctText(frac) { const a = Math.abs(frac) * 100; return nf(a, a >= 10 ? 0 : 1) + '%'; }

function niceScale(max, n = 4) {
  if (!(max > 0)) return { top: 1, step: 0.25, ticks: [0, 0.25, 0.5, 0.75, 1] };
  const raw = max / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 1e6; v += step) ticks.push(Math.round(v / step * 1e6) / 1e6 * step);
  return { top, step, ticks };
}
function axisFmt(t, unit, top) {
  if (unit === 'percent') return nf(t, 2) + '%';
  if (top >= 1e15) return t === 0 ? '0' : sci(t);
  if (top >= 1e12) return nf(t / 1e12, 1) + 'T';
  if (top >= 1e9) return nf(t / 1e9, 1) + 'B';
  if (top >= 1e6) return nf(t / 1e6, 1) + 'M';
  if (top >= 1e4) return nf(t / 1e3, 1) + 'K';
  return nf(t, 2);
}

/* =====================================================================
   status model: icon + Thai label, never color alone
   ===================================================================== */
const STATUS_TH = { critical: 'ต้องแก้', serious: 'ควรแก้เร็ว', warning: 'ควรระวัง', good: 'ดี', neutral: 'ปกติ' };
const STATUS_ORDER = { critical: 0, serious: 1, warning: 2, good: 3, neutral: 4 };

function icon(status, size = 16) {
  const fill = `var(--st-${status})`;
  const ink = status === 'warning' || status === 'serious' ? '#0b0b0b' : '#ffffff';
  const g = (d) => s('path', { d, fill: 'none', stroke: ink, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const svg = s('svg', { viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' });
  if (status === 'good') svg.append(s('circle', { cx: 8, cy: 8, r: 7.5, style: `fill:${fill}` }), g('M4.6 8.3 L7 10.7 L11.4 5.6'));
  else if (status === 'warning') svg.append(s('path', { d: 'M8 1 L15.5 14.5 H0.5 Z', style: `fill:${fill}`, 'stroke-linejoin': 'round' }), g('M8 6 V9.6'), g('M8 11.8 V12'));
  else if (status === 'serious') svg.append(s('path', { d: 'M8 0.5 L15.5 8 L8 15.5 L0.5 8 Z', style: `fill:${fill}`, 'stroke-linejoin': 'round' }), g('M8 4.6 V8.6'), g('M8 10.8 V11'));
  else if (status === 'critical') svg.append(s('circle', { cx: 8, cy: 8, r: 7.5, style: `fill:${fill}` }), g('M5.2 5.2 L10.8 10.8'), g('M10.8 5.2 L5.2 10.8'));
  else svg.append(s('circle', { cx: 8, cy: 8, r: 7.5, style: `fill:${fill}` }), g('M4.8 8 H11.2'));
  return svg;
}

/* =====================================================================
   state + analysis of one metric
   ===================================================================== */
const state = { days: 30, dash: null, dashDays: null, live: null, liveError: null, loading: false, loadError: null, token: 0, staleTries: 0, staleTimer: null,
  staticMode: false, snapshot: null, password: null };
let draws = [];      // chart redraw callbacks for the current view
let liveDraws = [];  // subset that depends on /api/live
let heroHost = null;

function analyze(key) {
  const m = METRICS[key];
  const pts = (state.dash && state.dash.series && state.dash.series[key]) || [];
  const sc = state.dash && state.dash.scorecards && state.dash.scorecards[key];
  const a = { key, m, pts, sc, empty: !pts.length };
  if (a.empty) return a;
  a.latest = pts[pts.length - 1];
  const prev = pts.slice(Math.max(0, pts.length - 8), pts.length - 1);
  a.prevAvg = prev.length >= 2 ? prev.reduce((x, p) => x + p.v, 0) / prev.length : null;
  a.change = a.prevAvg > 0 ? (a.latest.v - a.prevAvg) / a.prevAvg : null;
  a.goodDir = a.change == null ? null : (m.better === 'up') === (a.change > 0);
  a.st = statusFor(a);
  return a;
}

function statusFor(a) {
  const { m, sc } = a;
  const v = a.latest.v;
  if (sc && sc.similar && sc.similar.percentile != null) {
    const p = sc.similar.percentile;
    const band = PERCENTILE_BANDS.find((b) => p >= b.min) || PERCENTILE_BANDS[PERCENTILE_BANDS.length - 1];
    let extra = null;
    if (sc.genre && sc.genre.percentile != null) {
      const gv = { p: sc.genre.percentile, mid: fmt(sc.genre.p50, m.unit) };
      extra = sc.genre.genre ? tr('เทียบเกมแนว {genre}: ดีกว่า {p}% · ค่ากลาง {mid}', { ...gv, genre: sc.genre.genre }) : tr('เทียบเกมแนวเดียวกัน: ดีกว่า {p}% · ค่ากลาง {mid}', gv);
    }
    return { kind: 'bench', status: band.status, label: tr(band.text), detail: tr('เทียบเกมที่คล้ายกัน: ดีกว่า {p}% · ค่ากลาง {mid}', { p, mid: fmt(sc.similar.p50, m.unit) }), extra };
  }
  if (m.good != null && m.bad != null) {
    let status;
    if (m.better === 'up') status = v >= m.good ? 'good' : v <= m.bad ? 'critical' : 'warning';
    else status = v <= m.good ? 'good' : v >= m.bad ? 'critical' : 'warning';
    const label = status === 'good' ? tr('อยู่ในเกณฑ์ดี') : status === 'warning' ? tr('เริ่มมีปัญหา') : tr('ต้องแก้');
    const tv = { good: fmt(m.good, m.unit), bad: fmt(m.bad, m.unit) };
    const detail = m.better === 'up'
      ? tr('ดีเมื่อ {good} ขึ้นไป · แย่เมื่อต่ำกว่า {bad}', tv)
      : tr('ดีเมื่อไม่เกิน {good} · แย่เมื่อเกิน {bad}', tv);
    return { kind: 'threshold', status, label, detail };
  }
  if (a.change == null || a.pts.length < 5) return { kind: 'trend', status: 'neutral', label: tr('ข้อมูลยังน้อย'), detail: tr('ยังไม่พอจะสรุปว่าดีขึ้นหรือแย่ลง') };
  const ad = Math.abs(a.change);
  const cmp = tr('เทียบค่าเฉลี่ย 7 วันก่อนหน้า');
  if (ad < 0.05) return { kind: 'trend', status: 'neutral', label: tr('ทรงตัว'), detail: tr('ใกล้เคียงเทียบค่าเฉลี่ย 7 วันก่อนหน้า') };
  if (a.goodDir) return { kind: 'trend', status: 'good', label: ad >= 0.15 ? tr('กำลังดีขึ้น') : tr('ดีขึ้นเล็กน้อย'), detail: `${pctText(a.change)} ${cmp}` };
  if (ad >= 0.4) return { kind: 'trend', status: 'critical', label: tr('แย่ลงมาก'), detail: `${pctText(a.change)} ${cmp}` };
  if (ad >= 0.15) return { kind: 'trend', status: 'warning', label: tr('กำลังแย่ลง'), detail: `${pctText(a.change)} ${cmp}` };
  return { kind: 'trend', status: 'neutral', label: tr('แย่ลงเล็กน้อย'), detail: `${pctText(a.change)} ${cmp}` };
}

/* =====================================================================
   tooltip
   ===================================================================== */
const tip = $('#tooltip');
function showTip(cx, cy, head, rows) {
  tip.replaceChildren();
  if (head) tip.append(h('div', { class: 'tt-head', text: head }));
  for (const r of rows) {
    tip.append(h('div', { class: 'tt-row' },
      r.color ? h('span', { class: 'tt-key', style: `border-color:${r.color}` }) : null,
      h('span', { class: 'tt-val', text: r.value }),
      h('span', { class: 'tt-name', text: r.name })));
  }
  tip.hidden = false;
  const w = tip.offsetWidth, hgt = tip.offsetHeight;
  let x = cx + 16, y = cy - hgt / 2;
  if (x + w > window.innerWidth - 8) x = cx - w - 16;
  y = Math.max(8, Math.min(y, window.innerHeight - hgt - 8));
  tip.style.left = Math.max(8, x) + 'px';
  tip.style.top = y + 'px';
}
const hideTip = () => { tip.hidden = true; };

/* =====================================================================
   chart card (title, legend, table toggle) + generic redraw
   ===================================================================== */
function buildTable(t) {
  const table = h('table', null,
    h('thead', null, h('tr', null, t.head.map((x) => h('th', { scope: 'col', text: x })))),
    h('tbody', null, t.rows.map((r) => h('tr', null, r.map((c) => h('td', { text: c }))))));
  return table;
}

function chartCard({ title, subtitle, build, live }) {
  const subEl = h('p', { class: 'chart-sub', text: subtitle || '', hidden: !subtitle });
  const btn = h('button', { type: 'button', class: 'tbl-toggle', 'aria-pressed': 'false', text: tr('ดูเป็นตาราง') });
  const head = h('div', { class: 'chart-head' }, h('div', null, h('h3', { text: title }), subEl), btn);
  const legend = h('div', { class: 'legend', hidden: true });
  const body = h('div', { class: 'chart-body' });
  const tblWrap = h('div', { class: 'tbl-wrap', hidden: true });
  const card = h('section', { class: 'card' }, head, legend, body, tblWrap);
  let showTable = false;
  let lastW = 600;
  function apply() {
    body.hidden = showTable; tblWrap.hidden = !showTable;
    legend.hidden = showTable || !legend.childElementCount;
    btn.textContent = showTable ? tr('ดูเป็นกราฟ') : tr('ดูเป็นตาราง');
    btn.setAttribute('aria-pressed', String(showTable));
  }
  function draw() {
    const w = head.clientWidth || card.clientWidth - 36;
    if (w) lastW = w;
    const r = build(Math.max(300, lastW));
    body.replaceChildren(r.node);
    legend.replaceChildren(...(r.legend || []));
    tblWrap.replaceChildren(r.table ? buildTable(r.table) : '');
    if (r.sub != null) { subEl.textContent = r.sub; subEl.hidden = !r.sub; }
    apply();
  }
  btn.addEventListener('click', () => { showTable = !showTable; apply(); });
  draws.push(draw);
  if (live) liveDraws.push(draw);
  return card;
}

// Chart cards built later (picker changes) register their redraws here instead of the global list.
function scope() {
  let mine = [];
  draws.push(() => mine.forEach((d) => d()));
  return {
    build(fn) { const saved = draws; draws = []; let node; try { node = fn(); } finally { mine = draws; draws = saved; } return node; },
    redraw() { mine.forEach((d) => d()); },
  };
}

const message = (text) => h('div', { class: 'funnel-empty', text });
const emptyChart = (text) => ({ node: message(text), table: null });

const legendLine = (name, color) => h('span', null, h('i', { class: 'key-line', style: `border-color:${color}` }), name);
const legendBox = (name, color) => h('span', null, h('i', { class: 'key-box', style: `background:${color}` }), name);

/* ---------- line chart (time axis) ---------- */
function lineChart(o) {
  const W = o.w, H = o.h || 250, ml = 50, mr = 72, mt = 18, mb = 28;
  const pw = W - ml - mr, ph = H - mt - mb;
  const all = o.series.flatMap((x) => x.pts);
  if (!all.length) return emptyChart(tr('ยังไม่มีข้อมูลในช่วงนี้'));
  let xmin = Math.min(...all.map((p) => p.x)), xmax = Math.max(...all.map((p) => p.x));
  if (xmin === xmax) { xmin -= DAY / 2; xmax += DAY / 2; }
  const k = o.unit === 'percent' ? 100 : 1;
  const vmax = Math.max(...all.map((p) => p.v), o.ref ? o.ref.v : 0) * k;
  const sc = niceScale(vmax);
  const X = (x) => ml + (x - xmin) / (xmax - xmin) * pw;
  const Y = (v) => mt + ph - (v * k / sc.top) * ph;

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': o.aria || tr('กราฟเส้น') });
  for (const t of sc.ticks) {
    const y = mt + ph - (t / sc.top) * ph;
    svg.append(s('line', { x1: ml, x2: W - mr, y1: y, y2: y, class: t === 0 ? 'g-axis' : 'g-grid' }),
      s('text', { x: ml - 8, y: y + 4, 'text-anchor': 'end', text: axisFmt(t, o.unit, sc.top) }));
  }
  for (const t of o.ticks(xmin, xmax, pw)) svg.append(s('text', { x: X(t.x), y: H - 8, 'text-anchor': 'middle', text: t.label }));

  if (o.ref) {
    const y = Y(o.ref.v);
    svg.append(s('line', { x1: ml, x2: W - mr, y1: y, y2: y, class: 'g-ref' }),
      s('text', { x: W - mr - 4, y: y - 6, 'text-anchor': 'end', class: 'strong', text: `${o.ref.name} ${fmt(o.ref.v, o.unit)}` }));
  }
  const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
  const ends = [];
  o.series.forEach((se) => {
    const pts = [...se.pts].sort((a, b) => a.x - b.x);
    if (!pts.length) return;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
    if (o.series.length === 1 && pts.length > 1) svg.append(s('path', { d: `${d}L${X(pts[pts.length - 1].x).toFixed(1)},${mt + ph}L${X(pts[0].x).toFixed(1)},${mt + ph}Z`, style: `fill:${se.color};opacity:.1` }));
    if (pts.length > 1) svg.append(s('path', { d, fill: 'none', style: `stroke:${se.color}`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const last = pts[pts.length - 1];
    svg.append(s('circle', { cx: X(last.x), cy: Y(last.v), r: 4, class: 'g-ring', style: `fill:${se.color}` }));
    ends.push({ y: Y(last.v), x: X(last.x), text: fmt(last.v, o.unit) });
  });
  ends.sort((a, b) => a.y - b.y);
  let lastY = -99;
  for (const e of ends) {
    if (e.y - lastY < 15) continue;
    svg.append(s('text', { x: e.x + 10, y: e.y + 4, class: 'strong', text: e.text }));
    lastY = e.y;
  }

  // hover: crosshair + one tooltip with every series
  const cross = s('g', { style: 'display:none' });
  const cline = s('line', { y1: mt, y2: mt + ph, class: 'g-cross' });
  const cdots = o.series.map((se) => s('circle', { r: 4, class: 'g-ring', style: `fill:${se.color}` }));
  cross.append(cline, ...cdots);
  const hit = s('rect', { x: ml - 4, y: mt - 10, width: pw + 8, height: ph + 20, fill: 'transparent' });
  svg.append(cross, hit);
  let idx = -1;
  const rowsAt = (x) => {
    const rows = o.series.map((se) => { const p = se.pts.find((q) => q.x === x); return { color: se.color, name: se.name, value: p ? fmt(p.v, o.unit) : '–' }; });
    if (o.ref) rows.push({ color: null, name: o.ref.name, value: fmt(o.ref.v, o.unit) });
    return rows;
  };
  function show(i, cx, cy) {
    idx = i; const x = xs[i];
    cross.style.display = '';
    cline.setAttribute('x1', X(x)); cline.setAttribute('x2', X(x));
    o.series.forEach((se, j) => { const p = se.pts.find((q) => q.x === x); cdots[j].style.display = p ? '' : 'none'; if (p) { cdots[j].setAttribute('cx', X(x)); cdots[j].setAttribute('cy', Y(p.v)); } });
    if (cx == null) { const r = svg.getBoundingClientRect(); cx = r.left + X(x) * r.width / W; cy = r.top + r.height / 2; }
    showTip(cx, cy, o.fullX(x), rowsAt(x));
  }
  const nearest = (cx) => {
    const r = svg.getBoundingClientRect(); const px = (cx - r.left) * W / r.width;
    let best = 0, bd = Infinity;
    xs.forEach((x, i) => { const d = Math.abs(X(x) - px); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const off = () => { cross.style.display = 'none'; hideTip(); idx = -1; };
  hit.addEventListener('pointermove', (e) => show(nearest(e.clientX), e.clientX, e.clientY));
  hit.addEventListener('pointerleave', off);
  svg.addEventListener('focus', () => show(xs.length - 1));
  svg.addEventListener('blur', off);
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = Math.max(0, Math.min(xs.length - 1, (idx < 0 ? xs.length - 1 : idx) + (e.key === 'ArrowLeft' ? -1 : 1)));
    show(i);
  });

  const rows = xs.map((x) => [o.fullX(x), ...o.series.map((se) => { const p = se.pts.find((q) => q.x === x); return p ? fmt(p.v, o.unit) : '–'; }), ...(o.ref ? [fmt(o.ref.v, o.unit)] : [])]);
  return {
    node: svg,
    legend: o.series.length >= 2 ? o.series.map((se) => legendLine(se.name, se.color)) : [],
    table: { head: [o.xName || tr('วันที่'), ...o.series.map((se) => se.name), ...(o.ref ? [o.ref.name] : [])], rows },
  };
}

function dayTicks(xmin, xmax, pw) {
  const days = Math.round((xmax - xmin) / DAY);
  const n = Math.max(2, Math.floor(pw / 72));
  const step = Math.max(1, Math.ceil(days / n));
  const out = [];
  for (let d = 0; d <= days; d += step) out.push({ x: xmin + d * DAY, label: thDateUTC(xmin + d * DAY) });
  return out;
}
function hourTicks(xmin, xmax) {
  const out = [];
  const d = new Date(xmin); d.setMinutes(0, 0, 0);
  while (d.getHours() % 6 !== 0 || d.getTime() < xmin) d.setHours(d.getHours() + 1);
  for (let t = d.getTime(); t <= xmax; t += 6 * 36e5) {
    const dd = new Date(t);
    out.push({ x: t, label: dd.getHours() === 0 ? thDateLocal(t) : `${pad2(dd.getHours())}:00` });
  }
  return out;
}

/* ---------- column / stacked column chart (category axis) ---------- */
function stackChart(o) {
  // o: { w, cats:[{full, tick, vals:[]}], series:[{name,color}], unit, labelMax, h }
  const W = o.w, H = o.h || 250, ml = 50, mr = 14, mt = 22, mb = 28;
  const pw = W - ml - mr, ph = H - mt - mb;
  const n = o.cats.length;
  if (!n) return emptyChart(tr('ยังไม่มีข้อมูลในช่วงนี้'));
  const totals = o.cats.map((c) => c.vals.reduce((a, v) => a + (v || 0), 0));
  const sc = niceScale(Math.max(...totals));
  const band = pw / n, bw = Math.min(24, Math.max(3, band * 0.7));
  const cx = (i) => ml + band * (i + 0.5);
  const yOf = (v) => mt + ph - (v / sc.top) * ph;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': o.aria || tr('กราฟแท่ง') });
  for (const t of sc.ticks) {
    const y = yOf(t);
    svg.append(s('line', { x1: ml, x2: W - mr, y1: y, y2: y, class: t === 0 ? 'g-axis' : 'g-grid' }),
      s('text', { x: ml - 8, y: y + 4, 'text-anchor': 'end', text: axisFmt(t, o.unit, sc.top) }));
  }
  o.cats.forEach((c, i) => { if (c.tick) svg.append(s('text', { x: cx(i), y: H - 8, 'text-anchor': 'middle', text: c.tick })); });

  const wash = s('rect', { y: mt, height: ph, width: band, style: 'fill:var(--wash);display:none' });
  svg.append(wash);
  const topRounded = (x, y, w, hh, r) => {
    r = Math.min(r, hh, w / 2);
    return `M${x},${y + hh}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + hh}Z`;
  };
  o.cats.forEach((c, i) => {
    let cum = 0;
    const topIdx = c.vals.reduce((acc, v, j) => (v > 0 ? j : acc), -1);
    c.vals.forEach((v, j) => {
      if (!(v > 0)) return;
      const yb = yOf(cum) - (cum > 0 ? 2 : 0), yt = yOf(cum + v);
      cum += v;
      const hh = yb - yt;
      if (hh <= 0.4) return;
      const color = o.series[j].color;
      svg.append(s('path', { d: j === topIdx ? topRounded(cx(i) - bw / 2, yt, bw, hh, 4) : `M${cx(i) - bw / 2},${yt}h${bw}v${hh}h${-bw}Z`, style: `fill:${color}` }));
    });
  });
  if (o.labelMax) {
    const mi = totals.indexOf(Math.max(...totals));
    if (totals[mi] > 0) {
      const tx = Math.max(ml + 20, Math.min(W - mr - 20, cx(mi)));
      svg.append(s('text', { x: tx, y: yOf(totals[mi]) - 6, 'text-anchor': 'middle', class: 'strong', text: fmt(totals[mi], o.unit) }));
    }
  }
  const cross = s('line', { y1: mt, y2: mt + ph, class: 'g-cross', style: 'display:none' });
  svg.append(cross);
  const hits = o.cats.map((c, i) => {
    const r = s('rect', { x: ml + band * i, y: mt - 10, width: band, height: ph + 20, fill: 'transparent' });
    r.addEventListener('pointermove', (e) => show(i, e.clientX, e.clientY));
    r.addEventListener('pointerleave', off);
    return r;
  });
  svg.append(...hits);
  let idx = -1;
  function show(i, px, py) {
    idx = i;
    wash.style.display = ''; wash.setAttribute('x', ml + band * i);
    cross.style.display = ''; cross.setAttribute('x1', cx(i)); cross.setAttribute('x2', cx(i));
    const c = o.cats[i];
    const rows = o.series.map((se, j) => ({ color: se.color, name: se.name, value: c.vals[j] == null ? '–' : fmt(c.vals[j], o.unit) }));
    if (o.series.length > 1) rows.push({ color: null, name: tr('รวม'), value: fmt(totals[i], o.unit) });
    if (px == null) { const r = svg.getBoundingClientRect(); px = r.left + cx(i) * r.width / W; py = r.top + r.height / 2; }
    showTip(px, py, c.full, rows);
  }
  function off() { wash.style.display = 'none'; cross.style.display = 'none'; hideTip(); idx = -1; }
  svg.addEventListener('focus', () => show(n - 1));
  svg.addEventListener('blur', off);
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    show(Math.max(0, Math.min(n - 1, (idx < 0 ? n - 1 : idx) + (e.key === 'ArrowLeft' ? -1 : 1))));
  });
  const multi = o.series.length > 1;
  return {
    node: svg,
    legend: multi ? o.series.map((se) => legendBox(se.name, se.color)) : [],
    table: { head: [o.xName || tr('วันที่'), ...o.series.map((se) => se.name), ...(multi ? [tr('รวม')] : [])], rows: o.cats.map((c, i) => [c.full, ...c.vals.map((v) => (v == null ? '–' : fmt(v, o.unit))), ...(multi ? [fmt(totals[i], o.unit)] : [])]) },
  };
}

/* ---------- ranked horizontal bars / funnel rows (HTML rows) ---------- */
function barRows({ rows, unit, valueText, tipRows }) {
  // rows: [{label, note, v, frac, mark, key}]
  const wrap = h('div', { class: 'rows' });
  rows.forEach((r, i) => {
    const bar = h('div', { class: 'row-bar', style: `width:calc((100% - 104px) * ${Math.max(0, Math.min(1, r.frac)).toFixed(4)})` });
    const row = h('div', { class: 'row' + (r.worst ? ' worst' : ''), tabindex: 0 },
      h('div', { class: 'row-label' }, r.label, r.mark ? r.mark : null, r.note ? h('span', { class: 'row-note', text: r.note }) : null),
      h('div', { class: 'row-track' }, bar, h('span', { class: 'row-val', text: valueText(r) })));
    const on = (e) => {
      let cx, cy;
      if (e.type === 'focus') { const b = row.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2; } else { cx = e.clientX; cy = e.clientY; }
      showTip(cx, cy, r.label, tipRows(r));
    };
    row.addEventListener('pointermove', on);
    row.addEventListener('focus', on);
    row.addEventListener('pointerleave', hideTip);
    row.addEventListener('blur', hideTip);
    wrap.append(row);
    if (r.between) wrap.append(h('div', { class: 'row-between' }, h('span'), h('span', { text: r.between })));
  });
  return wrap;
}

// Display text of one breakdown value. Thai keeps the Thai names in metrics-th.js; en/ja use the Intl region name for country codes.
function labelOf(it, region) {
  const k = it.key;
  if (region && getLang() !== 'th' && /^[A-Za-z]{2}$/.test(String(k))) return regionName(k);
  return tr(LABELS[k] || LABELS[it.label] || it.label || (k == null ? k : String(k)));
}
const mname = (k) => tr(METRICS[k].name);

function barsFromItems(items, unit, region) {
  const rows = items
    .filter((it) => !HIDE_VALUES.includes(it.key) && !HIDE_VALUES.includes(it.label))
    .map((it) => ({ label: labelOf(it, region), v: it.v }))
    .sort((a, b) => b.v - a.v);
  if (!rows.length) return emptyChart(tr('ยังไม่มีข้อมูล'));
  const max = Math.max(...rows.map((r) => r.v)) || 1;
  const total = rows.reduce((a, r) => a + r.v, 0);
  rows.forEach((r) => { r.frac = r.v / max; });
  const showShare = unit !== 'percent';
  const node = barRows({
    rows, unit, valueText: (r) => fmt(r.v, unit),
    tipRows: (r) => [{ color: 'var(--s1)', name: tr('ค่า'), value: fmt(r.v, unit) }, ...(showShare && total > 0 ? [{ color: null, name: tr('สัดส่วนจากทั้งหมด'), value: pctText(r.v / total) }] : [])],
  });
  return { node, legend: [], table: { head: [tr('รายการ'), tr('ค่า'), ...(showShare ? [tr('สัดส่วน')] : [])], rows: rows.map((r) => [r.label, fmt(r.v, unit), ...(showShare && total > 0 ? [pctText(r.v / total)] : [])]) } };
}

function stepsChart(spec) {
  const series = (state.dash && state.dash.series) || {};
  const steps = spec.metrics.filter((k) => METRICS[k]).map((k) => ({ label: mname(k), v: (series[k] || []).reduce((a, p) => a + p.v, 0), has: (series[k] || []).length > 0 }));
  if (!steps.some((x) => x.has)) return emptyChart(tr('ยังไม่มีข้อมูลในช่วงนี้'));
  const max = Math.max(...steps.map((x) => x.v)) || 1;
  steps.forEach((x, i) => {
    x.frac = x.v / max;
    const next = steps[i + 1];
    x.toNext = next && x.v > 0 ? next.v / x.v : null;
    if (next) x.between = x.toNext == null ? null : tr('↓ {pct} ของขั้นนี้ ไปต่อขั้นถัดไป', { pct: pctText(x.toNext) });
  });
  const node = barRows({
    rows: steps, unit: 'count', valueText: (r) => fmt(r.v, 'count'),
    tipRows: (r) => [{ color: 'var(--s1)', name: tr('จำนวนรวมในช่วงที่เลือก'), value: fmt(r.v, 'count') }, ...(r.toNext != null ? [{ color: null, name: tr('ไปต่อขั้นถัดไป'), value: pctText(r.toNext) }] : [])],
  });
  const overall = steps.length > 1 && steps[0].v > 0 ? steps[steps.length - 1].v / steps[0].v : null;
  return {
    node, legend: [],
    sub: overall != null ? tr('ตัวเลขรวมทุกวันในช่วงที่เลือก (คนเดียวที่มาหลายวันถูกนับซ้ำ) จากขั้นแรกถึงขั้นสุดท้าย {pct}', { pct: pctText(overall) }) : '',
    table: { head: [tr('ขั้น'), tr('จำนวนรวม'), tr('ไปต่อขั้นถัดไป')], rows: steps.map((r) => [r.label, fmt(r.v, 'count'), r.toNext != null ? pctText(r.toNext) : '–']) },
  };
}

/* =====================================================================
   spec -> chart card
   ===================================================================== */
const dayCats = (pointsByKey, keys) => {
  const set = new Set(); keys.forEach((k) => pointsByKey[k].forEach((p) => set.add(p.t)));
  return [...set].sort();
};

function chartFromSpec(spec) {
  const dash = state.dash;
  const ttl = tr(spec.title);
  if (spec.type === 'line') {
    const ms = spec.metrics.filter((m) => METRICS[m]);
    const unit = ms.length ? METRICS[ms[0]].unit : 'count';
    return chartCard({
      title: ttl,
      build: (w) => {
        const series = ms.map((m, i) => ({ name: mname(m), color: `var(--s${i + 1})`, pts: ((dash.series || {})[m] || []).map((p) => ({ x: ymdToMs(p.t), v: p.v })) }));
        let ref = null;
        if (spec.benchmark) {
          const sc = dash.scorecards && dash.scorecards[spec.benchmark];
          if (sc && sc.similar && sc.similar.p50 != null) {
            const short = ms.length > 1 && /\(([^)]+)\)/.exec(METRICS[spec.benchmark].name);
            ref = { v: sc.similar.p50, name: tr('ค่ากลางเกมที่คล้ายกัน') + (short ? ` (${short[1]})` : '') };
          }
        }
        return lineChart({ w, series, unit, ref, ticks: dayTicks, fullX: thDateUTC, aria: ttl });
      },
    });
  }
  if (spec.type === 'stack') {
    const bd = dash.breakdowns && dash.breakdowns[spec.breakdown];
    return chartCard({
      title: ttl,
      build: (w) => {
        if (!bd || !bd.series || !bd.series.length) return emptyChart(tr('ยังไม่มีข้อมูลในช่วงนี้'));
        const order = ['New', 'Returning'];
        const list = [...bd.series].sort((a, b) => (order.indexOf(a.key) + 99) % 99 - (order.indexOf(b.key) + 99) % 99);
        const byKey = {}; list.forEach((se) => { byKey[se.key] = new Map(se.points.map((p) => [p.t, p.v])); });
        const days = [...new Set(list.flatMap((se) => se.points.map((p) => p.t)))].sort();
        const step = Math.max(1, Math.ceil(64 / ((w - 64) / days.length)));
        const cats = days.map((t, i) => ({ full: thYmd(t), tick: i % step === 0 ? thYmd(t) : null, vals: list.map((se) => (byKey[se.key].has(t) ? byKey[se.key].get(t) : null)) }));
        return stackChart({ w, cats, series: list.map((se, i) => ({ name: labelOf(se), color: `var(--s${i + 1})` })), unit: 'count', aria: ttl });
      },
    });
  }
  if (spec.type === 'bars') {
    const region = spec.breakdown === 'byCountry';
    return chartCard({
      title: ttl,
      build: () => {
        const bd = dash.breakdowns && dash.breakdowns[spec.breakdown];
        if (!bd) return emptyChart(tr('ยังไม่มีข้อมูล'));
        if (bd.series) {
          const items = bd.series.filter((se) => se.points.length).map((se) => ({ key: se.key, label: se.label, v: se.points.reduce((a, p) => a + p.v, 0) / se.points.length }));
          return barsFromItems(items, spec.unit || 'percent', region);
        }
        return barsFromItems(bd.items || [], spec.unit || 'count', region);
      },
    });
  }
  if (spec.type === 'steps') {
    return chartCard({ title: ttl, build: () => stepsChart(spec) });
  }
  return null;
}

/* =====================================================================
   KPI tiles
   ===================================================================== */
function sparkline(pts) {
  const W = 240, H = 40, pad = 5;
  const vs = pts.slice(-30);
  if (vs.length < 2) return null;
  const min = Math.min(...vs.map((p) => p.v)), max = Math.max(...vs.map((p) => p.v));
  const span = max - min || 1;
  const X = (i) => pad + i / (vs.length - 1) * (W - 2 * pad);
  const Y = (v) => H - pad - ((v - min) / span) * (H - 2 * pad);
  const d = (from, to) => vs.slice(from, to).map((p, i) => `${i ? 'L' : 'M'}${X(from + i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  const split = Math.max(0, vs.length - 7);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'spark', 'aria-hidden': 'true' });
  svg.append(
    s('path', { d: d(0, split + 1), fill: 'none', style: 'stroke:var(--axis)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    s('path', { d: d(split, vs.length), fill: 'none', style: 'stroke:var(--s1)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    s('circle', { cx: X(vs.length - 1), cy: Y(vs[vs.length - 1].v), r: 4, class: 'g-ring', style: 'fill:var(--s1)' }));
  return svg;
}

function deltaLine(a) {
  if (a.change == null) return h('div', { class: 'delta flat' }, '– ', h('span', { class: 'sub', text: tr('ยังไม่มีค่าเฉลี่ย 7 วันก่อนหน้าให้เทียบ') }));
  const ad = Math.abs(a.change);
  if (ad < 0.005) return h('div', { class: 'delta flat' }, `► ${tr('ทรงตัว')} `, h('span', { class: 'sub', text: tr('เทียบค่าเฉลี่ย 7 วันก่อนหน้า') }));
  const up = a.change > 0;
  const cls = a.goodDir ? 'good' : 'bad';
  return h('div', { class: `delta ${cls}` }, `${up ? '▲' : '▼'} ${pctText(a.change)} `,
    h('span', { class: 'sub', text: tr('เทียบค่าเฉลี่ย 7 วันก่อนหน้า ({avg}) · {dir}', { avg: fmt(a.prevAvg, a.m.unit), dir: a.goodDir ? tr('ทิศทางดี') : tr('ทิศทางไม่ดี') }) }));
}

function kpiTile(key) {
  const m = METRICS[key];
  if (!m) return null;
  const a = analyze(key);
  const card = h('article', { class: 'card tile' }, h('h3', { text: tr(m.name) }), h('p', { class: 'tile-desc', text: tr(m.desc) }));
  if (a.empty) {
    const why = key === 'DiscordMembers' || key === 'DiscordOnlinePeak' ? tr('เริ่มเก็บตั้งแต่วันที่เชื่อม bot ต้องรอครบ 1 วันเต็ม (ตามเวลา UTC)')
      : key.startsWith('Discord') ? tr('ยังไม่มีข้อมูลจาก Discord ในช่วงที่เลือก')
      : key === 'ForwardD30Retention' ? tr('ต้องรอให้ผู้เล่นใหม่เล่นครบ 30 วันก่อน ถึงจะมีตัวเลขนี้') : tr('Roblox ยังไม่ส่งข้อมูลตัวนี้มาในช่วงที่เลือก');
    card.append(h('div', { class: 'tile-value empty', text: tr('ยังไม่มีข้อมูล') }), h('p', { class: 'tile-desc', text: why }));
    return card;
  }
  card.append(
    h('div', { class: 'tile-value', text: fmt(a.latest.v, m.unit) }),
    h('div', { class: 'tile-date', text: tr('ข้อมูลของวันที่ {date}', { date: thYmd(a.latest.t) }) }),
    deltaLine(a),
    sparkline(a.pts));
  card.append(h('div', { class: 'badge' }, icon(a.st.status),
    h('div', null, h('b', { text: a.st.label }), h('span', { class: 'detail', text: a.st.detail }), a.st.extra ? h('span', { class: 'detail', text: a.st.extra }) : null)));
  return card;
}

/* =====================================================================
   overview: hero, live charts, signals
   ===================================================================== */
function buildHero() {
  const live = state.live, g = live && live.game;
  const box = h('div', { class: 'hero' });
  if (!g) {
    box.append(h('div', null, h('div', { class: 'hero-label', text: tr('คนเล่นอยู่ตอนนี้') }), h('div', { class: 'hero-num', text: '–' }),
      h('div', { class: 'hero-sub', text: state.liveError ? tr('ดึงข้อมูลสดไม่สำเร็จ จะลองใหม่ทุก 1 นาที') : tr('กำลังดึงข้อมูลสด...') })));
    return box;
  }
  const series = live.ccu48h && live.ccu48h.length ? live.ccu48h.map((p) => p.v) : (live.log || []).map((p) => p.playing);
  const avg = series.length ? series.reduce((a, v) => a + v, 0) / series.length : null;
  let deltaEl = null;
  if (avg > 0) {
    const ch = (g.playing - avg) / avg;
    if (Math.abs(ch) < 0.05) deltaEl = h('span', { class: 'delta flat', text: '► ' + tr('ใกล้เคียงค่าเฉลี่ย 48 ชม.') });
    else deltaEl = h('span', { class: `delta ${ch > 0 ? 'good' : 'bad'}`, text: ch > 0 ? tr('▲ มากกว่าค่าเฉลี่ย 48 ชม. {pct} (ดี)', { pct: pctText(ch) }) : tr('▼ น้อยกว่าค่าเฉลี่ย 48 ชม. {pct} (ไม่ดี)', { pct: pctText(ch) }) });
  }
  const left = h('div', null,
    h('div', { class: 'hero-label', text: tr('คนเล่นอยู่ตอนนี้') }),
    h('div', { class: 'hero-num', text: nf(g.playing, 0) }),
    h('div', { class: 'hero-sub' }, deltaEl, deltaEl ? h('br') : null, tr('ค่าเฉลี่ย 48 ชม.ที่ผ่านมา {avg} คน · อัปเดต {time}', { avg: avg != null ? nf(avg, 0) : '–', time: hhmm(Date.parse(live.generatedAt)) })));
  const tot = g.upVotes + g.downVotes;
  const ratio = tot > 0 ? g.upVotes / tot : null;
  const rs = ratio == null ? 'neutral' : ratio >= 0.9 ? 'good' : ratio >= 0.8 ? 'warning' : 'critical';
  const rl = ratio == null ? tr('ยังไม่มีคะแนน') : ratio >= 0.9 ? tr('ดีมาก') : ratio >= 0.8 ? tr('พอใช้') : tr('ต้องแก้');
  const sub = (lab, num, exp, extra) => h('div', { class: 'substat' }, h('div', { class: 'lab', text: lab }), h('div', { class: 'num', text: num }), extra, h('div', { class: 'exp', text: exp }));
  const right = h('div', { class: 'substats' },
    sub(tr('เข้าเกมสะสมทั้งหมด'), nf(g.visits, 0), tr('นับทุกครั้งที่มีคนกดเข้าเกมตั้งแต่เปิดเกม ยิ่งเยอะยิ่งดี')),
    sub(tr('คนกดเก็บเป็นเกมโปรด'), nf(g.favorites, 0), tr('คนที่อยากกลับมาเล่นอีก ยิ่งเยอะยิ่งดี')),
    sub(tr('คนกดถูกใจ'), ratio == null ? '–' : nf(ratio * 100, 1) + '%', tr('ถูกใจ {up} · ไม่ถูกใจ {down} (90% ขึ้นไปถือว่าดี)', { up: nf(g.upVotes, 0), down: nf(g.downVotes, 0) }),
      h('div', { class: 'badge-mark' }, icon(rs, 14), h('span', { text: rl }))));
  box.append(left, right);
  return box;
}

function liveCharts() {
  const ccu = chartCard({
    title: tr('คนเล่นอยู่พร้อมกัน 48 ชั่วโมงที่ผ่านมา'), live: true,
    build: (w) => {
      const lv = state.live;
      if (!lv) return emptyChart(state.liveError ? tr('ดึงข้อมูลสดไม่สำเร็จ') : tr('กำลังดึงข้อมูลสด...'));
      const src = lv.ccu48h && lv.ccu48h.length ? lv.ccu48h.map((p) => ({ x: Date.parse(p.t), v: p.v })) : (lv.log || []).map((p) => ({ x: Date.parse(p.t), v: p.playing }));
      return lineChart({ w, series: [{ name: tr('คนเล่นอยู่'), color: 'var(--s1)', pts: src }], unit: 'count', ticks: hourTicks, fullX: thDateTimeLocal, xName: tr('เวลา'), aria: tr('คนเล่นอยู่พร้อมกัน 48 ชั่วโมง') });
    },
  });
  const rbx = chartCard({
    title: tr('Robux ที่ผู้เล่นใช้ต่อชั่วโมง (48 ชั่วโมงที่ผ่านมา)'), live: true,
    build: (w) => {
      const lv = state.live;
      if (!lv) return emptyChart(state.liveError ? tr('ดึงข้อมูลสดไม่สำเร็จ') : tr('กำลังดึงข้อมูลสด...'));
      const pts = (lv.robux48h || []).map((p) => ({ x: Date.parse(p.t), v: p.v }));
      if (!pts.length) return emptyChart(tr('ยังไม่มีข้อมูล Robux ช่วงนี้'));
      const cats = pts.map((p) => {
        const d = new Date(p.x);
        const isTick = d.getHours() % 6 === 0 && d.getMinutes() === 0;
        return { full: `${thDateTimeLocal(p.x)}`, tick: isTick ? (d.getHours() === 0 ? thDateLocal(p.x) : `${pad2(d.getHours())}:00`) : null, vals: [p.v] };
      });
      const total = pts.reduce((a, p) => a + p.v, 0);
      const r = stackChart({ w, cats, series: [{ name: 'Robux', color: 'var(--s1)' }], unit: 'robux', labelMax: true, xName: tr('เวลา'), aria: tr('Robux ต่อชั่วโมง') });
      r.sub = tr('รวม 48 ชั่วโมง {total} (ตัวเลขบนแท่งคือชั่วโมงที่ใช้เยอะที่สุด)', { total: fmt(total, 'robux') });
      return r;
    },
  });
  return h('div', { class: 'charts' }, ccu, rbx);
}

function signalsList() {
  const items = [];
  for (const key of Object.keys(METRICS)) {
    if (key.startsWith('Discord')) continue; // community numbers are not game-health signals
    const a = analyze(key);
    if (a.empty) continue;
    const m = a.m, v = fmt(a.latest.v, m.unit), mn = tr(m.name);
    let text = null, status = a.st.status;
    if (a.st.kind === 'bench') {
      const p = a.sc.similar.percentile, p50 = fmt(a.sc.similar.p50, m.unit);
      text = p < 50 ? tr('{name} {v} ต่ำกว่าเกมที่คล้ายกัน {pct}% (ค่ากลาง {mid})', { name: mn, v, pct: 100 - p, mid: p50 }) : tr('{name} {v} ดีกว่าเกมที่คล้ายกัน {pct}% (ค่ากลาง {mid})', { name: mn, v, pct: p, mid: p50 });
    } else if (a.st.kind === 'threshold') {
      text = `${mn} ${v} ${a.st.label} (${a.st.detail})`;
    } else if (a.st.kind === 'trend' && a.change != null && a.pts.length >= 8 && a.latest.v > 0 && (ymdToMs(a.latest.t) - ymdToMs(a.pts[a.pts.length - 8].t)) / DAY <= 10 && Math.abs(a.change) >= 0.15 && (a.st.status === 'good' || a.st.status === 'warning' || a.st.status === 'critical')) {
      text = tr('{name} {v} {dir} {pct} จากค่าเฉลี่ย 7 วันก่อนหน้า ({note})', { name: mn, v, dir: a.change > 0 ? tr('เพิ่มขึ้น') : tr('ลดลง'), pct: pctText(a.change), note: a.goodDir ? tr('ไปในทางที่ดี') : tr('ควรจับตา') });
    }
    if (text) items.push({ status, text, key });
  }
  items.sort((x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status]);
  let goods = 0;
  const shown = items.filter((it) => (it.status === 'good' ? ++goods <= 8 : true));
  const ul = h('ul', { class: 'signals' });
  if (!shown.length) ul.append(h('li', { class: 'sig-empty', text: tr('ยังไม่มีสัญญาณที่ต้องกังวล') }));
  for (const it of shown) ul.append(h('li', null, icon(it.status), h('span', null, h('span', { class: 'sig-label', text: tr(STATUS_TH[it.status]) + ':' }), it.text)));
  return h('section', { class: 'card' }, ul);
}

/* =====================================================================
   views
   ===================================================================== */
const view = $('#view');
const loadingBox = (text) => h('div', { class: 'loading-box' }, h('div', { class: 'spinner' }), h('div', { text }));

function funnelCards() {
  const fl = (state.dash.funnels && state.dash.funnels.list) || [];
  const byName = new Map(fl.map((f) => [f.name, f]));
  const others = fl.filter((f) => !FUNNEL_ORDER.includes(f.name)).sort((a, b) => ((b.steps[0] && b.steps[0].users) || 0) - ((a.steps[0] && a.steps[0].users) || 0));
  const ordered = [...FUNNEL_ORDER.filter((n) => byName.has(n)).map((n) => byName.get(n)), ...others];
  if (!ordered.length) return [loadingBox(tr('ยังไม่มีข้อมูล Funnel'))];
  return ordered.map((f) => {
    const info = FUNNELS[f.name];
    return chartCard({
      title: info ? tr(info.title) : f.name,
      subtitle: info ? tr(info.desc) : '',
      build: () => {
        const steps = [...(f.steps || [])].sort((a, b) => Number(a.step) - Number(b.step));
        if (!steps.length) return { node: message(tr('ไม่มีข้อมูลใน 30 วันล่าสุด')), table: null };
        const first = steps[0].users || 0, max = Math.max(...steps.map((x) => x.users)) || 1;
        const rows = steps.map((st, i) => {
          const prev = i ? steps[i - 1].users : null;
          const drop = prev > 0 ? (prev - st.users) / prev : null;
          return { label: `${i + 1}. ${tr(st.label)}`, v: st.users, frac: st.users / max, pctFirst: first > 0 ? st.users / first : null, drop };
        });
        let worst = null;
        rows.forEach((r) => { if (r.drop != null && r.drop >= 0.02 && f.name !== 'TutorialSkip' && (!worst || r.drop > worst.drop)) worst = r; });
        rows.forEach((r) => {
          r.note = [tr('{pct} ของขั้นแรก', { pct: r.pctFirst != null ? pctText(r.pctFirst) : '–' }), r.drop != null ? (r.drop > 0 ? tr('หลุด {pct} จากขั้นก่อน', { pct: pctText(r.drop) }) : tr('ไม่หลุด')) : null].filter(Boolean).join(' · ');
        });
        if (worst) {
          worst.worst = true;
          worst.mark = h('span', { class: 'badge-mark' }, icon(worst.drop >= 0.5 ? 'critical' : 'warning', 14), h('span', { text: tr('หลุดมากที่สุด') }));
        }
        const node = barRows({
          rows, unit: 'count', valueText: (r) => fmt(r.v, 'count'),
          tipRows: (r) => [{ color: 'var(--s1)', name: tr('ผู้เล่น (คน)'), value: fmt(r.v, 'count') }, { color: null, name: tr('% ของขั้นแรก'), value: r.pctFirst != null ? pctText(r.pctFirst) : '–' }, { color: null, name: tr('หลุดจากขั้นก่อน'), value: r.drop != null ? (r.drop > 0 ? pctText(r.drop) : tr('ไม่หลุด')) : '–' }],
        });
        return { node, table: { head: [tr('ขั้น'), tr('ผู้เล่น (คน)'), tr('% ของขั้นแรก'), tr('หลุดจากขั้นก่อน')], rows: rows.map((r) => [r.label, fmt(r.v, 'count'), r.pctFirst != null ? pctText(r.pctFirst) : '–', r.drop != null ? (r.drop > 0 ? pctText(r.drop) : tr('ไม่หลุด')) : '–']) } };
      },
    });
  });
}

/* ---------- Discord tab: hero + hourly charts ---------- */
// Ticks at local midnight every N days (N chosen so labels do not collide).
function localDayTicks(xmin, xmax, pw) {
  const first = new Date(xmin); first.setHours(0, 0, 0, 0);
  if (first.getTime() < xmin) first.setDate(first.getDate() + 1);
  const days = Math.max(1, Math.round((xmax - xmin) / DAY));
  const n = Math.max(2, Math.floor(pw / 72));
  const step = Math.max(1, Math.ceil(days / n));
  const out = [];
  for (const d = new Date(first); d.getTime() <= xmax; d.setDate(d.getDate() + step)) out.push({ x: d.getTime(), label: thDateLocal(d.getTime()) });
  return out;
}

function discordInfo() {
  const d = state.dash && state.dash.discord;
  return d && typeof d === 'object' && (d.status === 'ok' || d.status === 'error') ? d : { status: 'off' };
}

function agoText(ms) {
  const m = Math.floor((Date.now() - ms) / 60e3);
  if (m < 1) return tr('เมื่อสักครู่');
  if (m < 60) return tr('{n} นาทีที่แล้ว', { n: m });
  const hr = Math.floor(m / 60);
  return hr < 24 ? tr('{n} ชั่วโมงที่แล้ว', { n: hr }) : tr('{n} วันที่แล้ว', { n: Math.floor(hr / 24) });
}

function discordHero(g, l24) {
  const sub = (lab, num, exp) => h('div', { class: 'substat' }, h('div', { class: 'lab', text: lab }), h('div', { class: 'num', text: num }), exp ? h('div', { class: 'exp', text: exp }) : null);
  const n = (v) => (v != null && Number.isFinite(Number(v)) ? nf(v, 0) : '–');
  const l = l24 || {};
  const at = g.at ? Date.parse(g.at) : NaN;
  const subBits = [];
  if (Number.isFinite(at)) subBits.push(tr('อัปเดต {time} ({ago}) · อัปเดตทุก 5–10 นาที', { time: thDateTimeLocal(at), ago: agoText(at) }));
  if (g.name) subBits.push(g.name);
  const left = h('div', null,
    h('div', { class: 'hero-label', text: tr('สมาชิกตอนนี้') }),
    h('div', { class: 'hero-num', text: g.members != null ? nf(g.members, 0) : '–' }),
    h('div', { class: 'hero-sub', text: subBits.join(' · ') }));
  const right = h('div', { class: 'substats' },
    sub(tr('ออนไลน์ตอนนี้'), n(g.online)),
    sub(tr('คนที่พิมพ์ 7 วันล่าสุด'), n(g.active7d), tr('คนที่ส่งข้อความอย่างน้อย 1 ข้อความ')),
    sub(tr('บูสต์'), g.boosts != null ? tr('{n} · เลเวล {lv}', { n: nf(g.boosts, 0), lv: g.tier != null ? g.tier : 0 }) : '–'),
    sub(tr('ข้อความ 24 ชม.ล่าสุด'), n(l.messages)),
    sub(tr('คนที่พิมพ์ 24 ชม.ล่าสุด'), n(l.active)),
    sub(tr('คนเข้าใหม่ 24 ชม.ล่าสุด'), n(l.joins)));
  return h('section', { class: 'card' }, h('div', { class: 'hero' }, left, right));
}

// source: 'hourly' (cut by the chosen range) or 'recent' (always the last 48 h, one point per run)
function discordHourlyChart(title, field, name, source = 'hourly') {
  const recent = source === 'recent';
  return chartCard({
    title,
    build: (w) => {
      const dc = state.dash && state.dash.discord;
      const pts = ((dc && dc[source]) || []).filter((p) => p[field] != null).map((p) => ({ x: Date.parse(p.t), v: p[field] })).filter((p) => Number.isFinite(p.x)).sort((a, b) => a.x - b.x);
      if (pts.length < 2) return emptyChart(recent ? tr('เริ่มเก็บทุก 5–10 นาทีแล้ว กราฟจะขึ้นหลังเช็กครบ 2 ครั้ง') : tr('เริ่มเก็บแล้ว กราฟจะขึ้นหลังจากเช็กครบ 2 ชั่วโมง'));
      const span = pts[pts.length - 1].x - pts[0].x;
      return lineChart({ w, series: [{ name, color: 'var(--s1)', pts }], unit: 'count', ticks: recent || span <= 3 * DAY ? hourTicks : localDayTicks, fullX: thDateTimeLocal, xName: tr('เวลา'), aria: title });
    },
  });
}

function discordIntro(out) {
  const dc = discordInfo();
  if (dc.status === 'off') {
    out.push(h('div', { class: 'loading-box' },
      h('div', { text: tr('ยังไม่ได้เชื่อม Discord bot') }),
      h('p', { class: 'chart-sub', text: tr('สร้าง bot ที่ Discord Developer Portal เชิญเข้าเซิร์ฟเวอร์ (สิทธิ์แค่ดูห้องและอ่านประวัติข้อความ) แล้วตั้ง DISCORD_BOT_TOKEN ใน GitHub Secrets และใน .env ดูขั้นตอนเต็มใน README') })));
    return false;
  }
  if (dc.status === 'error') out.push(h('div', { class: 'note err' }, icon('warning', 14), tr('ดึงข้อมูล Discord ไม่สำเร็จรอบล่าสุด: {err}', { err: dc.error || tr('ไม่ทราบสาเหตุ') })));
  if (dc.guild) out.push(discordHero(dc.guild, dc.last24h));
  if (dc.guild || (dc.hourly && dc.hourly.length) || (dc.recent && dc.recent.length)) {
    out.push(h('div', { style: 'height:16px' }),
      h('div', { class: 'charts' },
        discordHourlyChart(tr('คนออนไลน์ใน Discord 48 ชั่วโมงล่าสุด (เช็กทุก 5–10 นาที)'), 'online', tr('คนออนไลน์'), 'recent'),
        discordHourlyChart(tr('จำนวนสมาชิก 48 ชั่วโมงล่าสุด (เช็กทุก 5–10 นาที)'), 'members', tr('สมาชิก'), 'recent')),
      h('div', { style: 'height:16px' }),
      h('div', { class: 'charts' },
        discordHourlyChart(tr('คนออนไลน์สูงสุดในแต่ละชั่วโมง'), 'online', tr('คนออนไลน์')),
        discordHourlyChart(tr('จำนวนสมาชิกรายชั่วโมง'), 'members', tr('สมาชิก'))));
  }
  return true;
}

function currentId() {
  const id = location.hash.replace(/^#/, '');
  return SECTIONS.some((x) => x.id === id) ? id : SECTIONS[0].id;
}

function renderView() {
  draws = []; liveDraws = []; heroHost = null;
  const sec = SECTIONS.find((x) => x.id === currentId());
  document.querySelectorAll('.tab').forEach((t) => { if (t.dataset.id === sec.id) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  const out = [h('p', { class: 'intro', text: tr(sec.intro) })];
  const hasDash = !!state.dash;
  const waiting = () => (state.loadError && !hasDash
    ? h('div', { class: 'loading-box' }, h('div', { text: tr('ดึงข้อมูลไม่สำเร็จ') }), h('p', { class: 'chart-sub', text: state.staticMode ? tr('ลองกดรีเฟรชอีกครั้ง') : tr('ตรวจว่าเซิร์ฟเวอร์ (node server.mjs) ยังเปิดอยู่ แล้วกดรีเฟรช') }))
    : loadingBox(state.staticMode ? tr('กำลังเปิดข้อมูล...') : tr('กำลังดึงข้อมูลจาก Roblox ครั้งแรก อาจใช้เวลาประมาณ 2-3 นาที (Roblox จำกัดการดึงข้อมูลไว้ที่ 30 ครั้งต่อนาที)')));

  if (sec.extra) {
    extra.render(sec.id, out, { hasDash, waiting });
  } else if (sec.id === 'overview') {
    heroHost = h('section', { class: 'card' }, buildHero());
    out.push(heroHost, h('div', { style: 'height:16px' }), liveCharts());
  }
  if (sec.extra) {
    // built above
  } else if (sec.id === 'funnels') {
    out.push(hasDash ? h('div', { class: 'charts' }, funnelCards()) : waiting());
  } else if (!hasDash) {
    out.push(h('h2', { class: 'section-title', text: sec.id === 'overview' ? tr('ตัวเลขสำคัญ') : tr('ตัวเลข') }), waiting());
  } else if (sec.id === 'discord' && !discordIntro(out)) {
    // not connected: the card above replaces tiles and charts
  } else {
    const kpis = [...(sec.kpis || [])];
    if (sec.id === 'players' && !kpis.includes('ForwardD30Retention')) kpis.push('ForwardD30Retention');
    if (kpis.length) out.push(h('h2', { class: 'section-title', text: sec.id === 'overview' ? tr('ตัวเลขสำคัญ') : tr('ตัวเลขหลัก') }), h('div', { class: 'tiles' }, kpis.map(kpiTile)));
    if (sec.id === 'overview') out.push(h('h2', { class: 'section-title', text: tr('สัญญาณที่ควรสนใจ') }), signalsList());
    if (sec.charts && sec.charts.length) out.push(h('h2', { class: 'section-title', text: tr('กราฟ') }), h('div', { class: 'charts' }, sec.charts.map(chartFromSpec)));
  }
  view.replaceChildren(...out);
  hideTip();
  draws.forEach((d) => d());
}

function updateTitle() {
  const name = state.live && state.live.game && state.live.game.name;
  document.title = name ? tr('แดชบอร์ด {name}', { name }) : tr('แดชบอร์ดเกม Slime Rebirth');
}

function updateLive() {
  if (heroHost) heroHost.replaceChildren(buildHero());
  liveDraws.forEach((d) => d());
  if (state.live && state.live.game && state.live.game.name) {
    $('#game-name').textContent = state.live.game.name;
    updateTitle();
  }
}

/* =====================================================================
   notes, header, data loading
   ===================================================================== */
function renderNotes() {
  const notes = $('#notes');
  const out = [];
  if (state.dash && state.dash.stale) out.push(h('div', { class: 'note' }, tr('ข้อมูลที่เห็นเป็นของเก่า ระบบกำลังดึงข้อมูลใหม่อยู่เบื้องหลัง เดี๋ยวจะอัปเดตให้เอง')));
  if (state.loadError) out.push(h('div', { class: 'note err' }, icon('critical', 14), tr('ดึงข้อมูลไม่สำเร็จ ({err})', { err: tr(state.loadError) }) + (state.dash ? ' ' + tr('กำลังแสดงข้อมูลเดิม') : '')));
  const errs = state.dash && state.dash.errors ? Object.keys(state.dash.errors) : [];
  if (errs.length) out.push(h('div', { class: 'note' }, icon('warning', 14), tr('ข้อมูลบางส่วนดึงไม่ได้ ({n} รายการ): {names}', { n: errs.length, names: errs.slice(0, 6).map((k) => (METRICS[k] ? mname(k) : k)).join(', ') + (errs.length > 6 ? '...' : '') })));
  if (state.staticMode && state.dash && state.days !== 30) out.push(h('div', { class: 'note' }, tr('ช่วงเวลาที่เลือกใช้กับกราฟรายวัน ส่วนกราฟแยกตามประเภท (อุปกรณ์ ประเทศ สินค้า แหล่งที่มา) และ Funnel ใช้ข้อมูล 30 วันล่าสุดเสมอ')));
  notes.replaceChildren(...out);
}

function renderHeader() {
  const t = state.dash && state.dash.generatedAt ? Date.parse(state.dash.generatedAt) : null;
  const sameDay = t && new Date(t).toDateString() === new Date().toDateString();
  $('#updated').textContent = (t ? tr('อัปเดตล่าสุด {when}', { when: (sameDay ? '' : thDateLocal(t) + ' ') + hhmm(t) }) : tr('อัปเดตล่าสุด --:--'))
    + (state.staticMode ? ' · ' + tr('Discord และคนเล่นตอนนี้อัปเดตทุก 5–10 นาที · ข้อมูลเกมอื่นทุกชั่วโมง') : '');
  document.querySelectorAll('.preset').forEach((b) => {
    const on = Number(b.dataset.days) === state.days;
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.chk').textContent = on ? '✓' : '';
  });
  const rb = $('#refresh');
  rb.disabled = state.loading;
  rb.textContent = state.loading ? tr('กำลังโหลด...') : tr('รีเฟรช');
  $('#main').classList.toggle('reloading', state.loading && !!state.dash && !state.quiet);
}

/* ---- GitHub Pages version: the data is one encrypted text file (data.enc) ---- */
const PW_KEY = 'slime-dashboard-password';

async function fetchSnapshot(password) {
  const res = await fetch('data.enc', { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse(await decryptText(await res.text(), password));
}

// Cuts the all-time daily series down to the chosen range (0 = everything).
function sliceDash(full, days) {
  // Roblox series end 1-2 days before Discord ones, so each group is cut from its own latest day.
  const cutFrom = (latest) => (days > 0 && latest ? new Date(ymdToMs(latest) - (days - 1) * DAY).toISOString().slice(0, 10) : '');
  let last = '', first = '', dLast = '';
  for (const [k, pts] of Object.entries(full.series)) for (const p of pts) {
    if (k.startsWith('Discord')) { if (p.t > dLast) dLast = p.t; continue; }
    if (p.t > last) last = p.t;
    if (!first || p.t < first) first = p.t;
  }
  const cut = cutFrom(last), dCut = cutFrom(dLast);
  const series = {};
  for (const [k, pts] of Object.entries(full.series)) { const c = k.startsWith('Discord') ? dCut : cut; series[k] = pts.filter((p) => p.t >= c); }
  const cutSeries = (b) => (b && b.series ? { ...b, series: b.series.map((x) => ({ ...x, points: x.points.filter((p) => p.t >= cut) })) } : b);
  let discord = full.discord;
  if (discord && Array.isArray(discord.hourly) && days > 0) {
    const from = Date.now() - days * DAY;
    discord = { ...discord, hourly: discord.hourly.filter((p) => Date.parse(p.t) >= from) };
  }
  return {
    ...full, series, stale: false, ...(discord ? { discord } : {}),
    breakdowns: { ...full.breakdowns, newVsReturning: cutSeries(full.breakdowns.newVsReturning) },
    range: { days, start: cut || first, end: last },
  };
}

function applySnapshot() {
  state.dash = { ...sliceDash(state.snapshot.dashboard, state.days), generatedAt: state.snapshot.generatedAt };
  state.dashDays = state.days;
  state.live = state.snapshot.live;
  state.liveError = null;
}

/* ---- language switch (header + password gate) ---- */
const LANG_BUTTONS = [['th', /*keep*/ 'ไทย'], ['en', 'EN'], ['ja', '日本語']]; // always written in their own language
function langSwitch() {
  const wrap = h('div', { class: 'lang-switch', role: 'group', 'aria-label': tr('ภาษา') });
  for (const [code, label] of LANG_BUTTONS) {
    wrap.append(h('button', { type: 'button', class: 'btn lang-btn', lang: code, 'aria-pressed': String(getLang() === code), text: label, onclick: () => setLang(code) }));
  }
  return wrap;
}
function renderLangSwitch() {
  const host = $('#lang-switch');
  host.setAttribute('aria-label', tr('ภาษา'));
  host.replaceChildren(...langSwitch().children);
}

function showGate(errorRaw, keep) {
  state.gateError = errorRaw || '';
  $('#tabs').hidden = true;
  $('.filters').hidden = true;
  const input = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', 'aria-label': tr('รหัสผ่าน'), value: keep ? keep.value : '' });
  // Eye button: show what was typed, so a typo is easy to spot.
  const eye = h('button', { type: 'button', class: 'btn pw-eye', 'aria-pressed': 'false', 'aria-label': tr('แสดงรหัสผ่าน'), text: tr('👁 แสดง') });
  if (keep && keep.shown) { input.type = 'text'; eye.setAttribute('aria-pressed', 'true'); eye.setAttribute('aria-label', tr('ซ่อนรหัสผ่าน')); eye.textContent = tr('🙈 ซ่อน'); }
  eye.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? tr('ซ่อนรหัสผ่าน') : tr('แสดงรหัสผ่าน'));
    eye.textContent = show ? tr('🙈 ซ่อน') : tr('👁 แสดง');
    input.focus();
  });
  const remember = h('input', { type: 'checkbox', id: 'remember', checked: keep && keep.remember });
  const err = h('div', { class: 'gate-err', role: 'alert', text: tr(errorRaw || '') });
  const btn = h('button', { type: 'submit', class: 'btn', text: tr('เปิดดูข้อมูล') });
  const form = h('form', { class: 'card gate' },
    h('div', { class: 'gate-lang' }, langSwitch()),
    h('h2', { text: tr('ใส่รหัสผ่านเพื่อดูแดชบอร์ด') }),
    h('p', { text: tr('ข้อมูลของเกมถูกเข้ารหัสไว้ เฉพาะคนที่มีรหัสผ่านเท่านั้นที่เปิดดูได้') }),
    h('div', { class: 'pw-row' }, input, eye),
    h('label', null, remember, tr('จำรหัสผ่านไว้ในเครื่องนี้ (อย่าเลือกบนเครื่องที่ใช้ร่วมกับคนอื่น)')),
    btn, err);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!input.value) return;
    btn.disabled = true; btn.textContent = tr('กำลังเปิด...'); err.textContent = '';
    try {
      state.snapshot = await fetchSnapshot(input.value);
      state.password = input.value;
      sessionStorage.setItem(PW_KEY, input.value);
      if (remember.checked) localStorage.setItem(PW_KEY, input.value);
      unlocked();
    } catch (e) {
      state.gateError = e.message || /*raw*/ 'เปิดไม่สำเร็จ';
      err.textContent = tr(state.gateError);
      btn.disabled = false; btn.textContent = tr('เปิดดูข้อมูล');
    }
  });
  view.replaceChildren(form);
  if (keep) { if (keep.focus) input.focus(); } else input.focus();
}

function unlocked() {
  state.gateError = null;
  $('#tabs').hidden = false;
  $('.filters').hidden = false;
  applySnapshot();
  renderHeader(); renderNotes(); renderView(); updateLive();
}

async function loadDash({ refresh = false, quiet = false } = {}) {
  const token = ++state.token;
  clearTimeout(state.staleTimer);
  if (state.staticMode) {
    if (!state.snapshot) return;
    if (refresh) {
      state.loading = true; renderHeader();
      try { state.snapshot = await fetchSnapshot(state.password); state.loadError = null; } catch (e) { state.loadError = e.message; }
      state.loading = false;
    }
    applySnapshot();
    renderHeader(); renderNotes(); renderView(); updateLive();
    if (refresh) extra.onPoll(true);
    return;
  }
  const first = !state.dash;
  state.loading = true; state.quiet = quiet; state.loadError = null;
  renderHeader();
  if (first) renderView();
  try {
    const res = await fetch(`/api/dashboard?days=${state.days}${refresh ? '&refresh=1' : ''}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (token !== state.token) return;
    state.dash = data; state.dashDays = state.days;
    if (data.stale && state.staleTries < 8) { state.staleTries++; state.staleTimer = setTimeout(() => loadDash({ quiet: true }), 20000); } else if (!data.stale) state.staleTries = 0;
  } catch (e) {
    if (token !== state.token) return;
    state.loadError = e.message || /*raw*/ 'ไม่ทราบสาเหตุ';
  }
  state.loading = false; state.quiet = false;
  renderHeader(); renderNotes(); renderView();
}

async function loadLive() {
  if (state.staticMode) return; // live numbers come with data.enc
  try {
    const res = await fetch('/api/live', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    state.live = await res.json(); state.liveError = null;
  } catch (e) { state.liveError = e.message; }
  updateLive();
}

const extra = createExtra({
  h, s, $, state, view, nf, fmt, sci, plain, pctText, icon, showTip, hideTip, chartCard, scope, lineChart, stackChart, barRows, emptyChart, message, loadingBox,
  hourTicks, dayTicks, localDayTicks, thDateUTC, thDateLocal, thDateFullLocal, thDateTimeLocal, thYmd, ymdToMs, hhmm, pad2, agoText, labelOf, DAY,
  rerender: () => renderView(),
  currentId,
});

/* =====================================================================
   boot
   ===================================================================== */
async function boot() {
  // On this PC (node server.mjs) the page talks to /api; anywhere else (GitHub Pages) it reads data.enc.
  state.staticMode = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  await ready; // dictionaries (i18n-metrics.js is optional)
  translateStatic();
  updateTitle();
  const ranges = state.staticMode ? [7, 30, 90, 0] : [7, 30, 60, 90];
  const renderPresets = () => {
    $('#presets').replaceChildren(...ranges.map((d) => h('button', { type: 'button', class: 'preset', 'data-days': d, 'aria-pressed': String(d === state.days), onclick: () => {
      if (state.days === d) return;
      state.days = d; state.staleTries = 0;
      loadDash();
    } }, h('span', { class: 'chk', 'aria-hidden': 'true' }), d ? tr('{d} วัน', { d }) : tr('ทั้งหมด'))));
  };
  const lockBtn = state.staticMode ? h('button', { type: 'button', class: 'btn', onclick: () => {
    sessionStorage.removeItem(PW_KEY); localStorage.removeItem(PW_KEY); location.reload();
  } }) : null;
  const labelLock = () => { if (lockBtn) { lockBtn.textContent = tr('ล็อก'); lockBtn.title = tr('ลบรหัสผ่านที่จำไว้ในเครื่องนี้'); } };
  const renderTabs = () => $('#tabs').replaceChildren(...SECTIONS.map((sec) => h('a', { class: 'tab', href: '#' + sec.id, 'data-id': sec.id, text: tr(sec.title) })));
  renderPresets(); labelLock(); renderTabs(); renderLangSwitch();
  $('#refresh').addEventListener('click', () => { state.staleTries = 0; loadDash({ refresh: true }); });
  if (lockBtn) $('.filters').append(lockBtn);
  // Language change: translate everything from the data already in memory (no refetch, no new password prompt).
  window.addEventListener('langchange', () => {
    translateStatic(); updateTitle();
    renderPresets(); labelLock(); renderTabs(); renderLangSwitch();
    if (state.staticMode && !state.snapshot) {
      const pw = $('#pw');
      if (pw) showGate(state.gateError, { value: pw.value, remember: $('#remember').checked, shown: pw.type === 'text', focus: document.activeElement === pw });
      return;
    }
    renderHeader(); renderNotes(); renderView(); updateLive();
    extra.onLang();
  });
  window.addEventListener('hashchange', () => { if (!state.staticMode || state.snapshot) { renderView(); window.scrollTo(0, 0); } });
  let rt = null, lastW = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { const w = view.clientWidth; if (w !== lastW) { lastW = w; draws.forEach((d) => d()); } }, 150);
  });
  renderHeader();

  if (state.staticMode) {
    const saved = sessionStorage.getItem(PW_KEY) || localStorage.getItem(PW_KEY);
    if (saved) {
      view.replaceChildren(loadingBox(tr('กำลังเปิดข้อมูล...')));
      try { state.snapshot = await fetchSnapshot(saved); state.password = saved; unlocked(); } catch (e) { showGate(e.message); }
    } else showGate();
    // pick up new snapshots (every 5-10 min) without a page reload; redraw only when something changed
    let checking = false;
    const check = async () => {
      if (!state.password || document.hidden || checking) return;
      checking = true;
      try {
        const snap = await fetchSnapshot(state.password);
        if (!state.snapshot || snap.generatedAt !== state.snapshot.generatedAt) {
          state.snapshot = snap; applySnapshot(); renderHeader(); renderNotes(); renderView(); updateLive();
          extra.onPoll(true);
        } else extra.onPoll(false);
      } catch { /* keep showing the last data */ } finally { checking = false; }
    };
    setInterval(check, 2 * 60e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    return;
  }
  renderView();
  loadLive();
  setInterval(loadLive, 60000);
  loadDash();
}
boot();
