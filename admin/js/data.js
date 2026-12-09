/* Live database access for the admin views. */
import { db, D } from './firebase.js';
import { SERVER_TIME } from './firebase.js';

export const list = v => !v ? [] : Array.isArray(v) ? v.filter(x => x != null) : Object.values(v);

/* Subscribe to several paths (strings or refs/queries) at once. cb({name: value, ...}) runs once all have loaded and on every change. */
export function live(sources, cb, onError) {
  const keys = Object.keys(sources), vals = {}, got = new Set(), subs = [];
  keys.forEach(k => {
    const ref = typeof sources[k] === 'string' ? db.ref(sources[k]) : sources[k];
    const h = ref.on('value', snap => { vals[k] = snap.val(); got.add(k); if (got.size === keys.length) cb({ ...vals }); }, err => onError && onError(err));
    subs.push([ref, h]);
  });
  return () => subs.forEach(([r, h]) => r.off('value', h));
}
export const once = async path => (await db.ref(path).once('value')).val();

export const productsOf = v => Object.entries(v || {}).map(([id, p]) => ({ id, ...p, collections: list(p.collections), images: list(p.images) }));
/* inventory node -> { size: qty } for one product */
export const stockMap = node => { const m = {}; Object.entries(node || {}).forEach(([k, q]) => { const r = /^s(\d+)$/.exec(k); if (r) m[+r[1]] = Math.max(0, Math.floor(+q) || 0); }); return m; };
export const totalStock = node => Object.values(stockMap(node)).reduce((a, b) => a + b, 0);

export async function taxonomy() {
  const t = (await once('taxonomy')) || {}, ord = (a, b) => (a.order ?? 999) - (b.order ?? 999);
  const cats = list(t.categories), cols = list(t.collections);
  return { seeded: !!(cats.length || cols.length), categories: (cats.length ? cats : D.categories).sort(ord), collections: (cols.length ? cols : D.collections).sort(ord) };
}
export const logEntry = (type, text, by) => { const key = db.ref('activity').push().key; return [`activity/${key}`, { at: SERVER_TIME(), type, text: String(text).slice(0, 300), ...(by ? { by } : {}) }]; };
