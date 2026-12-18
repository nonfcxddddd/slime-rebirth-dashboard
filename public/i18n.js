// Language switch: Thai (default) / English / Japanese.
// The copy in the code stays Thai; tr('<exact Thai string>') returns the translation for the current language,
// or the Thai text itself when there is none. Dictionaries: i18n-ui.js (this page's own text) and
// i18n-metrics.js (metric names, section copy, labels). The second one is loaded defensively: if the file is
// missing the page simply shows Thai/untranslated text for those strings.
import { DICT_UI } from './i18n-ui.js';

export const LANGS = ['th', 'en', 'ja'];
const LS_KEY = 'slime-lang';
const LOCALES = { th: 'th-TH', en: 'en-US', ja: 'ja-JP' };
const THAI = /[\u0E00-\u0E7F]/;

let lang = 'th';
try { const saved = localStorage.getItem(LS_KEY); if (LANGS.includes(saved)) lang = saved; } catch { /* storage blocked */ }
if (typeof document !== 'undefined') document.documentElement.lang = lang;

let DICT_METRICS = {};
// The app awaits this once at start-up. A missing/broken i18n-metrics.js never breaks the page.
export const ready = import('./i18n-metrics.js')
  .then((m) => { DICT_METRICS = (m && m.DICT_METRICS) || {}; })
  .catch(() => { DICT_METRICS = {}; });

export const getLang = () => lang;
export function setLang(l) {
  if (!LANGS.includes(l) || l === lang) return;
  lang = l;
  try { localStorage.setItem(LS_KEY, l); } catch { /* ignore */ }
  document.documentElement.lang = l;
  window.dispatchEvent(new Event('langchange'));
}
export const locale = () => LOCALES[lang];

const DEV = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || (typeof location !== 'undefined' && location.hostname.endsWith('.localhost'));
const missing = new Set();
const reported = new Set();
let timer = null;
function noteMissing(thai) {
  if (!DEV || missing.has(thai)) return;
  missing.add(thai);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const fresh = [...missing].filter((x) => !reported.has(x));
    fresh.forEach((x) => reported.add(x));
    if (fresh.length) console.info(`[i18n] ${fresh.length} Thai string(s) without an en/ja entry (${lang}):\n` + fresh.map((x) => '  ' + x).join('\n'));
  }, 4000);
}

function fill(text, vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, k) => (k in vars && vars[k] != null ? String(vars[k]) : all));
}

// tr('จำนวน {n} คน', { n }) -> the string for the current language, placeholders filled.
export function tr(thai, vars) {
  if (typeof thai !== 'string' || thai === '') return thai;
  let out = thai;
  if (lang !== 'th') {
    const e = DICT_UI[thai] || DICT_METRICS[thai];
    const t = e && e[lang];
    if (t) out = t;
    else if (THAI.test(thai)) noteMissing(thai);
  }
  return fill(out, vars);
}

const regionCache = {};
export function regionName(code) {
  const c = String(code || '');
  try {
    const dn = regionCache[lang] || (regionCache[lang] = new Intl.DisplayNames([LOCALES[lang]], { type: 'region' }));
    const n = dn.of(c.toUpperCase());
    return n && n !== c.toUpperCase() ? n : c;
  } catch { return c; }
}

// Static text in index.html: <x data-i18n="ไทย"> (text), data-i18n-aria="ไทย" (aria-label), data-i18n-title="ไทย" (title).
export function translateStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = tr(e.getAttribute('data-i18n')); });
  root.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', tr(e.getAttribute('data-i18n-aria'))); });
  root.querySelectorAll('[data-i18n-title]').forEach((e) => { e.setAttribute('title', tr(e.getAttribute('data-i18n-title'))); });
}
