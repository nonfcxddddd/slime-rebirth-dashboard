// Daily deep pull of every Roblox analytics metric -> scan/explore.enc (encrypted with DASHBOARD_PASSWORD).
// Env: ROBLOX_API_KEY, DASHBOARD_PASSWORD; optional SCAN_DIR (output folder, default ./scan), DEEP_MAX_QUERIES, DEEP_EVENT_CAP.
// Logs only counts and metric/dimension names, never data values.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptText } from '../src/crypto.mjs';
import { buildExplore } from '../src/deep.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* env may come from the shell */ }
const password = process.env.DASHBOARD_PASSWORD;
if (!password) { console.error('DASHBOARD_PASSWORD is empty'); process.exit(1); }

const outDir = path.resolve(process.env.SCAN_DIR || path.join(root, 'scan'));
const { explore, stats } = await buildExplore({
  maxQueries: Number(process.env.DEEP_MAX_QUERIES) || 600,
  eventCap: Number(process.env.DEEP_EVENT_CAP) || 80,
});
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, 'explore.enc');
fs.writeFileSync(file, encryptText(JSON.stringify(explore), password));
console.log(`done: ${stats.queries} queries in ${stats.seconds}s, ${stats.cards} cards, ${Object.keys(explore.totals).length} totals, `
  + `${explore.customEvents.length} custom events, ${stats.failed.length} failed`);
if (stats.failed.length) console.log('failed ids: ' + stats.failed.join(', '));
console.log(`wrote ${fs.statSync(file).size} bytes to ${path.basename(file)}`);
