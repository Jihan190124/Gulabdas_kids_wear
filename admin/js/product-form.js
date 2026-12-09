/* Add / edit a product: details, photographs, size-wise stock, draft or publish. */
import { db, D, CLOUD } from './firebase.js';
import { once, taxonomy, productsOf, stockMap, list } from './data.js';
import { saveProduct, deleteProduct } from './ops.js';
import { $, $$, esc, slugify, toPaise, fromPaise, rupees, badge, PRODUCT_STATUS, imgSrc, toast, confirmDialog, errorHTML } from './ui.js';

const HOSTED = !!(CLOUD.cloudName && CLOUD.uploadPreset), MAX_PHOTOS = 8, ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

/* Photographs are hosted on Cloudinary (unsigned upload preset from firebase-config.js); only the link is saved in the database. */
const upload = (blob, onPct) => new Promise((resolve, reject) => {
  const fd = new FormData(); fd.append('file', blob); fd.append('upload_preset', CLOUD.uploadPreset); fd.append('folder', 'gulabdas/products');
  const x = new XMLHttpRequest(); x.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD.cloudName)}/image/upload`);
  x.upload.onprogress = e => { if (e.lengthComputable) onPct(Math.round(100 * e.loaded / e.total)); };
  x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch { /* handled below */ } x.status < 300 && j.secure_url ? resolve(j) : reject(new Error((j.error && j.error.message) || 'Upload failed')); };
  x.onerror = () => reject(new Error('No connection')); x.send(fd);
});

/* Shrink big phone/camera photos before upload (max 1600px, JPEG). GIFs are kept as they are. */
async function prepare(file) {
  if (file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 1.5e6 && file.type === 'image/jpeg') return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86))) || file;
}

export async function productForm(main, { user }, id) {
  const isNew = !id;
  let tax, existing, inv, all;
  try {
    [tax, existing, inv, all] = await Promise.all([taxonomy(), id ? once(`admin/products/${id}`) : null, id ? once(`inventory/${id}`) : null, once('admin/products')]);
  } catch (e) { main.innerHTML = errorHTML(e); return; }
  if (id && !existing) { main.innerHTML = '<div class="state sm"><h1 class="page-title">Product not found</h1><p><a class="link-gd" href="#/products">Back to products</a></p></div>'; return; }
  if (isNew) id = db.ref('admin/products').push().key;

  const th = Number((await once('settings/public/lowStockThreshold')) ?? 3);
  const doc = existing || { status: 'draft', gender: '', collections: [], isNew: true, createdAt: Date.now() };
  const st = {
    images: list(doc.images).map(i => ({ url: i.url, path: i.path || '', alt: i.alt || '' })),   // { url, path, alt, busy?, pct? }
    saved: false, dirty: false, slugTouched: !isNew
  };
  const original = stockMap(inv);                                            // size -> qty as loaded
  const otherSlugs = new Set(productsOf(all).filter(p => p.id !== id).map(p => p.slug));
  const status = doc.status || 'draft';

  main.innerHTML = `<div class="pg-head"><div><a class="link-gd" href="#/products">&larr; Products</a><h1 class="page-title mt-2">${isNew ? 'Add product' : esc(doc.name)}</h1></div>
    <div class="d-flex gap-2 align-items-center">${isNew ? '' : badge(PRODUCT_STATUS[status] || [status, 'mute'])}${status === 'published' ? `<a class="link-gd" href="../#/product/${esc(doc.slug)}" target="_blank" rel="noopener">View on store</a>` : ''}</div></div>
  <form id="pf" class="pf" novalidate>
    <div id="pf-err" class="err" role="alert" tabindex="-1"></div>
    <section class="panel"><fieldset><legend>Details</legend><div class="fgrid">
      <div class="wide"><label class="flabel" for="f-name">Name</label><input class="form-control" id="f-name" maxlength="120" value="${esc(doc.name)}" required></div>
      <div class="wide"><label class="flabel" for="f-slug">Web address</label><input class="form-control" id="f-slug" maxlength="120" value="${esc(doc.slug)}" required><p class="hint">Used in the product link. Created from the name; change it only if you must, as old links stop working.</p></div>
      <div class="wide"><label class="flabel" for="f-desc">Description</label><textarea class="form-control" id="f-desc" rows="4" maxlength="4000">${esc(doc.description)}</textarea></div>
      <div><label class="flabel" for="f-fabric">Fabric</label><input class="form-control" id="f-fabric" maxlength="300" value="${esc(doc.fabric)}" placeholder="For example: silk blend with cotton lining"></div>
      <div><label class="flabel" for="f-care">Care</label><input class="form-control" id="f-care" maxlength="300" value="${esc(doc.care)}" placeholder="For example: dry clean only"></div>
    </div></fieldset></section>

    <section class="panel"><fieldset><legend>Category and occasion</legend><div class="fgrid">
      <div><span class="flabel" id="g-l">Gender</span><div class="checks" role="radiogroup" aria-labelledby="g-l">
        <div class="form-check"><input class="form-check-input" type="radio" name="gender" id="g-b" value="boys"${doc.gender === 'boys' ? ' checked' : ''}><label class="form-check-label" for="g-b">Boys</label></div>
        <div class="form-check"><input class="form-check-input" type="radio" name="gender" id="g-g" value="girls"${doc.gender === 'girls' ? ' checked' : ''}><label class="form-check-label" for="g-g">Girls</label></div></div></div>
      <div><label class="flabel" for="f-cat">Category</label><select class="form-select" id="f-cat"></select></div>
      <div class="wide"><span class="flabel" id="o-l">Occasions</span><div class="checks" role="group" aria-labelledby="o-l">${tax.collections.map(c => `<div class="form-check"><input class="form-check-input" type="checkbox" name="occ" id="oc-${esc(c.slug)}" value="${esc(c.slug)}"${list(doc.collections).includes(c.slug) ? ' checked' : ''}><label class="form-check-label" for="oc-${esc(c.slug)}">${esc(c.name)}</label></div>`).join('')}</div></div>
    </div></fieldset></section>

    <section class="panel"><fieldset><legend>Price</legend><div class="fgrid">
      <div><label class="flabel" for="f-price">Price (₹)</label><input class="form-control" id="f-price" type="number" min="0" step="0.01" inputmode="decimal" value="${fromPaise(doc.originalPrice > doc.price ? doc.originalPrice : doc.price)}" required></div>
      <div><label class="flabel" for="f-disc">Discounted price (₹), optional</label><input class="form-control" id="f-disc" type="number" min="0" step="0.01" inputmode="decimal" value="${fromPaise(doc.originalPrice > doc.price ? doc.price : null)}"><p class="hint">If set, customers see this price with the full price crossed out.</p></div>
    </div></fieldset></section>

    <section class="panel"><fieldset><legend>Show on the store as</legend><div class="checks">
      <div class="form-check"><input class="form-check-input" type="checkbox" id="f-new"${doc.isNew ? ' checked' : ''}><label class="form-check-label" for="f-new">New arrival</label></div>
      <div class="form-check"><input class="form-check-input" type="checkbox" id="f-best"${doc.isBestseller ? ' checked' : ''}><label class="form-check-label" for="f-best">Bestseller</label></div>
      <div class="form-check"><input class="form-check-input" type="checkbox" id="f-feat"${doc.isFeatured ? ' checked' : ''}><label class="form-check-label" for="f-feat">Featured (listed first)</label></div></div></fieldset></section>

    <section class="panel"><fieldset><legend>Photographs</legend>
      ${HOSTED ? `<div class="drop"><label class="btn btn-ghost mb-0" for="f-files"><i class="bi bi-upload" aria-hidden="true"></i> Add photographs</label><input id="f-files" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden>
        <p class="hint mb-0 mt-2">Up to ${MAX_PHOTOS}. Portrait photos (4:5) look best. The first one is the cover. Large photos are shrunk automatically.</p></div>`
        : '<div class="err" role="alert" style="display:block">Photo hosting is not set up yet. Add your Cloudinary cloud name and upload preset to <code>firebase-config.js</code> (steps are in <code>README-ADMIN.md</code>), then reload this page.</div>'}
      <div id="imgs" class="imgs"></div></fieldset></section>

    <section class="panel"><fieldset><legend>Stock by size</legend>
      <p class="hint">Each size is counted on its own. Leave a size empty if you do not make it; enter 0 for sold out. Only sizes you change are saved, so a sale made while this page is open is not overwritten.</p>
      <div class="d-flex flex-wrap gap-2 align-items-end my-3"><div><label class="flabel m-0" for="f-all">Set every size to</label><input id="f-all" class="form-control" type="number" min="0" max="99999" style="width:7rem"></div>
        <button type="button" class="btn btn-ghost" id="all-set">Apply</button><button type="button" class="btn btn-ghost" id="all-clr">Clear all</button><span class="ms-auto" id="tot" aria-live="polite"></span></div>
      <div class="sgrid" id="sgrid">${D.SIZES.map(s => `<div><label for="sz${s}">Size ${s}</label><input class="form-control" id="sz${s}" data-size="${s}" type="number" min="0" max="99999" step="1" inputmode="numeric" value="${original[s] ?? ''}"></div>`).join('')}</div></fieldset></section>

    <div class="actbar">${status === 'published'
      ? '<button class="btn btn-gd" type="button" data-to="published">Save changes</button><button class="btn btn-ghost" type="button" data-to="draft">Unpublish (save as draft)</button>'
      : '<button class="btn btn-gd" type="button" data-to="published">Publish</button><button class="btn btn-ghost" type="button" data-to="draft">Save draft</button>'}
      ${!isNew && status !== 'archived' ? '<button class="btn btn-ghost" type="button" data-to="archived">Archive</button>' : ''}
      <span class="sp"></span><a class="link-gd" href="#/products" id="cancel">Cancel</a>
      ${isNew ? '' : '<button class="link-gd danger" type="button" id="del">Delete product</button>'}</div>
  </form>`;

  const form = $('#pf', main), err = $('#pf-err', main), grid = $('#imgs', main);
  const q = s => $(s, main), v = s => q(s).value.trim();
  const dirty = () => { st.dirty = true; };
  form.addEventListener('input', dirty);
  window.onbeforeunload = () => st.dirty && !st.saved ? true : undefined;

  /* category list follows gender */
  const fillCats = () => {
    const g = (form.querySelector('[name=gender]:checked') || {}).value, keep = q('#f-cat').value || doc.category;
    q('#f-cat').innerHTML = `<option value="">${g ? 'Choose a category' : 'Choose gender first'}</option>` + tax.categories.filter(c => c.gender === g).map(c => `<option value="${esc(c.slug)}"${c.slug === keep ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
  };
  fillCats(); $$('[name=gender]', form).forEach(r => r.addEventListener('change', fillCats));
  q('#f-name').addEventListener('input', () => { if (!st.slugTouched) q('#f-slug').value = slugify(q('#f-name').value); });
  q('#f-slug').addEventListener('input', () => { st.slugTouched = true; });

  /* photographs */
  const drawImgs = () => {
    grid.innerHTML = st.images.length ? st.images.map((im, i) => `<div class="itile" data-i="${i}">
      ${im.busy ? `<div class="ph0">Uploading ${im.pct || 0}%</div>` : `<img src="${esc(imgSrc(im.url))}" alt="">`}
      <label class="visually-hidden" for="alt${i}">Description of photograph ${i + 1}</label><input class="form-control" id="alt${i}" data-alt="${i}" value="${esc(im.alt)}" placeholder="Short description" maxlength="200"${im.busy ? ' disabled' : ''}>
      <div class="acts"><span class="cover">${i === 0 ? 'Cover' : ''}</span><span><button type="button" data-mv="-1" aria-label="Move earlier"${i === 0 || im.busy ? ' disabled' : ''}>&larr;</button><button type="button" data-mv="1" aria-label="Move later"${i === st.images.length - 1 || im.busy ? ' disabled' : ''}>&rarr;</button><button type="button" data-rm aria-label="Remove photograph ${i + 1}"${im.busy ? ' disabled' : ''}><i class="bi bi-trash" aria-hidden="true"></i></button></span></div></div>`).join('')
      : '<p class="hint">No photographs yet. Drafts can be saved without them, but a published product needs at least one.</p>';
  };
  drawImgs();
  grid.addEventListener('input', e => { const i = e.target.dataset.alt; if (i != null) st.images[i].alt = e.target.value; });
  grid.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const i = +b.closest('.itile').dataset.i;
    if (b.dataset.mv) { const j = i + +b.dataset.mv; [st.images[i], st.images[j]] = [st.images[j], st.images[i]]; }
    else if ('rm' in b.dataset) st.images.splice(i, 1);
    dirty(); drawImgs();
  });
  if (HOSTED) q('#f-files').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) {
      if (st.images.length >= MAX_PHOTOS) { toast(`A product can have up to ${MAX_PHOTOS} photographs.`); break; }
      if (!ALLOWED.includes(f.type)) { toast(`${f.name} is not a supported image (use JPG, PNG, WebP, GIF or AVIF).`); continue; }
      if (f.size > 25e6) { toast(`${f.name} is too large (limit 25 MB).`); continue; }
      const tile = { url: '', path: '', alt: '', busy: true, pct: 0 }; st.images.push(tile); drawImgs();
      try {
        const blob = await prepare(f);
        if (blob.size >= 9.5 * 1024 * 1024) throw new Error('too large');
        const r = await upload(blob, pct => { tile.pct = pct; drawImgs(); });
        tile.url = r.secure_url; tile.path = r.public_id || ''; tile.busy = false; dirty();
      } catch (er) { console.error(er); st.images = st.images.filter(x => x !== tile); toast(`Could not upload ${f.name}: ${er.message}.`); }
      drawImgs();
    }
  });

  /* stock grid */
  const sizeInputs = $$('[data-size]', form);
  const paint = () => {
    let t = 0;
    sizeInputs.forEach(i => { const n = i.value === '' ? null : Math.max(0, Math.floor(+i.value) || 0), s = +i.dataset.size;
      t += n || 0; i.classList.toggle('low', n != null && n >= 1 && n <= th); i.classList.toggle('zero', n === 0); i.classList.toggle('chg', (n == null ? '' : String(n)) !== (original[s] == null ? '' : String(original[s]))); });
    q('#tot').textContent = `${t} piece${t === 1 ? '' : 's'} in total`;
  };
  paint(); form.addEventListener('input', e => { if (e.target.dataset.size) paint(); });
  q('#all-set').onclick = () => { const n = q('#f-all').value; if (n === '' || +n < 0) return toast('Enter a quantity first.'); sizeInputs.forEach(i => { i.value = Math.floor(+n); }); dirty(); paint(); };
  q('#all-clr').onclick = () => { sizeInputs.forEach(i => { i.value = ''; }); dirty(); paint(); };

  /* validate and save */
  const collect = to => {
    const errs = [], g = (form.querySelector('[name=gender]:checked') || {}).value;
    const name = v('#f-name'), slug = v('#f-slug'), cat = q('#f-cat').value, mrp = toPaise(q('#f-price').value), disc = q('#f-disc').value.trim() === '' ? null : toPaise(q('#f-disc').value);
    if (name.length < 2) errs.push('Enter the product name.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) errs.push('The web address can only contain lowercase letters, numbers and single hyphens.');
    else if (otherSlugs.has(slug)) errs.push('Another product already uses that web address. Change it slightly.');
    if (!g) errs.push('Choose Boys or Girls.');
    if (!cat || !tax.categories.some(c => c.slug === cat && c.gender === g)) errs.push('Choose a category that matches the gender.');
    if (mrp == null || mrp <= 0) errs.push('Enter a price above zero.');
    if (disc != null && (disc <= 0 || mrp == null || disc >= mrp)) errs.push('The discounted price must be above zero and lower than the price.');
    if (st.images.some(i => i.busy)) errs.push('Wait for the photographs to finish uploading.');
    if (to === 'published' && !st.images.length) errs.push('Add at least one photograph before publishing.');
    const stockChanges = {};
    sizeInputs.forEach(i => { const s = +i.dataset.size, raw = i.value.trim();
      if (raw !== '' && !(Number.isInteger(+raw) && +raw >= 0 && +raw <= 99999)) errs.push(`Size ${s}: stock must be a whole number from 0 to 99999.`);
      else if (raw !== '') { if (original[s] !== +raw) stockChanges[s] = +raw; }
      else if (original[s] != null) stockChanges[s] = 0;           // an emptied box means none left, not "delete the size"
    });
    if (errs.length) return { errs };
    const d = {
      name, slug, description: v('#f-desc'), gender: g, category: cat, collections: $$('[name=occ]:checked', form).map(c => c.value),
      images: st.images.map(i => ({ url: i.url, alt: i.alt.trim() || name, ...(i.path ? { path: i.path } : {}) })),
      price: disc != null ? disc : mrp, ...(disc != null ? { originalPrice: mrp } : {}),
      fabric: v('#f-fabric'), care: v('#f-care'), isNew: q('#f-new').checked, isBestseller: q('#f-best').checked, isFeatured: q('#f-feat').checked,
      status: to, createdAt: doc.createdAt || Date.now(),
      ...(to === 'published' ? { publishedAt: doc.publishedAt || Date.now() } : doc.publishedAt ? { publishedAt: doc.publishedAt } : {})
    };
    return { d, stockChanges };
  };
  const busy = on => $$('.actbar button', main).forEach(b => { b.disabled = on; });
  const verb = { published: isNew || status !== 'published' ? 'published' : 'updated', draft: 'saved as draft', archived: 'archived' };
  form.addEventListener('submit', e => e.preventDefault());
  $('.actbar', main).addEventListener('click', async e => {
    const b = e.target.closest('[data-to]'); if (!b) return;
    const to = b.dataset.to, { errs, d, stockChanges } = collect(to);
    if (errs) { err.innerHTML = errs.map(x => `<div>${esc(x)}</div>`).join(''); err.focus(); return; }
    err.innerHTML = ''; busy(true); const label = b.textContent; b.innerHTML = '<span class="spin"></span> Saving';
    try {
      const n = Object.keys(stockChanges).length;
      await saveProduct({ id, doc: d, stockChanges, user, summary: `${d.name} ${verb[to]}${n ? ` (stock changed for ${n} size${n === 1 ? '' : 's'})` : ''}` });
      st.saved = true; window.onbeforeunload = null;
      toast(to === 'published' ? (status === 'published' ? 'Changes saved. The store is up to date.' : 'Published. It is now on the store.') : to === 'draft' ? 'Saved as draft.' : 'Archived.');
      location.hash = '#/products';
    } catch (er) {
      console.error(er); busy(false); b.textContent = label;
      err.textContent = er && er.code === 'PERMISSION_DENIED' ? 'You do not have permission to save products. Sign out and in again, and check the admin account.' : 'That did not save. Check your connection and try again.'; err.focus();
    }
  });
  const del = q('#del');
  if (del) del.onclick = async () => {
    if (!(await confirmDialog(`Delete “${doc.name}”?`, 'This removes the product, its stock and its photographs for good. To keep it but hide it, archive it instead.', 'Delete product'))) return;
    try { await deleteProduct({ id, ...doc, images: list(doc.images) }, user); st.saved = true; window.onbeforeunload = null; toast('Product deleted.'); location.hash = '#/products'; }
    catch (er) { console.error(er); toast('Could not delete. Try again.'); }
  };

  return () => { window.onbeforeunload = null; };
}
