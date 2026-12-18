// In-game economy (Coin / Gem / Magicule / ...): wallets, money earned and spent, where it comes from and goes to.
// collectEconomy() is called by the hourly run; mergeEconomyHistory() adds the older days kept in the encrypted history.
// Note: Roblox reports sinks (money spent) as NEGATIVE numbers; everything here stores them as positive amounts.
import { queryMetric, dimensionValues, daysAgo } from './roblox.mjs';

const DAYS = 30;
const TOP_SKU = 30;
const FLOWS = ['Source', 'Sink'];
const SERIES = [['wallet', 'EconWallet'], ['earned', 'EconEarned'], ['spent', 'EconSpent'], ['transactions', 'EconTx']];

const flowName = (v) => (v === 'Sink' ? 'spent' : 'earned');
const safe = (s) => String(s).replace(/[\t\r\n|]/g, ' ');
const dayOf = (time) => time.slice(0, 10);
const hourOf = (time) => new Date(time).toISOString().slice(0, 16) + 'Z';
const short = (m) => String(m || 'error').slice(0, 160);
const inCur = (cur) => [{ dimension: 'CurrencyType', values: [cur], operation: 'In' }];
const bd = (s, dim) => (s.breakdowns || []).find((b) => b.dimension === dim);

export async function collectEconomy() {
  const errors = {};
  const start = daysAgo(DAYS);
  const end = daysAgo(0);
  const rows = [];
  const economy = { at: new Date().toISOString(), currencies: [], daily: {}, byType7d: {}, bySku7d: {}, hourly48h: {}, errors };

  const dv = await dimensionValues({ metric: 'EconomyTransactionAmount', dimensions: ['CurrencyType'], startTime: daysAgo(30), endTime: end });
  if (!dv.ok) { errors.currencies = short(dv.error); return { economy, rows }; }
  economy.currencies = ((dv.values[0] && dv.values[0].values) || []).map((x) => x.value);

  const cut7 = daysAgo(7).slice(0, 10);
  for (const cur of economy.currencies) {
    const filter = inCur(cur);
    const d = { wallet: [], earned: [], spent: [], transactions: [] };
    economy.daily[cur] = d;

    // wallet
    let r = await queryMetric({ metric: 'EconomyAverageWalletBalance', granularity: 'OneDay', startTime: start, endTime: end, filter });
    if (!r.ok) errors[`wallet ${cur}`] = short(r.error);
    else if (r.values[0]) d.wallet = r.values[0].dataPoints.map((p) => ({ t: dayOf(p.time), v: p.value }));

    // transactions (both flows)
    r = await queryMetric({ metric: 'EconomyTransactionCount', granularity: 'OneDay', startTime: start, endTime: end, filter });
    if (!r.ok) errors[`tx ${cur}`] = short(r.error);
    else if (r.values[0]) d.transactions = r.values[0].dataPoints.map((p) => ({ t: dayOf(p.time), v: p.value }));

    // earned / spent per day
    r = await queryMetric({ metric: 'EconomyTransactionAmount', granularity: 'OneDay', breakdown: ['FlowType'], startTime: start, endTime: end, filter });
    if (!r.ok) errors[`flow ${cur}`] = short(r.error);
    else for (const s of r.values) {
      const f = bd(s, 'FlowType');
      if (!f) continue;
      d[flowName(f.value)] = s.dataPoints.map((p) => ({ t: dayOf(p.time), v: Math.abs(p.value) }));
    }
    for (const [k, name] of SERIES) for (const p of d[k]) rows.push({ type: 'd', time: p.t, key: `${name}|${cur}`, value: p.v });

    // by transaction type: daily, then summed over the last 7 complete days
    economy.byType7d[cur] = { earned: [], spent: [] };
    r = await queryMetric({ metric: 'EconomyTransactionAmount', granularity: 'OneDay', breakdown: ['FlowType', 'TransactionType'], startTime: start, endTime: end, filter });
    if (!r.ok) errors[`type ${cur}`] = short(r.error);
    else {
      const sums = { earned: new Map(), spent: new Map() };
      for (const s of r.values) {
        const f = bd(s, 'FlowType'), t = bd(s, 'TransactionType');
        if (!f || !t) continue;
        for (const p of s.dataPoints) {
          const day = dayOf(p.time), v = Math.abs(p.value);
          rows.push({ type: 'b', time: day, key: `EconType|${cur}|${f.value}|${safe(t.value)}`, value: v });
          if (day >= cut7) sums[flowName(f.value)].set(t.value, (sums[flowName(f.value)].get(t.value) || 0) + v);
        }
      }
      for (const k of ['earned', 'spent']) {
        economy.byType7d[cur][k] = [...sums[k]].map(([key, v]) => ({ key, label: key, v })).sort((a, b) => b.v - a.v);
      }
    }

    // by item sku: daily, top 30 per flow by 30-day total
    economy.bySku7d[cur] = { earned: [], spent: [] };
    r = await queryMetric({ metric: 'EconomyTransactionAmount', granularity: 'OneDay', breakdown: ['FlowType', 'ItemSku'], startTime: start, endTime: end, filter });
    if (!r.ok) errors[`sku ${cur}`] = short(r.error);
    else {
      const byFlow = { Source: [], Sink: [] };
      for (const s of r.values) {
        const f = bd(s, 'FlowType'), k = bd(s, 'ItemSku');
        if (!f || !k || !byFlow[f.value]) continue;
        const total = s.dataPoints.reduce((a, p) => a + Math.abs(p.value), 0);
        byFlow[f.value].push({ sku: k.value, total, s });
      }
      for (const flow of FLOWS) {
        const top = byFlow[flow].sort((a, b) => b.total - a.total).slice(0, TOP_SKU);
        const list = [];
        for (const { sku, s } of top) {
          let sum7 = 0;
          for (const p of s.dataPoints) {
            const v = Math.abs(p.value);
            rows.push({ type: 'b', time: dayOf(p.time), key: `EconSku|${cur}|${flow}|${safe(sku)}`, value: v });
            if (dayOf(p.time) >= cut7) sum7 += v;
          }
          list.push({ key: sku, label: sku, v: sum7 });
        }
        economy.bySku7d[cur][flowName(flow)] = list.sort((a, b) => b.v - a.v);
      }
    }

    // hourly, last 48 h
    economy.hourly48h[cur] = [];
    r = await queryMetric({ metric: 'EconomyTransactionAmount', granularity: 'OneHour', breakdown: ['FlowType'], startTime: new Date(Date.now() - 48 * 3600e3).toISOString(), endTime: new Date(Date.now() + 3600e3).toISOString(), filter });
    if (!r.ok) errors[`hour ${cur}`] = short(r.error);
    else {
      const m = new Map();
      for (const s of r.values) {
        const f = bd(s, 'FlowType');
        if (!f) continue;
        for (const p of s.dataPoints) {
          const t = new Date(p.time).toISOString();
          const o = m.get(t) || { t, earned: 0, spent: 0 };
          o[flowName(f.value)] = Math.abs(p.value);
          m.set(t, o);
          rows.push({ type: 'i', time: hourOf(p.time), key: `EconHour|${cur}|${f.value}`, value: Math.abs(p.value) });
        }
      }
      economy.hourly48h[cur] = [...m.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
    }
  }
  return { economy, rows };
}

// Extends each daily series back in time with the saved history rows (type 'd'); fresh values win for the same day.
export function mergeEconomyHistory(economy, historyRows) {
  if (!economy || !Array.isArray(historyRows)) return economy;
  const byKey = new Map();
  for (const r of historyRows) {
    if (r.type !== 'd' || !r.key) continue;
    const [name, cur] = r.key.split('|');
    const v = Number(r.value);
    if (!Number.isFinite(v)) continue;
    const k = `${name}|${cur}`;
    if (!byKey.has(k)) byKey.set(k, new Map());
    byKey.get(k).set(r.time, v);
  }
  for (const cur of Object.keys(economy.daily || {})) {
    for (const [series, name] of SERIES) {
      const hist = byKey.get(`${name}|${cur}`);
      if (!hist) continue;
      const m = new Map(hist);
      for (const p of economy.daily[cur][series] || []) m.set(p.t, p.v);
      economy.daily[cur][series] = [...m].map(([t, v]) => ({ t, v })).sort((a, b) => (a.t < b.t ? -1 : 1));
    }
  }
  return economy;
}
