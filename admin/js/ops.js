/* Product writes. One multi-path update keeps the private copy (admin/products), the public copy (catalog/products),
   the stock (inventory) and the activity log consistent: either all of it is saved or none. */
import { db } from './firebase.js';
import { logEntry } from './data.js';

/* the public copy has no admin-only fields */
export const publicDoc = d => { const { status, updatedBy, ...rest } = d; return rest; };
const strip = o => JSON.parse(JSON.stringify(o));   // drops undefined, which Realtime Database rejects

export async function saveProduct({ id, doc, stockChanges = {}, user, summary }) {
  const now = Date.now();
  const admin = strip({ ...doc, updatedAt: now, updatedBy: user.email || '' });
  const up = { [`admin/products/${id}`]: admin, [`catalog/products/${id}`]: doc.status === 'published' ? publicDoc(admin) : null };
  Object.entries(stockChanges).forEach(([size, qty]) => { up[`inventory/${id}/s${size}`] = qty; });
  const [k, e] = logEntry('product', summary, user.email); up[k] = e;
  await db.ref().update(up);
}

export async function setStatus(p, status, user) {
  const { id, ...rest } = p, now = Date.now();
  const doc = { ...rest, status, updatedAt: now, updatedBy: user.email || '' };
  if (status === 'published' && !doc.publishedAt) doc.publishedAt = now;
  const clean = strip(doc), label = { published: 'published', draft: 'moved to draft', archived: 'archived' }[status];
  const [k, e] = logEntry('product', `${p.name} ${label}`, user.email);
  await db.ref().update({ [`admin/products/${id}`]: clean, [`catalog/products/${id}`]: status === 'published' ? publicDoc(clean) : null, [k]: e });
}

export async function deleteProduct(p, user) {
  const [k, e] = logEntry('product', `${p.name} deleted`, user.email);
  await db.ref().update({ [`admin/products/${p.id}`]: null, [`catalog/products/${p.id}`]: null, [`inventory/${p.id}`]: null, [k]: e });
  await removeFiles((p.images || []).map(i => i.path));
}
/* Photographs live on Cloudinary, which cannot be deleted from a browser without a secret key, so removed photos simply stop being used.
   (Delete unused ones in the Cloudinary media library if you want to free space.) */
export const removeFiles = async () => {};
