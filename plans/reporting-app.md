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
8. **Portable Encrypted Config** — Single file for export/import with password (password only asked on export and import, NOT on app startup)

---

## Infrastructure

### Stack: **Next.js 15 (App Router) + Prisma Multi-DB + PostgreSQL x4**

| Component | Choice | Reasoning |
|-----------|--------|-----------|
| **Framework** | Next.js 15 (App Router) | Team uses Next.js in retohub-vendor, RSC for direct DB queries |
| **App Database** | **PostgreSQL** (server) | Shared by all users — memos, settings visible to everyone |
| **External DBs** | PostgreSQL x3 (readonly) | Connect to existing subproject databases |
| **Config Storage** | Local `config/credentials.enc` (git-ignored, encrypted) | Machine-key encrypted, app decrypts automatically |
| **Config Transfer** | Encrypted `gmo-accounting.config` | Password only for export/import between users |
| **Runtime** | `localhost:3000` | Each user runs `npm run dev` on their own machine |

### Architecture

```
  User A (localhost)                  User B (localhost)
┌─────────────────────────┐        ┌─────────────────────────┐
│  Next.js App            │        │  Next.js App            │
│                         │        │                         │
│  config/credentials.enc │        │  config/credentials.enc │
│  (encrypted, git-ignored)│       │  (encrypted, git-ignored)│
│  machine-key auto-decrypt│       │  machine-key auto-decrypt│
│  no password on startup │        │  no password on startup │
└────────┬────────────────┘        └────────┬────────────────┘
         │                                  │
         └────────────┬─────────────────────┘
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

### Multi-User Setup Flow

```
1. Admin sets up first time:
   ┌──────────────────────────────────┐
   │  npm run setup  (or /settings)   │
   │  → Enter 4 DB credentials        │
   │  → Encrypted & saved to config/credentials.enc │
   │  → App works immediately          │
   └──────────────┬───────────────────┘
                  │
2. Admin exports for team:
   ┌──────────────┴───────────────────┐
   │  Settings page → Export           │
   │  → Enter export password          │
   │  → Downloads gmo-accounting.config│
   │  → Share file with team           │
   └──────────────┬───────────────────┘
                  │
3. Teammate imports:
   ┌──────────────┴───────────────────┐
   │  Settings page → Import           │
   │  → Upload gmo-accounting.config   │
   │  → Enter import password          │
   │  → Decrypts → re-encrypts with machine key │
   │  → Saves to config/credentials.enc │
   │  → App works immediately          │
   └──────────────────────────────────┘
```

---

## Config System

### Two-Layer Design — Both Encrypted

**Layer 1: Local config** (`config/credentials.enc`) — git-ignored, encrypted at rest
- Encrypted with **machine-derived key** (AES-256-GCM)
- App decrypts automatically on startup — **no password needed**
- Key derived from: `os.hostname() + os.userInfo().username + os.homedir() + APP_SALT`
- Tied to the machine + OS user — cannot be read if file is copied to another machine
- If this file is missing → app redirects to `/setup` page

**Layer 2: Portable config** (`gmo-accounting.config`) — encrypted transfer file
- Encrypted with **user-provided password** (AES-256-GCM + PBKDF2)
- Password **only asked when exporting or importing**
- Portable — can be shared between users, works on any machine with the password

### How Encryption Works

```
LOCAL FILE (config/credentials.enc)
  Key source:  machine-derived (hostname + username + homedir + app salt)
  Key method:  SHA-256 hash of combined machine identity
  Encryption:  AES-256-GCM
  Password:    NOT needed — auto-derived from machine
  Portability: NO — only works on the same machine + OS user
  Purpose:     Credentials never stored as plaintext on disk

EXPORT FILE (gmo-accounting.config)
  Key source:  user-provided password
  Key method:  PBKDF2 (100k iterations, SHA-512)
  Encryption:  AES-256-GCM
  Password:    REQUIRED — entered on export and import
  Portability: YES — works on any machine with the password
  Purpose:     Securely share credentials between team members
