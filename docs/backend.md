# EasyBill backend requirements

This document carries the UI and product contracts into backend implementation. Current checkout and account screens are prototypes; demo credentials, catalogue, coupon, and payment choices are hardcoded and must not be treated as real accounts, offers, prices, or payments.

## Stack and runtime

- Backend: Python FastAPI JSON API.
- Persistence: PostgreSQL with versioned, repeatable migrations. Database is authoritative for shared lists, catalogue, checkout drafts, bills, coupon rules, and payment reports.
- Frontend: Next.js App Router. Keep API origin in environment configuration; allow credentialed CORS only for configured frontend origins.
- Use development mode for current local work. Never put secrets in source, logs, handoffs, or `.env.example`.
- Provide `/health` with service/environment and database configured/reachable status. Do not expose credentials or connection strings.
- Document local setup, environment variables, migrations, development seed, and startup for API and database.

## Roles, identity, and sessions

- Support merchant and customer roles with separate authorization boundaries and separate server-managed sessions.
- One merchant owns one shop for the initial MVP. Every catalogue, checkout, history, settings, and payment query must be scoped to that shop.
- Merchant and customer sign-up, sign-in, session restore, and sign-out. Customer credentials must never authorize merchant endpoints; merchant credentials must never authorize customer-only endpoints.
- Hash passwords using a current password-hashing function. Use opaque, random, expiring server-side sessions in HttpOnly cookies; configure SameSite and Secure appropriately per environment.
- Protect cookie-authenticated mutations against CSRF. Validate and normalize email, password length, display name, and shop name server-side. Rate-limit authentication and public token endpoints.
- Frontend currently displays placeholder credentials `merchant@easybill.demo` / `EasyBill123!` and `customer@easybill.demo` / `EasyBill123!`. These are illustrative only. If demo login is implemented, enable it only in development, seed idempotently, never reset existing accounts, and return 404 in production.
- Keep `/signin` or landing and registration role selection public. Protected routes must check the matching server session; API authorization remains authoritative if frontend guards are bypassed.

## Catalogue and money

- Product fields: name, confirmed aliases, unit, optional variant, price in integer paise, and active state. Initial units: `g`, `kg`, `ml`, `l`, `piece`, `pack`, and `dozen`.
- Merchant API: authenticated list/search, create, edit, and deactivate. Never return or mutate another shop's products. Referenced products are deactivated, not hard deleted.
- Reject invalid names, units, variants, prices, quantities, and foreign product IDs. Do not infer product variants, prices, coupon offers, or catalogue matches.
- Calculate bill totals on the server using integer paise and defined decimal quantity precision/rounding. Browser totals are previews only.
- Existing UI's milk/rice/bread amounts and `EASY20` discount are demos; remove them from production behavior or explicitly seed them as labeled development fixtures only.

## Shopping lists and sharing

- Support private lists owned by either a guest session or customer account. Guest lists must work without registration. A list has ordered rows with product text, requested quantity/unit, and revision.
- Guest identity uses an opaque cookie. Guest-to-account transfer requires both guest session ownership and authenticated customer action; never silently expose guest lists after role changes or sign-out.
- List endpoints validate owner, row count, input length, positive quantities, units, and revisions. Edits persist; stale edits return a conflict without discarding user input.
- QR/share links contain an opaque random token only, never product names, prices, user identifiers, or personal information. Store a cryptographic hash, expiry, revocation state, and list/revision association. Return raw token only on creation/rotation; redact it from logs.
- Sharing grants read access only to that list. Rotation/revocation invalidates old access. Explain bearer-link access in UI. Merchant acceptance snapshots reviewed list revision; later edits do not silently alter an active checkout.
- Customer controls whether a merchant may change a shared list. Default is read-only. Persist the permission against the shared-list revision on the server; never trust a client-provided permission flag as authorization. The share token stays stable across item and permission changes. Every mutation checks current server permission. Explicit link revocation is separate from cart changes.
- An authorized merchant scan resolves the token to the customer display name, phone number, itemized bill preview, total, and selected payment method. Only return data covered by the customer's active share permission. Scanning a list is not bill acceptance or payment confirmation.
- Merchant edits require both an active share grant and explicit customer permission. Enforce permission, ownership, revision, and shop scope on every server mutation. Record actor, time, before/after values, and resulting revision. Revoke or expire grants cleanly.
- Current live cart implementation stores one cart per customer in PostgreSQL. QR links use `/merchant#cart=<opaque-token>`. Both pages poll every second; merchant browser storage contains cart references only. The server enforces role, ownership, CSRF, edit permission and revision. Prices and coupons still use demo inputs; totals are previews, not issued bills.

## Checkout and bill lifecycle

