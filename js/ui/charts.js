// Small SVG charts under results: donut (shares), bar (compare), line (trend). No libraries.
import { h } from './dom.js';
import { fmt, tr } from './ctx.js';

export const CHART_COLORS = ['#4F46E5', '#06B6D4', '#7C3AED', '#F59E0B', '#10B981', '#EC4899', '#64748B', '#0EA5E9'];
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const esc = (s) => String(s);

function items(ch) {
  const labels = tr(ch.labelsEn, ch.labelsBn);
  return ch.values.map((v, i) => ({ label: esc(labels[i] ?? ''), value: Number(v) || 0, raw: v }));
}

function donut(list) {
  const f = fmt();
  let shown = list.filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  if (shown.length > 7) shown = [...shown.slice(0, 6), { label: tr('Other', 'অন্যান্য'), value: shown.slice(6).reduce((a, b) => a + b.value, 0) }];
  const total = shown.reduce((a, b) => a + b.value, 0);
  if (!total) return null;
  const s = svg('svg', { viewBox: '0 0 120 120', class: 'donut', role: 'img' });
  const r = 48, c = 2 * Math.PI * r;
  s.appendChild(svg('circle', { cx: 60, cy: 60, r, fill: 'none', stroke: 'var(--track, #EEF2F7)', 'stroke-width': 18 }));
  let off = 0;
  shown.forEach((x, i) => {
    const len = (x.value / total) * c;
    s.appendChild(svg('circle', { cx: 60, cy: 60, r, fill: 'none', stroke: CHART_COLORS[i % CHART_COLORS.length], 'stroke-width': 18,
      'stroke-dasharray': `${Math.max(len - 1.5, 0.5)} ${c}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 60 60)' }));
    off += len;
  });
  const legend = h('ul', { class: 'legend' }, shown.map((x, i) => h('li', {}, h('i', { style: { background: CHART_COLORS[i % CHART_COLORS.length] } }), h('span', {}, x.label), h('b', {}, f.pct(x.value / total * 100, 1)))));
  return h('div', { class: 'chart-donut' }, s, legend);
}

function bars(list) {
  const f = fmt();
  const max = Math.max(...list.map((x) => x.value));
  if (!(max > 0)) return null;
  return h('div', { class: 'chart-bars' }, list.map((x, i) => h('div', { class: 'bar' },
    h('div', { class: 'bar-head' }, h('span', {}, x.label), h('b', {}, f.money(x.raw))),
    h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: (x.value / max * 100).toFixed(1) + '%', background: CHART_COLORS[i % CHART_COLORS.length] } })))));
}

function line(list) {
  if (list.length < 2) return null;
  const max = Math.max(...list.map((x) => x.value));
  if (!(max > 0)) return null;
  const W = 320, H = 120, n = list.length - 1;
  const pts = list.map((x, i) => [(W * i) / n, H - (x.value / max) * (H - 6)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'line', preserveAspectRatio: 'none', role: 'img' });
  const gid = 'lg' + Math.random().toString(36).slice(2, 8);
  const g = svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
  g.appendChild(svg('stop', { offset: '0%', 'stop-color': CHART_COLORS[0], 'stop-opacity': 0.28 }));
  g.appendChild(svg('stop', { offset: '100%', 'stop-color': CHART_COLORS[0], 'stop-opacity': 0.02 }));
  const defs = svg('defs'); defs.appendChild(g); s.appendChild(defs);
  for (let k = 0; k <= 3; k++) s.appendChild(svg('line', { x1: 0, x2: W, y1: (H * k) / 3, y2: (H * k) / 3, stroke: 'var(--grid, #E2E8F0)', 'stroke-width': 1 }));
  s.appendChild(svg('path', { d: d + ` L${W},${H} L0,${H} Z`, fill: `url(#${gid})` }));
  s.appendChild(svg('path', { d, fill: 'none', stroke: CHART_COLORS[0], 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  return h('div', { class: 'chart-line' }, s, h('div', { class: 'line-axis' }, h('span', {}, list[0].label), h('span', {}, list[n].label)));
}

export function chartBlock(ch) {
  const list = items(ch);
  const body = ch.kind === 'donut' ? donut(list) : ch.kind === 'bar' ? bars(list) : line(list);
  return body ? h('div', { class: 'chart' }, h('h3', {}, tr(ch.titleEn, ch.titleBn)), body) : null;
}
