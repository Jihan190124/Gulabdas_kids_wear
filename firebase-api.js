/* GULABDAS: live store data from Firebase, behind the same calls the storefront already makes to fixture-api.js.
   script.js calls window.GD_API(path, opts) when it exists, so product cards, product pages, filters and the cart are unchanged.
   Public data only: /catalog (published products), /inventory (stock per size), /taxonomy, /settings/public.
   Orders and stock changes are written by the browser, which is all the free Spark plan allows (no server code). The database rules
   in database.rules.json are what keep that safe: prices must match the catalog, quantities cannot exceed stock, stock can only go down,
   and orders cannot be read by the public. This is a test-payment design: a real payment gateway needs a trusted server (see README-ADMIN.md).
   If firebase-config.js is not filled in, this file does nothing and the storefront keeps using fixture-api.js. */
(() => {
'use strict';
const cfg = window.GD_FIREBASE, D = window.GD_DEFAULTS;
if (!cfg || !cfg.apiKey || !window.firebase || !D) return;

firebase.initializeApp(cfg);
if (cfg.appCheckSiteKey && firebase.appCheck) firebase.appCheck().activate(cfg.appCheckSiteKey, true);
const db = firebase.database();
/* The free plan allows 100 simultaneous connections, so idle background tabs let go and reconnect when shown again. */
document.addEventListener('visibilitychange', () => { document.hidden ? db.goOffline() : db.goOnline(); });
const optimise = u => /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/[^/]+\//.test(u) && !/\/upload\/[a-z]_/.test(u) ? u.replace('/image/upload/', '/image/upload/f_auto,q_auto,w_1000/') : u;
const list = v => !v ? [] : Array.isArray(v) ? v.filter(x => x != null) : Object.values(v);
const S = { products: {}, inventory: {}, settings: {}, taxonomy: null };

/* ---------- live data (listeners stay attached, so admin changes arrive without a reload) ---------- */
let ready = null, timer;
const changed = () => { clearTimeout(timer); timer = setTimeout(() => window.dispatchEvent(new CustomEvent('gd:catalog')), 150); };
const watch = (path, apply) => new Promise((resolve, reject) => {
  let first = true;
  db.ref(path).on('value', snap => { apply(snap.val() || null); if (first) { first = false; resolve(); } else changed(); },
    err => { if (first) { first = false; reject(err); } else console.error('GULABDAS live data', err); });
});
const boot = () => ready || (ready = Promise.all([
  watch('catalog/products', v => { S.products = v || {}; }),
  watch('inventory', v => { S.inventory = v || {}; }),
  watch('settings/public', v => { S.settings = v || {}; }),
  watch('taxonomy', v => { S.taxonomy = v; })
]).catch(e => { ['catalog/products', 'inventory', 'settings/public', 'taxonomy'].forEach(p => db.ref(p).off()); ready = null; throw e; }));

/* ---------- shaping data into what script.js expects ---------- */
const sizesOf = id => {
  const inv = S.inventory[id] || {};
  return Object.keys(inv).map(k => /^s(\d+)$/.exec(k)).filter(Boolean)
    .map(m => ({ size: +m[1], stock: Math.max(0, Math.floor(+inv[m[0]]) || 0) })).sort((a, b) => a.size - b.size);
};
const shape = (id, p) => ({
  id, slug: p.slug, name: p.name, description: p.description || '', gender: p.gender, category: p.category,
  collections: list(p.collections), images: list(p.images).map(i => ({ url: optimise(i.url), alt: i.alt || p.name })),
  price: p.price, originalPrice: p.originalPrice || null, sizes: sizesOf(id), fabric: p.fabric || '', care: p.care || '',
  isNew: !!p.isNew, isBestseller: !!p.isBestseller, isFeatured: !!p.isFeatured, at: p.publishedAt || p.createdAt || 0
});
const allProducts = () => Object.entries(S.products).filter(([, p]) => p && p.slug && p.name).map(([id, p]) => shape(id, p));
const byNewest = (a, b) => b.at - a.at;

function queryProducts(all, g) {
  if (g('ids')) { const ids = g('ids').split(','), items = ids.map(i => all.find(x => x.id === i)).filter(Boolean); return { items, total: items.length, page: 1, pages: 1 }; }
  let l = all;
  if (g('gender')) l = l.filter(x => x.gender === g('gender'));
  if (g('category')) l = l.filter(x => x.category === g('category'));
  if (g('collection')) l = l.filter(x => x.collections.includes(g('collection')));
  if (g('size')) l = l.filter(x => x.sizes.some(s => s.size === +g('size') && s.stock > 0));
  if (g('q')) { const q = g('q').toLowerCase(); l = l.filter(x => `${x.name} ${x.category} ${x.description}`.toLowerCase().includes(q)); }
  if (g('minPrice')) l = l.filter(x => x.price >= +g('minPrice'));
  if (g('maxPrice')) l = l.filter(x => x.price <= +g('maxPrice'));
  if (g('flag') === 'new') l = l.filter(x => x.isNew);
  if (g('flag') === 'best') l = l.filter(x => x.isBestseller);
  const by = { new: byNewest, 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price }[g('sort')]
    || ((a, b) => (b.isFeatured - a.isFeatured) || byNewest(a, b));
  l = [...l].sort(by);
  const limit = Math.min(+g('limit') || 12, 48), page = Math.max(1, +g('page') || 1);
  return { items: l.slice((page - 1) * limit, page * limit), total: l.length, page, pages: Math.max(1, Math.ceil(l.length / limit)) };
}

const settings = () => {
  const s = S.settings, d = D.settings;
  return { ...d, ...s, rates: { ...d.rates, ...(s.rates || {}) }, store: s.store || {}, social: s.social || {}, craftsmanship: list(s.craftsmanship),
    banners: list(s.banners).length ? list(s.banners) : d.banners, heritage: { ...d.heritage, ...(s.heritage || {}) },
    shipping: s.shipping || null, taxPercent: s.taxPercent || null, legal: { ...(s.legal || {}), reviewed: !!(s.legal && s.legal.reviewed) } };
};
const taxonomy = () => {
  const t = S.taxonomy || {}, byOrder = (a, b) => (a.order ?? 999) - (b.order ?? 999);
  const cats = list(t.categories).length ? list(t.categories) : D.categories, cols = list(t.collections).length ? list(t.collections) : D.collections;
  return { categories: [...cats].sort(byOrder).map(c => ({ gender: c.gender, name: c.name, slug: c.slug, image: c.image || '' })),
    collections: [...cols].sort(byOrder).map(c => ({ name: c.name, slug: c.slug })) };
};

/* ---------- customer accounts (Firebase Authentication; guests can still check out) ---------- */
const auth = firebase.auth();
const AUTH_ERRORS = {
  'auth/email-already-in-use': 'An account with that email already exists. Try signing in instead.', 'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Choose a longer password (at least 8 characters).', 'auth/invalid-credential': 'That email and password do not match.',
  'auth/wrong-password': 'That email and password do not match.', 'auth/user-not-found': 'That email and password do not match.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account has been disabled.', 'auth/requires-recent-login': 'Please sign in again, then retry.', 'auth/popup-closed-by-user': 'Sign in was cancelled.'
};
const authErr = e => new Error(AUTH_ERRORS[e && e.code] || (e && e.code === 'PERMISSION_DENIED' ? 'That could not be saved. Please sign in again.' : 'Something went wrong. Please try again.'));
const me = u => u ? { uid: u.uid, email: u.email || '', name: u.displayName || '', verified: !!u.emailVerified } : null;
let authReady; const readyP = new Promise(r => { authReady = r; });
const changedAuth = () => window.dispatchEvent(new CustomEvent('gd:auth'));
const cleanProfile = p => JSON.parse(JSON.stringify({ name: String(p.name || '').trim(), phone: String(p.phone || '').trim(), updatedAt: Date.now(),
  ...(p.address && p.address.line ? { address: { line: p.address.line, city: p.address.city, state: p.address.state, postal: p.address.postal, countryCode: p.address.countryCode } } : {}) }));
const normOrder = o => o && { ...o, items: list(o.items), heldStock: list(o.heldStock) };   // Realtime Database can hand lists back as objects
const GD_AUTH = window.GD_AUTH = {
  user: null, ready: readyP,
  async signUp(name, email, password) {
    try {
      const c = await auth.createUserWithEmailAndPassword(email, password);
      await c.user.updateProfile({ displayName: name });
      await db.ref('users/' + c.user.uid).set({ name, createdAt: Date.now() }).catch(() => {});
      c.user.sendEmailVerification().catch(() => {});
      GD_AUTH.user = me(auth.currentUser); changedAuth();
    } catch (e) { throw authErr(e); }
  },
  async signIn(email, password) { try { await auth.signInWithEmailAndPassword(email, password); } catch (e) { throw authErr(e); } },
  async signOut() { await auth.signOut(); },
  async reset(email) { try { await auth.sendPasswordResetEmail(email); } catch (e) { if (e && e.code === 'auth/invalid-email') throw authErr(e); } },   // same answer whether or not the account exists
  async resendVerification() { try { await auth.currentUser.sendEmailVerification(); } catch (e) { throw authErr(e); } },
  async profile() { const u = auth.currentUser; if (!u) return {}; return (await db.ref('users/' + u.uid).once('value')).val() || {}; },
  async saveProfile(p) {
    const u = auth.currentUser; if (!u) throw new Error('Please sign in first.');
    try { const c = cleanProfile(p); await db.ref('users/' + u.uid).update({ ...c, address: c.address || null }); if (c.name && c.name !== u.displayName) { await u.updateProfile({ displayName: c.name }); GD_AUTH.user = me(auth.currentUser); changedAuth(); } }
    catch (e) { throw authErr(e); }
  },
  async orders() {                                          // rules allow reading only orders whose uid is yours
    const u = auth.currentUser; if (!u) return [];
    const v = (await db.ref('orders').orderByChild('uid').equalTo(u.uid).once('value')).val() || {};
    return Object.values(v).map(normOrder).sort((a, b) => b.at - a.at);
  },
  async order(id) { const u = auth.currentUser; if (!u) return null; try { return normOrder((await db.ref('orders/' + id).once('value')).val() || null); } catch { return null; } },
  async deleteAccount(password) {
    const u = auth.currentUser; if (!u) throw new Error('Please sign in first.');
    try {
      await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, password));
      await db.ref('users/' + u.uid).remove(); await u.delete();
    } catch (e) { throw authErr(e); }
  }
};
auth.onAuthStateChanged(u => { GD_AUTH.user = me(u); authReady(); changedAuth(); });

