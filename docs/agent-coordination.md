# Agent coordination

Shared handoff log for the project roles. Human-readable role briefs are in `.agents/`; runnable Codex custom-agent profiles are in `.codex/agents/`. Each role owns its matching section below. Add findings without replacing another role's notes.

## Coordination rules

- `docs/plan.md` is the source of truth for feature order and status. Implement one feature at a time.
- Agree on API contracts here before relying on them across frontend and backend.
- State evidence, blocker, and next action in every handoff. Do not put secrets, customer data, or QR tokens here.
- A role reports completion here; the parent updates feature status only after documented acceptance checks pass.

## Current handoff

- Active feature: `[IN_PROGRESS] F1.1 — Sign-in role choice and customer authentication` (checked 2026-11-30).
- F1 merchant authentication and catalogue are complete. The local database and full-stack startup were verified; see the Docker handoff below.
- Existing merchant API remains `POST /auth/signup`, `POST /auth/signin`, `POST /auth/signout`, `GET /auth/me`, plus authenticated `/products` CRUD. F1.1 adds customer account endpoints under `/auth/customer/*` with a separate customer cookie so merchant sessions and product authorization remain unchanged.
- API health: `GET /health` returns `status`, `service`, `environment`, `database_configured`, and `database_reachable`. API settings use the `BILLBOLEY_` prefix. CORS uses configured `BILLBOLEY_FRONTEND_ORIGIN`.

## Frontend

**Status:** READY FOR HANDOFF  
**Feature:** F0  
**Summary:** Completed F1 frontend integration. Merchant auth uses `/auth/signup`, `/auth/signin`, `/auth/me`, and `/auth/signout`; authenticated Products create/edit use POST/PATCH and Deactivate uses DELETE, then refreshes `/products`. Product API errors are surfaced. Voice is beside the sale command field; coupon and disabled Apply messaging plus Payment method are in receipt review.  
**Files changed:** `app/page.js`, `app/style.css` (plus `app/ApiStatus.js`, `.env.example`).  
**Checks and results:** `pnpm build` passed; Next.js compiled and prerendered `/`.  
**Assumptions / contract:** `GET /health` returns 2xx JSON; API must allow the frontend origin.  
**Blockers / needs:** Coupon redemption remains unavailable until a server-configured offer model exists; API smoke testing still depends on the running backend and merchant credentials.  
**Next action:** Test desktop and phone widths for vertical flow, voice unsupported messaging, coupon unavailable copy, payment selection, and receipt confirmation.

**Icon update:** Added `@phosphor-icons/react` and used Microphone for voice input, Plus for add-to-bill/product actions, and MagnifyingGlass for the catalogue label. Existing text labels remain visible. `pnpm build` passes after the dependency and lockfile update.

### Frontend — Blinkit-inspired checkout pass

**Status:** READY FOR HANDOFF  
**Summary:** Reworked the shared frontend styling into a responsive, phone-width checkout surface: warm cream background, centered narrow desktop column, white rounded panels, subdued grey copy, green action buttons, and a yellow brand/receipt accent. Existing BillBoley identity and functionality remain intact, including voice/text entry, quick add, itemized paper-like bill, coupon/payment review, customer shopping lists, history, and merchant catalogue.  
**Files changed:** `app/style.css`; `docs/agent-coordination.md`.  
**Checks and results:** `pnpm build` passed; Impeccable detector ran against `app/style.css` and returned font-choice warnings only (no blocking layout/accessibility findings).  
**Blockers / needs:** None for the visual pass. Backend/database acceptance remains covered by the existing handoff notes.  
**Next action:** Review at phone and desktop widths in the running app; confirm payment selection and receipt confirmation remain comfortable to tap.

### Frontend — role-first sign-in

**Status:** READY FOR HANDOFF  
**Summary:** Added `/signin` as the first-run role-choice surface for merchants and customers, with sign-in/sign-up toggles. Merchant auth continues using the existing `/auth/signin`, `/auth/signup`, and session behavior; customer auth uses the requested `/auth/customer/*` contract and shows a customer-ready state linking to shopping-list view.  
**Files changed:** `app/signin/page.js`, `app/MerchantAuth.js`, `app/page.js`, `app/style.css`.  
**Checks and results:** `pnpm build` passed; routes `/` and `/signin` prerender successfully.  
**Blockers / needs:** Customer endpoint availability depends on backend implementation; no frontend blocker.

