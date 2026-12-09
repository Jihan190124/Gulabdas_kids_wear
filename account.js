/* GULABDAS customer accounts: sign in, create account, account area, and the pieces checkout and the order page reuse.
   Loaded before script.js and only active when Firebase is configured (window.GD_AUTH, from firebase-api.js).
   It uses the helpers script.js shares on window.GD_APP (el, $, esc, toast, fmt, here, render, COUNTRY, POSTAL, S), read at call time. */
(() => {
'use strict';
const A = window.GD_AUTH;
if (!A) return;

const ORDER_LABEL = { pending_payment: 'Awaiting payment', confirmed: 'Confirmed', processing: 'Being prepared', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
const PAY_LABEL = { unpaid: 'Not paid', pending: 'Pending', paid: 'Paid (test)', failed: 'Failed' };
const NEXT = { checkout: '#/checkout', account: '#/account' };
const app = () => window.GD_APP;
const nextHash = () => NEXT[new URLSearchParams(app().here().search).get('next')] || '#/account';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const busy = (b, on, label) => { b.disabled = on; if (on) { b.dataset.l = b.textContent; b.textContent = label; } else if (b.dataset.l) b.textContent = b.dataset.l; };
const wait = text => ({ title: 'Account', node: app().el(`<div class="container-xl py-5"><p class="muted">${text}</p></div>`) });

/* ---------- header icon ---------- */
const navBtn = document.getElementById('acct-btn');
const paint = () => {
  if (!navBtn) return;
  navBtn.hidden = false;
  navBtn.setAttribute('aria-label', A.user ? 'My account' : 'Sign in or create an account');
  navBtn.title = A.user ? 'My account' : 'Sign in';
  navBtn.querySelector('i').className = A.user ? 'bi bi-person-check' : 'bi bi-person';
};
paint();
addEventListener('gd:auth', () => { paint(); const { here, render } = app(); if (!here) return; const p = here().path; if (p === '/account' || p === '/login') render(); });

/* ---------- sign in / create account ---------- */
function loginView() {
  const { el, $, here } = app();
  if (A.user) { location.hash = '#/account'; return wait('Taking you to your account&hellip;'); }
  const f = (form, id, label, attrs = '') => `<label class="flabel" for="${form}-${id}">${label}</label><input class="form-control" id="${form}-${id}" name="${id}" required ${attrs}>`;
  const node = el(`<div class="container-xl py-4 py-lg-5"><div class="acct-wrap mx-auto">
    <h1>Your account</h1><p class="muted">Sign in to see your orders, track deliveries and check out faster. You can also keep shopping as a guest.</p>
    <div class="acct-tabs" role="tablist" aria-label="Account">
      <button type="button" role="tab" id="tab-in" aria-selected="true" aria-controls="pnl-in">Sign in</button>
      <button type="button" role="tab" id="tab-up" aria-selected="false" aria-controls="pnl-up" tabindex="-1">Create account</button></div>
    <form id="pnl-in" role="tabpanel" aria-labelledby="tab-in" novalidate>
      ${f('in', 'email', 'Email', 'type="email" autocomplete="username"')}${f('in', 'password', 'Password', 'type="password" autocomplete="current-password"')}
      <div class="acct-err" role="alert" tabindex="-1"></div>
      <button class="btn btn-gd w-100 mt-2">Sign in</button>
      <p class="text-center mt-3 mb-0"><button type="button" class="acct-btn-link" id="forgot">Forgot your password?</button></p></form>
    <form id="pnl-up" role="tabpanel" aria-labelledby="tab-up" hidden novalidate>
      ${f('up', 'name', 'Full name', 'autocomplete="name"')}${f('up', 'email', 'Email', 'type="email" autocomplete="email"')}
      ${f('up', 'password', 'Password (at least 8 characters)', 'type="password" autocomplete="new-password" minlength="8"')}
      <div class="form-check mt-3"><input class="form-check-input" type="checkbox" id="up-terms" name="terms" required><label class="form-check-label small" for="up-terms">I agree to the <a href="#/legal/terms" target="_blank" rel="noopener">terms and conditions</a> and the <a href="#/legal/privacy" target="_blank" rel="noopener">privacy policy</a>.</label></div>
      <div class="acct-err" role="alert" tabindex="-1"></div>
      <button class="btn btn-gd w-100 mt-2">Create account</button></form>
    <p class="small muted mt-4 mb-0"><a class="link-gd" href="#/shop" data-link>Continue shopping as a guest</a></p></div></div>`);
  const tabs = [$('#tab-in', node), $('#tab-up', node)], panels = [$('#pnl-in', node), $('#pnl-up', node)];
  const pick = i => tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; panels[j].hidden = i !== j; });
  tabs.forEach((t, i) => { t.onclick = () => pick(i); t.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const j = 1 - i; pick(j); tabs[j].focus(); } }; });
  if (new URLSearchParams(here().search).get('tab') === 'up') pick(1);
  const fail = (form, msg) => { const b = $('.acct-err', form); b.textContent = msg; b.focus(); };

  panels[0].addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, d = Object.fromEntries(new FormData(form)), btn = $('.btn-gd', form);
    if (!EMAIL.test(d.email.trim()) || !d.password) return fail(form, 'Enter your email and password.');
    busy(btn, true, 'Signing in\u2026'); fail(form, '');
    try { await A.signIn(d.email.trim(), d.password); location.hash = nextHash(); } catch (er) { fail(form, er.message); busy(btn, false); }
  });
  $('#forgot', node).onclick = async () => {
    const form = panels[0], email = $('#in-email', node).value.trim();
    if (!EMAIL.test(email)) return fail(form, 'Enter your email above first, then choose Forgot your password.');
    try { await A.reset(email); fail(form, ''); toast('If that email has an account, a reset link is on its way.'); } catch (er) { fail(form, er.message); }
  };
  panels[1].addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, d = Object.fromEntries(new FormData(form)), btn = $('.btn-gd', form), errs = [];
    if (d.name.trim().length < 2) errs.push('Enter your full name.');
    if (!EMAIL.test(d.email.trim())) errs.push('Enter a valid email address.');
    if (d.password.length < 8) errs.push('Choose a password of at least 8 characters.');
    if (!d.terms) errs.push('Please accept the terms and privacy policy.');
    if (errs.length) return fail(form, errs.join(' '));
    busy(btn, true, 'Creating account\u2026'); fail(form, '');
    try { await A.signUp(d.name.trim(), d.email.trim(), d.password); toast('Account created. We sent a link to verify your email.'); location.hash = nextHash(); } catch (er) { fail(form, er.message); busy(btn, false); }
  });
  return { title: 'Sign in', desc: 'Sign in or create your GULABDAS account.', node };
}

