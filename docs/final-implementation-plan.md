# EasyBill implementation plan

Status: ready for review; application implementation has not been authorized.

This is a standalone plan for EasyBill. It defines the product, technical boundaries, delivery sequence, and acceptance checks without depending on the previous execution plan or its completion claims. No milestone is considered implemented until verified against the chosen source repository.

## 1. Product and completion target

EasyBill helps neighbourhood kirana shops turn customer shopping lists into accurate, reviewed bills and durable receipts.

The core journey is:
1. A customer creates a shopping list using text, voice-inserted text, or touch.
2. The customer shares a revocable QR/link at the counter.
3. A merchant previews and accepts the list into a checkout draft.
4. The merchant selects catalogue products and records actual quantities supplied.
5. The server calculates the bill using that shop's prices.
6. The merchant reviews and explicitly issues the bill.
7. The customer can reopen the receipt and see payment instructions. Payment receipt is recorded only when reported by the merchant.

The MVP is complete when this journey works across two phones over HTTPS, preserves data across reloads and service restarts, prevents unauthorized access, and does not duplicate a sale on retry.

## 2. Proposed decisions resolving the source conflicts

These are explicit planning decisions for review, not evidence that the underlying conflicts have already been approved.

| Area | Direction for this plan |
| --- | --- |
| Product name | EasyBill in UI, setup instructions, and new documentation. Inspect existing identifiers before renaming any persisted schema, cookie, environment setting, or deployment resource. |
| Architecture | Next.js App Router frontend, FastAPI API, PostgreSQL with versioned migrations. Local storage is not authoritative for shared business data. |
| Customer access | Guest lists work without registration. Optional customer accounts provide authenticated list access. Guest access must remain available from the entry screen. |
| Merchant access | Merchant authentication, one shop per merchant, shop-scoped catalogue and sales. Isolation between shops is mandatory. |
| QR format | Opaque random token URL with server-side hash storage, expiry, rotation, and revocation. Do not embed list contents in the QR. |
| Interface | Cream background, green actions, white rounded panels, small yellow accents, paper-like receipt, one centered vertical column on phone and desktop. |
| Voice | Accept Wispr Flow insertion into ordinary fields. Typing and touch always work. No embedded speech service is required. |
| Existing work | Reuse verified implementation where available; historical handoffs do not establish completion. Do not rewrite working code merely to match this document's wording. |

Before application coding, confirm the source repository: `easybill/` currently contains documentation only. Decide whether to build here or adapt an existing sibling project. Do not copy or change sibling projects without that direction.

## 3. Scope and deliberate limits

Include merchant accounts and catalogue, guest/customer lists, QR handoff, checkout fulfilment, deterministic billing, optional configured coupons, immutable receipts, daily merchant history, customer receipt access, UPI instructions, and manual payment reporting.

Keep the initial system small:
- One shop per merchant account; no staff permissions or multi-branch management.
- Up to 12 rows per customer list initially, with bounded input lengths.
- Deterministic Hindi-English command parsing against confirmed aliases; unsupported commands require correction rather than an inferred action.
- One supported coupon type initially: merchant-configured fixed discount in paise, with optional minimum subtotal and expiry. One coupon per bill; never exceed the subtotal.
- Cash and UPI instructions when configured; neither choice proves payment.
- No automatic stock depletion, payment gateway, GST-compliance claims, customer notifications, analytics dashboard, embedded speech service, or marketing landing page.

No background jobs, separate search service, or additional application framework is required for the initial flow. Prefer existing project helpers and dependencies when adapting code.

## 4. Data ownership and state rules

PostgreSQL is authoritative for accounts, lists, sharing, checkout sessions, products, coupons, bills, and payment reports. The API validates every mutation; browser state is a working view.

| Record | Minimum responsibility |
| --- | --- |
| Merchant, shop, merchant session | Authenticate merchant and scope every catalogue, checkout, and sales operation to one shop. |
| Customer, customer session | Optional registered identity, separate from merchant sessions. |
| Guest session | Opaque cookie-backed identity for private lists; no email required. Explain that losing the session loses private access. |
| Shopping list and rows | Owner identity, ordered requested items, quantity/unit, revision, and durable edits. No invented shop prices. |
| Share token | Hash, list ID, expiry, revocation, and shared-list revision. Raw token is returned only when creating/rotating the link. |
| Product | Shop, name, confirmed aliases, unit, optional variant, price in integer paise, active status. |
| Checkout and lines | Shop-owned draft, accepted source-list snapshot, supplied quantities, resolved product IDs, and server-priced lines. |
| Coupon | Shop-owned code, fixed discount, optional threshold/expiry, active status. |
| Bill and lines | Immutable issued snapshot including names, units, quantities, prices, discount, total, payment choice, and issue time. |
| Payment report | Bill, merchant actor, timestamp, and reported receipt state. Never label this gateway verified. |

