# Retohub Vendor — Subproject Analysis (Payment Focus)

> **Last updated:** 2026-10-07

## Project Overview

**Framework:** FastAPI (Python 3.11+) backend + Next.js 15 (TypeScript) frontend
**Database:** PostgreSQL (prod) / SQLite (dev) with SQLAlchemy ORM
**Role:** Vendor/partner-facing platform for managing purchases, transactions, and payments across multiple vendors

### Tech Stack

- Backend: FastAPI, SQLAlchemy, Celery + Redis, Python 3.11+
- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS, Zustand
- Infrastructure: Docker, Redis (message broker)

---

## Directory Structure (Payment-Related)

```
retohub-vendor/
├── backend/app/
│   ├── api/
│   │   ├── partner/
│   │   │   ├── purchase/              # Single & batch purchase endpoints
│   │   │   │   └── batch/             # Batch purchase
│   │   │   ├── transactions/          # Transaction history & status
│   │   │   ├── transaction-groups/    # Batch grouping & export
│   │   │   ├── credits/              # Credit balance
│   │   │   └── dashboard/            # Income analytics
│   │   ├── vendor/
│   │   │   ├── callback/
│   │   │   │   ├── wepay/            # WePay payment callback
│   │   │   │   └── kabasakal/        # Game delivery callback
│   │   │   ├── transactions/          # Vendor transaction history
│   │   │   ├── transaction-groups/    # Vendor batch grouping
│   │   │   └── dashboard/            # Vendor analytics
│   │   └── payment/
│   │       └── callback/
│   │           └── qrcode/            # QR code payment callbacks
│   ├── models/
│   │   ├── payment.py                 # Payment records
│   │   ├── partner_transactions.py    # Partner transactions (main)
│   │   ├── vendor_transactions.py     # Vendor transaction logs
│   │   ├── partners.py               # Partner master data
│   │   └── products.py               # Product catalog
│   ├── workers/
│   │   ├── purchase_worker.py         # Core purchase processing
│   │   ├── partner_worker.py          # Partner webhook notifications
│   │   ├── receipt_worker.py          # Receipt generation
│   │   └── export_worker.py           # Batch export jobs
│   └── core/
│       ├── auth.py                    # OAuth2/JWT
│       ├── config.py                  # Settings
│       └── limits.py                  # Purchase limits
├── web/
│   ├── app/
│   │   ├── dashboard/page.tsx         # Main dashboard
│   │   └── login/page.tsx
│   ├── components/
│   │   ├── TransactionTable.tsx       # Transaction history view
│   │   ├── TransactionGroupsTable.tsx # Batch grouping view
│   │   ├── BatchDetailModal.tsx       # Batch detail modal
│   │   └── PurchaseModal.tsx          # Purchase interface
│   └── lib/
│       ├── api.ts                     # API client
│       └── types.ts                   # TypeScript types
```

---

## Payment Methods

| Method | Flow | Credits Deducted |
|--------|------|------------------|
| **Credit** (default) | Deducts upfront → queues vendor processing | Immediately |
| **QR Code** | Creates AWAITING_PAYMENT → QR generated → PAID callback triggers processing | After payment confirmed |

---

## Payment Flows

### Credit-Based Payment

```
1. POST /partner/purchase
   - Validates SKU, amount, per-user limits
   - Deducts credits from partner.credit_balance (atomic)
   - Creates PartnerTransaction (status=PENDING)
       ↓
2. Celery: purchase_worker
   - Fetches product vendor (WEPAY, CATSNSOUP, etc.)
   - Creates VendorTransaction
   - Calls vendor API
       ↓
3. Vendor processes (WePay / Cats & Soup)
   - Success → status=PROCESSING
   - Failed → refunds credits, marks FAILED
       ↓
4. POST /vendor/callback/wepay
   - Maps WePay status: "2"=SUCCESS, "4"/"0"=FAILED, "1"=PENDING
   - SUCCESS: stores item codes (serial_code_ref1/2), queues receipt
   - FAILED: refunds credits (idempotent), stores error
   - Queues partner notification webhook
       ↓
5. Celery: partner_worker
   - POSTs to partner.callback_url with status & item codes
```

### QR Code Payment