/* ---------- account area ---------- */
async function accountView() {
  const { el, $, esc, toast, fmt, COUNTRY, POSTAL, S } = app();
  await A.ready;
  if (!A.user) { location.hash = '#/login?next=account'; return wait('Taking you to sign in&hellip;'); }
  const u = A.user, prof = await A.profile().catch(() => ({})), a = prof.address || {}, cc = a.countryCode || S.country;
  const first = (prof.name || u.name || '').split(' ')[0] || 'there';
  const fld = (id, label, val, attrs = '') => `<label class="flabel" for="ac-${id}">${label}</label><input class="form-control" id="ac-${id}" name="${id}" value="${esc(val || '')}" ${attrs}>`;
  const node = el(`<div class="container-xl measure-l py-4 py-lg-5">
    <h1>Hello, ${esc(first)}</h1><p class="muted mb-0">${esc(u.email)}</p>
    ${u.verified ? '' : `<p class="acct-note">Please verify your email address. We sent a link to ${esc(u.email)}. <button type="button" class="acct-btn-link" id="ac-resend">Send it again</button></p>`}
    <section class="acct-sec"><h2 class="h4">Your orders</h2><div id="ac-orders" aria-busy="true"><p class="muted">Loading your orders&hellip;</p></div></section>
    <section class="acct-sec"><h2 class="h4">Saved details</h2><p class="small muted">Used to fill in checkout for you.</p>
      <form id="ac-prof" novalidate>${fld('name', 'Full name', prof.name || u.name, 'autocomplete="name"')}${fld('phone', 'Mobile number', prof.phone, 'type="tel" autocomplete="tel" inputmode="tel"')}
        <label class="flabel" for="ac-cc">Country</label><select class="form-select" id="ac-cc" name="countryCode">${Object.keys(COUNTRY).map(k => `<option value="${k}"${k === cc ? ' selected' : ''}>${esc(COUNTRY[k])}</option>`).join('')}</select>
        ${fld('line', 'Address', a.line, 'autocomplete="street-address"')}
        <div class="row"><div class="col-6">${fld('city', 'City', a.city, 'autocomplete="address-level2"')}</div><div class="col-6">${fld('state', 'State or province', a.state, 'autocomplete="address-level1"')}</div></div>
        ${fld('postal', 'PIN or postal code', a.postal, 'autocomplete="postal-code"')}
        <div class="acct-err" role="alert" tabindex="-1"></div><button class="btn btn-gd mt-3">Save details</button></form></section>
    <section class="acct-sec"><h2 class="h4">Account</h2>
      <p><button type="button" class="btn btn-ghost" id="ac-out">Sign out</button></p>
      <p class="small"><a class="link-gd" href="#/orders" data-link>Orders placed as a guest on this device</a></p>
      <details class="acct-del mt-4"><summary>Delete my account</summary>
        <p class="small mt-2">This permanently deletes your account and saved details. Orders you have already placed are kept for our records and your right to a refund or return, but you will no longer be able to open them here.</p>
        <form id="ac-del" novalidate><label class="flabel" for="ac-pw">Confirm your password</label><input class="form-control" id="ac-pw" type="password" autocomplete="current-password" required>
          <div class="acct-err" role="alert" tabindex="-1"></div><button class="btn btn-ghost mt-2">Delete my account</button></form></details></section></div>`);

  A.orders().then(list => {
    const box = $('#ac-orders', node); box.removeAttribute('aria-busy');
    box.innerHTML = list.length ? `<table class="otbl"><tbody>${list.map(o => `<tr><td><a href="#/order/${esc(o.id)}" data-link>${esc(o.id)}</a><br><small class="muted">${esc(new Date(o.at).toLocaleDateString())}</small></td>
      <td>${esc(ORDER_LABEL[o.status] || o.status)}<br><small class="muted">${esc(PAY_LABEL[o.payment && o.payment.status] || '')}</small></td><td>${fmt(o.totals.cur, o.totals.charge)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">You have not placed an order with this account yet. <a class="link-gd" href="#/shop" data-link>Start shopping</a></p>';
  }).catch(() => { const box = $('#ac-orders', node); box.removeAttribute('aria-busy'); box.innerHTML = '<p class="muted">We could not load your orders. Check your connection and refresh the page.</p>'; });

  const note = (form, msg) => { const b = $('.acct-err', form); b.textContent = msg; if (msg) b.focus(); };
  const resend = $('#ac-resend', node); if (resend) resend.onclick = async () => { try { await A.resendVerification(); toast('Verification email sent.'); } catch (er) { toast(er.message); } };
  $('#ac-out', node).onclick = async () => { await A.signOut(); toast('Signed out.'); location.hash = '#/'; };
  $('#ac-prof', node).addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, d = Object.fromEntries(new FormData(form)), v = k => String(d[k] || '').trim(), btn = $('.btn-gd', form), errs = [];
    if (v('name').length < 2) errs.push('Enter your full name.');
    if (v('phone') && v('phone').replace(/\D/g, '').length < 7) errs.push('Enter a valid mobile number or leave it empty.');
    const any = v('line') || v('city') || v('state') || v('postal');
    if (any) { if (v('line').length < 3 || v('city').length < 2 || v('state').length < 2) errs.push('Complete the address or clear it.'); if (!POSTAL[d.countryCode][0].test(v('postal'))) errs.push(`Enter a valid ${POSTAL[d.countryCode][1]}.`); }
    if (errs.length) return note(form, errs.join(' '));
    busy(btn, true, 'Saving\u2026'); note(form, '');
    try { await A.saveProfile({ name: v('name'), phone: v('phone'), address: any ? { line: v('line'), city: v('city'), state: v('state'), postal: v('postal'), countryCode: d.countryCode } : null }); toast('Your details are saved.'); }
    catch (er) { note(form, er.message); }
    busy(btn, false);
  });
  $('#ac-del', node).addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, pw = $('#ac-pw', node).value, btn = $('.btn', form);
    if (!pw) return note(form, 'Enter your password to confirm.');
    if (!confirm('Delete your account permanently? This cannot be undone.')) return;
    busy(btn, true, 'Deleting\u2026');
    try { await A.deleteAccount(pw); toast('Your account has been deleted.'); location.hash = '#/'; } catch (er) { note(form, er.message); busy(btn, false); }
  });
  return { title: 'My account', desc: 'Your GULABDAS account.', node };
}

/* ---------- used by checkout ---------- */
async function checkoutDefaults(c) {
  await A.ready; if (!A.user) return null;
  const p = await A.profile().catch(() => ({})), a = p.address || {}, same = a.countryCode === c;
  return { signedIn: true, email: A.user.email, name: p.name || A.user.name, mobile: p.phone || '', address: same ? a.line : '', city: same ? a.city : '', state: same ? a.state : '', postal: same ? a.postal : '', hasAddress: !!a.line };
}
const saveFromCheckout = (v, c) => A.user ? A.saveProfile({ name: v('name'), phone: v('mobile'), address: { line: v('address'), city: v('city'), state: v('state'), postal: v('postal'), countryCode: c } }).catch(() => {}) : null;

window.GD_ACCOUNT = { loginView, accountView, checkoutDefaults, saveFromCheckout, ORDER_LABEL };
})();
