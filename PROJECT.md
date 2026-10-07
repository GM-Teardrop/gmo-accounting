# PROJECT.md — Project Details & Context

## Project Structure

```
gmo-accounting/
├── CLAUDE.md          # Claude behavior instructions
├── PROJECT.md         # This file — project details and context
├── .gitignore         # Git ignore rules
├── .claude/           # Claude Code settings and hooks
├── plans/             # Task plan files
├── app/               # Next.js reporting app
├── linked-projects/   # Symlinks + analysis docs (git-ignored except .md files)
│   ├── gmo-payment-gateway/   -> symlink (DO NOT edit contents)
│   ├── retohub-api/           -> symlink (DO NOT edit contents)
│   ├── retohub-vendor/        -> symlink (DO NOT edit contents)
│   ├── gmo-payment-gateway.md # Analysis doc (editable)
│   ├── retohub-api.md         # Analysis doc (editable)
│   └── retohub-vendor.md      # Analysis doc (editable)
└── ...                # Project files (updated as project grows)
```

## Git

- **Default branch:** `dev` (all work happens here)
- **`main`:** Protected — only merge from `dev` when ready
- Always commit after each completed implementation
- **`.gitignore` rules:**
  - `linked-projects/` folder (all symlinks) is excluded
  - All environment files (`.env`, `.env.*`) are excluded

## Linked Projects

All under `linked-projects/`. **NEVER edit any file inside the symlink subfolders** — those are external projects. Only the `.md` analysis files in `linked-projects/` are editable.

- `gmo-payment-gateway.md` — Payment gateway analysis (NestJS/TypeScript, 2C2P + SCB + Peak Account)
- `retohub-api.md` — Main API payment analysis (Django/Python, buyer checkout, multi-seller transactions)
- `retohub-vendor.md` — Vendor portal payment analysis (FastAPI + Next.js, partner purchases, credit/QR)

## Tech Stack

- **Framework:** Next.js 16.2.2 (App Router) + React 19 + TypeScript
- **ORM:** Prisma 6.x (multi-datasource — 4 PostgreSQL connections)
- **Styling:** Tailwind CSS 4
- **Charts:** Recharts 3 (planned)
- **Encryption:** Node.js built-in `crypto` (AES-256-GCM, PBKDF2)

## App Structure (`app/`)

```
app/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── nav.tsx             # Sidebar navigation
│   │   ├── date-range-picker.tsx # Shared date range + timezone picker
│   │   ├── page.tsx            # Dashboard (summary from gmo-gateway)
│   │   ├── transactions/page.tsx # Payment Gateway report
│   │   ├── retohub-api/page.tsx  # Retohub API report
│   │   ├── retohub-withdraws/page.tsx # Retohub Withdraws report
│   │   ├── retohub-vendor/page.tsx # Retohub Vendor report
│   │   ├── memos/page.tsx          # Memos data source (manual adjustments CRUD)
│   │   ├── reports/sales-breakdown/page.tsx # Sales Breakdown report (item-level)
│   │   ├── reports/monthly-summary/page.tsx # Monthly Summary report
│   │   ├── setup/page.tsx      # First-time DB setup / import
│   │   ├── settings/page.tsx   # Connection status, export/import config
│   │   ├── settings/project-mappings/page.tsx # Project Mappings UI
│   │   ├── settings/partner-shares/page.tsx # Partner Shares UI (per-project %)
│   │   ├── settings/vendor-exclude-partners/page.tsx # Vendor Exclude Partners UI
│   │   ├── api/summary/        # Dashboard summary endpoint
│   │   ├── api/transactions/   # Payment Gateway data endpoint
│   │   ├── api/retohub-api/    # Retohub API data endpoint
│   │   ├── api/retohub-withdraws/ # Retohub Withdraws data endpoint
│   │   ├── api/retohub-vendor/ # Retohub Vendor data endpoint
│   │   ├── api/reports/sales-breakdown/ # Sales Breakdown data endpoint
│   │   ├── api/reports/monthly-summary/ # Monthly Summary data endpoint
│   │   ├── api/project-mappings/ # Project Mappings CRUD API
│   │   ├── api/partner-shares/ # Partner Shares CRUD API
│   │   ├── api/vendor-exclude-partners/ # Vendor Exclude Partners CRUD API
│   │   ├── api/memos/          # Memos CRUD API (manual adjustments)
│   │   ├── api/dashboard/      # Aggregator endpoint for the daily-monitor Dashboard
│   │   └── api/config/         # Config save/export/import/status endpoints
│   ├── lib/
│   │   ├── crypto.ts           # AES-256-GCM + PBKDF2 + machine key
│   │   ├── config.ts           # Read/write credentials.enc + .config files
│   │   ├── migrate.ts          # Shared App-DB migration runner (runAppMigrations)
│   │   ├── partner-shares.ts   # Per-project partner share read/write/cache
│   │   ├── vendor-exclude-partners.ts # Vendor excluded partner IDs config
│   │   ├── date-utils.ts       # Timezone conversion, report date helpers
│   │   ├── types.ts            # UnifiedTransaction, SummaryData, TimeMode, filters
│   │   ├── hooks/              # useConfigCheck
│   │   └── db/
│   │       ├── clients.ts      # Prisma multi-client manager
│   │       ├── gmo-gateway.ts  # GMO Gateway raw SQL queries
│   │       ├── retohub-api.ts  # Retohub API raw SQL queries
│   │       ├── retohub-withdraws.ts # Retohub Withdraws (user_wallettransaction)
│   │       ├── retohub-payables.ts # Seller payout & withdraw sums for A/P balance
│   │       ├── retohub-vendor.ts # Retohub Vendor queries
│   │       ├── retohub-vendor-items.ts # Vendor → SalesBreakdownItem[] for Monthly Summary
│   │       ├── retohub-api-items.ts # Sales Breakdown + Monthly Summary queries (item-level)
│   │       ├── app.ts          # Memo CRUD + adjustment aggregation (raw SQL)
│   │       ├── dashboard.ts    # Daily-monitor aggregator (KPIs / daily series / mix / A/P / recents)
│   │       └── unified.ts      # Summary aggregation (gmo-gateway primary)
│   └── proxy.ts                # Next 16 proxy (replaces middleware)
├── prisma/schema/
│   ├── app.prisma              # App DB (memos) — migrations here only
│   ├── gmo-gateway.prisma      # GMO Gateway DB (readonly)
│   ├── retohub-api.prisma      # Retohub API DB (readonly)
│   └── retohub-vendor.prisma   # Retohub Vendor DB (readonly)
├── scripts/setup.ts            # CLI credential setup (compiled into the portable bundle)
├── scripts/migrate-app.ts      # App-DB migration CLI (thin wrapper over src/lib/migrate.ts)
├── scripts/build-portable.ts   # `npm run build:portable` — Windows portable zip/folder
├── scripts/build-installer.ts  # `npm run build:installer` — one-click Setup.exe (Inno Setup + bundled Node)
├── scripts/installer.iss       # Inno Setup script (per-user install, shortcuts, uninstaller)
├── tsconfig.scripts.json       # Tsconfig used by build-portable to emit setup/migrate as CommonJS
├── config/credentials.enc      # Encrypted local config (git-ignored)
└── config/*.json               # Legacy settings files (project-mappings / partner-shares / vendor-exclude-partners). Imported once into the App DB on first read; no longer written.
```

