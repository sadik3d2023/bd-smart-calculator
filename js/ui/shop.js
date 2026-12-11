// Shop management (Business section): stock, sales memos with printing, purchases, suppliers, customers, expenses and profit reports.
// Same rules as the Android app. Everything stays in this browser and is part of the backup.
import { h, clear, toast, dialog, confirmDialog } from './dom.js';
import { tr, fmt } from './ctx.js';
import { settings, shop, khata, newId } from '../store.js';
import { D, parseNumber, takaBangla, takaEnglish } from '../engine/core.js';
import { toISO, todayUTC } from '../engine/life.js';
import { khataBalance, waNumber, reminderText } from '../engine/khata.js';
import { bill, averageCost, summary, supplierBalance, isLow } from '../engine/shop.js';
import { dataTable, exportButtons } from './result.js';
import { chartBlock } from './charts.js';
import { buildInvoice, THEME_NAMES } from './invoice.js';

const today = () => toISO(todayUTC());
const num = (s) => parseNumber(String(s ?? ''));
const plain = (d) => D(d).toFixed();
const TABS = [
  ['home', 'Dashboard', 'ড্যাশবোর্ড'], ['sell', 'New sale', 'নতুন বিক্রি'], ['memos', 'Memos', 'মেমো/বিল'], ['products', 'Products & stock', 'পণ্য ও স্টক'],
  ['purchase', 'Purchases', 'মাল কেনা'], ['expense', 'Shop expenses', 'দোকান খরচ'], ['customers', 'Customers', 'কাস্টমার'], ['suppliers', 'Suppliers', 'কোম্পানি/ডিলার'],
  ['reports', 'Reports', 'রিপোর্ট'], ['settings', 'Shop details', 'দোকানের তথ্য'],
];
const PERIODS = [['today', 'Today', 'আজ'], ['week', '7 days', '৭ দিন'], ['month', 'This month', 'এই মাস'], ['last', 'Last month', 'গত মাস'], ['year', 'This year', 'এই বছর'], ['all', 'All', 'সব']];
function inPeriod(date, p) {
  const t = today(); const ym = t.slice(0, 7);
  if (p === 'today') return date === t;
  if (p === 'week') { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 6); return date >= d.toISOString().slice(0, 10) && date <= t; }
  if (p === 'month') return date.startsWith(ym);
  if (p === 'last') { const d = new Date(ym + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return date.startsWith(d.toISOString().slice(0, 7)); }
  if (p === 'year') return date.startsWith(t.slice(0, 4));
  return true;
}
const EXP_CATS = [['Shop rent', 'দোকান ভাড়া'], ['Staff salary', 'কর্মচারীর বেতন'], ['Electricity', 'বিদ্যুৎ বিল'], ['Transport / van', 'পরিবহন / ভ্যান ভাড়া'], ['Snacks / guests', 'নাস্তা / আপ্যায়ন'], ['Mobile / internet', 'মোবাইল / ইন্টারনেট'], ['Repair', 'মেরামত'], ['Packaging', 'প্যাকেট / ব্যাগ'], ['Trade licence / tax', 'ট্রেড লাইসেন্স / কর'], ['Market committee', 'বাজার কমিটি / চাঁদা'], ["Owner's withdrawal", 'মালিকের উত্তোলন'], ['Other', 'অন্যান্য']];
const UNITS = ['পিস', 'কেজি', 'গ্রাম', 'লিটার', 'মিটার', 'গজ', 'ফুট', 'ডজন', 'প্যাকেট', 'বস্তা', 'কার্টন', 'বক্স', 'জোড়া', 'সেট', 'pcs', 'kg', 'ltr'];

// ── data helpers ──
const custDue = (id) => khataBalance(khata.txns().filter((t) => t.customerId === id));
const supDue = (id) => supplierBalance(shop.supplierTxns.all().filter((t) => t.supplierId === id));
const shopName = () => shop.profile().name || tr('My shop', 'আমার দোকান');
const nextMemoNo = () => shop.sales.all().reduce((m, s) => Math.max(m, s.invoiceNo || 0), 0) + 1;
function setStock(id, delta) { const p = shop.products.all().find((x) => x.id === id); if (p) shop.products.save({ ...p, stock: plain(D(p.stock || 0).plus(delta)) }); }

/** Saves a memo: stock goes down and the unpaid part goes to the customer's due book. */
export function createSale(customer, lines, discount, pct, paid, note, date) {
  const b = bill(lines, discount || 0, pct, paid || 0);
  if (!customer && b.due.gt(0)) throw new Error('WALKIN_DUE');
  const products = new Map(shop.products.all().map((p) => [p.id, p]));
  const no = nextMemoNo();
  let dueTxnId = null;
  if (customer && b.due.gt(0)) { dueTxnId = newId(); khata.addTxn({ id: dueTxnId, customerId: customer.id, type: 'credit', amount: plain(b.due), note: 'memo #' + no, date }); }
  const sale = shop.sales.save({ invoiceNo: no, customerId: customer?.id || null, customerName: customer?.name || '', customerPhone: customer?.phone || '', customerAddress: customer?.address || '', date,
    items: lines.map((l) => ({ productId: l.productId || null, name: l.name, unit: l.unit || '', qty: plain(l.qty), price: plain(l.price), cost: products.get(l.productId)?.costPrice || '0' })),
    subtotal: plain(b.subtotal), discount: plain(b.discount), total: plain(b.total), paid: plain(b.paid), note, dueTxnId });
  for (const l of lines) if (l.productId) setStock(l.productId, D(l.qty).neg());
  return sale;
}
export function deleteSale(s) {
  for (const i of s.items || []) if (i.productId) setStock(i.productId, D(i.qty));
  if (s.dueTxnId) khata.removeTxn(s.dueTxnId);
  shop.sales.remove(s.id);
}
export function createPurchase(supplier, lines, paid, billNo, note, date, newSale = {}) {
  const total = lines.reduce((a, l) => a.plus(D(l.qty).times(l.price)), D(0)).toDecimalPlaces(2, 4);
  let p = D(paid || 0); if (p.lt(0)) p = D(0); if (p.gt(total)) p = total;
  const pur = shop.purchases.save({ supplierId: supplier?.id || null, supplierName: supplier?.name || '', billNo, date, total: plain(total), paid: plain(p), note,
    items: lines.map((l) => ({ productId: l.productId, name: l.name, unit: l.unit || '', qty: plain(l.qty), price: plain(l.price) })) });
  for (const l of lines) {
    const pr = shop.products.all().find((x) => x.id === l.productId); if (!pr) continue;
    const cost = averageCost(pr.stock || 0, pr.costPrice || 0, l.qty, l.price);
    shop.products.save({ ...pr, stock: plain(D(pr.stock || 0).plus(l.qty)), costPrice: plain(cost), salePrice: newSale[pr.id] && D(newSale[pr.id]).gt(0) ? plain(newSale[pr.id]) : pr.salePrice });
  }
  if (supplier) {
    shop.supplierTxns.save({ supplierId: supplier.id, type: 'purchase', amount: plain(total), note: billNo, date, refId: pur.id });
    if (p.gt(0)) shop.supplierTxns.save({ supplierId: supplier.id, type: 'payment', amount: plain(p), note: billNo, date, refId: pur.id });
  }
  return pur;
}
export function deletePurchase(p) {
  for (const i of p.items || []) if (i.productId) setStock(i.productId, D(i.qty).neg());
  shop.supplierTxns.set(shop.supplierTxns.all().filter((t) => t.refId !== p.id));
  shop.purchases.remove(p.id);
}

