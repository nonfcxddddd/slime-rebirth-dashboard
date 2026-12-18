// Lifetime daily history for the first analysis (since launch).
import fs from 'node:fs';
import { queryMetric, daysAgo } from '../src/roblox.mjs';
const start = '2026-10-29T00:00:00Z', end = daysAgo(0);
const out = {};
const metrics = ['DailyActiveUsers','ForwardD1Retention','ForwardD7Retention','DailyRevenue','PayingUsersCVR','UniqueUsersWithImpressions','ImpressionCVR','ClickCVR','RFYPlayThroughRate','AverageSessionLengthMinutes','AveragePlayTimeMinutesPerDAU'];
for (const m of metrics) {
  const r = await queryMetric({ metric: m, granularity: 'OneDay', startTime: start, endTime: end });
  out[m] = r.ok ? r.values[0]?.dataPoints.map(p => [p.time.slice(5,10), +p.value.toFixed(4)]) : r.error;
  await new Promise(s => setTimeout(s, 500));
}
const nv = await queryMetric({ metric: 'DailyActiveUsers', granularity: 'OneDay', breakdown: ['IsNewUser'], startTime: start, endTime: end });
out.newVsReturning = nv.ok ? Object.fromEntries(nv.values.map(s => [s.breakdowns[0].value, s.dataPoints.map(p => [p.time.slice(5,10), p.value])])) : nv.error;
await new Promise(s => setTimeout(s, 500));
const src = await queryMetric({ metric: 'UniqueUsersWithPlaySessions', granularity: 'OneWeek', breakdown: ['AcquisitionSource'], startTime: '2026-11-02T00:00:00Z', endTime: end });
out.sourceWeekly = src.ok ? Object.fromEntries(src.values.map(s => [s.breakdowns[0].value, s.dataPoints.map(p => [p.time.slice(5,10), p.value])])) : src.error;
fs.writeFileSync('data/history.json', JSON.stringify(out));
const wk = (arr) => { if (!Array.isArray(arr)) return arr; const res = []; for (let i = 0; i < arr.length; i += 7) { const ch = arr.slice(i, i + 7); res.push(ch[0][0] + '=' + (ch.reduce((a, p) => a + p[1], 0) / ch.length).toFixed(ch[0][1] < 5 ? 3 : 0)); } return res.join(' '); };
for (const [k, v] of Object.entries(out)) {
  if (k === 'newVsReturning' || k === 'sourceWeekly') { for (const [kk, vv] of Object.entries(v)) console.log(k, kk, k === 'sourceWeekly' ? vv.map(p => p.join('=')).join(' ') : wk(vv)); }
  else console.log(k.padEnd(30), wk(v));
}