## Reports

### Payment Gateway Report (`/transactions`)
- **Data source:** `gmo-payment-gateway` DB (primary source of received amounts)
- **Queries:** Raw SQL via `$queryRawUnsafe` (Prisma type mismatches — DB uses integer IDs, enum statuses)
- **Tables:** `Transactions` LEFT JOIN `Invoices` (on `transactions_id`) LEFT JOIN `Merchants`
- **Amount:** `Invoices.total_amount` or `Invoices.amount`
- **Date column:** `paid_at` (`timestamp without time zone`, stored in UTC)
- **Columns:** Report Date, Service (merchant name), Payment Id (tx.id), Paid Date, Created, Amount, Status, Gateway, Method
- **Filters:** Service (merchant name), Status (default: paid), Date range, Search
- **Summary:** Total Amount + Payment count (filtered results only)

### Retohub API Report (`/retohub-api`)
- **Data source:** `retohub-api` DB (buyer checkout, makes requests to gmo-gateway)
- **Queries:** Raw SQL via `$queryRawUnsafe`
- **Tables:** `account_v2_payment` LEFT JOIN `account_v2_paymentqrcode` (for GMO transaction UUID)
- **Item types:** Subquery on `account_v2_transaction` + `account_v2_transactionitem`
- **Amount:** `base_amount + payment_fee - (base_amount_discount + payment_fee_discount)`
- **Date column:** `paid_date` (`timestamp with time zone`, Django default)
- **Columns:** Report Date, Reto Payment Id, Payment Id (GMO UUID from paymentqrcode), Paid Date, Created, Amount, Fee, Discount, Status, Gateway, Method, Note
- **Filters:** Gateway (item type), Status (default: paid), Date range, Search
- **Summary:** Total Amount + Payment count (filtered results only)

### Retohub Withdraws Report (`/retohub-withdraws`)
- **Data source:** `retohub-api` DB — table `user_wallettransaction` filtered to `type = 'withdraw'`
- **Queries:** Raw SQL via `$queryRawUnsafe`, joined to `user_wallet` → `user_user` for the requester email
- **Schema-drift safe:** probes `information_schema.columns` once and uses `NULL::type` fallbacks for optional columns added in migrations 0042/0044/0045 (`reference_no`, `total_amount`, `submitted_to_bank_at`, etc.)
- **Amounts:** `total_amount` (gross deducted), `amount` (net paid out), fee = `total_amount - amount`
- **Date column:** `created_at` (timestamptz, single AT TIME ZONE conversion)
- **Columns:** Report Date, ID, User, Gross, Fee, Net, Status, Reference, Submitted, Confirmed, Created
- **Filters:** Status (pending / waiting_confirmation / success / reject / cancel), Date range, Search (email / reference / transfer id)
- **Summary:** Total Gross + Total Fee + Total Net + Withdraws count
- **Accounts Payable section** (top of page): A/P ledger with an opening snapshot, period deltas, and a derived closing that reconciles the four visible cards.
  - **Opening A/P** = `openingPayout − openingGrossWithdraws` (snapshot from cumulative queries up to the day before "from"). Can go negative when tracked withdraws exceed tracked escrow payouts (sellers earning from wallet credit sources outside escrow).
  - **Closing A/P balance** = `openingBalance − periodSellerPayout + periodWithdrawsNet + periodWithdrawFee` — **derived arithmetically** so the four cards literally reconcile: `Opening + (−SellerPayout) + (+Withdraws) + (+Fee) = Closing`. Not a second cumulative query.
  - **Period Seller Payout (−)** = paid escrow `base_amount` in [from, to]. Shown as `−` in rose because each sale **increases debt** (makes A/P more negative in the liability view).
  - **Period Withdraws (+)** = `SUM(w.amount)` in [from, to], **net** cash to bank. Shown as `+` in emerald because paying out **reduces debt** (less negative A/P). All statuses (wallet is decremented at creation, no refund code).
  - **Period Withdraw Fee (+)** = `SUM(total_amount − amount)` in [from, to]. Also came out of the seller's wallet, so it reduces debt — shown with the same `+` sign as net withdraws. (Separately, the fee is also platform income on our books; this card is framed from the A/P-ledger perspective.)
  - **Sign convention:** accounting view — A/P is debt, shown as a negative number. Sales make debt worse (−), withdraws (net and fee) make it better (+).
  - Balance formulas internally use **gross** (`total_amount`) for the withdraw side since that's the real wallet decrement per withdraw; the split into net + fee only affects the period cards.
  - Computed by `fetchAccountsPayableSummary` in `src/lib/db/retohub-payables.ts` via `fetchSellerPayoutSum`, `fetchWithdrawGrossSum` (balance), `fetchWithdrawNetSum` (period card), and `fetchWithdrawFeeSum`.

### Retohub Vendor Report (`/retohub-vendor`)
- **Data source:** `retohub-vendor` DB — `partner_transactions` (+ first `vendor_transactions` row for the vendor, `partners` for the name)
- **Date column:** `created_at` (`timestamp without time zone`, UTC → double AT TIME ZONE conversion)
- **Product identity** (upstream migration 077 dropped `partner_transactions.product_id`):
  `pt.partner_product_id → partner_products pp`; `pp.product_id` = the product for a single listing, **NULL = bundle**.
  Name = `COALESCE(pp.display_name, products.name)`. Items come from `partner_product_items` (1 row for a single, N for a bundle; `product_id → products`), aggregated per transaction with a `LEFT JOIN LATERAL` (`item_count`, `item_names` joined with `" | "`, `item_product_ids` joined with `","`) so rows are never multiplied. `purchase_snapshot` JSONB is **not** used.
  Caveat: `partner_product_items` is the listing's *current* item list — a later bundle edit changes what old transactions display (amounts are unaffected).
- **Columns:** Report Date, Partner, Partner TX Id, Product (with "Bundle · N items" badge, item names on hover), Batch Id, Created, Amount, Status, Vendor, Method

### Sales Breakdown Report (`/reports/sales-breakdown`)
- **Data source:** `retohub-api` DB, queried at **TransactionItem level** (not Payment level)
- **Queries:** Raw SQL via `$queryRawUnsafe`
- **Tables:** `account_v2_transactionitem` JOIN `account_v2_transaction` JOIN `account_v2_payment`
- **Item categories:**
  - Escrow (express, middleman, rav) — platform as intermediary between buyer & seller
  - 3rd-party (kabasakal, wepay, uid) — official store, external API fulfillment
  - Other (dbsync)
- **Financial columns:** GMV (base_amount + reto_fee), Commission (reto_fee), Seller Payout (base_amount), Payment Fee (per payment, deduplicated)
- **Filters:** Category, Item Type, Payment Status (default: paid), Date range, Search
- **Summary:** GMV, Commission, Payment Fees, Platform Revenue, Seller Payout, Item count

### Monthly Summary Report (`/reports/monthly-summary`)
- **Data sources:** `retohub-api` + `retohub-vendor` + `gmo-gateway` DBs — reconciliation panel + sales table + withdraws table on one page
- **Reconciliation panel** (top of page)
  - **Sales Received vs Payment Gateway:** `totals.grossReceived` (sales table) vs `gatewayPaid` (sum of `paid` status from `fetchGmoGatewaySummary` for the same date range + time mode). Diff < 0.01 ⇒ green ✓, otherwise amber ⚠.
  - **Withdraws vs Seller Payable:** Withdraws Gross (with Net to Bank + Fee Income breakdown) vs Seller Payable (`totals.sellerPayout`). Diff = Gross − Payable.
  - Gateway figure includes **all merchants**, not just retohub-api — the diff itself is the diagnostic.
