# EasyBill — Hackathon Demo Video Script

**Target length:** 2–3 minutes  
**Format:** product walkthrough with screen capture and voiceover  
**Audience:** hackathon judges, local shop owners, and customers

## One-line pitch

EasyBill turns a customer's shopping list into a shared, reviewable cart that a neighborhood shop can turn into a clear bill.

## Storyboard and narration

| Time | Screen / action | Voiceover |
| --- | --- | --- |
| 0:00–0:12 | Open on a busy local shop. Show the EasyBill landing page. | “A quick shopping trip should not mean repeating a long list at the counter. EasyBill connects the customer's list to the shopkeeper's checkout.” |
| 0:12–0:28 | Show the customer and merchant entry points. Sign in as the demo customer. | “EasyBill has separate customer and merchant experiences. Each role signs in separately, and protected pages and API actions check that role.” |
| 0:28–0:52 | On customer checkout, add or adjust a couple of items. Show the cart total and payment choice. | “The customer builds a cart, adjusts quantities, and reviews the total. Text can be entered directly or dictated with a voice-typing tool such as Wispr Flow. The demo catalogue and coupon are sample data.” |
| 0:52–1:10 | Tap the QR icon. Hold on the centered QR and show its share link. | “When the list is ready, EasyBill creates a QR link for this cart. The QR carries an opaque cart token rather than putting the product list or personal details directly in the code.” |
| 1:10–1:34 | Switch to the merchant portal. Scan the QR, or paste the share link if camera scanning is unavailable. Show the imported cart. | “The shopkeeper scans the code or opens the link. The merchant portal loads the shared cart from EasyBill, so the shopkeeper and customer are looking at the same current list.” |
| 1:34–1:52 | Show the merchant review, optional quantity adjustment when customer permission is enabled, and bill finalization. | “The merchant reviews the items and can adjust quantities only when the customer has allowed edits. Finalizing creates a bill snapshot, so later cart changes do not rewrite that bill.” |
| 1:52–2:12 | Return to customer receipt/payment view. Demonstrate cash selection and merchant confirmation if the demo environment is ready. | “The customer can choose a payment method supported by the shop. For cash, the merchant records receipt in EasyBill. UPI instructions may be shown when configured, but payment-provider verification is not part of this demo.” |
| 2:12–2:25 | End card with EasyBill name and the customer-to-merchant QR flow. | “EasyBill makes the handoff from shopping list to local-shop bill simpler, clearer, and easier to review.” |

## Flow diagram: customer to merchant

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

## Diagram: what happens when the QR is opened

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

## Diagram: application architecture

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

## Suggested capture checklist

- Use a narrow phone viewport for the customer cart and QR, then a merchant viewport for scanning and review.
- Prepare the demo customer and merchant accounts before recording; do not show passwords on screen.
- Keep one customer cart with two or three sample items so the QR and total are readable.
- Demonstrate the pasted-link fallback if camera permissions or browser QR detection are unavailable.
- If showing payment completion, use cash so the merchant-reported confirmation path is demonstrable.
- Keep a clear shot of the bill snapshot and the customer-to-merchant handoff.

## Accuracy notes for the presenter

- The current checkout catalogue, product prices, and coupon are demo inputs; do not present them as live shop catalogue pricing or validated promotions.
- Voice input means text can be inserted with a voice-typing tool. EasyBill does not currently provide its own speech-recognition service.
- QR access is an opaque cart token, but the current implementation does not yet provide the planned expiry, rotation, and revocation controls. Avoid describing the link as revocable.
- The current merchant view can access the shared cart as an authenticated merchant who has the link. The app protects routes and roles, but do not claim shop-specific cart grants or that the QR itself proves the merchant's identity.
- Cash receipt is manually reported by the merchant. UPI app launch or instructions do not verify a transfer, and UPI payment-provider integration is not implemented.
- The app is a development/demo build. Use only sample data in the recording.
