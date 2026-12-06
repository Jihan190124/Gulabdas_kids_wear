/* SAMPLE DATA, runs directly in the browser (no server needed).
   Everything here is SAMPLE data (labelled as such) and nothing is stored.
   Phase 2 replaces this with the real Express + PostgreSQL API using the same response shapes:
   simply remove the <script src="fixture-api.js"> tag and script.js will call /api instead. */
(() => {
'use strict';
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const BOYS = ['Kurta Pajama', 'Koti', 'Indo-Western', 'Sherwani', 'Ethnic Jackets', 'Festive Wear'];
const GIRLS = ['Choli', 'Chaniya Choli', 'Lehenga', 'Ethnic Dresses', 'Traditional Sets', 'Festive Wear'];
const COLS = ['Wedding Collection', 'Engagement', 'Reception', 'Navratri', 'Diwali', 'Birthday Collection', 'Festival Collection', 'New Arrivals', 'Bestsellers'];
const categories = [...BOYS.map(name => ({ gender: 'boys', name })), ...GIRLS.map(name => ({ gender: 'girls', name }))].map(c => ({ ...c, slug: `${c.gender}-${slug(c.name)}` })).map(c => ({ ...c, image: `images/cat-${c.slug}.svg` }));
const collections = COLS.map(name => ({ name, slug: slug(name) }));
const products = categories.map((c, i) => {
  const n = i + 1;
  return {
    id: n, slug: `sample-${c.slug}`, name: `Sample ${c.name}`, description: 'Sample item for layout testing only. Real descriptions come from the admin dashboard.',
    gender: c.gender, category: c.slug, collections: [collections[n % collections.length].slug],
    images: [['front view', 1], ['flat lay', 2], ['embroidery detail', 3]].map(([alt, v]) => ({ url: `images/p-${c.slug}-${v}.svg`, alt: `Sample ${c.name}, ${alt}` })),
    price: (1800 + n * 130) * 100, originalPrice: n % 3 === 0 ? (2300 + n * 130) * 100 : null,
    sizes: Array.from({ length: 7 }, (_, j) => { const s = (n * 2 + j * 2) % 40; return { size: s, stock: (s + n) % 6 }; }),
    fabric: 'SAMPLE fabric note', care: 'SAMPLE care note', isNew: n <= 8, isBestseller: n % 3 === 1, isFeatured: false
  };
});

const notFound = () => { throw new Error('API 404'); };

function handle(method, rawPath) {
  const u = new URL(rawPath, 'http://sample.local'), q = u.searchParams, p = u.pathname, g = k => q.get(k);
  if (p === '/settings') return { whatsapp: '910000000000' /* PLACEHOLDER */, rates: { INR: 1, USD: 0.012, CAD: 0.016 } /* PLACEHOLDER rates */, store: {}, craftsmanship: [], banners: [{ image: 'images/hero.svg', alt: 'Children dressed in festive Indian ethnic wear: sherwani, lehenga and kurta' }], social: {}, heritage: { image: 'images/story.svg' },
    /* PLACEHOLDERS: shipping is INR paise and taxPercent a percentage, per country code (IN, US, CA). null means "to be confirmed" and adds nothing at checkout. */
    shipping: null, taxPercent: null,
    /* FILL IN: these replace the highlighted fields on the legal pages. Set reviewed: true once a lawyer has approved the pages. */
    legal: { legalName: '', address: '', email: '', phone: '', gstin: '', grievanceName: '', grievanceEmail: '', grievancePhone: '', effectiveDate: '', jurisdiction: '', returnDays: '', refundDays: '', deliveryDays: '', retention: '', paymentProvider: '', reviewed: false } };
  if (p === '/taxonomy') return { categories, collections };
  if (p === '/testimonials') return [];
  if (p === '/size-guide') return { columns: [], rows: [] };
  if (p === '/newsletter' && method === 'POST') return { ok: true };
  if (p === '/products') {
    if (g('ids')) { const ids = g('ids').split(',').map(Number), items = products.filter(x => ids.includes(x.id)); return { items, total: items.length, page: 1, pages: 1 }; }
    let l = products;
    if (g('gender')) l = l.filter(x => x.gender === g('gender'));
    if (g('category')) l = l.filter(x => x.category === g('category'));
    if (g('collection')) l = l.filter(x => x.collections.includes(g('collection')));
    if (g('size')) l = l.filter(x => x.sizes.some(s => s.size === +g('size') && s.stock > 0));
    if (g('q')) l = l.filter(x => `${x.name} ${x.category}`.toLowerCase().includes(g('q').toLowerCase()));
    if (g('minPrice')) l = l.filter(x => x.price >= +g('minPrice'));
    if (g('maxPrice')) l = l.filter(x => x.price <= +g('maxPrice'));
    if (g('flag') === 'new') l = l.filter(x => x.isNew);
    if (g('flag') === 'best') l = l.filter(x => x.isBestseller);
    const by = { new: (a, b) => b.id - a.id, 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price }[g('sort')];
    if (by) l = [...l].sort(by);
    const limit = +g('limit') || 12, page = +g('page') || 1;
    return { items: l.slice((page - 1) * limit, page * limit), total: l.length, page, pages: Math.max(1, Math.ceil(l.length / limit)) };
  }
  const m = p.match(/^\/products\/([\w-]+)$/);
  if (m) { const x = products.find(i => i.slug === decodeURIComponent(m[1])); return x ? { ...x, related: products.filter(r => r.id !== x.id && r.gender === x.gender).slice(0, 4) } : notFound(); }
  return notFound();
}

// script.js calls this instead of fetch('/api...') when it is present.
window.GD_FIXTURE = async (path, opts = {}) => {
  const data = handle((opts.method || 'GET').toUpperCase(), path);
  return JSON.parse(JSON.stringify(data));
};
})();