```

### Machine-Derived Key (Local File)

```typescript
import { createHash } from 'crypto';
import os from 'os';

const APP_SALT = 'gmo-accounting-v1'; // hardcoded app identifier

function getMachineKey(): Buffer {
  const identity = [
    os.hostname(),
    os.userInfo().username,
    os.homedir(),
    APP_SALT,
  ].join('::');
  return createHash('sha256').update(identity).digest();
}
```

- No password prompt — deterministic per machine + user
- File is encrypted on disk — not readable by other users or if copied elsewhere
- If user changes machine → must re-import from `gmo-accounting.config`

### File Format (Both Files)

```
Binary structure:
┌──────────────────────────────────────────┐
│ Magic bytes: "GMOACC" (6 bytes)          │  ← identifies file type
│ Version: 1 (1 byte)                      │  ← format version
│ Type: 'L' or 'P' (1 byte)               │  ← L=local, P=portable
│ Salt (32 bytes)                          │  ← PBKDF2 salt (portable) or zeros (local)
│ IV (16 bytes)                            │  ← AES-GCM nonce
│ Auth Tag (16 bytes)                      │  ← AES-GCM auth tag
│ Ciphertext (N bytes)                     │  ← encrypted JSON payload
└──────────────────────────────────────────┘

Decrypted content (in memory only):
{
  "app_db":         { "host", "port", "user", "password", "database" },
  "gmo_gateway":    { "host", "port", "user", "password", "database" },
  "retohub_api":    { "host", "port", "user", "password", "database" },
  "retohub_vendor": { "host", "port", "user", "password", "database" }
}
```

### Export Flow (Settings Page)
1. User clicks "Export Config"
2. Modal asks for an **export password**
3. Decrypts local `config/credentials.enc` (using machine key)
4. Re-encrypts with AES-256-GCM using the user's password (PBKDF2)
5. Downloads `gmo-accounting.config` (portable, type='P')

### Import Flow (Settings Page or Setup Page)
1. User clicks "Import Config"
2. Uploads `gmo-accounting.config` file
3. Modal asks for the **import password**
4. Decrypts portable file using password
5. Re-encrypts with machine-derived key
6. Saves as `config/credentials.enc` (local, type='L')
7. App reloads with new connections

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

### 0. Setup Page (`/setup`) — first-time only
- Shown when `config/credentials.enc` doesn't exist
- Two options:
  - **Manual**: Enter 4 DB credentials directly → encrypts with machine key → saves locally
  - **Import**: Upload `gmo-accounting.config` + password → decrypts → saves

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
- **Connection Status**: Shows each DB connection status (connected / error), masked passwords
- **Edit Credentials**: Update individual DB connections
- **Export Config**: Enter password → download encrypted `gmo-accounting.config`
- **Import Config**: Upload file + enter password → decrypt → update local config
- **Preferences**: Date range defaults, currency display

---

## Project Structure

```
gmo-accounting/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout + navigation
│   ├── page.tsx                  # Dashboard (summary report)
│   ├── setup/
│   │   └── page.tsx              # First-time setup / import
│   ├── transactions/
│   │   └── page.tsx              # Detail report
│   ├── memos/
│   │   └── page.tsx              # Memo manager
│   ├── api/
│   │   ├── transactions/         # Data fetching
│   │   ├── memos/                # Memo CRUD
│   │   ├── export/               # CSV/Excel export
│   │   └── config/               # Import/export encrypted config
│   └── settings/
│       └── page.tsx
├── components/
│   ├── dashboard/                # Summary charts & cards
│   ├── transactions/             # Transaction table & filters
│   ├── memos/                    # Memo form & list
│   └── ui/                       # Shared UI components
├── lib/
│   ├── crypto.ts                 # AES-256-GCM encrypt/decrypt + PBKDF2
│   ├── config.ts                 # Read/write credentials.enc (machine key) + encode/decode .config file (password)
│   ├── db/
│   │   ├── clients.ts            # Prisma client manager (decrypts credentials.enc on startup)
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
├── config/
│   └── credentials.enc           # Local DB credentials (git-ignored, machine-key encrypted)
├── scripts/
│   └── setup.ts                  # CLI: create credentials.enc interactively
├── public/
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