- **Sales table**
  - **Aggregation:** Monthly, broken down by project → category → item type
  - **Data combined from:** retohub-api items (escrow + 3rd-party) + retohub-vendor `partner_transactions` (category "vendor", COMPLETED status only, excluding partner IDs from `config/vendor-exclude-partners.json` to avoid double-counting retohub-api UID items). Vendor items: GMV = `amount`, commission = `amount` (100%), sellerPayout = 0.
  - **Vendor excludes config:** `config/vendor-exclude-partners.json` (editable via Settings → Vendor Excludes). Stores partner IDs whose transactions originated from retohub-api and are already counted in the 3rd-party category.
  - **Project resolution:** mapping override (app DB `project_mappings`) > game name (escrow) / store name (official)
  - **Columns:** Gross Received, GMV, Commission, Payment Fees, Partner Share, Platform Revenue, Seller Payable, Transactions
  - **Partner share:** deducted from commission per project based on `config/partner-shares.json` (edit via Settings → Partner Shares). `platformRevenue = commission + paymentFees - partnerShare`.
  - **UI:** Expandable rows — month → project → category → type
  - **Grand total row** when multiple months shown
- **Withdraws table** (below the sales table, `computeMonthlyWithdraws` in `src/lib/db/retohub-withdraws.ts`)
  - One row per month of `user_wallettransaction` where `type='withdraw'` (all statuses)
  - **Columns:** Period, Gross (`total_amount`), Net to Bank (`amount`), Fee Income (`total_amount − amount`), Count
  - Schema-drift safe: falls back to `amount` for gross and 0 for fee when `total_amount` column is absent
  - Grand total row when multiple months shown

### Dashboard (`/`)
- **Data source:** gmo-gateway only (primary source of truth for received amounts)
- **Summary:** Total Volume (paid only), Total Count, By Status, By Gateway, By Payment Method

## Timezone Logic

All reports support 3 timezone modes for date range filtering and Report Date grouping:

| Mode | Report Date Expression | Description |
|------|----------------------|-------------|
| **UTC** | `DATE(paid_at)` or `DATE(paid_date AT TIME ZONE 'UTC')` | Group by UTC+0 date |
| **Local (UTC+7)** | `DATE(paid_at AT TIME ZONE 'UTC' AT TIME ZONE 'Bangkok')` or `DATE(paid_date AT TIME ZONE 'Bangkok')` | Group by UTC+7 date |
| **Bank (23:00-22:59)** | `DATE((...Bangkok) + INTERVAL '60 minutes')` | Banking day: 23:00+ rolls to next day |

**Important:** The AT TIME ZONE syntax differs by column type:
- `timestamp without time zone` (gmo-gateway `paid_at`): needs double conversion — `AT TIME ZONE 'UTC' AT TIME ZONE 'Bangkok'`
- `timestamp with time zone` (retohub-api `paid_date`): needs single conversion — `AT TIME ZONE 'Bangkok'`

The same `reportDateExpr` is used in both `SELECT` (for display) and `WHERE` (for filtering), ensuring consistency.

**Default:** Last month, Bank mode (23:00-22:59 UTC+7), Status: paid only.

## Business Logic — Item Types & Categories

### Item Type Categories

| Category | Types | Platform Role | Seller Payout |
|----------|-------|---------------|---------------|
| **Escrow** | express, middleman, rav, dbsync | Platform holds funds between buyer & seller | Yes (`base_amount`) |
| **3rd-party** | kabasakal, wepay, uid | Official store items, fulfilled via external APIs | No (0) |

### Item Type Details

| Type | Category | Fulfillment | Source |
|------|----------|-------------|--------|
| **express** | Escrow | Instant code delivery (automated) | Individual sellers (`dynamic_item.owner`) |
| **middleman** | Escrow | Manual delivery, buyer confirms receipt, funds released | Individual sellers |
| **rav** | Escrow | RAV marketplace transfer (with idempotency & retries) | Individual sellers |
| **dbsync** | Escrow | Database sync delivery | Individual sellers |
| **kabasakal** | 3rd-party | Kabasakal API delivers e-pins | Official store (`product_brand`) |
| **wepay** | 3rd-party | WePay API processes & delivers | Official store |
| **uid** | 3rd-party | UID vendor API (→ retohub-vendor) | Official store. **DUPLICATE** — same tx in retohub-vendor |
| **official** | 3rd-party | Generic official store item | Official store |

### Financial Structure (per Payment)

```
Payment (1 per checkout)
├─ payment_fee          → charged to buyer once, platform keeps this
├─ base_amount_discount → discount on items
├─ payment_fee_discount → discount on fee
│
├─ Transaction A (seller 1)
│  ├─ TransactionItem: base_amount (seller gets) + reto_fee (platform gets)
│  └─ TransactionItem: base_amount + reto_fee
│
└─ Transaction B (seller 2)
   └─ TransactionItem: base_amount + reto_fee
```

| Who | Gets |
|-----|------|
| **Buyer pays** | `SUM(base_amount + reto_fee)` + `payment_fee` - discounts |
| **Platform earns** | Escrow: `SUM(reto_fee)` + `payment_fee` - `payment_fee_discount`<br>3rd-party: `SUM(base_amount + reto_fee)` + `payment_fee` - `payment_fee_discount` |
| **Seller receives** | `base_amount` per item (escrow types only; 3rd-party = 0) |

**Report commission rule:** In Sales Breakdown and Monthly Summary, the `commission`
value per item is:
- **Escrow items:** `reto_fee` only (platform keeps the fee; seller gets `base_amount`).
- **3rd-party items:** `base_amount + reto_fee` (= full GMV). 3rd-party items have no
  seller payout, so 100% of GMV is platform commission.

The raw `reto_fee` field is still carried on the item for reference, but all
aggregations (`computeSalesBreakdownSummary`, `computeMonthlySummary`) sum
`item.commission`.

### Project Mapping

Reports group transactions by **project** (Month → Project → Category → Type). Project is resolved by priority:

1. **item_type override** — e.g. `uid → "Reto Hub"`, `wepay → "Reto Hub"`
2. **partner_name override** — for vendor items, e.g. `"My Partner" → "Partner Project"` (from `partners.name` via `partner_transactions.partner_id`)
3. **brand_name override** — e.g. `"I Love Burger" → "I Love Burger"` (from `product_brand.name` via `item → item_group → brand`)
4. **game_name override** — e.g. `"I LOVE BURGER" → "I Love Burger"` (from `game_game.name` via `dynamic_item → game`)
5. **Fallback** — partner name > brand name > game name > "Other"

**Data sources for project name:**
- Escrow items (express, middleman, rav, dbsync): `dynamic_item.game_id → game_game.name`
- 3rd-party items (kabasakal, wepay, uid, official): `item.group_id → product_itemgroup.brand_id → product_brand.name`

**SQL joins:**
```sql
LEFT JOIN product_dynamicitem di ON di.id = ti.dynamic_item_id
LEFT JOIN game_game g ON g.id = di.game_id
LEFT JOIN product_item pi2 ON pi2.id = ti.item_id
LEFT JOIN product_itemgroup ig ON ig.id = pi2.group_id
LEFT JOIN product_brand b ON b.id = ig.brand_id
```