**Latest UI refinement:** Customer sale view now uses a pill-shaped item command field with circular microphone and add controls, followed by a minimal `ITEM / QTY / PRICE` bill ledger with generous fulfilment controls and a separated total. Prices remain sourced from the active merchant catalogue.

**Frontend follow-up (2026-11-30):** Confirmed the role-first page and customer endpoint paths against the implemented customer API contract. Checkout sketch now exposes the microphone as an icon-only circular control with an accessible name, and each bill row has a persisted checkbox state; merchant sign-in/signup routes and session restoration remain unchanged. Updated `.codex/agents/frontend.toml` to the requested `gpt-6-luna` / `medium` model setting. `pnpm build` passed and prerendered `/` and `/signin`.
**Skipped / risk:** Did not change backend, list persistence, or QR behavior. Checkbox is a review marker and does not change the calculated total. Did not run browser interaction or viewport checks; customer account flow still depends on the deployed `/auth/customer/*` API and its cookie configuration.

### Frontend — sign-in landing
**Status:** READY FOR HANDOFF
**Feature:** F1.1
**Summary:** Removed non-working “Back to BillBoley” link. Replaced “WELCOME BACK” and role question with product title “BillBoley” and line “Shopping lists for customers, clear bills for local shops.” Merchant/customer choice and existing sign-in/sign-up/demo flow remain intact.
**Files changed:** `app/signin/page.js`, `app/style.css`, `docs/agent-coordination.md`.
**Visual checks:** Inspected `/signin` at 1280×900 and 390×844. Selected Merchant, checked sign-in form, then used Change role to return to landing.
**Checks and results:** `pnpm dev` remains active at `http://localhost:3000` (session 3191); no production build. Rendered detector timed out at 30 seconds. Static file detector exit 2: parsed-page rules skipped and undercount; 8 existing font findings.
**Skipped / risk:** Did not submit credentials, signup, or demo login; auth logic unchanged.

### Frontend — icon consistency and add controls
**Status:** READY FOR HANDOFF
**Summary:** Centered the input microphone and add icons; standardized add affordances across quick-add and product rows with Phosphor Plus. Replaced action glyphs used for check, remove, navigation, and history with Phosphor icons. Icon-only controls keep accessible names; touch actions use 44px targets. Existing cream, green, and paper styling remains.
**Files changed:** `app/page.js`, `app/signin/page.js`, `app/style.css`, `app/MerchantAuth.js`, `docs/agent-coordination.md`.
**Checks and results:** `pnpm dev` is running at `http://localhost:3000` (session 3191); HTTP GET `/` returned 200 and Next logged page requests without compile errors. Inspected the current Chrome UI at `http://localhost:3001/#sale` and `/#shopping` before edits. File-target detector scan reported that parsed-page rules were skipped (undercount); rendered scan at `http://localhost:3000/` timed out after 30 seconds.
**Skipped / risk:** Could not capture the edited UI: CUA browser host was unavailable and shared Playwright reported its browser was already in use. File-target detector reported parsed-page rules skipped and an undercount; rendered scan timed out after 30 seconds. No production build run, per iteration guidance. Caveman-compress was attempted three times on exactly `docs/round1-2/prompt.md`; two calls failed with `no stderr`, and the final attempt hung and was stopped. The 721-word prompt stayed unchanged; no backup was created.

## Backend

