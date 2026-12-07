# TrustNest vs 99acres / Magicbricks

**Sources (checked Dec 2026):** the public App Store listings of 99acres and Magicbricks, the Magicbricks company
page/Wikipedia entry, and third-party listing-data tools that describe the fields each portal publishes. I did not
log into either site, so paid-plan features and anything not in their public descriptions are not verified here.
Figures are the portals' own marketing claims.

## What the portals publicly say they offer
| Area | 99acres | Magicbricks |
|---|---|---|
| Inventory | "1M+ properties" | "800,000" listings (older store text also says 6 lac) |
| Search | Advanced filters, map search, AI-assisted search | Filters: BHK, budget, furnished, possession date, locality; list/photo/map views |
| Alerts | - | Property alerts delivered by email |
| Trust | "Verified listings"; free physical property verification for owners; RERA IDs shown where published | RERA/compliance info for new projects (MagicHomes); some user reviews complain paid leads were not genuine |
| Price tools | Price trends, resident reviews | Price trends, neighbourhood ratings, PropWorth valuation app |
| Finance | - | Home-loan engine and bank recommendation; MagicLoans |
| Contact | Owners and brokers | Call/Email buttons in listings; shortlist agents |

## TrustNest today (this codebase)
| Feature | Status |
|---|---|
| Filters, map explorer, compare, favourites, EMI/loans/valuation pages | Built (pages exist; market data is static/seeded) |
| Listing facts: BHK, baths, balconies, carpet area, facing, road facing, availability, amenities | Built in post form, cards and detail page |
| RERA / Owner / Zero-Brokerage tags | Shown only after an admin approves them with an evidence note (audit-logged); **no automatic RERA lookup** - a person checks the RERA site |
| Call / WhatsApp | Sticky bar; number reveal is login-gated with a monthly allowance |
| Enquiry email | Built and tested against a local SMTP server; needs your SMTP settings |
| Plans and payments | Server-side plans; Razorpay order + signature verification built and tested with a stubbed Razorpay API; needs your keys and a live test-mode run |
| Login | Email/password with real, revocable sessions; no Google or phone OTP |
| Saved-search alerts | **Missing** (Magicbricks has these) |
| Physical property verification | **Missing** - this is an operations process, not code |
| Inventory | ~175 demo listings vs 800k-1M+ |
| Price trends / valuation data | Static; needs a real data source |

## Where TrustNest can credibly differ
Verification-first listings (nothing shown as verified unless backed by data), honest "Not specified" instead of
filler, and no self-declared badges. That only becomes a real differentiator once an admin verification workflow exists.

## Gaps by priority
1. Admin verification workflow + RERA lookup (needed for the trust claim).
2. Saved-search alerts (email).
3. (Done) Search filters for the new listing fields.
4. Google/phone login (needs provider keys).
5. Inventory and SEO (prerender); not solvable by code alone.
