# BillBoley agent guidance

## Scope and current boundary
This file covers the `easybill/` project and is derived from `docs/` as reviewed on 2026-11-30. The folder currently contains documentation only. Do not assume code, agent profiles, running services, or successful checks described in handoffs exist here. Do not modify sibling projects without explicit direction.

Implementation is paused pending clarification of the conflicts below. Documentation review and this guidance file are authorized; application coding is not yet authorized.

## Product understanding
- BillBoley helps neighbourhood kirana merchants turn customer shopping lists into reviewed, catalogue-priced bills and durable receipts.
- Customers prepare lists using text, voice-inserted text, or touch, share them by QR/link, and receive itemized receipts. Merchants accept lists, resolve products, record supplied quantities, review, and explicitly issue bills.
- Support bounded Hindi-English commands, quantity corrections, removal, and undo. Wispr Flow runs separately and inserts text into ordinary inputs; do not assume an embedded speech service.
- Proposed pilot: five shops, about 50 customers, and at least 30 varied test baskets. These are targets, not measured adoption or proven benefits.

## Documentation map
- `docs/plan.md`: declared execution index, feature status, and evidence notes.
- `docs/implementation-breakdown.md`: ordered requirements and acceptance gates, F0 through F9 with F1.1 between F1 and F2.
- `docs/round1-2/prompt.md`: master product requirements; keep below 800 words when updating.
- `docs/agent-coordination.md`: historical role handoffs and API contracts; claims require verification against the actual implementation.
- `docs/architecture.md` and `docs/design.md`: conflicting directions; do not silently treat them as current implementation instructions.
- `docs/round1-2/Activity 3.md` and `activity three.md`: overlapping impact drafts; canonical version is unspecified.

## Consistent requirements to preserve
- Match products only against the selected merchant's catalogue. Never invent prices, variants, coupons, or product matches; require explicit resolution of ambiguity.
- Store money as integer paise. Validate positive quantities, compatible units, role, ownership, and state. Keep requested, supplied, billed, and payment states separate.
- Require merchant review before issuing a bill. Preserve receipt snapshots and original history when correcting bills; retries must not create duplicates.
- A payment selection or scanned UPI QR is not payment confirmation. Record only merchant-reported receipt of payment, with actor and time.
- Provide touch/text fallbacks, visible save errors, draft recovery, accessible controls, and usable phone and desktop layouts. Stop camera tracks after scanning or unmounting.
- Do not expose secrets, customer data, or QR bearer tokens in logs or handoffs. Do not present seed data as real merchant records.
- No live payment gateway, automatic stock deduction, GST-compliance claims, customer notifications, or production-readiness claims in the MVP. Defer the landing page until billing works.

## Execution direction stated by the plan (pending conflict resolution)
- Next.js App Router frontend, FastAPI JSON API, PostgreSQL and migrations; server/database authoritative for shared data, ownership, prices, and totals.
- Separate merchant/customer server sessions; one shop per merchant. Historical contracts use `/auth/*`, `/auth/customer/*`, and merchant-protected `/products`.
- QR sharing uses an opaque random token URL, a stored token hash, expiry, revocation, and rate-limited lookup. Warn that anyone holding a link can read the shared list.
- Checkout is one vertical column on phone and desktop: compact entry and voice/add controls, selectable catalogue suggestions, live itemized paper receipt, optional configured coupon, payment choice, final action.
- Visual direction: warm cream background, centered phone-width layout, white rounded cards, subdued grey copy, green actions, small yellow accents.
- Docs report F0/F1 done, F1.1 in progress, and F2–F9 TODO. Treat these as reported status, not fresh verification. Do not start F2 while F1.1 acceptance remains incomplete.

## Work process after clarification and authorization
1. Locate the intended source code and inspect its applicable agent instructions before editing.
2. Confirm the active feature in `docs/plan.md`; implement one feature and its necessary dependencies at a time.
3. Agree on cross-service API contracts before relying on them. Preserve existing behavior during migration.
4. Run focused acceptance checks and relevant build checks. Record actual commands, outcomes, skipped checks, and blockers; never copy old evidence as a new result.
5. Mark a feature DONE only after its acceptance gate passes. Update `docs/plan.md` with concise evidence and handoffs in `docs/agent-coordination.md` when applicable.

## Conflicts and questions requiring resolution
1. **Source location and status:** `easybill/` has only docs, but handoffs claim completed app/backend work under BillBoley. Is this a fresh build, or should an existing sibling project be the implementation source? Which reported completion states should carry over?
2. **Architecture:** `architecture.md` specifies a single-device local-storage app without accounts and a versioned list embedded in a URL fragment. The plan, feature queue, and master prompt specify accounts, FastAPI/PostgreSQL, and token-based sharing. Confirm whether the architecture document is obsolete.
3. **Design:** `design.md` requires a black/burgundy technical interface, DM Mono/Instrument Serif, and source HTML that is absent here. The product prompt, plan, queue, and handoffs require cream/green phone-width checkout. Confirm the intended design authority.
4. **Guest access:** The prompt promises private cookie-bound guest lists with no account required; the queue allows customer sign-in or limited guest mode; recent handoffs require customer authentication for `/#shopping`. Confirm whether guest lists are required for F2 and how guests enter without signing in.
5. **Supporting docs:** The plan references `prompt.md`, but the actual file is `docs/round1-2/prompt.md`. Two impact drafts also coexist. Confirm the canonical impact draft before editing either; use the actual prompt path for now.

Do not resolve these conflicts by silently deleting requirements or inferring that historical handoffs prove the current project is implemented.
