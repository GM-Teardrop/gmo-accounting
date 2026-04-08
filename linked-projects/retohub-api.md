# Retohub API — Subproject Analysis (Payment Focus)

> **Last updated:** 2026-04-08

## Project Overview

**Framework:** Django 5.0.2 + Django REST Framework 3.14.0 (Python)
**Database:** PostgreSQL
**Role:** Main backend API for the Retohub marketplace — handles buyer checkout, multi-seller transactions, and payment orchestration

### Tech Stack

- Backend: Django 5.0.2, Django REST Framework
- Database: PostgreSQL (psycopg2)
- Auth: JWT (djangorestframework-simplejwt 5.3.1)
- Task Queue: Celery 5.4.0 + Redis
- WebSockets: Django Channels 4.0.0 + Daphne
- Storage: Azure Blob Storage, AWS S3
- API Docs: DRF Spectacular (OpenAPI)

---

## Directory Structure (Payment-Related)

```
retohub-api/
├── account_v2/              # CURRENT payment/transaction module
│   ├── models.py            # Payment, Transaction, TransactionItem models
│   ├── views.py             # PaymentViewSet, TransactionViewSet, callbacks
│   ├── serializers.py       # Payment & Transaction serializers
│   ├── urls.py              # Payment routing
│   ├── tasks.py             # Celery: wePAY creation, RAV retries
│   └── utils.py             # cancel_payment() helper
├── account/                 # LEGACY (v1) payment module
│   ├── models.py            # v1 Payment, Transaction, Card, Bank
│   └── views.py             # v1 views (mostly read-only)
├── backoffice/              # Admin panel
│   └── views/
│       ├── view_payment.py
│       └── view_wepay_transaction.py
├── coupon/                  # Discount/coupon system
│   └── models.py
├── inventory/               # Item inventory & delivery
├── notification/            # Transaction notifications
├── user/                    # Wallet, KYC, profiles
├── config/                  # Payment fee config
├── utils/
│   └── payment.py           # Shared cancel_payment helper
└── reto/
    └── settings.py          # GMO, wePAY, Kabasakal config
```

---

## Payment Flow (End-to-End)

### Checkout Flow

```
1. Add items to cart
       ↓
2. POST /account/v2/payment/   → Create Payment
   - Validates KYC/email by item type
   - Splits items: express, middleman, official, dbsync, rav
   - Creates Transactions (grouped by seller)
   - Creates TransactionItems
   - Decrements item stock
       ↓
3. PATCH /account/v2/payment/{id}/   → Select Payment Type
   - QR Code: calls GMO Gateway to create QR
   - Applies coupon discount if provided
   - Calculates payment fee from Config
       ↓
4. GMO callback → POST /account/v2/payment/{id}/confirm/
   - QR_CODE_GENERATED → stores QR image (upload to Azure/S3)
   - PAID → confirms payment, triggers item processing
       ↓
5. Process items by type:
   - Express (code): automatic delivery
   - Middleman: seller delivers manually
   - Official (Kabasakal/wePAY): third-party APIs
   - DBSync: database sync
   - RAV: marketplace transfer
       ↓
6. Delivery & confirmation
   - Seller confirms delivery → buyer confirms receipt
   - Transaction → "rate" → "complete"
```

---

## API Endpoints

### Payment

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/account/v2/payment/` | POST | Create payment from cart items |
| `/account/v2/payment/` | GET | List user's payments |
| `/account/v2/payment/{id}/` | GET | Retrieve payment details |
| `/account/v2/payment/{id}/` | PATCH | Set payment type (triggers QR generation) |
| `/account/v2/payment/{id}/cancel/` | POST | Cancel payment |
| `/account/v2/payment/{id}/confirm/` | POST | **Webhook** — payment gateway callback |

### Transaction

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/account/v2/transaction/` | GET | List transactions |
| `/account/v2/transaction/summary/` | GET | Transaction count summary by status |
| `/account/v2/transaction/{id}/` | GET | Retrieve transaction |

