# BillBoley execution plan

Build the complete basic MVP one feature at a time. The detailed, ordered feature queue and acceptance gates live in [implementation-breakdown.md](implementation-breakdown.md). The phone-first checkout layout contract is also documented there: single-column voice/text entry, live paper receipt, configured coupons, and payment choice.

## Stack
- Frontend: Next.js App Router, mobile-first and desktop responsive.
- Backend: Python FastAPI with a JSON API.
- Persistence: PostgreSQL and schema migrations. The server/database is authoritative for shared lists, inventory, checkout sessions, bills, and payment states.
- Keep the existing prototype usable while migrating behavior into the real services. Do not replace durable data with hard-coded records or in-memory state.

## Agent execution contract
Use these tags in this file to track work:

- `[TODO]` not started.
- `[IN_PROGRESS]` the only feature currently being implemented.
- `[BLOCKED: reason]` waiting on a named external dependency or user-provided configuration.
- `[DONE]` implementation and acceptance checks pass.

Select the first `[TODO]` feature in `implementation-breakdown.md`. Implement only that feature and necessary dependencies, run its stated checks, fix failures, then change its tag here to `[DONE]` and add a short evidence note. Never move on while the feature is incomplete. Change `prompt.md` to match behavior only when implementation decisions change the product requirements. Defer features that depend on missing credentials and record the block without stubbing them as real.

## Ordered feature status
- F0 Repository and local development foundation — `[DONE]`
- F1 Product catalogue and merchant workspace — `[DONE]`
- F1.1 Role selection and customer account entry — `[IN_PROGRESS]`
- F2 Customer list and voice/text entry — `[TODO]`
- F3 Shareable customer QR lifecycle — `[TODO]`
- F4 Merchant QR receive and checkout session — `[TODO]`
- F5 Inventory-backed fulfilment and voice-assisted checklist — `[TODO]`
- F6 Issue bill and customer receipt view — `[TODO]`
- F7 UPI QR payment presentation — `[TODO]`
- F8 Responsive, accessibility, and recovery pass — `[TODO]`
- F9 HTTPS staging and supervised pilot readiness — `[TODO]`

## Current feature
`[IN_PROGRESS] F1.1 — Sign-in role choice and customer authentication`

When a feature is completed, update its status and attach concise evidence (files/behavior, commands, outcome) before starting the next feature. Keep this file as the execution index; put detailed behavior and acceptance criteria in `implementation-breakdown.md`.


F0 evidence: frontend production build, backend dependency/compile checks, API health, existing prototype checks, PostgreSQL migration, idempotent seed, and seed persistence across a database restart all pass. The isolated local database is stored under `backend/.pgdata`, bound to loopback port 5433, and its credentials are only in ignored `backend/.env`.

F1 evidence: merchant sign-up/sign-in/session restore, one-shop ownership, and PostgreSQL-backed product create/search/update/deactivate are implemented. Backend acceptance passed 21 focused scenarios including validation, duplicate handling, cross-merchant isolation, cookie sessions, and persistence across database restart. Frontend production build passed; Playwright loaded the app at desktop and 390px mobile widths. The interface is a centered, single-column cream-and-green checkout with compact voice/text entry and a paper-style bill.

F1.1 is the only active feature. F2 remains `[TODO]`; its planned MVP path is customer list editing and persistence, with QR link creation deferred to F3.



