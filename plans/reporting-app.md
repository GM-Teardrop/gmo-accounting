# Plan: Payment Reporting App

## Goal

Build a unified payment reporting application that aggregates payment data from all three subprojects (gmo-payment-gateway, retohub-api, retohub-vendor) into a single report source, with summary and detail views, plus manual memo entries for unrecorded payments/withdrawals.

## Requirements

1. **Summary Report** — Aggregated totals, charts, breakdowns by date/status/gateway/project
2. **Detail Report** — Individual transaction listing with filters, search, pagination
3. **Readonly DB Connections** — Connect to 3 PostgreSQL databases as readonly
4. **Memo System** — Add manual payment/withdrawal entries not recorded in any system
5. **Single Source of Truth** — All payment data viewable from one place
6. **Local App** — Runs on localhost, no cloud deployment (all databases are on servers)
7. **Shared App DB** — PostgreSQL on server so multiple users share memos and data
8. **Portable Encrypted Config** — Single file with all DB credentials, export/import with password

---

## Infrastructure

### Stack: **Next.js 15 (App Router) + Prisma Multi-DB + PostgreSQL x4**

| Component | Choice | Reasoning |
|-----------|--------|-----------|
| **Framework** | Next.js 15 (App Router) | Team uses Next.js in retohub-vendor, RSC for direct DB queries |
| **App Database** | **PostgreSQL** (server) | Shared by all users — memos, settings visible to everyone |
| **External DBs** | PostgreSQL x3 (readonly) | Connect to existing subproject databases |
| **Config File** | Single `.gmo-config` file | AES-256-GCM encrypted, portable, password-protected |
| **Runtime** | `localhost:3000` | Each user runs `npm run dev` on their own machine |

### Architecture

```
  User A (localhost)              User B (localhost)
┌────────────────────┐          ┌────────────────────┐
│ Next.js App        │          │ Next.js App        │
│                    │          │                    │
│ ┌────────────────┐ │          │ ┌────────────────┐ │
│ │ .gmo-config    │ │          │ │ .gmo-config    │ │
│ │ (same file,    │ │          │ │ (imported copy) │ │
│ │  same password)│ │          │ │                 │ │
│ └───────┬────────┘ │          │ └───────┬────────┘ │
└─────────┼──────────┘          └─────────┼──────────┘
          │                               │
          └───────────┬───────────────────┘
                      │
        ┌─────────────┼─────────────────────┐
        │             │                     │
        ▼             ▼                     ▼
  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
  │ GMO-PG   │  │ Retohub  │  │ Retohub  │  │ App DB   │
  │   DB     │  │ API DB   │  │ Vendor   │  │ (shared) │
  │(readonly)│  │(readonly)│  │   DB     │  │(read/    │
  │          │  │          │  │(readonly)│  │ write)   │
  └──────────┘  └──────────┘  └──────────┘  └──────────┘
   PostgreSQL    PostgreSQL    PostgreSQL    PostgreSQL
```

### Multi-User Flow

1. **Admin** runs `npm run setup` → enters password + all 4 DB credentials
2. Generates `gmo-accounting.config` (encrypted file)
3. Admin shares this file with team (email, USB, shared drive — file is encrypted)
4. **Other users** place file in project root, run app, enter password on `/unlock`
5. All users see the same memos and shared data (same app DB)

---

## Portable Encrypted Config File

### Design: Single File `gmo-accounting.config`

One file contains everything needed to connect. Any user with the file + password can run the app.

### How It Works

**Create (first time or update):**
```
npm run setup
  → Enter config password
  → Enter App DB credentials (host, port, user, password, database)
  → Enter GMO Gateway DB credentials (readonly)
  → Enter Retohub API DB credentials (readonly)
  → Enter Retohub Vendor DB credentials (readonly)
  → Generates: gmo-accounting.config
```

**Export:**
```
The file IS the export. Copy gmo-accounting.config → give to teammate.
```

**Import:**
```
Teammate places gmo-accounting.config in project root → runs app → enters password.
```

### File Format

```
gmo-accounting.config (binary, encrypted)

Structure:
┌──────────────────────────────────────────┐
│ Magic bytes: "GMOACC" (6 bytes)          │  ← identifies file type
│ Version: 1 (2 bytes)                     │  ← format version
│ Salt (32 bytes)                          │  ← PBKDF2 salt
│ IV (16 bytes)                            │  ← AES-GCM nonce
│ Auth Tag (16 bytes)                      │  ← AES-GCM auth tag
│ Ciphertext (N bytes)                     │  ← encrypted JSON payload
└──────────────────────────────────────────┘

Decrypted payload (in memory only):
{
  "version": 1,
  "app_db": {
    "host": "...", "port": 5432,
    "user": "...", "password": "...",
    "database": "gmo_accounting"
  },
  "gmo_gateway": {
    "host": "...", "port": 5432,
    "user": "...", "password": "...",
    "database": "..."
  },
  "retohub_api": {
    "host": "...", "port": 5432,
    "user": "...", "password": "...",
    "database": "..."
  },
  "retohub_vendor": {
    "host": "...", "port": 5432,
    "user": "...", "password": "...",
    "database": "..."
  }
}
```

