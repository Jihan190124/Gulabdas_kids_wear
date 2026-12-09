import { live, productsOf, totalStock, stockMap } from './data.js';
import { setStatus, deleteProduct } from './ops.js';
import { $, $$, esc, rupees, badge, PRODUCT_STATUS, imgSrc, toast, confirmDialog, stateHTML, errorHTML, debounce } from './ui.js';

export function productsList(main, { user }) {
  main.innerHTML = `<div class="pg-head"><h1 class="page-title">Products</h1><a class="btn btn-gd" href="#/products/new"><i class="bi bi-plus-lg" aria-hidden="true"></i> Add product</a></div>
  <div class="filters" role="search">
    <label class="visually-hidden" for="pf-q">Search products</label><input id="pf-q" class="form-control" type="search" placeholder="Search by name">
    <label class="visually-hidden" for="pf-s">Status</label><select id="pf-s" class="form-select"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></select>
    <label class="visually-hidden" for="pf-g">Gender</label><select id="pf-g" class="form-select"><option value="">Boys and girls</option><option value="boys">Boys</option><option value="girls">Girls</option></select>
  </div><div id="plist" aria-busy="true"></div>`;
  const box = $('#plist', main); let data = null;
  const draw = () => {
    if (!data) return;
    const q = $('#pf-q', main).value.trim().toLowerCase(), s = $('#pf-s', main).value, g = $('#pf-g', main).value;
    const rows = data.prods.filter(p => (!q || p.name.toLowerCase().includes(q)) && (!s || p.status === s) && (!g || p.gender === g));
    box.removeAttribute('aria-busy');
    if (!data.prods.length) { box.innerHTML = stateHTML('No products yet', 'Add your first outfit to see it on the store.', '<a class="btn btn-gd" href="#/products/new">Add a product</a>'); return; }
    if (!rows.length) { box.innerHTML = stateHTML('No products match', 'Clear a filter or try a different search.'); return; }
    box.innerHTML = `<table class="tbl stack"><thead><tr><th>Product</th><th>Status</th><th>Price</th><th>Stock</th><th class="r">Actions</th></tr></thead><tbody>${rows.map(p => {
      const st = totalStock(data.inv[p.id]), cover = p.images[0];
      return `<tr data-id="${esc(p.id)}"><td class="nolabel"><div class="pname">${cover ? `<img class="thumb" src="${esc(imgSrc(cover.url))}" alt="">` : '<span class="thumb"></span>'}<div><b>${esc(p.name)}</b><br><small class="muted">${p.gender === 'boys' ? 'Boys' : 'Girls'}${p.isFeatured ? ', featured' : ''}${p.isBestseller ? ', bestseller' : ''}</small></div></div></td>
      <td data-l="Status">${badge(PRODUCT_STATUS[p.status] || [p.status, 'mute'])}</td>
      <td data-l="Price">${rupees(p.price)}${p.originalPrice > p.price ? ` <s class="was">${rupees(p.originalPrice)}</s>` : ''}</td>
      <td data-l="Stock">${st === 0 ? badge(['Sold out', 'bad']) : `${st} pcs`}</td>
      <td class="nolabel"><div class="rowact"><a class="link-gd" href="#/products/${esc(p.id)}">Edit</a>
        ${p.status === 'published' ? '<button class="link-gd" data-act="draft" type="button">Unpublish</button>' : '<button class="link-gd" data-act="published" type="button">Publish</button>'}
        ${p.status === 'archived' ? '' : '<button class="link-gd" data-act="archived" type="button">Archive</button>'}
        <button class="link-gd danger" data-act="delete" type="button">Delete</button></div></td></tr>`;
    }).join('')}</tbody></table>`;
  };
  ['input', 'change'].forEach(ev => $$('#pf-q,#pf-s,#pf-g', main).forEach(el => el.addEventListener(ev, debounce(draw, 120))));
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b || !data) return;
    const p = data.prods.find(x => x.id === b.closest('tr').dataset.id); if (!p) return;
    const act = b.dataset.act; b.disabled = true;
    try {
      if (act === 'delete') {
        if (await confirmDialog(`Delete “${p.name}”?`, 'This removes the product, its stock and its photographs for good. To keep it but hide it, archive it instead.', 'Delete product')) { await deleteProduct(p, user); toast('Product deleted.'); }
      } else if (act === 'published' && !p.images.length) toast('Add at least one photograph before publishing.');
      else if (act === 'archived' && !(await confirmDialog(`Archive “${p.name}”?`, 'It will disappear from the store but stay here, and you can publish it again later.', 'Archive'))) { /* cancelled */ }
      else { await setStatus(p, act, user); toast({ published: 'Published. It is now on the store.', draft: 'Moved to draft. It is no longer on the store.', archived: 'Archived.' }[act]); }
    } catch (err) { console.error(err); toast('That did not save. Check your connection and try again.'); }
    b.disabled = false;
  });
  return live({ products: 'admin/products', inventory: 'inventory' }, v => {
    data = { prods: productsOf(v.products).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)), inv: v.inventory || {} }; draw();
  }, e => { box.innerHTML = errorHTML(e); });
}
