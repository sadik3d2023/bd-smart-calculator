// Local storage for settings, history, favorites, tracker, due book and formulas. Nothing leaves the device.
const K = (k) => 'bdsc.' + k;
const read = (k, d) => { try { const v = localStorage.getItem(K(k)); return v == null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(K(k), JSON.stringify(v)); return true; } catch { return false; } };

export const DEFAULT_SETTINGS = {
  lang: 'bn', theme: 'light', digits: 'auto', grouping: 'lakh', precision: 2, currency: 'BDT', angle: 'deg',
  decimalSqFt: '435.6', kathaSqFt: '720', kathaPerBigha: '20', hijriAdjust: 0, haptics: true, sound: false,
  lock: false, pinHash: null, pinSalt: null, autoRates: true,
  aiKey: null, aiModel: null, aiConsent: false,
  // Optional Google Drive backup (account shown in Settings; never part of a backup)
  driveEmail: null, driveName: null, driveAuto: true, driveNightly: true, driveLast: 0, driveHash: null, googleOffered: false,
};
const PRIVATE = ['pinHash', 'pinSalt', 'lock', 'aiKey', 'aiModel', 'aiConsent', 'driveEmail', 'driveName', 'driveAuto', 'driveNightly', 'driveLast', 'driveHash', 'googleOffered'];
const listeners = new Set();
export const settings = { ...DEFAULT_SETTINGS, ...read('settings', {}) };
export function saveSettings(patch) { Object.assign(settings, patch); write('settings', settings); listeners.forEach((f) => f(settings)); }
export const onSettings = (f) => listeners.add(f);

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const MAX_HISTORY = 1000;
export const history = {
  all: () => read('history', []),
  get: (id) => history.all().find((e) => e.id === id),
  add(entry) {
    const list = history.all(); const e = { id: uid(), ts: Date.now(), ...entry };
    list.unshift(e); while (list.length > MAX_HISTORY) list.pop();
    if (!write('history', list)) { list.splice(Math.floor(list.length / 2)); write('history', list); }
    return e;
  },
  update(id, patch) { const list = history.all(); const e = list.find((x) => x.id === id); if (e) { Object.assign(e, patch); write('history', list); } },
  remove(id) { write('history', history.all().filter((e) => e.id !== id)); },
  clear() { write('history', []); },
};
export const favorites = {
  all: () => read('favorites', []),
  has: (id) => favorites.all().includes(id),
  toggle(id) { const f = favorites.all(); const i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.unshift(id); write('favorites', f); return i < 0; },
};
export const recent = {
  all: () => read('recent', []),
  push(id) { const r = recent.all().filter((x) => x !== id); r.unshift(id); write('recent', r.slice(0, 8)); },
};
export const toolState = {
  get: (id) => read('state.' + id, null),
  set: (id, s) => write('state.' + id, s),
};
export const tracker = {
  all: () => read('tracker', []),
  add(e) { const l = tracker.all(); l.unshift({ id: uid(), ...e }); write('tracker', l); },
  remove(id) { write('tracker', tracker.all().filter((e) => e.id !== id)); },
};
export const formulas = {
  all: () => read('formulas', []),
  save(f) { const l = formulas.all().filter((x) => x.id !== f.id); l.unshift({ id: f.id || uid(), name: f.name, expr: f.expr }); write('formulas', l); },
  remove(id) { write('formulas', formulas.all().filter((e) => e.id !== id)); },
};
/** Customer due book: customers and their credit/payment entries. */
export const khata = {
  customers: () => read('khata.customers', []),
  txns: () => read('khata.txns', []),
  saveCustomer(c) { const l = khata.customers(); const i = l.findIndex((x) => x.id === c.id); const e = { createdAt: Date.now(), ...c, id: c.id || uid() }; if (i >= 0) l[i] = e; else l.unshift(e); write('khata.customers', l); return e; },
  removeCustomer(id) { write('khata.customers', khata.customers().filter((c) => c.id !== id)); write('khata.txns', khata.txns().filter((t) => t.customerId !== id)); },
  addTxn(t) { const l = khata.txns(); l.unshift({ id: uid(), createdAt: Date.now(), ...t }); write('khata.txns', l); },
  removeTxn(id) { write('khata.txns', khata.txns().filter((t) => t.id !== id)); },
};
/** Shop management: products, suppliers, purchases, sales memos, shop expenses and shop details. Customers are the due-book customers. */
const listStore = (key) => ({
  all: () => read(key, []),
  save(x) { const l = read(key, []); const i = l.findIndex((e) => e.id === x.id); const e = { createdAt: Date.now(), ...x, id: x.id || uid() }; if (i >= 0) l[i] = e; else l.unshift(e); write(key, l); return e; },
  remove(id) { write(key, read(key, []).filter((e) => e.id !== id)); },
  set(l) { write(key, l); },
});
export const shop = {
  products: listStore('shop.products'),
  suppliers: listStore('shop.suppliers'),
  supplierTxns: listStore('shop.supplierTxns'),
  purchases: listStore('shop.purchases'),
  sales: listStore('shop.sales'),
  expenses: listStore('shop.expenses'),
  profile: () => read('shop.profile', {}),
  setProfile: (p) => write('shop.profile', p),
};
/** Personal accounts: monthly budgets per expense head and savings goals. */
export const plans = { budgets: listStore('plans.budgets'), goals: listStore('plans.goals') };
export const newId = uid;