**Mappings stored in:** `config/project-mappings.json` (local JSON file, editable via Settings → Project Mappings UI)

### Current Mappings

| Match Type | Match Value | Project Name |
|------------|-------------|-------------|
| item_type | uid | Reto Hub |
| item_type | wepay | Reto Hub |
| game_name | I LOVE BURGER | I Love Burger |
| brand_name | I Love Burger | I Love Burger |

## Cross-System Transaction Relations

### retohub-api "uid" → retohub-vendor

When a buyer on retohub-api purchases an item of type **uid**, retohub-api calls the retohub-vendor API to fulfill it. This creates a `partner_transaction` in retohub-vendor. The same transaction appears in both databases:

| | retohub-api | retohub-vendor |
|---|---|---|
| **Table** | `account_v2_transactionitem` (type=uid) | `partner_transactions` |
| **Linking key** | `TransactionItemUid.partner_tx_id` | `partner_transactions.partner_tx_id` |
| **Gateway shown** | uid | wepay / catsnsoup / kabasakal |
| **Amount** | Buyer pays (base + fee - discount) | Vendor receives (partner purchase amount) |

**Important:** These are duplicates of the same underlying purchase. Do not sum retohub-api uid transactions with retohub-vendor transactions — that would double-count.

## Conventions

- All DB credentials encrypted at rest (machine-key for local, password for portable)
- External DBs always readonly — no migrations run against them
- Next 16: uses `proxy.ts` instead of deprecated `middleware.ts`
- gmo-gateway is the primary source of truth for received payment amounts
- Other projects (retohub-api, retohub-vendor) make requests to the gateway — not separate payment sources
- Sidebar nav uses grouped sections: "Data Sources", "Reports", "Settings" (Connection + Project Mappings)
- Project mappings stored in `config/project-mappings.json` (local JSON, no DB DDL needed)
- Raw SQL used where Prisma has type mismatches (integer IDs, enum columns, timestamptz differences)
- Summary totals count only `paid` status (not pending/failed/canceled)

## Dependencies

See `app/package.json`. Key: next, react, @prisma/client, prisma, recharts, zod, date-fns, lucide-react, prompts, tsx.

## Changelog

