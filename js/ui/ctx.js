import { settings } from '../store.js';
import { makeCtx, makeFmt } from '../tools/dsl.js';
export const tr = (en, bn) => (settings.lang === 'bn' ? bn : en);
export const trL = (l) => (settings.lang === 'bn' ? l[1] : l[0]);
export const ctx = () => makeCtx(settings);
export const fmt = () => makeFmt(settings);
