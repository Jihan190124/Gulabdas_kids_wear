/* GULABDAS storefront. Static site, no server. One file by design; sections: util, products, router, views, legal/checkout/mock payments, cart, wiring.
   Store data comes from Firebase (firebase-api.js) when firebase-config.js is filled in, otherwise from fixture-api.js. The cart stores only ids, sizes and quantities; test orders and test stock sales live in this browser. */
(() => {
'use strict';

/* ---------- util ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = html => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const qs = o => { const u = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null) u.set(k, v); }); return u.toString(); };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const SIZES = Array.from({ length: 20 }, (_, i) => i * 2); // 0, 2 ... 38
const MARKETS = { IN: { cur: 'INR', loc: 'en-IN' }, US: { cur: 'USD', loc: 'en-US' }, CA: { cur: 'CAD', loc: 'en-CA' } };
const S = { cfg: {}, tax: { categories: [], collections: [] }, country: store.get('gd_country', 'IN'), cart: store.get('gd_cart', []), items: {}, sub: 0 };
if (!MARKETS[S.country]) S.country = 'IN';
if (!Array.isArray(S.cart)) S.cart = [];
const view = $('#view');
/* Hash routing so the site works when opened straight from a file (file:// cannot use pushState paths). */
const here = () => { const h = location.hash.replace(/^#/, ''); const i = h.indexOf('?'); const path = (i < 0 ? h : h.slice(0, i)) || '/'; return { path, search: i < 0 ? '' : h.slice(i) }; };

const rate = () => S.cfg.rates?.[MARKETS[S.country].cur] ?? 1;
const money = minor => { const m = MARKETS[S.country]; return new Intl.NumberFormat(m.loc, { style: 'currency', currency: m.cur, maximumFractionDigits: m.cur === 'INR' ? 0 : 2 }).format(minor / 100 * rate()); };
const api = async (path, opts = {}) => {
  if (window.GD_API) return window.GD_API(path, opts);            // live Firebase data (firebase-api.js), when configured
  if (window.GD_FIXTURE) return window.GD_FIXTURE(path, opts);   // runs straight from the file, no server
  const r = await fetch('/api' + path, { ...opts, headers: { Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (!r.ok) throw new Error('API ' + r.status);
  return r.json();
};
let tt;
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); };
const openWA = text => { const n = String(S.cfg.whatsapp || '').replace(/\D/g, ''); if (!n) return toast('The WhatsApp number has not been set up yet.'); window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); };
const hideLayers = () => $$('.offcanvas.show').forEach(o => bootstrap.Offcanvas.getInstance(o)?.hide());

/* ---------- products ---------- */
const sold = window.GD_API ? {} : store.get('gd_sold', {});   // test-mode sales in this browser: { 'productId:size': qty }
const stockOf = (p, size) => Math.max(0, (p.sizes?.find(s => s.size === size)?.stock ?? 0) - (sold[`${p.id}:${size}`] || 0));
const totalStock = p => (p.sizes || []).reduce((a, s) => a + stockOf(p, s.size), 0);
const stockLabel = n => n <= 0 ? 'Sold out' : n <= 3 ? `Only ${n} left` : 'In stock';
const pic = (p, i = 0, sizes = '(min-width:992px) 25vw, 50vw', eager = false) => {
  const im = p.images?.[i];
  return im ? `<img src="${esc(im.url)}"${im.srcset ? ` srcset="${esc(im.srcset)}"` : ''} sizes="${sizes}" alt="${esc(im.alt || p.name)}" width="800" height="1000" loading="${eager ? 'eager' : 'lazy'}">`
    : `<div class="ph" role="img" aria-label="${esc(p.name)}, photograph to come"><span>GULABDAS</span></div>`;
};
const card = p => `<div class="col-6 col-md-4 col-lg-3"><a class="pcard" href="#/product/${esc(p.slug)}" data-link><div class="pimg">${pic(p)}${totalStock(p) <= 0 ? '<span class="tag">Sold out</span>' : p.isNew ? '<span class="tag">New</span>' : ''}</div><h3>${esc(p.name)}</h3><p class="price">${money(p.price)}${p.originalPrice > p.price ? ` <s class="was">${money(p.originalPrice)}</s>` : ''}</p></a></div>`;

/* ---------- router ---------- */
const setMeta = (title, desc) => {
  document.title = title ? `${title} | GULABDAS` : 'GULABDAS | Premium Kids\u2019 Ethnic Wear, Ahmedabad';
  if (desc) $('meta[name=description]').content = desc;
};
const loading = () => { view.innerHTML = '<div class="container-xl py-5" aria-busy="true"><div class="sk sk-h"></div><div class="row g-3 mt-3">' + '<div class="col-6 col-md-4 col-lg-3"><div class="sk sk-img"></div></div>'.repeat(4) + '</div></div>'; };
const empty = (t, d) => `<div class="state"><h1 class="h2">${t}</h1><p>${d}</p><a class="btn btn-ghost" href="#/shop" data-link>Browse all pieces</a></div>`;
const fail = retry => { view.innerHTML = '<div class="state"><h1 class="h2">This page didn\u2019t load</h1><p>Check your connection, then try again.</p><button class="btn btn-gd" id="retry">Try again</button></div>'; $('#retry').onclick = retry; };
const accountOff = () => ({ title: 'Account', node: el(empty('Accounts are not switched on yet', 'Sign in is available once the live store is connected.')) });
const routes = [
  [/^\/$/, () => home()],
  [/^\/shop\/?$/, () => shop({})],
  [/^\/(boys|girls)\/?$/, m => shop({ gender: m[1] })],
  [/^\/collections\/([\w-]+)\/?$/, m => shop({ collection: m[1] })],
  [/^\/product\/([\w-]+)\/?$/, m => product(m[1])],
  [/^\/our-story\/?$/, () => story()],
  [/^\/checkout\/?$/, () => checkout()],
  [/^\/order\/([\w-]+)\/?$/, m => orderPage(m[1])],
  [/^\/orders\/?$/, () => ordersPage()],
  [/^\/login\/?$/, () => window.GD_ACCOUNT ? GD_ACCOUNT.loginView() : accountOff()],
  [/^\/account\/?$/, () => window.GD_ACCOUNT ? GD_ACCOUNT.accountView() : accountOff()],
  [/^\/legal\/([\w-]+)\/?$/, m => legal(m[1])]
];
let navId = 0, live = null;   // live: refreshes the open product page when an administrator changes price or stock
addEventListener('gd:catalog', () => { if (live) live(); });
async function render() {
  const id = ++navId, path = here().path; live = null;
  $$('.navbar .nav-link[href]').forEach(a => a.getAttribute('href') === '#' + path ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  loading();
  const hit = routes.map(([re, fn]) => [re.exec(path), fn]).find(([m]) => m);
  let res;
  try { res = hit ? await hit[1](hit[0]) : { title: 'Page not found', node: el(empty('Page not found', 'The page you were looking for doesn\u2019t exist.')) }; }
  catch (e) { console.error(e); if (id === navId) fail(render); return; }
  if (id !== navId) return;
  setMeta(res.title, res.desc);
  view.replaceChildren(res.node);
  const h = $('h1', view); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}
const go = path => { hideLayers(); if (here().path + here().search === path || (path === '/' && !location.hash)) render(); else location.hash = path; };

/* ---------- views ---------- */
async function home() {
  const root = el(''); root.append($('#tpl-home').content.cloneNode(true));
  const [nw, bs, proof] = await Promise.all([
    api('/products?' + qs({ flag: 'new', limit: 8 })).catch(() => ({ items: [] })),
    api('/products?' + qs({ flag: 'best', limit: 4 })).catch(() => ({ items: [] })),
    api('/testimonials').catch(() => [])
  ]);
  const fill = (name, html) => { const s = $(`[data-sec=${name}]`, root); if (html) { $('[data-slot]', s).innerHTML = html; s.hidden = false; } };
  const b = S.cfg.banners?.[0];
  if (b?.image) $('.hero-art', root).innerHTML = `<img src="${esc(b.image)}" alt="${esc(b.alt || 'GULABDAS collection')}" width="1200" height="960">`;
  $('[data-slot=cats]', root).innerHTML = S.tax.categories.map(c => `<div class="col-6 col-md-4 col-lg-2"><a class="catcard" href="#/${esc(c.gender)}?${qs({ category: c.slug })}" data-link>${c.image ? `<img src="${esc(c.image)}" alt="" width="400" height="500" loading="lazy">` : '<div class="ph"><span></span></div>'}<span class="cat-name"><small>${c.gender === 'boys' ? 'Boys' : 'Girls'}</small>${esc(c.name)}</span></a></div>`).join('');
  fill('new', nw.items.map(card).join(''));
  fill('cols', S.tax.collections.map(c => `<a class="colchip" href="#/collections/${esc(c.slug)}" data-link>${esc(c.name)}</a>`).join(''));
  fill('best', bs.items.map(card).join(''));
  fill('craft', (S.cfg.craftsmanship || []).map(c => `<div class="col-md-4"><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div>`).join(''));
  fill('proof', proof.map(t => `<div class="col-md-4"><figure class="quote"><blockquote>${esc(t.text)}</blockquote><figcaption>${esc(t.name)}${t.city ? ', ' + esc(t.city) : ''}</figcaption></figure></div>`).join(''));
  return { title: '', desc: 'Premium Indian ethnic wear for children from GULABDAS, Ahmedabad: kurta pajama, chaniya choli, sherwani, lehenga and festive wear.', node: root };
}

function story() {
  const node = el(''); node.append($('#tpl-story').content.cloneNode(true));
  if (S.cfg.heritage?.story) $('[data-slot=story]', node).textContent = S.cfg.heritage.story;
  if (S.cfg.heritage?.image) $('h1', node).insertAdjacentHTML('beforebegin', `<img class="story-art" src="${esc(S.cfg.heritage.image)}" alt="A rail of children\u2019s ethnic wear at GULABDAS" width="1200" height="800">`);
  return { title: 'Our story', desc: 'The story of GULABDAS, a heritage Ahmedabad name in children\u2019s ethnic wear.', node };
}

async function shop(fixed) {
  const f = { ...Object.fromEntries(new URLSearchParams(here().search)), ...fixed };
  const r = rate(), cur = MARKETS[S.country].cur;
  const apiQ = () => qs({ gender: f.gender, category: f.category, collection: f.collection, size: f.size, q: f.q, flag: f.flag, sort: f.sort, minPrice: f.min ? Math.round(f.min / r * 100) : '', maxPrice: f.max ? Math.round(f.max / r * 100) : '', limit: 12 });
  const first = await api('/products?' + apiQ() + '&page=1');
  const colName = S.tax.collections.find(c => c.slug === f.collection)?.name;
  const title = f.q ? `Search: ${f.q}` : colName || (f.gender ? (f.gender === 'boys' ? 'Boys' : 'Girls') : f.flag === 'new' ? 'New arrivals' : f.flag === 'best' ? 'Bestsellers' : 'Shop all');
  const cats = S.tax.categories.filter(c => !f.gender || c.gender === f.gender);
  const sel = (name, label, opts) => `<label class="flabel" for="f-${name}">${label}</label><select class="form-select" id="f-${name}" name="${name}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(f[name] ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const node = el(`<div class="page-head"><div class="container-xl"><h1>${esc(title)}</h1><p class="muted mb-0" role="status">${first.total} ${first.total === 1 ? 'piece' : 'pieces'}</p></div></div>
  <div class="container-xl pb-5"><div class="row g-4"><div class="col-lg-3">
    <button class="btn btn-ghost d-lg-none w-100" type="button" data-bs-toggle="offcanvas" data-bs-target="#filters" aria-controls="filters"><i class="bi bi-sliders" aria-hidden="true"></i> Filters and sorting</button>
    <div class="offcanvas-lg offcanvas-start" tabindex="-1" id="filters" aria-labelledby="fTitle">
      <div class="offcanvas-header"><h2 class="h5 m-0" id="fTitle">Filters</h2><button type="button" class="btn-close" data-bs-dismiss="offcanvas" data-bs-target="#filters" aria-label="Close filters"></button></div>
      <div class="offcanvas-body"><form id="ff" class="w-100">
        <label class="flabel" for="f-q">Search</label><input class="form-control" id="f-q" name="q" type="search" value="${esc(f.q)}">
        ${sel('category', 'Category', [['', 'All categories'], ...cats.map(c => [c.slug, (f.gender ? '' : (c.gender === 'boys' ? 'Boys: ' : 'Girls: ')) + c.name])])}
        ${fixed.collection ? '' : sel('collection', 'Occasion', [['', 'All occasions'], ...S.tax.collections.map(c => [c.slug, c.name])])}
        ${sel('size', 'Size', [['', 'Any size'], ...SIZES.map(s => [s, 'Size ' + s])])}
        <label class="flabel" for="f-min">Price (${cur})</label><div class="d-flex gap-2"><input class="form-control" id="f-min" name="min" type="number" min="0" inputmode="numeric" placeholder="Min" value="${esc(f.min)}" aria-label="Minimum price"><input class="form-control" id="f-max" name="max" type="number" min="0" inputmode="numeric" placeholder="Max" value="${esc(f.max)}" aria-label="Maximum price"></div>
        ${sel('sort', 'Sort by', [['', 'Featured'], ['new', 'Newest'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low']])}
        <button class="btn btn-gd w-100 mt-4">Apply</button>
        <p class="text-center mt-3 mb-0"><a class="link-gd" href="#${esc(here().path)}${f.flag ? '?flag=' + esc(f.flag) : ''}" data-link>Clear all</a></p>
      </form></div></div></div>
    <div class="col-lg-9"><div class="row g-3 g-lg-4" id="grid"></div><p class="text-center mt-5"><button class="btn btn-ghost" id="more" type="button" hidden>Load more</button></p></div>
  </div></div>`);
  const grid = $('#grid', node), more = $('#more', node); let page = 1;
  grid.innerHTML = first.items.length ? first.items.map(card).join('') : '<div class="col-12"><div class="state sm"><h2 class="h4">No pieces match these filters</h2><p>Remove a filter or try a different search.</p></div></div>';
  more.hidden = first.page >= first.pages;
  more.onclick = async () => {
    more.disabled = true;
    try { const n = await api('/products?' + apiQ() + '&page=' + (page + 1)); page++; grid.insertAdjacentHTML('beforeend', n.items.map(card).join('')); more.hidden = page >= n.pages; }
    catch { toast('Couldn\u2019t load more pieces. Try again.'); }
    more.disabled = false;
  };
  return { title, desc: `Shop ${title} at GULABDAS, premium Indian ethnic wear for children from Ahmedabad.`, node };
}

async function product(slug) {
  const p = await api('/products/' + encodeURIComponent(slug));
  const cat = S.tax.categories.find(c => c.slug === p.category)?.name;
  const rel = (p.related || []).slice(0, 4);
  let size = null, qty = 1;
  const node = el(`<div class="container-xl pdp py-4 py-lg-5"><nav class="crumbs" aria-label="Breadcrumb"><a href="#/shop" data-link>Shop</a>${cat ? ` / <a href="#/${esc(p.gender)}?category=${esc(p.category)}" data-link>${esc(cat)}</a>` : ''}</nav>
  <div class="row g-4 g-xl-5"><div class="col-lg-7"><div class="pimg big">${pic(p, 0, '(min-width:992px) 58vw, 100vw', true)}</div>${p.images?.length > 1 ? `<div class="thumbs">${p.images.map((im, i) => `<button type="button" data-thumb="${i}" aria-label="View photograph ${i + 1}"><img src="${esc(im.url)}" alt="" width="72" height="90" loading="lazy"></button>`).join('')}</div>` : ''}</div>
  <div class="col-lg-5"><h1>${esc(p.name)}</h1>
    <p class="price lg">${money(p.price)}${p.originalPrice > p.price ? ` <s class="was">${money(p.originalPrice)}</s>` : ''}</p><p>${esc(p.description)}</p>
    <div class="d-flex justify-content-between align-items-end mt-4"><h2 class="flabel m-0">Size</h2><button type="button" class="link-gd" data-bs-toggle="modal" data-bs-target="#sizeguide">Size guide</button></div>
    <div class="sizes" role="group" aria-label="Choose a size">${SIZES.map(s => { const n = stockOf(p, s); return `<button type="button" class="size" data-size="${s}" aria-pressed="false"${n <= 0 ? ' disabled' : ''} aria-label="Size ${s}${n <= 0 ? ', unavailable' : ''}">${s}</button>`; }).join('')}</div>
    <p class="stock" id="stock" role="status">Choose a size to see availability.</p>
    <div class="pdp-actions"><div class="qty"><button type="button" data-q="-1" aria-label="Decrease quantity">\u2212</button><span class="qn" aria-live="polite">1</span><button type="button" data-q="1" aria-label="Increase quantity">+</button></div><button type="button" class="btn btn-gd flex-grow-1" id="add">Add to cart</button><button type="button" class="btn btn-ghost w-100" id="wa"><i class="bi bi-whatsapp" aria-hidden="true"></i> WhatsApp enquiry</button></div>
    ${p.fabric || p.care ? `<dl class="specs">${p.fabric ? `<dt>Fabric</dt><dd>${esc(p.fabric)}</dd>` : ''}${p.care ? `<dt>Care</dt><dd>${esc(p.care)}</dd>` : ''}</dl>` : ''}
  </div></div>
  ${rel.length ? `<section class="mt-5 pt-4"><h2 class="sec-title">You may also like</h2><div class="row g-3 g-lg-4">${rel.map(card).join('')}</div></section>` : ''}</div>`);
  const stockEl = $('#stock', node), qn = $('.qn', node);
  const setQty = v => { const max = size == null ? 10 : Math.max(1, stockOf(p, size)); qty = Math.min(Math.max(1, v), max); qn.textContent = qty; };
  node.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.size != null) { size = +b.dataset.size; $$('.size', node).forEach(x => x.setAttribute('aria-pressed', String(x === b))); stockEl.textContent = `Size ${size}: ${stockLabel(stockOf(p, size))}`; setQty(qty); }
    else if (b.dataset.q) setQty(qty + +b.dataset.q);
    else if (b.dataset.thumb != null) $('.big', node).innerHTML = pic(p, +b.dataset.thumb, '(min-width:992px) 58vw, 100vw', true);
    else if (b.id === 'add') { if (size == null) { stockEl.textContent = 'Please choose a size first.'; return toast('Please choose a size first.'); } addToCart(p.id, size, qty); }
    else if (b.id === 'wa') openWA(`Hello GULABDAS, I would like to enquire about ${p.name}${size != null ? ` in size ${size}` : ''}. This is an enquiry, not an order.`);
  });
  live = async () => {
    const f = (await api('/products?ids=' + p.id).catch(() => ({ items: [] }))).items[0]; if (!f) return;
    p.sizes = f.sizes; p.price = f.price; p.originalPrice = f.originalPrice;
    $$('.size', node).forEach(b => { b.disabled = stockOf(p, +b.dataset.size) <= 0; });
    if (size != null && stockOf(p, size) <= 0) { size = null; $$('.size', node).forEach(x => x.setAttribute('aria-pressed', 'false')); stockEl.textContent = 'That size has just sold out. Please choose another.'; }
    else if (size != null) stockEl.textContent = `Size ${size}: ${stockLabel(stockOf(p, size))}`;
    setQty(qty);
    $('.price.lg', node).innerHTML = `${money(p.price)}${p.originalPrice > p.price ? ` <s class="was">${money(p.originalPrice)}</s>` : ''}`;
  };
  return { title: p.name, desc: String(p.description || '').slice(0, 155), node };
}

/* ---------- legal pages, checkout and MOCK payments ---------- */
const LEGAL_DOCS = [['privacy', 'Privacy policy'], ['terms', 'Terms and conditions'], ['shipping', 'Shipping and delivery'], ['returns', 'Returns, refunds and cancellation'], ['security', 'Security'], ['contact', 'Contact and grievances']];
function legal(doc) {
  const src = $('#tpl-legal').content.querySelector(`[data-doc="${doc}"]`);
  if (!src) return { title: 'Page not found', node: el(empty('Page not found', 'That page doesn\u2019t exist.')) };
  const node = el(`<div class="container-xl doc-wrap py-4 py-lg-5"><nav class="doc-nav" aria-label="Legal pages">${LEGAL_DOCS.map(([k, t]) => `<a href="#/legal/${k}" data-link${k === doc ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`);
  const art = src.cloneNode(true); node.firstChild.append(art);
  const L = S.cfg.legal || {};
  $$('[data-cfg]', art).forEach(m => { const v = L[m.dataset.cfg] || S.cfg.store?.[m.dataset.cfg]; if (v) { m.textContent = v; m.classList.remove('fill'); } });
  if (L.reviewed === true) $$('.draftnote', art).forEach(n => n.remove());
  return { title: art.dataset.title, desc: `${art.dataset.title} for GULABDAS.`, node };
}

const FMT = { INR: 'en-IN', USD: 'en-US', CAD: 'en-CA' };
const COUNTRY = { IN: 'India', US: 'United States', CA: 'Canada' };
const POSTAL = { IN: [/^\d{6}$/, '6-digit PIN code'], US: [/^\d{5}(-\d{4})?$/, '5-digit ZIP code'], CA: [/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/, 'postal code such as A1A 1A1'] };
const fmt = (cur, minor) => new Intl.NumberFormat(FMT[cur], { style: 'currency', currency: cur, maximumFractionDigits: cur === 'INR' ? 0 : 2 }).format(minor / 100);
const orders = () => store.get('gd_orders', []);
const saveOrder = o => store.set('gd_orders', [o, ...orders().filter(x => x.id !== o.id)].slice(0, 20));   // test orders live only in this browser
const totals = lines => {                                    // INR paise in, charged-currency minor units out; unset shipping/tax count as 0 and are flagged
  const m = MARKETS[S.country], sub = lines.reduce((a, l) => a + S.items[l.id].price * l.qty, 0);
  const ship = S.cfg.shipping?.[S.country] ?? 0, tax = Math.round((sub + ship) * (S.cfg.taxPercent?.[S.country] ?? 0) / 100), total = sub + ship + tax, fx = S.cfg.rates?.[m.cur] ?? 1;
  return { sub, ship, tax, total, cur: m.cur, fx, charge: Math.round(total * fx) };
};

async function checkout() {
  if (!S.cart.length) return { title: 'Checkout', node: el(empty('Your cart is empty', 'Add something you love, then come back to check out.')) };
  const items = (await api('/products?ids=' + [...new Set(S.cart.map(l => l.id))].join(','))).items;
  S.items = Object.fromEntries(items.map(p => [p.id, p]));
  S.cart = S.cart.filter(l => S.items[l.id] && stockOf(S.items[l.id], l.size) >= l.qty); saveCart();
  if (!S.cart.length) return { title: 'Checkout', node: el(empty('Those items just sold out', 'Please choose something else.')) };
  const c = S.country, t = totals(S.cart), pend = k => S.cfg[k]?.[c] == null;
  const acct = window.GD_ACCOUNT ? await GD_ACCOUNT.checkoutDefaults(c).catch(() => null) : null;   // signed-in customers: saved details
  const f = (id, label, attrs = '') => `<label class="flabel" for="co-${id}">${label}</label><input class="form-control" id="co-${id}" name="${id}" value="${esc(acct?.[id] || '')}" required ${attrs}>`;
  const node = el(`<div class="container-xl py-4 py-lg-5"><h1>Checkout</h1>
  <p class="testbar"><strong>Test mode.</strong> Payments on this site are simulated: no money moves and no card or bank details are collected.</p>
  ${window.GD_ACCOUNT && !acct ? '<p class="small">Have an account? <a href="#/login?next=checkout" data-link>Sign in</a> to fill this in for you and track your order.</p>' : ''}
  <form id="co" class="row g-4" novalidate>
    <div class="col-lg-7"><h2 class="h4">Your details</h2>
      ${f('name', 'Full name', 'autocomplete="name"')}${f('email', 'Email', 'type="email" autocomplete="email"')}${f('mobile', 'Mobile number', 'type="tel" autocomplete="tel" inputmode="tel"')}
      <p class="flabel mb-0">Delivering to</p><p class="mb-0">${COUNTRY[c]} (change the country with the selector at the top; you are charged in ${t.cur})</p>
      ${f('address', 'Address', 'autocomplete="street-address"')}
      <div class="row"><div class="col-6">${f('city', 'City', 'autocomplete="address-level2"')}</div><div class="col-6">${f('state', 'State or province', 'autocomplete="address-level1"')}</div></div>
      ${f('postal', c === 'IN' ? 'PIN code' : c === 'US' ? 'ZIP code' : 'Postal code', 'autocomplete="postal-code"')}
      <fieldset class="mt-4"><legend class="flabel">Delivery method</legend>
        <div class="form-check"><input class="form-check-input" type="radio" name="delivery" id="d1" value="standard" checked><label class="form-check-label" for="d1">Standard delivery (charge and timing confirmed by our team)</label></div>
        ${c === 'IN' ? '<div class="form-check"><input class="form-check-input" type="radio" name="delivery" id="d2" value="pickup"><label class="form-check-label" for="d2">Collect from our Ahmedabad store</label></div>' : ''}</fieldset></div>
    <div class="col-lg-5"><div class="co-sum"><h2 class="h4">Order summary</h2>
      ${S.cart.map(l => { const p = S.items[l.id]; return `<div class="d-flex justify-content-between gap-3 py-2 border-bottom"><span>${esc(p.name)}<br><small class="muted">Size ${l.size}, qty ${l.qty}</small></span><span>${money(p.price * l.qty)}</span></div>`; }).join('')}
      <dl class="co-tot"><dt>Subtotal</dt><dd>${money(t.sub)}</dd><dt>Shipping</dt><dd>${pend('shipping') ? 'To be confirmed' : money(t.ship)}</dd><dt>Tax</dt><dd>${pend('taxPercent') ? 'To be confirmed' : money(t.tax)}</dd><dt>Total</dt><dd><strong>${money(t.total)}</strong></dd></dl>
      <p class="small muted">You would be charged <strong>${fmt(t.cur, t.charge)}</strong> (test). Prices are converted from INR at the store\u2019s configured rate. Anything marked \u201cto be confirmed\u201d is not included yet; our team confirms it before any live payment.</p>
      <div class="form-check"><input class="form-check-input" type="checkbox" id="co-terms" name="terms" required><label class="form-check-label small" for="co-terms">I agree to the <a href="#/legal/terms" target="_blank" rel="noopener">terms and conditions</a>, <a href="#/legal/privacy" target="_blank" rel="noopener">privacy policy</a> and <a href="#/legal/returns" target="_blank" rel="noopener">returns policy</a>.</label></div>
      <div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="co-test" name="test" required><label class="form-check-label small" for="co-test">I understand this is a test payment and nothing will be charged.</label></div>
      ${acct ? `<div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="co-save" name="save"${acct.hasAddress ? '' : ' checked'}><label class="form-check-label small" for="co-save">Save these details to my account</label></div>` : ''}
      <div id="co-err" class="small mt-3" role="alert" tabindex="-1"></div>
      <button class="btn btn-gd w-100 mt-3">Place order and pay (test)</button></div></div></form></div>`);
  return { title: 'Checkout', desc: 'Checkout (test mode) at GULABDAS.', node };
}

async function placeOrder(form) {
  const d = Object.fromEntries(new FormData(form)), c = S.country, errs = [], v = k => String(d[k] || '').trim();
  if (v('name').length < 2) errs.push('Enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) errs.push('Enter a valid email address.');
  const digits = v('mobile').replace(/\D/g, ''); if (digits.length < 7 || digits.length > 15) errs.push('Enter a valid mobile number.');
  if (v('address').length < 3) errs.push('Enter your address.');
  if (v('city').length < 2) errs.push('Enter your city.');
  if (v('state').length < 2) errs.push('Enter your state or province.');
  if (!POSTAL[c][0].test(v('postal'))) errs.push(`Enter a valid ${POSTAL[c][1]}.`);
  if (!d.terms) errs.push('Please accept the terms, privacy policy and returns policy.');
  if (!d.test) errs.push('Please confirm you understand this is a test payment.');
  const box = $('#co-err');
  if (errs.length) { box.innerHTML = errs.map(e => `<div>${esc(e)}</div>`).join(''); box.focus(); return; }
  box.textContent = '';
  const t = totals(S.cart);
  const o = { id: 'GD-' + Date.now().toString(36).toUpperCase(), at: Date.now(), status: 'pending_payment',
    customer: { name: v('name'), email: v('email'), mobile: v('mobile') },
    address: { line: v('address'), city: v('city'), state: v('state'), postal: v('postal'), country: COUNTRY[c] },
    delivery: d.delivery === 'pickup' && c === 'IN' ? 'pickup' : 'standard',
    items: S.cart.map(l => ({ id: l.id, size: l.size, qty: l.qty, name: S.items[l.id].name, unit: S.items[l.id].price })),
    totals: t, shippingPending: S.cfg.shipping?.[c] == null, taxPending: S.cfg.taxPercent?.[c] == null, payment: { provider: 'mock', status: 'unpaid' } };
  if (!window.GD_API) { saveOrder(o); gateway(o); return; }
  /* Firebase: prices and stock are re-checked against the live catalog, and the database rules enforce them when the order is saved */
  const btn = $('.co-sum .btn-gd'); btn.disabled = true;
  try {
    const r = await api('/orders', { method: 'POST', body: JSON.stringify({ country: c, customer: o.customer, delivery: o.delivery,
      address: { line: o.address.line, city: o.address.city, state: o.address.state, postal: o.address.postal },
      items: S.cart.map(l => ({ id: l.id, size: l.size, qty: l.qty })) }) });
    saveOrder(r.order); gateway(r.order);
    if (d.save && window.GD_ACCOUNT) GD_ACCOUNT.saveFromCheckout(v, c);
  } catch (e) { box.textContent = e.message || 'We couldn\u2019t place your order. Please try again.'; box.focus(); }
  btn.disabled = false;
}

/* The mock gateway: three buttons instead of card fields, so nobody can type real card details into a test page.
   A real provider replaces gateway() and settle(), and verifies payments on a server; browser-only code cannot do that securely. */
function gateway(o) {
  $('#gw-body').innerHTML = `<p class="testbar"><strong>Test gateway.</strong> No real payment happens here. Choose an outcome to simulate.</p>
  <p class="mb-1">Order ${esc(o.id)}</p><p class="h3 mb-1">${fmt(o.totals.cur, o.totals.charge)}</p><p class="small muted">Charged currency: ${o.totals.cur} (test)</p>
  <div class="d-grid gap-2">${[['paid', 'Simulate a successful payment'], ['failed', 'Simulate a declined payment'], ['pending', 'Simulate a pending payment (for example a bank transfer)']].map(([k, t]) => `<button type="button" class="btn btn-ghost" data-gw="${k}" data-oid="${esc(o.id)}">${t}</button>`).join('')}<button type="button" class="link-gd mt-2 align-self-center" data-gw="cancel" data-oid="${esc(o.id)}">Cancel and go back</button></div>`;
  bootstrap.Modal.getOrCreateInstance('#gateway').show();
}
async function settle(o, status) {
  if (o.payment.status === 'paid') return;                   // idempotent: a payment is only applied once
  if (window.GD_API) {                                       // Firebase: the payment outcome is recorded and stock is deducted in transactions
    const r = (await api('/orders/settle', { method: 'POST', body: JSON.stringify({ orderId: o.id, status, items: o.items }) })).order;
    delete o.note; Object.assign(o, r);
    if (o.payment.status === 'paid' || o.payment.status === 'pending') { S.cart = []; saveCart(); }
    saveOrder(o); return;
  }
  if (status === 'paid') {
    const by = Object.fromEntries((await api('/products?ids=' + o.items.map(i => i.id).join(','))).items.map(p => [p.id, p]));
    if (o.items.some(i => !by[i.id] || stockOf(by[i.id], i.size) < i.qty)) { status = 'failed'; o.note = 'An item sold out while you were paying. In a live store this payment would be refunded automatically.'; }
    else o.items.forEach(i => { sold[`${i.id}:${i.size}`] = (sold[`${i.id}:${i.size}`] || 0) + i.qty; });
  }
  o.payment = { ...o.payment, status, ref: o.payment.ref || 'mockpay_' + Math.random().toString(36).slice(2, 10), at: Date.now() };
  if (status === 'paid') o.status = 'confirmed';
  if (status === 'paid' || status === 'pending') { S.cart = []; saveCart(); }
  store.set('gd_sold', sold); saveOrder(o);
}

async function orderPage(id) {
  let o = orders().find(x => x.id === id);
  if (window.GD_AUTH) { await GD_AUTH.ready; if (GD_AUTH.user) { const s = await GD_AUTH.order(id); if (s) o = s; } }   // signed in: the account's own copy, with the latest status and tracking
  if (!o) return { title: 'Order not found', node: el(empty('Order not found', 'Test orders are stored only in the browser that placed them.')) };
  const ps = o.payment.status, m = n => fmt(o.totals.cur, Math.round(n * o.totals.fx));
  const head = { paid: 'Thank you, your test order is confirmed', pending: 'Your test payment is pending', failed: 'Your test payment did not go through', unpaid: 'Payment not completed' }[ps];
  const node = el(`<div class="container-xl measure-l py-4 py-lg-5"><p class="testbar"><strong>Test mode.</strong> This is a simulated order. Nothing was charged and no email was sent.</p>
  <h1>${head}</h1>${o.note ? `<p class="testbar">${esc(o.note)}</p>` : ''}
  <dl class="co-tot"><dt>Order number</dt><dd>${esc(o.id)}</dd><dt>Payment status</dt><dd><strong>${{ unpaid: 'Not paid', pending: 'Pending', paid: 'Paid (test)', failed: 'Failed' }[ps]}</strong></dd><dt>Order status</dt><dd><strong>${{ confirmed: 'Confirmed', processing: 'Being prepared', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }[o.status] || 'Not confirmed yet'}</strong></dd>${o.shipping && (o.shipping.carrier || o.shipping.trackingNumber) ? `<dt>Courier</dt><dd>${esc(o.shipping.carrier || '')}</dd><dt>Tracking</dt><dd>${o.shipping.trackingUrl ? `<a href="${esc(o.shipping.trackingUrl)}" target="_blank" rel="noopener">${esc(o.shipping.trackingNumber || 'Track your parcel')}</a>` : esc(o.shipping.trackingNumber || '')}</dd>` : ''}</dl>
  <table class="otbl"><tbody>${o.items.map(i => `<tr><td>${esc(i.name)}<br><small class="muted">Size ${i.size}, qty ${i.qty}</small></td><td>${m(i.unit * i.qty)}</td></tr>`).join('')}
  <tr><td>Subtotal</td><td>${m(o.totals.sub)}</td></tr><tr><td>Shipping</td><td>${o.shippingPending ? 'To be confirmed' : m(o.totals.ship)}</td></tr><tr><td>Tax</td><td>${o.taxPending ? 'To be confirmed' : m(o.totals.tax)}</td></tr>
  <tr><td><strong>Total (${o.totals.cur}, test)</strong></td><td><strong>${fmt(o.totals.cur, o.totals.charge)}</strong></td></tr></tbody></table>
  <h2 class="h5 mt-4">${o.delivery === 'pickup' ? 'Store pickup' : 'Delivery address'}</h2><p>${esc(o.customer.name)}<br>${o.delivery === 'pickup' ? 'Collect from our Ahmedabad store' : `${esc(o.address.line)}, ${esc(o.address.city)}, ${esc(o.address.state)} ${esc(o.address.postal)}, ${esc(o.address.country)}`}<br>${esc(o.customer.email)}, ${esc(o.customer.mobile)}</p>
  <div class="d-flex flex-wrap gap-3 mt-4">
    ${ps === 'pending' ? '<button type="button" class="btn btn-gd" data-sim="paid">Test: mark payment received</button><button type="button" class="btn btn-ghost" data-sim="failed">Test: mark payment failed</button>' : ''}
    ${ps === 'failed' || ps === 'unpaid' ? '<button type="button" class="btn btn-gd" id="retry-pay">Try payment again</button>' : ''}
    <button type="button" class="btn btn-ghost" id="o-wa"><i class="bi bi-whatsapp" aria-hidden="true"></i> Message us about this order</button>
    <a class="link-gd align-self-center" href="#/orders" data-link>All test orders</a></div></div>`);
  node.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sim) { b.disabled = true; try { await settle(o, b.dataset.sim); render(); } catch (err) { b.disabled = false; toast(err.message || 'Couldn\u2019t update the payment. Please try again.'); } }
    else if (b.id === 'retry-pay') gateway(o);
    else if (b.id === 'o-wa') openWA(`Hello GULABDAS, I have a question about order ${o.id}. (Test order)`);
  });
  return { title: `Order ${o.id}`, desc: 'Your test order at GULABDAS.', node };
}
function ordersPage() {
  const l = orders();
  const node = el(`<div class="container-xl measure-l py-4 py-lg-5"><h1>Your test orders</h1><p class="testbar">${window.GD_API ? 'These are simulated orders. They are listed here from this browser, and the store team receives them too.' : 'These are simulated orders stored only in this browser.'}</p>
  ${l.length ? `<table class="otbl"><tbody>${l.map(o => `<tr><td><a href="#/order/${esc(o.id)}" data-link>${esc(o.id)}</a><br><small class="muted">${new Date(o.at).toLocaleString()}</small></td><td>${{ unpaid: 'Not paid', pending: 'Pending', paid: 'Paid (test)', failed: 'Failed' }[o.payment.status]}</td></tr>`).join('')}</tbody></table><p class="mt-4"><button type="button" class="btn btn-ghost" id="clear-orders">Delete all test orders</button></p>` : '<p>You have no test orders yet.</p>'}</div>`);
  const b = $('#clear-orders', node); if (b) b.onclick = () => { store.set('gd_orders', []); render(); };
  return { title: 'Your test orders', node };
}
document.addEventListener('submit', e => { if (e.target.id === 'co') { e.preventDefault(); placeOrder(e.target); } });
$('#gateway').addEventListener('click', async e => {
  const b = e.target.closest('[data-gw]'); if (!b) return;
  const o = orders().find(x => x.id === b.dataset.oid); if (!o) return;
  b.disabled = true;
  if (b.dataset.gw !== 'cancel') { try { await settle(o, b.dataset.gw); } catch (err) { b.disabled = false; return toast(err.message || 'Couldn\u2019t reach the payment service. Please try again.'); } }
  bootstrap.Modal.getInstance('#gateway')?.hide(); go('/order/' + o.id);
});

/* ---------- cart ---------- */
const saveCart = () => {
  store.set('gd_cart', S.cart);
  const n = S.cart.reduce((a, l) => a + l.qty, 0), c = $('#cart-count'); c.textContent = n; c.hidden = !n;
};
async function addToCart(id, size, qty) {
  try {
    const p = (await api('/products?ids=' + id)).items[0];           // live stock check before adding
    const line = S.cart.find(l => l.id === id && l.size === size), max = stockOf(p, size);
    if (max <= 0) return toast('Sorry, that size has just sold out.');
    if ((line ? line.qty : 0) + qty > max) return toast(`Only ${max} available in size ${size}.`);
    line ? line.qty += qty : S.cart.push({ id, size, qty });
    saveCart();
    $('#cart').classList.contains('show') ? renderCart() : bootstrap.Offcanvas.getOrCreateInstance('#cart').show();
  } catch { toast('Couldn\u2019t reach the store. Please try again.'); }
}
async function renderCart() {
  const body = $('#cart-body'), foot = $('#cart-foot');
  if (!S.cart.length) { body.innerHTML = '<div class="state sm"><p>Your cart is empty.</p></div>'; foot.innerHTML = ''; return; }
  body.innerHTML = '<div class="sk sk-h"></div>';
  let items;
  try { items = (await api('/products?ids=' + [...new Set(S.cart.map(l => l.id))].join(','))).items; }
  catch { body.innerHTML = '<p>Couldn\u2019t load your cart. Please try again.</p>'; foot.innerHTML = ''; return; }
  S.items = Object.fromEntries(items.map(p => [p.id, p]));
  const notes = [];
  S.cart = S.cart.filter(l => {
    const p = S.items[l.id], max = p ? stockOf(p, l.size) : 0;
    if (max <= 0) { notes.push(`${p ? p.name : 'An item'} (size ${l.size}) is no longer available and was removed.`); return false; }
    if (l.qty > max) { l.qty = max; notes.push(`${p.name} (size ${l.size}) was reduced to ${max}.`); }
    return true;
  });
  saveCart();
  const nh = notes.map(n => `<p class="note">${esc(n)}</p>`).join('');
  if (!S.cart.length) { body.innerHTML = nh + '<div class="state sm"><p>Your cart is empty.</p></div>'; foot.innerHTML = ''; return; }
  S.sub = 0;
  body.innerHTML = nh + S.cart.map((l, i) => {
    const p = S.items[l.id]; S.sub += p.price * l.qty;
    return `<div class="cline"><a class="cthumb" href="#/product/${esc(p.slug)}" data-link tabindex="-1" aria-hidden="true">${pic(p)}</a><div><a class="cname" href="#/product/${esc(p.slug)}" data-link>${esc(p.name)}</a>
    <label class="visually-hidden" for="cs${i}">Size</label><select id="cs${i}" class="form-select form-select-sm" data-i="${i}">${SIZES.filter(s => stockOf(p, s) > 0).map(s => `<option${s === l.size ? ' selected' : ''}>${s}</option>`).join('')}</select>
    <span class="qty sm"><button type="button" data-i="${i}" data-d="-1" aria-label="Decrease quantity">\u2212</button><span>${l.qty}</span><button type="button" data-i="${i}" data-d="1" aria-label="Increase quantity">+</button></span></div>
    <div class="text-end"><p class="price">${money(p.price * l.qty)}</p><button type="button" class="link-gd" data-rm="${i}">Remove</button></div></div>`;
  }).join('');
  foot.innerHTML = `<div class="d-flex justify-content-between mb-2"><span>Subtotal</span><strong>${money(S.sub)}</strong></div>
  <p class="small muted">Shipping and taxes are calculated at checkout. Prices are shown in ${MARKETS[S.country].cur} for reference; the currency charged is confirmed at checkout.</p>
  <a class="btn btn-gd w-100 mb-2" href="#/checkout" data-link>Checkout (test payments)</a>
  <button type="button" class="btn btn-ghost w-100" id="cart-wa"><i class="bi bi-whatsapp" aria-hidden="true"></i> Send as WhatsApp enquiry</button>
  <p class="small muted mt-2 mb-0">An enquiry is not an order: nothing is reserved or paid until GULABDAS confirms.</p>`;
}
const cartMessage = () => `Hello GULABDAS, I would like to enquire about these items:\n${S.cart.map((l, i) => `${i + 1}. ${S.items[l.id].name} | Size ${l.size} | Qty ${l.qty} | ${money(S.items[l.id].price * l.qty)}`).join('\n')}\nSubtotal (${MARKETS[S.country].cur}, for reference): ${money(S.sub)}\nCountry: ${S.country}\nThis is an enquiry, not a confirmed order.`;

/* ---------- wiring ---------- */
document.addEventListener('click', e => {
  const wa = e.target.closest('[data-wa]');
  if (wa) { e.preventDefault(); return openWA(wa.dataset.msg || 'Hello GULABDAS, I would like some help with shopping.'); }
  const a = e.target.closest('a[data-link]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); go(a.getAttribute('href').replace(/^#/, ''));
});
addEventListener('hashchange', () => { if (!location.hash || location.hash.startsWith('#/')) render(); });
$('#skip').addEventListener('click', e => { e.preventDefault(); view.focus(); });
$('#cart').addEventListener('show.bs.offcanvas', renderCart);
$('#cart').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rm != null) { S.cart.splice(+b.dataset.rm, 1); saveCart(); renderCart(); }
  else if (b.dataset.d) {
    const l = S.cart[+b.dataset.i], p = S.items[l.id], n = l.qty + +b.dataset.d, max = p ? stockOf(p, l.size) : l.qty;
    if (n < 1) return; if (n > max) return toast(`Only ${max} available in size ${l.size}.`);
    l.qty = n; saveCart(); renderCart();
  } else if (b.id === 'cart-wa') openWA(cartMessage());
});
$('#cart').addEventListener('change', e => {
  const i = e.target.dataset.i; if (i == null || e.target.tagName !== 'SELECT') return;
  const l = S.cart[i], ns = +e.target.value, other = S.cart.find((x, j) => j != i && x.id === l.id && x.size === ns);
  if (other) { other.qty = Math.min(other.qty + l.qty, stockOf(S.items[l.id], ns)); S.cart.splice(i, 1); } else l.size = ns;
  saveCart(); renderCart();
});
$('#search').addEventListener('submit', e => {
  e.preventDefault(); const v = $('#q').value.trim(); if (!v) return;
  bootstrap.Collapse.getOrCreateInstance('#searchbar', { toggle: false }).hide(); go('/shop?' + qs({ q: v }));
});
$('#searchbar').addEventListener('shown.bs.collapse', () => $('#q').focus());
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'ff') { e.preventDefault(); go(here().path + '?' + qs({ ...Object.fromEntries(new FormData(f)), flag: new URLSearchParams(here().search).get('flag') })); }
  else if (f.id === 'news') {
    e.preventDefault(); const out = $('.nmsg', f), btn = $('button', f); btn.disabled = true;
    try { await api('/newsletter', { method: 'POST', body: JSON.stringify({ email: f.email.value.trim(), consent: f.consent.checked }) }); f.reset(); out.textContent = window.GD_FIXTURE ? 'Thank you. (Demo only: no email service is connected yet, so nothing was saved.)' : 'Thank you. You are subscribed.'; }
    catch { out.textContent = 'We couldn\u2019t subscribe you just now. Please try again.'; }
    btn.disabled = false;
  }
});
let sgDone = false;
$('#sizeguide').addEventListener('show.bs.modal', async () => {
  if (sgDone) return; const b = $('#sg-body');
  try {
    const d = await api('/size-guide');
    b.innerHTML = d.rows?.length ? `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Size</th>${d.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${d.rows.map(r => `<tr><td>${r.size}</td>${r.in.map((v, i) => `<td>${esc(v)} in / ${esc(r.cm[i])} cm</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p>Our size chart is being prepared. Message us on WhatsApp and we will help you choose a size.</p>';
    sgDone = !!d.rows?.length;
  } catch { b.innerHTML = '<p>The size guide didn\u2019t load. Please try again.</p>'; }
});

function footer() {
  const c = S.cfg, st = c.store || {};
  $('#footer').innerHTML = `<div class="container-xl"><div class="row g-4"><div class="col-lg-3"><p class="brand mb-2">GULABDAS</p><p class="muted">Heritage Indian ethnic wear for children, from Ahmedabad.</p></div>
  <div class="col-12 col-md-6 col-lg-2"><details class="fcol"><summary><h2>Shop</h2></summary><ul class="flist"><li><a href="#/boys" data-link>Boys</a></li><li><a href="#/girls" data-link>Girls</a></li><li><a href="#/shop?flag=new" data-link>New arrivals</a></li><li><a href="#/shop?flag=best" data-link>Bestsellers</a></li><li><a href="#/our-story" data-link>Our story</a></li></ul></details></div>
  <div class="col-12 col-md-6 col-lg-3"><details class="fcol"><summary><h2>Visit and contact</h2></summary><address>${st.address ? esc(st.address) : 'Store address to be added'}${st.phone ? `<br>${esc(st.phone)}` : ''}${st.email ? `<br><a href="mailto:${esc(st.email)}">${esc(st.email)}</a>` : ''}</address></details></div>
  <div class="col-12 col-md-6 col-lg-2"><details class="fcol"><summary><h2>Connect</h2></summary><ul class="flist"><li><a href="#" data-wa>WhatsApp</a></li>${Object.entries(c.social || {}).filter(([, u]) => /^https?:\/\//.test(u)).map(([k, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(k[0].toUpperCase() + k.slice(1))}</a></li>`).join('')}</ul></details></div><div class="col-12 col-md-6 col-lg-2"><details class="fcol"><summary><h2>Legal</h2></summary><ul class="flist">${LEGAL_DOCS.map(([k, t]) => `<li><a href="#/legal/${k}" data-link>${t}</a></li>`).join('')}<li><a href="#/orders" data-link>Your test orders</a></li></ul></details></div></div>
  <p class="legal">\u00a9 ${new Date().getFullYear()} GULABDAS. All rights reserved. Payments on this site are in test mode.</p></div>`;
  wireFooter();
}
/* Phones: the four link groups are collapsed accordions. Tablet and desktop: always open, headings are plain text. */
const footerMQ = matchMedia('(max-width: 767.98px)');
let footerWired = false;
function wireFooter() {
  const sync = () => $$('#footer .fcol').forEach(d => { d.open = !footerMQ.matches; $('summary', d).tabIndex = footerMQ.matches ? 0 : -1; });
  sync();
  if (footerWired) return; footerWired = true;
  footerMQ.addEventListener('change', sync);
  $('#footer').addEventListener('click', e => {
    const sum = e.target.closest('summary'); if (sum && !footerMQ.matches) { e.preventDefault(); return; }       // no toggling on desktop
    const link = e.target.closest('a'); if (link && footerMQ.matches) { const d = link.closest('details'); if (d) d.open = false; }   // tidy up after following a link
  });
}
async function boot() {
  try { [S.cfg, S.tax] = await Promise.all([api('/settings'), api('/taxonomy')]); }
  catch { fail(boot); return; }
  $('#nav-collections').innerHTML = S.tax.collections.map(c => `<li><a class="dropdown-item" href="#/collections/${esc(c.slug)}" data-link>${esc(c.name)}</a></li>`).join('');
  footer(); saveCart();
  const sel = $('#country'); sel.value = S.country;
  sel.onchange = () => { S.country = sel.value; store.set('gd_country', S.country); render(); if ($('#cart').classList.contains('show')) renderCart(); };
  render();
}
/* the few helpers the optional account module (account.js) needs */
window.GD_APP = { el, $, esc, toast, fmt, here, render, COUNTRY, POSTAL, S };
boot();
})();
