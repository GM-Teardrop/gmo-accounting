# Plan: Payment Reporting App

## Goal

Build a unified payment reporting application that aggregates payment data from all three subprojects (gmo-payment-gateway, retohub-api, retohub-vendor) into a single report source, with summary and detail views, plus manual memo entries for unrecorded payments/withdrawals.

## Requirements

1. **Summary Report** — Aggregated totals, charts, breakdowns by date/status/gateway/project
2. **Detail Report** — Individual transaction listing with filters, search, pagination
3. **Readonly DB Connections** — Connect to 3 PostgreSQL databases as readonly
4. **Memo System** — Add manual payment/withdrawal entries not recorded in any system
5. **Single Source of Truth** — All payment data viewable from one place
6. **Local Only** — Runs on localhost, no cloud/server deployment (only SQL servers are remote)
7. **Encrypted Credentials** — All DB usernames/passwords encrypted at rest, never stored in plaintext

---

## Infrastructure

### Stack: **Next.js 15 (App Router) + Prisma Multi-DB + SQLite (local)**

| Component | Choice | Reasoning |
|-----------|--------|-----------|
| **Framework** | Next.js 15 (App Router) | Team uses Next.js in retohub-vendor, RSC for direct DB queries |
| **App Database** | **SQLite** (local file) | No extra server needed — just a file at `data/app.db` |
| **External DBs** | PostgreSQL x3 (readonly) | Connect to existing subproject databases |
| **Credentials** | AES-256-GCM encrypted file | Master password unlocks at startup, never plaintext on disk |
| **Runtime** | `localhost:3000` | `npm run dev` — runs locally on the user's machine |

### Architecture

```
  User's Local Machine
┌──────────────────────────────────────────────────────┐
│                                                      │
│   Next.js 15 App (localhost:3000)                    │
│  ┌────────────────────────────────────────────────┐  │
│  │  Dashboard │ Detail Report │ Memos │ Settings  │  │
│  └──────────────────┬─────────────────────────────┘  │
│                     │                                │
│  ┌──────────────────┴─────────────────────────────┐  │
│  │            Prisma ORM (Multi-DB)               │  │
│  └──┬──────────┬──────────────┬───────────────┬───┘  │
│     │          │              │               │      │
│     │          │              │          ┌────┴────┐ │
│     │          │              │          │ SQLite  │ │
│     │          │              │          │ app.db  │ │
│     │          │              │          │(local)  │ │
│     │          │              │          └─────────┘ │
│     │          │              │                      │
│  ┌──┴──────────┴──────────────┴───┐                  │
│  │  config/credentials.enc        │                  │
│  │  (AES-256-GCM encrypted)       │                  │
│  │  unlocked by master password    │                  │
│  └────────────────────────────────┘                  │
└─────┼──────────┼──────────────┼──────────────────────┘
      │          │              │
      ▼          ▼              ▼          (network)
 ┌─────────┐ ┌─────────┐ ┌──────────┐
 │ GMO-PG  │ │ Retohub │ │ Retohub  │
 │   DB    │ │ API DB  │ │ Vendor   │
 │(readonly)│ │(readonly)│ │  DB     │
 │         │ │         │ │(readonly)│
 └─────────┘ └─────────┘ └──────────┘
  PostgreSQL   PostgreSQL   PostgreSQL
```

---

## Credential Security

### How It Works

1. **First Run** — `npm run setup` prompts user to enter:
   - Master password (used to derive encryption key via PBKDF2)
   - DB credentials for each of the 3 PostgreSQL databases (host, port, user, password, dbname)
   
2. **Encryption** — Credentials saved as `config/credentials.enc`:
   - Key derived from master password using **PBKDF2** (100k iterations, SHA-512)
   - Encrypted with **AES-256-GCM** (authenticated encryption)
   - Random salt + IV stored alongside ciphertext
   - Result: `{ salt, iv, authTag, ciphertext }` — all binary, no plaintext

3. **App Startup** — User enters master password via unlock page (`/unlock`):
   - Password → PBKDF2 → key → decrypt `credentials.enc`
   - Credentials held **in memory only** for the session
   - Prisma clients initialized with decrypted connection strings
   - Password/key never written to disk

4. **Session** — Credentials stay in memory until the app is stopped:
   - No cookies, no localStorage for credentials
   - Restart app → must enter master password again

### File Format (`config/credentials.enc`)
```
No plaintext anywhere. Binary structure:
[salt:32 bytes][iv:16 bytes][authTag:16 bytes][ciphertext:N bytes]

Decrypted content (JSON, in memory only):
{
  "gmo_gateway": { "host", "port", "user", "password", "database" },
  "retohub_api": { "host", "port", "user", "password", "database" },
  "retohub_vendor": { "host", "port", "user", "password", "database" }
}
```

### What's NOT Used
- No `.env` file for DB credentials (only for non-sensitive config like PORT)
- No plaintext config files
- No hardcoded connection strings

---

## Database Connections