/* ---------- orders and test payments (browser-side, constrained by the database rules) ---------- */
const MARKETS = { IN: { cur: 'INR', name: 'India' }, US: { cur: 'USD', name: 'United States' }, CA: { cur: 'CAD', name: 'Canada' } };
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
const friendly = e => e && e.code === 'PERMISSION_DENIED' ? new Error('Prices or stock changed while you were checking out. Please refresh the page and try again.') : (e || new Error('Something went wrong.'));

async function createOrder(d) {
  const m = MARKETS[d.country]; if (!m) throw new Error('Please choose a delivery country.');
  const cfg = settings(), wanted = new Map();
  if (!Array.isArray(d.items) || !d.items.length || d.items.length > 30) throw new Error('Your cart is empty.');
  for (const it of d.items) {
    if (typeof it.id !== 'string' || !/^[\w-]{1,40}$/.test(it.id) || !D.SIZES.includes(it.size) || !Number.isInteger(it.qty) || it.qty < 1 || it.qty > 99) throw new Error('Invalid item in your cart.');
    const k = it.id + ':' + it.size, w = wanted.get(k) || { id: it.id, size: it.size, qty: 0 }; w.qty += it.qty; wanted.set(k, w);
  }
  const items = [...wanted.values()].map(w => {
    const p = S.products[w.id], stock = (S.inventory[w.id] || {})['s' + w.size];
    if (!p) throw new Error('An item in your cart is no longer available.');
    if (typeof stock !== 'number' || stock < w.qty) throw new Error(`Only ${Math.max(0, stock || 0)} of ${p.name} in size ${w.size} available.`);
    return { id: w.id, size: w.size, sizeKey: 's' + w.size, qty: w.qty, name: p.name, unit: p.price };
  });
  const cc = d.country, sub = items.reduce((a, l) => a + l.unit * l.qty, 0), shipV = cfg.shipping?.[cc], taxV = cfg.taxPercent?.[cc];
  const ship = shipV ?? 0, tax = Math.round((sub + ship) * (taxV ?? 0) / 100), total = sub + ship + tax, fx = cfg.rates?.[m.cur] ?? 1;
  await readyP; const signedIn = auth.currentUser;
  const order = JSON.parse(JSON.stringify({
    ...(signedIn ? { uid: signedIn.uid } : {}),                 // links the order to the customer's account; guests simply have none
    id: 'GD-' + rand(10), at: Date.now(), status: 'pending_payment',
    customer: { name: d.customer.name, email: d.customer.email, mobile: d.customer.mobile },
    address: { line: d.address.line, city: d.address.city, state: d.address.state, postal: d.address.postal, country: m.name },
    countryCode: cc, delivery: d.delivery === 'pickup' && cc === 'IN' ? 'pickup' : 'standard', items,
    totals: { sub, ship, tax, total, cur: m.cur, fx, charge: Math.round(total * fx) },
    shippingPending: shipV == null, taxPending: taxV == null, payment: { provider: 'mock', status: 'unpaid' }, stockDeducted: false }));
  try { await db.ref('orders/' + order.id).set(order); } catch (e) { throw friendly(e); }
  return { order };
}

