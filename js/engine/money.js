// Money, banking and business maths (port of FinanceEngine.kt and BusinessEngine.kt). All exact decimals.
import { D, Decimal } from './core.js';

const money = (x) => D(x).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
const p4 = (x) => D(x).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
const pct = (p) => D(p).div(100);
const sum = (xs) => xs.reduce((a, b) => a.plus(b), D(0));

/** EMI = P·r·(1+r)^n / ((1+r)^n − 1), r = monthly rate. */
export function loan(principal, annualRate, months) {
  principal = D(principal); annualRate = D(annualRate);
  if (principal.lte(0)) throw new Error('Loan amount must be greater than zero');
  if (!(months >= 1 && months <= 1200)) throw new Error('Tenure must be between 1 and 1200 months');
  if (annualRate.isNeg()) throw new Error('Interest rate cannot be negative');
  const r = annualRate.div(1200);
  let emi;
  if (r.isZero()) emi = principal.div(months);
  else { const f = r.plus(1).pow(months); emi = principal.times(r).times(f).div(f.minus(1)); }
  const rows = []; let bal = principal;
  for (let m = 1; m <= months; m++) {
    const interest = bal.times(r); let pr = emi.minus(interest);
    if (m === months) pr = bal;
    bal = bal.minus(pr);
    rows.push({ month: m, payment: money(pr.plus(interest)), principal: money(pr), interest: money(interest), balance: money(Decimal.max(bal, 0)) });
  }
  const total = emi.times(months);
  return { emi: money(emi), totalPayment: money(total), totalInterest: money(total.minus(principal)), schedule: rows };
}
export function simpleInterest(p, rate, years) {
  [p, rate, years] = [D(p), D(rate), D(years)];
  if (p.isNeg() || rate.isNeg() || years.isNeg()) throw new Error('Values cannot be negative');
  const i = p.times(pct(rate)).times(years);
  return [money(i), money(p.plus(i))];
}
export function compoundInterest(p, rate, years, n) {
  [p, rate, years] = [D(p), D(rate), D(years)];
  if (!(n > 0)) throw new Error('Compounding frequency must be positive');
  if (p.isNeg() || rate.isNeg() || years.isNeg()) throw new Error('Values cannot be negative');
  const base = pct(rate).div(n).plus(1), periods = years.times(n);
  const amount = periods.isInteger() ? p.times(base.pow(periods.toNumber())) : p.times(D(Math.pow(base.toNumber(), periods.toNumber())));
  return [money(amount.minus(p)), money(amount)];
}
export function recurringDeposit(monthly, annualRate, months) {
  monthly = D(monthly);
  if (monthly.isNeg() || !(months > 0)) throw new Error('Invalid deposit');
  const r = D(annualRate).div(1200), deposited = monthly.times(months);
  const fv = r.isZero() ? deposited : monthly.times(r.plus(1).pow(months).minus(1)).div(r).times(r.plus(1));
  return [money(deposited), money(fv)];
}
export function savingsTarget(target, current, annualRate, months) {
  if (!(months > 0)) throw new Error('Months must be positive');
  const r = D(annualRate).div(1200);
  const need = D(target).minus(D(current).times(r.plus(1).pow(months)));
  if (need.lte(0)) return money(0);
  if (r.isZero()) return money(need.div(months));
  const factor = r.plus(1).pow(months).minus(1).div(r).times(r.plus(1));
  return money(need.div(factor));
}
export function vat(amount, rate, inclusive) {
  amount = D(amount);
  if (D(rate).isNeg()) throw new Error('Rate cannot be negative');
  if (inclusive) { const net = amount.div(pct(rate).plus(1)); return { net: money(net), vat: money(amount.minus(net)), gross: money(amount) }; }
  const v = amount.times(pct(rate));
  return { net: money(amount), vat: money(v), gross: money(amount.plus(v)) };
}
export function discount(price, percent) {
  if (D(percent).isNeg() || D(percent).gt(100)) throw new Error('Discount must be between 0 and 100%');
  const d = D(price).times(pct(percent));
  return [money(d), money(D(price).minus(d))];
}
export function profitLoss(cost, selling) {
  const diff = D(selling).minus(cost);
  return [money(diff), D(cost).isZero() ? null : p4(diff.div(cost).times(100))];
}
export const commission = (sales, rate) => money(D(sales).times(pct(rate)));