**Status:** READY FOR HANDOFF  
**Feature:** F1  
**Summary:** Implemented merchant sign-up/sign-in with scrypt password hashes and opaque HttpOnly sessions, one shop per merchant, and PostgreSQL-backed product catalogue CRUD with ownership checks.  
**Files changed:** `backend/app/{auth.py,main.py,models.py,security.py}`, `backend/migrations/{002_merchant_catalogue.sql,003_product_uniqueness.sql}`, `backend/scripts/migrate.py`, `docs/agent-coordination.md`.  
**API contract:** `POST /auth/signup` JSON `{email,password,shop_name}` → 201 merchant/shop; `POST /auth/signin` `{email,password}` → 200 merchant/shop; both set HttpOnly `billboley_session` cookie (14-day opaque token). `POST /auth/signout` clears it; `GET /auth/me` returns current merchant/shop. Authenticated catalogue routes: `GET /products?search=&include_inactive=`, `POST /products`, `PATCH /products/{id}`, `DELETE /products/{id}` (deactivate). Product JSON is `{name,aliases[],unit,variant?,price_paise,is_active}`; units are `g|kg|ml|l|piece|pack|dozen`, prices are integer paise, and every query/update is scoped to the session merchant's single shop. CORS is credentialed and limited to `BILLBOLEY_FRONTEND_ORIGIN`.  
**Checks and results:** Applied migrations 002 and 003 to the isolated PostgreSQL 18 cluster. Focused TestClient checks passed: sign-up/sign-in/session, duplicate email, invalid product validation, create/search/update/deactivate, duplicate product prevention, invalid UUID rejection, and cross-merchant update isolation. Python compileall passed.  
**Blockers / needs:** None. Keep database URL and session secrets out of logs and commits.  
**Next action:** Frontend can integrate F1 routes. Parent may mark F1 complete after the testing role confirms its acceptance gate; do not start F2 from this role.

## Testing

**Status:** READY FOR HANDOFF; DATABASE ACCEPTANCE BLOCKED  
**Feature:** F0  
**Summary:** Frontend build, backend import/compile, API health, dependency checks, and existing prototype tests pass. PostgreSQL is running, but migration, seed, and persistence checks need a configured database URL. Docker daemon is unavailable.  
**Files changed:** None (verification only).  
**Checks and results:** `backend/.venv/Scripts/python -m compileall -q backend` PASS; `pip check` PASS; `node billing.test.cjs` PASS (16 checks); `node shopping.test.cjs` PASS (11 checks); `pnpm build` PASS; `pnpm install --frozen-lockfile --ignore-scripts` PASS; `GET http://127.0.0.1:8000/health` PASS (HTTP 200); frontend at port 3000 PASS (HTTP 200).  
**Environment checks:** Root and backend `.env.example` files exist without secrets. CORS allows configured `http://localhost:3000` and rejects `http://localhost:3001`. PostgreSQL service reports Running; Docker daemon is unavailable.  
**Blockers / needs:** No `.env` or process `BILLBOLEY_DATABASE_URL` exists. Do not guess credentials or modify global PostgreSQL state.  
**Next action:** With a configured database, run `python scripts/migrate.py` and `python scripts/seed.py` from `backend`, restart/reconnect, and confirm the seed marker persists. Record evidence before marking F0 done.

### Testing — development demo authentication
**Status:** PARTIAL; browser checks pending
**Feature:** F1.1
**Checks and results:** Live API `GET /health` returned `environment=development`, DB configured/reachable. `POST /auth/demo/signin` succeeded for merchant and customer. Merchant cookie was only `billboley_session`; `/auth/me` and `/products` returned 200, `/auth/customer/me` returned 401. Customer cookie was only `billboley_customer_session`; `/auth/customer/me` returned 200, `/auth/me` and `/products` returned 401. Isolated TestClient with `BILLBOLEY_ENVIRONMENT=production` returned production health and demo signin 404.
**Commands:** PowerShell `Invoke-RestMethod`/`Invoke-WebRequest` against `http://127.0.0.1:8001`; backend `TestClient` with `BILLBOLEY_ENVIRONMENT=production`.
**Skipped / risk:** Frontend one-click navigation, production button hiding, and 390px overflow remain unverified. Root paused browser work due shared Playwright context while frontend fixes UI; resume after frontend handoff. Dev servers remain running. `pnpm build` was already recorded PASS by frontend; no test-role build run.

## Docker handoff

