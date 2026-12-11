// Generic form renderer for declarative calculators.
import { h, clear, toast, vibrate } from './dom.js';
import { tr, trL, ctx } from './ctx.js';
import { settings, history, toolState, recent } from '../store.js';
import { Inputs, Output, InputError } from '../tools/dsl.js';
import { toISO, todayUTC } from '../engine/life.js';
import { resultCard } from './result.js';

const defOf = (f) => (f.type === 'date' ? (f.def === 'today' ? toISO(todayUTC()) : f.def) : f.def ?? '');
export function initialState(t, saved) {
  const values = {}, groups = {};
  for (const f of t.fields) {
    if (f.type === 'group') groups[f.key] = Array.from({ length: f.rows }, () => Object.fromEntries(f.sub.map((s) => [s.key, defOf(s)])));
    else values[f.key] = defOf(f);
  }
  if (saved) { Object.assign(values, saved.values || {}); for (const k of Object.keys(groups)) if (Array.isArray(saved.groups?.[k])) groups[k] = saved.groups[k]; }
  return { values, groups };
}
const visible = (f, values) => !f.when || f.when[1].includes(values[f.when[0]]);

function control(f, get, set, onEnter) {
  const id = 'f_' + Math.random().toString(36).slice(2, 9);
  const label = h('label', { for: id }, trL(f.label), f.optional ? h('span', { class: 'muted' }, ' ' + tr('(optional)', '(ঐচ্ছিক)')) : null);
  let input;
  if (f.type === 'choice') {
    input = h('select', { id, onchange: (e) => set(e.target.value, true) }, f.options.map(([v, l]) => h('option', { value: v }, trL(l))));
    input.value = get();
  } else if (f.type === 'switch') {
    input = h('input', { id, type: 'checkbox', role: 'switch', checked: get() === 'true', onchange: (e) => set(String(e.target.checked), true) });
    return h('div', { class: 'field switch' }, input, label);
  } else {
    const type = f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text';
    input = h('input', { id, type, value: get(), autocomplete: 'off', inputmode: f.type === 'number' ? 'decimal' : null, placeholder: f.hint ? trL(f.hint) : null,
      oninput: (e) => set(e.target.value, false), onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } } });
  }
  const unit = f.unit ? h('span', { class: 'unit' }, trL(f.unit)) : null;
  return h('div', { class: 'field' }, label, h('div', { class: 'input-wrap' }, input, unit));
}

export function inputSummary(t, state) {
  const out = [];
  const show = (f, v) => f.type === 'choice' ? trL(f.options.find((o) => o[0] === v)?.[1] ?? [v, v]) : f.type === 'switch' ? (v === 'true' ? tr('Yes', 'হ্যাঁ') : tr('No', 'না')) : String(v ?? '') + (f.unit && v !== '' ? ' ' + trL(f.unit) : '');
  for (const f of t.fields) {
    if (!visible(f, state.values)) continue;
    if (f.type === 'group') (state.groups[f.key] || []).forEach((row, k) => out.push({ en: `${f.rowLabel[0]} ${k + 1}`, bn: `${f.rowLabel[1]} ${k + 1}`, value: f.sub.map((s) => show(s, row[s.key])).filter((x) => x !== '').join(', ') }));
    else if (state.values[f.key] !== '' && state.values[f.key] != null) out.push({ en: f.label[0], bn: f.label[1], value: show(f, state.values[f.key]) });
  }
  return out;
}

export function compute(t, state) {
  const vis = t.fields.filter((f) => visible(f, state.values));
  const o = new Output();
  t.compute(ctx(), new Inputs(vis, state.values, state.groups), o);
  return { toolId: t.id, cat: t.cat, title: t.title, ts: Date.now(), inputs: inputSummary(t, state), rows: o.rows, tables: o.tables, steps: o.steps, notes: o.notes, charts: o.charts };
}

export function formTool(t, root, { fromHistory } = {}) {
  const state = fromHistory ? initialState(t, fromHistory.state) : initialState(t, toolState.get(t.id));
  const formEl = h('form', { class: 'card glass form', novalidate: true, onsubmit: (e) => { e.preventDefault(); run(); } });
  const resultEl = h('div', { class: 'result-slot' });
  const errEl = h('div', { class: 'error', role: 'alert' });
  function render() {
    clear(formEl);
    for (const f of t.fields) {
      if (!visible(f, state.values)) continue;
      if (f.type === 'group') formEl.appendChild(groupEditor(f));
      else formEl.appendChild(control(f, () => state.values[f.key] ?? '', (v, rerender) => { state.values[f.key] = v; if (rerender) render(); }, run));
    }
    formEl.appendChild(errEl);
    formEl.appendChild(h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'submit' }, '= ', tr('Calculate', 'হিসাব করুন')),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { Object.assign(state, initialState(t)); clear(resultEl); errEl.textContent = ''; render(); } }, tr('Reset', 'রিসেট'))));
  }
  function groupEditor(f) {
    const rows = state.groups[f.key];
    const box = h('fieldset', { class: 'group' }, h('legend', {}, trL(f.label)));
    rows.forEach((row, k) => {
      box.appendChild(h('div', { class: 'group-row' },
        h('div', { class: 'group-head' }, h('strong', {}, `${trL(f.rowLabel)} ${settings.lang === 'bn' ? ctx().fmt.digits(k + 1) : k + 1}`),
          rows.length > f.minRows ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': tr('Remove', 'মুছুন'), onclick: () => { rows.splice(k, 1); render(); } }, '✕') : null),
        h('div', { class: 'group-fields' }, f.sub.map((s) => control(s, () => row[s.key] ?? '', (v, rr) => { row[s.key] = v; if (rr) render(); }, run)))));
    });
    box.appendChild(h('button', { type: 'button', class: 'btn ghost small', onclick: () => { rows.push(Object.fromEntries(f.sub.map((s) => [s.key, defOf(s)]))); render(); } }, tr(`+ Add ${f.rowLabel[0].toLowerCase()}`, `+ ${f.rowLabel[1]} যোগ করুন`)));
    return box;
  }
  function run() {
    errEl.textContent = '';
    try {
      const report = compute(t, state);
      if (t.disclaimer) report.notes = report.notes.some((n) => n.en === t.disclaimer[0]) ? report.notes : [...report.notes, { en: t.disclaimer[0], bn: t.disclaimer[1] }];
      const snap = JSON.parse(JSON.stringify(state));
      toolState.set(t.id, snap); recent.push(t.id);
      history.add({ ...report, state: snap });
      clear(resultEl).appendChild(resultCard(report));
      vibrate(settings.haptics);
      if (matchMedia('(max-width: 899px)').matches) resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      if (e instanceof InputError) errEl.textContent = settings.lang === 'bn' ? e.bn : e.en;
      else { console.error(e); errEl.textContent = tr('Could not calculate. Please check the values.', 'হিসাব করা যায়নি। মানগুলো যাচাই করুন।'); }
    }
  }
  render();
  root.appendChild(h('div', { class: 'two-pane' }, formEl, resultEl));
  if (fromHistory) { clear(resultEl).appendChild(resultCard(fromHistory)); }
  else if (t.disclaimer) resultEl.appendChild(h('p', { class: 'note card glass' }, trL(t.disclaimer)));
}
