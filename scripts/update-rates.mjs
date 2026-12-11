// Builds rates/rates.json: gold prices from a daily BAJUS page plus the hand-checked values in rates/manual.json.
// If a source cannot be read or looks wrong, the previous value is kept with its original date (never shown as new).
import fs from 'node:fs';

const OUT = 'rates/rates.json';
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { items: {} };
const manual = JSON.parse(fs.readFileSync('rates/manual.json', 'utf8'));
const bnDigits = (s) => s.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6));
const num = (s) => Number(bnDigits(s).replace(/,/g, ''));
const MONTHS = { 'জানুয়ারি': 1, 'জানুয়ারী': 1, 'ফেব্রুয়ারি': 2, 'ফেব্রুয়ারী': 2, 'মার্চ': 3, 'এপ্রিল': 4, 'মে': 5, 'জুন': 6, 'জুলাই': 7, 'আগস্ট': 8, 'সেপ্টেম্বর': 9, 'অক্টোবর': 10, 'নভেম্বর': 11, 'ডিসেম্বর': 12 };

export function parseGold(html) {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const m = text.match(/([০-৯0-9]{1,2}) (\S+) ([০-৯0-9]{4}) তারিখে বাজুস নির্ধারিত ১ ভরি সোনার দাম: ২২ ক্যারেট ([০-৯0-9,]+) টাকা, ২১ ক্যারেট ([০-৯0-9,]+) টাকা, ১৮ ক্যারেট ([০-৯0-9,]+) টাকা এবং সনাতন[^০-৯0-9]{0,30}([০-৯0-9,]+) টাকা/);
  if (!m) return null;
  const month = MONTHS[m[2]]; if (!month) return null;
  const date = `${num(m[3])}-${String(month).padStart(2, '0')}-${String(num(m[1])).padStart(2, '0')}`;
  const k22 = num(m[4]), k21 = num(m[5]), k18 = num(m[6]), trad = num(m[7]);
  const ok = k22 > 50000 && k22 < 2000000 && k21 < k22 && k18 < k21 && trad < k18;
  if (!ok) return null;
  const s = text.match(/রুপা[^।]{0,120}?২২ ক্যারেট[^০-৯0-9]{0,20}([০-৯0-9,]+) টাকা/);
  const silver22 = s ? num(s[1]) : null;
  return { date, k22, k21, k18, trad, silver22: silver22 && silver22 > 500 && silver22 < 50000 ? silver22 : null };
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (HisabOne rate updater; +https://github.com/sadik3d2023/bd-smart-calculator)' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

async function main() {
  const items = {};
  // Gold (automatic)
  let gold = prev.items?.gold ?? null;
  try {
    const g = parseGold(await fetchText('https://goldpricebd.bd/'));
    if (!g) throw new Error('gold: page format not recognised');
    const old = prev.items?.gold?.extra?.k22;
    if (old && Math.abs(g.k22 - old) / old > 0.25) throw new Error(`gold: change from ${old} to ${g.k22} is over 25%, kept old value`);
    if (prev.items?.gold?.date && g.date < prev.items.gold.date) throw new Error('gold: page date is older than saved date');
    const values = { gold_price: { price: String(g.k22) }, zakat: { gp: String(g.k22) } };
    if (g.silver22) values.zakat.sp = String(g.silver22);
    gold = { auto: true, date: g.date, values, extra: { k22: g.k22, k21: g.k21, k18: g.k18, trad: g.trad, silver22: g.silver22 },
      source: 'BAJUS price per bhori, read from goldpricebd.bd', source_bn: 'বাজুস নির্ধারিত প্রতি ভরির দাম, goldpricebd.bd থেকে নেওয়া' };
  } catch (e) { console.warn('WARN', e.message); }
  if (gold) items.gold = gold;
  // Hand-checked values
  for (const [k, v] of Object.entries(manual.items)) items[k] = { auto: false, date: v.checked, values: Object.fromEntries([].concat(v.tool).map((t) => [t, v.values])), extra: v.extra ?? null, source: v.source, source_bn: v.source_bn ?? v.source };

  const out = { version: 1, items };
  const before = JSON.stringify(prev.items ?? {}), after = JSON.stringify(items);
  if (before === after) { console.log('No change'); return; }
  out.generated = new Date().toISOString();
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log('Updated', Object.keys(items).join(', '), gold ? `gold ${gold.date} 22K ${gold.extra.k22}` : 'no gold');
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