**Status:** READY FOR HANDOFF  
**Scope:** Reproducible local full-stack startup  
**Summary:** Added Docker Compose services for PostgreSQL 18 (`db`), FastAPI (`api`), and Next.js (`web`). Compose uses the internal database address `db:5432`, maps host ports 5434/8001/3001, waits for a healthy database, applies all migrations, and runs the idempotent development seed before serving the API. No `.env` file or external key is needed for the main screen.  
**Files changed:** `docker-compose.yml`, `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `backend/.dockerignore`, `.env.example`, `README.md`, `backend/README.md`, `backend/scripts/migrate.py`.  
**Checks and results:** `docker compose config --quiet` passed; `docker compose up --build -d` passed; all three containers are running with the database healthy; `GET http://localhost:8001/health` returns 200 with PostgreSQL reachable; `GET http://localhost:3001` returns 200; frontend production build passed inside the image.  
**Safety:** `.env.example` contains placeholders only. Existing host services and host-local PostgreSQL were not modified. The Compose volume is project-scoped; `docker compose down -v` removes only that Docker-created development database.  
**Note:** Host port 3000 is occupied by the existing frontend service, so Compose defaults to 3001 to keep both services running. Override `WEB_HOST_PORT` and `BILLBOLEY_FRONTEND_ORIGIN` together only when port 3000 is available.

## Backend - Customer authentication (F1.1)

**Status:** READY FOR HANDOFF  
**Feature:** F1.1  
**Summary:** Added separate PostgreSQL-backed customer accounts and opaque customer sessions. Merchant authentication, its cookie, and product authorization remain unchanged.  
**Files changed:** `backend/app/auth.py`, `backend/app/main.py`, `backend/app/models.py`, `backend/migrations/004_customer_auth.sql`.  
**API contract:** `POST /auth/customer/signup` accepts `{email,password,display_name}` and returns 201 `{customer:{id,email,display_name,role:"customer"}}`; `POST /auth/customer/signin` accepts `{email,password}` and returns the same shape; `POST /auth/customer/signout` returns 204; `GET /auth/customer/me` returns the same customer shape. Customer routes use HttpOnly SameSite=Lax `billboley_customer_session`, opaque 14-day tokens whose SHA-256 hashes are stored in `customer_sessions`; Secure is enabled only when `BILLBOLEY_ENVIRONMENT=production`. Signup trims display names (1 to 120 chars), requires password length 12 to 128 and a normalized valid email; customer request models forbid extra fields.  
**Checks and results:** `backend/.venv/Scripts/python -m compileall -q app` passed; `python scripts/migrate.py` completed with no pending migrations (004 is applied). Focused TestClient check passed for signup and normalized fields, cookie HttpOnly/SameSite=Lax/14-day attributes, session restore, invalid credentials/input, customer cookie not authorizing merchant `/auth/me` or `/products`, and customer signout leaving merchant auth unaffected.  
**Blockers / needs:** None. Frontend can consume the contract above.  
**Next action:** Parent may evaluate F1.1 acceptance; backend role did not update feature status.

**Demo sign-in handoff:** Health says development; show demo buttons. Health fails; hide buttons, keep regular login. Buttons POST {role} to /auth/demo/signin; server sets that role cookie. Merchant enters app; customer sees ready state. pnpm build passed. Did not smoke-test live demo endpoint; it returns 404 outside development. Demo stays signin-only.


## Backend - Development demo authentication

**Status:** READY FOR FRONTEND INTEGRATION  
**Route:** `POST /auth/demo/signin` with `{role:"merchant"|"customer"}`. Development only; other environments return 404. `GET /health` reports the configured environment.  
**Response:** Merchant returns existing signin shape `{merchant:{id,email},shop:{id,name}}` and sets only `billboley_session`. Customer returns `{customer:{id,email,display_name,role:"customer"}}` and sets only `billboley_customer_session`. Both use existing 14-day server sessions. No migration.  
**Seed:** Idempotent reserved accounts created by `python scripts/seed.py` and on first demo signin. Seed helper also rejects non-development environment.  
**Demo credentials:** Merchant `demo-merchant@billboley.local` / `DemoMerchant2026!`; customer `demo-customer@billboley.local` / `DemoCustomer2026!`. The demo signin route bypasses passwords by design; it is local-development only. Never use these credentials outside local development.  
**Checks:** Focused TestClient check passed both signin shapes and cookies, separate customer/merchant authorization, customer-only signout, ordinary password signin for both accounts, and 404 after environment switched to production. `python -m compileall -q app scripts` passed. `python scripts/seed.py` passed twice; duplicate accounts were not created.  
**Limit:** Existing rows with reserved demo emails keep their original passwords; the seed never resets credentials or overwrites account data.
**Environment:** `BILLBOLEY_ENVIRONMENT=development` enables this route and demo-account seeding (development is the default). `BILLBOLEY_DATABASE_URL` must point to the local PostgreSQL database for seeding or sign-in. No demo-specific secret or migration is required.
**Verification (2026-11-30):** `backend/.venv/Scripts/python.exe -m compileall -q app scripts`, `python scripts/migrate.py`, and `python scripts/seed.py` passed. Focused TestClient checks passed both response shapes and cookie isolation, session restore, cross-role rejection, invalid-role 422, normal password sign-in for both seed accounts, and demo-route 404 with production environment. Running `python scripts/seed.py` twice left exactly one demo merchant, customer, and merchant shop. No schema or migration changes.
**Frontend handoff:** Keep regular sign-in available. Show demo role actions only when `/health` reports `environment: "development"`; POST `{role:"merchant"}` or `{role:"customer"}` to `/auth/demo/signin`, then use the matching existing role flow. Customer and merchant sessions remain separate.

