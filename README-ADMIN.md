# GULABDAS admin and live inventory (Firebase Spark plan + GitHub Pages)

Everything here runs on free plans: Firebase **Spark** (Authentication + Realtime Database), **GitHub Pages** for the website, and **Cloudinary** (free) for product photographs. There is no server and nothing to install.

You sign in at `/admin/`, add an outfit, upload photographs, set prices and stock for each size, and publish. It appears on the store with no code changes.

## Why Cloudinary, and why no Cloud Functions

On the Spark plan, Firebase Cloud Functions cannot be deployed, and new projects cannot use Cloud Storage (both need the paid Blaze plan). So photographs are hosted on Cloudinary, and orders and stock are handled in the browser, protected by database rules (see "How safe is this?" below).

## What changed in the project

| File | Change |
|---|---|
| `index.html` | Adds the Firebase scripts and the new files before `script.js`. |
| `script.js` | About 40 lines: `api()` prefers `window.GD_API`; `placeOrder()` and `settle()` use it when Firebase is on; the open product page refreshes live when stock or price changes. Markup, styling and the gateway screens are untouched. |
| `style.css`, `fixture-api.js`, `images/` | Not changed. The sample data stays as a fallback while `firebase-config.js` is empty. |

New: `firebase-config.js`, `firebase-api.js`, `gd-defaults.js`, `account.js` and `account.css` (customer accounts), `admin/` (the dashboard), `database.rules.json`, `firebase.json`, `.firebaserc`, `.nojekyll`.

`index.html` also gains an account icon in the header (shown only when Firebase is connected), and `script.js` gains the sign-in and account routes, checkout prefill, and a richer order page.

## One-time setup (about 30 minutes, all in a browser)

