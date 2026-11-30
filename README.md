# EasyBill

EasyBill helps neighborhood shops turn customer shopping lists into reviewed, itemized bills. Customers build and share a cart with a QR link. Merchants open the shared cart, review its items, and finalize a bill. Bills keep a snapshot of the shop, items, prices, and payment choice.

## Features

- Customer and merchant sign-up and sign-in with separate roles.
- Customer carts shared with an opaque QR token.
- Merchant cart review and bill finalization.
- Shop-owned catalogue and UPI settings.
- Cash and UPI payment choices with merchant-reported receipt confirmation.
- PostgreSQL storage, Alembic migrations, and development demo data.
- Role-protected customer and merchant pages and API endpoints.

## Start EasyBill with Docker

Docker Compose is the supported way to run EasyBill. You do not need to install Node.js, Python, or PostgreSQL on your computer. Install and start Docker Desktop, then open a terminal in the EasyBill repository root (the directory containing `docker-compose.yaml`).

Build the images and start the database, API, and web app:

```powershell
docker compose up --build
```

Keep this terminal open to view startup logs. On the first run Docker downloads the required images and installs the application dependencies inside the containers. The backend waits for PostgreSQL, applies database migrations, inserts demo data, then starts the API. The Next.js frontend runs in development mode with the source directory mounted into its container.

Open these addresses after the containers start:

- EasyBill web app: <http://localhost:3000>
- FastAPI interactive API docs: <http://localhost:8000/docs>
- API health check: <http://localhost:8000/health>

### Demo accounts

Use these local development accounts to explore the customer and merchant experiences:

| Role | Email | Password |
| --- | --- | --- |
| Customer | `customer@easybill.demo` | `EasyBill123!` |
| Merchant | `merchant@easybill.demo` | `EasyBill123!` |

These are demo credentials. Do not use them for a public or production deployment.

### Run in the background

To start the application and return to the terminal prompt:

```powershell
docker compose up --build -d
```

Follow logs for all services:

```powershell
docker compose logs -f
```

Or follow one service, for example the backend:

```powershell
docker compose logs -f backend
```

Stop the services:

```powershell
docker compose down
```

Stopping the services keeps the database volume. To delete the database and all its stored data and start from a clean slate, use:

```powershell
docker compose down --volumes
```

### Database connection

The backend connects to PostgreSQL automatically over Docker's internal network. To connect to the database from a desktop database client, use:

| Setting | Value |
| --- | --- |
| Host | `127.0.0.1` |
| Port | `5433` |
| Database | `easybill` |
| Username | `easybill` |
| Password | `easybill-dev-password` |

Port `5433` on your computer maps to PostgreSQL's port `5432` inside Docker. The default password is for local development. To change it, create a `.env` file in the repository root and set `POSTGRES_PASSWORD=your-local-password`. Use the same value for both the backend connection and database container; Compose wires this setting into both.

### Troubleshooting

- **Docker engine is unavailable:** Start Docker Desktop and wait until it reports that the engine is running, then retry the Compose command.
- **A port is already in use:** EasyBill publishes the app on `3000`, the API on `8000`, and PostgreSQL on `5433`. Stop the process using the conflicting host port or update the corresponding left-hand port in `docker-compose.yaml`.
- **The app is still starting:** The first build can take a few minutes. Check `docker compose logs -f` and wait for the backend and client startup messages before opening the app.
- **A database or migration error appears:** Check `docker compose logs -f db backend`. If this is disposable local demo data and you want a fresh database, run `docker compose down --volumes` and start again. This deletes all database contents.

## Project structure

```text
backend/   FastAPI application, PostgreSQL models, migrations, API tests
client/    Next.js App Router frontend and UI tests
docs/      Product requirements, architecture, and implementation progress
images/    Product and design references
docker-compose.yaml
```

## Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS, shadcn/ui
- Backend: FastAPI, SQLAlchemy, Alembic, Psycopg
- Database: PostgreSQL
- Local startup: Docker Compose

This is a development setup. Payment selection or opening a UPI app does not verify a transfer. A merchant must confirm receipt in EasyBill.
