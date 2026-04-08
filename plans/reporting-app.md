# Plan: Payment Reporting App

## Goal

Build a unified payment reporting application that aggregates payment data from all three subprojects (gmo-payment-gateway, retohub-api, retohub-vendor) into a single report source, with summary and detail views, plus manual memo entries for unrecorded payments/withdrawals.

## Requirements

1. **Summary Report** — Aggregated totals, charts, breakdowns by date/status/gateway/project
2. **Detail Report** — Individual transaction listing with filters, search, pagination
3. **Readonly DB Connections** — Connect to 3 PostgreSQL databases as readonly
4. **Memo System** — Add manual payment/withdrawal entries not recorded in any system
5. **Single Source of Truth** — All payment data viewable from one place

---

## Infrastructure Recommendation

### Chosen Stack: **Next.js 15 (App Router) + Prisma Multi-DB + PostgreSQL**

#### Why This Stack

| Factor | Reasoning |
|--------|-----------|
| **Team familiarity** | retohub-vendor already uses Next.js 15 + React 19 |
| **Server Components** | Query databases directly in RSC — no separate API layer needed |
| **Prisma multi-datasource** | Native support for multiple PostgreSQL connections with separate schemas |
| **Single deployment** | One app, no microservice overhead for a reporting tool |
| **Rich dashboard ecosystem** | Recharts / Tremor for charts, Tailwind for styling |
| **Own database** | Separate PostgreSQL (or SQLite for dev) for memos and app-specific data |

#### Alternatives Considered

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| FastAPI + Next.js | Python great for data, 2/3 projects are Python | Two services, extra deployment complexity | Overkill for readonly reporting |
| Django + Admin | Built-in admin, quick CRUD for memos | Heavy framework for a dashboard, less interactive UI | Better for CRUD-heavy apps |
| Metabase / Grafana | Zero code dashboards | Can't add memo entries, limited customization, separate tool | Not extensible enough |
| Streamlit | Fastest to prototype | Limited UI, not production-grade for multi-user | Good for POC only |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Next.js 15 App                     │
│              (App Router + RSC)                     │
│                                                     │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  │
│  │  Summary    │  │   Detail    │  │   Memo     │  │
│  │  Dashboard  │  │   Report    │  │   Manager  │  │
│  └──────┬──────┘  └──────┬──────┘  └─────┬──────┘  │
│         │                │               │          │
│  ┌──────┴────────────────┴───────────────┴──────┐   │
│  │           Prisma ORM (Multi-DB)              │   │
│  └──┬──────────┬──────────────┬────────────┬────┘   │
└─────┼──────────┼──────────────┼────────────┼────────┘
      │          │              │            │
      ▼          ▼              ▼            ▼
 ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌──────────┐
 │ GMO-PG  │ │ Retohub │ │ Retohub  │ │ App Own  │
 │   DB    │ │ API DB  │ │ Vendor   │ │   DB     │
 │(readonly)│ │(readonly)│ │  DB     │ │(read/    │
 │         │ │         │ │(readonly)│ │ write)   │
 └─────────┘ └─────────┘ └──────────┘ └──────────┘
  PostgreSQL   PostgreSQL   PostgreSQL   PostgreSQL
