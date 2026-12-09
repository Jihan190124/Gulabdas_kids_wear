/* Small shared helpers: DOM, formatting, toasts, confirm dialog, status labels. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

let tt;
export const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3600); };

const nf = (loc, cur) => new Intl.NumberFormat(loc, { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const rupees = paise => nf('en-IN', 'INR').format((paise || 0) / 100);
export const money = (cur, minor) => nf({ INR: 'en-IN', USD: 'en-US', CAD: 'en-CA' }[cur] || 'en-IN', cur || 'INR').format((minor || 0) / 100);
export const when = ms => ms ? new Date(ms).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
export const toPaise = v => { const n = parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : null; };
export const fromPaise = p => p == null ? '' : String(Math.round(p) / 100);
/* Products seeded with sample data use paths like images/x.svg relative to the store root; admin lives one folder down. */
export const imgSrc = u => !u ? '' : /^(https?:|data:|blob:)/.test(u) ? u : '../' + String(u).replace(/^\/+/, '');

export const ORDER_STATUS = { pending_payment: ['Awaiting payment', 'warn'], confirmed: ['Confirmed', 'info'], processing: ['Processing', 'info'], shipped: ['Shipped', 'ok'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'bad'] };
export const PAYMENT_STATUS = { unpaid: ['Not paid', 'mute'], pending: ['Pending', 'warn'], paid: ['Paid (test)', 'ok'], failed: ['Failed', 'bad'] };
export const PRODUCT_STATUS = { draft: ['Draft', 'mute'], published: ['Published', 'ok'], archived: ['Archived', 'warn'] };
export const badge = ([label, tone]) => `<span class="bdg bdg-${tone}">${esc(label)}</span>`;

export const loadingHTML = '<div class="state sm" aria-busy="true"><div class="sk sk-h mx-auto"></div><p class="muted mt-3 mb-0">Loading&hellip;</p></div>';
export const stateHTML = (title, text, action = '') => `<div class="state sm"><h2 class="h4">${esc(title)}</h2><p class="muted">${esc(text)}</p>${action}</div>`;
export const errorHTML = (e, hint = 'Check your connection and try again.') => stateHTML('Something went wrong', `${e && e.code === 'PERMISSION_DENIED' ? 'You do not have permission to see this.' : hint}`);

export function confirmDialog(title, body, okLabel = 'Confirm') {
  return new Promise(resolve => {
    const m = $('#confirm'), ok = $('#cf-ok'); let answer = false;
    $('#cf-title').textContent = title; $('#cf-body').textContent = body; ok.textContent = okLabel;
    const inst = bootstrap.Modal.getOrCreateInstance(m);
    const onOk = () => { answer = true; inst.hide(); };
    const onHide = () => { ok.removeEventListener('click', onOk); m.removeEventListener('hidden.bs.modal', onHide); resolve(answer); };
    ok.addEventListener('click', onOk); m.addEventListener('hidden.bs.modal', onHide); inst.show();
  });
}
