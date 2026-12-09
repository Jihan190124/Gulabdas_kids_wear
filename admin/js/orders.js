import { db } from './firebase.js';
import { live, list } from './data.js';
import { $, $$, esc, money, rupees, when, badge, ORDER_STATUS, PAYMENT_STATUS, stateHTML, errorHTML, toast, debounce } from './ui.js';

const STATUSES = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

/* Stock goes back on sale with increment transactions, so a sale happening at the same moment is never overwritten. */
async function returnStock(o) {
  const lines = [...(o.stockDeducted ? list(o.items) : []), ...(o.payment?.status !== 'paid' ? list(o.heldStock) : [])];
  for (const l of lines) await db.ref(`inventory/${l.id}/s${l.size}`).transaction(cur => (typeof cur === 'number' ? cur : 0) + l.qty);
  await db.ref(`orders/${o.id}`).update({ stockDeducted: false, heldStock: null });
}

/* Replaces the Cloud Function of a paid plan: the same checks, run from the admin's browser (the rules only let admins do this). */
async function updateOrder(o, { status, shipping, adminNote }) {   // the internal note is saved apart from the order, because customers can read their own orders
  if (!STATUSES.includes(status)) throw new Error('Unknown order status.');
  const url = (shipping.trackingUrl || '').trim();
  if (url && !/^https:\/\/\S{1,290}$/.test(url)) throw new Error('The tracking link must start with https://');
  if ((shipping.carrier || '').length > 60 || (shipping.trackingNumber || '').length > 80 || (adminNote || '').length > 1000) throw new Error('One of the fields is too long.');
  if (o.status === 'cancelled' && status !== 'cancelled') throw new Error('A cancelled order cannot be reopened.');
  if (['confirmed', 'processing', 'shipped', 'delivered'].includes(status) && o.payment?.status !== 'paid') throw new Error('Payment has not been received for this order.');
  const ref = db.ref(`orders/${o.id}`);
  if (status === 'cancelled' && o.status !== 'cancelled') {
    const claim = await ref.child('status').transaction(cur => (cur === 'cancelled' ? undefined : 'cancelled'));   // only one click can win
    if (claim.committed) await returnStock(o);
  }
  const sh = { ...(o.shipping || {}), carrier: (shipping.carrier || '').trim(), trackingNumber: (shipping.trackingNumber || '').trim(), trackingUrl: url };
  if (status === 'shipped' && !sh.shippedAt) sh.shippedAt = Date.now();
  await ref.update({ status, shipping: sh });
  await db.ref(`adminNotes/${o.id}`).set((adminNote || '').trim() || null);
}

export function ordersList(main) {
  main.innerHTML = `<div class="pg-head"><h1 class="page-title">Orders</h1></div>
  <div class="filters" role="search"><label class="visually-hidden" for="of-q">Search orders</label><input id="of-q" class="form-control" type="search" placeholder="Order number, name or email">
    <label class="visually-hidden" for="of-s">Order status</label><select id="of-s" class="form-select"><option value="">All statuses</option>${Object.entries(ORDER_STATUS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
  <div id="olist" aria-busy="true"></div>`;
  const box = $('#olist', main); let orders = null;
  const draw = () => {
    if (!orders) return;
    const q = $('#of-q', main).value.trim().toLowerCase(), s = $('#of-s', main).value;
    const rows = orders.filter(o => (!s || o.status === s) && (!q || `${o.id} ${o.customer?.name} ${o.customer?.email}`.toLowerCase().includes(q)));
    box.removeAttribute('aria-busy');
    if (!orders.length) { box.innerHTML = stateHTML('No orders yet', 'When a customer places an order it will appear here.'); return; }
    if (!rows.length) { box.innerHTML = stateHTML('No orders match', 'Clear the search or choose another status.'); return; }
    box.innerHTML = `<table class="tbl stack"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>${rows.map(o => `<tr>
      <td data-l="Order"><a href="#/orders/${esc(o.id)}"><b>${esc(o.id)}</b></a><br><small class="muted">${esc(when(o.at))}</small></td>
      <td data-l="Customer">${esc(o.customer?.name)}<br><small class="muted">${esc(o.address?.city)}, ${esc(o.address?.country)}</small></td>
      <td data-l="Items">${(o.items || []).reduce((a, i) => a + i.qty, 0)}</td><td data-l="Total">${money(o.totals?.cur, o.totals?.charge)}</td>
      <td data-l="Payment">${badge(PAYMENT_STATUS[o.payment?.status] || [o.payment?.status, 'mute'])}</td><td data-l="Status">${badge(ORDER_STATUS[o.status] || [o.status, 'mute'])}</td></tr>`).join('')}</tbody></table>`;
  };
  $$('#of-q,#of-s', main).forEach(el => ['input', 'change'].forEach(ev => el.addEventListener(ev, debounce(draw, 120))));
  return live({ orders: 'orders' }, v => { orders = Object.values(v.orders || {}).sort((a, b) => b.at - a.at); draw(); }, e => { box.innerHTML = errorHTML(e); });
}

