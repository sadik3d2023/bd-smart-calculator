// Printable invoice page. The memo is handed over through localStorage by the shop screen, built here, and printed.
// A real page (not a hidden frame) so that iPhone/iPad Safari and home-screen apps can print or save it as PDF.
import { settings } from './store.js';
import { buildInvoice } from './ui/invoice.js';

const W = { A4: 820, A5: 580 };
let data = null;
try { data = JSON.parse(localStorage.getItem('bdsc.printMemo') || 'null'); } catch { data = null; }
const bn = (data?.lang || settings.lang) !== 'en';
const back = document.getElementById('pback');
const go = document.getElementById('pgo');
if (!bn) { back.textContent = '← Back'; go.textContent = '🖨️ Print / PDF'; document.documentElement.lang = 'en'; }
back.onclick = () => { if (history.length > 1) history.back(); else window.close(); setTimeout(() => { location.href = './'; }, 300); };
go.onclick = () => window.print();

if (!data?.m) {
  document.body.append(Object.assign(document.createElement('p'), { className: 'pnone', textContent: bn ? 'কোনো মেমো পাওয়া যায়নি। অ্যাপ থেকে আবার প্রিন্ট চাপুন।' : 'No memo found. Tap Print in the app again.' }));
} else {
  const paper = ['A4', 'A5', '80', '58'].includes(data.paper) ? data.paper : 'A5';
  document.getElementById('paper').href = `css/memo-${paper}.css`;
  if (W[paper]) document.getElementById('vp').content = `width=${W[paper]}`;
  document.title = (bn ? 'মেমো-' : 'Memo-') + data.m.no;
  const bar = document.querySelector('.pbar');
  buildInvoice(document, data.m, paper);
  document.body.prepend(bar);
  document.body.classList.add('pview');
  const imgs = [...document.images].map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; })));
  const sheets = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => (l.sheet ? null : new Promise((r) => { l.onload = r; l.onerror = r; })));
  Promise.all([...imgs, ...sheets]).then(() => document.fonts?.ready).then(() => setTimeout(() => { try { window.print(); } catch { /* the button stays */ } }, 400));
}
