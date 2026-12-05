/* GULABDAS storefront, Phase 1. One file by design; sections: util, products, router, views, cart, wiring.
   Every product, price and stock figure comes from /api. The cart stores only ids, sizes and quantities. */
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
const stockOf = (p, size) => p.sizes?.find(s => s.size === size)?.stock ?? 0;
const totalStock = p => (p.sizes || []).reduce((a, s) => a + s.stock, 0);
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
const routes = [
  [/^\/$/, () => home()],
  [/^\/shop\/?$/, () => shop({})],
  [/^\/(boys|girls)\/?$/, m => shop({ gender: m[1] })],
  [/^\/collections\/([\w-]+)\/?$/, m => shop({ collection: m[1] })],
  [/^\/product\/([\w-]+)\/?$/, m => product(m[1])],
  [/^\/our-story\/?$/, () => story()]
];
let navId = 0;
async function render() {
  const id = ++navId, path = here().path;
  $$('.navbar .nav-link[href]').forEach(a => a.getAttribute('href') === '#' + path ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  loading();
  const hit = routes.map(([re, fn]) => [re.exec(path), fn]).find(([m]) => m);
  let res;
  try { res = hit ? await hit[1](hit[0]) : { title: 'Page not found', node: el(empty('Page not found', 'The page you were looking for doesn\u2019t exist.')) }; }
  catch (e) { if (id === navId) fail(render); return; }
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
  return { title: p.name, desc: String(p.description || '').slice(0, 155), node };
}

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
  <button type="button" class="btn btn-gd w-100" id="cart-wa"><i class="bi bi-whatsapp" aria-hidden="true"></i> Send as WhatsApp enquiry</button>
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
    try { await api('/newsletter', { method: 'POST', body: JSON.stringify({ email: f.email.value.trim(), consent: f.consent.checked }) }); f.reset(); out.textContent = 'Thank you. You are subscribed.'; }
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
  $('#footer').innerHTML = `<div class="container-xl"><div class="row g-4"><div class="col-lg-4"><p class="brand mb-2">GULABDAS</p><p class="muted">Heritage Indian ethnic wear for children, from Ahmedabad.</p></div>
  <div class="col-6 col-lg-2"><h2>Shop</h2><ul class="flist"><li><a href="#/boys" data-link>Boys</a></li><li><a href="#/girls" data-link>Girls</a></li><li><a href="#/shop?flag=new" data-link>New arrivals</a></li><li><a href="#/shop?flag=best" data-link>Bestsellers</a></li><li><a href="#/our-story" data-link>Our story</a></li></ul></div>
  <div class="col-6 col-lg-3"><h2>Visit and contact</h2><address>${st.address ? esc(st.address) : 'Store address to be added'}${st.phone ? `<br>${esc(st.phone)}` : ''}${st.email ? `<br><a href="mailto:${esc(st.email)}">${esc(st.email)}</a>` : ''}</address></div>
  <div class="col-lg-3"><h2>Connect</h2><ul class="flist"><li><a href="#" data-wa>WhatsApp</a></li>${Object.entries(c.social || {}).filter(([, u]) => /^https?:\/\//.test(u)).map(([k, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(k[0].toUpperCase() + k.slice(1))}</a></li>`).join('')}</ul></div></div>
  <p class="legal">\u00a9 ${new Date().getFullYear()} GULABDAS. All rights reserved.</p></div>`;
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
boot();
})();
