# GMO Payment Gateway — Subproject Analysis (Payment Focus)

> **Last updated:** 2026-04-08

## Project Overview

**Project Name:** Vekin Payment API (GMO Payment Gateway)
**Framework:** NestJS 10.x (Node.js + TypeScript) with Fastify
**Database:** PostgreSQL with Prisma ORM 6.2
**Role:** Centralized payment gateway service that handles all payment processing for the Retohub ecosystem

### Tech Stack

- Runtime: Node.js / TypeScript 5.1
- Framework: NestJS 10.x + Fastify
- ORM: Prisma 6.2 (PostgreSQL)
- HTTP Client: Axios
- Security: JWT, JOSE (JWE/JWS), Argon2
- Accounting: Peak Account API integration
- Storage: Azure Blob Storage, AWS S3
- Testing: Jest + Supertest

---

## Directory Structure

```
gmo-payment-gateway/
├── src/
│   ├── payment/                          # CORE PAYMENT MODULE
│   │   ├── payment.controller.ts         # 6 payment API endpoints
│   │   ├── payment.service.ts            # Core payment logic
│   │   ├── payment.module.ts
│   │   ├── scb.service.ts               # SCB QR code service
│   │   ├── peakaccount.service.ts        # Peak Account invoice/receipt
│   │   ├── peakaccount.module.ts
│   │   ├── common/
│   │   │   ├── merchant-cache.service.ts # Cached merchant lookup (5-min TTL)
│   │   │   ├── concurrency-queue.ts      # SCB request queue (max 3)
│   │   │   └── guards/
│   │   │       └── at.guard.ts           # Merchant API key auth
│   │   └── dto/
│   │       ├── create-payment.dto.ts
│   │       ├── cancel-recurring.dto.ts
│   │       └── peak-account-invoice.dto.ts
│   ├── subscription/                     # Subscription plan management
│   │   ├── subscription.service.ts
│   │   ├── subscription.controller.ts
│   │   └── dto/
│   ├── merchant-management/              # Merchant CRUD + API keys
│   │   ├── merchant-management.service.ts
│   │   ├── merchant-management.controller.ts
│   │   └── dto/
│   ├── report/                           # Transaction reporting
│   │   ├── report.service.ts
│   │   ├── report.controller.ts
│   │   └── dto/
│   ├── logging/                          # Transaction audit logs
│   │   └── logging.service.ts
│   ├── crypto/                           # Encryption/decryption
│   │   └── crypto.service.ts
│   ├── prisma/                           # Database layer
│   │   └── prisma.service.ts
│   ├── utils/
│   │   ├── statuses.enum.ts
│   │   ├── types.ts
│   │   └── product-type.ts
│   └── main.ts
├── prisma/
│   └── schema.prisma                     # Database schema
└── test/
```

---

## Payment Types Supported

| Payment Type | Method | Gateway | Recurring | Use Case |
|--------------|--------|---------|-----------|----------|
| One-Time Card | DEBIT_CARD | 2C2P | No | Direct card payments |
| Recurring Card | DEBIT_CARD | 2C2P | Yes (MONTHLY/YEARLY) | Subscriptions |
| QR Code (C Scan B) | QR_CODE | SCB | No | Mobile/Thai QR payments |

---

## API Endpoints