/* one size's stock goes down by qty, atomically; false if there is not enough left */
async function takeStock(id, size, qty) {
  let ok = false;
  const r = await db.ref(`inventory/${id}/s${size}`).transaction(cur => {
    ok = false;
    if (cur === null) return cur;                       // not cached yet: the SDK retries with the real value
    if (typeof cur !== 'number' || cur < qty) return;   // not enough: abort
    ok = true; return cur - qty;
  });
  return r.committed && ok;
}
const SOLD_OUT = 'An item sold out while you were paying. In a live store this payment would be refunded automatically.';

async function settle({ orderId, status, items }) {
  if (typeof orderId !== 'string' || !/^GD-[A-Z0-9]{12,40}$/.test(orderId)) throw new Error('Unknown order.');
  if (!['paid', 'failed', 'pending'].includes(status)) throw new Error('Unknown payment outcome.');
  if (settings().testMode === false) throw new Error('Test payments are switched off.');
  const ref = db.ref('orders/' + orderId), pay = { provider: 'mock', status, ref: 'mockpay_' + rand(4).toLowerCase(), at: Date.now() };
  try {
    if (status !== 'paid') { await ref.update({ payment: pay }); return { order: { payment: pay } }; }
    if (!Array.isArray(items) || !items.length) throw new Error('Unknown order.');
    /* resume-safe: lines already taken for this order on this device are not taken twice if the page was closed mid-payment */
    const key = 'gd_took_' + orderId; let done = []; try { done = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* start fresh */ }
    for (let i = 0; i < items.length; i++) {
      if (done.includes(i)) continue;
      if (!(await takeStock(items[i].id, items[i].size, items[i].qty))) {
        const held = done.map(j => ({ id: items[j].id, size: items[j].size, qty: items[j].qty, name: items[j].name }));
        const failed = { ...pay, status: 'failed' };
        await ref.update({ payment: failed, note: SOLD_OUT, ...(held.length ? { heldStock: held } : {}) });
        return { order: { payment: failed, note: SOLD_OUT } };
      }
      done.push(i); try { localStorage.setItem(key, JSON.stringify(done)); } catch { /* ignore */ }
    }
    await ref.update({ payment: pay, status: 'confirmed', stockDeducted: true, note: null, heldStock: null });
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    return { order: { payment: pay, status: 'confirmed', stockDeducted: true } };
  } catch (e) { throw friendly(e); }
}

/* ---------- the api the storefront calls ---------- */
window.GD_API = async (path, opts = {}) => {
  const method = (opts.method || 'GET').toUpperCase(), u = new URL(path, 'http://x.local'), p = u.pathname, g = k => u.searchParams.get(k);
  await boot();
  if (method === 'POST' && p === '/orders') return createOrder(JSON.parse(opts.body));
  if (method === 'POST' && p === '/orders/settle') return settle(JSON.parse(opts.body));
  if (p === '/settings') return settings();
  if (p === '/taxonomy') return taxonomy();
  if (p === '/products') return queryProducts(allProducts(), g);
  const m = p.match(/^\/products\/([\w-]+)$/);
  if (m) {
    const all = allProducts(), x = all.find(i => i.slug === decodeURIComponent(m[1]));
    if (!x) throw new Error('API 404');
    return { ...x, related: all.filter(r => r.id !== x.id && r.gender === x.gender).sort(byNewest).slice(0, 4) };
  }
  if (window.GD_FIXTURE) return window.GD_FIXTURE(path, opts);   // testimonials, size guide, newsletter: still sample/empty
  throw new Error('API 404');
};
window.GD_API.queryProducts = queryProducts;
})();
