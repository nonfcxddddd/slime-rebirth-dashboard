// Parses Roblox's "Supported metrics and dimensions" doc into data/catalog.json
import fs from 'node:fs';
const md = fs.readFileSync(process.argv[2], 'utf8');
const out = []; let section = null;
for (const line of md.split('\n')) {
  const h = line.match(/^### (.+)/); if (h) { section = h[1].trim(); continue; }
  const m = line.match(/^\| ([^|]+) \| `([A-Za-z0-9]+)`(.*?)\| (.*)\|\s*$/);
  if (!m || !section) continue;
  const gran = (m[3].match(/\*\*Granularities:\*\*\s*([^<|]+)/) || [])[1];
  const keep = (m[3].match(/\*\*Data retention:\*\*\s*([^<|]+)/) || [])[1];
  const dims = [...m[4].matchAll(/<li>`([A-Za-z0-9]+)`( \(filter only\))?/g)].map(d => ({ name: d[1], filterOnly: !!d[2] }));
  out.push({ section, label: m[1].trim(), metric: m[2], granularities: gran ? gran.split(',').map(s => s.trim()) : [], retention: keep && keep.trim(), dimensions: dims });
}
fs.writeFileSync('data/catalog.json', JSON.stringify(out, null, 1));
const bySec = {}; for (const x of out) (bySec[x.section] ||= []).push(x.metric);
for (const [s, ms] of Object.entries(bySec)) console.log(s, ms.length + ':', ms.join(' '));
console.log('total', out.length);
