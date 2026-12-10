// Report export: plain text, XLSX (hand-built OOXML zip), printable view (save as PDF), share.
import { h, download } from './ui/dom.js';

const pick = (lang, en, bn) => (lang === 'bn' ? bn : en);
const stamp = (ts, lang) => new Date(ts).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB');
export const safeName = (s) => String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '-').slice(0, 60) || 'report';

export function reportText(r, lang) {
  const L = (en, bn) => pick(lang, en, bn);
  const out = [L(r.title[0], r.title[1]), stamp(r.ts, lang), ''];
  if (r.inputs?.length) { out.push(L('Inputs', 'ইনপুট')); r.inputs.forEach((x) => out.push(`  ${L(x.en, x.bn)}: ${x.value}`)); out.push(''); }
  out.push(L('Result', 'ফলাফল')); r.rows.forEach((x) => out.push(`  ${L(x.en, x.bn)}: ${x.value}`));
  for (const t of r.tables || []) {
    out.push('', L(t.titleEn, t.titleBn)); out.push('  ' + L(t.headersEn, t.headersBn).join(' | '));
    t.rows.forEach((row) => out.push('  ' + row.join(' | ')));
  }
  if (r.steps?.length) { out.push('', L('Formula / steps', 'সূত্র / ধাপ')); r.steps.forEach((s) => out.push('  • ' + L(s.en, s.bn))); }
  if (r.notes?.length) { out.push(''); r.notes.forEach((n) => out.push('※ ' + L(n.en, n.bn))); }
  out.push('', L('Calculated with Bangladesh Smart Calculator', 'বাংলাদেশ স্মার্ট ক্যালকুলেটর দিয়ে হিসাব করা'));
  return out.join('\n');
}

// ── XLSX ──
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** Minimal ZIP writer (stored, no compression). files: [[name, Uint8Array]] */
export function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const [name, data] of files) {
    const nb = enc.encode(name), crc = crc32(data);
    const local = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)];
    parts.push(new Uint8Array(local), nb, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nb);
    offset += local.length + nb.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(offset), ...u16(0)]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export function reportXlsx(r, lang) {
  const L = (en, bn) => pick(lang, en, bn), rows = [];
  const add = (cells, style = 0) => rows.push({ cells, style });
  add([L(r.title[0], r.title[1])], 1); add([stamp(r.ts, lang)]); add([]);
  if (r.inputs?.length) { add([L('Inputs', 'ইনপুট')], 1); r.inputs.forEach((x) => add([L(x.en, x.bn), x.value])); add([]); }
  add([L('Result', 'ফলাফল'), L('Value', 'মান'), L('Number', 'সংখ্যা')], 1);
  r.rows.forEach((x) => add([L(x.en, x.bn), x.value, x.num != null ? { n: x.num } : '']));
  for (const t of r.tables || []) {
    add([]); add([L(t.titleEn, t.titleBn)], 1); add(L(t.headersEn, t.headersBn), 1);
    t.rows.forEach((row, k) => add(row.map((v, j) => { const n = t.numeric?.[k]?.[j]; return n != null && n !== '' && isFinite(Number(n)) ? { n } : v; })));
  }
  if (r.steps?.length) { add([]); add([L('Formula / steps', 'সূত্র / ধাপ')], 1); r.steps.forEach((s) => add([L(s.en, s.bn)])); }
  if (r.notes?.length) { add([]); r.notes.forEach((n) => add([L(n.en, n.bn)])); }
  const sheetRows = rows.map((row, i) => `<row r="${i + 1}">${row.cells.map((c, j) => {
    const ref = colName(j) + (i + 1), s = row.style ? ' s="1"' : '';
    if (c && typeof c === 'object') return `<c r="${ref}"${s}><v>${esc(c.n)}</v></c>`;
    return c === '' ? '' : `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files = {
    '[Content_Types].xml': `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${xml}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${xml}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="8" width="20" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  const enc = new TextEncoder();
  const blob = zip(Object.entries(files).map(([n, s]) => [n, enc.encode(s)]));
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ── Printable view (browser "Save as PDF") ──
export function printReport(r, lang) {
  const L = (en, bn) => pick(lang, en, bn);
  const frame = h('iframe', { class: 'print-frame', title: 'print' });
  document.body.appendChild(frame);
  const d = frame.contentDocument;
  d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>'); d.close();
  d.title = L(r.title[0], r.title[1]);
  const st = d.createElement('link'); st.rel = 'stylesheet'; st.href = new URL('css/print.css', location.href).href;
  d.head.appendChild(st);
  const mk = (tag, text, cls) => { const e = d.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const table = (head, body, hl = []) => { const t = mk('table'); if (head) { const tr = mk('tr'); head.forEach((x) => tr.appendChild(mk('th', x))); t.appendChild(tr); } body.forEach((row, i) => { const tr = mk('tr', null, hl[i] ? 'hl' : ''); row.forEach((x) => tr.appendChild(mk('td', x))); t.appendChild(tr); }); return t; };
  const b = d.body;
  b.appendChild(mk('h1', L(r.title[0], r.title[1]))); b.appendChild(mk('div', stamp(r.ts, lang), 'muted'));
  if (r.inputs?.length) { b.appendChild(mk('h2', L('Inputs', 'ইনপুট'))); b.appendChild(table(null, r.inputs.map((x) => [L(x.en, x.bn), x.value]))); }
  b.appendChild(mk('h2', L('Result', 'ফলাফল'))); b.appendChild(table(null, r.rows.map((x) => [L(x.en, x.bn), x.value]), r.rows.map((x) => x.hl)));
  for (const t of r.tables || []) { b.appendChild(mk('h2', L(t.titleEn, t.titleBn))); b.appendChild(table(L(t.headersEn, t.headersBn), t.rows)); }
  if (r.steps?.length) { b.appendChild(mk('h2', L('Formula / steps', 'সূত্র / ধাপ'))); r.steps.forEach((s) => b.appendChild(mk('div', '• ' + L(s.en, s.bn)))); }
  (r.notes || []).forEach((n) => b.appendChild(mk('div', L(n.en, n.bn), 'note')));
  b.appendChild(mk('p', L('Calculated with Bangladesh Smart Calculator', 'বাংলাদেশ স্মার্ট ক্যালকুলেটর দিয়ে হিসাব করা'), 'muted'));
  const go = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); };
  const ready = () => (d.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(go, 150));
  st.onload = ready; st.onerror = ready;
}

export async function shareReport(r, lang, fallbackToast) {
  const text = reportText(r, lang);
  if (navigator.share) { try { await navigator.share({ title: pick(lang, r.title[0], r.title[1]), text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); fallbackToast?.(); } catch { download(safeName(r.title[0]) + '.txt', text, 'text/plain;charset=utf-8'); }
}
export const downloadXlsx = (r, lang) => download(safeName(r.title[0]) + '.xlsx', reportXlsx(r, lang));