/** Reference slabs, FY 2026-27 budget as reported June 2026 (verify with NBR every Finance Act). */
export const DEFAULT_TAX_SLABS = [[375000, 0], [300000, 10], [400000, 15], [500000, 20], [2000000, 25], [null, 30]];
export const TAX_FREE_WOMEN_SENIOR = 425000;
export function slabTax(income, slabs) {
  income = D(income);
  if (income.isNeg()) throw new Error('Income cannot be negative');
  let rem = income, total = D(0); const parts = [];
  for (const [upTo, rate] of slabs) {
    if (rem.lte(0)) break;
    const portion = upTo == null ? rem : Decimal.min(rem, upTo);
    const tax = portion.times(pct(rate));
    parts.push({ upTo, rate, taxable: money(portion), tax: money(tax) });
    total = total.plus(tax); rem = rem.minus(portion);
  }
  return [money(total), parts];
}
export const DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
export function breakIntoNotes(amount) {
  let rem = BigInt(amount); if (rem < 0n) throw new Error('Amount cannot be negative');
  const out = [];
  for (const d of DENOMINATIONS) { const c = rem / BigInt(d); if (c > 0n) { out.push([d, c]); rem -= c * BigInt(d); } }
  return out;
}
export function budget(incomes, expenses) {
  const i = sum(incomes), e = sum(expenses), b = i.minus(e);
  return { income: money(i), expenses: money(e), balance: money(b), savingsRate: i.isZero() ? null : b.div(i).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) };
}
export function splitExpenses(paid) { // [[name, Decimal]]
  if (!paid.length) throw new Error('Add at least one person');
  const total = sum(paid.map((p) => p[1])), each = total.div(paid.length);
  const debt = paid.map(([n, v]) => [n, each.minus(v)]).filter((x) => x[1].gt(0)).sort((a, b) => b[1].cmp(a[1]));
  const cred = paid.map(([n, v]) => [n, D(v).minus(each)]).filter((x) => x[1].gt(0)).sort((a, b) => b[1].cmp(a[1]));
  const out = []; let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const amt = Decimal.min(debt[i][1], cred[j][1]);
    if (money(amt).gt(0)) out.push([debt[i][0], cred[j][0], money(amt)]);
    debt[i][1] = debt[i][1].minus(amt); cred[j][1] = cred[j][1].minus(amt);
    if (debt[i][1].isZero()) i++;
    if (cred[j][1].isZero()) j++;
  }
  return { total: money(total), each: money(each), transfers: out };
}

// ── Business ──
export function profit(revenue, cogs, expenses) {
  [revenue, cogs, expenses] = [D(revenue), D(cogs), D(expenses)];
  const gp = revenue.minus(cogs), np = gp.minus(expenses);
  return { revenue: money(revenue), cogs: money(cogs), grossProfit: money(gp), expenses: money(expenses), netProfit: money(np),
    grossMargin: revenue.isZero() ? null : p4(gp.div(revenue).times(100)), netMargin: revenue.isZero() ? null : p4(np.div(revenue).times(100)) };
}
export function marginPercent(cost, price) { if (D(price).isZero()) throw new Error('Selling price cannot be zero'); return p4(D(price).minus(cost).div(price).times(100)); }
export function markupPercent(cost, price) { if (D(cost).isZero()) throw new Error('Cost cannot be zero'); return p4(D(price).minus(cost).div(cost).times(100)); }
export const priceFromMarkup = (cost, m) => money(D(cost).times(pct(m).plus(1)));
export function priceFromMargin(cost, m) { if (D(m).gte(100)) throw new Error('Margin must be below 100%'); return money(D(cost).div(D(1).minus(pct(m)))); }
export function wholesaleRetail(cost, wm, rm) { const w = priceFromMarkup(cost, wm); return [w, priceFromMarkup(w, rm)]; }
export function breakEven(fixed, price, variable) {
  const c = D(price).minus(variable);
  if (c.lte(0)) throw new Error('Price must be higher than variable cost per unit');
  const units = D(fixed).div(c).toDecimalPlaces(0, Decimal.ROUND_CEIL);
  return { units, revenue: money(units.times(price)), contribution: money(c) };
}
export function partnership(profitAmt, partners) { // [{name, capital, months}]
  if (!partners.length) throw new Error('Add at least one partner');
  const w = partners.map((p) => D(p.capital).times(p.months)); const total = sum(w);
  if (total.lte(0)) throw new Error('Total capital must be greater than zero');
  return partners.map((p, i) => [p.name, money(D(profitAmt).times(w[i]).div(total))]);
}
export function inventoryValue(lots, sold, method) { // lots: [{qty, unitCost}]
  sold = D(sold);
  const totalQty = sum(lots.map((l) => D(l.qty)));
  if (sold.gt(totalQty)) throw new Error('Sold quantity exceeds stock');
  const closing = totalQty.minus(sold);
  if (method === 'avg') {
    const totalCost = sum(lots.map((l) => D(l.qty).times(l.unitCost)));
    const avg = totalQty.isZero() ? D(0) : totalCost.div(totalQty);
    return [closing, money(closing.times(avg))];
  }
  let toSell = sold, value = D(0);
  for (const l of lots) { const used = Decimal.min(l.qty, toSell); toSell = toSell.minus(used); value = value.plus(D(l.qty).minus(used).times(l.unitCost)); }
  return [closing, money(value)];
}
export function salesSummary(days) {
  if (!days.length) throw new Error("Enter at least one day's sales");
  const total = sum(days), avg = total.div(days.length);
  return [money(total), money(avg), money(avg.times(30))];
}