### Transaction Items

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/account/v2/item/{id}/confirm-delivery/` | POST | Seller confirms shipment |
| `/account/v2/item/{id}/confirm-receive/` | POST | Buyer confirms receipt |
| `/account/v2/item/{id}/cancel-item/` | POST | Cancel item |
| `/account/v2/item/{id}/secret-data/` | GET | Get delivery codes/accounts |

### External Callbacks (Webhooks)

| Endpoint | Method | Source |
|----------|--------|--------|
| `/account/v2/kabasakal/callback/` | POST | Kabasakal Online (e-pin delivery) |
| `/account/v2/wepay/callback/` | POST | wePAY (payment/delivery) |
| `/account/v2/uid/callback/` | POST | UID marketplace |

---

## Database Models

### Payment (account_v2)
- `user` (FK), `payment_display_id` (UUID-like)
- `payment_type`: qrCode, scbBank, kBank, mastercardVisa
- `status`: pending, paid, canceled
- `base_amount` (item total), `payment_fee` (from config)
- `discount_type`: coupon, promotion, points, cashback, other
- `coupon` (FK, optional)
- `base_amount_discount`, `payment_fee_discount`
- `paid_date`, `created_at`, `updated_at`

### PaymentQRCode (OneToOne with Payment)
- `qr_code_image_url`
- `payment_response` (JSON)
- `transaction_id` (UUID from GMO Gateway)
- `reference_no`, `reference_no_2`, `reference_no_3`

### Transaction
- `payment` (FK), `user_store` (FK), `official_store` (FK)
- `transaction_display_id`
- `status`: toPay, rate, delivery, complete, refund, pending, cancel
- `base_amount`, `created_at`

### TransactionItem
- `transaction` (FK), `item` (FK), `dynamic_item` (FK)
- `type`: express, middleman, official, kabasakal, wepay, dbsync, uid, rav
- `base_amount`, `reto_fee` (platform commission)
- `quantity`, `status`: waiting, delivery, sent, received, cancelByBuyer, cancelBySeller
- `meta` (JSON — type-specific data like RAV transfer status)

### TransactionItemKabasakalOnline (OneToOne)
- `order_no`, `access_key`, `item_code` (encrypted e-pins)
- `service_response` (JSON), `inventory_item`

### TransactionItemWePay (OneToOne)
- `dest_ref`, `wepay_bill_id`, `wepay_transaction_id`
- `item_code` (encrypted), `service_response` (JSON)

### TransactionItemUid (OneToOne)
- `sku_ref1`, `sku_ref2`, `price_id`
- `partner_tx_id` (unique, idempotency)
- `service_response` (JSON)

### Legacy Models (account v1)
- Payment, Transaction, TransactionItem, Card, Bank — mostly read-only now

---

## Integration with GMO Payment Gateway

### Configuration
```python
GMO_PAYMENT_API_KEY = os.environ.get("GMO_PAYMENT_API_KEY")
GMO_PAYMENT_URL = os.environ.get("GMO_PAYMENT_URL")
```

### QR Code Creation
```
POST {GMO_PAYMENT_URL}/api/v1/payment/transaction/qr
Headers: Authorization: {GMO_PAYMENT_API_KEY}
Body: {
  "amount": float,
  "backend_callback_url": "{PRIVATE_HOST}/backend/account/v2/payment/confirm/",
  "expiry": 15,
  "ref2": payment.payment_display_id
}
Response: { "qrCodeData": { "transaction_id", "reference1", "reference2" } }
```

### Callback Handling
1. **QR_CODE_GENERATED** → decodes base64, uploads to Azure/S3, stores URL in PaymentQRCode
2. **PAID** → updates Payment.status → "paid", triggers item processing per type

Security: Uses `transaction_id` (UUID) for callback validation, not public reference numbers.

---

## Key Services & Classes

### PaymentViewSet (`account_v2/views.py`)
- `create()` — Create payment from cart items
- `partial_update()` — Set payment type, trigger QR generation
- `confirm()` — Webhook handler (routes by status)
- `_separate_cart_items()` — Split by type (express/middleman/official/dbsync/rav)
- `_validate_user_buy_permission()` — KYC checks per item type
- `_process_group_and_create_transactions()` — Create transactions grouped by seller
- `perform_qrcode_creation()` — Call GMO Gateway API
- `_handle_qr_code_generation_callback()` — Process QR image callback
- `_handle_payment_confirmation_callback()` — Process PAID callback
- `_process_successful_payment()` — Post-payment item processing

### TransactionItemViewSet (`account_v2/views.py`)
- `confirm_delivery()` — Seller ships, creates lock balance for middleman
- `confirm_receive()` — Buyer confirms, triggers status updates
- `cancel_item()` — Cancel individual item
- `secret_data()` — Return decrypted codes/accounts

### cancel_payment() (`account_v2/utils.py`)
- Atomic cancellation: marks payment canceled, restores cart items, increments stock

### Celery Tasks (`account_v2/tasks.py`)
- `create_wepay_payment()` — Async wePAY bill creation
- `retry_failed_rav_transfers()` — Scheduled RAV transfer retries

---

## Item Processing by Type

| Type | Processing | Delivery |
|------|-----------|----------|
| **express** (code) | Automatic | Instant — codes delivered immediately |
| **middleman** | Manual | Seller ships, buyer confirms receipt |
| **official** (Kabasakal) | API call | Kabasakal delivers e-pins via callback |
| **wepay** | Celery task | wePAY processes, delivers via callback |
| **dbsync** | DB sync | Database integration |
| **uid** | API call | UID marketplace transfer |
| **rav** | API call | RAV marketplace transfer (with idempotency) |

---

## Coupon/Discount System

| Coupon Type | Effect |
|-------------|--------|
| `discount_total_price` | Reduces base_amount |
| `discount_reto_fee` | Reduces platform fee |
| `discount_payment_fee` | Reduces payment fee |
| `cashback` | Refunded after purchase |
| `get_points` | Adds wallet points |
| `item_redeem` | Redeems free items |

Applied during `partial_update()` when selecting QR payment type.

### Payment Fee Calculation
```
Config.payment_fee_qr = { "fat_value": 5, "fat_percent": 2.5 }
payment_fee = (base_amount * 2.5%) + 5
```

---

## Wallet & Lock Balance

- **Wallet**: User's total usable balance (from sales, cashback, etc.)
- **LockBalance**: Temporarily locked funds from sales
  - Locked for N days based on item type (config-driven)
  - Unlocks after retention period
  - Seller can only withdraw unlocked balance

---

## Error Handling & Safety

- `@db_transaction.atomic` for all payment operations
- `select_for_update()` on Payment rows during callback processing
- Celery tasks with rate limiting & retries for wePAY/RAV
- Extensive `prefetch_related` to avoid N+1 queries
- Idempotency keys for RAV calls, `dest_ref` for wePAY
- Encrypted fields for sensitive data (card numbers, item codes)