// ── small UI pieces ──
const field = (label, input) => h('label', { class: 'field' }, label, input);
const inp = (v, on, attrs = {}) => h('input', { value: v ?? '', oninput: (e) => on(e.target.value), ...attrs });
const money = (v) => fmt().money(v);
const qtyText = (q, unit) => fmt().num(D(q), 3) + (unit ? ' ' + unit : '');
const row = (k, v, cls = '') => h('div', { class: 'row ' + cls }, h('dt', {}, k), h('dd', {}, v));
/** Reads a picture and scales it down (longest side ≤ max px) to a PNG data URL small enough for local storage and backups. */
function shrinkImage(file, max) {
  return new Promise((res, rej) => {
    const fr = new FileReader(); const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); };
    img.onerror = () => rej(new Error('image'));
    fr.onload = () => { img.src = fr.result; }; fr.onerror = () => rej(new Error('read'));
    fr.readAsDataURL(file);
  });
}
const pills = (list, cur, on) => h('div', { class: 'chips' }, list.map(([k, en, bn]) => h('button', { class: 'chip', 'aria-pressed': String(cur === k), style: cur === k ? { 'border-color': 'var(--primary)', color: 'var(--primary)' } : null, onclick: () => on(k) }, tr(en, bn))));
const chips = (list, on) => h('div', { class: 'chips' }, list.map((x) => h('button', { class: 'chip', type: 'button', onclick: () => on(x) }, x)));
const tag = (text, pos) => h('span', { class: 'tag ' + (pos ? 'pos' : 'neg') }, text);
const del = async (text, go) => { if (await confirmDialog(tr('Delete?', 'মুছে ফেলবেন?'), text, tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) go(); };

export function shopScreen(t, root) {
  let tab = 'home', open = null; // open = {kind, id}
  let saleFor = null, buyFrom = null;
  const body = h('div', {});
  const tabsEl = h('div', {});
  const go = (k) => { tab = k; open = null; render(); };
  function render() {
    clear(tabsEl); clear(body);
    tabsEl.append(pills(TABS, open ? null : tab, go));
    if (open) {
      const back = h('button', { class: 'btn ghost small', onclick: () => { open = null; render(); } }, '← ', tr('Back', 'ফিরে যান'));
      body.append(h('div', { class: 'actions' }, back));
      ({ memo: memoView, purchase: purchaseView, customer: customerView, supplier: supplierView, newPurchase: newPurchaseView })[open.kind](open.id);
      return;
    }
    ({ home, sell, memos, products, purchase, expense, customers, suppliers, reports, settingsView })[tab === 'settings' ? 'settingsView' : tab]();
  }
  const openK = (kind, id) => { open = { kind, id }; render(); window.scrollTo?.(0, 0); };

  // Dashboard
  function home() {
    const s = shop.sales.all(), e = shop.expenses.all(), p = shop.purchases.all();
    const td = summary(s.filter((x) => inPeriod(x.date, 'today')), e.filter((x) => inPeriod(x.date, 'today')), []);
    const mo = summary(s.filter((x) => inPeriod(x.date, 'month')), e.filter((x) => inPeriod(x.date, 'month')), p.filter((x) => inPeriod(x.date, 'month')));
    const prods = shop.products.all();
    const stockVal = prods.reduce((a, x) => a.plus(D(x.stock || 0).gt(0) ? D(x.stock).times(x.costPrice || 0) : 0), D(0));
    const cDue = khata.customers().reduce((a, c) => { const b = custDue(c.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
    const sDue = shop.suppliers.all().reduce((a, x) => { const b = supDue(x.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
    const low = prods.filter((x) => isLow(x.stock || 0, x.lowStock));
    body.append(
      h('h2', {}, shopName()),
      h('dl', { class: 'rows' }, row(tr("Today's sales", 'আজকের বিক্রি') + ` (${fmt().int(td.count)})`, money(td.sales), 'hl'), row(tr('Profit today', 'আজকের লাভ'), money(td.net))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => go('sell') }, '🧾 ', tr('Sell', 'বিক্রি করুন')), h('button', { class: 'btn', onclick: () => openK('newPurchase') }, '🚚 ', tr('Buy stock', 'মাল কিনুন')),
        h('button', { class: 'btn ghost', onclick: () => go('expense') }, '＋ ', tr('Expense', 'খরচ'))),
      h('dl', { class: 'rows' },
        row(tr('Sales this month', 'এ মাসের বিক্রি'), money(mo.sales)), row(tr('Net profit this month', 'এ মাসের নিট লাভ'), money(mo.net), 'hl'),
        row(tr('Expenses this month', 'এ মাসের খরচ'), money(mo.expenses)), row(tr('Stock value (cost)', 'স্টকের মূল্য (কেনা দামে)'), money(stockVal)),
        row(tr('Customers owe you', 'কাস্টমারের কাছে পাওনা'), money(cDue)), row(tr('You owe suppliers', 'কোম্পানির দেনা'), money(sDue))),
      low.length ? h('div', { class: 'note' }, '⚠ ', tr('Low stock: ', 'স্টক কম: '), low.slice(0, 8).map((x) => `${x.name} (${qtyText(x.stock || 0, x.unit)})`).join(', ')) : null,
      !prods.length ? h('div', { class: 'note' }, tr('Start: 1) add shop name in Shop details, 2) add products with purchase price, selling price and stock, 3) add suppliers and customers, 4) sell from New sale and print the memo.',
        'শুরু করুন: ১) "দোকানের তথ্য"-তে দোকানের নাম দিন, ২) "পণ্য ও স্টক"-এ পণ্যের নাম, কেনা দাম, বিক্রয় দাম ও মজুদ যোগ করুন, ৩) কোম্পানি ও কাস্টমারের নাম যোগ করুন, ৪) "নতুন বিক্রি" থেকে বিক্রি করে মেমো প্রিন্ট করুন।')) : null,
      s.length ? h('h3', {}, tr('Recent memos', 'সাম্প্রতিক মেমো')) : null, memoList(s.slice(0, 5)));
  }
  function memoList(list) {
    const f = fmt();
    return list.length ? h('ul', { class: 'entries' }, list.map((s) => { const due = D(s.total).minus(s.paid); return h('li', { class: 'entry' },
      h('button', { class: 'link grow khata-row', onclick: () => openK('memo', s.id) }, h('strong', {}, tr('Memo', 'মেমো') + ' #' + f.int(s.invoiceNo)), ' · ', s.customerName || tr('Cash customer', 'নগদ ক্রেতা'), h('small', { class: 'muted' }, ' ' + f.date(s.date))),
      due.gt(0) ? tag(tr('Due ', 'বাকি ') + money(due), false) : tag(tr('Paid', 'পরিশোধিত'), true), h('strong', {}, money(s.total))); })) : null;
  }

  // New sale
  function sell() {
    const f = fmt();
    const st = { customerId: saleFor || '', cart: [], discount: '', pct: false, paid: '', note: '', date: today(), q: '' };
    saleFor = null;
    const custSel = h('select', { onchange: (e) => { st.customerId = e.target.value; draw(); } });
    const fillCust = () => { clear(custSel); custSel.append(h('option', { value: '' }, tr('Cash customer (walk-in)', 'নগদ ক্রেতা')), ...khata.customers().map((c) => h('option', { value: c.id, selected: c.id === st.customerId }, c.name + (c.phone ? ' · ' + c.phone : '')))); };
    fillCust();
    const results = h('div', { class: 'chips' }); const cartEl = h('div', {}); const totalsEl = h('div', {});
    const search = h('input', { type: 'search', class: 'search', placeholder: tr('Search product by name or code', 'পণ্যের নাম বা কোড লিখুন'), oninput: (e) => { st.q = e.target.value; showResults(); } });
    function add(p) { const i = st.cart.findIndex((x) => x.productId === p.id); if (i >= 0) st.cart[i].qty = plain(D(num(st.cart[i].qty) || 0).plus(1)); else st.cart.push({ productId: p.id, name: p.name, unit: p.unit || '', qty: '1', price: plain(p.salePrice || 0), stock: D(p.stock || 0) }); st.q = ''; search.value = ''; showResults(); draw(); }
    function showResults() {
      clear(results);
      const q = st.q.trim().toLowerCase(); const prods = shop.products.all();
      const list = q ? prods.filter((p) => p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q)).slice(0, 10) : prods.slice(0, 10);
      results.append(...list.map((p) => h('button', { class: 'chip', onclick: () => add(p) }, p.name, ' · ', money(p.salePrice || 0), h('small', { class: 'muted' }, ' (' + qtyText(p.stock || 0, p.unit) + ')'))));
      if (q && !list.length) results.append(h('span', { class: 'muted' }, tr('No product found', 'পণ্য পাওয়া যায়নি')));
    }
    function draw() {
      clear(cartEl);
      st.cart.forEach((r, i) => {
        const qn = num(r.qty);
        cartEl.append(h('div', { class: 'group-row card glass', style: { padding: '10px', margin: '6px 0' } },
          h('div', { class: 'actions' }, h('strong', { class: 'grow' }, f.int(i + 1) + '. ' + r.name), h('button', { class: 'icon-btn', 'aria-label': tr('Remove', 'বাদ দিন'), onclick: () => { st.cart.splice(i, 1); draw(); } }, '✕')),
          h('div', { class: 'grid2' }, field(tr('Qty', 'পরিমাণ') + (r.unit ? ` (${r.unit})` : ''), inp(r.qty, (v) => { r.qty = v; totals(); }, { inputmode: 'decimal' })), field(tr('Rate ৳', 'দর ৳'), inp(r.price, (v) => { r.price = v; totals(); }, { inputmode: 'decimal' }))),
          r.productId && qn && qn.gt(r.stock) ? h('small', { class: 'error' }, tr('Only ', 'স্টকে আছে মাত্র ') + qtyText(r.stock, r.unit)) : null));
      });
      totals();
    }
    const sumTop = h('dl', { class: 'rows' }); const sumBottom = h('dl', { class: 'rows' }); const err = h('p', { class: 'error' });
    const discIn = inp('', (v) => { st.discount = v; totals(); }, { inputmode: 'decimal' });
    const pctBtn = h('button', { class: 'chip', onclick: () => { st.pct = !st.pct; pctBtn.textContent = st.pct ? '%' : '৳'; totals(); } }, '৳');
    const paidIn = inp('', (v) => { st.paid = v; totals(); }, { inputmode: 'decimal' });
    const checkout = h('div', {},
      sumTop,
      h('div', { class: 'grid2' }, field(tr('Discount (৳ or %)', 'ছাড় (৳ বা %)'), h('div', { class: 'actions' }, discIn, pctBtn)),
        field(tr('Paid now ৳', 'নগদ জমা ৳'), h('div', { class: 'actions' }, paidIn, h('button', { class: 'chip', onclick: () => { st.paid = plain(cur().total); paidIn.value = st.paid; totals(); } }, tr('Full', 'পুরো টাকা'))))),
      sumBottom, field(tr('Note (optional)', 'নোট (ঐচ্ছিক)'), inp('', (v) => { st.note = v; }, { maxlength: 120 })), err,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => {
        const b = cur(); const cust = khata.customers().find((c) => c.id === st.customerId);
        if (st.cart.some((r) => !num(r.qty)?.gt(0) || !(num(r.price)?.gte(0)))) { err.textContent = tr('Check quantity and price of each item.', 'প্রতিটি পণ্যের পরিমাণ ও দাম ঠিক করুন।'); return; }
        if (!cust && b.due.gt(0)) { err.textContent = tr('A cash customer must pay in full. Choose a customer to keep the rest as due.', 'নগদ ক্রেতাকে পুরো টাকা দিতে হবে। বাকি রাখতে কাস্টমার বাছাই করুন।'); return; }
        const s = createSale(cust, st.cart.map((r) => ({ ...r, qty: num(r.qty), price: num(r.price) })), num(st.discount) || 0, st.pct, num(st.paid) || 0, st.note.trim(), st.date);
        toast(tr('Memo saved', 'মেমো সেভ হয়েছে')); openK('memo', s.id);
      } }, '💾 ', tr('Save memo', 'মেমো সেভ করুন'))));
    const emptyHint = h('p', { class: 'muted' }, tr('Search above and tap a product to add it.', 'উপরে খুঁজে পণ্যে চাপ দিন, মেমোতে যোগ হবে।'));
    totalsEl.append(emptyHint, checkout);
    const cur = () => bill(st.cart.map((r) => ({ qty: num(r.qty) || 0, price: num(r.price) || 0 })), num(st.discount) || 0, st.pct, num(st.paid) || 0);
    function totals() {
      emptyHint.hidden = !!st.cart.length; checkout.hidden = !st.cart.length;
      if (!st.cart.length) return;
      const b = cur(); const cust = khata.customers().find((c) => c.id === st.customerId);
      clear(sumTop); clear(sumBottom);
      sumTop.append(row(tr('Subtotal', 'মোট'), money(b.subtotal)));
      sumBottom.append(row(tr('Total payable', 'সর্বমোট'), money(b.total), 'hl'),
        b.change.gt(0) ? row(tr('Change to return', 'ফেরত দিন'), money(b.change)) : '',
        row(tr('Due', 'বাকি'), money(b.due), b.due.gt(0) ? 'hl' : ''),
        cust && b.due.gt(0) ? row(tr("Customer's total due after this", 'এই মেমোসহ মোট বাকি'), money(custDue(cust.id).plus(b.due))) : '');
    }
    body.append(
      h('div', { class: 'grid2' }, field(tr('Bill to', 'কার নামে বিল'), custSel), field(tr('Date', 'তারিখ'), h('input', { type: 'date', value: st.date, onchange: (e) => { st.date = e.target.value || today(); } }))),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost small', onclick: () => customerDialog(null, (c) => { st.customerId = c.id; fillCust(); draw(); }) }, '+ ', tr('New customer', 'নতুন কাস্টমার')),
        h('button', { class: 'btn ghost small', onclick: () => freeItem((it) => { st.cart.push(it); draw(); }) }, '+ ', tr('Custom item', 'আলাদা আইটেম'))),
      search, results, cartEl, totalsEl);
    showResults(); draw();
  }
  function freeItem(done) {
    const s = { name: '', qty: '1', price: '' }; const err = h('p', { class: 'error' });
    dialog(tr('Custom item', 'আলাদা আইটেম'), h('div', { class: 'grid2' }, field(tr('Item / service', 'পণ্য / সেবার নাম'), inp('', (v) => { s.name = v; })), field(tr('Qty', 'পরিমাণ'), inp('1', (v) => { s.qty = v; }, { inputmode: 'decimal' })), field(tr('Rate ৳', 'দর ৳'), inp('', (v) => { s.price = v; }, { inputmode: 'decimal' })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Add', 'যোগ করুন'), primary: true, onClick: () => { if (!s.name.trim() || !num(s.qty)?.gt(0) || !num(s.price)?.gte(0)) { err.textContent = tr('Fill in all fields', 'সব ঘর পূরণ করুন'); return false; } done({ productId: null, name: s.name.trim(), unit: '', qty: plain(num(s.qty)), price: plain(num(s.price)) }); } }] });
  }

  // Memo view + print
  function memoData(s) {
    const f = fmt(); const due = D(s.total).minus(s.paid);
    const prev = s.customerId ? custDue(s.customerId).minus(s.dueTxnId ? due : 0) : D(0);
    const pr = shop.profile();
    const totals = [[tr('Subtotal', 'মোট'), money(s.subtotal)]];
    if (D(s.discount || 0).gt(0)) totals.push([tr('Discount', 'ছাড়'), '− ' + money(s.discount)]);
    totals.push([tr('Total', 'সর্বমোট'), money(s.total), true], [tr('Paid', 'জমা'), money(s.paid)], [tr('Due on this memo', 'এই মেমোর বাকি'), money(due), due.gt(0)]);
    if (s.customerId && !prev.isZero()) totals.push([tr('Previous balance', 'আগের বাকি'), money(prev)], [tr('Total due now', 'সর্বমোট বাকি'), money(prev.plus(due)), true]);
    const grand = D(s.total).plus(prev); const left = grand.minus(s.paid);
    const inWords = settings.lang === 'bn' ? takaBangla(D(s.total)) : takaEnglish(D(s.total));
    return { shop: pr.name || tr('My shop', 'আমার দোকান'), address: pr.address || '', phone: pr.phone ? tr('Mobile', 'মোবাইল') + ': ' + pr.phone : '', phones: pr.phone || '', email: pr.email || '', tagline: pr.tagline || '',
      footer: pr.footer || tr('Thank you, come again!', 'ধন্যবাদ, আবার আসবেন।'), terms: pr.terms || '', termsTitle: pr.termsTitle || tr('Terms & Conditions', 'শর্তাবলি'), logo: pr.logo || '', theme: pr.theme || 'blue',
      title: due.gt(0) ? tr('INVOICE', 'বিল') : tr('CASH MEMO', 'ক্যাশ মেমো'), no: f.digits(String(s.invoiceNo)), date: f.digits(s.date.split('-').reverse().join('/')),
      customer: s.customerName || tr('Cash customer', 'নগদ ক্রেতা'), cphone: s.customerPhone || '', caddress: s.customerAddress || '', cinfo: [s.customerPhone, s.customerAddress].filter(Boolean).join(', '),
      headers: [tr('Sl', 'ক্রম'), tr('Product Description', 'পণ্যের বিবরণ'), tr('Unit Price', 'দর'), tr('Qty', 'পরিমাণ'), tr('Total', 'টাকা')],
      rows: (s.items || []).map((i, k) => [f.int(k + 1), i.name, f.num(D(i.price), 2), qtyText(i.qty, i.unit), f.num(D(i.qty).times(i.price), 2)]), totals,
      sum: { subtotal: money(s.subtotal), discount: D(s.discount || 0).gt(0) ? money(s.discount) : '', prev: prev.isZero() ? '' : money(prev), grand: money(grand), paid: money(s.paid), due: left.gt(0) ? money(left) : '' },
      inWords, words: tr('In words: ', 'কথায়: ') + inWords, note: s.note ? tr('Note: ', 'নোট: ') + s.note : '' };
  }
  function memoText(m) { return [m.shop, m.address, m.phone, `${m.title} · ${tr('Memo no', 'মেমো নং')} ${m.no} · ${m.date}`, `${tr('Customer', 'ক্রেতা')}: ${m.customer}`, ...m.rows.map((r) => `${r[0]}. ${r[1]} — ${r[3]} × ${r[2]} = ${r[4]}`), ...m.totals.map((t) => `${t[0]}: ${t[1]}`), m.footer].filter(Boolean).join('\n'); }
  function printMemo(m, paper) {
    const frame = h('iframe', { class: 'print-frame', title: 'print' }); document.body.appendChild(frame);
    const d = frame.contentDocument; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>'); d.close();
    d.title = 'Memo-' + m.no;
    const links = ['css/memo.css', `css/memo-${paper}.css`].map((href) => { const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = new URL(href, location.href).href; d.head.appendChild(l); return new Promise((res) => { l.onload = res; l.onerror = res; }); });
    buildInvoice(d, m, paper);
    const imgs = [...d.images].map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; })));
    const go2 = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); };
    Promise.all([...links, ...imgs]).then(() => d.fonts?.ready).then(() => setTimeout(go2, 250));
  }
  function memoView(id) {
    const s = shop.sales.all().find((x) => x.id === id); if (!s) { open = null; return render(); }
    const m = memoData(s); let paper = shop.profile().paper || 'A5';
    const due = custDue(s.customerId);
    body.append(h('div', { class: 'card glass', style: { padding: '14px' } },
      h('h2', { style: { textAlign: 'center', margin: 0, color: 'var(--primary)' } }, m.shop), m.address ? h('p', { class: 'muted', style: { textAlign: 'center', margin: 0 } }, m.address) : null, m.phone ? h('p', { class: 'muted', style: { textAlign: 'center', margin: 0 } }, m.phone) : null,
      h('p', { style: { textAlign: 'center', fontWeight: 700 } }, m.title),
      h('div', { class: 'actions' }, h('span', { class: 'grow' }, tr('Memo no', 'মেমো নং') + ': ' + m.no), h('span', {}, tr('Date', 'তারিখ') + ': ' + m.date)),
      h('p', {}, h('strong', {}, tr('Customer', 'ক্রেতা') + ': ' + m.customer), m.cinfo ? h('br') : null, m.cinfo ? h('small', { class: 'muted' }, m.cinfo) : null),
      dataTable(null, m.headers, m.rows), h('dl', { class: 'rows' }, m.totals.map(([k, v, b]) => row(k, v, b ? 'hl' : ''))), h('p', { class: 'muted' }, m.words), m.note ? h('p', {}, m.note) : null));
    body.append(h('h3', {}, tr('Paper size', 'কাগজের মাপ')),
      pills([['A4', 'A4', 'A4'], ['A5', 'A5 (half page)', 'A5 (অর্ধেক পাতা)'], ['80', '80 mm roll', '৮০ মিমি রোল'], ['58', '58 mm roll', '৫৮ মিমি রোল']], paper, (k) => { shop.setProfile({ ...shop.profile(), paper: k }); render(); }),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => printMemo(m, paper) }, '🖨️ ', tr('Print / PDF', 'প্রিন্ট / পিডিএফ')),
        h('button', { class: 'btn', onclick: () => window.open('https://wa.me/' + (waNumber(s.customerPhone) || '') + '?text=' + encodeURIComponent(memoText(m)), '_blank', 'noopener') }, '💬 WhatsApp'),
        h('button', { class: 'btn ghost', onclick: async () => { try { if (navigator.share) await navigator.share({ text: memoText(m) }); else { await navigator.clipboard.writeText(memoText(m)); toast(tr('Copied', 'কপি হয়েছে')); } } catch { /* cancelled */ } } }, '📤 ', tr('Share', 'শেয়ার')),
        s.customerId && due.gt(0) ? h('button', { class: 'btn', onclick: () => amountDialog(tr('Receive payment', 'বাকি আদায়'), plain(due), (a, note, date) => { khata.addTxn({ customerId: s.customerId, type: 'payment', amount: a, note: note || 'memo #' + s.invoiceNo, date }); render(); }) }, tr('Receive payment', 'বাকি আদায়')) : null,
        h('button', { class: 'btn danger', onclick: () => del(tr('The goods go back to stock and the due entry is removed.', 'পণ্য স্টকে ফিরে যাবে এবং এই মেমোর বাকির হিসাব মুছে যাবে।'), () => { deleteSale(s); open = null; render(); }) }, '🗑 ', tr('Delete', 'মুছুন'))),
      h('p', { class: 'muted' }, tr('Tip: choose "Save as PDF" in the print window to share the memo as a PDF.', 'টিপস: প্রিন্ট উইন্ডোতে "Save as PDF" বেছে মেমো PDF হিসেবে রাখতে পারবেন।')));
  }
  function amountDialog(title, preset, done) {
    const s = { a: preset ? fmt().num(D(preset), 2).replace(/[,\s]/g, '') : '', note: '', date: today() }; const err = h('p', { class: 'error' });
    dialog(title, h('div', { class: 'grid2' }, field(tr('Amount ৳', 'টাকা ৳'), inp(s.a, (v) => { s.a = v; }, { inputmode: 'decimal' })), field(tr('Note', 'নোট'), inp('', (v) => { s.note = v; })), field(tr('Date', 'তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value || today(); } })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const a = num(s.a); if (!a || !a.gt(0)) { err.textContent = tr('Enter an amount above zero', 'শূন্যের বেশি পরিমাণ দিন'); return false; } done(plain(a), s.note.trim(), s.date); } }] });
  }

  function memos() {
    let period = 'month', q = '', dueOnly = false; const list = h('div', {}); const head = h('div', {});
    const draw = () => {
      clear(list); clear(head);
      const all = shop.sales.all().filter((s) => inPeriod(s.date, period) && (!dueOnly || D(s.total).gt(s.paid)) && (!q || (s.customerName || '').toLowerCase().includes(q.toLowerCase()) || (s.customerPhone || '').includes(q) || String(s.invoiceNo) === q.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6))));
      head.append(pills(PERIODS, period, (k) => { period = k; draw(); }), h('div', { class: 'actions' }, h('strong', { class: 'grow' }, fmt().int(all.length) + ' ' + tr('memos', 'টি মেমো') + ' · ' + money(all.reduce((a, s) => a.plus(s.total), D(0)))),
        h('button', { class: 'chip', 'aria-pressed': String(dueOnly), onclick: () => { dueOnly = !dueOnly; draw(); } }, (dueOnly ? '✓ ' : '') + tr('Due only', 'শুধু বাকি'))));
      list.append(memoList(all) || h('p', { class: 'muted' }, tr('No memos', 'কোনো মেমো নেই')));
    };
    body.append(h('input', { type: 'search', class: 'search', placeholder: tr('Memo no, customer or mobile', 'মেমো নং, কাস্টমার বা মোবাইল'), oninput: (e) => { q = e.target.value.trim(); draw(); } }), head, list); draw();
  }

  // Products
  function products() {
    let q = '', lowOnly = false; const list = h('div', {});
    const prods = shop.products.all();
    const val = prods.reduce((a, p) => (D(p.stock || 0).gt(0) ? a.plus(D(p.stock).times(p.costPrice || 0)) : a), D(0));
    const sval = prods.reduce((a, p) => (D(p.stock || 0).gt(0) ? a.plus(D(p.stock).times(p.salePrice || 0)) : a), D(0));
    const draw = () => {
      clear(list);
      const shown = shop.products.all().filter((p) => (!q || p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)) && (!lowOnly || isLow(p.stock || 0, p.lowStock)));
      list.append(shown.length ? h('ul', { class: 'entries' }, shown.map((p) => { const low = isLow(p.stock || 0, p.lowStock) || D(p.stock || 0).lte(0); return h('li', { class: 'entry' },
        h('button', { class: 'link grow khata-row', onclick: () => productDialog(p) }, h('strong', {}, p.name), h('small', { class: 'muted' }, ` ${tr('Buy', 'কেনা')} ${money(p.costPrice || 0)} · ${tr('Sell', 'বিক্রি')} ${money(p.salePrice || 0)}`)),
        tag(qtyText(p.stock || 0, p.unit), !low), h('button', { class: 'btn ghost small', onclick: () => adjust(p) }, tr('Adjust', 'স্টক ঠিক করুন'))); }))
        : h('p', { class: 'muted' }, prods.length ? tr('Nothing found', 'কিছু পাওয়া যায়নি') : tr('No products yet. Add your first product.', 'এখনও কোনো পণ্য নেই। পণ্য যোগ করুন।')));
    };
    body.append(h('dl', { class: 'rows' }, row(tr('Products', 'পণ্য'), fmt().int(prods.length)), row(tr('Stock value at cost', 'কেনা দামে স্টকের মূল্য'), money(val), 'hl'), row(tr('Stock value at selling price', 'বিক্রয় দামে স্টকের মূল্য'), money(sval))),
      h('div', { class: 'actions' }, h('input', { type: 'search', class: 'search', placeholder: tr('Search products', 'পণ্য খুঁজুন'), oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }),
        h('button', { class: 'btn primary', onclick: () => productDialog(null) }, '+ ', tr('Add product', 'পণ্য যোগ')),
        h('button', { class: 'chip', onclick: (e) => { lowOnly = !lowOnly; e.target.textContent = (lowOnly ? '✓ ' : '') + tr('Low stock', 'স্টক কম'); draw(); } }, tr('Low stock', 'স্টক কম'))), list);
    draw();
  }
  function adjust(p) {
    let v = plain(p.stock || 0); const err = h('p', { class: 'error' });
    dialog(p.name, h('div', {}, h('p', { class: 'muted' }, tr('Count the stock and enter the real quantity.', 'গুনে আসল মজুদ লিখুন।')), field(tr('Stock in hand', 'হাতে মজুদ'), inp(v, (x) => { v = x; }, { inputmode: 'decimal' })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const n = num(v); if (!n) { err.textContent = tr('Enter a number', 'সংখ্যা লিখুন'); return false; } shop.products.save({ ...p, stock: plain(n) }); render(); } }] });
  }
  function productDialog(p, onSaved) {
    const s = { name: p?.name || '', unit: p?.unit || 'পিস', code: p?.code || '', category: p?.category || '', costPrice: p ? plain(p.costPrice || 0) : '', salePrice: p ? plain(p.salePrice || 0) : '', stock: p ? plain(p.stock || 0) : '', lowStock: p?.lowStock || '', note: p?.note || '' };
    const err = h('p', { class: 'error' }); const profit = h('small', { class: 'muted' });
    const upd = () => { const c = num(s.costPrice), sp = num(s.salePrice); profit.textContent = c && sp && c.gt(0) ? tr('Profit per unit: ', 'প্রতি এককে লাভ: ') + money(sp.minus(c)) + ` (${fmt().pct(sp.minus(c).div(c).times(100), 2)})` : ''; };
    const catInput = inp(s.category, (v) => { s.category = v; });
    const cats = [...new Set(shop.products.all().map((x) => x.category).filter(Boolean))];
    const unitSel = h('select', { onchange: (e) => { s.unit = e.target.value; } }, [...new Set([s.unit, ...UNITS])].map((u) => h('option', { value: u, selected: u === s.unit }, u)));
    dialog(p ? tr('Edit product', 'পণ্য সম্পাদনা') : tr('New product', 'নতুন পণ্য'), h('div', { class: 'grid2' },
      field(tr('Product name', 'পণ্যের নাম'), inp(s.name, (v) => { s.name = v; }, { maxlength: 80 })),
      field(tr('Purchase price ৳', 'কেনা দাম ৳'), inp(s.costPrice, (v) => { s.costPrice = v; upd(); }, { inputmode: 'decimal' })),
      field(tr('Selling price ৳', 'বিক্রয় দাম ৳'), inp(s.salePrice, (v) => { s.salePrice = v; upd(); }, { inputmode: 'decimal' })), profit,
      field(p ? tr('Stock', 'মজুদ') : tr('Opening stock', 'শুরুর মজুদ'), inp(s.stock, (v) => { s.stock = v; }, { inputmode: 'decimal' })), field(tr('Unit', 'একক'), unitSel),
      field(tr('Warn when stock is at or below', 'মজুদ এর নিচে নামলে সতর্ক করুন'), inp(s.lowStock, (v) => { s.lowStock = v; }, { inputmode: 'decimal' })),
      field(tr('Category (optional)', 'ধরন (ঐচ্ছিক)'), catInput), cats.length ? chips(cats, (c) => { s.category = c; catInput.value = c; }) : null,
      field(tr('Code / barcode (optional)', 'কোড / বারকোড (ঐচ্ছিক)'), inp(s.code, (v) => { s.code = v; })), field(tr('Note', 'নোট'), inp(s.note, (v) => { s.note = v; })), err),
    { actions: [
      p ? { label: tr('Delete', 'মুছুন'), danger: true, onClick: () => { del(tr("Old memos keep this product's name.", 'পুরোনো মেমোতে পণ্যের নাম থেকে যাবে।'), () => { shop.products.remove(p.id); render(); }); } } : null,
      { label: tr('Cancel', 'বাতিল') },
      { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
        if (!s.name.trim()) { err.textContent = tr('Enter the product name', 'পণ্যের নাম লিখুন'); return false; }
        for (const k of ['costPrice', 'salePrice', 'stock', 'lowStock']) if (s[k] !== '' && !num(s[k])) { err.textContent = tr('Check the numbers', 'সংখ্যাগুলো ঠিক করুন'); return false; }
        const e = shop.products.save({ ...(p || {}), name: s.name.trim(), unit: s.unit, code: s.code.trim(), category: s.category.trim(), costPrice: plain(num(s.costPrice) || 0), salePrice: plain(num(s.salePrice) || 0), stock: plain(num(s.stock) || 0), lowStock: s.lowStock === '' ? '' : plain(num(s.lowStock)), note: s.note.trim() });
        if (onSaved) onSaved(e); else render();
      } }].filter(Boolean) });
    upd();
  }

  // Purchases
  function purchase() {
    let period = 'month'; const list = h('div', {});
    const draw = () => {
      clear(list); const all = shop.purchases.all().filter((p) => inPeriod(p.date, period));
      list.append(pills(PERIODS, period, (k) => { period = k; draw(); }), h('p', {}, h('strong', {}, fmt().int(all.length) + ' ' + tr('purchases', 'টি কেনা') + ' · ' + money(all.reduce((a, p) => a.plus(p.total), D(0))))),
        all.length ? h('ul', { class: 'entries' }, all.map((p) => { const due = D(p.total).minus(p.paid); return h('li', { class: 'entry' },
          h('button', { class: 'link grow khata-row', onclick: () => openK('purchase', p.id) }, h('strong', {}, p.supplierName || tr('Cash purchase', 'নগদ কেনা')), p.billNo ? ' · #' + p.billNo : '', h('small', { class: 'muted' }, ' ' + fmt().date(p.date))),
          due.gt(0) ? tag(tr('Due ', 'বাকি ') + money(due), false) : null, h('strong', {}, money(p.total))); })) : h('p', { class: 'muted' }, tr('No purchases', 'কোনো কেনা নেই')));
    };
    body.append(h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => openK('newPurchase') }, '+ ', tr('New purchase (stock in)', 'নতুন মাল কেনা (স্টকে যোগ)'))), list); draw();
  }
  function newPurchaseView() {
    const st = { supplierId: buyFrom || '', rows: [], paid: '', billNo: '', note: '', date: today(), q: '' }; buyFrom = null;
    const supSel = h('select', { onchange: (e) => { st.supplierId = e.target.value; } });
    const fillSup = () => { clear(supSel); supSel.append(h('option', { value: '' }, tr('Cash purchase (no supplier)', 'নগদ কেনা (কোম্পানি ছাড়া)')), ...shop.suppliers.all().map((x) => h('option', { value: x.id, selected: x.id === st.supplierId }, x.name))); };
    fillSup();
    const results = h('div', { class: 'chips' }); const rowsEl = h('div', {}); const totalsEl = h('div', {});
    const add = (p) => { if (!st.rows.some((r) => r.productId === p.id)) st.rows.push({ productId: p.id, name: p.name, unit: p.unit || '', qty: '1', price: plain(p.costPrice || 0), sale: '' }); draw(); };
    const showResults = () => { clear(results); const q = st.q.toLowerCase(); results.append(...shop.products.all().filter((p) => !q || p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q)).slice(0, 12).map((p) => h('button', { class: 'chip', onclick: () => add(p) }, p.name, h('small', { class: 'muted' }, ' (' + qtyText(p.stock || 0, p.unit) + ')')))); };
    function draw() {
      clear(rowsEl);
      st.rows.forEach((r, i) => rowsEl.append(h('div', { class: 'card glass', style: { padding: '10px', margin: '6px 0' } },
        h('div', { class: 'actions' }, h('strong', { class: 'grow' }, fmt().int(i + 1) + '. ' + r.name), h('button', { class: 'icon-btn', onclick: () => { st.rows.splice(i, 1); draw(); } }, '✕')),
        h('div', { class: 'grid2' }, field(tr('Qty', 'পরিমাণ') + (r.unit ? ` (${r.unit})` : ''), inp(r.qty, (v) => { r.qty = v; tot(); }, { inputmode: 'decimal' })), field(tr('Buy rate ৳', 'কেনা দর ৳'), inp(r.price, (v) => { r.price = v; tot(); }, { inputmode: 'decimal' })),
          field(tr('New sell price (optional)', 'নতুন বিক্রয় দাম (ঐচ্ছিক)'), inp(r.sale, (v) => { r.sale = v; }, { inputmode: 'decimal' }))))));
      tot();
    }
    const pSum = h('dl', { class: 'rows' }); const pDue = h('dl', { class: 'rows' }); const perr = h('p', { class: 'error' });
    const pPaid = inp('', (v) => { st.paid = v; tot(); }, { inputmode: 'decimal' });
    const ptotal = () => st.rows.reduce((a, r) => a.plus(D(num(r.qty) || 0).times(num(r.price) || 0)), D(0));
    const pBox = h('div', {}, pSum,
      field(tr('Paid ৳', 'পরিশোধ ৳'), h('div', { class: 'actions' }, pPaid, h('button', { class: 'chip', onclick: () => { st.paid = plain(ptotal()); pPaid.value = st.paid; tot(); } }, tr('Full', 'পুরো টাকা')))),
      pDue, field(tr('Note', 'নোট'), inp('', (v) => { st.note = v; })), perr,
      h('button', { class: 'btn primary', onclick: () => {
        const due = ptotal().minus(num(st.paid) || 0);
        if (st.rows.some((r) => !num(r.qty)?.gt(0) || !num(r.price)?.gte(0))) { perr.textContent = tr('Check quantity and price of each item.', 'প্রতিটি পণ্যের পরিমাণ ও দাম ঠিক করুন।'); return; }
        const sup = shop.suppliers.all().find((x) => x.id === st.supplierId);
        if (!sup && due.gt(0)) { perr.textContent = tr('Choose a supplier to keep part of the bill unpaid.', 'বাকি রাখতে কোম্পানি/ডিলার বাছাই করুন।'); return; }
        const p = createPurchase(sup, st.rows.map((r) => ({ ...r, qty: num(r.qty), price: num(r.price) })), num(st.paid) || 0, st.billNo.trim(), st.note.trim(), st.date, Object.fromEntries(st.rows.filter((r) => num(r.sale)).map((r) => [r.productId, num(r.sale)])));
        toast(tr('Added to stock', 'স্টকে যোগ হয়েছে')); openK('purchase', p.id);
      } }, '💾 ', tr('Save and add to stock', 'সেভ করুন ও স্টকে যোগ করুন')));
    totalsEl.append(pBox);
    function tot() {
      pBox.hidden = !st.rows.length; if (!st.rows.length) return;
      const total = ptotal(); const due = total.minus(num(st.paid) || 0);
      clear(pSum); clear(pDue);
      pSum.append(row(tr('Total', 'মোট'), money(total), 'hl'));
      pDue.append(row(tr('Due to supplier', 'কোম্পানির বাকি'), money(due.gt(0) ? due : 0)));
    }
    body.append(h('h2', {}, tr('New purchase', 'নতুন মাল কেনা')),
      h('div', { class: 'grid2' }, field(tr('Supplier (company / dealer)', 'কোম্পানি / ডিলার'), supSel), field(tr('Bill / challan no', 'বিল / চালান নং'), inp('', (v) => { st.billNo = v; })), field(tr('Date', 'তারিখ'), h('input', { type: 'date', value: st.date, onchange: (e) => { st.date = e.target.value || today(); } }))),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost small', onclick: () => supplierDialog(null, (x) => { st.supplierId = x.id; fillSup(); }) }, '+ ', tr('New supplier', 'নতুন কোম্পানি')),
        h('button', { class: 'btn ghost small', onclick: () => productDialog(null, (p) => { const opening = p.stock; shop.products.save({ ...p, stock: '0' }); add({ ...p, stock: '0' }); const r = st.rows.find((x) => x.productId === p.id); if (r && D(opening || 0).gt(0)) r.qty = opening; showResults(); draw(); }) }, '+ ', tr('New product', 'নতুন পণ্য'))),
      h('input', { type: 'search', class: 'search', placeholder: tr('Search product', 'পণ্য খুঁজুন'), oninput: (e) => { st.q = e.target.value.trim(); showResults(); } }), results, rowsEl, totalsEl);
    showResults(); draw();
  }
  function purchaseView(id) {
    const p = shop.purchases.all().find((x) => x.id === id); if (!p) { open = null; return render(); }
    body.append(h('h2', {}, p.supplierName || tr('Cash purchase', 'নগদ কেনা')),
      h('dl', { class: 'rows' }, row(tr('Date', 'তারিখ'), fmt().date(p.date)), p.billNo ? row(tr('Bill no', 'বিল নং'), p.billNo) : null),
      dataTable(null, [tr('Item', 'পণ্য'), tr('Qty', 'পরিমাণ'), tr('Rate', 'দর'), tr('Amount', 'টাকা')], (p.items || []).map((i) => [i.name, qtyText(i.qty, i.unit), fmt().num(D(i.price), 2), fmt().num(D(i.qty).times(i.price), 2)])),
      h('dl', { class: 'rows' }, row(tr('Total', 'মোট'), money(p.total), 'hl'), row(tr('Paid', 'পরিশোধ'), money(p.paid)), row(tr('Due', 'বাকি'), money(D(p.total).minus(p.paid)))), p.note ? h('p', {}, p.note) : null,
      h('button', { class: 'btn danger', onclick: () => del(tr("These goods will be taken out of stock and the supplier's balance corrected.", 'এই পণ্যগুলো স্টক থেকে বাদ যাবে এবং কোম্পানির হিসাব ঠিক হবে।'), () => { deletePurchase(p); open = null; render(); }) }, '🗑 ', tr('Delete', 'মুছুন')));
  }

  // Expenses
  function expense() {
    let period = 'month'; const list = h('div', {});
    const draw = () => {
      clear(list); const all = shop.expenses.all().filter((e) => inPeriod(e.date, period));
      const total = all.reduce((a, e) => a.plus(e.amount), D(0));
      const byCat = new Map(); all.forEach((e) => byCat.set(e.category, (byCat.get(e.category) || D(0)).plus(e.amount)));
      const ch = byCat.size ? chartBlock({ kind: 'donut', titleEn: 'By head', titleBn: 'খাতভিত্তিক', labelsEn: [...byCat.keys()], labelsBn: [...byCat.keys()], values: [...byCat.values()].map((v) => v.toFixed()) }) : null;
      list.append(pills(PERIODS, period, (k) => { period = k; draw(); }), h('dl', { class: 'rows' }, row(tr('Total expenses', 'মোট খরচ'), money(total), 'hl')), ch,
        all.length ? h('ul', { class: 'entries' }, all.map((e) => h('li', { class: 'entry' }, h('span', { class: 'grow' }, h('strong', {}, e.category), ' · ', fmt().date(e.date), e.note ? ' · ' + e.note : ''), h('strong', {}, '− ' + money(e.amount)),
          h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: () => del(e.category + ' · ' + money(e.amount), () => { shop.expenses.remove(e.id); draw(); }) }, '🗑')))) : h('p', { class: 'muted' }, tr('No expenses in this period', 'এই সময়ে কোনো খরচ নেই')));
    };
    const addDlg = () => {
      const s = { cat: '', amount: '', note: '', date: today() }; const err = h('p', { class: 'error' }); const catIn = inp('', (v) => { s.cat = v; });
      dialog(tr('Shop expense', 'দোকানের খরচ'), h('div', { class: 'grid2' }, field(tr('Amount ৳', 'টাকা ৳'), inp('', (v) => { s.amount = v; }, { inputmode: 'decimal' })), field(tr('Expense head', 'খরচের খাত'), catIn),
        chips(EXP_CATS.map((c) => tr(c[0], c[1])), (c) => { s.cat = c; catIn.value = c; }), field(tr('Note', 'নোট'), inp('', (v) => { s.note = v; })), field(tr('Date', 'তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value || today(); } })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const a = num(s.amount); if (!a?.gt(0) || !s.cat.trim()) { err.textContent = tr('Enter the amount and head', 'টাকা ও খাত লিখুন'); return false; } shop.expenses.save({ category: s.cat.trim(), amount: plain(a), note: s.note.trim(), date: s.date }); draw(); } }] });
    };
    body.append(h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: addDlg }, '+ ', tr('Add shop expense', 'দোকানের খরচ যোগ করুন'))), list); draw();
  }

  // Customers (shared with the due book)
  function customerDialog(c, done) {
    const s = { name: c?.name || '', phone: c?.phone || '', address: c?.address || '', note: c?.note || '' }; const err = h('p', { class: 'error' });
    dialog(c ? tr('Edit customer', 'কাস্টমার সম্পাদনা') : tr('New customer', 'নতুন কাস্টমার'), h('div', { class: 'grid2' },
      field(tr('Name', 'নাম'), inp(s.name, (v) => { s.name = v; }, { maxlength: 60 })), field(tr('Mobile', 'মোবাইল'), inp(s.phone, (v) => { s.phone = v; }, { type: 'tel', maxlength: 20 })),
      field(tr('Address', 'ঠিকানা'), inp(s.address, (v) => { s.address = v; }, { maxlength: 120 })), field(tr('Note', 'নোট'), inp(s.note, (v) => { s.note = v; }, { maxlength: 120 })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { if (!s.name.trim()) { err.textContent = tr('Enter a name', 'নাম লিখুন'); return false; } done(khata.saveCustomer({ ...(c || {}), name: s.name.trim(), phone: s.phone.trim(), address: s.address.trim(), note: s.note.trim() })); } }] });
  }
  function partyList(items, onOpen) {
    return items.length ? h('ul', { class: 'entries khata-list' }, items.map(({ x, b, pos, label }) => h('li', { class: 'entry' },
      h('button', { class: 'link grow khata-row', onclick: () => onOpen(x.id) }, h('strong', {}, x.name), x.phone ? h('small', { class: 'muted' }, ' ' + x.phone) : null), tag(label, pos), h('strong', {}, money(b.abs()))))) : null;
  }
  function customers() {
    let q = ''; const list = h('div', {});
    const draw = () => { clear(list); const items = khata.customers().filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)).map((c) => { const b = custDue(c.id); return { x: c, b, pos: !b.gt(0), label: b.gt(0) ? tr('Due', 'বাকি') : b.lt(0) ? tr('Advance', 'অগ্রিম') : tr('Settled', 'পরিশোধিত') }; }).sort((a, z) => z.b.comparedTo(a.b));
      list.append(partyList(items, (id) => openK('customer', id)) || h('p', { class: 'muted' }, tr('No customers yet', 'এখনও কোনো কাস্টমার নেই'))); };
    const total = khata.customers().reduce((a, c) => { const b = custDue(c.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
    body.append(h('dl', { class: 'rows' }, row(tr('Customers', 'কাস্টমার'), fmt().int(khata.customers().length)), row(tr('Total receivable', 'মোট পাওনা'), money(total), 'hl')),
      h('p', { class: 'muted' }, tr('Same list as the Customer Due Book.', 'বাকির খাতার কাস্টমার তালিকাও এটাই।')),
      h('div', { class: 'actions' }, h('input', { type: 'search', class: 'search', placeholder: tr('Search name or mobile', 'নাম বা মোবাইল খুঁজুন'), oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }),
        h('button', { class: 'btn primary', onclick: () => customerDialog(null, (c) => openK('customer', c.id)) }, '+ ', tr('New customer', 'নতুন কাস্টমার'))), list); draw();
  }
  function customerView(id) {
    const c = khata.customers().find((x) => x.id === id); if (!c) { open = null; return render(); }
    const b = custDue(c.id); const mine = shop.sales.all().filter((s) => s.customerId === c.id);
    const txns = khata.txns().filter((t) => t.customerId === c.id).sort((a, z) => (z.date > a.date ? 1 : z.date < a.date ? -1 : 0));
    const linked = new Set(shop.sales.all().map((s) => s.dueTxnId).filter(Boolean));
    const msg = reminderText(c.name, money(b), shop.profile().name, settings.lang === 'bn');
    body.append(h('h2', {}, c.name, c.phone ? h('small', { class: 'muted' }, '  ' + c.phone) : null), c.address ? h('p', { class: 'muted' }, c.address) : null,
      h('dl', { class: 'rows' }, row(b.lt(0) ? tr('Advance', 'অগ্রিম') : tr('Due', 'বাকি'), money(b.abs()), 'hl'), row(tr('Total bought', 'মোট কেনাকাটা'), money(mine.reduce((a, s) => a.plus(s.total), D(0))) + ' · ' + fmt().int(mine.length) + ' ' + tr('memos', 'টি মেমো'))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => { saleFor = c.id; go('sell'); } }, '🧾 ', tr('New memo', 'নতুন মেমো')),
        h('button', { class: 'btn', onclick: () => amountDialog(tr('Payment received', 'টাকা জমা'), b.gt(0) ? b.toFixed() : '', (a, note, date) => { khata.addTxn({ customerId: c.id, type: 'payment', amount: a, note, date }); render(); }) }, tr('Got payment', 'টাকা পেলাম')),
        h('button', { class: 'btn ghost', onclick: () => amountDialog(tr('Add due', 'বাকি যোগ'), '', (a, note, date) => { khata.addTxn({ customerId: c.id, type: 'credit', amount: a, note, date }); render(); }) }, tr('Add old due', 'পুরোনো বাকি যোগ')),
        b.gt(0) ? h('button', { class: 'btn ghost', onclick: () => window.open('https://wa.me/' + (waNumber(c.phone) || '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener') }, '💬 ', tr('Remind', 'তাগাদা দিন')) : null,
        h('button', { class: 'icon-btn', 'aria-label': tr('Edit', 'সম্পাদনা'), onclick: () => customerDialog(c, () => render()) }, '✎'),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: () => del(tr('The customer and their due entries are deleted. Memos stay.', 'কাস্টমার ও তাঁর বাকির হিসাব মুছে যাবে। মেমোগুলো থাকবে।'), () => { khata.removeCustomer(c.id); open = null; render(); }) }, '🗑')),
      mine.length ? h('h3', {}, tr('Memos', 'মেমো')) : null, memoList(mine),
      h('h3', {}, tr('Account statement', 'লেনদেনের হিসাব')),
      txns.length ? h('ul', { class: 'entries' }, txns.map((x) => h('li', { class: 'entry' }, tag(x.type === 'credit' ? tr('Credit', 'বাকি') : tr('Payment', 'জমা'), x.type !== 'credit'),
        h('span', { class: 'grow' }, fmt().date(x.date), x.note ? ' · ' + x.note.replace('memo #', tr('memo #', 'মেমো #')) : ''), h('strong', {}, (x.type === 'credit' ? '+ ' : '− ') + money(x.amount)),
        linked.has(x.id) ? null : h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: () => del(money(x.amount), () => { khata.removeTxn(x.id); render(); }) }, '🗑')))) : h('p', { class: 'muted' }, tr('No entries', 'কোনো এন্ট্রি নেই')));
  }

  // Suppliers
  function supplierDialog(x, done) {
    const s = { name: x?.name || '', phone: x?.phone || '', address: x?.address || '', note: x?.note || '' }; const err = h('p', { class: 'error' });
    dialog(x ? tr('Edit', 'সম্পাদনা') : tr('New company / dealer', 'নতুন কোম্পানি / ডিলার'), h('div', { class: 'grid2' },
      field(tr('Company / dealer name', 'কোম্পানি / ডিলারের নাম'), inp(s.name, (v) => { s.name = v; }, { maxlength: 80 })), field(tr('Mobile', 'মোবাইল'), inp(s.phone, (v) => { s.phone = v; }, { type: 'tel', maxlength: 20 })),
      field(tr('Address', 'ঠিকানা'), inp(s.address, (v) => { s.address = v; }, { maxlength: 120 })), field(tr('Note (e.g. SR name)', 'নোট (যেমন: এসআর-এর নাম)'), inp(s.note, (v) => { s.note = v; }, { maxlength: 120 })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { if (!s.name.trim()) { err.textContent = tr('Enter a name', 'নাম লিখুন'); return false; } done(shop.suppliers.save({ ...(x || {}), name: s.name.trim(), phone: s.phone.trim(), address: s.address.trim(), note: s.note.trim() })); } }] });
  }
  function suppliers() {
    let q = ''; const list = h('div', {});
    const draw = () => { clear(list); const items = shop.suppliers.all().filter((x) => !q || x.name.toLowerCase().includes(q) || (x.phone || '').includes(q)).map((x) => { const b = supDue(x.id); return { x, b, pos: !b.gt(0), label: b.gt(0) ? tr('You owe', 'দেনা') : b.lt(0) ? tr('Advance paid', 'অগ্রিম দেওয়া') : tr('Settled', 'পরিশোধিত') }; }).sort((a, z) => z.b.comparedTo(a.b));
      list.append(partyList(items, (id) => openK('supplier', id)) || h('p', { class: 'muted' }, tr('Add the companies, dealers or wholesalers you buy from.', 'যাদের কাছ থেকে মাল কেনেন (কোম্পানি, ডিলার, পাইকার) তাদের নাম যোগ করুন।'))); };
    const total = shop.suppliers.all().reduce((a, x) => { const b = supDue(x.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
    body.append(h('dl', { class: 'rows' }, row(tr('Companies / dealers', 'কোম্পানি / ডিলার'), fmt().int(shop.suppliers.all().length)), row(tr('Total payable', 'মোট দেনা'), money(total), 'hl')),
      h('div', { class: 'actions' }, h('input', { type: 'search', class: 'search', placeholder: tr('Search', 'খুঁজুন'), oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }),
        h('button', { class: 'btn primary', onclick: () => supplierDialog(null, (x) => openK('supplier', x.id)) }, '+ ', tr('New supplier', 'নতুন কোম্পানি'))), list); draw();
  }
  function supplierView(id) {
    const x = shop.suppliers.all().find((s) => s.id === id); if (!x) { open = null; return render(); }
    const b = supDue(x.id); const txns = shop.supplierTxns.all().filter((t) => t.supplierId === x.id).sort((a, z) => (z.date > a.date ? 1 : z.date < a.date ? -1 : 0));
    body.append(h('h2', {}, x.name, x.phone ? h('small', { class: 'muted' }, '  ' + x.phone) : null), x.address ? h('p', { class: 'muted' }, x.address) : null, x.note ? h('p', { class: 'muted' }, x.note) : null,
      h('dl', { class: 'rows' }, row(b.lt(0) ? tr('Advance paid', 'অগ্রিম') : tr('You owe', 'দেনা'), money(b.abs()), 'hl')),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => { buyFrom = x.id; openK('newPurchase'); } }, '🚚 ', tr('Buy stock', 'মাল কিনুন')),
        h('button', { class: 'btn', onclick: () => amountDialog(tr('Pay supplier', 'কোম্পানিকে টাকা দিন'), b.gt(0) ? b.toFixed() : '', (a, note, date) => { shop.supplierTxns.save({ supplierId: x.id, type: 'payment', amount: a, note, date, refId: null }); render(); }) }, tr('Pay', 'টাকা দিন')),
        h('button', { class: 'btn ghost', onclick: () => amountDialog(tr('Old balance', 'পুরোনো বাকি'), '', (a, note, date) => { shop.supplierTxns.save({ supplierId: x.id, type: 'opening', amount: a, note, date, refId: null }); render(); }) }, tr('Add old balance', 'পুরোনো বাকি যোগ')),
        x.phone ? h('a', { class: 'btn ghost', href: 'tel:' + x.phone }, '📞') : null,
        h('button', { class: 'icon-btn', 'aria-label': tr('Edit', 'সম্পাদনা'), onclick: () => supplierDialog(x, () => render()) }, '✎'),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: () => del(tr('The supplier and its entries are deleted. Purchases and stock stay.', 'কোম্পানি ও এর লেনদেন মুছে যাবে। কেনা মাল ও স্টক থাকবে।'), () => { shop.supplierTxns.set(shop.supplierTxns.all().filter((t) => t.supplierId !== x.id)); shop.suppliers.remove(x.id); open = null; render(); }) }, '🗑')),
      h('h3', {}, tr('Account statement', 'লেনদেনের হিসাব')),
      txns.length ? h('ul', { class: 'entries' }, txns.map((t) => h('li', { class: 'entry' }, tag(t.type === 'purchase' ? tr('Purchase', 'মাল কেনা') : t.type === 'payment' ? tr('Payment', 'পরিশোধ') : tr('Old balance', 'পুরোনো বাকি'), t.type === 'payment'),
        t.refId ? h('button', { class: 'link grow', onclick: () => openK('purchase', t.refId) }, fmt().date(t.date), t.note ? ' · ' + t.note : '') : h('span', { class: 'grow' }, fmt().date(t.date), t.note ? ' · ' + t.note : ''),
        h('strong', {}, (t.type === 'payment' ? '− ' : '+ ') + money(t.amount)),
        t.refId ? null : h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: () => del(money(t.amount), () => { shop.supplierTxns.remove(t.id); render(); }) }, '🗑')))) : h('p', { class: 'muted' }, tr('No entries', 'কোনো এন্ট্রি নেই')));
  }

  // Reports
  function reports() {
    let period = 'month'; const out = h('div', {});
    const draw = () => {
      clear(out); const f = fmt();
      const sales = shop.sales.all().filter((s) => inPeriod(s.date, period)), exps = shop.expenses.all().filter((e) => inPeriod(e.date, period)), purs = shop.purchases.all().filter((p) => inPeriod(p.date, period));
      const sm = summary(sales, exps, purs);
      const prods = shop.products.all();
      const stockVal = prods.reduce((a, p) => (D(p.stock || 0).gt(0) ? a.plus(D(p.stock).times(p.costPrice || 0)) : a), D(0));
      const cDue = khata.customers().reduce((a, c) => { const b = custDue(c.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
      const sDue = shop.suppliers.all().reduce((a, x) => { const b = supDue(x.id); return b.gt(0) ? a.plus(b) : a; }, D(0));
      const top = new Map(); sales.forEach((s) => (s.items || []).forEach((i) => { const t = top.get(i.name) || { q: D(0), s: D(0), p: D(0) }; t.q = t.q.plus(i.qty); t.s = t.s.plus(D(i.qty).times(i.price)); t.p = t.p.plus(D(i.qty).times(D(i.price).minus(i.cost || 0))); top.set(i.name, t); }));
      const topList = [...top].sort((a, z) => z[1].s.comparedTo(a[1].s));
      const byCat = new Map(); exps.forEach((e) => byCat.set(e.category, (byCat.get(e.category) || D(0)).plus(e.amount)));
      const days = new Map(); sales.forEach((s) => days.set(s.date, (days.get(s.date) || D(0)).plus(s.total)));
      const dayKeys = [...days.keys()].sort().slice(-31);
      const pl = PERIODS.find((x) => x[0] === period);
      const rows = [
        { en: 'Memos', bn: 'মেমো', value: f.int(sm.count), num: String(sm.count) }, { en: 'Sales', bn: 'বিক্রি', value: money(sm.sales), num: sm.sales.toFixed(), hl: true },
        { en: 'Discount given', bn: 'ছাড়', value: money(sm.discount), num: sm.discount.toFixed() }, { en: 'Cost of goods sold', bn: 'বিক্রিত মালের কেনা দাম', value: money(sm.cogs), num: sm.cogs.toFixed() },
        { en: 'Gross profit', bn: 'মোট লাভ', value: money(sm.gross), num: sm.gross.toFixed(), hl: true }, { en: 'Shop expenses', bn: 'দোকান খরচ', value: money(sm.expenses), num: sm.expenses.toFixed() },
        { en: sm.net.lt(0) ? 'Net loss' : 'Net profit', bn: sm.net.lt(0) ? 'নিট ক্ষতি' : 'নিট লাভ', value: money(sm.net.abs()), num: sm.net.toFixed(), hl: true },
        { en: 'Cash received on memos', bn: 'মেমোতে নগদ পাওয়া', value: money(sm.received), num: sm.received.toFixed() }, { en: 'Sold on credit', bn: 'বাকিতে বিক্রি', value: money(sm.dueGiven), num: sm.dueGiven.toFixed() },
        { en: 'Purchases', bn: 'মাল কেনা', value: money(sm.purchases), num: sm.purchases.toFixed() }, { en: 'Paid for purchases', bn: 'কেনায় পরিশোধ', value: money(sm.purchasePaid), num: sm.purchasePaid.toFixed() },
        { en: 'Stock value (cost)', bn: 'স্টকের মূল্য (কেনা দামে)', value: money(stockVal), num: stockVal.toFixed() },
        { en: 'Customers owe (all time)', bn: 'কাস্টমারের কাছে মোট পাওনা', value: money(cDue), num: cDue.toFixed() }, { en: 'Owed to suppliers (all time)', bn: 'কোম্পানির মোট দেনা', value: money(sDue), num: sDue.toFixed() },
      ];
      const report = { toolId: 'shop', cat: 'business', title: ['Shop report — ' + pl[1], 'দোকানের রিপোর্ট — ' + pl[2]], ts: Date.now(), inputs: [], rows, steps: [], notes: [],
        tables: [
          { titleEn: 'Product-wise sales', titleBn: 'পণ্যভিত্তিক বিক্রি', headersEn: ['Product', 'Qty', 'Sales', 'Profit'], headersBn: ['পণ্য', 'পরিমাণ', 'বিক্রি', 'লাভ'], rows: topList.map(([n, t]) => [n, f.num(t.q, 3), money(t.s), money(t.p)]), numeric: topList.map(([, t]) => [null, t.q.toFixed(), t.s.toFixed(), t.p.toFixed()]) },
          { titleEn: 'Memos', titleBn: 'মেমো', headersEn: ['No', 'Date', 'Customer', 'Total', 'Paid', 'Due'], headersBn: ['নং', 'তারিখ', 'কাস্টমার', 'মোট', 'জমা', 'বাকি'], rows: sales.map((s) => [f.int(s.invoiceNo), f.date(s.date), s.customerName || '-', money(s.total), money(s.paid), money(D(s.total).minus(s.paid))]), numeric: sales.map((s) => [String(s.invoiceNo), null, null, s.total, s.paid, D(s.total).minus(s.paid).toFixed()]) },
          { titleEn: 'Expenses', titleBn: 'খরচ', headersEn: ['Head', 'Amount'], headersBn: ['খাত', 'টাকা'], rows: [...byCat].map(([k, v]) => [k, money(v)]), numeric: [...byCat].map(([, v]) => [null, v.toFixed()]) },
          { titleEn: 'Stock', titleBn: 'স্টক', headersEn: ['Product', 'Stock', 'Cost', 'Value'], headersBn: ['পণ্য', 'মজুদ', 'কেনা দাম', 'মূল্য'], rows: prods.map((p) => [p.name, qtyText(p.stock || 0, p.unit), money(p.costPrice || 0), money(D(p.stock || 0).gt(0) ? D(p.stock).times(p.costPrice || 0) : 0)]), numeric: prods.map((p) => [null, String(p.stock || 0), String(p.costPrice || 0), (D(p.stock || 0).gt(0) ? D(p.stock).times(p.costPrice || 0) : D(0)).toFixed()]) },
        ] };
      out.append(pills(PERIODS, period, (k) => { period = k; draw(); }),
        h('dl', { class: 'rows' }, rows.map((r) => row(tr(r.en, r.bn), r.value, r.hl ? 'hl' : ''))),
        dayKeys.length > 1 ? chartBlock({ kind: 'bar', titleEn: 'Daily sales', titleBn: 'দৈনিক বিক্রি', labelsEn: dayKeys.map((d) => d.slice(8)), labelsBn: dayKeys.map((d) => f.digits(d.slice(8))), values: dayKeys.map((d) => days.get(d).toFixed()) }) : null,
        topList.length ? dataTable(tr('Best-selling products', 'সবচেয়ে বেশি বিক্রি'), [tr('Product', 'পণ্য'), tr('Qty', 'পরিমাণ'), tr('Sales', 'বিক্রি'), tr('Profit', 'লাভ')], topList.slice(0, 15).map(([n, t]) => [n, f.num(t.q, 3), money(t.s), money(t.p)])) : null,
        byCat.size ? dataTable(tr('Expenses by head', 'খাতভিত্তিক খরচ'), [tr('Head', 'খাত'), tr('Amount', 'টাকা')], [...byCat].map(([k, v]) => [k, money(v)])) : null,
        exportButtons(report));
    };
    body.append(out); draw();
  }

  function settingsView() {
    const p = { ...shop.profile() }; if (!p.name) p.name = (toolStateShop() || '');
    const area = (v, set, max) => { const t = h('textarea', { rows: 2, maxlength: max, oninput: (e) => set(e.target.value) }); t.value = v || ''; return t; };
    const logoBox = h('div', { class: 'actions' });
    const drawLogo = () => {
      clear(logoBox);
      if (p.logo) logoBox.append(h('img', { src: p.logo, alt: '', class: 'shop-logo-prev' }), h('button', { class: 'btn ghost small', onclick: () => { p.logo = ''; drawLogo(); } }, tr('Remove logo', 'লোগো সরান')));
      const fileIn = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', onchange: (e) => { const file = e.target.files?.[0]; if (file) shrinkImage(file, 320).then((url) => { p.logo = url; drawLogo(); }).catch(() => toast(tr('Could not read the picture', 'ছবিটি পড়া যায়নি'))); } });
      logoBox.append(h('label', { class: 'btn small' }, '🖼️ ', p.logo ? tr('Change logo', 'লোগো বদলান') : tr('Add logo', 'লোগো যোগ করুন'), fileIn));
    };
    drawLogo();
    let theme = p.theme || 'blue'; const themeBox = h('div');
    const drawTheme = () => { clear(themeBox); themeBox.append(pills(THEME_NAMES, theme, (k) => { theme = k; drawTheme(); })); };
    drawTheme();
    const save = () => {
      const t = (v) => (v || '').trim();
      shop.setProfile({ ...shop.profile(), name: t(p.name), address: t(p.address), phone: t(p.phone), email: t(p.email), tagline: t(p.tagline), footer: t(p.footer), termsTitle: t(p.termsTitle), terms: t(p.terms), logo: p.logo || '', theme });
      toast(tr('Saved', 'সেভ হয়েছে'));
    };
    const sample = () => { save(); const s = sampleSale(); printMemo(memoData(s), shop.profile().paper || 'A4'); };
    body.append(h('h3', {}, tr('Printed on every memo', 'প্রতিটি মেমোতে ছাপা হবে')),
      h('div', { class: 'grid2' }, field(tr('Shop / business name', 'দোকান / প্রতিষ্ঠানের নাম'), inp(p.name, (v) => { p.name = v; }, { maxlength: 80 })), field(tr('Address', 'ঠিকানা'), inp(p.address, (v) => { p.address = v; }, { maxlength: 160 })),
        field(tr('Mobile (more than one: separate with commas)', 'মোবাইল (একাধিক হলে কমা দিন)'), inp(p.phone, (v) => { p.phone = v; }, { type: 'tel', maxlength: 60 })), field(tr('Email', 'ইমেইল'), inp(p.email, (v) => { p.email = v; }, { type: 'email', maxlength: 80 })),
        field(tr('Tagline (e.g. Computer, Laptop & Networking Solution)', 'ট্যাগলাইন (যেমন: কম্পিউটার, ল্যাপটপ ও নেটওয়ার্কিং সলিউশন)'), inp(p.tagline, (v) => { p.tagline = v; }, { maxlength: 90 })),
        field(tr('Memo footer (e.g. Thank you, come again!)', 'মেমোর নিচের লেখা (যেমন: ধন্যবাদ, আবার আসবেন)'), inp(p.footer, (v) => { p.footer = v; }, { maxlength: 160 })),
        field(tr('Terms heading (e.g. WARRANTY)', 'শর্তের শিরোনাম (যেমন: ওয়ারেন্টি)'), inp(p.termsTitle, (v) => { p.termsTitle = v; }, { maxlength: 40 })),
        field(tr('Terms / warranty text', 'শর্ত / ওয়ারেন্টির লেখা'), area(p.terms, (v) => { p.terms = v; }, 400))),
      h('h3', {}, tr('Logo', 'লোগো')), logoBox,
      h('h3', {}, tr('Invoice colour', 'ইনভয়েসের রং')), themeBox,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: save }, tr('Save', 'সংরক্ষণ')), h('button', { class: 'btn', onclick: sample }, '🖨️ ', tr('Print a sample invoice', 'নমুনা ইনভয়েস প্রিন্ট'))),
      h('div', { class: 'note' }, tr('Everything is stored in this browser and included in the backup. Profit uses the average purchase price of each product. Customers are shared with the Customer Due Book; a memo’s unpaid amount is added there automatically. Deleting a memo or purchase puts the stock back.',
        'সব তথ্য এই ব্রাউজারে থাকে এবং ব্যাকআপে যুক্ত হয়। লাভ হিসাব হয় প্রতিটি পণ্যের গড় কেনা দাম ধরে। কাস্টমার তালিকা বাকির খাতার সাথে এক; মেমোর বাকি টাকা সেখানে নিজে থেকেই যোগ হয়। মেমো বা কেনা মুছলে স্টক আগের মতো ঠিক হয়।')));
  }
  function sampleSale() {
    const items = [[tr('Sample product', 'নমুনা পণ্য') + ' ১', '2', '300'], [tr('Sample product', 'নমুনা পণ্য') + ' ২', '1', '1200'], [tr('Service charge', 'সার্ভিস চার্জ'), '1', '500']]
      .map(([name, qty, price]) => ({ name, unit: '', qty, price, cost: '0' }));
    return { invoiceNo: nextMemoNo(), customerName: tr('Customer name', 'ক্রেতার নাম'), customerPhone: '01XXXXXXXXX', customerAddress: tr('Address', 'ঠিকানা'), date: today(), items, subtotal: '2300', discount: '0', total: '2300', paid: '2000', note: '' };
  }
  const toolStateShop = () => { try { return JSON.parse(localStorage.getItem('bdsc.state.baki_khata') || 'null')?.shop; } catch { return ''; } };

  root.appendChild(h('section', { class: 'card glass' }, tabsEl, body));
  render();
}
