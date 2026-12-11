// Online rates: rates/rates.json is rebuilt every day by a GitHub Action (BAJUS gold price + hand-checked tariffs).
// The app fetches it at most once a day, keeps the last copy for offline use and never shows an old value as today's.
import { settings } from './store.js';

const KEY = 'bdsc.liveRates', DAY = 864e5;
export const RATES_URL = 'rates/rates.json';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };

/** Fetch when the saved copy is older than a day (or always when force is true). Resolves to the saved data. */
export async function syncRates(force = false) {
  const saved = read();
  if (settings.autoRates === false && !force) return saved?.data ?? null;
  if (!force && saved && Date.now() - saved.fetched < DAY) return saved.data;
  try {
    const r = await fetch(RATES_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (data?.version !== 1 || typeof data.items !== 'object') throw new Error('bad format');
    localStorage.setItem(KEY, JSON.stringify({ fetched: Date.now(), data }));
    return data;
  } catch { return saved?.data ?? null; }
}
export const lastSync = () => read()?.fetched ?? null;

/** Field defaults for a tool from the saved rates, e.g. { price: '204178' }. Empty when auto rates are off. */
export function rateDefaults(toolId) {
  if (settings.autoRates === false) return {};
  const out = {};
  for (const it of Object.values(read()?.data?.items ?? {})) Object.assign(out, it.values?.[toolId] ?? {});
  return out;
}
/** Items that feed this tool: [{ auto, date, source, extra }] */
export function rateInfo(toolId) {
  if (settings.autoRates === false) return [];
  return Object.values(read()?.data?.items ?? {}).filter((it) => it.values?.[toolId]);
}
/** Whole days between an ISO date and today. */
export const ageDays = (iso) => Math.floor((Date.now() - Date.parse(iso + 'T00:00:00+06:00')) / DAY);
