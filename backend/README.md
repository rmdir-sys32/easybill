# EasyBill API

## Run the full stack with Docker Compose

From the repository root, run `docker compose up --build`. Compose starts PostgreSQL, applies migrations, seeds local demo data, then starts FastAPI and Next.js. Open `http://localhost:3000` for EasyBill and `http://localhost:8000/docs` for the API. Demo accounts are listed below. Data persists in the `easybill-postgres` volume.

This Compose setup is for local development. It uses a development database password unless `POSTGRES_PASSWORD` is set in the shell or a root `.env` file.

FastAPI backend organized as MVC-style layers: `controllers/` handle HTTP routes, `models/` own persistence, and `views/` define request/response shapes. PostgreSQL is the source of truth for users, shops, products, and sessions.

## Local development

This workspace now has a separate local PostgreSQL cluster in `backend/.postgres`, listening on `127.0.0.1:5434`. Its generated connection credentials are in the ignored `backend/.env`. The existing PostgreSQL installation and databases are unchanged. Migrations and demo seeding have been applied to this instance.

After a computer restart, start this database from the backend directory before starting FastAPI:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D .postgres -l .postgres\server.log -o '-p 5434 -h 127.0.0.1' -w start
```

The steps below are for a fresh setup; preserve the existing `.env` when using the configured workspace.

From this directory, create and activate a virtual environment, then install dependencies:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit DATABASE_URL in .env with your local PostgreSQL credentials.
createdb -U postgres easybill
alembic upgrade head
python -m app.seed
```

Start the development server:

```powershell
python -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/health` for the health response or `http://127.0.0.1:8000/docs` for the API explorer. The Next.js client uses `EASYBILL_API_URL` (default `http://127.0.0.1:8000`) and should be restarted after changing its config.

`python -m app.seed` creates demo accounts and a sample shop catalogue idempotently. Seeding is disabled outside development unless `EASYBILL_SEED_DEMO_ACCOUNTS=true` is set; it does not reset existing passwords. Demo sign-in: `customer@easybill.demo` or `merchant@easybill.demo`, password `EasyBill123!`. These shared credentials are for evaluation only, not real customer data.

The demo customer has sample phone `+1 202-555-0143`. The demo merchant is EasyBill Demo Merchant at EasyBill Demo Store, with sample phone `+1 202-555-0142` and nonpayable UPI ID `easybill-demo@easybill.invalid`. Rerunning the seed fills blank demo contact and UPI fields and preserves existing values.

Install test dependencies and run backend tests with `python -m pip install -r requirements-dev.txt` followed by `python -m pytest -q`.

Merchant endpoints use `/auth/*`; customer endpoints use `/auth/customer/*`. Sessions are random server-side tokens stored by hash in PostgreSQL, delivered in role-specific HttpOnly cookies. `/products` requires a merchant session. The client proxy validates sessions before rendering protected pages: `/checkout` requires a customer and `/merchant` requires a merchant. Query parameters never grant or change roles. All other pages require a valid session; `/` and `/login` are public.

Set `EASYBILL_ENVIRONMENT` and `DATABASE_URL` in `.env` when needed. The example file is a template; `.env` is ignored by Git. `GET /health` reports whether PostgreSQL is configured and reachable without exposing the connection string.


## Finalized bills and payment records

Apply all migrations through the current Alembic head. A merchant first saves a real UPI ID via `/merchant/settings`, then finalizes a reviewed cart revision through `/bills/finalize`. Bill snapshots remain unchanged by later cart edits. `/bills` and `/bills/{id}` are role- and ownership-scoped. Customers choose cash, UPI, or shop credit in the cart; only the bill's merchant can confirm cash receipt through `/bills/{id}/confirm-payment`.

Payment status `merchant_confirmed` records a merchant's assertion of receipt. It is not an automatically verified bank or gateway payment. UPI app launches have no payment-status side effect. Audit events and confirmation actor/time are stored in PostgreSQL.


Finalized cart generations are read-only until payment is confirmed. Customers may cancel an unpaid bill and return to the same items in an editable cart via `POST /carts/mine/reopen-transaction` with its `billId`; the cancelled bill is hidden from active bill lists and the cart generation advances. After payment, customers may start a new empty transaction via `POST /carts/mine/new-transaction` with the paid `billId`. Both flows keep the same QR token. The API exposes `generation`, `lifecycle` and `billId` on carts, and `cartGeneration` on bills.

## Shop-credit bookkeeping

Choosing `pay_later` records a charge when the merchant finalizes the bill. Credit is scoped to the customer/shop pair; the customer's remaining balance is derived from ledger charges minus repayments and reversals instead of being stored as one misleading balance on the customer account. Ledger entries retain the shop, customer, bill, recording actor, amount in paise, method, note, and time.

- `GET /bookkeeping/balances` is customer-only and returns positive balances grouped by shop, with shopkeeper name, phone, and recent ledger entries.
- `GET /bookkeeping/customers` is merchant-only and lists customers with outstanding balances for that merchant's shop.
- `POST /bills/{id}/repayments` is merchant-only and accepts an amount in paise, `cash` or `upi`, and an idempotency key. The merchant can record partial or full repayments only for bills belonging to their own shop.
- A full repayment closes the bill. A partial repayment leaves it open and reduces the remaining balance. A pay-later bill with no repayment can be cancelled with a matching ledger reversal; a bill with any recorded repayment cannot be cancelled.
- Repayment status is a merchant report, not independent bank verification. Agree repayment terms directly; EasyBill does not calculate interest or provide regulated lending services.
