import { db } from './firebase.js';
import { live, productsOf, stockMap, totalStock, list } from './data.js';
import { $, esc, rupees, money, when, badge, ORDER_STATUS, PAYMENT_STATUS, stateHTML, errorHTML, imgSrc } from './ui.js';

export function dashboard(main) {
  main.innerHTML = '<div class="pg-head"><h1 class="page-title">Dashboard</h1></div><div id="dash" aria-busy="true"></div>';
  const box = $('#dash', main);
  return live({
    products: 'admin/products', inventory: 'inventory', orders: 'orders', settings: 'settings/public',
    activity: db.ref('activity').limitToLast(12)
  }, v => {
    const prods = productsOf(v.products), inv = v.inventory || {}, orders = Object.values(v.orders || {}).sort((a, b) => b.at - a.at);
    const published = prods.filter(p => p.status === 'published');
    const th = Number(v.settings?.lowStockThreshold ?? 3);
    const pending = orders.filter(o => ['confirmed', 'processing'].includes(o.status));
    const unpaid = orders.filter(o => o.status === 'pending_payment');
    const low = [], soldOut = [];
    published.forEach(p => {
      const m = stockMap(inv[p.id]);
      Object.entries(m).forEach(([size, q]) => { if (q >= 1 && q <= th) low.push({ p, size, q }); });
      if (totalStock(inv[p.id]) === 0) soldOut.push(p);
    });
    low.sort((a, b) => a.q - b.q);
    /* orders are placed by customers' browsers, which cannot write the activity log, so order events are listed from the orders themselves */
    const fromOrders = orders.slice(0, 12).flatMap(o => [{ at: o.at, text: `New order ${o.id} from ${o.customer?.name}` }, ...(o.payment?.status === 'paid' ? [{ at: o.payment.at || o.at, text: `Payment received (test) for ${o.id}` }] : [])]);
    const acts = [...Object.values(v.activity || {}), ...fromOrders].sort((a, b) => b.at - a.at).slice(0, 12);
    const held = orders.filter(o => (o.heldStock && o.payment?.status !== 'paid') || (o.status === 'cancelled' && o.stockDeducted));
    const stat = (n, l, s, href, warn) => `<${href ? `a href="${href}"` : 'div'} class="stat${warn ? ' warn' : ''}"><div class="n">${n}</div><div class="l">${l}</div><div class="s">${s}</div></${href ? 'a' : 'div'}>`;
    box.removeAttribute('aria-busy');
    box.innerHTML = `
    <div class="stats">
      ${stat(prods.length, 'Total products', `${prods.filter(p => p.status === 'draft').length} drafts, ${prods.filter(p => p.status === 'archived').length} archived`, '#/products')}
      ${stat(published.length, 'Published products', 'Visible on the store', '#/products')}
      ${stat(orders.length, 'Total orders', unpaid.length ? `${unpaid.length} awaiting payment` : 'All time', '#/orders')}
      ${stat(pending.length, 'Pending orders', 'Paid, waiting to be dispatched', '#/orders', pending.length > 0)}
      ${stat(low.length, 'Low-stock alerts', soldOut.length ? `${soldOut.length} published product${soldOut.length === 1 ? '' : 's'} fully sold out` : `Sizes with ${th} or fewer left`, '', low.length > 0 || soldOut.length > 0)}
    </div>
    ${held.length ? `<p class="err" style="display:block" role="alert">${held.length} order${held.length === 1 ? ' is' : 's are'} holding stock that should go back on sale. <a class="link-gd" href="#/orders/${esc(held[0].id)}">Review ${esc(held[0].id)}</a></p>` : ''}
    <div class="two">
      <section class="panel"><div class="ph-row"><h2>Low stock</h2><span class="hint">Sizes with ${th} or fewer pieces</span></div>
        ${low.length || soldOut.length ? `<table class="tbl stack"><thead><tr><th>Product</th><th>Size</th><th class="r">Left</th></tr></thead><tbody>
          ${low.slice(0, 15).map(({ p, size, q }) => `<tr><td data-l="Product"><a href="#/products/${esc(p.id)}">${esc(p.name)}</a></td><td data-l="Size">${size}</td><td data-l="Left" class="r">${q}</td></tr>`).join('')}
          ${soldOut.slice(0, 10).map(p => `<tr><td data-l="Product"><a href="#/products/${esc(p.id)}">${esc(p.name)}</a></td><td data-l="Size">All</td><td data-l="Left" class="r">${badge(['Sold out', 'bad'])}</td></tr>`).join('')}
        </tbody></table>` : stateHTML('Stock levels look healthy', 'Nothing is running low right now.')}</section>
      <section class="panel"><div class="ph-row"><h2>Recent orders</h2><a class="link-gd" href="#/orders">All orders</a></div>
        ${orders.length ? `<table class="tbl stack"><tbody>${orders.slice(0, 6).map(o => `<tr><td data-l="Order"><a href="#/orders/${esc(o.id)}">${esc(o.id)}</a><br><small class="muted">${esc(when(o.at))}</small></td><td data-l="Customer">${esc(o.customer?.name)}</td><td data-l="Total" class="r">${money(o.totals?.cur, o.totals?.charge)}<br>${badge(ORDER_STATUS[o.status] || [o.status, 'mute'])}</td></tr>`).join('')}</tbody></table>` : stateHTML('No orders yet', 'Orders placed on the store will appear here.')}</section>
      <section class="panel"><h2>Recent activity</h2>
        ${acts.length ? `<ul class="list">${acts.map(a => `<li>${esc(a.text)}<time>${esc(when(a.at))}${a.by ? ' by ' + esc(a.by) : ''}</time></li>`).join('')}</ul>` : stateHTML('Nothing yet', 'Product and order changes will be listed here.')}</section>
    </div>`;
  }, e => { box.innerHTML = errorHTML(e); });
}
