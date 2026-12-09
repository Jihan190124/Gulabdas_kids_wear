/* GULABDAS admin: sign-in gate, hash router, page shell.
   The browser-side admin check below is only for a sensible screen: the real protection is in
   database.rules.json, which only lets accounts listed under admins/ in the database change products, stock, orders and settings. */
import { configured, auth, db } from './firebase.js';
import { $, $$, loadingHTML, errorHTML, toast } from './ui.js';
import { dashboard } from './dashboard.js';
import { productsList } from './products.js';
import { productForm } from './product-form.js';
import { ordersList, orderDetail } from './orders.js';
import { settingsPage } from './settings.js';

const screens = ['boot', 'setup', 'login', 'denied', 'shell'];
const show = id => screens.forEach(s => { $('#' + s).hidden = s !== id; });
const main = $('#main');
let user = null, cleanup = null, navId = 0;

const routes = [
  [/^\/?$/, () => dashboard(main, { user })],
  [/^\/products\/?$/, () => productsList(main, { user })],
  [/^\/products\/new\/?$/, () => productForm(main, { user }, null)],
  [/^\/products\/([\w-]+)\/?$/, m => productForm(main, { user }, m[1])],
  [/^\/orders\/?$/, () => ordersList(main, { user })],
  [/^\/orders\/(GD-[A-Z0-9]+)\/?$/, m => orderDetail(main, { user }, m[1])],
  [/^\/settings\/?$/, () => settingsPage(main, { user })]
];
const here = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];

async function route() {
  const id = ++navId, path = here();
  if (cleanup) { try { cleanup(); } catch { /* view already gone */ } cleanup = null; }
  $('#side').classList.remove('open'); $('#menu-btn').setAttribute('aria-expanded', 'false');
  $$('[data-nav]').forEach(a => { const n = a.dataset.nav; (n === '/' ? path === '/' : path === n || path.startsWith(n + '/')) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  main.innerHTML = loadingHTML;
  const hit = routes.map(([re, fn]) => [re.exec(path), fn]).find(([m]) => m);
  if (!hit) { main.innerHTML = '<div class="state sm"><h1 class="page-title">Page not found</h1><p><a class="link-gd" href="#/">Back to the dashboard</a></p></div>'; return; }
  try {
    const c = await hit[1](hit[0]);
    if (id !== navId) { if (c) c(); return; }          // user navigated away while this page was loading
    cleanup = c || null;
  } catch (e) { console.error(e); if (id === navId) main.innerHTML = errorHTML(e); }
  if (id === navId) { window.scrollTo(0, 0); }
}

/* ---------- sign in / out ---------- */
const friendly = e => ({
  'auth/invalid-credential': 'That email and password do not match.', 'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'That email and password do not match.', 'auth/invalid-email': 'Enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, or reset your password.', 'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account has been disabled.'
}[e.code] || 'Sign in failed. Please try again.');

if (!configured) show('setup');
else {
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#li-msg'), btn = $('#li-btn'); msg.textContent = '';
    const email = $('#li-email').value.trim(), pass = $('#li-pass').value;
    if (!email || !pass) { msg.textContent = 'Enter your email and password.'; msg.focus(); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Signing in';
    try { await auth.signInWithEmailAndPassword(email, pass); }
    catch (err) { msg.textContent = friendly(err); msg.focus(); }
    btn.disabled = false; btn.textContent = 'Sign in';
  });
  $('#li-forgot').addEventListener('click', async () => {
    const msg = $('#li-msg'), email = $('#li-email').value.trim();
    if (!email) { msg.textContent = 'Enter your email above first, then choose Forgot password.'; msg.focus(); return; }
    try { await auth.sendPasswordResetEmail(email); } catch { /* same message either way, so nobody can probe which emails exist */ }
    msg.textContent = 'If that email belongs to an account, a reset link is on its way.';
  });
  const out = () => auth.signOut();
  $('#out').addEventListener('click', out); $('#dn-out').addEventListener('click', out);
  $('#menu-btn').addEventListener('click', () => { const o = $('#side').classList.toggle('open'); $('#menu-btn').setAttribute('aria-expanded', String(o)); });
  addEventListener('hashchange', () => { if (user) route(); });

  auth.onAuthStateChanged(async u => {
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    user = null;
    if (!u) { show('login'); return; }
    show('boot');
    try {
      const ok = (await db.ref('admins/' + u.uid).once('value')).val() === true;   // the allow-list you edit in the Firebase console
      if (!ok) { $('#dn-email').textContent = u.email || ''; show('denied'); return; }
    } catch { toast('Could not verify your account. Check your connection.'); show('login'); return; }
    user = u; $('#who').textContent = u.email || ''; show('shell');
    if (!location.hash) location.hash = '#/'; else route();
  });
}
