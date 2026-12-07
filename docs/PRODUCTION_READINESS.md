# Production readiness checklist

Status legend: DONE (in code, tested) / TODO (needs you) / RISK.

## Verified in this build
- DONE: email/password register, login, profile, logout - covered by `server/tests/api.e2e.test.ts` and a real-browser (Chromium) run of register, profile, login and wrong-password.
- DONE: sessions are server-side: logout and 'sign out other device' really invalidate the token (JWT carries a session id checked on every request).
- DONE: Razorpay order creation + HMAC signature verification (tested with the Razorpay HTTP call stubbed; not yet run against Razorpay's test mode).
- DONE: enquiry email delivery verified against a local SMTP server; failures never lose the enquiry.
- DONE: verification badges are admin-approved only (Admin > Verification Badges). Each decision needs an evidence note and is audit-logged; sellers cannot self-approve (tested).
- DONE: search filters for bedrooms, bathrooms, facing, availability, road facing and amenities.
- DONE: first admin: after registering on the site, run `npm run make-admin -- you@example.com` on the server. Admins then manage roles in Admin > Users (audit-logged, signs the person out).
- DONE: saved-search email digests (hourly job, only sends when SMTP is set; verified against a local SMTP server).
- DONE: built-in CMS: Admin > Pages creates pages shown at `#page/<slug>` (plain text, no raw HTML). Not a full CMS: no images, versions or scheduling.
- DONE: one crashing page no longer blanks the whole site (error boundary); the trust chart crash on listings without a breakdown is fixed.
- DONE: Content-Security-Policy added to the production build (verified in a browser: register, listing and search work with zero violations); the API sends a locked-down CSP.
- DONE: production refuses to start with a short or example JWT_SECRET; `.env.example` no longer ships a secret and docker-compose requires your own.
- DONE: colors: every hard-coded red/green/amber is mapped into the navy/orange/cream palette (bank brand colors on the loans page were kept as partner branding; neutral grays are unchanged).
- NOTE: the login token is still kept in localStorage on purpose: with the site and API on different domains, cookie login breaks in Safari and adds CSRF risk. The CSP and revocable sessions reduce the exposure.
- NOTE: the floating 'Request call' / 'WhatsApp enquiry' buttons on other pages only open the sign-in window; they do not place a call.
- NOTE: the demo listings (~500 KB of data) still load in the main script; moving them to the API is the real performance fix.
- FIXED: the server used to mark every new listing's document as VERIFIED, give it a 5.0 seller rating and mark the seller verified. New listings now start unverified with a lower trust score.
- FIXED: profile page used to show a fake user, fake sessions and a fake 'Government ID verified' badge to everyone.
- DONE: contact reveal requires login; 3 free reveals per month; re-revealing the same listing is free; paid plan raises the limit.
- DONE: plans/prices/limits decided on the server only; unknown plans rejected.
- DONE: enquiries stored always; email sent when SMTP is configured, failures never lose the enquiry.
- DONE: helmet, CORS allow-list, rate limits on auth/contact/checkout, bcrypt hashing.

## Before going live (TODO)
1. Set `JWT_SECRET` (32+ chars, random), `CORS_ORIGIN` (your real site), `NODE_ENV=production`.
2. Payments: set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (use `rzp_test_` keys first and make one test payment).
   Without keys, production returns 503 for paid plans. `PAYMENT_PROVIDER=mock` now refuses to start in production.
3. Deploy the API (Docker files exist) and point the frontend `/api` base to it; the GitHub Pages site is static only.
4. SMTP credentials for enquiry emails; `ENQUIRY_ADMIN_EMAIL` for a copy.
5. Back up `data/trustnest.db` (SQLite); PostgreSQL is not wired to queries yet.
6. Google/phone login, real RERA/owner verification, real 3D assets, real-device performance test.
7. Seeded demo accounts exist in dev seeds - make sure the production DB is not seeded with them.

## Known risks
- RISK: SQLite single-file DB limits horizontal scaling.
- RISK: JWT stored in localStorage (XSS-exposed); consider httpOnly cookies.
- RISK: CSP is disabled in helmet; set one at the proxy.
- RISK: no automated browser/E2E tests; desktop layout and mobile performance need manual checks on real devices.

## CMS
A small built-in page manager now exists (Admin > Pages). For blogs, images or non-technical editors, a headless CMS is still an option.
This is a custom React/Express app. Options: (a) keep it and add a headless CMS (Strapi/Directus) for pages/blog;
(b) rebuild on WordPress - a rewrite, not an add-on. I recommend (a).
