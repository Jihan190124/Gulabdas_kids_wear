/* GULABDAS shared defaults: sizes, starter categories/occasions and default settings.
   Loaded by the storefront and the admin page in the browser, and by scripts/setup.js in Node. */
(function (root, factory) {
  const d = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = d; else root.GD_DEFAULTS = d;
})(typeof self !== 'undefined' ? self : this, function () {
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const SIZES = Array.from({ length: 20 }, (_, i) => i * 2);               // 0, 2, 4 ... 38
  const BOYS = ['Kurta Pajama', 'Koti', 'Indo-Western', 'Sherwani', 'Ethnic Jackets', 'Festive Wear'];
  const GIRLS = ['Choli', 'Chaniya Choli', 'Lehenga', 'Ethnic Dresses', 'Traditional Sets', 'Festive Wear'];
  const COLS = ['Wedding Collection', 'Engagement', 'Reception', 'Navratri', 'Diwali', 'Birthday Collection', 'Festival Collection', 'New Arrivals', 'Bestsellers'];
  const categories = [...BOYS.map(name => ({ gender: 'boys', name })), ...GIRLS.map(name => ({ gender: 'girls', name }))]
    .map((c, order) => { const s = `${c.gender}-${slug(c.name)}`; return { ...c, slug: s, image: `images/cat-${s}.svg`, order }; });
  const collections = COLS.map((name, order) => ({ name, slug: slug(name), order }));
  const settings = {
    whatsapp: '',                                                          // set in Admin > Settings
    rates: { INR: 1, USD: 0.012, CAD: 0.016 },                             // PLACEHOLDER exchange rates: set in Admin > Settings
    banners: [{ image: 'images/hero.svg', alt: 'Children dressed in festive Indian ethnic wear: sherwani, lehenga and kurta' }],
    heritage: { image: 'images/story.svg' },
    testMode: true,                                                        // simulated payments; switch off only once a real gateway is connected
    lowStockThreshold: 3
  };
  const legalKeys = ['legalName', 'address', 'email', 'phone', 'gstin', 'grievanceName', 'grievanceEmail', 'grievancePhone', 'effectiveDate', 'jurisdiction', 'returnDays', 'refundDays', 'deliveryDays', 'retention', 'paymentProvider'];
  return { SIZES, slug, categories, collections, settings, legalKeys };
});
