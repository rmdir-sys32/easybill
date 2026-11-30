# BillBoley — master product and build prompt

## Product goal
Build BillBoley, a mobile-first shopping-list and billing platform for neighbourhood kirana shops. Customers prepare a list and show its QR at the counter. Merchants fulfil it by voice or touch, review the bill, and save a receipt. Support loose staples with changing local prices on compatible phones, without dedicated hardware.

## Users and success
Customers can use a guest list or create an account. Merchants need accurate sales priced from their catalogue. Success means a merchant can receive a list, correct it, confirm the amount, and reopen its receipt. Speech or QR scanning never proves fulfilment or payment.

## Entry and accounts
Start with a role choice for Merchant or Customer, followed by sign-in or account creation. Keep customer and merchant sessions separate. Customer accounts do not grant access to merchant inventory or billing tools.

## Customer journey
Use a single-column phone screen with text and voice entry at the top. Start with private guest mode tied to a browser cookie; no customer account is required. Accept short Hindi-English lists such as "2 kilo chawal"; show recognized text for review and allow touch edits. Validate length and item count. Persist lists through FastAPI/PostgreSQL and show save errors. Create a QR/link containing only the list; explain that anyone holding it can read the list. Show product suggestions only when a shop is known; never guess prices.

## Merchant journey
Provide New Sale, Shopping List, History, and Products. Receive QR by camera, image, or pasted link; preview and explicitly accept it. Never overwrite an active draft. Match only against the merchant's catalogue. Flag unknown or ambiguous entries for correction, exact product selection, adding a product, or explicit skip. Never guess a variant or price.

Support Wispr Flow text insertion, typing, and touch controls; Wispr Flow runs separately. Parse bounded Hindi-English multi-item commands, quantity changes, removal, and undo. Validate positive quantities and compatible units such as kilograms and grams. Checklist progress follows draft quantities, including duplicates and undo. Block review while any entry is unresolved or unfulfilled.

Keep merchant checkout in one vertical column on phones and desktop. Put a compact single-line voice/text field with a small speak and add control at the top, then selectable shop-catalogue suggestions and the live itemized list. Render a paper-like receipt below, showing quantity, current unit price, line total, discount, and final total. Place optional coupon entry, payment choice, and the final action in the lower flow. Only show configured coupons and validate them on the server. Payment choice is not payment confirmation.

## Catalogue, pricing, coupons, and payments
Let a shop manage products, units, prices, variants, aliases, and configured coupons. Clearly label demo prices. Fetch current prices from the server and calculate totals in integer paise. Receipts snapshot names, units, quantities, prices, and discounts. Validate coupons server-side; never invent offers. Require explicit merchant confirmation and make retries idempotent. Preserve drafts and report storage errors. UPI is merchant-reported, not verified. Support receipt sharing and daily history.

Customers can choose an available payment method on the final bill. For UPI, show the merchant's configured QR/VPA and instructions. A selected method or scanned QR never marks payment received; only a merchant report can change payment status. No live payment gateway in the MVP.

## Design and experience
Use Next.js as the only application framework and FastAPI with PostgreSQL for the API and durable shared data. Use a warm cream background, centered phone-width column, white rounded cards, subdued grey copy, green actions, a small yellow brand/receipt accent, and a warm paper-like bill. Avoid badge clutter and oversized entry fields. Keep every flow vertically stacked with no horizontal scrolling; make it mobile friendly, readable, keyboard accessible, and clear about empty/error states.

## Boundaries and delivery
Cross-phone QR needs reachable HTTPS. Stop camera capture after scanning. Do not claim GST compliance, verified payment, exact stock, or universal support. Defer automatic stock depletion, enterprise features, and the landing page until billing works. Later use Wispr Flow's content structure as inspiration for the landing page without copying its design or inventing claims or testimonials.

Deliver a running build, concise setup instructions, and meaningful checks for parsing, QR validation, price snapshots, checklist progress, coupon totals, duplicate-save prevention, draft recovery, and mobile usability. Keep this prompt below 800 words and update it when product requirements change.
