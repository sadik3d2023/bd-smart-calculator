// Customer due book helpers (same rules as Khata.kt on Android).
import { D } from './core.js';

/** credit adds to what the customer owes; payment reduces it. Positive = customer owes you. */
export const khataBalance = (txns) => txns.reduce((a, t) => (t.type === 'credit' ? a.plus(t.amount) : a.minus(t.amount)), D(0));

/** Bangladeshi mobile number in WhatsApp's international form (8801XXXXXXXXX), or null. Accepts Bangla digits. */
export function waNumber(phone) {
  const n = String(phone || '').replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6)).replace(/\D/g, '');
  if (n.length === 11 && n.startsWith('01')) return '88' + n;
  if (n.length === 13 && n.startsWith('8801')) return n;
  if (n.length === 10 && n.startsWith('1')) return '880' + n;
  return null;
}

export function reminderText(name, amount, shop, bn) {
  shop = String(shop || '').trim() || (bn ? 'আমাদের দোকান' : 'our shop');
  return bn
    ? `আসসালামু আলাইকুম ${name}, ${shop}-এ আপনার বাকি ${amount}। সুবিধামতো সময়ে পরিশোধ করার অনুরোধ রইল। ধন্যবাদ।`
    : `Hello ${name}, your due at ${shop} is ${amount}. Please pay at your convenience. Thank you.`;
}