- Merchant can start a manual sale or accept a shared list. Show preview and require explicit acceptance. Never overwrite an unrelated active draft; support resume or explicit abandon.
- Checkout sessions and rows belong to one shop. Track requested, supplied, skipped, resolved, and billed quantities separately. Duplicate requested rows cannot be satisfied twice by the same supplied quantity. Unknown/ambiguous rows must be resolved or explicitly skipped before issue.
- Use the selected shop's active catalogue and current server price when adding/repricing a line. Preserve accepted draft prices until explicit reviewed repricing. Store immutable bill snapshots of item name, unit, quantity, unit price, discount, payment choice, line total, and final total.
- Issuing requires explicit merchant confirmation and an atomic transaction. Use an idempotency key bound to request content; retries return the existing bill, and conflicting reuse fails. Corrections void and replace with history preserved; never mutate an issued snapshot.
- Customer can retrieve only their own issued receipts; guest receipt access uses authorized guest ownership or a separate explicit receipt-sharing token. A shopping-list token does not grant receipt access.

## Coupons and payments

- Coupon is optional and server configured by shop. Initial simple rule: fixed paise discount, optional minimum subtotal and expiry, one per bill, discount capped at subtotal. Reject invalid, expired, inactive, wrong-shop, and duplicate redemption.
- Payment choices express preference only. Support cash and configured UPI instructions; no live payment gateway in current MVP.
- UPI configuration is shop-owned VPA or QR asset. Show issued bill amount and fallback if unavailable. Viewing/scanning a UPI QR must never change payment status.
- Only authorized merchant can record “reported received,” with actor and timestamp. Keep unpaid and merchant-reported states distinct. Never claim automatic verification.

## API contracts and errors

- Preserve existing merchant endpoints when present: `POST /auth/signup`, `POST /auth/signin`, `POST /auth/signout`, `GET /auth/me`, authenticated `/products` CRUD, and `GET /health`.
- Customer endpoints: `POST /auth/customer/signup`, `/signin`, `/signout`, and `GET /auth/customer/me`, with a separate customer cookie.
- Shared-list endpoints should include customer-owned create/update, explicit permission update and token rotation/revocation, and a merchant-only token resolve/accept flow. Merchant item edits must be rejected unless the persisted customer grant allows them.
- Use stable JSON response models and HTTP status codes; validation failures return field-level details without secrets. Return 401 for absent/expired/wrong-role sessions, 403 for authenticated but unauthorized ownership attempts where useful, 404 for absent/revoked public tokens, 409 for stale edits and idempotency conflicts, and 422 for invalid input.
- Keep API errors recoverable in UI. Failed saves preserve drafts and expose a retry path.

## Verification gates

- Migrations work from an empty database and rerun safely. Seed is idempotent; persistent rows survive database restart.
- Test signup/signin/session restore/signout/expiry, cookie isolation, wrong-role rejection, CSRF protection, rate limits, and development-only demo behavior.
- Test input validation, product ownership, duplicate prevention, list privacy, guest transfer, revision conflicts, share expiry/revocation, token redaction, and cross-shop isolation.
- Test quantity/unit parsing boundaries, integer-pa​​ise rounding, duplicate fulfilment, coupon bounds, draft recovery, price snapshots, issuance transactions, retry idempotency, immutable receipts, and payment-report ownership.
- Verify all high-risk authorization and calculation rules against PostgreSQL, not only mocked storage. Never claim a check passed unless it was run and its result recorded.

## Frontend handoff

- Keep one vertical checkout flow; demo catalogue values remain visibly labeled until real API data is connected.
- Account CTA role must be explicit: merchant or customer. Login and registration screens use the matching role endpoint and session.
- Preserve pistachio as primary, almond yellow for primary actions, baby pink for secondary surfaces, and dark ink for contrast. Use Phosphor icons only.
- Payment choice is not confirmation. Coupon text in UI must come from API configuration once integrated.
- Keep touch targets, accessible labels, keyboard focus, empty/error/loading states, and phone-width layout. Voice input uses ordinary text insertion (for example Wispr Flow); no backend speech service is assumed.


## Live cart endpoints

- GET /carts/mine: current customer-owned cart, or null before creation.
- PUT /carts/mine: create/update the authenticated customer cart; preserve its token and require current revision (409 for stale edits).
- GET /carts/shared/{token}: merchant fetches the current cart, total, and customer edit permission.
- PATCH /carts/shared/{token}/quantity: merchant quantity delta with current revision; enforce customer permission inside the locked transaction (403 if disabled, 409 if stale).
- Migration 0002_shared_carts persists contents and revisions. Pages synchronize at one-second intervals, using polling.
- Follow-up production work: token hashing, expiry and explicit revocation; verified catalogue pricing; merchant/shop-specific grants and edit audit history. Current tokens grant any authenticated merchant who possesses the link access to the cart.


## Account identity on customer carts

