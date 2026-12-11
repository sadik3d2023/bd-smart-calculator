// Shop calculations (same rules as ShopMath.kt on Android). Exact decimals.
import { D } from './core.js';

const r2 = (x) => x.toDecimalPlaces(2, 4 /* ROUND_HALF_UP */);
const max = (a, b) => (a.gt(b) ? a : b);
const min = (a, b) => (a.lt(b) ? a : b);

/** Memo totals. discount is taka, or percent of subtotal when pct. Payment above the total is change. */
export function bill(lines, discount, pct, paid) {
  const sub = r2(lines.reduce((a, l) => a.plus(D(l.qty).times(l.price)), D(0)));
  let disc = pct ? sub.times(discount).div(100) : D(discount);
  disc = r2(min(max(disc, D(0)), sub));
  const total = sub.minus(disc);
  const p = max(D(paid), D(0));
  const stored = min(p, total);
  return { subtotal: sub, discount: disc, total, paid: stored, due: total.minus(stored), change: max(p.minus(total), D(0)) };
}

/** Weighted-average cost after buying qty at price while holding stock at cost. */
export function averageCost(stock, cost, qty, price) {
  const s = max(D(stock), D(0)); const total = s.plus(qty);
  if (total.lte(0)) return D(price);
  return s.times(cost).plus(D(qty).times(price)).div(total).toDecimalPlaces(4, 4);
}

/** Profit for a period: sales − cost of goods sold − shop expenses. */
export function summary(sales, expenses, purchases) {
  const sum = (l, f) => l.reduce((a, x) => a.plus(f(x)), D(0));
  const total = sum(sales, (s) => D(s.total)), disc = sum(sales, (s) => D(s.discount || 0)), paid = sum(sales, (s) => D(s.paid));
  const cogs = r2(sum(sales, (s) => sum(s.items || [], (i) => D(i.qty).times(i.cost || 0))));
  const gross = total.minus(cogs), exp = sum(expenses, (e) => D(e.amount));
  return { count: sales.length, sales: total, discount: disc, cogs, gross, expenses: exp, net: gross.minus(exp), received: paid, dueGiven: total.minus(paid),
    purchases: sum(purchases, (p) => D(p.total)), purchasePaid: sum(purchases, (p) => D(p.paid)) };
}

/** What the shop owes a supplier: purchases + opening − payments. */
export const supplierBalance = (txns) => txns.reduce((a, t) => (t.type === 'payment' ? a.minus(t.amount) : a.plus(t.amount)), D(0));
export const isLow = (stock, low) => low !== '' && low != null && D(stock).lte(low);

/** Wallet balances from book entries (income/expense/loans/transfers). */
export function walletBalances(entries) {
  const m = new Map(); const add = (k, v) => { k = k || 'cash'; m.set(k, (m.get(k) || D(0)).plus(v)); };
  for (const e of entries) {
    if (['income', 'loan_taken', 'repay_in'].includes(e.type)) add(e.account, D(e.amount));
    else if (['expense', 'loan_given', 'repay_out'].includes(e.type)) add(e.account, D(e.amount).neg());
    else if (e.type === 'transfer') { add(e.account, D(e.amount).neg()); add(e.toAccount, D(e.amount)); }
  }
  return m;
}
