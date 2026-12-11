// Optional AI answers through Google Gemini with the user's OWN free API key (Google AI Studio).
// Nothing is sent unless the user has added a key and agreed; the key stays in this browser and is never backed up.
import { settings, saveSettings } from './store.js';
import { TOOLS } from './tools/registry.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/';
export const aiReady = () => !!(settings.aiKey && settings.aiConsent && settings.aiModel);

/** Picks the newest general "flash" model the key can use (names change over time, so we ask the API). */
export function pickModel(models) {
  const ok = models.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /flash/.test(n) && !/(image|tts|audio|live|thinking|exp|preview|embedding|8b)/.test(n));
  const ver = (n) => { const v = n.match(/gemini-(\d+(?:\.\d+)?)/); return v ? Number(v[1]) : 0; };
  ok.sort((a, b) => ver(b) - ver(a) || (/lite/.test(a) - /lite/.test(b)) || a.length - b.length);
  return ok.find((n) => n.endsWith('flash-latest')) ?? ok[0] ?? null;
}

async function call(path, key, body) {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j?.error?.message || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}

/** Checks the key and stores it with the chosen model. Throws on a bad key or no usable model. */
export async function setupKey(key) {
  key = key.trim();
  if (!/^[A-Za-z0-9_\-]{20,80}$/.test(key)) throw new Error('FORMAT');
  const list = await call('models?pageSize=200', key);
  const model = pickModel(list.models || []);
  if (!model) throw new Error('NO_MODEL');
  saveSettings({ aiKey: key, aiModel: model });
  return model;
}

function systemPrompt(rates) {
  const tools = TOOLS.map((t) => `${t.title[1]} (${t.title[0]})`).join(', ');
  const r = rates ? Object.values(rates.items || {}).map((it) => `${it.source}, ${it.auto ? 'updated' : 'checked'} ${it.date}: ${JSON.stringify(it.extra || it.values)}`).join('\n') : 'none';
  return `You are the calculation assistant inside "Hisab One", a Bangladeshi calculator app.
Answer in the language of the question (Bangla or English). Be short and practical. Show the calculation step by step with the numbers.
Use Bangladeshi units and practice (taka, lakh/crore, bhori/ana/roti for gold, shotangsho/katha/bigha for land; note that katha and bigha vary by district).
Latest rates known to the app (use them, and say their date; say when something may have changed since):
${r}
For inheritance (Faraiz), tax, legal or religious questions give an estimate only and say it is not a ruling; suggest confirming with a qualified scholar, lawyer or tax adviser.
If one of the app's calculators fits, name it so the user can open it: ${tools}.
Never invent official rates or laws; if you do not know a current figure, say so and ask the user to enter it.`;
}

export async function askAI(question, rates) {
  if (!aiReady()) throw new Error('NOT_READY');
  const j = await call(`models/${encodeURIComponent(settings.aiModel)}:generateContent`, settings.aiKey, {
    systemInstruction: { parts: [{ text: systemPrompt(rates) }] },
    contents: [{ role: 'user', parts: [{ text: String(question).slice(0, 2000) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1200 },
  });
  const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('EMPTY');
  return text;
}
