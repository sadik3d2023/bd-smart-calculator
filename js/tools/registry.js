// All calculators and their categories (mirrors ToolRegistry.kt).
import { L } from './dsl.js';
import { mathLandTools } from './mathLand.js';
import { moneyTools } from './money.js';
import { businessConstructionTools } from './business.js';
import { lifeTools } from './life.js';

export const CATEGORIES = [
  { id: 'family', title: L('Personal Accounts', 'ব্যক্তিগত হিসাব'), desc: L('Income-expense book, budget, loans', 'আয়-ব্যয়, বাজেট, ধার-দেনা'), color: '#8B5CF6', icon: '👛' },
  { id: 'business', title: L('Business', 'ব্যবসা'), desc: L('Sales, profit, stock, dues', 'বিক্রয়, লাভ, মজুদ, পাওনা'), color: '#0891B2', icon: '🏪' },
  { id: 'money', title: L('Banking & Taka', 'ব্যাংকিং ও টাকা'), desc: L('EMI, DPS, interest, VAT, tax', 'কিস্তি, ডিপিএস, সুদ, ভ্যাট, কর'), color: '#4F46E5', icon: '🏦' },
  { id: 'math', title: L('General Calculator', 'সাধারণ ক্যালকুলেটর'), desc: L('Basic, scientific, percent, fractions', 'সাধারণ, বৈজ্ঞানিক, শতকরা, ভগ্নাংশ'), color: '#3B82F6', icon: '🧮' },
  { id: 'land', title: L('Land & Property', 'জমি ও সম্পত্তি'), desc: L('Units, area, distribution', 'একক, ক্ষেত্রফল, বণ্টন'), color: '#059669', icon: '🌾' },
  { id: 'inheritance', title: L('Inheritance', 'উত্তরাধিকার'), desc: L('Faraiz and custom shares', 'ফারায়েজ ও নিজস্ব অংশ'), color: '#0D9488', icon: '⚖️' },
  { id: 'construction', title: L('Construction', 'নির্মাণ'), desc: L('Brick, cement, rod, tiles', 'ইট, সিমেন্ট, রড, টাইলস'), color: '#D97706', icon: '🧱' },
  { id: 'date', title: L('Date & Time', 'তারিখ ও সময়'), desc: L('Age, days, Bangla date', 'বয়স, দিন গণনা, বাংলা তারিখ'), color: '#DB2777', icon: '📅' },
  { id: 'units', title: L('Unit Converter', 'একক রূপান্তর'), desc: L('Length, weight, volume…', 'দৈর্ঘ্য, ওজন, আয়তন…'), color: '#0EA5E9', icon: '📐' },
  { id: 'education', title: L('Education', 'শিক্ষা'), desc: L('GPA, CGPA, marks', 'জিপিএ, সিজিপিএ, নম্বর'), color: '#6366F1', icon: '🎓' },
  { id: 'utility', title: L('Engineering & Utilities', 'বিদ্যুৎ ও ইউটিলিটি'), desc: L('Electricity bill, appliances, solar', 'বিদ্যুৎ বিল, যন্ত্র, সোলার'), color: '#EA580C', icon: '⚡' },
  { id: 'other', title: L('Other Tools', 'অন্যান্য টুল'), desc: L('BMI, fuel, travel, tip and more', 'বিএমআই, জ্বালানি, ভ্রমণ, টিপ ও আরও'), color: '#64748B', icon: '🧰' },
];
export const TOOLS = [...mathLandTools(), ...moneyTools(), ...businessConstructionTools(), ...lifeTools()];
export const TOOL_MAP = new Map(TOOLS.map((t) => [t.id, t]));
export const byCategory = (id) => TOOLS.filter((t) => t.cat === id);
export const category = (id) => CATEGORIES.find((c) => c.id === id);
export function searchTools(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  return TOOLS.filter((t) => [t.id, t.title[0], t.title[1], t.desc[0], t.desc[1], t.kw].join(' ').toLowerCase().includes(q));
}
