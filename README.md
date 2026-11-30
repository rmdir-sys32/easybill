# EasyBill

EasyBill helps neighborhood shops turn customer shopping lists into reviewed, itemized bills. Customers build and share a cart with a QR link. Merchants open the shared cart, review its items, and finalize a bill. Bills keep a snapshot of the shop, items, prices, and payment choice.

Customers can also choose **Pay later**. EasyBill records the bill as shop credit, shows the balance due to that specific shop and shopkeeper, and lets the merchant record partial or full repayments.

## Voice input

EasyBill is designed for customers to add products by speaking and for shopkeepers to remove or adjust items by voice during review. The Wispr Flow API is not connected to EasyBill. Customers can use the separate Wispr Flow voice-dictation app to put product names into the checkout search field, then add the matched item with the on-screen control. Voice commands for shopkeepers to remove or adjust items are not implemented yet; the merchant portal currently uses on-screen quantity controls. The voice-driven merchant flow remains planned work.

> **Render deployment:** When deploying the frontend on Render, set `EASYBILL_API_URL` to the backend service's public Render URL (for example, `https://your-backend.onrender.com`). Keep `DATABASE_URL` on the backend service only; the frontend calls the API and does not connect directly to PostgreSQL. To enable the public evaluation accounts shown on the landing page, set `EASYBILL_SEED_DEMO_ACCOUNTS=true` on the backend service. These shared accounts are for demos only; do not use them with real customer data.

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

Use these demo accounts to explore the customer and merchant experiences:

| Role | Email | Password |
| --- | --- | --- |
| Customer | `customer@easybill.demo` | `EasyBill123!` |
| Merchant | `merchant@easybill.demo` | `EasyBill123!` |

Docker Compose seeds these accounts locally. On Render, they are created when `EASYBILL_SEED_DEMO_ACCOUNTS=true` is set on the backend service. The public credentials are shared for evaluation; do not use them with real customer data.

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

## Architecture and flows

### Customer-to-merchant flow

The customer shares a cart QR or link. The merchant reviews the live cart and finalizes it as a bill snapshot. Merchant edits are available only when the customer has allowed them.

```mermaid
flowchart LR
    C[Customer signs in] --> L[Build and review cart]
    L --> S[Share cart QR or link]
    S --> M[Merchant signs in]
    M --> R[Scan QR or paste link]
    R --> V[Review shared cart]
    V --> Q{Customer allowed edits?}
    Q -->|Yes| E[Adjust quantities if needed]
    Q -->|No| F[Keep cart read-only]
    E --> B[Finalize bill]
    F --> B
    B --> I[Immutable bill snapshot]
    I --> P[Customer views bill and payment choice]
    P --> CSH{Cash payment?}
    CSH -->|Yes| MC[Merchant records cash received]
    CSH -->|UPI| U[Show configured UPI instructions]
```

### QR cart sequence

The QR contains an opaque cart token. The merchant portal uses that token to fetch the latest cart from the backend.

```mermaid
sequenceDiagram
    actor Customer
    participant Web as Customer web app
    participant API as FastAPI
    participant DB as PostgreSQL
    actor Merchant
    participant Portal as Merchant portal

    Customer->>Web: Add items and quantities
    Web->>API: Save cart with current revision
    API->>DB: Store cart and opaque token
    DB-->>API: Persisted cart
    API-->>Web: Cart token and latest revision
    Customer->>Merchant: Show cart QR
    Merchant->>Portal: Scan QR or paste link
    Portal->>API: Request shared cart using token
    API->>DB: Find cart and current bill state
    DB-->>API: Cart, owner details, revision
    API-->>Portal: Authorized merchant cart view
    Merchant->>Portal: Review and finalize
    Portal->>API: Finalize token and reviewed revision
    API->>DB: Snapshot bill and advance cart revision
    DB-->>API: Saved bill
    API-->>Portal: Finalized bill details
```

### Application architecture

```mermaid
flowchart TB
    Customer[Customer browser] -->|HTTPS / web UI| Next[Next.js frontend]
    Merchant[Merchant browser] -->|HTTPS / web UI| Next
    Next -->|Authenticated API requests| FastAPI[FastAPI backend]
    FastAPI -->|SQLAlchemy and migrations| Postgres[(PostgreSQL)]
    FastAPI --> Auth[Role-specific sessions and authorization]
    FastAPI --> Cart[Shared cart and revision lifecycle]
    FastAPI --> Bill[Bill snapshots and payment reports]
    Auth --> Postgres
    Cart --> Postgres
    Bill --> Postgres
```

## Features

- Customer and merchant sign-up and sign-in with separate roles.
- Customer carts shared with an opaque QR token.
- Merchant cart review and bill finalization.
- Merchant UPI details captured during registration.
- Cash and UPI payment choices; the merchant records cash receipt, while UPI confirmation requires a payment-provider integration.
- PostgreSQL storage, Alembic migrations, and development demo data.
- Role-protected customer and merchant pages and API endpoints.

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

This is a development setup. Payment selection or opening a UPI app does not verify a transfer. Cash receipt is recorded by the merchant; UPI provider confirmation is not integrated yet.
