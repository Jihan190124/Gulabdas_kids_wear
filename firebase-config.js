/* Your Firebase WEB app config: Firebase Console > Project settings > General > Your apps > Web app > Config.
   These values are public by design (they identify the project, they do not grant access); security comes from the
   rules in database.rules.json. Never put service-account keys or API secrets here.
   While apiKey is empty the storefront keeps using the sample data in fixture-api.js and /admin shows a setup notice. */
window.GD_FIREBASE = {
  apiKey: 'AIzaSyCdSuuTffK_bACZFsz_hno-6rWXXY7fcaI',
  authDomain: 'gulabdas-150509-d92ad.firebaseapp.com',          // your-project.firebaseapp.com
  databaseURL: 'https://gulabdas-150509-d92ad-default-rtdb.firebaseio.com',         // https://your-project-default-rtdb.firebaseio.com  (or the regional .firebasedatabase.app URL)
  projectId: 'gulabdas-150509-d92ad',
  appId: '1:340638271972:web:edbd0df88b2642edda9ff1',
  /* Product photographs are hosted on Cloudinary (free plan), because Firebase Storage needs a paid plan.
     cloudName: shown on your Cloudinary dashboard. uploadPreset: Settings > Upload > Upload presets > Add, signing mode "Unsigned".
     Both values are public by design; limit what the preset accepts (see README-ADMIN.md). */
  cloudinary: { cloudName: 'sxrocwgu', uploadPreset: 'Gulabdas' },
  /* Optional extra protection: reCAPTCHA v3 site key registered in Firebase App Check (see README-ADMIN.md). */
  appCheckSiteKey: ''
};