```

### Database Connections

| Connection | Database | Access | Purpose |
|------------|----------|--------|---------|
| `gmo_gateway` | GMO Payment Gateway DB | **READONLY** | Transactions, Invoices, Receipts, Subscriptions |
| `retohub_api` | Retohub API DB | **READONLY** | Payments, Transactions, TransactionItems |
| `retohub_vendor` | Retohub Vendor DB | **READONLY** | PartnerTransactions, VendorTransactions, Payments |
| `app` (default) | Reporting App DB | **READ/WRITE** | Memos, app settings, user preferences, cached aggregates |

### Readonly Enforcement

- Create dedicated PostgreSQL **readonly users** for each external DB
- Prisma schema per external DB uses `@@map` to existing tables (no migrations on external DBs)
- Only the `app` DB runs Prisma migrations

---

## App Pages & Features

### 1. Dashboard (Summary Report)
- Total payment volume (today / week / month / custom range)
- Payment count by status (paid, pending, failed, canceled)
- Revenue breakdown by gateway (2C2P, SCB, WePay, etc.)
- Revenue breakdown by source project
- Trend charts (daily/weekly/monthly)
- Memo impact (manual adjustments total)

### 2. Detail Report
- Unified transaction table across all 3 projects
- Columns: date, source project, gateway, type, amount, status, reference
- Filters: date range, project, gateway, status, payment method
- Search by transaction ID / invoice number / reference
- Export to CSV / Excel
- Pagination

### 3. Memo Manager
- Add manual payment entry (date, amount, type: payment/withdrawal, description, category)
- Edit / delete memos
- Memos appear in both summary and detail reports (tagged as "Manual")
- Attach reference documents (optional)

### 4. Settings
- Date range defaults
- Currency display
- Report preferences

---

## Project Structure

```
gmo-accounting/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout + navigation
│   ├── page.tsx                  # Dashboard (summary report)
│   ├── transactions/
│   │   └── page.tsx              # Detail report
│   ├── memos/
│   │   └── page.tsx              # Memo manager
│   ├── api/
│   │   ├── transactions/         # API routes for data fetching
│   │   ├── memos/                # CRUD API for memos
│   │   └── export/               # CSV/Excel export
│   └── settings/
│       └── page.tsx
├── components/
│   ├── dashboard/                # Summary charts & cards
│   ├── transactions/             # Transaction table & filters
│   ├── memos/                    # Memo form & list
│   └── ui/                       # Shared UI components
├── lib/
│   ├── db/
│   │   ├── gmo-gateway.ts        # GMO Gateway DB queries
│   │   ├── retohub-api.ts        # Retohub API DB queries
│   │   ├── retohub-vendor.ts     # Retohub Vendor DB queries
│   │   └── app.ts                # App DB (memos) queries
│   ├── types.ts                  # Unified transaction types
│   └── utils.ts                  # Date, currency, formatting
├── prisma/
│   ├── schema/
│   │   ├── app.prisma            # App DB schema (memos, settings)
│   │   ├── gmo-gateway.prisma    # GMO Gateway readonly schema
│   │   ├── retohub-api.prisma    # Retohub API readonly schema
│   │   └── retohub-vendor.prisma # Retohub Vendor readonly schema
│   └── migrations/               # Only for app DB
├── public/
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

---

## Unified Transaction Type

All transactions from all sources + memos normalized to a single type:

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
  reference: string;          // invoice number, transaction ID, etc.
  description: string | null;
  metadata: Record<string, any> | null;  // source-specific data
};
```

---

## Memo Schema (App DB)

```prisma
model Memo {
  id          String   @id @default(uuid())
  date        DateTime
  amount      Decimal  @db.Decimal(12, 2)
  type        MemoType // PAYMENT, WITHDRAWAL, ADJUSTMENT
  category    String?
  description String
  reference   String?  // external reference number
  attachment  String?  // file URL
  createdBy   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

enum MemoType {
  PAYMENT
  WITHDRAWAL
  ADJUSTMENT
}
```

---

## Implementation Steps

### Phase 1: Project Setup
- [ ] Initialize Next.js 15 with App Router, TypeScript, Tailwind CSS
- [ ] Set up Prisma with multi-datasource configuration
- [ ] Define app DB schema (memos) and run migration
- [ ] Define readonly schemas for 3 external databases
- [ ] Create readonly PostgreSQL users on each external DB
- [ ] Configure environment variables for all DB connections

### Phase 2: Data Layer
- [ ] Build query functions for GMO Gateway transactions
- [ ] Build query functions for Retohub API payments/transactions
- [ ] Build query functions for Retohub Vendor partner transactions
- [ ] Create unified transaction normalizer (map each source → UnifiedTransaction)
- [ ] Build aggregation functions for summary data

### Phase 3: Memo System
- [ ] Implement Memo CRUD API routes
- [ ] Build Memo form component (add/edit)
- [ ] Build Memo list with delete confirmation
- [ ] Integrate memos into unified transaction stream

### Phase 4: Dashboard (Summary Report)
- [ ] Total volume cards (today/week/month/custom)
- [ ] Status breakdown chart (pie/donut)
- [ ] Gateway breakdown chart (bar)
- [ ] Source project breakdown
- [ ] Trend line chart (daily/weekly/monthly)
- [ ] Date range picker
- [ ] Memo adjustments summary

### Phase 5: Detail Report
- [ ] Unified transaction table component
- [ ] Filter sidebar (date, project, gateway, status, method)
- [ ] Search bar (reference, invoice, transaction ID)
- [ ] Pagination
- [ ] CSV/Excel export endpoint

### Phase 6: Polish & Deploy
- [ ] Navigation & layout
- [ ] Loading states & error handling
- [ ] Responsive design
- [ ] Docker configuration
- [ ] Environment setup documentation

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
| `xlsx` or `exceljs` | Excel export |
| `zod` | Validation |
| `lucide-react` | Icons |

---

## Security Notes

- All external DB connections use **readonly credentials** — no writes possible
- Only the app's own DB accepts writes (memos)
- No `.env` files committed — use `.env.example` as template
- Authentication can be added later (basic auth or OAuth) if needed