- 2026-04-08: Initial project setup with CLAUDE.md, hooks, and workflow rules.
- 2026-04-08: Added .gitignore — exclude symlink folders and .env.* files.
- 2026-04-08: Split CLAUDE.md into CLAUDE.md (behavior) and PROJECT.md (project details).
- 2026-04-08: Added subproject analysis files (gmo-payment-gateway.md, retohub-api.md, retohub-vendor.md).
- 2026-04-08: Created reporting app plan (plans/reporting-app.md).
- 2026-04-08: Implemented Phases 1-3: Next.js app, Prisma multi-DB, encrypted config system, data layer with unified normalizer.
- 2026-04-08: Phase 4 review: split `date` into `paidDate` + `createdAt`; GMO reference = tx.id.
- 2026-04-08: Phase 5 UI: dashboard, Payment Gateway report, sidebar nav, date range picker with 3 timezone modes.
- 2026-04-08: Summary uses gmo-gateway only as primary amount source; exclude failed/canceled from all totals.
- 2026-04-08: Fix timezone: gmo-gateway timestamps are UTC (timestamp without tz), use AT TIME ZONE double conversion.
- 2026-04-08: SQL reporting_date formula for banking day: DATE((paid_at AT TIME ZONE ... Bangkok) + INTERVAL '60 minutes').
- 2026-04-08: Renamed Transactions→Payments→Payment Gateway; added Service filter (merchant name).
- 2026-04-09: Added Retohub API report with Payment Id (GMO UUID from paymentqrcode), raw SQL, timezone-aware filtering.
- 2026-04-09: Fix retohub-api timezone: timestamptz needs single AT TIME ZONE conversion (not double like gmo-gateway).
- 2026-04-10: Added Sales Breakdown report (item-level: escrow/3rd-party categories, GMV, commission, seller payout, payment fees).
- 2026-04-10: Added Monthly Summary report (monthly aggregation by category and item type).
- 2026-04-10: Added project grouping: SQL joins game_game + product_brand, hierarchy: month → project → category → type.
- 2026-04-10: Project mappings stored in local JSON file (config/project-mappings.json), managed via Settings → Project Mappings UI.
- 2026-04-10: Documented business logic: item categories, financial structure, project mapping resolution in PROJECT.md.
- 2026-04-15: Sales reports — 3rd-party commission = 100% of GMV (base_amount + reto_fee). Escrow commission unchanged (reto_fee only). Added `commission` field on SalesBreakdownItem.
- 2026-04-15: Added per-project Partner Share setting (`config/partner-shares.json`, Settings → Partner Shares). Monthly Summary has a new Partner Share column; Platform Revenue now = commission + paymentFees - partnerShare. Seeded I Love Burger = 50%, Reto Hub = 0%.
- 2026-04-15: Monthly Summary — display partner share % next to project name (e.g. "I Love Burger (50% share)"). All amounts in Sales Breakdown / Monthly Summary aggregations rounded to 2 decimals via `round2` helper to avoid float-sum drift.
- 2026-04-15: Added Retohub Withdraws report (`/retohub-withdraws`) under Data Sources — reads `user_wallettransaction` (type=withdraw) joined to `user_wallet`/`user_user`. Shows gross / fee / net per withdraw with status filters and date range.
- 2026-04-15: Retohub Withdraws — schema-drift resilience via information_schema column probe (handles DBs below migration 0045).
- 2026-04-15: Retohub Withdraws — Accounts Payable section: cumulative-from-beginning closing balance (paid escrow seller-payout − successful withdraws) plus opening balance, period payout (+) and period withdraws paid (−). New helper `src/lib/db/retohub-payables.ts`.
- 2026-04-15: Retohub Withdraws — switched A/P display to liability sign convention (closing/opening shown as negative). Period Seller Payout now `−` (increases liability), Period Withdraws Paid now `+` (reduces liability). Added Withdraw Fee Income card (`SUM(total_amount − amount)` on success withdraws).
- 2026-04-15: Retohub Withdraws A/P reconciliation fix — withdraw deduction now uses `SUM(total_amount)` (gross) instead of `amount` (net) and includes withdraws of **all** statuses, not just `success`. Rationale: Django decrements the wallet by `total_amount` at withdraw creation (status=pending) with no refund code in the codebase. Fee income likewise counts all statuses since the `BusinessTransactionWithdrawFee` row is created atomically with the wallet debit. Renamed helper `fetchWithdrawSuccessSum` → `fetchWithdrawGrossSum`.
- 2026-04-15: Retohub Withdraws A/P card signs flipped to reconcile literally: `Opening + (+Payout) + (−Net Withdraws) + (−Fee) = Closing`. Balance math still uses gross total_amount internally; the period card is split into net (`amount`) + fee (`total_amount − amount`) so the four visible cards sum to closing. Added `fetchWithdrawNetSum` helper.
- 2026-04-15: Retohub Withdraws A/P — switched to explicit **accounting-view** sign convention. A/P is debt (shown as negative). Seller Payout now `−` (sales increase debt), Period Withdraws (net) now `+` (reduces debt), Period Withdraw Fee now `+` (also reduces debt since it came out of the seller's wallet). UI-only change; underlying magnitudes unchanged.
- 2026-04-15: Retohub Withdraws A/P — Closing balance now **derived** from `opening − periodPayout + periodNet + periodFee` instead of a separate cumulative query, so the four visible cards literally reconcile under the accounting sign convention. Fixes the mismatch where closing was computed from `cumPayout − cumGross` and moved in the opposite direction from the user's signs.
- 2026-04-15: Monthly Summary — added a second Withdraws table below the sales breakdown. Monthly rows from `user_wallettransaction` (all statuses) with Gross / Net to Bank / Fee Income / Count + grand total. New helper `computeMonthlyWithdraws` in `src/lib/db/retohub-withdraws.ts`; the `/api/reports/monthly-summary` route now returns `{ data, withdraws }`.
- 2026-04-16: Monthly Summary Sales — include retohub-vendor `partner_transactions` (COMPLETED, category "vendor"). Configurable partner ID exclusion (`config/vendor-exclude-partners.json`, Settings → Vendor Excludes) to avoid double-counting retohub-api UID items. New files: `src/lib/vendor-exclude-partners.ts`, `src/lib/db/retohub-vendor-items.ts`, `/api/vendor-exclude-partners` route, `/settings/vendor-exclude-partners` page.
- 2026-04-16: Retohub Vendor report — added Partner column (joins `partners.name`) between Report Date and Partner TX Id. Falls back to `#partnerId` when name is null.
- 2026-04-16: Vendor items project mapping by `partner_name`. `resolveProject` now accepts optional `partnerName` param (priority: item_type > partner_name > brand_name > game_name > fallback). Vendor-items query joins `partners` table. Project Mappings UI has new "Partner Name" match type.
- 2026-04-21: Monthly Summary Sales — renamed column header "Seller Payout" → "Seller Payable" (UI label only; data field `sellerPayout` unchanged).
- 2026-04-21: Monthly Summary — added Reconciliation panel at top with two cross-source checks: (1) Sales Gross Received vs Payment Gateway paid total (`fetchGmoGatewaySummary`, same range + mode), (2) Withdraws Gross (with Net + Fee breakdown) vs Seller Payable. API now returns `gatewayPaid`.
- 2026-04-21: Standardized "Seller Payable" terminology — Retohub Withdraws A/P card "Period Seller Payout (−)" → "Period Seller Payable (−)"; Monthly Summary reconciliation card "Seller Payable" → "Period Seller Payable" (UI labels only; underlying field names unchanged).
- 2026-04-21: Monthly Summary Withdraws table — added "Period Seller Payable" column showing the matching month's `sellerPayout` from the Sales data (looked up via `payableByMonth` map). Withdraw-only months (no sales) render "—". Total row sums payable across withdraw months.
- 2026-04-21: Monthly Summary Withdraws table — moved "Period Seller Payable" to the leftmost amount column (Period | Period Seller Payable | Gross | Net to Bank | Fee Income | Count).
- 2026-04-21: Monthly Summary reconciliation — "Withdraws vs Period Seller Payable" diff now uses Net to Bank instead of Gross (`withdrawTotals.net − totals.sellerPayout`). Matches the Retohub Withdraws A/P logic where Period Withdraws Paid is `SUM(w.amount)` (net cash to bank). Label updated to "Difference (Net − Payable)".
- 2026-04-21: Monthly Summary reconciliation — replaced right card with a direct two-line comparison: "Withdraws → Period Seller Payable" (`withdrawPayableTotal`, the Withdraws table column total) vs "Sales → Seller Payable" (`totals.sellerPayout`, the Sales table grand total). Dropped the Gross/Net/Fee informational rows. Diff highlights months with sales-but-no-withdraws (or vice versa).
- 2026-04-21: Retohub Withdraws — collapsed the 2nd summary row (Total Gross / Total Fee / Total Net) into the A/P bar. Only the Withdraws count card was kept and moved to the end of the A/P bar (Gross/Fee/Net duplicated the Period Withdraws + Period Withdraw Fee cards). Removed unused `totalAmount`/`totalFee`/`totalNet` page state.
- 2026-04-21: Monthly Summary Withdraws — split the single Fee Income column into "3rd Party Fee" (`8 × count`) and "Platform Fee Income" (`1 × count`). Constants `THIRD_PARTY_FEE_PER_TX = 8` and `PLATFORM_FEE_INCOME_PER_TX = 1` defined in `monthly-summary/page.tsx`. Each withdraw is treated as 8 THB to processor + 1 THB platform income. Retohub Withdraws data source page is unchanged — it still shows the actual `fee` field per row.
- 2026-04-21: Monthly Summary Sales — blank the Gross Received cell at project / category / type sub-rows. Reason: `grossReceived = monthGmv + paymentFees`, but payment fees are deduplicated per `payment_id` and can't be cleanly attributed per project (one payment may span multiple projects). Previously sub-rows showed the GMV value in the Gross Received column too, which was misleading and wouldn't roll up to the month total.
- 2026-04-21: Partner Shares — extended from per-project to per-(project, item type). `PartnerShareEntry` gains optional `itemType?: string`; entries with missing/empty `itemType` act as a wildcard fallback. `loadPartnerSharesMap` keys on `${project}|${itemType}`; new `getPartnerSharePercent(map, project, type)` helper does exact-then-wildcard lookup. `computeMonthlySummary` now applies the share % at the type level and sums up; project-level `partnerSharePercent` is the **blended effective rate** derived from amounts (so "I Love Burger" with `rav=50%`, `official=90%` shows e.g. "(62% share)"). Settings UI (`/settings/partner-shares`) has a new `Item Type` column + input — leave empty for wildcard. API POST upserts by `(projectName, itemType)`.
- 2026-04-21: Monthly Summary — partner-share display upgrade. `MonthlySummaryType` carries `partnerSharePercent` + `partnerShare`; `MonthlySummaryProject` adds `partnerSharePercents: number[]` (sorted unique non-zero rates). Project label now reads "(50%, 90% share)" when multiple rates apply (single rate stays "(N% share)"). Type rows show the rate next to the type name and the partner-share amount in the Partner Share column.
- 2026-04-21: Monthly Summary — fill Partner Share + Platform Revenue at category & type sub-rows. New fields `partnerShare` / `platformRevenue` on `MonthlySummaryCategory` and `platformRevenue` on `MonthlySummaryType` (computed as `commission − partnerShare` since payment fees only enter at the month level).
- 2026-04-21: Monthly Summary — Platform Revenue column recolored emerald to match Platform Fee Income. Fades by depth (`emerald-300` → `emerald-300/80` → `emerald-400/70` → `emerald-400/60`) following the existing sub-row dimming pattern.
- 2026-04-21: Monthly Summary Withdraws table — added Opening A/P + Closing A/P columns (per-row running balance + totals). API now returns `openingBalance` (via `fetchAccountsPayableSummary`); page walks the union of sales+withdraws months client-side so a sales-only month between two withdraw months still affects the next withdraw row's opening. Sign convention matches Retohub Withdraws: `closing = opening − sellerPayout + net + fee`. Period closing on the totals row = `openingBalance − Σ sellerPayout (all sales months) + Σ net + Σ fee`.
- 2026-04-21: Monthly Summary — renamed user-facing "Payable" labels to "A/P": Sales table column "Seller Payable" → "Seller A/P"; Withdraws table column "Period Seller Payable" → "Period Seller A/P"; reconciliation card title + row labels switched to "A/P". Internal field names (`withdrawPayableTotal`, `payableDiff`, `sellerPayout`) kept intact.
- 2026-04-21: Excel export — added "Export" button to every report (Dashboard, Payment Gateway, Retohub API, Retohub Withdraws, Retohub Vendor, Sales Breakdown, Monthly Summary). Each tab corresponds to one table or header panel (Reconciliation / A/P Summary as their own tabs). New shared helper `src/lib/excel-export.ts` (using `exceljs`) builds the workbook in-memory and triggers a browser download. Paginated reports re-fetch with a large limit at export time so the file contains the full filtered dataset rather than the visible page. New dependency: `exceljs`.
- 2026-04-21: Excel export styling — `ExcelSheet` gained `boldRows`, `highlightRows` (bold + light-yellow fill), `borderBottomRows` (gray divider), `fillRows` / `fontColorRows` (per-row ARGB), and `columnStyles` (per-column font color/bold). Applied in Monthly Summary: **Reconciliation** tab gets a divider between the two sections and highlights both Difference rows; **Withdraws** tab gets amber 3rd-Party-Fee / emerald Platform-Fee-Income columns and a highlighted TOTAL row; **Sales** tab drops the Level column, bolds each month row, adds a bottom border between months, highlights TOTAL, and colors Partner Share / Platform Revenue amber / emerald to match the report.
- 2026-04-21: Excel export — every header row across all reports now renders bold on a light-gray fill (`FFD9D9D9`). Helper gained `doubleBorderBottomRows` (uses ExcelJS `style: "double"`). Monthly Summary Sales tab swapped the inter-month single-line border for a **double** bottom border under each month-total row; project rows now get a single bottom border so projects within a month are visually separated.
- 2026-04-21: Excel export — fixed `boldRows` / `highlightRows` clobbering per-cell font color. The helper now merges `bold: true` into each cell's existing `font` instead of replacing the row-level font, so the Sales TOTAL row keeps the amber Partner Share / emerald Platform Revenue colors set by `columnStyles`.
- 2026-04-21: Excel Sales tab — project rows now bold too (added `projectRowIdxs` to `boldRows`). Hierarchy reads month (bold + double border) → project (bold + single border) → category → type.
- 2026-04-21: Date range picker — added a "Quick range…" dropdown with presets: Today, Yesterday, This week (Mon–Sun), Last week, This month, Last month, Last 2 months, This quarter, This year, Last year. Selecting a preset updates the date inputs and immediately calls `onRangeChange`. New helpers in `lib/date-utils.ts` compute each range in UTC+7 to match `getLastMonthRange`.
- 2026-04-21: "Last 2 months" preset redefined to **previous month + current month** (full calendar ranges, ends at the last day of this month). E.g. on April 21 → Mar 1 to Apr 30. Earlier behavior returned the two months ending at the previous month (Feb 1 to Mar 31), which excluded current activity.
- 2026-04-21: Replaced "Last 2 months" preset with **"Month before last"** — a single calendar month covering the month right before "Last month" (2 months back). E.g. on April 21 → Feb 1 to Feb 28. Helper renamed `getLast2MonthsRange` → `getMonthBeforeLastRange`.
- 2026-04-22: **Memos data source** added (`/memos`) — manual ± adjustments that roll into Monthly Summary totals + reconciliation. Memo schema redesigned: `date`, `target` (one of `sale_gross` / `sale_payable` / `withdraw_payable` / `gateway_paid`), signed `amount`, `description`, optional `reference`. New migration `20260422_memo_adjustments`. New CRUD route `/api/memos`. New `lib/db/app.ts` exports raw-SQL helpers `fetchMemos` / `createMemo` / `updateMemo` / `deleteMemo` / `fetchMemoAdjustments`. The `/api/reports/monthly-summary` route returns `memoAdjustments` (per-month, per-target) + `memoTotals` (grand). The Monthly Summary page applies adjustments to: Sales table per-month + grand totals (Gross Received & Seller A/P, with a ✎ marker on adjusted month rows), Withdraws table Period Seller A/P column (per-month + total), A/P running balance, and both Reconciliation cards (an amber "Memo adjustments applied" badge appears next to the Reconciliation header when any target total is non-zero). Excel export mirrors the adjusted values and includes a new **Memos** tab listing every memo with a per-target TOTAL row. Sidebar nav gains "Memos" under Data Sources. Dropped the dead `memo` `SOURCE_COLORS` entry from `transactions/page.tsx` and removed the `fetchMemoTransactions` branch from `unified.ts` (memos are no longer surfaced as standalone transactions).
- 2026-04-22: New script `app/scripts/migrate-app.ts` (run via `npm run migrate:app`) — applies every `prisma/migrations/*` SQL file to the App DB using the encrypted `credentials.enc` config (same path the runtime uses). Needed because `npx prisma migrate deploy` can't read the encrypted DB URL. All shipped migrations use `IF NOT EXISTS` so the script is idempotent. This is now the canonical way to apply pending app-DB migrations after pulling new code. Two bugs fixed after the first run: (1) the per-chunk filter previously rejected any statement that started with `--`, swallowing every migration; (2) the `gmo_accounting` role lacks `USAGE`/`CREATE` on `public` but can create a schema matching its own name — so the runner now does `CREATE SCHEMA IF NOT EXISTS "<current_user>"` first and lets the default `search_path` (`"$user", public`) place tables in the role's own schema, where unqualified runtime queries find them.
- 2026-04-22: Monthly Summary — exclude `payment_method = 'credit'` rows from `fetchVendorSalesItems`. Credit-paid vendor purchases come from the partner's internal credit balance (no fresh money in) and were already counted when the credit was originally topped up; including them double-counted the sale. The `/retohub-vendor` data source still shows credit rows unchanged — only the Monthly Summary feeder is filtered.
- 2026-04-22: Default filters — Retohub Vendor's Method now defaults to `qr_code` (mirrors the Monthly Summary "no credit" intent — real-money rows only on first load); Retohub Withdraws's Status now defaults to `success` (matches the typical "what actually went out" view). Users can still toggle other values via the existing chips.
- 2026-04-22: Fix `fetchVendorSalesItems` runtime error (`function lower(payment_method_enum) does not exist`) — `pt.payment_method` is a Postgres enum, so `LOWER()` needs an explicit text cast. Changed to `LOWER(pt.payment_method::text)` so the credit-exclusion filter works.
- 2026-04-22: Default date range across every report → **"This month"** (was "Last month"). Single-point change in `app/src/app/date-range-picker.tsx`: both the inline `defaults` in the picker component and the exported `getDefaultRange()` now call `getThisMonthRange()` instead of `getLastMonthRange()`. Propagates to Dashboard, Payment Gateway, Retohub API, Retohub Withdraws, Retohub Vendor, Sales Breakdown, Monthly Summary, and Memos.
- 2026-04-22: Portable bundle — **app-mode browser window + dynamic port**. New `app/scripts/launcher.js` (plain CommonJS, shipped at the bundle root and called by `start.bat`) picks a free port (prefers 3000; if busy, OS-assigned via `net.createServer().listen(0)`), spawns `node server.js` with `PORT` set, polls `http://127.0.0.1:<port>/` until ready (30s timeout), then opens the dashboard in a **Chrome → Edge app-mode window** (`--app=URL --user-data-dir=<tmp> --no-first-run --no-default-browser-check`) so it looks like a desktop app — no URL bar, no tabs, isolated profile. Falls back to the default browser via `cmd /c start "" <url>` if neither browser is installed. Forwards SIGINT/SIGTERM/exit to the server child so closing the cmd window cleanly kills the app. `start.bat` is now just `node launcher.js`.
- 2026-04-22: **Production pipeline — portable Windows distributable.** New `npm run build:portable` (script: `app/scripts/build-portable.ts`) wraps `next build` (with `output: "standalone"` enabled in `next.config.ts`), compiles `setup.ts` + `migrate-app.ts` to CommonJS via a dedicated `tsconfig.scripts.json` → `.scripts-build/`, then assembles `dist/gmo-accounting/` containing: standalone `server.js` + lean `node_modules`, `.next/static`, `public`, `prisma/migrations`, defensive copies of all 4 generated Prisma clients + native engines, the compiled CLI scripts, the `prompts` package + its tiny deps (`kleur`, `sisteransi`), 3 Windows wrappers (`setup.bat` / `migrate.bat` / `start.bat`), and a `README.txt`. Wraps with PowerShell `Compress-Archive` into `dist/gmo-accounting-<date>.zip`. Caught + fixed a real leak: the Next.js standalone trace had pulled the dev machine's `config/credentials.enc` into the bundle — script now strips `config/` after the standalone copy. `start.bat` delays the browser-open ~3s via a backgrounded `timeout` so it doesn't hit a refused connection. `dist/` gitignored at both repo root and `app/`. **First-run on a fresh PC:** install Node 20+, extract folder, run `setup.bat` → `migrate.bat` → `start.bat` (dashboard at http://localhost:3000). Encrypted `credentials.enc` is machine-keyed so it doesn't transfer between PCs — re-run `setup.bat` or use the existing portable export/import flow with a password.
- 2026-05-06: Monthly Summary export — drop the yellow background fill from sub-group headers + headline + net-income rows on the Summary tab. Bold rows stay (`boldRows`), and the amber/emerald accent stays on the amount cell only (`cellFontColors`). Matches the visual contract of Withdraws/Sales `columnStyles` accents — colored text, no fill.
- 2026-05-06: Monthly Summary export — restrict the amber/emerald accent on the Summary tab to the **amount cell only** (matching the on-screen UI where the label stays default-colored). Added a new `cellFontColors: Record<rowIdx, Record<colIdx, argb>>` option to the shared Excel helper (`src/lib/excel-export.ts`) for per-cell font color overrides; the Summary export drives accents through it instead of the whole-row `fontColorRows`.
- 2026-05-06: Monthly Summary on-screen Summary table — switched the orange accent from `text-orange-400` to `text-amber-300` so it matches Partner Share / 3rd-Party Fee usage in the Withdraws and Sales tables. Sub-group header amounts and the GMO A/P positive-value branch both updated; the export's `amountColor` mapping was also retargeted from the orange sentinel to amber, still resolving to `AMBER_ARGB`.
- 2026-05-06: Monthly Summary export — added a **Summary** tab (first sheet) mirroring the on-screen Summary table. The `summaryItems` array build was hoisted to component scope so the page render and the Excel export share a single source of truth. Styling matches the rest of the workbook: sub-group totals + the headline first row + GMO net income use `highlightRows` (bold + light-yellow fill, same as TOTAL rows on Withdraws/Sales); sub-group amounts are amber (`AMBER_ARGB`, same orange used for Partner Share / 3rd-Party Fee elsewhere); headline + net income are emerald; GMO A/P inherits its on-screen sign-driven orange/green via the `amountColor` field. Underlines (solid + double) are forwarded through `borderBottomRows` / `doubleBorderBottomRows`.
- 2026-05-06: **Partner Mappings** — new App-DB-backed config that drives the Summary section on Monthly Summary. New table `partner_mappings (id, partner_name, source_type, source_value, sort_order)` (migration `20260506_partner_mappings`) — `source_type` is `project` or `withdraw_gross`; unique key is `(partner_name, source_type, COALESCE(source_value, ''))`. Seeds GML→{I Love Burger, withdraw_gross} and ZenAll→{CATS & SOUP}. New helper `src/lib/partner-mappings.ts` (`readPartnerMappings`, `upsertPartnerMapping`, `deletePartnerMapping`). New API `/api/partner-mappings`. New Settings page `/settings/partner-mappings` with inline editing (Partner / Source Type / Project Name / Sort), nav entry uses Users icon. `/api/reports/monthly-summary` now also returns `partnerMappings`; the Summary section on the report renders one sub-group per configured partner — sub-header shows the partner total, indented child rows list each source (project's Partner Share, or the period's withdraws gross). The hardcoded ILB/CATS/GML/ZenAll labels and totals were removed; everything below the "เงินเข้า GMO ทั้งหมด" block is config-driven. Net income still computes as row1 − Σ partner totals − GMO A/P. Prisma model `PartnerMapping` added to `app.prisma`; runtime continues to use `$queryRawUnsafe`.
- 2026-05-06: Monthly Summary — added a new **Summary** section above the existing Reconciliation panel. Single two-column table with four rows over the visible filtered period: "เงินเข้า GMO ทั้งหมด" (memo-adjusted Σ grossReceived) — first row, bold with a double underline, "รายได้ตาม Project GMO" (Σ gmv), "ค่า payment fee GMO" (Σ paymentFees) — solid single underline below this row, and "> GML: I Love Burger (Partner Share)" (Σ partnerShare across projects whose name === "I Love Burger"), "> GML: widthdraw request" (Σ withdraw gross over the period, from `withdrawTotals.gross`), and ">ZenAll: CATS & SOUP (Partner Share)" (Σ partnerShare across projects whose name === "CATS & SOUP"). Row 1 acts as the parent for rows 2–3 (which are indented under it); rows 4–5 sit under a "GMO > GML" sub-header; row 6 under a "GMO > ZenAll" sub-header. Sub-headers render in bold (`font-bold`) at regular row size with a `text-gray-200` label on the left plus an orange sub-group total amount on the right (`text-orange-400`) — "GMO > GML" totals `ilbPartnerShareTotal + withdrawTotals.gross`; "GMO > ZenAll" totals `catsPartnerShareTotal`. Rows beneath a parent or sub-header are indented on both sides — label gets `pl-10`, amount gets `pr-10` so the right-aligned number sits a bit further from the right edge. The first row's amount is rendered in green (`text-emerald-400`). Summary table is capped at `max-w-3xl` so it doesn't stretch the full page width. Two final rows close out the table: "GMO A/P" = `adjustedSellerPayout − withdrawTotals.gross` (bold; amount rendered orange when positive, green when zero/negative — supported via a generic `amountColor` override on the SumRow type) and "GMO net income" = `adjustedGrossReceived − (gmlTotal + zenAllTotal) − gmoAP`. Net-income row is styled bold with a double underline and the same green amount as row 1. Reconciliation panel unchanged.
- 2026-06-05: **Dropped the S3 publish pipeline — distribution is now manual (Google Drive).** Removed `scripts/release.ts`, `scripts/download-page.html`, `scripts/release.config.example.json`, the `npm run release` script, and the `release.config.json` gitignore entry. The installer build (`npm run build:installer` → `dist/GMO-Accounting-Setup-<date>.exe`) is unchanged and remains the full pipeline; the resulting exe is uploaded/shared manually. Auto-migrate, the bundled Node runtime, and `installer.iss` are all unchanged.
- 2026-06-04: **One-click Windows installer + private S3 distribution.** New `npm run build:installer` (`app/scripts/build-installer.ts`) wraps `build:portable`, bundles a pinned private Node runtime (`node-v20.18.1-win-x64`, downloaded once + cached in `app/.node-runtime/`), generates a placeholder `app.ico`, and compiles `app/scripts/installer.iss` with Inno Setup 6 (`ISCC.exe`, auto-detected or via the `ISCC` env var) into `dist/GMO-Accounting-Setup-<date>.exe`. The installer is per-user (no admin, installs to `%LOCALAPPDATA%\GMO Accounting`), adds Desktop + Start-Menu shortcuts that run the bundled `node.exe launcher.js`, and registers an uninstaller — no Node prerequisite, no unzip, no `.bat` steps for end users. New `npm run release` (`app/scripts/release.ts`) builds the installer, renders `download-page.html` → `dist/index.html` (version + Download button → `GMO-Accounting-Setup-latest.exe`), and uploads the versioned exe, a `latest` copy, and `index.html` to S3 via the AWS CLI. Distribution is gated by an **IP-allowlist bucket policy** (no CloudFront); config lives in git-ignored `app/scripts/release.config.json` (bucket/region/downloadBaseUrl; example committed). **Auto-migrate:** extracted the App-DB migration logic into `app/src/lib/migrate.ts` (`runAppMigrations`, resolves `prisma/migrations` relative to `process.cwd()` — fixes a latent path bug in the portable migrate path); `scripts/migrate-app.ts` is now a thin CLI wrapper; `launcher.js` runs migrations on start when `config/credentials.enc` exists (soft-fail); and `/api/config/save` + `/api/config/import` run migrations right after writing config so the App DB is ready immediately after first-run `/setup` with no restart. The **config system is unchanged** — credentials are still entered via `/setup` and stored in the local machine-keyed `credentials.enc`. The installer/app still contains **no secrets** (`build-portable.ts` strips `config/`). Caveat: the unsigned exe triggers a Windows SmartScreen "unrecognized app" warning (More info → Run anyway).
- 2026-05-06: **Global settings moved from JSON files into the App DB.** `project_mappings`, `partner_shares`, and `vendor_exclude_partners` are now tables in `gmo_accounting` (the App DB) instead of `app/config/*.json`. New migration `20260506_settings_to_db` creates `partner_shares` (with a unique index over `project_name`, `COALESCE(item_type, '')`, `COALESCE(start_date, '0001-01-01')`) and `vendor_exclude_partners` (`partner_id` UNIQUE). Prisma models `ProjectMapping`, `PartnerShare`, `VendorExcludePartner` added to `app.prisma`; runtime continues to use `$queryRawUnsafe` (consistent with `memos`). `src/lib/partner-shares.ts`, `src/lib/vendor-exclude-partners.ts`, and the project-mapping helpers in `src/lib/db/retohub-api-items.ts` now query the App DB; their loaders (`loadPartnerSharesMap` / `loadExcludedPartnerIds` / `loadProjectMappings`) and read/write helpers are all `async`. New CRUD helpers `upsertPartnerShare` / `deletePartnerShare`, `upsertVendorExcludePartner` / `deleteVendorExcludePartner`, `upsertProjectMapping` / `deleteProjectMapping`. The three API routes (`/api/partner-shares`, `/api/vendor-exclude-partners`, `/api/project-mappings`) await the new helpers; consumers in `lib/db/dashboard.ts`, `lib/db/retohub-vendor-items.ts`, `app/api/reports/monthly-summary/route.ts` updated to await. **Smooth migration:** the first read against an empty table imports the contents of the legacy `config/*.json` file (if present) via `INSERT … ON CONFLICT DO NOTHING`; the JSON files are no longer written to. After running `npm run migrate:app`, existing local config carries over with no manual action.
- 2026-05-06: Partner Shares — added optional `startDate` (YYYY-MM-DD) per entry. Same `(project, itemType)` can now have multiple rows with different start dates; for an item with date `D`, the rate picked is the row with the largest `startDate ≤ D` (empty `startDate` = effective from forever). `loadPartnerSharesMap` now returns `Map<key, ShareSlot[]>` (slots sorted ascending). `getPartnerSharePercent` gained an `itemDate` param. Type-level partner share in `computeMonthlySummary` is now applied per-item and the displayed `partnerSharePercent` at the type level is the **blended effective rate** (so a mid-month rate switch shows e.g. "62% share" on the type row instead of one of the two rates). `dashboard.ts` passes `it.reportingDate` per item too. API `POST /api/partner-shares` accepts `startDate` (validated `YYYY-MM-DD`) and an optional `id` for direct row updates; upsert key is `(projectName, itemType, startDate)`. Settings UI (`/settings/partner-shares`) gains a Start Date date-input on the add form and a Start Date column on the existing-rows table (editable inline). Existing JSON entries without `startDate` continue to work unchanged.
- 2026-04-22: **Dashboard redesigned** as a daily-monitoring page (`/`). Six row-bands feeding off a new `GET /api/dashboard` aggregator + `lib/db/dashboard.ts` (which reuses every existing fetcher and wraps each in a `safe()` so a single source failing flips only that source's health dot). Rows: (1) 4 MTD KPI cards — Gross Received / Sales GMV / Withdraws Net / Platform Revenue — each with Δ vs the same elapsed-day window of the previous month; (2) Source health dots + reconciliation diffs (Sales vs Gateway, Withdraws A/P vs Sales A/P) + pending-withdraws stats (count, gross, oldest age) + failed/canceled rate (color-coded thresholds) + memo-adjustments badge with per-target breakdown; (3) A/P snapshot — Closing, Opening, MTD Seller Payable (−), MTD Withdraws + Fee (+); (4) Daily MTD trajectory — 4 Recharts spark lines; (5) MTD payment mix — 3 donuts (gateway / method / status); (6) Recent activity — last 10 payments / 5 withdraws / 5 memos. Refresh is manual via a button. `DateRangePicker` gained an `initialMode` prop (default `localbank`) so the Dashboard can default its time mode to `local` (UTC+7 calendar day) without affecting the other reports.
- 2026-10-07: **Retohub Vendor — adapted to upstream schema migrations 063–078** (vendor DB at alembic `b1c2d3e4f5a6`). Migration 077 dropped `partner_transactions.product_id`, which broke the `/retohub-vendor` report, Monthly Summary (whole report errored) and the Dashboard vendor source. Removed `pt.product_id` from `retohub-vendor.ts` and `retohub-vendor-items.ts`; product identity is now resolved through `partner_product_id → partner_products → products`, with bundle items from `partner_product_items` (LATERAL aggregate, no JSON). New metadata on vendor transactions: `partnerProductId`, `productId` (null for bundles), `isBundle`, `productName`, `itemCount`, `itemNames`, `itemProductIds`. Vendor page gains a Product column + bundle badge; Excel export gains Product / Bundle / Items / Item Product Ids. New vendor `ILOVECOOKING` maps to gateway `ilovecooking`. `retohub-vendor.prisma` synced (drop `productId`; add `partnerProductId`, `purchaseSnapshot`, `sessionId`). Plan: `plans/retohub-vendor-schema-078.md`.