```
1. POST /partner/purchase (payment_method="qrcode")
   - Creates PartnerTransaction (status=AWAITING_PAYMENT)
   - Does NOT deduct credits
   - Calls GMO Gateway: POST /api/v1/payment/transaction/qr
   - Receives: payment_transaction_id, references, qr_code_url, expiry
   - Creates Payment record (payment_status=PROCESSING)
   - Returns qr_code_url to partner
       ↓
2. User scans QR and pays (external)
       ↓
3. POST /payment/callback/qrcode
   - QR_CODE_GENERATED → uploads QR image, updates Payment
   - PAID → sets Payment=SUCCESS, PartnerTransaction=PENDING, queues purchase_worker
   - FAILED → sets Payment=FAILED, PartnerTransaction=FAILED
       ↓
4. Same as credit flow from step 2 onward
```

### Batch Purchases

```
1. POST /partner/purchase/batch
   - Single batch_partner_tx_id groups multiple items
   - Deducts total_amount (price × quantity) atomically
   - Creates N PartnerTransaction records
   - Queues N purchase_worker tasks
       ↓
2. Each processed independently (same as single purchase)
   - Failures refund individual amounts
```

### Retry Payment

```
POST /partner/transactions/retrypayment
- Checks payment status with GMO Gateway (PATCH /payment/transaction/inquiry)
- Updates Payment status if result differs
- Fails transaction if expiry passed
```

---

## API Endpoints

### Partner (Vendor Portal)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/partner/credits` | GET | Current credit balance |
| `/partner/purchase` | POST | Single purchase (credit or QR) |
| `/partner/purchase/batch` | POST | Batch purchase |
| `/partner/transactions` | GET | Transaction history (paginated, filterable) |
| `/partner/transactions/{partner_tx_id}` | GET | Transaction detail |
| `/partner/transactions/retrypayment` | POST | Retry QR payment inquiry |
| `/partner/transaction-groups` | GET | Batch & single grouping |
| `/partner/transaction-groups/{batch_id}` | GET | Batch detail with all items |
| `/partner/transaction-groups/export` | POST | Export to CSV/Excel |
| `/partner/transaction-groups/export/{job_id}` | GET | Check export status |

### Callbacks (Internal Webhooks)

| Endpoint | Method | Source |
|----------|--------|--------|
| `/vendor/callback/wepay` | POST | WePay payment completion |
| `/vendor/callback/kabasakal` | POST | Kabasakal game delivery |
| `/payment/callback/qrcode` | POST | GMO Gateway QR status |

### Vendor Analytics

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/vendor/transactions` | GET | Vendor-scoped transaction list |
| `/vendor/transactions/{vendor_ref_id}` | GET | Vendor transaction detail |
| `/vendor/transaction-groups` | GET | Vendor batch grouping |
| `/vendor/dashboard/income` | GET | Income dashboard (week/month/year/all) |

---

## Database Models

### Payment
- `partner_transaction_id` (FK)
- `payment_method`: credit, qrcode, creditcard
- `payment_status`: PROCESSING, PENDING, SUCCESS, FAILED
- `payment_transaction_id` (unique, from GMO Gateway)
- `payment_reference1`, `payment_reference2`
- `payment_amount`, `payment_currency`
- `payment_expired_at` (QR expiry)
- `payment_qrcode_url` (QR image URL)
- `payment_callback_data` (JSON — full gateway response)

### Schema update — migrations 063–078 (prod at `b1c2d3e4f5a6`, remote `main` 2026-09-15)

"Listing-first" model with bundles. Changes relevant to reporting:
- **`partner_transactions.product_id` DROPPED (077).** Replaced by `partner_product_id` (FK → `partner_products`, filled on 100% of rows) and `purchase_snapshot` (JSONB, `{kind: single|bundle, listing_name, items[...]}`).
- `partner_products`: `product_id` now nullable (**NULL = bundle**), new `display_name` / `display_description`.
- `partner_product_items` (065/068/072): `(partner_product_id, product_id, display_order)` — every listing's items; 1 row for a single, N for a bundle.
- A bundle is still **one** partner transaction with one `amount` (the bundle price) and one `vendor_transactions` row.
- New: `master_vendors.vendor_integration`, `vendor_product`, `partner_product_categories`, `partner_products_limit`, `purchase_limit_reservations`, `webshop_events`, `partner_transactions.session_id`. Dropped: `products_limit`, `product_category_products`.
- New vendor `ILOVECOOKING` / partner `ilovecooking` (id 4).
- Enums, `payments`, `vendor_transactions`, `partners` unchanged; `created_at` still `timestamp without time zone` (UTC).

How the reporting app links products now:
```
partner_transactions.partner_product_id → partner_products.id
   ├─ product_id → products            (single listing; NULL for bundle)
   └─ partner_product_items (1:m) → product_id → products   (every item)
