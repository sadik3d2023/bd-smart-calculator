// All calculators and their categories (mirrors ToolRegistry.kt).
import { L } from './dsl.js';
import { mathLandTools } from './mathLand.js';
import { moneyTools } from './money.js';
import { businessConstructionTools } from './business.js';
import { lifeTools } from './life.js';

export const CATEGORIES = [
  { id: 'family', title: L('Personal & Family Finance', 'ব্যক্তিগত ও পারিবারিক অর্থ'), color: '#EC4899', icon: '👪' },
  { id: 'business', title: L('Business', 'ব্যবসা'), color: '#F97316', icon: '🏪' },
  { id: 'money', title: L('Taka & Banking', 'টাকা ও ব্যাংকিং'), color: '#EAB308', icon: '💰' },
  { id: 'math', title: L('Math', 'গণিত'), color: '#3B82F6', icon: '🧮' },
  { id: 'land', title: L('Land & Property', 'জমি ও সম্পত্তি'), color: '#16A34A', icon: '🌾' },
  { id: 'inheritance', title: L('Inheritance', 'উত্তরাধিকার'), color: '#0D9488', icon: '⚖️' },
  { id: 'construction', title: L('Construction', 'নির্মাণ'), color: '#B45309', icon: '🧱' },
  { id: 'date', title: L('Date & Time', 'তারিখ ও সময়'), color: '#8B5CF6', icon: '📅' },
  { id: 'units', title: L('Unit Converter', 'একক রূপান্তর'), color: '#06B6D4', icon: '📐' },
  { id: 'education', title: L('Education', 'শিক্ষা'), color: '#6366F1', icon: '🎓' },
  { id: 'utility', title: L('Electricity & Utility', 'বিদ্যুৎ ও ইউটিলিটি'), color: '#F59E0B', icon: '⚡' },
  { id: 'other', title: L('Other Tools', 'অন্যান্য টুল'), color: '#64748B', icon: '🧰' },
];
export const TOOLS = [...mathLandTools(), ...moneyTools(), ...businessConstructionTools(), ...lifeTools()];
export const TOOL_MAP = new Map(TOOLS.map((t) => [t.id, t]));
export const byCategory = (id) => TOOLS.filter((t) => t.cat === id);
export const category = (id) => CATEGORIES.find((c) => c.id === id);
export function searchTools(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  return TOOLS.filter((t) => [t.id, t.title[0], t.title[1], t.desc[0], t.desc[1], t.kw].join(' ').toLowerCase().includes(q));
}