### Encryption Details

- **Key Derivation**: PBKDF2 (100k iterations, SHA-512) from password + random salt
- **Encryption**: AES-256-GCM (authenticated — tamper-proof)
- **No plaintext**: Password never stored, decrypted content only in memory
- **Wrong password**: AES-GCM auth tag fails → clear error message
- All using Node.js built-in `crypto` module — no extra packages

### Settings Page (`/settings`)

- **View**: Shows connected DB hosts (masked passwords) and connection status
- **Export**: Download current `gmo-accounting.config` file
- **Import**: Upload a `gmo-accounting.config` file (validates with password)
- **Re-setup**: Change password or update individual DB credentials → re-encrypts file

---

## Database Connections

| Connection | Database | Access | Purpose |
|------------|----------|--------|---------|
| `app` | App DB | **READ/WRITE** | Memos, settings — **shared by all users** |
| `gmo_gateway` | GMO Payment Gateway DB | **READONLY** | Transactions, Invoices, Receipts |
| `retohub_api` | Retohub API DB | **READONLY** | Payments, Transactions, TransactionItems |
| `retohub_vendor` | Retohub Vendor DB | **READONLY** | PartnerTransactions, VendorTransactions |

All 4 are PostgreSQL on servers. The app itself runs locally.

### Readonly Enforcement
- Dedicated PostgreSQL **readonly users** for each external DB
- Prisma schemas for external DBs: introspection only, no migrations
- Only the `app` DB runs Prisma migrations

---

## App Pages & Features

### 0. Unlock Page (`/unlock`)
- Password input field
- Reads `gmo-accounting.config` from project root
- Decrypts → initializes all 4 Prisma clients in memory
- Redirects to Dashboard on success
- Shows error on wrong password or missing file

### 1. Dashboard — Summary Report (`/`)
- Total payment volume (today / week / month / custom range)
- Payment count by status (paid, pending, failed, canceled)
- Revenue breakdown by gateway (2C2P, SCB, WePay, etc.)
- Revenue breakdown by source project
- Trend charts (daily/weekly/monthly)
- Memo impact (manual adjustments total)

### 2. Detail Report (`/transactions`)
- Unified transaction table across all 3 projects + memos
- Columns: date, source, gateway, type, amount, status, reference
- Filters: date range, project, gateway, status, payment method
- Search by transaction ID / invoice number / reference
- Export to CSV / Excel
- Pagination

### 3. Memo Manager (`/memos`)
- Add manual payment/withdrawal entry (date, amount, type, description, category)
- Edit / delete memos
- Memos appear in summary + detail reports (tagged as "Manual")
- Attach reference info (optional)

### 4. Settings (`/settings`)
- View DB connection status (connected/error per DB, masked passwords)
- Export `gmo-accounting.config` (download)
- Import `gmo-accounting.config` (upload + password validation)
- Re-setup credentials (change password or DB connections)
- Date range defaults, currency display

---

## Project Structure

