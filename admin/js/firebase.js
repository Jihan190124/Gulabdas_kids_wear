/* Firebase handles for the admin pages (compat SDK is loaded by admin/index.html). Spark plan: Auth + Realtime Database only. */
const cfg = window.GD_FIREBASE || {};
export const configured = !!cfg.apiKey;
export const D = window.GD_DEFAULTS;
export const CLOUD = cfg.cloudinary || {};
export let auth = null, db = null;
if (configured) {
  firebase.initializeApp(cfg);
  if (cfg.appCheckSiteKey && firebase.appCheck) firebase.appCheck().activate(cfg.appCheckSiteKey, true);
  auth = firebase.auth(); db = firebase.database();
}
export const SERVER_TIME = () => firebase.database.ServerValue.TIMESTAMP;