// ---------- Zakat ----------
export const GRAMS_PER_BHORI = D('11.664'), NISAB_GOLD_GRAMS = D('87.48'), NISAB_SILVER_GRAMS = D('612.36');
export function zakat(assets, liabilities, nisabGrams, pricePerGram) {
  if (D(assets).isNeg() || D(liabilities).isNeg()) throw new Error('Amounts cannot be negative');
  if (!D(pricePerGram).gt(0)) throw new Error('Metal price must be greater than zero');
  const net = Decimal.max(D(assets).minus(liabilities), 0);
  const nisab = D(nisabGrams).times(pricePerGram);
  const due = net.gt(0) && net.gte(nisab);
  return { assets: money(assets), liabilities: money(liabilities), net: money(net), nisab: money(nisab), due, zakat: money(due ? net.times('0.025') : 0) };
}
// ---------- Mobile financial services ----------
export function mfsCashOut(amount, perThousand) {
  if (D(amount).isNeg() || D(perThousand).isNeg()) throw new Error('Amounts cannot be negative');
  const c = D(amount).times(perThousand).div(1000);
  return { amount: money(amount), charge: money(c), total: money(D(amount).plus(c)) };
}
export function mfsMaxCashOut(balance, perThousand) {
  if (D(balance).isNeg() || D(perThousand).isNeg()) throw new Error('Amounts cannot be negative');
  const amt = D(balance).div(D(perThousand).div(1000).plus(1)).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  return { amount: amt, charge: money(D(balance).minus(amt)), total: money(balance) };
}
// ---------- Savings certificate: simple profit, source tax deducted from each payment ----------
export function savingsCertificate(principal, rate, years, perYear, taxRate) {
  if (!D(principal).gt(0)) throw new Error('Amount must be greater than zero');
  if (years < 1 || years > 30) throw new Error('Years must be between 1 and 30');
  if (D(rate).isNeg() || D(taxRate).isNeg() || D(taxRate).gt(100)) throw new Error('Invalid rate');
  const gross = D(principal).times(pct(rate)).times(years), tax = gross.times(pct(taxRate)), net = gross.minus(tax);
  const n = perYear <= 0 ? 1 : perYear * years;
  return { grossProfit: money(gross), tax: money(tax), netProfit: money(net), payments: n, perPaymentGross: money(gross.div(n)), perPaymentNet: money(net.div(n)), maturity: money(D(principal).plus(net)) };
}
// ---------- Gold (traditional Bangladeshi weights): 1 bhori = 16 ana = 96 roti = 960 point = 11.664 g ----------
export function goldBhori(bhori, ana, roti, point) {
  if ([bhori, ana, roti, point].some((x) => D(x).isNeg())) throw new Error('Weight cannot be negative');
  return D(bhori).plus(D(ana).div(16)).plus(D(roti).div(96)).plus(D(point).div(960));
}
/** Buying: metal + making (% of metal) + VAT (% of metal + making). Selling old gold: metal − shop deduction (%). */
export function gold(weightBhori, pricePerBhori, makingPct, vatPct, selling, deductionPct) {
  if (!D(weightBhori).gt(0)) throw new Error('Weight must be greater than zero');
  if (!D(pricePerBhori).gt(0)) throw new Error('Price must be greater than zero');
  if ([makingPct, vatPct, deductionPct].some((x) => D(x).isNeg() || D(x).gt(100))) throw new Error('Percent must be between 0 and 100');
  const metal = D(weightBhori).times(pricePerBhori), grams = D(weightBhori).times(GRAMS_PER_BHORI).toDecimalPlaces(3, Decimal.ROUND_HALF_UP), w = p4(weightBhori);
  if (selling) { const d = metal.times(pct(deductionPct)); return { weightBhori: w, grams, metal: money(metal), making: money(0), vat: money(0), deduction: money(d), total: money(metal.minus(d)) }; }
  const making = metal.times(pct(makingPct)), vat = metal.plus(making).times(pct(vatPct));
  return { weightBhori: w, grams, metal: money(metal), making: money(making), vat: money(vat), deduction: money(0), total: money(metal.plus(making).plus(vat)) };
}
// ---------- Land registration cost: each part a % of deed value; source-tax minimum applies when higher ----------
export function landRegistration(deedValue, regPct, stampPct, localPct, sourcePct, sourceTaxMinimum, fixedFees) {
  if (!D(deedValue).gt(0)) throw new Error('Deed value must be greater than zero');
  if ([regPct, stampPct, localPct, sourcePct].some((x) => D(x).isNeg() || D(x).gt(100))) throw new Error('Percent must be between 0 and 100');
  if (D(sourceTaxMinimum).isNeg() || D(fixedFees).isNeg()) throw new Error('Amounts cannot be negative');
  const v = D(deedValue), r = v.times(pct(regPct)), st = v.times(pct(stampPct)), l = v.times(pct(localPct)), src = Decimal.max(v.times(pct(sourcePct)), sourceTaxMinimum);
  return { registrationFee: money(r), stampDuty: money(st), localTax: money(l), sourceTax: money(src), fixed: money(fixedFees), total: money(r.plus(st).plus(l).plus(src).plus(fixedFees)) };
}
export { money, sum };