| Connection | Database | Access | Storage |
|------------|----------|--------|---------|
| `gmo_gateway` | GMO Payment Gateway DB | **READONLY** | Remote PostgreSQL |
| `retohub_api` | Retohub API DB | **READONLY** | Remote PostgreSQL |
| `retohub_vendor` | Retohub Vendor DB | **READONLY** | Remote PostgreSQL |
| `app` (default) | Reporting App DB | **READ/WRITE** | **Local SQLite** (`data/app.db`) |

### Readonly Enforcement
- PostgreSQL **readonly users** on each external DB
- Prisma schemas for external DBs: no migrations, `@@map` to existing tables
- Only the SQLite `app` DB runs Prisma migrations

---

## App Pages & Features

### 0. Unlock Page (`/unlock`)
- Master password input
- Decrypts credentials, initializes DB connections
- Redirects to Dashboard on success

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
- Re-run credential setup (change master password or DB connections)
- Date range defaults
- Currency display

---

## Project Structure

```
gmo-accounting/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout + navigation
│   ├── page.tsx                  # Dashboard (summary report)
│   ├── unlock/
│   │   └── page.tsx              # Master password unlock page
│   ├── transactions/
│   │   └── page.tsx              # Detail report
│   ├── memos/
│   │   └── page.tsx              # Memo manager
│   ├── api/
│   │   ├── auth/                 # Unlock/session API
│   │   ├── transactions/         # Data fetching
│   │   ├── memos/                # Memo CRUD
│   │   └── export/               # CSV/Excel export
│   └── settings/
│       └── page.tsx
├── components/
│   ├── dashboard/                # Summary charts & cards
│   ├── transactions/             # Transaction table & filters
│   ├── memos/                    # Memo form & list
│   └── ui/                       # Shared UI components
├── lib/
│   ├── crypto.ts                 # AES-256-GCM encrypt/decrypt + PBKDF2
│   ├── credentials.ts            # Load/save/decrypt credentials
│   ├── db/
│   │   ├── clients.ts            # Prisma client manager (init after unlock)
│   │   ├── gmo-gateway.ts        # GMO Gateway DB queries
│   │   ├── retohub-api.ts        # Retohub API DB queries
│   │   ├── retohub-vendor.ts     # Retohub Vendor DB queries
│   │   └── app.ts                # SQLite app DB queries (memos)
│   ├── types.ts                  # Unified transaction types
│   └── utils.ts                  # Date, currency, formatting
├── prisma/
│   ├── schema/
│   │   ├── app.prisma            # SQLite schema (memos, settings)
│   │   ├── gmo-gateway.prisma    # GMO Gateway readonly schema
│   │   ├── retohub-api.prisma    # Retohub API readonly schema
│   │   └── retohub-vendor.prisma # Retohub Vendor readonly schema
│   └── migrations/               # Only for app (SQLite) DB
├── config/
│   └── credentials.enc           # Encrypted DB credentials (binary)
├── data/
│   └── app.db                    # SQLite database (memos, settings)
├── scripts/
│   └── setup.ts                  # CLI: create/update encrypted credentials
├── public/
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

### .gitignore additions
```
config/credentials.enc
data/app.db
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

## Memo Schema (SQLite — App DB)

```prisma
datasource db {
  provider = "sqlite"
  url      = "file:../../data/app.db"
}

model Memo {
  id          String   @id @default(uuid())
  date        DateTime
  amount      Decimal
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
- [ ] Set up Prisma with multi-datasource configuration
- [ ] Define SQLite app DB schema (memos) and run migration
- [ ] Define readonly Prisma schemas for 3 external PostgreSQL databases
- [ ] Add `config/` and `data/` to .gitignore

### Phase 2: Credential Security
- [ ] Implement `lib/crypto.ts` — AES-256-GCM encrypt/decrypt + PBKDF2 key derivation
- [ ] Implement `lib/credentials.ts` — save/load/decrypt credentials file
- [ ] Implement `scripts/setup.ts` — CLI to prompt for master password + DB credentials
- [ ] Implement `lib/db/clients.ts` — Prisma client manager (init after unlock with decrypted creds)
- [ ] Build unlock page (`/unlock`) — master password input, session init
- [ ] Add middleware — redirect to /unlock if credentials not loaded

### Phase 3: Data Layer
- [ ] Build query functions for GMO Gateway transactions
- [ ] Build query functions for Retohub API payments/transactions
- [ ] Build query functions for Retohub Vendor partner transactions
- [ ] Create unified transaction normalizer (map each source → UnifiedTransaction)
- [ ] Build aggregation functions for summary data

### Phase 4: Memo System
- [ ] Implement Memo CRUD API routes (SQLite)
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

No extra packages needed for crypto — Node.js built-in `crypto` module provides AES-256-GCM and PBKDF2.

---

## Security Summary

| Concern | Solution |
|---------|----------|
| DB passwords on disk | Encrypted with AES-256-GCM, master password required |
| Plaintext .env | Not used for credentials — only non-sensitive config (PORT) |
| External DB writes | Readonly PostgreSQL users + Prisma readonly schemas |
| credentials.enc in git | Added to .gitignore |
| Master password storage | Not stored — entered each session, held in memory only |
| Session persistence | In-process memory only — restart = re-enter password |