### .gitignore additions
```
config/credentials.enc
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
  url      = env("APP_DATABASE_URL")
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

### Phase 1: Project Setup ✅
- [x] Initialize Next.js 15 (16.2.2) with App Router, TypeScript, Tailwind CSS
- [x] Set up Prisma with multi-datasource configuration (all PostgreSQL)
- [x] Define app DB schema (memos) — `prisma/schema/app.prisma`
- [x] Define readonly Prisma schemas for 3 external databases
- [x] Add `config/credentials.enc` and `gmo-accounting.config` to .gitignore

### Phase 2: Config System ✅
- [x] Implement `lib/crypto.ts` — AES-256-GCM encrypt/decrypt + PBKDF2 key derivation
- [x] Implement `lib/config.ts` — read/write `credentials.enc` (machine key) + encode/decode `.config` (password)
- [x] Implement `scripts/setup.ts` — CLI to create `config/credentials.enc` interactively
- [x] Implement `lib/db/clients.ts` — Prisma client manager (decrypts credentials.enc on startup)
- [x] Build setup page (`/setup`) — first-time manual entry or import with password
- [x] Build settings page — view connections, export (with password), import (with password)
- [x] Add proxy (`proxy.ts`) + client-side config check hook (Next 16 renamed middleware → proxy)

### Phase 3: Data Layer ✅
- [x] Build query functions for GMO Gateway transactions
- [x] Build query functions for Retohub API payments/transactions
- [x] Build query functions for Retohub Vendor partner transactions
- [x] Create unified transaction normalizer (`lib/db/unified.ts`)
- [x] Build aggregation functions for summary data

### Phase 4: Review & Adjust Report Columns/Formulas ✅
- [x] Present unified transaction columns and mapping from each source DB
- [x] Present summary aggregation formulas (totals, breakdowns, calculations)
- [x] User reviews: split `date` into `paidDate` (nullable) + `createdAt`; GMO reference = `tx.id` (for cross-system joining)
- [x] Update types and query functions based on feedback

### Phase 5: UI — Dashboard & Detail Report (moved up, skip memos for now)
- [x] API routes: /api/summary, /api/transactions
- [x] Navigation layout (sidebar with nav.tsx)
- [x] Dashboard page (/) — summary cards, breakdowns by status/source/gateway/method
- [x] Transactions page (/transactions) — data table, filters, search, pagination
- [x] Date range picker with 3 time modes (UTC, Local UTC+7, Bank 23:00-22:59)
- [x] Fix Invoice join: actual column is `transactions_id` (plural), restore amounts
- [x] Summary uses gmo-gateway only as primary source of received amounts
- [ ] Review data mappings on real data, fix as needed

### Phase 6: Memo System (deferred)
- [ ] Implement Memo CRUD API routes (app DB)
- [ ] Build Memo form component (add/edit)
- [ ] Build Memo list with delete confirmation
- [ ] Integrate memos into unified transaction stream

### Phase 7: Charts & Polish
- [ ] Status breakdown chart (pie/donut)
- [ ] Gateway breakdown chart (bar)
- [ ] Source project breakdown
- [ ] Trend line chart (daily/weekly/monthly)
- [ ] CSV/Excel export endpoint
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
| DB credentials on disk | `config/credentials.enc` — AES-256-GCM encrypted with machine-derived key, git-ignored |
| Sharing credentials | Export re-encrypts with user password → `gmo-accounting.config` |
| Importing credentials | Password to decrypt → re-encrypted with machine key → saved as `credentials.enc` |
| App startup | Decrypts `credentials.enc` with machine key — **no password prompt** |
| File copied to other machine | Machine key differs → decryption fails → must re-import with password |
| External DB writes | Readonly PostgreSQL users + readonly Prisma schemas |
| Wrong import password | AES-GCM auth tag fails → clear error, nothing saved |
| Multi-user data | Shared PostgreSQL app DB — all users see same memos |