- Migration 0003_account_phone adds an optional account phone field. Existing accounts keep an empty phone; never replace missing account data with a demo number.
- Customer registration captures phone number. Auth signup/signin/me responses include phone.
- Checkout displays signed-in account name/phone as read-only account details. Cart writes do not change account identity.
- All customer and merchant cart responses resolve name and phone from the cart owner's User record, overriding old cart snapshots and ignoring client-supplied identity values.


## Finalized bills and merchant-reported payments

Implemented with migration `0004_bills_and_payments`:

- Merchant registration collects owner name, phone, shop name, email, password, and optional UPI ID. Registration and payment settings use the same UPI ID format validation. An empty ID keeps the shop cash only until configured.
- `GET /merchant/settings` and CSRF-protected `PUT /merchant/settings` (`{upi_id}`) are merchant-only and scoped to the merchant's own shop. The development seed supplies a nonpayable demo UPI ID and bills using it hide the UPI app link.
- `POST /bills/finalize` accepts `{token, revision}` for a scanned live cart. It locks the cart and creates a bill for the authenticated merchant's shop and that customer, freezing customer name/phone, shop name/UPI ID, items/prices, subtotal, discount and total. Customer edit permission affects cart edits; it does not stop the merchant finalizing a reviewed read-only list.
- A unique constraint on shop/cart/revision makes duplicate finalization idempotent. A stale revision without a prior bill returns 409. An empty cart cannot be finalized. Later cart/account/shop-setting changes do not rewrite the bill snapshot.
- `GET /bills` lists only the authenticated customer's own bills or the merchant's shop bills; `GET /bills/{id}` uses the same ownership checks. Bill IDs are opaque. Other owners see 404; wrong-role mutations return 401.
- `PATCH /bills/{id}/payment-method` accepts `{method: "cash" | "upi"}` for the bill-owning customer only while unpaid. UPI requires an existing UPI ID in that finalized snapshot. A cart's legacy card preference, or UPI preference without merchant configuration, defaults the finalized bill to cash.
- `POST /bills/{id}/confirm-payment` accepts `{method}` from the bill-owning merchant only. The method must match the current customer-selected method. It atomically records status `merchant_confirmed`, the confirming merchant user ID, method and UTC time. Repeating the same confirmation returns the existing receipt; conflicting methods return 409. Customer payment-method changes after confirmation also return 409.
- Every mutation checks CSRF. Row locks serialize method selection and confirmation, and bill events retain actor/time/details for finalization, payment-method changes and merchant confirmation. No endpoint edits the snapshot or erases a receipt.
- Bill response uses camelCase: `id`, `cartId`, `cartRevision`, `customerName`, `customerPhone`, `shopName`, `upiId`, `items`, `subtotal`, `discount`, `total`, `paymentMethod`, `status`, `confirmedAt`, `confirmedBy`, `createdAt`.
- Status `merchant_confirmed` is a merchant's report of receipt, **not independently verified payment**. Opening/returning from a UPI app has no server payment effect. No payment transfer, bank lookup, gateway/webhook verification or UPI-account ownership verification is implemented.
- Existing cart product prices and coupon remain demo inputs; finalized bill amounts faithfully snapshot that preview. Production billing still requires authoritative shop-catalogue pricing and configured coupon validation before finalization.


## Transaction lifecycle (supersedes cart-revision finalization uniqueness)

Migration `0005_transaction_lifecycle` adds persistent cart generations. The one stable cart token remains unchanged across transactions.

- Every cart response includes `generation`, `lifecycle` (`draft`, `awaiting_payment`, `paid`) and `billId` (null for draft). Bill responses include `cartGeneration`.
- Finalization atomically freezes the cart generation and bumps cart revision so polling clients detect the change. There is globally one bill per cart/generation, bound to its first finalizing merchant shop. Repeated finalization by the same shop returns that bill; another shop gets 409.
- Both customer cart PUT and merchant quantity changes reject any finalized generation with 409, including paid ones. Bill payment selection remains customer-controlled while unpaid, and only its own merchant can confirm receipt.
- Merchant payment confirmation also bumps cart revision. Paid UI must show the receipt, with no cart-edit controls.
- `POST /carts/mine/new-transaction` is customer-only, CSRF-protected, with `{billId}`. It accepts only the customer's matching paid current bill, increments generation/revision, resets items/coupon/edit permission and payment preference, and preserves stable token/cart ID. Repeating a previous paid bill request returns the current cart without resetting newer data. Unknown/other-customer bill gets 404; unpaid gets 409.
- A `new_transaction_started` audit event records the actor and new generation. Cart locking serializes finalize, cart edits, reset and payment confirmation; bill locking also serializes payment selection/confirmation.
- Migration preserves existing snapshots, assigns chronological historical generations per cart, and treats the latest as the current transaction. No bill/payment records are removed.