All endpoints prefixed with `/api/v1`. Authentication via merchant API key in `Authorization` header (except `/callback/confirm`).

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/payment/transaction/card` | POST | Create one-time card payment |
| `/payment/transaction/card/recurring` | POST | Set up recurring card payment |
| `/payment/transaction/card/recurring/cancel` | POST | Cancel recurring payment |
| `/payment/transaction/qr` | POST | Generate QR code payment |
| `/payment/transaction/qr` | GET | Get QR image as PNG |
| `/payment/transaction` | GET | Get transaction by invoice/subscription |
| `/payment/callback/confirm` | POST | Payment confirmation webhook (from 2C2P/SCB) |
| `/payment/transaction/inquiry` | PATCH | Inquiry QR payment status |

---

## Payment Flows

### Flow 1: One-Time Card Payment (2C2P)

1. Merchant calls `POST /payment/transaction/card` with amount, callback URLs
2. Service generates JWT token, sends to 2C2P `/paymentToken` endpoint
3. Creates Transaction (PENDING) + Invoice in a Prisma transaction
4. Returns `webPaymentUrl` — customer redirected to 2C2P hosted page
5. Customer completes payment on 2C2P
6. 2C2P posts confirmation to `POST /payment/callback/confirm` (JWT payload)
7. Service decodes JWT, calls inquiry to verify, maps response code:
   - `0000` = PAID, `1001` = FAILED, `2001` = CANCELED
8. Updates Invoice + Transaction status atomically
9. If `required_documents` includes 'invoice'/'receipt': creates via Peak Account API
10. Sends callback to merchant's `backend_callback_url`

### Flow 2: Recurring Card Payment (2C2P)

1. Merchant calls `POST /payment/transaction/card/recurring` with subscription_plan_id
2. Validates subscription plan exists and merchant has access
3. Creates Subscriptions record (ACTIVE), calculates next charge date
4. Creates JWT with `recurring: true`, `recurringInterval`, `chargeNextDate`
5. Sends to 2C2P, receives `recurringUniqueID`
6. Creates Transaction (RECURRING) + Invoice
7. 2C2P auto-charges on `chargeNextDate`, sends webhook for each charge
8. New Transaction/Invoice created per charge

### Flow 3: QR Code Payment (SCB)

1. Merchant calls `POST /payment/transaction/qr` with amount, expiry, callback URL
2. Generates unique references (ref1, ref2, ref3)
3. Creates Transaction (PENDING, QR_CODE) + Invoice
4. **Async**: Gets SCB OAuth token, sends QR generation request
5. SCB returns `qrImage` (base64) + `qrRawData`
6. Stores QR image in Transaction, sends callback to merchant with QR data
7. Customer scans QR, pays via SCB
8. Verification via:
   - **Inquiry**: `PATCH /payment/transaction/inquiry` — calls SCB inquiry API
   - **Callback**: `POST /payment/callback/confirm` — direct notification
9. Confirmation uses DB row-level locking (`SELECT FOR UPDATE`) to prevent races
10. Updates Transaction + Invoice to PAID
11. Creates Peak Account invoice/receipt if required
12. Sends callback to merchant

### Flow 4: Recurring Cancellation

1. Merchant calls `POST /payment/transaction/card/recurring/cancel` with subscription_id
2. Validates subscription is ACTIVE and owned by merchant
3. Builds XML `RecurringMaintenanceRequest` (processType: 'C')
4. Encrypts with JWE (RSA-OAEP, A256GCM), signs with JWS (PS256)
5. Posts to 2C2P action endpoint
6. Decrypts/verifies response
7. Updates Subscriptions status to CANCELED

---

## Database Models

### Merchants
- `api_key` (unique, encrypted), `callback_url`, `name`
- Relations: Subscriptions[], Invoices[], Transactions[]

### Transactions (Core Payment Record)
- `id` (UUID), `merchant_id`, `subscription_id`
- `payment_type`: ONE_TIME | RECURRING
- `payment_method`: CREDIT_CARD | DEBIT_CARD | QR_CODE
- `payment_gateway`: PAYMENT_2C2P | SCB | OTHER
- `status`: PENDING | PAID | FAILED | CANCELED
- `payment_token`, `recurring_unique_id`
- `reference1`, `reference2`, `reference3` (QR refs)
- `frontend_callback_url`, `backend_callback_url`
- `qr_image_base64`, `expiry_date`
- `required_documents` (JSON — ['invoice', 'receipt'])
- `paid_at`, `qr_at`
- Relations: Invoice (1:1), Subscription (M:1)

### Invoices (1:1 with Transactions)
- `invoice_number` (unique), `amount`, `total_amount`
- `status`, `source` (INTERNAL | SCB | PAYMENT_2C2P | PEAK | OTHER)
- `document`, `document_view` (URLs)
- `peak_invoice_id`, `issued_date`, `due_date`, `paid_at`

### Receipts (1:1 with Invoices)
- Similar fields to Invoices, separate tracking

### Subscriptions
- `merchant_id`, `subscription_plan_id`
- `status`: ACTIVE | INACTIVE | PENDING | CANCELED
- `start_date`, `expire_date`, `charge_next_date`

### SubscriptionPlans
- `name`, `amount` (Decimal), `recurring` (Boolean)
- `recurring_interval` (days), `recurring_interval_type` (MONTHLY | YEARLY)
- `currency_type` (THB | USD | EUR | GBP | JPY)

### TransactionRequestLog / TransactionResultLog
- Audit trail for all gateway calls (request/response payloads as JSON)

---

## Gateway Integrations

### 2C2P

| Operation | Endpoint | Auth |
|-----------|----------|------|
| Payment Token | `POST /paymentToken` | JWT (HS256) |
| Payment Inquiry | `POST /paymentInquiry` | JWT (HS256) |
| Recurring Maintenance | `POST /2C2PFrontend/PaymentAction/2.0/action` | JWE (RSA-OAEP) + JWS (PS256) |

Response Codes: `0000` = Success, `1001` = Failed, `2001` = Canceled, `9900` = Rate limit

### SCB

| Operation | Endpoint | Auth |
|-----------|----------|------|
| OAuth Token | `POST /v1/oauth/token` | appKey + appSecret |
| QR Code Generation | `POST /v1/payment/qrcode/create` | Bearer token |
| Slip Verification | `GET /v1/payment/billpayment/{transRef}` | Bearer token |
| Bill Inquiry | `POST /v1/payment/billpayment/inquiry` | Bearer token |

Rate Limiting: 429 detection, 1s backoff (max 3 retries), ConcurrencyQueue (default 3)

### Peak Account (Accounting)

- `getClientToken()` — HMAC-based session auth
- `createInvoice()` — Generate invoice after payment
- `createReceipt()` — Generate receipt after payment
- Auto-retries on 401 (token refresh)

---

## Key Services

### PaymentService (`payment.service.ts`)
- `processOneTimePayment()` — Card payment setup via 2C2P
- `processRecurringPayment()` — Recurring subscription setup
- `confirmPayment2C2P()` — 2C2P webhook handler
- `confirmPaymentQR()` — QR webhook handler (row-level locking)
- `inquiryTransaction()` — QR status query via SCB
- `cancelRecurring()` — Recurring cancellation via XML/JWE/JWS
- `createPeakAccountInvoice()` / `createPeakAccountReceipt()`

### QRPaymentService (`scb.service.ts`)
- `genQrPayment()` — QR generation entry point
- `processQrPaymentAsync()` — Async SCB API call
- `getAccess()` — OAuth token with retry
- `verifyQRSlipPayment()` — Slip verification
- `inquiryQRPayment()` — QR status inquiry

### PeakAccountService (`peakaccount.service.ts`)
- `createInvoice()` / `createReceipt()` — With auto-retry on 401
- `getClientToken()` — HMAC-based authentication

### Supporting Services
- **AuthGuardMerchant** — Validates API key, attaches merchant to request
- **MerchantCacheService** — In-memory cache, 5-min TTL, O(1) lookup
- **ConcurrencyQueue** — FIFO queue for SCB requests

---

## Webhooks & Callbacks

### Inbound (from gateways)
- **2C2P**: `POST /payment/callback/confirm` — JWT payload with respCode
- **QR/SCB**: `POST /payment/callback/confirm` — transactionId + references

### Outbound (to merchants)
- **Payment Success**: POST to `backend_callback_url` with transaction_id, invoice_number, status, paid_at
- **QR Generation**: POST to `backend_callback_url` with QR image data (async)
- **Invoice/Receipt**: Included in success callback if `required_documents` set

---

## Error Handling

- **Atomicity**: Prisma transactions for all payment state changes
- **Race Conditions**: Row-level locks (`SELECT FOR UPDATE`) for QR confirmation
- **SCB Rate Limits**: 429 detection, 1s backoff, max 3 retries
- **Callback Failures**: Non-blocking (fire-and-forget), logged only
- **Peak Account Failures**: Don't fail payment — logged separately

---

## Consumers

1. **retohub-api** — QR code payments for buyer checkout
2. **retohub-vendor** — QR code payments for partner purchases