export function orderDetail(main, ctx, id) {
  main.innerHTML = '<div id="od" aria-busy="true"></div>';
  const box = $('#od', main); let editing = false;
  return live({ order: `orders/${id}`, note: `adminNotes/${id}` }, ({ order: o, note }) => {
    box.removeAttribute('aria-busy');
    if (!o) { box.innerHTML = `<div class="state sm"><h1 class="page-title">Order not found</h1><p><a class="link-gd" href="#/orders">Back to orders</a></p></div>`; return; }
    if (editing) return;                                   // do not wipe what the administrator is typing; the next save refreshes everything
    const cur = o.totals?.cur, paid = o.payment?.status === 'paid', cancelled = o.status === 'cancelled', sh = o.shipping || {};
    const allowed = k => cancelled ? k === 'cancelled' : (k === 'pending_payment' ? !paid && o.status === 'pending_payment' : k === 'cancelled' || paid);
    const ship = o.delivery === 'pickup' ? 'Collect from the Ahmedabad store' : `${o.address?.line}, ${o.address?.city}, ${o.address?.state} ${o.address?.postal}, ${o.address?.country}`;
    const line = n => money(cur, Math.round(n * (o.totals?.fx || 1)));
    box.innerHTML = `<div class="pg-head"><div><a class="link-gd" href="#/orders">&larr; Orders</a><h1 class="page-title mt-2">Order ${esc(o.id)}</h1><small class="muted">${esc(when(o.at))}</small></div>
      <div class="d-flex gap-2">${badge(PAYMENT_STATUS[o.payment?.status] || [o.payment?.status, 'mute'])}${badge(ORDER_STATUS[o.status] || [o.status, 'mute'])}</div></div>
    ${o.note ? `<p class="testbar">${esc(o.note)}</p>` : ''}
    <div class="two">
      <div>
        <section class="panel"><h2>Items</h2><table class="tbl"><tbody>${(o.items || []).map(i => `<tr><td><a href="#/products/${esc(i.id)}">${esc(i.name)}</a><br><small class="muted">Size ${i.size}, quantity ${i.qty}, ${rupees(i.unit)} each</small></td><td class="r">${line(i.unit * i.qty)}</td></tr>`).join('')}
          <tr><td>Subtotal</td><td class="r">${line(o.totals?.sub)}</td></tr><tr><td>Shipping</td><td class="r">${o.shippingPending ? 'To be confirmed' : line(o.totals?.ship)}</td></tr><tr><td>Tax</td><td class="r">${o.taxPending ? 'To be confirmed' : line(o.totals?.tax)}</td></tr>
          <tr><td><b>Total charged (${esc(cur)})</b></td><td class="r"><b>${money(cur, o.totals?.charge)}</b></td></tr></tbody></table></section>
        <section class="panel"><h2>Customer and delivery</h2><dl class="kv"><dt>Name</dt><dd>${esc(o.customer?.name)}</dd><dt>Email</dt><dd><a href="mailto:${esc(o.customer?.email)}">${esc(o.customer?.email)}</a></dd><dt>Account</dt><dd>${o.uid ? 'Signed-in customer' : 'Guest checkout'}</dd><dt>Mobile</dt><dd><a href="tel:${esc(o.customer?.mobile)}">${esc(o.customer?.mobile)}</a></dd><dt>Delivery</dt><dd>${esc(ship)}</dd></dl></section>
        <section class="panel"><h2>Payment</h2><dl class="kv"><dt>Status</dt><dd>${badge(PAYMENT_STATUS[o.payment?.status] || [o.payment?.status, 'mute'])}</dd><dt>Provider</dt><dd>${o.payment?.provider === 'mock' ? 'Test gateway (simulated)' : esc(o.payment?.provider)}</dd>${o.payment?.ref ? `<dt>Reference</dt><dd>${esc(o.payment.ref)}</dd>` : ''}${o.payment?.at ? `<dt>Updated</dt><dd>${esc(when(o.payment.at))}</dd>` : ''}<dt>Stock</dt><dd>${o.stockDeducted ? 'Deducted' : cancelled ? 'Returned to stock' : 'Not deducted yet'}</dd></dl>
          ${(cancelled && o.stockDeducted) || (o.heldStock && !paid) ? `<p class="err mt-3" style="display:block">${cancelled && o.stockDeducted ? 'This order is cancelled but its stock has not been returned yet.' : 'A payment failed part-way and is still holding stock: ' + list(o.heldStock).map(h => `${esc(h.name)} (size ${h.size} x ${h.qty})`).join(', ') + '.'} <button type="button" class="link-gd" id="o-return">Return the stock now</button></p>` : ''}
          ${Math.round(o.totals?.sub || 0) !== list(o.items).reduce((a, i) => a + i.unit * i.qty, 0) ? '<p class="err mt-3" style="display:block">The subtotal saved with this order does not match its items. Check it before shipping.</p>' : ''}</section>
      </div>
      <form id="of" class="panel" novalidate><h2>Fulfilment</h2><div id="of-err" class="err" role="alert" tabindex="-1"></div>
        <label class="flabel" for="o-st">Order status</label><select id="o-st" class="form-select"${cancelled ? ' disabled' : ''}>${Object.entries(ORDER_STATUS).map(([k, [l]]) => `<option value="${k}"${k === o.status ? ' selected' : ''}${allowed(k) || k === o.status ? '' : ' disabled'}>${l}</option>`).join('')}</select>
        ${paid || cancelled ? '' : '<p class="hint">Confirmed, processing, shipped and delivered unlock once payment is received.</p>'}
        <label class="flabel" for="o-car">Courier</label><input id="o-car" class="form-control" maxlength="60" value="${esc(sh.carrier)}"${cancelled ? ' disabled' : ''}>
        <label class="flabel" for="o-trk">Tracking number</label><input id="o-trk" class="form-control" maxlength="80" value="${esc(sh.trackingNumber)}"${cancelled ? ' disabled' : ''}>
        <label class="flabel" for="o-url">Tracking link</label><input id="o-url" class="form-control" type="url" maxlength="300" placeholder="https://" value="${esc(sh.trackingUrl)}"${cancelled ? ' disabled' : ''}>
        ${sh.shippedAt ? `<p class="hint">Marked shipped ${esc(when(sh.shippedAt))}</p>` : ''}
        <label class="flabel" for="o-note">Internal note (never shown to the customer)</label><textarea id="o-note" class="form-control" rows="3" maxlength="1000"${cancelled ? ' disabled' : ''}>${esc(note)}</textarea>
        <p class="hint">Cancelling puts the stock back on sale. Refunds are handled outside this page.</p>
        ${cancelled ? '<p class="mt-3 mb-0">This order is cancelled and can no longer be changed.</p>' : '<button class="btn btn-gd mt-3" id="o-save" type="submit">Save changes</button>'}</form>
    </div>`;
    const ret = $('#o-return', box);
    if (ret) ret.onclick = async () => { ret.disabled = true; try { await returnStock(o); toast('Stock returned.'); } catch (er) { console.error(er); toast('Could not return the stock. Try again.'); ret.disabled = false; } };
    const f = $('#of', box);
    f.addEventListener('input', () => { editing = true; });
    f.addEventListener('submit', async e => {
      e.preventDefault(); const btn = $('#o-save', f), err = $('#of-err', f); err.textContent = '';
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Saving';
      try {
        await updateOrder(o, { status: $('#o-st', f).value, adminNote: $('#o-note', f).value,
          shipping: { carrier: $('#o-car', f).value, trackingNumber: $('#o-trk', f).value, trackingUrl: $('#o-url', f).value } });
        editing = false; toast('Order updated.'); btn.disabled = false; btn.textContent = 'Save changes';   // the live listener redraws if anything changed
      } catch (er) { err.textContent = er.message || 'Could not save. Try again.'; err.focus(); btn.disabled = false; btn.textContent = 'Save changes'; }
    });
  }, e => { box.innerHTML = errorHTML(e); });
}
