// Three extra tabs: "ผู้เล่นรายคน" (roster), "เศรษฐกิจในเกม" (economy), "สำรวจข้อมูล" (explore).
// players.enc and explore.enc are separate encrypted files, loaded lazily (only while their tab is open).
import { LABELS, HIDE_VALUES, metricInfo, DIM_TH } from './metrics-th.js';
import { decryptText } from './crypto.js';
import { tr, locale } from './i18n.js';

export function createExtra(H) {
  const { h, state, nf, fmt, sci, pctText, icon, showTip, hideTip, chartCard, lineChart, barRows, emptyChart, loadingBox } = H;
  const DASH = '–';
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const isObj = (v) => v != null && typeof v === 'object';
  const getPath = (o, path) => path.split('.').reduce((a, k) => (isObj(a) ? a[k] : undefined), o);

  /* =====================================================================
     number / date / text formatting
     ===================================================================== */
  // 1234567 -> "1,234,567"; 3.2e9 -> "3.2 B"; 1.31e22 -> "1.31 × 10²²"
  function big(v) {
    if (!isNum(v)) return DASH;
    const a = Math.abs(v);
    if (a >= 1e15) return sci(v);
    if (a >= 1e12) return nf(v / 1e12, 2) + ' T';
    if (a >= 1e9) return nf(v / 1e9, 2) + ' B';
    if (Number.isInteger(v)) return nf(v, 0);
    return nf(v, a >= 100 ? 0 : a >= 1 ? 2 : 4);
  }
  function numNode(v) {
    if (!isNum(v)) return DASH;
    const t = big(v);
    return Math.abs(v) >= 1e9 ? h('span', { class: 'num', text: t, title: String(v) }) : t;
  }
  // unix seconds / ms / ISO text -> ms, or null
  function toMs(v) {
    if (isNum(v)) {
      if (v >= 1e12 && v < 4.2e12) return v;
      if (v >= 9e8 && v < 4.2e9) return v * 1000;
      return null;
    }
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v)) { const t = Date.parse(v); return Number.isFinite(t) ? t : null; }
    return null;
  }
  const thFull = (ms) => `${H.thDateFullLocal(ms)} ${H.hhmm(ms)}`;
  const dateText = (v) => { const ms = toMs(v); return ms == null ? DASH : thFull(ms); };
  function ago(v) { const ms = toMs(v); return ms == null ? '' : H.agoText(ms); }
  function dur(sec) {
    if (!isNum(sec)) return DASH;
    if (sec < 60) return tr('{n} วินาที', { n: nf(sec, 0) });
    const m = Math.floor(sec / 60);
    if (m < 60) return tr('{n} นาที', { n: m });
    const hr = Math.floor(m / 60);
    if (hr < 48) return tr('{h} ชม. {m} นาที', { h: hr, m: m % 60 });
    return tr('{d} วัน {h} ชม.', { d: Math.floor(hr / 24), h: hr % 24 });
  }
  const yesNo = (v) => (v ? tr('ใช่') : tr('ไม่'));
  const robuxText = (v) => (isNum(v) ? 'R$' + big(v) : DASH);
  const shareText = (v) => { // 0..1 fraction (if someone sends 0..100 it is shown as is)
    if (!isNum(v)) return DASH;
    return v > 1 ? nf(v, 1) + '%' : pctText(v);
  };

  const DATE_KEY = /(^t$|time|date|created|update|seen|since|expire|stamp|joined|login|^at$|at$)/i;
  // any value from a save file -> short readable text
  function fmtAny(key, v) {
    if (v == null) return DASH;
    if (typeof v === 'boolean') return yesNo(v);
    if (isNum(v)) {
      if (DATE_KEY.test(key)) { const ms = toMs(v); if (ms != null) return thFull(ms); }
      if (/(playSeconds|playTime|PlayTime|Seconds)$/.test(key)) return dur(v);
      return big(v);
    }
    if (typeof v === 'string') return v === '' ? DASH : v;
    if (Array.isArray(v)) return tr('{n} รายการ', { n: v.length });
    if (isObj(v) && 'id' in v && 'level' in v) return tr('{id} (เลเวล {lv})', { id: v.id, lv: big(v.level) });
    if (isObj(v)) return tr('{n} ช่อง', { n: Object.keys(v).length });
    return String(v);
  }

  /* =====================================================================
     Thai names
     ===================================================================== */
  const CUR_TH = { Coin: 'เหรียญ (Coin)', Gem: 'เพชร (Gem)', Magicule: 'มาจิคูล (Magicule)', CharacterShard: 'เศษตัวละคร (Character Shard)' };
  const curName = (c) => (CUR_TH[c] ? tr(CUR_TH[c]) : c);
  const curShort = (c) => curName(c).replace(/\s*\(.*$/, '');
  const TOP_TH = {
    level: ['เลเวลสูงสุด', 'ผู้เล่นที่เลเวลสูงที่สุด'],
    magicule: ['Magicule มากที่สุด', 'ผู้เล่นที่ถือ Magicule มากที่สุด'],
    coin: ['เหรียญมากที่สุด', 'ผู้เล่นที่ถือเหรียญมากที่สุด'],
    gem: ['เพชรมากที่สุด', 'ผู้เล่นที่ถือเพชรมากที่สุด'],
    robuxSpent: ['จ่าย Robux มากที่สุด', 'ผู้เล่นที่จ่าย Robux ให้เกมรวมมากที่สุด'],
    playTime: ['เล่นนานที่สุด', 'เวลาเล่นรวมสูงที่สุด'],
    kills: ['ฆ่ามอนสเตอร์มากที่สุด', 'จำนวนมอนสเตอร์ที่ฆ่าได้รวม'],
    bestInfinityWave: ['เวฟ Infinity สูงสุด', 'เวฟที่ไปได้ไกลที่สุดในโหมด Infinity'],
    bestTempestWave: ['เวฟ Tempest สูงสุด', 'เวฟที่ไปได้ไกลที่สุดในโหมด Tempest'],
    pvpWins: ['ชนะ PvP มากที่สุด', 'จำนวนครั้งที่ชนะการต่อสู้ระหว่างผู้เล่น'],
    bpTier: ['Battle Pass เทียร์สูงสุด', 'เทียร์ Battle Pass ที่ไปถึง'],
    bestCharacterLevel: ['ตัวละครเลเวลสูงสุด', 'เลเวลของตัวละครที่เก่งที่สุดของผู้เล่น'],
  };
  const TOP_ORDER = Object.keys(TOP_TH);
  const topLabel = (k) => (TOP_TH[k] ? tr(TOP_TH[k][0]) : k);
  function topValue(cat, v) {
    if (/playTime|playSeconds/i.test(cat)) return dur(v);
    if (/robux/i.test(cat)) return robuxText(v);
    return numNode(v);
  }
  const PF = {
    name: 'ชื่อ', displayName: 'ชื่อที่แสดง', uid: 'รหัสผู้เล่น (UID)', level: 'เลเวล', coin: 'เหรียญ', gem: 'เพชร', magicule: 'Magicule', robuxSpent: 'Robux ที่จ่าย',
    playSeconds: 'เวลาเล่นรวม', kills: 'ฆ่ามอนสเตอร์', lastUpdate: 'เห็นล่าสุด', created: 'สร้างบัญชีเมื่อ', sessions: 'จำนวนครั้งที่เข้าเล่น', bpTier: 'Battle Pass เทียร์',
    bestInfinityWave: 'เวฟ Infinity สูงสุด', bestTempestWave: 'เวฟ Tempest สูงสุด', pvpWins: 'ชนะ PvP', characterCount: 'จำนวนตัวละคร', bestCharacter: 'ตัวละครที่เก่งสุด',
    tutorialCompleted: 'ผ่าน Tutorial แล้ว', characterShard: 'เศษตัวละคร',
    exp: 'EXP', traitCrystal: 'คริสตัล Trait', radiantCoin: 'Radiant Coin', raidTicket: 'ตั๋ว Raid', ascensionCore: 'Ascension Core',
    coinSpent: 'เหรียญที่ใช้ไปทั้งหมด', gemSpent: 'เพชรที่ใช้ไปทั้งหมด', pvpLosses: 'แพ้ PvP', campaign: 'ด่านเนื้อเรื่องไกลสุด',
    itemKinds: 'จำนวนชนิดไอเทม', indexDiscovered: 'สมุดภาพที่ค้นพบ',
  };
  const pfName = (k) => (PF[k] ? tr(PF[k]) : k);
  const FIELD_TH = { coin: 'เหรียญ', gem: 'เพชร', magicule: 'Magicule', level: 'เลเวล', robuxSpent: 'Robux ที่จ่าย', playSeconds: 'เวลาเล่น', kills: 'จำนวนฆ่ามอนสเตอร์', characterShard: 'เศษตัวละคร' };
  function reasonTh(reason) {
    const r = String(reason || '');
    let t = tr('ตัวเลขผิดปกติ ควรเปิดดูข้อมูลเซฟของผู้เล่นคนนี้');
    if (/negative|ติดลบ|minus/i.test(r)) t = tr('ตัวเลขติดลบ ซึ่งไม่ควรเกิดขึ้นในเกม');
    else if (/nan|inf|invalid|corrupt/i.test(r)) t = tr('ตัวเลขเพี้ยน (ไม่ใช่ตัวเลขปกติ) อาจเป็นบั๊กหรือข้อมูลเสีย');
    else if (/dup/i.test(r)) t = tr('พบข้อมูลซ้ำซ้อน');
    else if (/spike|jump|sudden|rapid/i.test(r)) t = tr('ตัวเลขพุ่งขึ้นเร็วผิดปกติในช่วงสั้นๆ');
    else if (/huge|overflow|too.?high|exceed|cap|limit|max|outlier|extreme|unrealistic|impossible|high/i.test(r)) t = tr('ตัวเลขสูงเกินกว่าที่เล่นปกติจะทำได้ อาจเป็นบั๊กหรือการโกง');
    return t;
  }

  /* =====================================================================
     lazy side files (players.enc, explore.enc)
     ===================================================================== */
  const NEEDS = { roster: ['players'], economy: ['players'], explore: ['explore'] };
  const FILE = { players: 'players.enc', explore: 'explore.enc' };
  const store = { players: { status: 'idle', data: null, text: null, at: 0, p: null }, explore: { status: 'idle', data: null, text: null, at: 0, p: null } };
  const REFRESH_MS = 10 * 60e3;

  function prepPlayers(P) {
    P.byUid = new Map();
    for (const r of P.players || []) {
      r._q = `${r.name || ''} ${r.displayName || ''} ${r.uid}`.toLowerCase();
      P.byUid.set(String(r.uid), r);
    }
  }

  async function load(name) {
    const st = store[name];
    if (st.p) return st.p;
    if (!st.data) st.status = 'loading';
    st.p = (async () => {
      let changed = false;
      try {
        const res = await fetch(FILE[name], { cache: 'no-store' });
        if (res.status === 404) { if (st.status !== 'missing') changed = true; st.status = 'missing'; st.data = null; st.text = null; return; }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (st.data && text === st.text) { st.status = 'ok'; return; } // same file: skip the heavy decrypt
        const data = JSON.parse(await decryptText(text, state.password));
        if (name === 'players') prepPlayers(data);
        st.data = data; st.text = text; st.status = 'ok'; changed = true;
      } catch (e) {
        if (!st.data) { st.status = 'error'; st.error = e && e.message; changed = true; }
      } finally {
        st.at = Date.now(); st.p = null;
        if (changed && (NEEDS[H.currentId()] || []).includes(name)) H.rerender();
      }
    })();
    return st.p;
  }

  function onPoll(changed) {
    if (!state.staticMode) return;
    for (const n of NEEDS[H.currentId()] || []) if (changed || Date.now() - store[n].at > REFRESH_MS) load(n);
  }

  // Returns a node when the file is not usable yet, otherwise null.
  function fileGate(name) {
    const st = store[name];
    if (st.status === 'idle') load(name);
    if (st.data) return null;
    const players = name === 'players';
    if (st.status === 'idle' || st.status === 'loading') return loadingBox(players ? tr('กำลังเปิดข้อมูลผู้เล่น...') : tr('กำลังเปิดข้อมูลสำรวจ...'));
    const err = tr(st.error || /*raw*/ 'ไม่ทราบสาเหตุ');
    return h('div', { class: 'loading-box' },
      h('div', { text: tr('ยังไม่มีข้อมูล ระบบกำลังเริ่มเก็บ') }),
      h('p', { class: 'chart-sub', text: st.status === 'error'
        ? (players ? tr('เปิดไฟล์ข้อมูลผู้เล่นไม่สำเร็จ ({err}) ลองกดรีเฟรชอีกครั้งในอีกสักครู่', { err }) : tr('เปิดไฟล์ข้อมูลสำรวจไม่สำเร็จ ({err}) ลองกดรีเฟรชอีกครั้งในอีกสักครู่', { err }))
        : (players ? tr('ไฟล์ข้อมูลผู้เล่นยังไม่ถูกสร้างขึ้น เมื่อระบบเก็บข้อมูลรอบแรกเสร็จ ข้อมูลจะปรากฏที่นี่เอง') : tr('ไฟล์ข้อมูลสำรวจยังไม่ถูกสร้างขึ้น เมื่อระบบเก็บข้อมูลรอบแรกเสร็จ ข้อมูลจะปรากฏที่นี่เอง')) }));
  }

  /* =====================================================================
     small UI parts
     ===================================================================== */
  const title = (t) => h('h2', { class: 'section-title', text: t });
  const explain = (t) => h('p', { class: 'explain', text: t });
  const empty = (t) => h('div', { class: 'empty-note', text: t });

  function tile(label, value, desc, extra) {
    return h('article', { class: 'card tile' }, h('h3', { text: label }), h('div', { class: 'tile-value' }, value), desc ? h('p', { class: 'tile-desc', text: desc }) : null, extra || null);
  }
  const statusBadge = (status, label, detail) => h('div', { class: 'badge' }, icon(status), h('div', null, h('b', { text: label }), detail ? h('span', { class: 'detail', text: detail }) : null));

  function chips(options, current, onPick) {
    const wrap = h('div', { class: 'chips', role: 'group' });
    const btns = options.map((o) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(o.value === current), onclick: () => {
        btns.forEach((x, i) => { const on = options[i].value === o.value; x.setAttribute('aria-pressed', String(on)); x.querySelector('.chk').textContent = on ? '✓' : ''; });
        onPick(o.value);
      } }, h('span', { class: 'chk', 'aria-hidden': 'true', text: o.value === current ? '✓' : '' }), o.label);
      return b;
    });
    wrap.append(...btns);
    return wrap;
  }

  // A box that can be refilled (picker changed) while keeping chart redraw registration.
  function panel(buildFn) {
    const sp = H.scope();
    const box = h('div');
    box.replaceChildren(sp.build(buildFn));
    return { box, update() { box.replaceChildren(sp.build(buildFn)); sp.redraw(); } };
  }

  function dataTable({ cols, rows, pageSize = 0, sortKey = null, sortDir = -1, onRow, emptyText = tr('ไม่พบข้อมูล') }) {
    let all = rows, key = sortKey, dir = sortDir, page = 0;
    const tw = h('div', { class: 'dt-wrap' });
    const pager = h('div', { class: 'pager' });
    const node = h('div', null, tw, pager);
    const sv = (c, r) => (c.sv ? c.sv(r) : c.get ? c.get(r) : null);
    const blank = (x) => x == null || x === '' || (typeof x === 'number' && !Number.isFinite(x));
    function sorted() {
      const c = cols.find((x) => x.key === key);
      if (!c) return all;
      return all.slice().sort((a, b) => {
        const x = sv(c, a), y = sv(c, b);
        if (blank(x) && blank(y)) return 0;
        if (blank(x)) return 1;
        if (blank(y)) return -1;
        if (isNum(x) && isNum(y)) return (x - y) * dir;
        return String(x).localeCompare(String(y), locale()) * dir;
      });
    }
    function draw() {
      const list = sorted();
      const pages = pageSize ? Math.max(1, Math.ceil(list.length / pageSize)) : 1;
      page = Math.min(page, pages - 1);
      const slice = pageSize ? list.slice(page * pageSize, (page + 1) * pageSize) : list;
      const head = h('tr', null, cols.map((c) => {
        const th = h('th', { scope: 'col', class: c.cls || (c.num === false ? 'l' : ''), 'aria-sort': key === c.key ? (dir > 0 ? 'ascending' : 'descending') : 'none' });
        if (c.sortable === false) th.append(c.label);
        else th.append(h('button', { type: 'button', title: tr('กดเพื่อเรียงลำดับ'), onclick: () => { if (key === c.key) dir = -dir; else { key = c.key; dir = c.num === false ? 1 : -1; } page = 0; draw(); } }, c.label, key === c.key ? (dir > 0 ? ' ▲' : ' ▼') : ''));
        return th;
      }));
      const body = slice.map((r, i) => {
        const trow = h('tr', onRow ? { class: 'click', tabindex: 0, onclick: () => onRow(r), onkeydown: (e) => { if (e.key === 'Enter') onRow(r); } } : null);
        cols.forEach((c) => {
          const v = c.render ? c.render(r, i) : (c.get ? c.get(r, i) : null);
          const cell = typeof v === 'string' || typeof v === 'number' || v == null ? (v == null || v === '' ? DASH : String(v)) : v;
          trow.append(h('td', { class: (c.cls || (c.num === false ? 'l' : '')) + (c.wrap ? ' wrap' : '') }, cell));
        });
        return trow;
      });
      tw.replaceChildren(h('table', { class: 'dt' }, h('thead', null, head), h('tbody', null, body)));
      if (!list.length) tw.append(empty(emptyText));
      pager.replaceChildren();
      if (pageSize && list.length > pageSize) {
        pager.append(h('span', { text: tr('แสดง {from}-{to} จาก {total} · หน้า {page}/{pages}', { from: page * pageSize + 1, to: Math.min(list.length, (page + 1) * pageSize), total: nf(list.length, 0), page: page + 1, pages }) }),
          h('span', null,
            h('button', { type: 'button', class: 'btn', text: tr('‹ ก่อนหน้า'), disabled: page === 0, onclick: () => { page--; draw(); } }), ' ',
            h('button', { type: 'button', class: 'btn', text: tr('ถัดไป ›'), disabled: page >= pages - 1, onclick: () => { page++; draw(); } })));
      }
    }
    draw();
    return { node, setRows(r) { all = r; page = 0; draw(); } };
  }

  // bars in the given order (distributions)
  function orderedBars(items, { unit = 'count', labelFn, noun = tr('คน') } = {}) {
    const rows = items.filter((x) => isNum(x.v)).map((x) => ({ label: labelFn ? labelFn(x) : tr(String(x.label ?? x.key)), v: x.v }));
    if (!rows.length) return emptyChart(tr('ยังไม่มีข้อมูล'));
    const max = Math.max(...rows.map((r) => r.v)) || 1;
    const total = rows.reduce((a, r) => a + Math.max(0, r.v), 0);
    rows.forEach((r) => { r.frac = Math.max(0, r.v) / max; r.note = total > 0 ? tr('{pct} ของทั้งหมด', { pct: pctText(r.v / total) }) : null; });
    return {
      node: barRows({ rows, unit, valueText: (r) => `${fmt(r.v, unit)}`, tipRows: (r) => [{ color: 'var(--s1)', name: noun, value: fmt(r.v, unit) }, ...(total > 0 ? [{ color: null, name: tr('สัดส่วน'), value: pctText(r.v / total) }] : [])] }),
      legend: [],
      table: { head: [tr('ช่วง'), noun, tr('สัดส่วน')], rows: rows.map((r) => [r.label, fmt(r.v, unit), total > 0 ? pctText(r.v / total) : DASH]) },
    };
  }

  // bars sorted high -> low, top N (rankings from the API)
  function rankBars(items, unit, { additive = true, topN = 15 } = {}) {
    const rows = items.filter((x) => isNum(x.v) && !HIDE_VALUES.includes(x.key)).map((x) => ({ label: x.done ? x.label : H.labelOf(x), v: x.v })).sort((a, b) => b.v - a.v);
    if (!rows.length) return emptyChart(tr('ยังไม่มีข้อมูลในช่วงนี้'));
    const total = rows.reduce((a, r) => a + Math.max(0, r.v), 0);
    const max = Math.max(...rows.map((r) => r.v)) || 1;
    const share = additive && total > 0;
    const shown = rows.slice(0, topN);
    shown.forEach((r) => { r.frac = Math.max(0, r.v) / max; r.note = share ? tr('{pct} ของทั้งหมด', { pct: pctText(r.v / total) }) : null; });
    return {
      node: barRows({ rows: shown, unit, valueText: (r) => fmt(r.v, unit), tipRows: (r) => [{ color: 'var(--s1)', name: tr('ค่า'), value: fmt(r.v, unit) }, ...(share ? [{ color: null, name: tr('สัดส่วน'), value: pctText(r.v / total) }] : [])] }),
      legend: [],
      sub: rows.length > topN ? tr('แสดง {n} อันดับแรกจากทั้งหมด {total} รายการ (ดูครบในตาราง)', { n: topN, total: rows.length }) : '',
      table: { head: [tr('รายการ'), tr('ค่า'), ...(share ? [tr('สัดส่วน')] : [])], rows: rows.map((r) => [r.label, fmt(r.v, unit), ...(share ? [pctText(r.v / total)] : [])]) },
    };
  }

  const ymdPts = (pts) => (pts || []).filter((p) => p && typeof p.t === 'string' && isNum(p.v)).map((p) => ({ x: H.ymdToMs(p.t), v: p.v })).filter((p) => Number.isFinite(p.x));
  const cutDays = (pts) => { // honour the 7/30/90 day buttons for daily economy series
    if (!state.days || !pts.length) return pts;
    const last = Math.max(...pts.map((p) => p.x));
    return pts.filter((p) => p.x >= last - (state.days - 1) * H.DAY);
  };
  // hour labels that never collide: pick a step (1-24 h) from the available width
  function hourTicksFit(xmin, xmax, pw) {
    const n = Math.max(2, Math.floor(pw / 70));
    const span = (xmax - xmin) / 36e5;
    const step = [1, 2, 3, 6, 12, 24].find((x) => span / x <= n) || 24;
    const out = [];
    const d = new Date(xmin); d.setMinutes(0, 0, 0);
    while (d.getHours() % step !== 0 || d.getTime() < xmin) d.setHours(d.getHours() + 1);
    for (; d.getTime() <= xmax; d.setHours(d.getHours() + step)) out.push({ x: d.getTime(), label: d.getHours() === 0 ? H.thDateLocal(d.getTime()) : `${H.pad2(d.getHours())}:00` });
    return out;
  }
  const dayLine = (o) => lineChart({ ticks: H.dayTicks, fullX: H.thDateUTC, ...o });

  function legendNote(text) { return h('div', { class: 'big-note' }, icon('warning', 14), h('div', { text })); }

  /* =====================================================================
     generic tree for save data (lazy, so a huge save stays fast)
     ===================================================================== */
  function treeNode(key, v, depth = 0) {
    if (!isObj(v)) {
      const ms = DATE_KEY.test(key) && isNum(v) ? toMs(v) : null;
      return h('div', { class: 'leaf' }, h('span', { class: 'k', text: key + ':' }), h('span', { class: 'v', text: fmtAny(key, v) }), ms != null ? h('span', { class: 'hint', text: tr('(เวลาตามเลข {v})', { v }) }) : (isNum(v) && Math.abs(v) >= 1e9 ? h('span', { class: 'hint', text: `(${v})` }) : null));
    }
    const keys = Object.keys(v);
    const d = h('details', null, h('summary', null, key, h('span', { class: 'hint', text: Array.isArray(v) ? tr('รายการ {n}', { n: keys.length }) : tr('{n} ช่อง', { n: keys.length }) })));
    let done = false;
    d.addEventListener('toggle', () => {
      if (!d.open || done) return;
      done = true;
      const LIM = 200;
      keys.slice(0, LIM).forEach((k) => d.append(treeNode(k, v[k], depth + 1)));
      if (keys.length > LIM) d.append(h('div', { class: 'leaf hint', text: tr('...และอีก {n} รายการ', { n: keys.length - LIM }) }));
    });
    return d;
  }
  function tree(obj) {
    const root = h('div', { class: 'tree tree-root' });
    if (!isObj(obj)) { root.append(empty(tr('ไม่มีข้อมูล'))); return root; }
    Object.keys(obj).forEach((k) => root.append(treeNode(k, obj[k])));
    return root;
  }
  const KEY_TH = { Level: 'เลเวล', Exp: 'ค่าประสบการณ์', Experience: 'ค่าประสบการณ์', Wins: 'ชนะ', Losses: 'แพ้', Kills: 'ฆ่า', Deaths: 'ตาย', Tier: 'เทียร์', Points: 'แต้ม', Rating: 'คะแนนอันดับ', Premium: 'ซื้อ Premium แล้ว', Claimed: 'รับรางวัลแล้ว', Score: 'คะแนน' };
  function kvSummary(obj) {
    const wrap = h('div', { class: 'kv' });
    for (const [k, v] of Object.entries(obj || {})) wrap.append(h('div', null, h('div', { class: 'k', text: KEY_TH[k] ? `${tr(KEY_TH[k])} (${k})` : k }), h('div', { class: 'v', text: fmtAny(k, v) })));
    if (!wrap.childElementCount) wrap.append(empty(tr('ไม่มีข้อมูล')));
    return wrap;
  }
  const pick = (o, names) => { if (!isObj(o)) return undefined; for (const n of names) { if (n in o) return o[n]; const k = Object.keys(o).find((x) => x.toLowerCase() === n.toLowerCase()); if (k) return o[k]; } return undefined; };
  const countOf = (v) => (Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : isNum(v) ? v : null);

  /* =====================================================================
     profile dialog
     ===================================================================== */
  let modal = null, lastFocus = null, modalUid = null;
  function closeModal() {
    if (!modal) return;
    modal.remove(); modal = null; modalUid = null;
    document.body.style.overflow = '';
    document.removeEventListener('keydown', onEsc);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onEsc(e) { if (e.key === 'Escape') closeModal(); }
  const robloxUrl = (uid) => (/^\d+$/.test(String(uid)) ? `https://www.roblox.com/users/${uid}/profile` : null);
  const robloxLink = (uid, text = tr('เปิดใน Roblox')) => { const u = robloxUrl(uid); return u ? h('a', { class: 'linkbtn', href: u, target: '_blank', rel: 'noopener noreferrer', text: text + ' ↗' }) : null; };

  function sectionCard(heading, desc, body) {
    return h('section', { class: 'card' }, h('h3', { class: 'sec', text: heading }), desc ? h('p', { class: 'explain', text: desc }) : null, body);
  }

  function openProfile(uid) {
    const P = store.players.data;
    if (!P) return;
    const row = (P.byUid && P.byUid.get(String(uid))) || null;
    const prof = P.profiles && P.profiles[uid];
    const d = (prof && prof.data) || {};
    const meta = (prof && prof.meta) || {};
    const name = (row && (row.name || row.displayName)) || (prof && prof.name) || tr('ผู้เล่น {uid}', { uid });
    lastFocus = document.activeElement;
    closeModal();
    modalUid = uid;
    const body = h('div', { class: 'stack' });

    // general
    const created = meta.created ?? (row && row.created);
    const seen = meta.lastUpdate ?? (row && row.lastUpdate);
    const sessions = meta.sessions ?? (row && row.sessions);
    body.append(sectionCard(tr('ข้อมูลทั่วไป'), null, kvList([
      [tr('สร้างบัญชีเมื่อ'), dateText(created)],
      [tr('เห็นล่าสุด'), seen != null ? `${dateText(seen)} (${ago(seen)})` : DASH],
      [tr('จำนวนครั้งที่เข้าเล่น'), isNum(sessions) ? nf(sessions, 0) : DASH],
      [tr('ผ่าน Tutorial แล้ว'), row && row.tutorialCompleted != null ? yesNo(row.tutorialCompleted) : DASH],
    ])));
    if (!prof) body.append(h('div', { class: 'big-note' }, icon('neutral', 14), h('div', { text: tr('ยังไม่มีข้อมูลเซฟเต็มของผู้เล่นคนนี้ (ระบบเก็บข้อมูลเต็มเฉพาะบางคน) แสดงเฉพาะข้อมูลสรุป') })));

    // key stats from the list row (fall back to Stats in the save)
    const stats = d.Stats || d.stats || {};
    const keyStats = [];
    const used = new Set(['uid', 'name', 'displayName', 'created', 'lastUpdate', 'sessions', 'tutorialCompleted', '_q', 'coin', 'gem', 'magicule', 'characterShard']);
    const statDefs = ['level', 'playSeconds', 'kills', 'bestInfinityWave', 'bestTempestWave', 'pvpWins', 'bpTier', 'characterCount', 'bestCharacter', 'robuxSpent'];
    for (const k of statDefs) { if (row && row[k] != null) { keyStats.push([pfName(k), fmtAny(k, row[k])]); used.add(k); } }
    if (row) for (const k of Object.keys(row)) if (!used.has(k) && !k.startsWith('_') && row[k] != null) keyStats.push([pfName(k), fmtAny(k, row[k])]);
    if (!row) for (const [k, v] of Object.entries(stats)) if (!isObj(v)) keyStats.push([k, fmtAny(k, v)]);
    if (keyStats.length) body.append(sectionCard(tr('ตัวเลขสำคัญ'), tr('สรุปจากรายการผู้เล่น (ฟิลด์ที่ระบบไม่รู้จักจะแสดงตามชื่อเดิม)'), kvList(keyStats)));

    // currencies
    const items = getPath(d, 'Inventory.Item') || {};
    const curRows = ['Coin', 'Gem', 'Magicule', 'CharacterShard'].map((c) => {
      const fromItem = isObj(items[c]) ? pick(items[c], ['Amount']) : undefined;
      const fromRow = row ? row[c.charAt(0).toLowerCase() + c.slice(1)] : undefined;
      return [curName(c), fromItem ?? fromRow];
    }).filter((x) => x[1] != null);
    if (curRows.length) body.append(sectionCard(tr('เงินในเกม'), tr('จำนวนที่ถืออยู่ตอนนี้ (เลขใหญ่มากจะแสดงแบบ 1.31 × 10²² และเอาเมาส์ชี้เพื่อดูเลขเต็ม)'), h('div', { class: 'tiles sm' }, curRows.map(([n, v]) => tile(n, numNode(v))))));

    // characters
    const chars = getPath(d, 'Inventory.Character');
    if (isObj(chars) && Object.keys(chars).length) {
      const rows = Object.entries(chars).map(([id, c]) => ({ id, level: pick(c, ['Level']), asc: pick(c, ['Ascension']), brk: pick(c, ['LevelBreakthrough', 'Breakthrough']), traits: countOf(pick(c, ['Traits', 'Trait'])) }));
      body.append(sectionCard(tr('ตัวละครที่มี ({n})', { n: rows.length }), tr('กดหัวตารางเพื่อเรียงลำดับ ช่องที่ไม่มีข้อมูลแสดง –'), dataTable({ rows, sortKey: 'level', pageSize: 25, cols: [
        { key: 'id', label: tr('ตัวละคร'), num: false, get: (r) => r.id },
        { key: 'level', label: tr('เลเวล'), get: (r) => r.level, render: (r) => numNode(r.level) },
        { key: 'asc', label: 'Ascension', get: (r) => r.asc, render: (r) => numNode(r.asc) },
        { key: 'brk', label: 'Breakthrough', get: (r) => r.brk, render: (r) => numNode(r.brk) },
        { key: 'traits', label: tr('จำนวน Trait'), get: (r) => r.traits, render: (r) => numNode(r.traits) },
      ] }).node));
    }
    // items
    if (isObj(items) && Object.keys(items).length) {
      const rows = Object.entries(items).map(([id, it]) => ({ id, amount: isObj(it) ? pick(it, ['Amount']) : it }));
      body.append(sectionCard(tr('ไอเท็ม ({n})', { n: rows.length }), tr('จำนวนของแต่ละชิ้นที่ผู้เล่นถืออยู่'), dataTable({ rows, sortKey: 'amount', pageSize: 25, cols: [
        { key: 'id', label: tr('ไอเท็ม'), num: false, get: (r) => r.id },
        { key: 'amount', label: tr('จำนวน (Amount)'), get: (r) => r.amount, render: (r) => numNode(r.amount) },
      ] }).node));
    }
    if (isObj(d.BattlePass)) body.append(sectionCard('Battle Pass', tr('ความคืบหน้าของ Battle Pass'), kvSummary(d.BattlePass)));
    const pvp = d.PvPRecord || d.PvP;
    if (isObj(pvp)) body.append(sectionCard(tr('PvP (สู้กับผู้เล่นอื่น)'), null, kvSummary(pvp)));
    if (isObj(d.Quests)) {
      const entries = Object.entries(d.Quests);
      if (entries.length && entries.every(([, v]) => isObj(v))) {
        const colKeys = [];
        entries.forEach(([, v]) => Object.keys(v).forEach((k) => { if (!isObj(v[k]) && !colKeys.includes(k) && colKeys.length < 5) colKeys.push(k); }));
        const rows = entries.map(([id, v]) => ({ id, v }));
        body.append(sectionCard(tr('เควสต์ ({n})', { n: rows.length }), tr('ความคืบหน้าของเควสต์แต่ละอัน'), dataTable({ rows, pageSize: 25, cols: [
          { key: 'id', label: tr('เควสต์'), num: false, get: (r) => r.id },
          ...colKeys.map((k) => ({ key: k, label: KEY_TH[k] ? tr(KEY_TH[k]) : k, get: (r) => r.v[k], render: (r) => fmtAny(k, r.v[k]) })),
        ] }).node));
      } else body.append(sectionCard(tr('เควสต์'), tr('ความคืบหน้าของเควสต์'), kvSummary(d.Quests)));
    }
    const purchases = (prof && prof.purchases) || [];
    if (purchases.length) {
      body.append(sectionCard(tr('ประวัติการซื้อ ({n})', { n: purchases.length }), tr('ของที่ผู้เล่นคนนี้เคยซื้อด้วย Robux'), dataTable({ rows: purchases, sortKey: 't', pageSize: 25, cols: [
        { key: 't', label: tr('เมื่อ'), num: false, get: (r) => r.t, sv: (r) => toMs(r.t), render: (r) => dateText(r.t) },
        { key: 'kind', label: tr('ประเภท'), num: false, get: (r) => r.kind },
        { key: 'key', label: tr('สินค้า'), num: false, wrap: true, get: (r) => r.key },
        { key: 'state', label: tr('สถานะ'), num: false, get: (r) => r.state },
      ] }).node));
    }
    if (prof && Object.keys(d).length) body.append(sectionCard(tr('ข้อมูลทั้งหมดในเซฟ'), tr('ทุกอย่างที่เกมเก็บไว้ของผู้เล่นคนนี้ กดที่หัวข้อเพื่อกางดู ไม่มีอะไรถูกซ่อน'), tree(d)));

    const closeBtn = h('button', { type: 'button', class: 'btn', text: tr('ปิด ✕'), onclick: closeModal });
    modal = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === modal) closeModal(); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('ข้อมูลผู้เล่น {name}', { name }) },
        h('div', { class: 'modal-head' },
          h('div', null, h('h2', { text: name }), h('p', { class: 'chart-sub', text: `${row && row.displayName && row.displayName !== row.name ? tr('ชื่อที่แสดง {name} · ', { name: row.displayName }) : ''}UID ${uid}` }), h('div', { style: 'margin-top:6px' }, robloxLink(uid))),
          closeBtn),
        body));
    document.body.append(modal);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onEsc);
    closeBtn.focus();
  }
  function kvList(pairs) {
    const wrap = h('div', { class: 'kv' });
    for (const [k, v] of pairs) wrap.append(h('div', null, h('div', { class: 'k', text: k }), h('div', { class: 'v', text: String(v) })));
    return wrap;
  }

  /* =====================================================================
     TAB: players (roster)
     ===================================================================== */
  const ui = { topCat: null, search: '', cur: null, metric: null, dim: null, cohort: 'daily', event: null, miniShown: 12 };

  function currencyTable(dist, only) {
    const entries = Object.entries(dist || {}).filter(([c]) => !only || c === only);
    if (!entries.length) return empty(tr('ยังไม่มีข้อมูลการกระจายของเงิน'));
    const rows = entries.map(([c, v]) => ({ c, ...v }));
    const num = (k) => ({ key: k, get: (r) => r[k], render: (r) => numNode(r[k]) });
    return dataTable({ rows, cols: [
      { key: 'c', label: tr('ชนิดเงิน'), num: false, get: (r) => curName(r.c) },
      { ...num('players'), label: tr('คนที่มี (คน)') },
      { ...num('total'), label: tr('รวมทั้งเกม') },
      { ...num('p50'), label: tr('ค่ากลาง (p50)') },
      { ...num('p90'), label: 'p90' },
      { ...num('p99'), label: 'p99' },
      { ...num('p999'), label: 'p99.9' },
      { ...num('max'), label: tr('สูงสุด') },
      { key: 'top1Share', label: tr('ท็อป 1% ถือ'), get: (r) => r.top1Share, render: (r) => shareText(r.top1Share) },
      { key: 'top10Share', label: tr('ท็อป 10% ถือ'), get: (r) => r.top10Share, render: (r) => shareText(r.top10Share) },
    ] }).node;
  }
  const CUR_EXPLAIN = 'วิธีอ่าน: ค่ากลาง (p50) คือเงินของคนตรงกลาง คนครึ่งหนึ่งมีน้อยกว่านี้ นี่คือตัวเลขที่ผู้เล่นทั่วไปมีจริง · p90 คือคนที่รวยกว่า 90% ของผู้เล่นมี · p99 คือคนที่รวยกว่า 99% · "ท็อป 1% ถือ" คือสัดส่วนเงินทั้งเกมที่ผู้เล่นรวยสุด 1% ถืออยู่ ถ้าสูงมากแปลว่าเงินกระจุกอยู่กับไม่กี่คน';

  function scanCard(P) {
    const sc = P.scan || {};
    const known = sc.knownPlayers, read = sc.readPlayers;
    const pct = isNum(known) && known > 0 && isNum(read) ? Math.min(100, (read / known) * 100) : isNum(sc.firstPassPct) ? sc.firstPassPct : null;
    const done = !!sc.firstPassDone;
    const box = h('section', { class: 'card' });
    const gen = P.generatedAt ? Date.parse(P.generatedAt) : NaN;
    box.append(h('div', { class: 'status-line' },
      h('b', { text: isNum(read) ? (isNum(known) ? tr('อ่านเซฟผู้เล่นแล้ว {n} จาก {total} คน', { n: nf(read, 0), total: nf(known, 0) }) : tr('อ่านเซฟผู้เล่นแล้ว {n} คน', { n: nf(read, 0) })) : tr('สถานะการอ่านเซฟผู้เล่น') }),
      pct != null ? h('span', { text: `(${nf(pct, pct < 10 ? 1 : 0)}%)` }) : null,
      Number.isFinite(gen) ? h('span', { class: 'chart-sub', text: tr('อัปเดตล่าสุด {time} ({ago})', { time: thFull(gen), ago: H.agoText(gen) }) }) : null));
    if (pct != null) box.append(h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct), 'aria-label': tr('ความคืบหน้าการอ่านเซฟรอบแรก') }, h('i', { style: `width:${pct.toFixed(1)}%` })));
    const bits = [];
    if (isNum(sc.ratePerMin) && sc.ratePerMin > 0) bits.push(tr('อ่านได้ประมาณ {n} คน/นาที', { n: nf(sc.ratePerMin, 0) }));
    if (isNum(sc.readsThisRun)) bits.push(tr('รอบล่าสุดอ่าน {n} คน', { n: nf(sc.readsThisRun, 0) }));
    if (sc.listedAt) { const t = toMs(sc.listedAt); if (t != null) bits.push(tr('รายชื่อผู้เล่นดึงเมื่อ {time}', { time: thFull(t) })); }
    if (isNum(sc.purchasesKnown)) bits.push(tr('รู้ประวัติการซื้อแล้ว {n} รายการ', { n: nf(sc.purchasesKnown, 0) }));
    if (bits.length) box.append(h('p', { class: 'chart-sub', text: bits.join(' · ') }));
    if (!done) {
      let eta = '';
      // The scanner runs about once an hour, so one run's reads is roughly the reads per hour. Until the key listing
      // has finished once, the total number of players is unknown and no finish time is given.
      const perHour = isNum(sc.readsThisRun) && sc.readsThisRun > 0 ? sc.readsThisRun : (isNum(sc.ratePerMin) ? sc.ratePerMin * 40 : 0);
      if (!sc.listedAt && isNum(known)) eta = ' ' + tr('ระบบยังหารายชื่อผู้เล่นไม่ครบ (เจอแล้ว {n} คน) จะบอกเวลาที่คาดว่าเสร็จได้เมื่อหารายชื่อครบ', { n: nf(known, 0) });
      else if (isNum(known) && isNum(read) && perHour > 0) { const mins = Math.max(0, (known - read) / perHour * 60); eta = ' ' + (mins < 90 ? tr('คาดว่าเสร็จในอีกประมาณ {n} นาที', { n: Math.ceil(mins) }) : tr('คาดว่าเสร็จในอีกประมาณ {n} ชั่วโมง', { n: nf(mins / 60, mins > 600 ? 0 : 1) })); }
      box.append(h('div', { style: 'height:10px' }), legendNote(tr('ระบบยังอ่านเซฟรอบแรกไม่ครบ (ประมาณ {pct}% ของผู้เล่น) ตัวเลขในหน้านี้จึงเป็นข้อมูลบางส่วน อาจเปลี่ยนไปเรื่อยๆ จนกว่าจะอ่านครบ', { pct: pct != null ? nf(pct, 0) : '?' }) + eta));
    } else box.append(h('p', { class: 'chart-sub', text: tr('อ่านเซฟรอบแรกครบแล้ว ต่อไปจะอัปเดตผู้เล่นที่เปลี่ยนแปลงเรื่อยๆ') }));
    return box;
  }

  const SUMMARY = [
    ['players', 'ผู้เล่นทั้งหมดที่ระบบเห็น', 'จำนวนผู้เล่นที่อ่านเซฟได้ ยิ่งเยอะยิ่งดี', (v) => nf(v, 0)],
    ['activeDay', 'เล่นใน 24 ชั่วโมงล่าสุด', 'ผู้เล่นที่เข้าเกมในวันที่ผ่านมา ยิ่งเยอะยิ่งดี', (v) => nf(v, 0)],
    ['activeWeek', 'เล่นใน 7 วันล่าสุด', 'ผู้เล่นที่เข้าเกมในสัปดาห์ที่ผ่านมา ยิ่งเยอะยิ่งดี', (v) => nf(v, 0)],
    ['newPlayersWeek', 'ผู้เล่นใหม่ 7 วันล่าสุด', 'คนที่เพิ่งสร้างบัญชีในเกมสัปดาห์นี้ ยิ่งเยอะยิ่งดี', (v) => nf(v, 0)],
    ['tutorialDonePct', 'ผ่าน Tutorial แล้ว', 'กี่ % ของผู้เล่นที่เล่น Tutorial จนจบ ยิ่งสูงยิ่งดี (ต่ำ = ผู้เล่นใหม่หลุดตั้งแต่ต้น)', (v) => nf(v, 1) + '%'],
    ['payers', 'คนที่เคยจ่าย Robux', 'ผู้เล่นที่เคยซื้อของในเกมอย่างน้อย 1 ครั้ง ยิ่งเยอะยิ่งดี', (v) => nf(v, 0)],
    ['robuxSpentTotal', 'Robux ที่ผู้เล่นจ่ายรวม', 'ยอดซื้อรวมตลอดเวลาจากผู้เล่นที่อ่านเซฟแล้ว ยิ่งเยอะยิ่งดี', (v) => robuxText(v)],
  ];

  function topCard(P) {
    const top = P.top || {};
    const cats = [...TOP_ORDER.filter((k) => Array.isArray(top[k])), ...Object.keys(top).filter((k) => !TOP_ORDER.includes(k) && Array.isArray(top[k]))];
    if (!cats.length) return h('section', { class: 'card' }, empty(tr('ยังไม่มีข้อมูลอันดับ')));
    if (!cats.includes(ui.topCat)) ui.topCat = cats[0];
    const host = h('div');
    const draw = () => {
      const list = (top[ui.topCat] || []).slice(0, 100).map((r, i) => ({ ...r, rank: i + 1 }));
      const info = TOP_TH[ui.topCat];
      host.replaceChildren(
        explain(tr('{what} (สูงสุด 100 อันดับ) · กดที่แถวหรือปุ่ม "ดูโปรไฟล์" เพื่อเปิดข้อมูลของผู้เล่น', { what: info ? tr(info[1]) : tr('เรียงจากมากไปน้อย') })),
        dataTable({ rows: list, sortKey: null, cols: [
          { key: 'rank', label: tr('อันดับ'), get: (r) => r.rank },
          { key: 'name', label: tr('ผู้เล่น'), num: false, wrap: true, sortable: false, render: (r) => h('span', null, r.name || r.displayName || `UID ${r.uid}`, r.displayName && r.displayName !== r.name ? h('span', { class: 'sub', text: r.displayName }) : null) },
          { key: 'value', label: topLabel(ui.topCat), get: (r) => r.value, render: (r) => topValue(ui.topCat, r.value) },
          { key: 'act', label: '', num: false, sortable: false, render: (r) => h('span', null,
            P.profiles && P.profiles[r.uid] ? h('button', { type: 'button', class: 'linkbtn', text: tr('ดูโปรไฟล์'), onclick: (e) => { e.stopPropagation(); openProfile(r.uid); } }) : null, ' ', robloxLink(r.uid, 'Roblox')) },
        ], onRow: (r) => openProfile(r.uid), emptyText: tr('ยังไม่มีข้อมูลในอันดับนี้') }).node);
    };
    const card = h('section', { class: 'card' }, chips(cats.map((c) => ({ value: c, label: topLabel(c) })), ui.topCat, (v) => { ui.topCat = v; draw(); }), host);
    draw();
    return card;
  }

  function flaggedCard(P) {
    const fl = P.flagged || [];
    if (!fl.length) return h('section', { class: 'card' }, h('div', { class: 'badge' }, icon('good'), h('div', null, h('b', { text: tr('ไม่พบผู้เล่นที่ตัวเลขผิดปกติ') }), h('span', { class: 'detail', text: tr('ดีมาก ยังไม่เจอใครที่เงินหรือตัวเลขเพี้ยนจนน่าสงสัย') }))));
    return h('section', { class: 'card' }, h('div', { class: 'badge' }, icon('warning'), h('div', null, h('b', { text: tr('ควรระวัง: พบ {n} คน', { n: nf(fl.length, 0) }) }), h('span', { class: 'detail', text: tr('ตัวเลขของคนกลุ่มนี้สูงหรือต่ำเกินกว่าที่เล่นปกติจะเป็นได้ อาจเป็นบั๊กหรือการโกง ยิ่งน้อยยิ่งดี กดที่แถวเพื่อดูข้อมูลเซฟ')}))),
      h('div', { style: 'height:10px' }),
      dataTable({ rows: fl, pageSize: 25, sortKey: null, onRow: (r) => openProfile(r.uid), cols: [
        { key: 'name', label: tr('ผู้เล่น'), num: false, wrap: true, get: (r) => r.name || r.displayName, render: (r) => h('span', null, r.name || r.displayName || `UID ${r.uid}`, h('span', { class: 'sub', text: `UID ${r.uid}` })) },
        { key: 'reason', label: tr('สิ่งที่ผิดปกติ'), num: false, wrap: true, get: (r) => r.reason, render: (r) => h('span', null, h('span', { class: 'warn-chip' }, icon('warning', 14), tr('ควรตรวจ')), h('span', { class: 'sub', text: reasonTh(r.reason) }), h('span', { class: 'sub', text: tr('รหัสเหตุผล: {reason}', { reason: r.reason == null ? DASH : tr(String(r.reason)) }) })) },
        { key: 'field', label: tr('ช่องข้อมูล'), num: false, get: (r) => (FIELD_TH[r.field] ? `${tr(FIELD_TH[r.field])} (${r.field})` : r.field) },
        { key: 'value', label: tr('ค่าที่พบ'), get: (r) => r.value, render: (r) => numNode(r.value) },
        { key: 'since', label: tr('พบตั้งแต่'), num: false, get: (r) => r.since, sv: (r) => toMs(r.since), render: (r) => dateText(r.since) },
      ] }).node);
  }

  function distCards(P) {
    const D = P.distributions || {};
    const out = [];
    const bar = (titleText, sub, items, opt) => out.push(chartCard({ title: titleText, subtitle: sub, build: () => orderedBars(items, opt) }));
    if (Array.isArray(D.level) && D.level.length) bar(tr('ผู้เล่นแต่ละช่วงเลเวล'), tr('ถ้าคนกองอยู่ช่วงต้นมาก แปลว่าผู้เล่นหลุดก่อนเล่นไปไกล ยิ่งกระจายถึงเลเวลสูงยิ่งดี'), D.level.map((x) => ({ key: x.key, v: x.n })), { labelFn: (x) => (/^\d+$/.test(String(x.key)) ? tr('เลเวล {n}', { n: x.key }) : tr(String(x.key))) });
    if (Array.isArray(D.campaign) && D.campaign.length) bar(tr('ผู้เล่นไปถึงด่านไหนของเนื้อเรื่อง'), tr('ผู้เล่นไปได้ไกลแค่ไหนในโหมดเนื้อเรื่อง ถ้าหลุดเยอะที่ด่านไหน ด่านนั้นอาจยากหรือน่าเบื่อเกินไป'), D.campaign.map((x) => ({ key: x.key, label: x.label, v: x.n })));
    if (Array.isArray(D.bpTier) && D.bpTier.length) bar(tr('เทียร์ Battle Pass'), tr('ผู้เล่นไต่ Battle Pass ไปถึงเทียร์ไหน ยิ่งกระจายไกลยิ่งดี'), D.bpTier.map((x) => ({ key: x.key, v: x.n })), { labelFn: (x) => (/^\d+$/.test(String(x.key)) ? tr('เทียร์ {n}', { n: x.key }) : tr(String(x.key))) });
    if (Array.isArray(D.playTime) && D.playTime.length) bar(tr('เวลาเล่นรวมของผู้เล่น'), tr('ผู้เล่นเล่นรวมกันนานแค่ไหน ยิ่งมีคนเล่นนานเยอะยิ่งแปลว่าเกมติดคน'), D.playTime.map((x) => ({ key: x.key, v: x.n })));
    if (Array.isArray(D.lastSeen) && D.lastSeen.length) bar(tr('ผู้เล่นเข้าเกมล่าสุดเมื่อไหร่'), tr('คนที่เพิ่งเข้าเกมเมื่อไม่นานมาก = ยังเล่นอยู่ ถ้าส่วนใหญ่หายไปนานแล้ว แปลว่าผู้เล่นทยอยเลิกเล่น'), D.lastSeen.map((x) => ({ key: x.key, v: x.n })));
    return out;
  }

  function charactersCard(P) {
    const list = (P.distributions && P.distributions.characters) || [];
    if (!list.length) return null;
    const denom = (P.scan && P.scan.readPlayers) || (P.summary && P.summary.players);
    const rows = list.map((c) => ({ ...c, share: isNum(denom) && denom > 0 && isNum(c.owners) ? c.owners / denom : (isNum(c.pct) ? (c.pct > 1 ? c.pct / 100 : c.pct) : null) }));
    return h('section', { class: 'card' }, h('h3', { class: 'sec', text: tr('ตัวละครที่ผู้เล่นมี') }),
      explain(tr('ตัวละครไหนมีคนครอบครองมากหรือน้อย และเลเวลเฉลี่ยเท่าไหร่ ถ้าตัวละครไหนแทบไม่มีใครมี อาจหายากเกินไปหรือไม่น่าเล่น')),
      dataTable({ rows, sortKey: 'owners', pageSize: 25, cols: [
        { key: 'id', label: tr('ตัวละคร'), num: false, get: (r) => r.id },
        { key: 'owners', label: tr('คนที่มี (คน)'), get: (r) => r.owners, render: (r) => numNode(r.owners) },
        { key: 'share', label: tr('% ของผู้เล่น'), get: (r) => r.share, render: (r) => (r.share == null ? DASH : pctText(r.share)) },
        { key: 'avgLevel', label: tr('เลเวลเฉลี่ย'), get: (r) => r.avgLevel, render: (r) => (isNum(r.avgLevel) ? nf(r.avgLevel, 1) : DASH) },
      ] }).node);
  }

  function searchCard(P) {
    const rows = P.players || [];
    const info = h('p', { class: 'chart-sub' });
    const tbl = dataTable({ rows, sortKey: 'level', pageSize: 50, onRow: (r) => openProfile(r.uid), emptyText: tr('ไม่พบผู้เล่นที่ตรงกับคำค้น'), cols: [
      { key: 'name', label: tr('ผู้เล่น'), num: false, wrap: true, get: (r) => (r.name || r.displayName || '').toLowerCase(), render: (r) => h('span', null, r.name || r.displayName || `UID ${r.uid}`, h('span', { class: 'sub', text: `${r.displayName && r.displayName !== r.name ? r.displayName + ' · ' : ''}UID ${r.uid}` })) },
      { key: 'level', label: tr('เลเวล'), get: (r) => r.level, render: (r) => numNode(r.level) },
      { key: 'coin', label: tr('เหรียญ'), get: (r) => r.coin, render: (r) => numNode(r.coin) },
      { key: 'gem', label: tr('เพชร'), get: (r) => r.gem, render: (r) => numNode(r.gem) },
      { key: 'magicule', label: 'Magicule', get: (r) => r.magicule, render: (r) => numNode(r.magicule) },
      { key: 'robuxSpent', label: tr('Robux ที่จ่าย'), get: (r) => r.robuxSpent, render: (r) => (isNum(r.robuxSpent) ? robuxText(r.robuxSpent) : DASH) },
      { key: 'playSeconds', label: tr('เวลาเล่น'), get: (r) => r.playSeconds, render: (r) => dur(r.playSeconds) },
      { key: 'kills', label: tr('ฆ่ามอนสเตอร์'), get: (r) => r.kills, render: (r) => numNode(r.kills) },
      { key: 'lastUpdate', label: tr('เห็นล่าสุด'), get: (r) => toMs(r.lastUpdate), render: (r) => dateText(r.lastUpdate) },
    ] });
    const apply = () => {
      const q = ui.search.trim().toLowerCase();
      const res = q ? rows.filter((r) => r._q.includes(q)) : rows;
      tbl.setRows(res);
      info.textContent = q ? tr('พบ {n} คน จากทั้งหมด {total}', { n: nf(res.length, 0), total: nf(rows.length, 0) }) : tr('ผู้เล่นทั้งหมด {n} คน (ในรายการนี้)', { n: nf(rows.length, 0) });
    };
    let t = null;
    const input = h('input', { type: 'search', placeholder: tr('พิมพ์ชื่อ ชื่อที่แสดง หรือ UID'), 'aria-label': tr('ค้นหาผู้เล่น'), value: ui.search, oninput: (e) => { ui.search = e.target.value; clearTimeout(t); t = setTimeout(apply, 200); } });
    apply();
    return h('section', { class: 'card' }, h('div', { class: 'field' }, h('label', { text: tr('ค้นหา:') }), input), info, tbl.node);
  }

  function renderRoster(out) {
    const gate = fileGate('players');
    if (gate) { out.push(gate); return; }
    const P = store.players.data;
    out.push(scanCard(P));
    const tiles = SUMMARY.filter(([k]) => P.summary && P.summary[k] != null).map(([k, n, d, f]) => tile(tr(n), isNum(P.summary[k]) ? f(P.summary[k]) : String(P.summary[k]), tr(d)));
    const known = new Set(SUMMARY.map((x) => x[0]));
    for (const [k, v] of Object.entries(P.summary || {})) if (!known.has(k)) tiles.push(tile(k, isObj(v) ? fmtAny(k, v) : fmtAny(k, v), tr('ตัวเลขเพิ่มเติมจากระบบ (ยังไม่มีคำอธิบายภาษาไทย)')));
    if (tiles.length) out.push(title(tr('ตัวเลขสรุป')), h('div', { class: 'tiles' }, tiles));
    out.push(title(tr('อันดับผู้เล่น')), topCard(P));
    out.push(title(tr('ผู้เล่นที่ตัวเลขผิดปกติ')), flaggedCard(P));
    const dc = distCards(P);
    out.push(title(tr('ผู้เล่นกระจายตัวอย่างไร')));
    if (dc.length) out.push(h('div', { class: 'charts mini' }, dc)); else out.push(h('section', { class: 'card' }, empty(tr('ยังไม่มีข้อมูลการกระจายตัว'))));
    const cc = charactersCard(P);
    if (cc) out.push(h('div', { style: 'height:16px' }), cc);
    out.push(title(tr('เงินในเกมกระจายตัวอย่างไร')), h('section', { class: 'card' }, explain(tr(CUR_EXPLAIN)), currencyTable(P.distributions && P.distributions.currencies)));
    out.push(title(tr('ค้นหาผู้เล่น')), searchCard(P));
  }

  /* =====================================================================
     TAB: economy
     ===================================================================== */
  const lastN = (pts, n) => pts.slice(-n);
  const sum = (pts) => pts.reduce((a, p) => a + p.v, 0);

  function economyBody(eco, cur) {
    const dly = (eco.daily && eco.daily[cur]) || {};
    const wallet = ymdPts(dly.wallet).sort((a, b) => a.x - b.x);
    const earned = ymdPts(dly.earned).sort((a, b) => a.x - b.x);
    const spent = ymdPts(dly.spent).sort((a, b) => a.x - b.x);
    const tx = ymdPts(dly.transactions).sort((a, b) => a.x - b.x);
    const e7 = sum(lastN(earned, 7)), s7 = sum(lastN(spent, 7));
    const ratio = s7 > 0 ? e7 / s7 : null;
    const wNow = wallet.length ? wallet[wallet.length - 1] : null;
    const wrap = h('div');

    let st, label, detail;
    if (ratio == null) { st = 'neutral'; label = e7 > 0 ? tr('ยังไม่มีการใช้เงิน') : tr('ยังไม่มีข้อมูล'); detail = e7 > 0 ? tr('ผู้เล่นได้เงินแต่ยังไม่ใช้เลย') : null; }
    else if (ratio >= 3) { st = 'serious'; label = tr('เงินเฟ้อ ควรแก้เร็ว'); detail = tr('เงินเข้ามากกว่าเงินออก {n} เท่า ผู้เล่นสะสมเงินเร็วกว่าที่ใช้ ของในเกมจะรู้สึกถูกลงเรื่อยๆ', { n: nf(ratio, 1) }); }
    else if (ratio >= 1.5) { st = 'warning'; label = tr('เริ่มเฟ้อ ควรระวัง'); detail = tr('เงินเข้ามากกว่าเงินออก {n} เท่า ลองเพิ่มของให้ใช้เงินหรือลดแหล่งได้เงิน', { n: nf(ratio, 1) }); }
    else if (ratio >= 0.7) { st = 'good'; label = tr('สมดุลดี'); detail = tr('เงินเข้าและออกใกล้เคียงกัน (เข้า {n} เท่าของที่ออก)', { n: nf(ratio, 2) }); }
    else { st = 'warning'; label = tr('เงินออกมากกว่าเข้า'); detail = tr('ผู้เล่นใช้เงินมากกว่าที่หาได้ (เข้า {n} เท่าของที่ออก) ผู้เล่นอาจรู้สึกว่าเงินไม่พอ', { n: nf(ratio, 2) }); }

    wrap.append(h('div', { class: 'tiles' },
      tile(tr('เงินในกระเป๋าเฉลี่ยตอนนี้'), wNow ? numNode(wNow.v) : DASH, tr('ผู้เล่น 1 คนถือ{cur}เฉลี่ยเท่าไหร่', { cur: curShort(cur) }) + (wNow ? ' ' + tr('(ข้อมูลวันที่ {date})', { date: H.thDateUTC(wNow.x) }) : '') + ' ' + tr('ตัวเลขเฉลี่ยถูกดึงขึ้นโดยบัญชีที่รวยมากไม่กี่คน ดูค่ากลางจริงด้านล่าง')),
      tile(tr('ได้รับ 7 วันล่าสุด'), numNode(e7), tr('รวม{cur}ที่ผู้เล่นทุกคนได้รับใน 7 วันล่าสุด (นับรวมวันล่าสุดที่อาจยังไม่ครบวัน)', { cur: curShort(cur) })),
      tile(tr('ใช้ไป 7 วันล่าสุด'), numNode(s7), tr('รวม{cur}ที่ผู้เล่นใช้จ่ายไปใน 7 วันล่าสุด', { cur: curShort(cur) })),
      tile(tr('เงินเข้า ÷ เงินออก'), ratio == null ? DASH : tr('{n} เท่า', { n: nf(ratio, ratio < 10 ? 2 : 1) }),
        tr('ถ้าใกล้ 1 แปลว่าเงินสมดุล ถ้ามากกว่า 2-3 เท่าต่อเนื่อง เงินในเกมจะเฟ้อ (ผู้เล่นมีเงินล้น ของเลยไม่แพง) ถ้าต่ำกว่า 0.7 ผู้เล่นอาจขาดเงิน'), statusBadge(st, label, detail))));

    const mk = (t, sub, build) => chartCard({ title: t, subtitle: sub, build });
    const dayChart = (series, aria) => (w) => dayLine({ w, series, unit: 'count', h: 240, aria });
    const hourly = ((eco.hourly48h && eco.hourly48h[cur]) || []).map((p) => ({ x: Date.parse(p.t), e: p.earned, s: p.spent })).filter((p) => Number.isFinite(p.x)).sort((a, b) => a.x - b.x);
    const charts = [
      mk(tr('เงินในกระเป๋าเฉลี่ยต่อคน ({cur})', { cur: curShort(cur) }), tr('ถ้าเส้นขึ้นเรื่อยๆ ผู้เล่นกำลังสะสมเงินไว้ไม่ใช้ (ระวังเงินเฟ้อ) ถ้าคงที่ แปลว่าเงินสมดุล'),
        dayChart([{ name: tr('เงินในกระเป๋าเฉลี่ย'), color: 'var(--s1)', pts: cutDays(wallet) }], tr('เงินในกระเป๋าเฉลี่ย'))),
      mk(tr('เงินที่ได้รับ เทียบกับเงินที่ใช้ไป (รายวัน)'), tr('สองเส้นอยู่ในหน่วยเดียวกัน ถ้าเส้นสีฟ้า (ได้รับ) อยู่เหนือเส้นสีส้ม (ใช้ไป) มากๆ ต่อเนื่อง แปลว่าเงินเริ่มเฟ้อ'),
        dayChart([{ name: tr('ได้รับ'), color: 'var(--s1)', pts: cutDays(earned) }, { name: tr('ใช้ไป'), color: 'var(--s2)', pts: cutDays(spent) }], tr('เงินที่ได้รับและใช้ไป'))),
      mk(tr('จำนวนครั้งที่ได้รับ/ใช้เงิน (รายวัน)'), tr('นับจำนวนครั้งที่เกิดธุรกรรม ยิ่งเยอะแปลว่าผู้เล่นขยับเงินบ่อย (เล่นเยอะ)'),
        dayChart([{ name: tr('จำนวนครั้ง'), color: 'var(--s1)', pts: cutDays(tx) }], tr('จำนวนธุรกรรม'))),
      mk(tr('เงินที่ได้รับ เทียบกับใช้ไป 48 ชั่วโมงล่าสุด (รายชั่วโมง)'), tr('ดูว่าช่วงเวลาไหนของวันที่ผู้เล่นได้และใช้เงินเยอะ'),
        (w) => {
          if (!hourly.length) return emptyChart(tr('ยังไม่มีข้อมูลรายชั่วโมง'));
          return lineChart({ w, h: 240, unit: 'count', ticks: hourTicksFit, fullX: H.thDateTimeLocal, xName: tr('เวลา'), aria: tr('เงินรายชั่วโมง'),
            series: [{ name: tr('ได้รับ'), color: 'var(--s1)', pts: hourly.filter((p) => isNum(p.e)).map((p) => ({ x: p.x, v: p.e })) }, { name: tr('ใช้ไป'), color: 'var(--s2)', pts: hourly.filter((p) => isNum(p.s)).map((p) => ({ x: p.x, v: p.s })) }] });
        }),
    ];
    wrap.append(h('div', { style: 'height:16px' }), h('div', { class: 'charts mini two' }, charts));

    const bt = (eco.byType7d && eco.byType7d[cur]) || {}, bs = (eco.bySku7d && eco.bySku7d[cur]) || {};
    const bars = (t, sub, items) => chartCard({ title: t, subtitle: sub, build: () => rankBars(items || [], 'count') });
    wrap.append(title(tr('เงินมาจากไหน ไปไหน (7 วันล่าสุด)')),
      h('div', { class: 'charts mini two' },
        bars(tr('ได้รับจากอะไร (แยกตามประเภท)'), tr('ช่องทางที่ผู้เล่นได้เงินมากที่สุด ถ้าช่องเดียวครอบงำเกือบทั้งหมด เศรษฐกิจพึ่งช่องนั้นมากเกินไป'), bt.earned),
        bars(tr('ใช้ไปกับอะไร (แยกตามประเภท)'), tr('ช่องทางที่เงินไหลออกมากที่สุด ถ้าออกน้อยมาก เงินจะสะสมจนเฟ้อ'), bt.spent),
        bars(tr('ได้รับจากไอเท็มอะไร'), tr('ไอเท็มหรือรางวัลที่ให้เงินมากที่สุด'), bs.earned),
        bars(tr('ใช้ไปซื้อไอเท็มอะไร'), tr('ของที่ผู้เล่นใช้เงินซื้อมากที่สุด'), bs.spent)));
    return wrap;
  }

  function renderEconomy(out, ctx) {
    const eco = state.dash && state.dash.economy;
    if (!ctx.hasDash) { out.push(ctx.waiting()); return; }
    if (!eco || !eco.daily) {
      out.push(h('div', { class: 'loading-box' }, h('div', { text: tr('ยังไม่มีข้อมูล ระบบกำลังเริ่มเก็บ') }), h('p', { class: 'chart-sub', text: tr('ข้อมูลเศรษฐกิจจะปรากฏหลังจากระบบดึงข้อมูลรอบถัดไป (อัปเดตทุกชั่วโมง)') })));
      return;
    }
    const curs = (eco.currencies && eco.currencies.length ? eco.currencies : Object.keys(eco.daily));
    if (!curs.includes(ui.cur)) ui.cur = curs[0];
    const errs = eco.errors ? Object.keys(eco.errors) : [];
    if (errs.length) out.push(h('div', { class: 'note' }, icon('warning', 14), tr('ข้อมูลเศรษฐกิจบางส่วนดึงไม่ได้ ({n} รายการ)', { n: errs.length })), h('div', { style: 'height:12px' }));
    const body = panel(() => economyBody(eco, ui.cur));
    const distHost = panel(() => distBlock(ui.cur));
    out.push(h('div', { class: 'field' }, h('span', { text: tr('เลือกชนิดเงิน:') })),
      chips(curs.map((c) => ({ value: c, label: curName(c) })), ui.cur, (v) => { ui.cur = v; body.update(); distHost.update(); }),
      body.box, title(tr('ผู้เล่นมีเงินกันคนละเท่าไหร่ (ข้อมูลจริงรายคน)')), distHost.box);
    if (eco.at) out.push(h('p', { class: 'chart-sub', style: 'margin-top:14px', text: tr('ข้อมูลเศรษฐกิจอัปเดตเมื่อ {time} · อัปเดตทุกชั่วโมง', { time: thFull(Date.parse(eco.at)) }) }));
  }

  function distBlock(cur) {
    const gate = fileGate('players');
    const card = h('section', { class: 'card' });
    if (gate) { card.append(['idle', 'loading'].includes(store.players.status) ? loadingBox(tr('กำลังเปิดข้อมูลผู้เล่น...')) : empty(tr('ยังไม่มีข้อมูลผู้เล่นรายคน ระบบกำลังเริ่มเก็บ จึงยังดูการกระจายตัวของเงินไม่ได้'))); return card; }
    const P = store.players.data;
    const dist = P.distributions && P.distributions.currencies;
    const c = dist && dist[cur];
    if (!c) { card.append(empty(tr('ยังไม่มีข้อมูลการกระจายตัวของ{cur}', { cur: curShort(cur) }))); return card; }
    const sc = P.scan || {};
    if (!sc.firstPassDone) card.append(legendNote(tr('ระบบยังอ่านเซฟผู้เล่นรอบแรกไม่ครบ ตัวเลขด้านล่างเป็นข้อมูลบางส่วน')), h('div', { style: 'height:10px' }));
    const avg = isNum(c.total) && isNum(c.players) && c.players > 0 ? c.total / c.players : null;
    card.append(
      explain(tr('ค่าเฉลี่ยของ Roblox ถูกดึงขึ้นโดยบัญชีที่รวยมากไม่กี่คน จึงไม่ใช่ตัวเลขที่ผู้เล่นทั่วไปมีจริง ให้ดู "ค่ากลาง" (p50) แทน') + (avg != null ? ' ' + tr('ตัวอย่างตอนนี้: ค่าเฉลี่ย {avg} แต่คนตรงกลางมีแค่ {mid}', { avg: big(avg), mid: big(c.p50) }) : '')),
      currencyTable(dist, cur), h('p', { class: 'explain', style: 'margin-top:10px', text: tr(CUR_EXPLAIN) }));
    return card;
  }

  /* =====================================================================
     TAB: explore
     ===================================================================== */
  function metricOptions(E) {
    const keys = new Set([...(E.cards || []).map((c) => c.metric), ...Object.keys(E.totals || {})]);
    return [...keys].map((k) => ({ key: k, info: metricInfo(k) })).sort((a, b) => tr(a.info.name).localeCompare(tr(b.info.name), locale()));
  }
  const betterText = (b) => (b === 'up' ? tr('ยิ่งสูงยิ่งดี') : b === 'down' ? tr('ยิ่งต่ำยิ่งดี') : tr('ไม่มีดี/ไม่ดีตายตัว ใช้ดูแนวโน้ม'));
  const dimLabel = (d) => (DIM_TH[d] ? tr(DIM_TH[d]) : d);

  function dimChoices(E, metric) {
    const out = [];
    if (E.totals && E.totals[metric]) out.push({ id: 'none', label: tr(DIM_TH.none), items: [{ key: 'all', label: tr('รวมทุกคน'), total: null, points: E.totals[metric] }] });
    for (const c of E.cards || []) {
      if (c.metric !== metric) continue;
      if (c.dim === 'none' || c.dim === '' || c.dim == null) { if (!out.length) out.push({ id: 'none', label: tr(DIM_TH.none), items: c.items || [] }); continue; }
      out.push({ id: c.dim, label: dimLabel(c.dim), items: c.items || [] });
    }
    return out;
  }

  function explorerBody(E) {
    const wrap = h('div');
    const info = metricInfo(ui.metric);
    const dims = dimChoices(E, ui.metric);
    if (!dims.length) { wrap.append(h('section', { class: 'card' }, empty(tr('ตัวเลขนี้ยังไม่มีข้อมูล')))); return wrap; }
    if (!dims.some((d) => d.id === ui.dim)) ui.dim = dims[0].id;
    const dim = dims.find((d) => d.id === ui.dim);
    const unit = info.unit;
    const items = dim.items.map((it) => {
      const pts = ymdPts(it.points).sort((a, b) => a.x - b.x);
      const total = isNum(it.total) ? it.total : (pts.length ? (['count', 'robux', 'usd'].includes(unit) ? sum(pts) : sum(pts) / pts.length) : null);
      return { ...it, pts, total, last: pts.length ? pts[pts.length - 1].v : null, label: H.labelOf(it, dim.id === 'Country') };
    }).sort((a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity));

    wrap.append(h('div', { class: 'big-note' }, icon('neutral', 14), h('div', null, h('b', { text: tr(info.name) }), h('div', { text: `${tr(info.desc)} (${betterText(info.better)})` }))), h('div', { style: 'height:14px' }));
    const top = items.slice(0, 8);
    const multi = dim.id !== 'none';
    const additive = ['count', 'robux', 'usd', 'hours'].includes(unit);
    const lineCard = chartCard({
        title: multi ? tr('{name} แยกตาม{dim} รายวัน', { name: tr(info.name), dim: dim.label }) : tr('{name} รายวัน', { name: tr(info.name) }),
        subtitle: items.length > 8 ? tr('แสดง 8 อันดับแรกจากทั้งหมด {n} กลุ่ม ที่เหลือดูได้ในตารางด้านล่าง', { n: items.length }) : tr('เอาเมาส์ชี้ที่กราฟเพื่อดูตัวเลขของแต่ละวัน'),
        build: (w) => dayLine({ w, h: 280, unit, aria: tr(info.name), series: top.map((it, i) => ({ name: it.label, color: `var(--s${i + 1})`, pts: it.pts })) }),
      });
    const barCard = chartCard({
        title: multi ? tr('เปรียบเทียบ{dim}', { dim: dim.label }) : tr('ค่ารวมของช่วงนี้'),
        subtitle: additive ? tr('ค่ารวมตลอดช่วงข้อมูล แท่งยาวคือมาก') : tr('ค่าเฉลี่ยตลอดช่วงข้อมูล แท่งยาวคือสูง'),
        build: () => rankBars(items.map((it) => ({ key: it.key, label: it.label, v: it.total, done: true })), unit, { additive }),
      });
    wrap.append(h('div', { class: 'charts' }, multi ? [lineCard, barCard] : [lineCard]));
    const share = additive ? items.reduce((a, it) => a + Math.max(0, it.total || 0), 0) : 0;
    wrap.append(h('div', { style: 'height:16px' }), h('section', { class: 'card' }, h('h3', { class: 'sec', text: tr('ตารางทุกกลุ่ม') }),
      explain(additive ? tr('ค่ารวมตลอดช่วงข้อมูล และค่าของวันล่าสุด กดหัวตารางเพื่อเรียงลำดับ') : tr('ค่าเฉลี่ยตลอดช่วงข้อมูล และค่าของวันล่าสุด กดหัวตารางเพื่อเรียงลำดับ')),
      dataTable({ rows: items, sortKey: 'total', cols: [
        { key: 'label', label: multi ? dim.label : tr('รายการ'), num: false, wrap: true, get: (r) => r.label },
        { key: 'total', label: additive ? tr('ค่ารวม') : tr('ค่าเฉลี่ย'), get: (r) => r.total, render: (r) => fmt(r.total, unit) },
        ...(additive && multi ? [{ key: 'share', label: tr('สัดส่วน'), get: (r) => (share > 0 ? (r.total || 0) / share : null), render: (r) => (share > 0 ? pctText((r.total || 0) / share) : DASH) }] : []),
        { key: 'last', label: tr('ค่าวันล่าสุด'), get: (r) => r.last, render: (r) => fmt(r.last, unit) },
      ] }).node));
    return wrap;
  }

  function heatStep(f) { return Math.min(6, Math.max(1, Math.ceil(f * 6) || 1)); }
  function cohortCard(E) {
    const C = E.cohort || {};
    const kinds = ['daily', 'weekly'].filter((k) => Array.isArray(C[k]) && C[k].length);
    if (!kinds.length) return null;
    if (!kinds.includes(ui.cohort)) ui.cohort = kinds[0];
    const host = h('div');
    const draw = () => {
      const list = C[ui.cohort];
      const daily = ui.cohort === 'daily';
      const unitHead = (d) => (daily ? tr('วัน{d}', { d }) : tr('สัปดาห์{d}', { d }));
      const days = [...new Set(list.flatMap((c) => (c.points || []).map((p) => p.day)))].filter(isNum).sort((a, b) => a - b).slice(0, ui.cohort === 'daily' ? 31 : 13);
      const vals = list.flatMap((c) => (c.points || []).filter((p) => isNum(p.v) && p.day > 0).map((p) => p.v));
      const asPct = vals.length && Math.max(...vals) > 1.0001; // someone sent 0..100 instead of 0..1
      const f1 = (v) => (asPct ? v / 100 : v);
      const maxV = Math.max(0.0001, ...vals.map(f1));
      const rows = list.slice().sort((a, b) => String(b.cohort).localeCompare(String(a.cohort))).slice(0, 60);
      const byDay = (c) => new Map((c.points || []).map((p) => [p.day, p.v]));
      const head = h('tr', null, h('th', { class: 'l', scope: 'col', text: tr('รุ่นที่เริ่มเล่น') }), ...days.map((d) => h('th', { scope: 'col', text: unitHead(d) })));
      const body = rows.map((c) => {
        const m = byDay(c);
        const row = h('tr', null, h('th', { class: 'l', scope: 'row', text: /^\d{4}-\d\d-\d\d$/.test(c.cohort) ? H.thYmd(c.cohort) : String(c.cohort) }));
        days.forEach((d) => {
          const v = m.get(d);
          if (!isNum(v)) { row.append(h('td', { class: 'nil', text: DASH })); return; }
          const f = f1(v);
          const td = h('td', { class: `hm${d === 0 ? 6 : heatStep(f / maxV)}`, text: nf(f * 100, f * 100 < 10 ? 1 : 0) + '%' });
          const on = (e) => showTip(e.clientX, e.clientY, tr('รุ่น {c}', { c: row.firstChild.textContent }), [{ color: null, name: daily ? tr('วันที่ {d}', { d }) : tr('สัปดาห์ที่ {d}', { d }), value: nf(f * 100, 1) + '%' }]);
          td.addEventListener('pointermove', on); td.addEventListener('pointerleave', hideTip);
          row.append(td);
        });
        return row;
      });
      const avg = h('tr', null, h('th', { class: 'l', scope: 'row', text: tr('เฉลี่ยทุกรุ่น') }), ...days.map((d) => {
        const vs = rows.map((c) => byDay(c).get(d)).filter(isNum);
        return h('td', { class: 'nil', style: 'font-weight:700', text: vs.length ? nf(f1(vs.reduce((a, v) => a + v, 0) / vs.length) * 100, 1) + '%' : DASH });
      }));
      const legend = h('div', { class: 'heat-legend' }, tr('น้อย'), ...[1, 2, 3, 4, 5, 6].map((i) => h('i', { class: `hm${i}`, title: `${nf(((i - 1) / 6) * maxV * 100, 0)}-${nf((i / 6) * maxV * 100, 0)}%` })), daily ? tr('มาก (สีเข้มสุด = {n}% ขึ้นไป ไม่นับวันที่ 0 ซึ่งเป็น 100% เสมอ)', { n: nf(maxV * 100, 0) }) : tr('มาก (สีเข้มสุด = {n}% ขึ้นไป ไม่นับสัปดาห์ที่ 0 ซึ่งเป็น 100% เสมอ)', { n: nf(maxV * 100, 0) }));
      host.replaceChildren(h('div', { class: 'heat-wrap' }, h('table', { class: 'heat' }, h('thead', null, head), h('tbody', null, body, avg))), legend);
    };
    const card = h('section', { class: 'card' }, h('h3', { class: 'sec', text: tr('ผู้เล่นกลับมาเล่นต่อกี่ % (ตารางตามรุ่น)') }),
      explain(tr('แต่ละแถวคือผู้เล่นที่เริ่มเล่นในวันเดียวกัน ช่องในแถวบอกว่าต่อมามีกี่ % ที่กลับมาเล่นอีก ยิ่งสีเข้ม ยิ่งมีคนกลับมามาก (ยิ่งสูงยิ่งดี) ถ้าเลขร่วงเร็วมาก แปลว่าผู้เล่นเลิกเล่นเร็ว')),
      kinds.length > 1 ? chips(kinds.map((k) => ({ value: k, label: k === 'daily' ? tr('รายวัน') : tr('รายสัปดาห์') })), ui.cohort, (v) => { ui.cohort = v; draw(); }) : null, host);
    draw();
    return card;
  }

  function sessionCard(E) {
    const sb = E.sessionBuckets;
    if (!Array.isArray(sb) || !sb.length) return null;
    return chartCard({ title: tr('ผู้เล่นเล่นต่อรอบนานแค่ไหน'), subtitle: tr('จำนวนรอบการเล่นแยกตามความยาว ถ้ารอบสั้นมาก (ไม่กี่นาที) เยอะ แปลว่าคนเข้ามาแล้วออกเร็ว ยิ่งมีรอบยาวเยอะยิ่งดี'),
      build: () => orderedBars(sb.map((x) => ({ key: x.key, label: x.label, v: x.v })), { noun: tr('รอบเล่น'), labelFn: (x) => LABELS[x.key] || x.label || String(x.key) }) });
  }

  function eventsBlock(E) {
    const ev = (E.customEvents || []).filter((e) => e && e.name && Array.isArray(e.points)).map((e) => ({ name: e.name, pts: ymdPts(e.points).sort((a, b) => a.x - b.x) }));
    if (!ev.length) return null;
    ev.forEach((e) => { e.total = sum(e.pts); });
    ev.sort((a, b) => b.total - a.total);
    if (!ev.some((e) => e.name === ui.event)) ui.event = ev[0].name;
    const sel = h('select', { 'aria-label': tr('เลือกเหตุการณ์'), onchange: (e) => { ui.event = e.target.value; p.update(); } }, ev.map((e) => h('option', { value: e.name, text: e.name })));
    sel.value = ui.event;
    const p = panel(() => { const cur = ev.find((e) => e.name === ui.event); return chartCard({ title: tr('เหตุการณ์ "{name}" รายวัน', { name: cur.name }), subtitle: tr('จำนวนครั้งที่เหตุการณ์นี้เกิดขึ้นในแต่ละวัน'), build: (w) => dayLine({ w, h: 240, unit: 'count', aria: cur.name, series: [{ name: cur.name, color: 'var(--s1)', pts: cur.pts }] }) }); });
    return h('div', { class: 'stack' },
      h('div', { class: 'charts' }, chartCard({ title: tr('เหตุการณ์ที่เกมบันทึกไว้เอง (รวมทั้งช่วง)'), subtitle: tr('เหตุการณ์พิเศษที่ทีมเกมสั่งให้บันทึก (Custom Event) แท่งยาวคือเกิดบ่อย'), build: () => rankBars(ev.map((e) => ({ key: e.name, label: e.name, v: e.total })), 'count') })),
      h('div', { class: 'field' }, h('label', { text: tr('เลือกเหตุการณ์:') }), sel), p.box);
  }

  function journeysBlock(E) {
    const js = E.journeys;
    if (!Array.isArray(js) || !js.length) return null;
    return h('section', { class: 'card' }, explain(tr('เส้นทางที่ผู้เล่นเดินในเกมตามที่เกมบันทึกไว้ (ยังเป็นข้อมูลดิบ กดที่หัวข้อเพื่อกางดู)')),
      h('div', { class: 'tree tree-root' }, js.map((j, i) => treeNode(isObj(j) && (j.name || j.journey || j.id) ? String(j.name || j.journey || j.id) : tr('เส้นทางที่ {n}', { n: i + 1 }), j))));
  }

  function totalsBlock(E) {
    const keys = Object.keys(E.totals || {}).filter((k) => Array.isArray(E.totals[k]) && E.totals[k].length);
    if (!keys.length) return null;
    keys.sort((a, b) => tr(metricInfo(a).name).localeCompare(tr(metricInfo(b).name), locale()));
    const p = panel(() => {
      const shown = keys.slice(0, ui.miniShown);
      const grid = h('div', { class: 'charts mini' }, shown.map((k) => {
        const info = metricInfo(k);
        return chartCard({ title: tr(info.name), subtitle: `${tr(info.desc)} (${betterText(info.better)})`,
          build: (w) => dayLine({ w, h: 190, unit: info.unit, aria: tr(info.name), series: [{ name: info.name, color: 'var(--s1)', pts: ymdPts(E.totals[k]).sort((a, b) => a.x - b.x) }] }) });
      }));
      return h('div', null, grid, keys.length > shown.length
        ? h('div', { style: 'margin-top:14px;text-align:center' }, h('button', { type: 'button', class: 'btn', text: tr('แสดงเพิ่ม (เหลืออีก {n} ตัวเลข)', { n: keys.length - shown.length }), onclick: () => { ui.miniShown += 12; p.update(); } }))
        : null);
    });
    return p.box;
  }

  function renderExplore(out) {
    const gate = fileGate('explore');
    if (gate) { out.push(gate); return; }
    const E = store.explore.data;
    const gen = E.generatedAt ? Date.parse(E.generatedAt) : NaN;
    out.push(h('p', { class: 'chart-sub', style: 'margin-bottom:12px', text: tr('ข้อมูลช่วง {from} ถึง {to}', { from: E.from ? H.thYmd(String(E.from).slice(0, 10)) : '?', to: E.to ? H.thYmd(String(E.to).slice(0, 10)) : '?' }) + (Number.isFinite(gen) ? ' · ' + tr('อัปเดต {time}', { time: thFull(gen) }) : '') + ' · ' + tr('อัปเดตวันละครั้ง · หน้านี้ไม่ขึ้นกับปุ่มเลือกช่วงเวลาด้านบน') }));
    const errs = E.errors ? Object.keys(E.errors) : [];
    if (errs.length) out.push(h('div', { class: 'note' }, icon('warning', 14), tr('ข้อมูลสำรวจบางส่วนดึงไม่ได้ ({n} รายการ)', { n: errs.length })), h('div', { style: 'height:12px' }));
    const opts = metricOptions(E);
    if (!opts.length) { out.push(h('section', { class: 'card' }, empty(tr('ยังไม่มีข้อมูลให้สำรวจ')))); }
    else {
      if (!opts.some((o) => o.key === ui.metric)) ui.metric = (opts.find((o) => o.key === 'DailyActiveUsers') || opts[0]).key;
      const body = panel(() => explorerBody(E));
      const dimHost = h('div', { class: 'field' });
      const fillDims = () => {
        const dims = dimChoices(E, ui.metric);
        if (!dims.some((d) => d.id === ui.dim)) ui.dim = dims.length ? dims[0].id : null;
        const sel = h('select', { 'aria-label': tr('แยกดูตาม'), onchange: (e) => { ui.dim = e.target.value; body.update(); } }, dims.map((d) => h('option', { value: d.id, text: d.label })));
        sel.value = ui.dim || '';
        dimHost.replaceChildren(h('label', { text: tr('2. แยกดูตาม:') }), sel, dims.length > 1 ? h('span', { class: 'chart-sub', text: tr('({n} แบบ)', { n: dims.length }) }) : null);
      };
      const metricSel = h('select', { 'aria-label': tr('เลือกตัวเลข'), onchange: (e) => { ui.metric = e.target.value; ui.dim = null; fillDims(); body.update(); } },
        opts.map((o) => h('option', { value: o.key, text: tr(o.info.name) + (o.info.guessed ? ' ' + tr('(อังกฤษ)') : '') })));
      metricSel.value = ui.metric;
      fillDims();
      out.push(title(tr('เลือกตัวเลขที่อยากดู')), h('div', { class: 'field' }, h('label', { text: tr('1. ตัวเลข:') }), metricSel), dimHost, body.box);
    }
    const c = cohortCard(E);
    if (c) out.push(title(tr('ผู้เล่นกลับมาเล่นต่อไหม (ตามรุ่น)')), c);
    const sc = sessionCard(E);
    if (sc) out.push(title(tr('ความยาวรอบการเล่น')), h('div', { class: 'charts' }, sc));
    const ev = eventsBlock(E);
    if (ev) out.push(title(tr('เหตุการณ์ที่เกมบันทึกเอง')), ev);
    const jr = journeysBlock(E);
    if (jr) out.push(title(tr('เส้นทางของผู้เล่น (Journey)')), jr);
    const tb = totalsBlock(E);
    if (tb) out.push(title(tr('ตัวเลขทั้งหมด (รวมทุกคน)')), explain(tr('กราฟเล็กของทุกตัวเลขที่ระบบเก็บ ดูแนวโน้มรวดเดียว')), tb);
  }

  /* =====================================================================
     entry points
     ===================================================================== */
  function render(id, out, ctx) {
    if (!state.staticMode) {
      out.push(h('div', { class: 'loading-box' }, h('div', { text: tr('แท็บนี้ใช้ได้บนเว็บ GitHub เท่านั้น') }), h('p', { class: 'chart-sub', text: tr('ข้อมูลแท็บนี้อยู่ในไฟล์เข้ารหัสที่ระบบสร้างบน GitHub ตอนเปิดดูบนเครื่องนี้ (localhost) จะยังไม่มีข้อมูลให้ดู') })));
      return;
    }
    (NEEDS[id] || []).forEach((n) => { if (store[n].status === 'idle') load(n); });
    if (id === 'roster') renderRoster(out);
    else if (id === 'economy') renderEconomy(out, ctx);
    else if (id === 'explore') renderExplore(out);
  }

  // Language changed: rebuild the open profile dialog (the page itself is re-rendered by the app).
  function onLang() {
    if (!modal || modalUid == null) return;
    const top = modal.scrollTop, uid = modalUid, lf = lastFocus;
    openProfile(uid);
    lastFocus = lf;
    if (modal) modal.scrollTop = top;
  }

  return { render, onPoll: (changed) => onPoll(changed), onLang };
}