### Backend auth guard contract
**Protected API:** `GET /auth/me` and all `/products` methods require a valid merchant session cookie. `GET /auth/customer/me` requires a valid customer session cookie. Missing, expired, or wrong-role-only cookies return HTTP 401. Expiry is checked against PostgreSQL `expires_at`; role checks read separate session tables and cookies. Sign-up, sign-in, sign-out, health, and development-only demo sign-in remain public as appropriate.
**Verification (2026-11-30):** TestClient confirmed 401 for missing sessions on every merchant route and customer session restore; customer cookie cannot call merchant `/auth/me` or `/products`; merchant cookie cannot call `/auth/customer/me`; expired merchant and customer rows return 401. Valid role session restore returns 200. No schema or migration changes.
**Page-guard coordination:** Frontend should keep `/signin` public and validate the matching role session endpoint before protected app content loads; route redirect behavior is owned by the frontend handoff. Frontend should redirect 401/expired sessions to `/signin` and preserve the intended role where its router supports it. API remains the authorization boundary even if a page guard is bypassed.
**Frontend guard result:** `/` validates `/auth/me`; `/#shopping` validates `/auth/customer/me`. Missing, expired, or mismatched-role sessions redirect to `/signin?role=…&next=…`. Sign-in restores the intended role and safe local destination. Frontend build passed; browser and live API smoke checks were skipped. Current guard covers `/` and hash views; apply the same guard to any future page routes.
## Frontend — Development demo sign-in
**Status:** READY FOR HANDOFF
**Feature:** F1.1
**Summary:** Role-specific sign-in now offers an explicit “Sign in as demo merchant/customer” action only after `/health` confirms `environment === "development"`. The action posts `{role}` to `/auth/demo/signin`; merchant proceeds to `/`, while customer sees the existing ready state. Endpoint errors use the existing alert message, and regular sign-in/sign-up remain available.
**Files changed:** `app/signin/page.js`, `docs/agent-coordination.md`.
**Checks and results:** `pnpm build` passed.
**Assumptions / contract:** Uses backend contract documented above and the existing `apiRequest` credentialed cookie handling. Health failures or other environments keep demo controls hidden.
**Skipped / risk:** Did not run browser interaction, viewport, or live API smoke checks. Demo visibility and cookie/session behavior still depend on `/health` and backend development configuration.
### Frontend — Protected app session guard
**Status:** READY FOR HANDOFF
**Feature:** F1.1
**Summary:** The app waits for the matching server session before loading local app state. `/#shopping` requires `/auth/customer/me`; other app views require `/auth/me`. Missing, expired, or wrong-role sessions redirect to `/signin` with the intended role and local destination. Sign-in preselects that role and resumes the destination after merchant sign-in; customer sign-in keeps its ready state and links to the intended destination.
**Files changed:** `app/page.js`, `app/signin/page.js`, `docs/agent-coordination.md`.
**Checks and results:** `pnpm build` passed after the guard implementation.
**Assumptions / contract:** `/auth/me` returns a `merchant` member and `/auth/customer/me` returns a `customer` member for valid matching sessions; invalid or wrong-role sessions fail or omit that member. `/signin` remains public.
**Skipped / risk:** Did not run browser or live API checks. The guard protects the current Next.js app route (`/` and its hash views); additional page routes must apply the same role check if introduced.