Use database constraints and transactions for uniqueness, ownership relationships, issuance, and retry safety. Do not hard-delete products referenced by bills; deactivate them.

Keep requested, supplied, skipped, billed, unpaid, and merchant-reported payment states distinct. Each checkout request row must be fulfilled or explicitly skipped before issuance. Duplicates remain separate requests; do not let one supplied quantity satisfy them twice.

Guest and registered lists use the same list model with exactly one owner. Signing in does not silently transfer guest lists; offer an explicit transfer authorized by both sessions. Signing out must not expose registered lists through a remaining guest session.

Sharing grants read access to that list only, without account details or list mutation. Customer edits after sharing require a new share link; rotation invalidates the old one. Merchant acceptance snapshots the reviewed revision so later list edits cannot silently change an active checkout. Revocation prevents future shared access; it does not erase an already accepted merchant record. Explain this before sharing.

Issued bills remain immutable. Corrections void the original and create a replacement linked to it. An issued bill is not edited when catalogue prices change.

## 5. Interface contract

- Public entry offers Merchant, Customer, and Continue as guest. Registered users can sign in or create an account; merchant tools always require merchant authentication.
- Merchant views: New Sale, History, Products, and minimal shop/payment settings. Customer views: lists, sharing, and receipts.
- Place a compact ordinary text field with voice affordance and add control above the list. Show inserted text for review before applying parsed changes.
- Offer selectable product suggestions only when a shop is known and its catalogue may be accessed. Do not expose a private catalogue through an unauthenticated suggestion request.
- Keep requested items and supplied quantities understandable. Show ambiguous/unknown products with explicit resolution or skip actions.
- Stack entry, list, paper receipt, coupon, payment choice, and final action vertically. No horizontal checkout layout or horizontal scrolling.
- Provide accessible names for icon actions, keyboard focus, comfortable touch targets, readable contrast, loading/empty/error states, visible saving status, and recovery that preserves work.
- Customer list previews without a selected shop show quantities only, not estimated prices or misleading totals.

## 6. Delivery sequence and acceptance gates

Implement one milestone at a time. Start the next only after the current gate passes. Every milestone begins unverified. Record its actual implementation location, checks, results, and remaining limits in this document when work begins.

### M0 — Establish the source and runnable foundation

Confirm the source repository and resolve the proposed decisions above. Inventory reusable code, dependencies, migrations, and applicable agent instructions. Establish documented Next.js, FastAPI, and PostgreSQL startup, environment examples, health checks, and migrations. Preserve existing data and inspect branding identifiers before changes. Keep CORS restricted to configured origins and secrets out of source control.

Gate: a clean checkout starts using documented commands; health checks database reachability; migrations apply to an empty database and rerun safely; development seed is idempotent; a record survives database restart. Existing code receives credit only after these checks pass. Development demo access, if retained, is unavailable outside development.

### M1 — Identity, catalogue, and shop settings

Implement merchant accounts, customer accounts, private guest sessions, session restore, and role-specific sign-out. Use secure password hashing and opaque HttpOnly sessions; protect production cookies and cookie-authenticated mutations against CSRF. Add catalogue create/search/edit/deactivate, aliases, units, variants, and paise prices. Add shop name, UPI VPA or QR image configuration, and minimal coupon configuration with input/upload validation.

Gate: account validation, expiry, restore, and sign-out work; guest lists can be entered without signing in; wrong-role and cross-shop requests fail; catalogue edits persist; invalid quantities/prices/units and duplicate products are rejected; seed data is clearly identified. Validate settings ownership and reject unsafe uploads.

### M2 — Durable customer lists and bounded commands

Implement list create/read/edit, ordered rows, quantity/unit validation, remove, and undo. Persist changes through the API and use revisions to detect conflicting saves. Offer optional explicit guest-to-account transfer. Build the smallest deterministic parser supporting additions, quantity corrections, removal, and undo for the agreed Hindi-English phrases. Preview multi-item changes before applying them atomically.

Gate: guest and registered lists survive reload and service restart; one user cannot read another user's lists; transfer requires ownership of the guest session; sign-out does not leak registered lists; unsupported or ambiguous text leaves data unchanged; edits and undo persist; failed/conflicting saves retain the working input and offer recovery. Never show guessed prices.

### M3 — Share and receive lists

Create, display, rotate, expire, and revoke opaque share links. Store token hashes, limit token lookup requests, and exclude tokens from logs. Provide camera scanning by explicit action, image import, and pasted-link fallback. Validate the expected origin/path/token format; do not fetch arbitrary URLs supplied by a QR. Preview the list before explicit merchant acceptance.

