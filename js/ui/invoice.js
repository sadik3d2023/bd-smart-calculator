// Printed invoice / cash memo. A4 and A5 get the full coloured invoice design; 58/80 mm rolls get a plain receipt.
// Built with DOM calls only (the page CSP forbids inline <style>); colours come from css/memo.css and CSS variables.
import { tr } from './ctx.js';

/** Colour themes: [main, accent, light]. */
export const THEMES = {
  blue: ['#0b2e83', '#d7141f', '#e6effc'],
  green: ['#05603a', '#c2410c', '#e5f4ec'],
  maroon: ['#7a1022', '#b7791f', '#f8eaec'],
  purple: ['#4527a0', '#d81b60', '#eee9fb'],
  black: ['#111827', '#dc2626', '#eef0f3'],
};
export const THEME_NAMES = [['blue', 'Blue', 'নীল'], ['green', 'Green', 'সবুজ'], ['maroon', 'Maroon', 'মেরুন'], ['purple', 'Purple', 'বেগুনি'], ['black', 'Black', 'কালো']];

const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  pin: 'M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
  phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z',
  mail: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z',
};

/** First letters for the round logo when the shop has no logo picture. */
export function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const first = (w) => { try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(w)][0].segment; } catch { return w[0]; } };
  return /^[A-Za-z0-9]/.test(words[0]) ? words.slice(0, 2).map(first).join('').toUpperCase() : first(words[0]);
}

export function buildInvoice(d, m, paper) {
  const mk = (tag, text, cls) => { const e = d.createElement(tag); if (text != null && text !== '') e.textContent = text; if (cls) e.className = cls; return e; };
  const icon = (name) => { const s = d.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); const p = d.createElementNS(SVG, 'path'); p.setAttribute('d', ICONS[name]); s.append(p); return s; };
  const [c1, c2, c3] = THEMES[m.theme] || THEMES.blue;
  const root = d.documentElement; root.style.setProperty('--p', c1); root.style.setProperty('--a', c2); root.style.setProperty('--l', c3);
  const roll = paper === '80' || paper === '58';
  d.body.className = roll ? 'roll' : 'sheet p' + paper;
  return roll ? receipt(d, m, mk, icon) : sheet(d, m, paper, mk, icon);
}

function logoEl(m, mk, cls) {
  const box = mk('div', null, cls);
  if (m.logo) { const img = mk('img'); img.src = m.logo; img.alt = ''; box.append(img); } else box.append(mk('span', initials(m.shop)));
  return box;
}