```
gmo-accounting/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout + navigation
│   ├── page.tsx                  # Dashboard (summary report)
│   ├── unlock/
│   │   └── page.tsx              # Password unlock page
│   ├── transactions/
│   │   └── page.tsx              # Detail report
│   ├── memos/
│   │   └── page.tsx              # Memo manager
│   ├── api/
│   │   ├── auth/                 # Unlock/session endpoints
│   │   ├── transactions/         # Data fetching
│   │   ├── memos/                # Memo CRUD
│   │   ├── export/               # CSV/Excel export
│   │   └── config/               # Import/export config file
│   └── settings/
│       └── page.tsx
├── components/
│   ├── dashboard/                # Summary charts & cards
│   ├── transactions/             # Transaction table & filters
│   ├── memos/                    # Memo form & list
│   └── ui/                       # Shared UI components
├── lib/
│   ├── crypto.ts                 # AES-256-GCM encrypt/decrypt + PBKDF2
│   ├── config.ts                 # Read/write/validate gmo-accounting.config
│   ├── db/
│   │   ├── clients.ts            # Prisma client manager (init after unlock)
│   │   ├── gmo-gateway.ts        # GMO Gateway DB queries
│   │   ├── retohub-api.ts        # Retohub API DB queries
│   │   ├── retohub-vendor.ts     # Retohub Vendor DB queries
│   │   └── app.ts                # App DB queries (memos)
│   ├── types.ts                  # Unified transaction types
│   └── utils.ts                  # Date, currency, formatting
├── prisma/
│   ├── schema/
│   │   ├── app.prisma            # App DB schema (PostgreSQL — memos, settings)
│   │   ├── gmo-gateway.prisma    # GMO Gateway readonly schema
│   │   ├── retohub-api.prisma    # Retohub API readonly schema
│   │   └── retohub-vendor.prisma # Retohub Vendor readonly schema
│   └── migrations/               # Only for app DB
├── scripts/
│   └── setup.ts                  # CLI: create gmo-accounting.config
├── gmo-accounting.config         # Encrypted config (git-ignored)
├── public/
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

### .gitignore additions
```
gmo-accounting.config
```

---

## Unified Transaction Type

```typescript
type UnifiedTransaction = {
  id: string;
  source: 'gmo-gateway' | 'retohub-api' | 'retohub-vendor' | 'memo';
  date: Date;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'failed' | 'canceled';
  type: 'payment' | 'withdrawal' | 'refund' | 'subscription' | 'memo';
  paymentMethod: 'credit_card' | 'qr_code' | 'bank_transfer' | 'credit' | 'manual';
  gateway: '2c2p' | 'scb' | 'wepay' | 'catsnsoup' | 'kabasakal' | 'uid' | 'rav' | 'manual';
  reference: string;
  description: string | null;
  metadata: Record<string, any> | null;
};
```

---

## App DB Schema (PostgreSQL — shared)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("APP_DATABASE_URL") // set dynamically after unlock
}

model Memo {
  id          String   @id @default(uuid())
  date        DateTime
  amount      Decimal  @db.Decimal(12, 2)
  type        String   // PAYMENT, WITHDRAWAL, ADJUSTMENT
  category    String?
  description String
  reference   String?
  attachment  String?
  createdBy   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

---

## Implementation Steps

### Phase 1: Project Setup
- [ ] Initialize Next.js 15 with App Router, TypeScript, Tailwind CSS
- [ ] Set up Prisma with multi-datasource configuration (all PostgreSQL)
- [ ] Define app DB schema (memos) and run migration on app DB
- [ ] Define readonly Prisma schemas for 3 external databases
- [ ] Add `gmo-accounting.config` to .gitignore

### Phase 2: Encrypted Config System
- [ ] Implement `lib/crypto.ts` — AES-256-GCM encrypt/decrypt + PBKDF2 key derivation
- [ ] Implement `lib/config.ts` — read/write/validate `gmo-accounting.config` (with magic bytes + version)
- [ ] Implement `scripts/setup.ts` — CLI to create config file (prompt password + 4 DB credentials)
- [ ] Implement `lib/db/clients.ts` — Prisma client manager (init all 4 clients after unlock)
- [ ] Build unlock page (`/unlock`) — password input, decrypt config, init clients
- [ ] Add middleware — redirect to /unlock if not unlocked
- [ ] Build settings page — view connections, export/import config file

### Phase 3: Data Layer
- [ ] Build query functions for GMO Gateway transactions
- [ ] Build query functions for Retohub API payments/transactions
- [ ] Build query functions for Retohub Vendor partner transactions
- [ ] Create unified transaction normalizer (map each source → UnifiedTransaction)
- [ ] Build aggregation functions for summary data

### Phase 4: Memo System
- [ ] Implement Memo CRUD API routes (app DB)
- [ ] Build Memo form component (add/edit)
- [ ] Build Memo list with delete confirmation
- [ ] Integrate memos into unified transaction stream

### Phase 5: Dashboard (Summary Report)
- [ ] Total volume cards (today/week/month/custom)
- [ ] Status breakdown chart (pie/donut)
- [ ] Gateway breakdown chart (bar)
- [ ] Source project breakdown
- [ ] Trend line chart (daily/weekly/monthly)
- [ ] Date range picker
- [ ] Memo adjustments summary

### Phase 6: Detail Report
- [ ] Unified transaction table component
- [ ] Filter sidebar (date, project, gateway, status, method)
- [ ] Search bar (reference, invoice, transaction ID)
- [ ] Pagination
- [ ] CSV/Excel export endpoint

### Phase 7: Polish
- [ ] Navigation & layout
- [ ] Loading states & error handling
- [ ] Responsive design

---

## Key Dependencies

| Package | Purpose |
|---------|---------|
| `next` (15.x) | Framework |
| `react` (19.x) | UI |
| `@prisma/client` | ORM + multi-DB |
| `prisma` | Schema + migrations |
| `tailwindcss` | Styling |
| `recharts` or `@tremor/react` | Charts |
| `date-fns` | Date utilities |
| `exceljs` | Excel export |
| `zod` | Validation |
| `lucide-react` | Icons |
| `tsx` | Run setup script |
| `prompts` | CLI input for setup script |

Crypto: Node.js built-in `crypto` — no extra packages.

---

## Security Summary

| Concern | Solution |
|---------|----------|
| DB credentials on disk | Single encrypted file (`gmo-accounting.config`), AES-256-GCM |
| Sharing credentials | Export/import the config file — only works with the password |
| Wrong password attempt | AES-GCM auth tag verification fails → clear error, no partial decrypt |
| Plaintext .env | Not used for any credentials |
| External DB writes | Readonly PostgreSQL users + readonly Prisma schemas |
| Config file in git | `.gitignore` excludes it |
| Password storage | Never stored — entered per session, held in memory only |
| Multi-user data | Shared PostgreSQL app DB — all users see same memos |
