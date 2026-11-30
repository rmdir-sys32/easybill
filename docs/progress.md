# EasyBill implementation progress

All timestamps use ISO 8601 with the `Asia/Kolkata` offset.

## 2026-11-30

### 2026-11-30T18:03:55+05:30 — Backend foundation and local PostgreSQL wiring

- Created the backend virtual environment at `backend/.venv` and installed the original FastAPI requirements.
- Confirmed PostgreSQL 18 Windows service is running locally on its default port. The configured `pg_hba.conf` requires SCRAM password authentication.
- Added SQLAlchemy, Psycopg 3, and dotenv dependencies for PostgreSQL connectivity.
- Organized FastAPI code into MVC-style `controllers`, `models`, and `views` packages; added request-scoped database sessions and a database-aware `/health` response.
- Added `DATABASE_URL` to `.env.example` and ignored local `.env`, the virtual environment, and Python bytecode.
- Updated backend setup documentation.
- Database creation/connection verification remains pending because no local PostgreSQL username/password/database were available in the environment. Do not put credentials in this file.

### 2026-11-30T18:05:44+05:30 — API running

- Installed the expanded requirements in `backend/.venv` and compiled the application modules successfully.
- Started the development server with reload at `http://127.0.0.1:8000`.
- Verified `GET /health`: API responds; database is not configured yet, so readiness reports `degraded`.
- PostgreSQL service is available, but database connection and database creation still require the local PostgreSQL credentials.

### 2026-11-30T18:26:38+05:30 — MVC database/auth foundation and frontend session guards

- Added Alembic migration for users, shops, products, and expiring hashed sessions; added development-only idempotent sample seeding for one merchant, one customer, one shop, and three sample products.
- Added Argon2 password hashing, separate customer/merchant sign-in and sign-up endpoints, role-specific HttpOnly cookies, CSRF double-submit checks, sign-out, customer/merchant session restore, and a merchant-only product list endpoint.
- Wired the Next.js login form through a same-origin rewrite to FastAPI. Added server-side session validation in Next.js Proxy; `/checkout` requires a customer session and `/merchant` requires a merchant session. Query parameters cannot grant or change account roles.
- Confirmed Python modules compile, Alembic sees the initial revision, FastAPI exposes the expected auth/health/products routes, and `pnpm exec tsc --noEmit` passes.
- Checked the running frontend without cookies: `/` and `/login` return 200; `/checkout` and `/merchant` redirect to login. API docs are reachable, but the current `/health` response still reports `database_configured: false`, and `backend/.env` does not exist. Migrations and seed data have not run against PostgreSQL yet.
- Confirmed the Next.js API rewrite reaches FastAPI: `GET /api/backend/auth/csrf` returns 200 and sets the CSRF cookie.
- Added automated backend auth/session/CSRF/role/products/seed tests and Next.js Proxy role-tampering tests; updated older frontend tests for API-backed login.
- Test agent results: `python -m pytest -q` passed 12 tests using isolated SQLite; `pnpm test` passed 25 tests across 5 files; `pnpm exec tsc --noEmit` passed. Starlette/httpx emitted a deprecation warning. PostgreSQL migration/seed verification remains blocked by missing connection credentials.

### 2026-11-30T19:34:31+05:30 — Merchant registration and demo UPI

- Added merchant phone and optional UPI ID to registration. The backend saves the UPI ID on the merchant's shop and validates it using the same rules as payment settings.
- Confirmed local PostgreSQL is at migration head and seeded the demo contact details. Updated the demo merchant's UPI ID to a nonpayable placeholder and verified it through authenticated API requests. Bills using that placeholder hide the payment app link.

### 2026-11-30T22:42:01+05:30 — Customer shop-credit bookkeeping

- Added a pay-later payment choice to the customer cart. Merchant bill finalization creates a shop-scoped customer credit charge.
- Added a durable ledger for charges, partial/full repayments, and cancellation reversals. Balance is derived per customer and shop so debts to separate shops cannot be conflated on one customer row.
- Added customer balance/history API and UI showing shopkeeper and shop contact details; added merchant-only shop balances and repayment recording, scoped to bills owned by that shop.
- Added idempotency keys, repayment caps, actor/time audit events, partial-payment state, and authorization/CSRF checks. A pay-later bill with a recorded repayment cannot be cancelled.
- Added Alembic migration `0008_shop_credit_ledger` and updated the backend, client, and root product documentation.
- Checks: backend `compileall` passed; Alembic reports `0008_shop_credit_ledger` as head; FastAPI OpenAPI includes the bookkeeping and repayment routes; `pnpm exec tsc --noEmit` passed; `docker compose -f docker-compose.yaml config --quiet` passed.
- Not run: automated tests. Docker engine is unavailable in this environment, so the migration has not been applied against the running Compose database and the end-to-end flow remains unverified.