export const rates = { get: () => read('rates', null), set: (r) => write('rates', r) };

// ── Backup / restore (JSON with SHA-256 checksum; PIN is never exported) ──
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function makeBackup() { return (await backupSnapshot()).text; }
/** Backup text plus the checksum of its contents (unchanged data gives the same checksum). */
export async function backupSnapshot() {
  const safeSettings = Object.fromEntries(Object.entries(settings).filter(([k]) => !PRIVATE.includes(k)));
  const data = { settings: safeSettings, history: history.all(), favorites: favorites.all(), tracker: tracker.all(), formulas: formulas.all(), customers: khata.customers(), customerTxns: khata.txns(),
    shop: { products: shop.products.all(), suppliers: shop.suppliers.all(), supplierTxns: shop.supplierTxns.all(), purchases: shop.purchases.all(), sales: shop.sales.all(), expenses: shop.expenses.all(), profile: shop.profile() },
    budgets: plans.budgets.all(), goals: plans.goals.all() };
  const payload = JSON.stringify(data);
  const sum = await sha256(payload);
  return { text: JSON.stringify({ app: 'bangladesh-smart-calculator-web', format: 1, created: new Date().toISOString(), sha256: sum, data: payload }, null, 1), sum };
}
/** True when nothing has been saved in this browser yet. */
export const isEmpty = () => !history.all().length && !tracker.all().length && !khata.customers().length && !formulas.all().length && !shop.products.all().length && !shop.sales.all().length;
export async function restoreBackup(text) {
  let obj; try { obj = JSON.parse(text); } catch { throw new Error('NOT_JSON'); }
  if (obj?.app !== 'bangladesh-smart-calculator-web' || typeof obj.data !== 'string') throw new Error('NOT_BACKUP');
  if ((await sha256(obj.data)) !== obj.sha256) throw new Error('CHECKSUM');
  const d = JSON.parse(obj.data);
  if (!Array.isArray(d.history)) throw new Error('NOT_BACKUP');
  const keep = Object.fromEntries(PRIVATE.map((k) => [k, settings[k]]));
  const incoming = Object.fromEntries(Object.entries(d.settings || {}).filter(([k]) => !PRIVATE.includes(k)));
  saveSettings({ ...DEFAULT_SETTINGS, ...incoming, ...keep });
  write('history', d.history.slice(0, MAX_HISTORY)); write('favorites', d.favorites || []);
  write('tracker', d.tracker || []); write('formulas', d.formulas || []);
  write('khata.customers', d.customers || []); write('khata.txns', d.customerTxns || []);
  const sh = d.shop || {};
  shop.products.set(sh.products || []); shop.suppliers.set(sh.suppliers || []); shop.supplierTxns.set(sh.supplierTxns || []);
  shop.purchases.set(sh.purchases || []); shop.sales.set(sh.sales || []); shop.expenses.set(sh.expenses || []); shop.setProfile(sh.profile || {});
  plans.budgets.set(d.budgets || []); plans.goals.set(d.goals || []);
  return d.history.length;
}

// ── PIN (PBKDF2-SHA256, 150k iterations, random salt) ──
export async function hashPin(pin, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g).map((x) => parseInt(x, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, key, 256);
  const hex = (a) => [...new Uint8Array(a)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { hash: hex(bits), salt: hex(salt) };
}