### 1. Firebase (Spark plan)
1. [console.firebase.google.com](https://console.firebase.google.com) > Add project (skip Google Analytics).
2. **Build > Authentication > Get started** > enable **Email/Password**.
3. **Build > Realtime Database > Create database** (any region, start in **locked mode**). Do not enable Storage.
4. **Project settings (gear) > General > Your apps > Web (`</>`)**: register an app and copy the config.
5. Open `firebase-config.js` and paste the values (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`).

### 2. Create the administrator
1. **Authentication > Users > Add user**: email `jihanbhagat@gmail.com` and a strong password.
2. Copy that user's **User UID**.
3. **Realtime Database > Data**: hover the root, click **+**, and add a node named `admins` with a child whose name is that UID and whose value is `true`.

Only accounts listed under `admins` can change anything. The `admins` list can be edited only here in the console, never from the website.

### 3. Install the security rules
**Realtime Database > Rules**: replace everything with the contents of `database.rules.json` and press **Publish**. (With the Firebase CLI instead: set your project id in `.firebaserc`, then run `firebase deploy --only database`.)

### 4. Cloudinary (photographs)
1. Sign up at cloudinary.com (free). Copy your **Cloud name** from the dashboard.
2. **Settings > Upload > Upload presets > Add upload preset**: Signing mode **Unsigned**, folder `gulabdas/products`, and under upload control allow only image formats (jpg, png, webp, avif, gif). Save and copy the preset name.
3. Put both in `firebase-config.js` under `cloudinary`. They are public by design, which is why the preset restrictions matter: they stop strangers using it for anything else.

### 5. Publish the site on GitHub Pages
1. Create a GitHub repository and upload all the files (keep the folder structure). The repository must be public for free Pages; nothing in it is secret.
2. **Settings > Pages > Build and deployment**: Source "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Your site is at `https://YOUR-USER.github.io/YOUR-REPO/` and the admin at `.../admin/`.
4. In Firebase **Authentication > Settings > Authorized domains**, add `YOUR-USER.github.io` (and your own domain later, if you add one).

### 6. Settings
Sign in at `/admin/`, open **Settings**, and enter the WhatsApp number, exchange rates (the defaults are placeholders), shipping, tax and legal details.

### 7. Check the rules (5 minutes, recommended)
In **Realtime Database > Rules > Rules Playground**, with "Authenticated" off, simulate: a **read** of `/orders` (must be denied), a **read** of `/catalog/products` (allowed), and a **write** of `/inventory/anything/s20` with a number higher than the current stock (denied). Then place a test order on the store (use the test payment option) and confirm it appears under Orders in the admin and the stock goes down.

## Customer accounts

Customers can create an account (name, email, password), sign in, reset a forgotten password, and sign out. **Guest checkout still works.** Signed-in customers get:
- an account page with **order history** (status, payment, courier and tracking link when you add them in the admin);
- **saved details** (name, mobile, delivery address) that fill in checkout, with a "save these details" tick-box;
- orders linked to their account, so they can open an order from any device;
- an email-verification message when they sign up, and a **Delete my account** option (their orders are kept for your records).

Setup: nothing new in the Firebase console beyond what you already did (Email/Password sign-in and your `github.io` authorized domain). Do this:
1. **Re-publish the rules**: Realtime Database > Rules > paste the new `database.rules.json` > Publish. (It now includes `users`, customer-readable orders, and `adminNotes`.)
2. Optional: **Authentication > Templates** to set the sender name and edit the verification and password-reset emails, and pick the language.
3. Run the 5-minute rules check again (below), plus: signed in as a customer, you should be able to read your own order but not anyone else's.

How it stays private:
- A customer account has **no admin power**. Admins are only the accounts listed under `admins` in the database, which you edit in the console.
- A customer can read only orders whose `uid` is their own, and only their own profile. Guest orders stay unreadable by the public.
- Your private order notes now live in `adminNotes`, never inside the customer-readable order.
- Profile data (name, mobile, address) is in `users/<uid>`; admins read customer details from the order itself.

Not included (can be added): "Sign in with Google", wishlist, several saved addresses.

## Adding an outfit
Products > Add product. Fill in the name, gender, category, occasions, price (and optionally a discounted price), fabric and care. Add photographs (the first is the cover). Enter stock for each size, then **Publish** (or **Save draft**). Open product pages update their size buttons and prices live; list pages show changes next time they are opened. Only sizes you change are saved, so a sale made while the page is open is not overwritten.

## How safe is this? (please read)
There is no trusted server on the free plan, so the browser does the checkout and the **database rules** are the protection. They enforce:
- the public can read **published** products and stock only; drafts, orders, activity and settings-for-admins are private;
- only listed admins can create, edit or delete products, stock, prices, settings and shipping details;
- an order can only be created as unpaid, with prices that match the catalog, quantities within current stock, and valid customer details; it cannot be read back or edited by the public (apart from the payment step), and a paid payment cannot be undone;
- customers can only **lower** stock (by up to 99 per write), never raise it or touch anything else.

What this cannot do, and you should know about:
- A determined person with technical skill could script requests to lower your stock or place fake orders. They cannot read customer data, change prices or products, or raise stock, and you can restore stock in the admin in seconds. To make this much harder, enable **App Check** (below).
- "Paid" is decided by the browser. That is fine for the **test payment** that exists today, **not** for real money. Do not take real orders until a real payment gateway is connected, and real payment confirmation needs a trusted server (Firebase Blaze with a Cloud Function, or a small separate serverless endpoint). Tell me when you are ready and I will build that part; the order and stock logic is already separated for it.
- If a customer closes the page mid-payment, stock can be left deducted for an unpaid order, or held by a failed payment. The dashboard flags these and each order has a **Return the stock** button.

Recommended hardening (all free):
1. **App Check**: Firebase console > App Check > register the web app with **reCAPTCHA v3** (get a site key from Google reCAPTCHA admin console), put the key in `appCheckSiteKey` in `firebase-config.js`, then enforce it for Realtime Database. This blocks requests that do not come from your own website.
2. **Restrict the API key**: Google Cloud console > APIs and Services > Credentials > the browser key > "Websites" restriction `https://YOUR-USER.github.io/*`.
3. Keep the Firebase **usage** page and Cloudinary dashboard in view for sudden spikes.

## Free-plan limits (check current figures on each pricing page)
- Firebase Spark Realtime Database: about 100 simultaneous connections, 1 GB stored, 10 GB downloaded a month. Background tabs disconnect automatically to save connections. A children's wear shop will normally sit well inside this; if traffic grows, moving to Blaze removes the cap.
- Cloudinary free plan: a monthly credit allowance for storage and bandwidth. Photos are shrunk before upload and delivered optimised.
- Removed photographs stay in Cloudinary (a browser cannot delete them safely); delete unused ones in its media library if you need space.

## Before you go live
- The checkout is still the **test gateway**; Test mode in Settings controls it.
- Orders, customer accounts (name, email, mobile, address) and sign-in are now stored in your Firebase database and Firebase Authentication, photographs come from Cloudinary, and scripts from Google. The privacy policy and terms pages currently describe a no-server demo and need updating (including how people can delete their account) and a lawyer's review.
- Anyone can create a customer account, so spam sign-ups are possible. They cannot do any harm, and App Check (above) reduces them.
- The dashboard loads all orders; for thousands of orders it should move to paged queries.
