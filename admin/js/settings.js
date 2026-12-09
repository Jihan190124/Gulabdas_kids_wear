import { db, D } from './firebase.js';
import { once, taxonomy, productsOf, list } from './data.js';
import { $, $$, esc, slugify, toPaise, fromPaise, toast, confirmDialog, errorHTML } from './ui.js';

const LEGAL = [['legalName', 'Legal business name'], ['gstin', 'GSTIN'], ['grievanceName', 'Grievance officer name'], ['grievanceEmail', 'Grievance officer email'], ['grievancePhone', 'Grievance officer phone'],
  ['effectiveDate', 'Policies effective from'], ['jurisdiction', 'Court jurisdiction (city and state)'], ['returnDays', 'Return window (days)'], ['refundDays', 'Refund time (business days)'], ['deliveryDays', 'Typical delivery time (days)'], ['retention', 'Order records kept for'], ['paymentProvider', 'Payment provider name']];
const MK = [['IN', 'India', 'INR'], ['US', 'United States', 'USD'], ['CA', 'Canada', 'CAD']];

export async function settingsPage(main, { user }) {
  let s, tax;
  try { [s, tax] = await Promise.all([once('settings/public'), taxonomy()]); } catch (e) { main.innerHTML = errorHTML(e); return; }
  s = { ...D.settings, ...(s || {}) }; const L = s.legal || {}, store = s.store || {};
  const field = (id, label, val, attrs = '') => `<div><label class="flabel" for="${id}">${label}</label><input class="form-control" id="${id}" value="${esc(val)}" ${attrs}></div>`;
  main.innerHTML = `<div class="pg-head"><h1 class="page-title">Settings</h1></div>
  <form id="sf" novalidate><div id="sf-err" class="err" role="alert" tabindex="-1"></div>
    <section class="panel"><h2>Contact</h2><div class="fgrid">
      ${field('s-wa', 'WhatsApp number (with country code, digits only)', s.whatsapp, 'inputmode="numeric" placeholder="919876543210"')}
      ${field('s-email', 'Store email', store.email, 'type="email"')}${field('s-phone', 'Store phone', store.phone)}
      <div class="wide">${field('s-addr', 'Store address', store.address)}</div></div></section>
    <section class="panel"><h2>Currency, shipping and tax</h2>
      <p class="hint">Prices are stored in rupees. Other currencies are shown at the rate below. Leave shipping or tax empty to show “to be confirmed” at checkout.</p>
      <div class="fgrid">${field('r-USD', '1 INR in US dollars', s.rates?.USD, 'type="number" step="0.0001" min="0"')}${field('r-CAD', '1 INR in Canadian dollars', s.rates?.CAD, 'type="number" step="0.0001" min="0"')}</div>
      <div class="fgrid">${MK.map(([c, n]) => field('sh-' + c, `Shipping to ${n} (₹)`, fromPaise(s.shipping?.[c]), 'type="number" step="0.01" min="0"')).join('')}${MK.map(([c, n]) => field('tx-' + c, `Tax for ${n} (%)`, s.taxPercent?.[c] ?? '', 'type="number" step="0.01" min="0" max="100"')).join('')}</div></section>
    <section class="panel"><h2>Stock and payments</h2><div class="fgrid">
      ${field('s-low', 'Low-stock alert at this many pieces or fewer', s.lowStockThreshold ?? 3, 'type="number" min="0" max="99" step="1"')}
      <div><span class="flabel">Payments</span><div class="form-check"><input class="form-check-input" type="checkbox" id="s-test"${s.testMode !== false ? ' checked' : ''}><label class="form-check-label" for="s-test">Test mode (simulated payments)</label></div>
      <p class="hint">Switch off only after a real payment gateway is connected. While off, the current test checkout cannot complete orders.</p></div></div></section>
    <section class="panel"><h2>Legal page details</h2><p class="hint">These fill the highlighted blanks on the privacy, terms, shipping and returns pages. Have a lawyer review those pages before launch.</p>
      <div class="fgrid">${LEGAL.map(([k, l]) => field('l-' + k, l, L[k])).join('')}</div>
      <div class="form-check mt-3"><input class="form-check-input" type="checkbox" id="l-reviewed"${L.reviewed ? ' checked' : ''}><label class="form-check-label" for="l-reviewed">A lawyer has reviewed the legal pages (hides the draft notice)</label></div></section>
    <div class="actbar"><button class="btn btn-gd" id="sf-save" type="submit">Save settings</button></div></form>
  <section class="panel" id="taxp"><h2>Categories and occasions</h2><div id="tax"></div></section>`;

  const form = $('#sf', main), err = $('#sf-err', main), v = id => $('#' + id, main).value.trim();
  form.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    const wa = v('s-wa').replace(/\D/g, ''), errs = [], num = (id, label, min, max) => { const x = v(id); if (x === '') return null; const n = +x; if (!Number.isFinite(n) || n < min || n > max) errs.push(`${label} is not a valid number.`); return n; };
    if (v('s-wa') && (wa.length < 7 || wa.length > 15)) errs.push('Enter the WhatsApp number with country code, 7 to 15 digits.');
    const usd = num('r-USD', 'The USD rate', 0, 1000), cad = num('r-CAD', 'The CAD rate', 0, 1000), low = num('s-low', 'The low-stock level', 0, 99);
    const ship = {}, tax = {};
    MK.forEach(([c, n]) => { const x = v('sh-' + c); ship[c] = x === '' ? null : toPaise(x); if (x !== '' && (ship[c] == null || ship[c] < 0)) errs.push(`Shipping for ${n} is not a valid amount.`); tax[c] = num('tx-' + c, `Tax for ${n}`, 0, 100); });
    if (!usd || !cad) errs.push('Enter both exchange rates (above zero).');
    if (errs.length) { err.innerHTML = errs.map(x => `<div>${esc(x)}</div>`).join(''); err.focus(); return; }
    const up = { 'settings/public/whatsapp': wa, 'settings/public/store/email': v('s-email'), 'settings/public/store/phone': v('s-phone'), 'settings/public/store/address': v('s-addr'),
      'settings/public/rates/INR': 1, 'settings/public/rates/USD': usd, 'settings/public/rates/CAD': cad, 'settings/public/lowStockThreshold': low ?? 3,
      'settings/public/testMode': $('#s-test', main).checked, 'settings/public/legal/reviewed': $('#l-reviewed', main).checked };
    MK.forEach(([c]) => { up[`settings/public/shipping/${c}`] = ship[c]; up[`settings/public/taxPercent/${c}`] = tax[c]; });
    LEGAL.forEach(([k]) => { up[`settings/public/legal/${k}`] = v('l-' + k); });
    const btn = $('#sf-save', main); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Saving';
    try { await db.ref().update(up); toast('Settings saved.'); } catch (er) { console.error(er); err.textContent = 'That did not save. Check your connection and try again.'; err.focus(); }
    btn.disabled = false; btn.textContent = 'Save settings';
  });

  /* categories and occasions: saved immediately */
  const taxBox = $('#tax', main); let t = tax;
  const drawTax = () => {
    taxBox.innerHTML = `<div class="two"><div><h3 class="h5">Categories</h3>${['boys', 'girls'].map(g => `<p class="flabel mb-1">${g === 'boys' ? 'Boys' : 'Girls'}</p><ul class="list">${t.categories.filter(c => c.gender === g).map(c => `<li class="d-flex justify-content-between"><span>${esc(c.name)}</span><button class="link-gd danger" data-del-cat="${esc(c.slug)}" type="button">Remove</button></li>`).join('') || '<li class="muted">None</li>'}</ul>`).join('')}
        <form class="d-flex flex-wrap gap-2 mt-3" id="add-cat"><label class="visually-hidden" for="ac-g">Gender</label><select id="ac-g" class="form-select" style="width:auto"><option value="boys">Boys</option><option value="girls">Girls</option></select><label class="visually-hidden" for="ac-n">Category name</label><input id="ac-n" class="form-control" style="width:auto;flex:1" placeholder="New category" maxlength="60" required><button class="btn btn-ghost">Add</button></form></div>
      <div><h3 class="h5">Occasions</h3><ul class="list">${t.collections.map(c => `<li class="d-flex justify-content-between"><span>${esc(c.name)}</span><button class="link-gd danger" data-del-col="${esc(c.slug)}" type="button">Remove</button></li>`).join('') || '<li class="muted">None</li>'}</ul>
        <form class="d-flex flex-wrap gap-2 mt-3" id="add-col"><label class="visually-hidden" for="ao-n">Occasion name</label><input id="ao-n" class="form-control" style="width:auto;flex:1" placeholder="New occasion" maxlength="60" required><button class="btn btn-ghost">Add</button></form></div></div>`;
  };
  const refresh = async () => { t = await taxonomy(); drawTax(); };
  const ensureSeed = async () => { if (!t.seeded) { await db.ref('taxonomy').set({ categories: Object.fromEntries(t.categories.map(c => [c.slug, c])), collections: Object.fromEntries(t.collections.map(c => [c.slug, c])) }); t.seeded = true; } };
  drawTax();
  taxBox.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    try {
      await ensureSeed();
      if (f.id === 'add-cat') {
        const name = $('#ac-n', f).value.trim(), g = $('#ac-g', f).value, slug = `${g}-${slugify(name)}`;
        if (!slugify(name)) return toast('Enter a category name.'); if (t.categories.some(c => c.slug === slug)) return toast('That category already exists.');
        await db.ref(`taxonomy/categories/${slug}`).set({ gender: g, name, slug, order: Math.max(-1, ...t.categories.map(c => c.order ?? 0)) + 1 });
      } else {
        const name = $('#ao-n', f).value.trim(), slug = slugify(name);
        if (!slug) return toast('Enter an occasion name.'); if (t.collections.some(c => c.slug === slug)) return toast('That occasion already exists.');
        await db.ref(`taxonomy/collections/${slug}`).set({ name, slug, order: Math.max(-1, ...t.collections.map(c => c.order ?? 0)) + 1 });
      }
      toast('Saved.'); await refresh();
    } catch (er) { console.error(er); toast('That did not save. Try again.'); }
  });
  taxBox.addEventListener('click', async e => {
    const b = e.target.closest('[data-del-cat],[data-del-col]'); if (!b) return;
    const cat = b.dataset.delCat, slug = cat || b.dataset.delCol;
    try {
      const prods = productsOf(await once('admin/products')), used = prods.filter(p => cat ? p.category === slug : p.collections.includes(slug)).length;
      if (used) return toast(`${used} product${used === 1 ? ' uses' : 's use'} this. Move ${used === 1 ? 'it' : 'them'} to another ${cat ? 'category' : 'occasion'} first.`);
      if (!(await confirmDialog('Remove this?', 'It will no longer be offered when adding products.', 'Remove'))) return;
      await ensureSeed(); await db.ref(`taxonomy/${cat ? 'categories' : 'collections'}/${slug}`).remove(); toast('Removed.'); await refresh();
    } catch (er) { console.error(er); toast('That did not save. Try again.'); }
  });
}