```

### PartnerTransaction (Main Entity)
- `partner_id` (FK), `partner_product_id` (FK → partner_products; `product_id` was dropped in migration 077)
- `partner_tx_id` (unique, partner-provided)
- `batch_partner_tx_id` (groups batch items)
- `amount` (Numeric 10,2)
- `status`: PENDING, PROCESSING, COMPLETED, FAILED, AWAITING_PAYMENT
- `payment_method`: credit, qrcode, creditcard
- `user_id` (end-user identifier)
- `email` (for receipts)
- `payload` (JSON — full request for audit)
- `server_callback` (JSON — final result: item codes or error)
- `refund_info` (JSON — credit refund tracking)
- `skip_callback` (Boolean)
- Relations: VendorTransactions[], Payments[]

### VendorTransaction (Audit Trail)
- `vendor`: WEPAY, CATSNSOUP, KABASAKAL, etc.
- `vendor_ref_id` (unique — idempotency key)
- `partner_transaction_id` (FK)
- `status`: PENDING, PROCESSING, SUCCESS, FAILED, COMPLETED
- `request_payload`, `response_payload`, `server_callback` (JSON)
- `attempt_number` (retry count)

### Partner
- `name`, `client_id`, `_client_secret_hash`
- `credit_balance` (Numeric 10,2)
- `callback_url` (webhook URL)
- `is_active`, `status`: PENDING_DOCUMENTS → APPROVED → ACTIVE
- Relations: PartnerTransaction[], PartnerProduct[]

---

## Integration with GMO Payment Gateway

### QR Code Payment

**Create QR:**
```
POST {payment_gateway_base_url}/api/v1/payment/transaction/qr
Body: { amount, backend_callback_url, expiry, ref2 }
Response: { qrCodeData: { transaction_id, reference1, reference2, qrcode_url } }
```

**Inquiry:**
```
PATCH {payment_gateway_base_url}/api/v1/payment/transaction/inquiry
Body: { id, reference1, reference2 }
Response: { status: PAID|PENDING|FAILED }
```

**Inbound Callback:**
```
POST /payment/callback/qrcode
Statuses: PAID, FAILED, QR_CODE_GENERATED
```

### Vendor APIs

**WePay:**
- POST form-encoded: username, password, type, pay_to_company, amount, refs, dest_ref
- Callback: POST `/vendor/callback/wepay` — status "2"=SUCCESS, "4"/"0"=FAILED
- Returns: serial_code_ref1/2 (item codes)

**Cats & Soup:**
- JSON POST with X-Api-Key header
- Body: { type: UID_DELIVERY, product_id, quantity, user_id, dest_ref, callback_url }

---

## Key Services

### Purchase Processing (`purchase_worker.py`)
- `process_purchase_task()` — Main worker: routes to vendor, handles errors
- `_process_wepay()` — WePay API call, sets PROCESSING
- `_process_catsnsoup()` — Cats & Soup API call with limits
- `_refund_and_fail()` — Atomic: SQL UPDATE credit_balance + amount, mark FAILED

### Partner Purchase API (`partner/purchase/api.py`)
- `process_credit_payment()` — Deducts credits, creates PENDING transaction
- `process_qrcode_payment()` — Creates AWAITING_PAYMENT, calls GMO Gateway

### Background Workers
- `partner_worker` — POSTs to partner.callback_url with status
- `receipt_worker` — Generates receipt, emails customer
- `export_worker` — Exports transactions to CSV/Excel

---

## Frontend Views (Vendor Portal)

| Page/Component | Purpose |
|----------------|---------|
| **Dashboard** (`dashboard/page.tsx`) | Credit balance, recent transactions, income analytics |
| **TransactionTable** | Transaction history with status badges, pagination, search |
| **TransactionGroupsTable** | Batch + single grouping, expandable detail |
| **BatchDetailModal** | All items in a batch with status, codes, errors |
| **PurchaseModal** | Purchase interface — select SKU, enter amount, optional email |

---

## Settlement & Payout Status

| Feature | Status |
|---------|--------|
| Credit system (prepaid) | Implemented |
| Credit balance check | Implemented |
| Atomic refunds on failure | Implemented |
| Income tracking (vendor dashboard) | Implemented |
| Transaction export (CSV/Excel) | Implemented |
| Payout/withdrawal system | NOT implemented |
| Commission/fee system | NOT implemented |

---

## Error Handling & Safety

- Row-level DB locks during purchase processing
- Atomic credit deduction + refund via SQL UPDATE
- Idempotent refunds (checks `refund_info` before refunding)
- Unique `vendor_ref_id` for vendor API idempotency
- Retry count tracking (`attempt_number`)
- Celery tasks with rate limiting
- Full request/response audit trail (JSON fields)
