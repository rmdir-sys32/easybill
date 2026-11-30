# EasyBill

EasyBill helps neighborhood shops turn customer shopping lists into reviewed, itemized bills. Customers build and share a cart with a QR link. Merchants open the shared cart, review its items, and finalize a bill. Bills keep a snapshot of the shop, items, prices, and payment choice.

## What it includes

- Customer and merchant sign-up and sign-in with separate roles.
- Customer carts shared with an opaque QR token.
- Merchant cart review and bill finalization.
- Shop-owned catalogue and UPI settings.
- Cash and UPI payment choices with merchant-reported receipt confirmation.
- PostgreSQL storage, Alembic migrations, and development demo data.
- Role-protected customer and merchant pages and API endpoints.

## Run with Docker Compose

Install Docker Desktop, then from the repository root run:

```sh
docker compose up --build
```

Compose starts PostgreSQL, applies database migrations, inserts development sample data, and runs FastAPI and Next.js in development mode.

- EasyBill web app: <http://localhost:3000>
- FastAPI docs: <http://localhost:8000/docs>
- API health: <http://localhost:8000/health>

Sample customer and merchant credentials are `customer@easybill.demo` and `merchant@easybill.demo`, with password `EasyBill123!`. They are for local development only.

PostgreSQL data persists in the `easybill-postgres` volume. To use a different local Compose database password, set `POSTGRES_PASSWORD` in the environment or a root `.env` file before starting Compose.

## Local development without Docker

The API setup, PostgreSQL configuration, migrations, and seed instructions are in [backend/README.md](backend/README.md). The Next.js app and its scripts are in [client/README.md](client/README.md).

## Project structure

```text
backend/   FastAPI application, PostgreSQL models, migrations, API tests
client/    Next.js App Router frontend and UI tests
docs/      Product requirements, architecture, and implementation progress
images/    Product and design references
compose.yaml
```

## Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS, shadcn/ui
- Backend: FastAPI, SQLAlchemy, Alembic, Psycopg
- Database: PostgreSQL

This is a development setup. Payment selection or opening a UPI app does not verify a transfer. A merchant must confirm receipt in EasyBill.
