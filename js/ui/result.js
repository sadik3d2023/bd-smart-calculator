// Result card with copy / share / Excel / print actions.
import { h, toast } from './dom.js';
import { tr } from './ctx.js';
import { settings } from '../store.js';
import { reportText, shareReport, downloadXlsx, printReport, shareImage } from '../export.js';
import { chartBlock } from './charts.js';

export function exportButtons(report) {
  const lang = settings.lang;
  return h('div', { class: 'actions' },
    h('button', { class: 'btn ghost', onclick: async () => { try { await navigator.clipboard.writeText(reportText(report, lang)); toast(tr('Copied', 'কপি হয়েছে')); } catch { toast(tr('Copy failed', 'কপি করা যায়নি')); } } }, '📋 ', tr('Copy', 'কপি')),
    h('button', { class: 'btn ghost', onclick: () => shareReport(report, lang, () => toast(tr('Copied to share', 'শেয়ারের জন্য কপি হয়েছে'))) }, '📤 ', tr('Share', 'শেয়ার')),
    h('button', { class: 'btn ghost', onclick: () => shareImage(report, lang).catch(() => toast(tr('Could not create the image', 'ছবি তৈরি করা যায়নি'))) }, '🖼️ ', tr('Image', 'ছবি')),
    h('button', { class: 'btn ghost', onclick: () => downloadXlsx(report, lang) }, '📊 ', 'Excel'),
    h('button', { class: 'btn ghost', onclick: () => printReport(report, lang) }, '🖨️ ', tr('Print / PDF', 'প্রিন্ট / পিডিএফ')));
}

export function resultCard(report) {
  const L = (en, bn) => tr(en, bn);
  const card = h('section', { class: 'card glass result', 'aria-live': 'polite' }, h('h2', {}, L('Result', 'ফলাফল')));
  card.appendChild(h('dl', { class: 'rows' }, report.rows.map((r) => h('div', { class: 'row' + (r.hl ? ' hl' : '') }, h('dt', {}, L(r.en, r.bn)), h('dd', {}, r.value)))));
  for (const ch of report.charts || []) { const b = chartBlock(ch); if (b) card.appendChild(b); }
  for (const t of report.tables || []) card.appendChild(dataTable(L(t.titleEn, t.titleBn), L(t.headersEn, t.headersBn), t.rows));
  if (report.steps?.length) card.appendChild(h('details', { class: 'steps' }, h('summary', {}, L('Formula & steps', 'সূত্র ও ধাপ')), h('ol', {}, report.steps.map((s) => h('li', {}, L(s.en, s.bn))))));
  for (const n of report.notes || []) card.appendChild(h('p', { class: 'note' }, L(n.en, n.bn)));
  card.appendChild(exportButtons(report));
  return card;
}
export function dataTable(title, headers, rows) {
  return h('div', { class: 'table-wrap' }, title ? h('h3', {}, title) : null,
    h('table', {}, h('thead', {}, h('tr', {}, headers.map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))));
}