Create or resume a shop-owned checkout for the accepted share/list revision transactionally. Never overwrite an unrelated active draft; let the merchant resume or explicitly abandon it. Stop camera capture when scanning finishes or the scanner closes.

Gate: another browser opens the intended shared list; expired/revoked tokens fail safely; token access cannot modify the list; repeated scans/accept retries resume one checkout; other shops cannot read its draft; camera denial has a working fallback; changed list revisions require fresh review.

### M4 — Fulfilment and server-priced checkout

Support manual New Sale as well as imported lists. Match only active products from the current shop. Record requested quantities separately from supplied quantities, allocate duplicate requests deterministically, support partial fulfilment and explicit skip, and persist draft operations including undo. Apply only compatible unit conversions. Fetch current server prices when adding or explicitly changing a bill line; preserve accepted draft prices until an explicit repricing action with review.

Represent quantities with bounded decimal precision, not binary floating point. Define rounding once: round each line to the nearest paise using half-up rounding, sum rounded lines, then apply the validated fixed discount. Reject excessive precision instead of silently truncating quantities. Show the full calculation in the receipt preview.

Gate: conversion, fractional quantity, line rounding, duplicate allocation, partial fulfilment, undo, skip, and coupon boundaries pass focused tests; foreign/inactive product IDs and invalid units are rejected; unresolved or unfulfilled requests block issuance; catalogue changes cannot silently alter an accepted draft; failed retries cannot apply the same operation twice.

### M5 — Issue, retrieve, and correct bills

Require explicit merchant confirmation. Issue bills in one database transaction using a persisted idempotency key bound to the request contents. Snapshot all line and total fields. Return the existing bill for the same successful retry; reject reuse of a key for different contents. Provide merchant daily history and receipt retrieval.

Registered customers retrieve their own receipts; guests use their original authorized list session. Offer a separate revocable receipt-sharing token when the user explicitly requests a shareable receipt. A list-share token does not automatically authorize receipt access. Support void-and-replace correction with a reason and preserved original history.

Gate: concurrent issue/retry requests create one bill; failed issuance leaves a recoverable draft; issued receipts retain prices after catalogue edits; wrong-owner access fails; customer and guest receipt retrieval works; receipt links can expire/revoke; correction preserves the original and its relationship to the replacement.

### M6 — Payment instructions and manual reporting

Show cash or configured UPI options on the final receipt. UPI displays the exact issued amount and the merchant's configured QR/VPA. Provide fallback instructions when UPI is unavailable. Only an authorized merchant can record receipt of payment, with actor and time; repeat requests do not create duplicate reports. Preserve the distinction between unpaid and merchant-reported received.

Gate: choosing a method, viewing a receipt, or scanning a QR never marks payment received; customers cannot set payment status; wrong-shop changes fail; recorded reports survive reload; no UI copy claims automatic verification.

### M7 — Complete the cross-device pilot flow

Deploy frontend and API over reachable HTTPS with production configuration, migrations, database backups, and logs that omit credentials, bearer tokens, and private list contents. Verify session/cookie behavior across the deployed origins. Prefer one public origin with API routing when deployment permits, to keep cookie behavior simple.

Gate: the entire guest and registered journey works on two physical phones; merchant manual sales also work; narrow phone and desktop layouts remain usable; keyboard access and recovery pass; network interruption preserves drafts; repeated requests do not duplicate rows, checkouts, or bills; restore a backup into a separate database and verify saved records. Document known device and input limitations.

## 7. Verification and stopping rule

Use focused tests for parser behavior, units and money, authorization, token lifecycle, concurrency/idempotency, and immutable snapshots. Use real PostgreSQL for database constraints and transaction checks. Use browser checks for the full role/guest flows, touch layout, keyboard access, camera fallback, and save recovery. Test camera and cross-phone handoff on real hardware over HTTPS.

Run relevant checks after each milestone; avoid rerunning the entire suite for documentation-only changes. Record skipped checks explicitly. Do not mark a milestone complete on the basis of a build alone.

Stop MVP implementation when M0–M7 pass. Do not expand into stock management, gateway integration, notifications, reporting dashboards, or a landing page. A later pilot may target five shops and around 50 customers, comparing at least 30 varied baskets against their usual process. Measure complete checkout time, errors, corrections, failed scans, duplicate saves, and continued use; report observed results without assuming improvement.

## 8. Decisions required before coding

1. Confirm whether `easybill/` is a new build or which existing project supplies the source and data to preserve.
2. Confirm the proposed architecture, guest access, token sharing, and cream/green design in section 2.

Other routine implementation details should be resolved from the chosen repository and the smallest solution that meets these gates. Missing deployment credentials block deployment only; they do not justify simulated success or prevent independent local work after coding is authorized.