function sheet(d, m, paper, mk, icon) {
  const inv = mk('div', null, 'inv');
  // Header: badge panel, round logo, two-colour name, contacts, tagline banner.
  const hd = mk('header', null, 'hd');
  const badge = mk('div', null, 'badge'); badge.append(mk('span', m.title));
  const words = m.shop.trim().split(/\s+/);
  const nm = mk('div', null, 'nm'); nm.append(mk('span', words[0], 'n1')); if (words.length > 1) nm.append(' ', mk('span', words.slice(1).join(' '), 'n2'));
  const brand = mk('div', null, 'brand'); brand.append(nm);
  if (m.address) { const l = mk('div', null, 'ln'); l.append(icon('pin'), mk('span', m.address)); brand.append(l); }
  if (m.phones || m.email) {
    const l = mk('div', null, 'ln');
    if (m.phones) { const s = mk('span', null, 'it'); s.append(icon('phone'), mk('span', m.phones)); l.append(s); }
    if (m.email) { const s = mk('span', null, 'it'); s.append(icon('mail'), mk('span', m.email)); l.append(s); }
    brand.append(l);
  }
  const top = mk('div', null, 'top'); top.append(logoEl(m, mk, 'logo'), brand);
  const right = mk('div', null, 'hr'); right.append(top);
  if (m.tagline) { const t = mk('div', null, 'tag'); t.append(mk('span', m.tagline)); right.append(t); }
  hd.append(badge, right); inv.append(hd);

  // Bill to + memo number/date
  const party = mk('section', null, 'party');
  const left = mk('div', null, 'pl'); const rgt = mk('div', null, 'pr');
  const line = (box, k, v) => { const r = mk('div', null, 'pf'); r.append(mk('b', k + ':'), mk('span', v || '', 'dv')); box.append(r); };
  line(left, tr('Name', 'নাম'), m.customer); line(left, tr('Address', 'ঠিকানা'), m.caddress); line(left, tr('Phone', 'মোবাইল'), m.cphone);
  line(rgt, tr('Bill No', 'বিল নং'), m.no); line(rgt, tr('Date', 'তারিখ'), m.date);
  party.append(left, rgt); inv.append(party);

  // Items table with filler rows and a faint watermark behind it.
  const tw = mk('div', null, 'tw');
  const wm = mk('div', null, 'wm');
  if (m.logo) { const img = mk('img'); img.src = m.logo; img.alt = ''; wm.append(img); } else wm.append(mk('span', initials(m.shop), 'wi'));
  wm.append(mk('div', m.shop, 'wn'));
  const tb = mk('table', null, 'items');
  const cls = ['sl', 'ds', 'n', 'q', 'n'];
  const head = mk('tr'); m.headers.forEach((x, i) => head.append(mk('th', x, cls[i]))); const th = mk('thead'); th.append(head); tb.append(th);
  const body = mk('tbody');
  m.rows.forEach((r) => { const tr2 = mk('tr'); r.forEach((x, i) => tr2.append(mk('td', x, cls[i]))); body.append(tr2); });
  const minRows = paper === 'A4' ? 13 : 11;
  for (let k = m.rows.length; k < minRows; k++) { const tr2 = mk('tr', null, 'fill'); cls.forEach((c) => tr2.append(mk('td', ' ', c))); body.append(tr2); }
  tb.append(body);
  const ft = mk('tfoot'); const tr3 = mk('tr');
  const blank = mk('td', null, 'blank'); blank.colSpan = 2;
  const lab = mk('td', tr('Total Amount', 'মোট টাকা'), 'tl'); lab.colSpan = 2;
  tr3.append(blank, lab, mk('td', m.sum.subtotal, 'tv')); ft.append(tr3); tb.append(ft);
  tw.append(wm, tb); inv.append(tw);

  // Amount in words + summary box
  const bot = mk('section', null, 'bot');
  const wb = mk('div', null, 'words'); wb.append(mk('div', tr('Amount in Words', 'কথায়'), 'lab'), mk('p', m.inWords));
  const sm = mk('table', null, 'sum');
  const srow = (k, v, hl) => { const r = mk('tr', null, hl ? 'hl' : ''); r.append(mk('td', k + ':', 'k'), mk('td', v || '—', 'v')); sm.append(r); };
  if (m.sum.discount) srow(tr('Discount', 'ছাড়'), '− ' + m.sum.discount);
  if (m.sum.prev) srow(tr('Previous Due', 'আগের বাকি'), m.sum.prev);
  srow(tr('Grand Total', 'সর্বমোট'), m.sum.grand, !m.sum.due);
  srow(tr('Paid', 'জমা'), m.sum.paid);
  if (m.sum.due) srow(tr('Due', 'বাকি'), m.sum.due, true);
  bot.append(wb, sm); inv.append(bot);
  if (m.note) inv.append(mk('div', m.note, 'note'));

  const sig = mk('div', null, 'sig'); sig.append(mk('span', tr("Customer's Signature", 'ক্রেতার স্বাক্ষর')), mk('span', tr('Authorised Signature', 'অনুমোদিত স্বাক্ষর'))); inv.append(sig);

  const foot = mk('footer', null, 'ft');
  if (m.terms) { const t = mk('div', null, 'terms'); const th2 = mk('div', null, 'th'); th2.append(mk('span', m.termsTitle)); t.append(th2, mk('p', m.terms)); foot.append(t); }
  foot.append(mk('div', m.footer, 'thanks'), mk('div', tr('Made with Hisab One', 'হিসাব ওয়ান অ্যাপে তৈরি'), 'made'), mk('div', null, 'wave'));
  inv.append(foot);
  d.body.append(inv);
  return inv;
}

function receipt(d, m, mk, icon) {
  const b = d.body;
  b.append(logoEl(m, mk, 'rlogo'), mk('h1', m.shop, 'c'));
  if (m.tagline) b.append(mk('div', m.tagline, 'c rtag'));
  if (m.address) b.append(mk('div', m.address, 'c m'));
  const contact = [m.phones, m.email].filter(Boolean).join(' · '); if (contact) b.append(mk('div', contact, 'c m'));
  b.append(mk('div', m.title, 'c rt'));
  const r1 = mk('div', null, 'row'); r1.append(mk('span', tr('Bill No', 'বিল নং') + ': ' + m.no), mk('span', m.date)); b.append(r1);
  b.append(mk('div', tr('Customer', 'ক্রেতা') + ': ' + m.customer)); if (m.cinfo) b.append(mk('div', m.cinfo, 'm'));
  const tb = mk('table', null, 'items'); const hr = mk('tr');
  const heads = [tr('Item', 'পণ্য'), m.headers[3], m.headers[4]];
  heads.forEach((x, i) => hr.append(mk('th', x, i ? 'n' : ''))); tb.append(hr);
  m.rows.forEach((r) => { const tr2 = mk('tr'); tr2.append(mk('td', r[1]), mk('td', r[3] + ' × ' + r[2], 'n'), mk('td', r[4], 'n')); tb.append(tr2); });
  b.append(tb);
  const tt = mk('table', null, 'tot'); m.totals.forEach(([k, v, bold]) => { const r = mk('tr', null, bold ? 'b' : ''); r.append(mk('td', k), mk('td', v)); tt.append(r); }); b.append(tt);
  b.append(mk('div', m.words, 'm')); if (m.note) b.append(mk('div', m.note, 'm'));
  if (m.terms) b.append(mk('div', m.termsTitle, 'c rterms-t'), mk('div', m.terms, 'c rterms'));
  b.append(mk('div', m.footer, 'c t'), mk('div', tr('Made with Hisab One', 'হিসাব ওয়ান অ্যাপে তৈরি'), 'c m'));
  return b;
}
