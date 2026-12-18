# AGENTS.md — Engineering & AI Agent Operating Guide

## 1. Project Identity
**EXPIM Analytics** is an internal multi-marketplace (Ozon & Wildberries) management analytics and FIFO inventory ledger built for **GitHub + Vercel** using **Next.js 16 (App Router)**, **TypeScript**, **Dual-Engine SQL (Vercel Neon PostgreSQL + `better-sqlite3` fallback)**, **Zod**, **Tailwind CSS v4**, **Recharts**, **Motion**, **Sonner**, **cmdk**, and **Vitest**.

Always read `SPEC.md` and `ARCHITECTURE.md` before modifying domain logic or database schemas.

---

## 2. Non-Negotiable Accounting & Engineering Invariants

1. **Integer Minor Units Only (`*_minor`):**
   - NEVER store or calculate monetary values using floating-point numbers (`DECIMAL`, `REAL`, or JS float rubles).
   - Store all prices, unit costs, fees, and totals as integer **kopecks** (`1,500 ₽` = `150000`).
   - Convert user decimal ruble inputs exclusively via `rublesInputToMinor()` in `src/lib/domain/money.ts` (`Math.round(Number(val) * 100)`).

2. **Pure Chronological FIFO Replay (`lot.received_at <= sale.sold_at`):**
   - NEVER mutate `inventory_lots.quantity_remaining` greedily in isolation.
   - All FIFO math lives in pure functions inside `src/lib/domain/fifo-engine.ts` (`computeFifoSchedule`).
   - Any mutation to receipts, lots, sales, or returns for a SKU MUST run `recomputeProductFifoInTx(tx, productId)` inside an atomic transaction (`BEGIN IMMEDIATE` on SQLite; `BEGIN` + `SELECT id FROM products WHERE id = $1 FOR UPDATE` on PostgreSQL), sorting lots by `(received_at ASC, id ASC)` and sales by `(sold_at ASC, id ASC)`.
   - A lot is ONLY eligible for a sale if `lot.received_at <= sale.sold_at`. Manual sales violating this throw `InsufficientStockError` (`HTTP 422`).

3. **Point-in-Time Stock Valuation (`as of dateTo`) vs. Flow P&L (`[dateFrom, dateTo]`):**
   - Revenue, COGS, Returns, Expenses, and Net Profit filter strictly within `[dateFrom, dateTo]` and selected `marketplace`.
   - `Capital in Stock` and `InventoryLotsTable` ALWAYS evaluate physical warehouse balances **as of `dateTo`** (`lots.received_at <= dateTo` minus `allocations where sales.sold_at <= dateTo`), across **shared warehouse stock** (never artificially split by marketplace filter).

4. **Dual-Dialect Single-SQL Parity (PostgreSQL + SQLite):**
   - Store calendar dates (`received_at`, `sold_at`, `occurred_at`, `returned_at`) as ISO `TEXT` (`'YYYY-MM-DD'`) so `node-postgres` never shifts `DATE` columns into local-timezone JS `Date` objects.
   - Author SQL queries and `.sql` reports using `$1, $2` positional placeholders, `CAST($n AS TEXT)` for nullable params, `CAST(... AS NUMERIC)` for `ROUND(..., 1)`, and `INSERT ... RETURNING id` (supported natively by PostgreSQL and SQLite `3.35+`).
   - Configure `pg.types` parsers for `INT8` (OID `20`) and `NUMERIC` (OID `1700`) so `SUM()` and `ROUND()` return JS `number`s identically to SQLite.
   - NEVER join `sales` simultaneously to `fifo_allocations` (1:N) and `financial_transactions` (1:M) in one ungrouped `GROUP BY`. Isolate each domain into independent CTEs inside `src/sql/reports/*.sql`.

5. **Fault-Isolated Marketplace Sync (`SAVEPOINT` + SHA-256):**
   - External marketplace adapters implement `IMarketplaceConnector` (`src/lib/connectors/interface.ts`) and map external SKUs through `marketplace_listings`.
   - Deduplicate via `raw_marketplace_events` (`payload_sha256`). Wrap individual sync events inside `tx.savepoint(...)` blocks so one SKU stock shortage quarantines safely without corrupting or aborting sibling events.

6. **Vercel Serverless & Dynamic Freshness Hygiene:**
   - Every `/api/**` route handler and `src/app/page.tsx` MUST export `export const dynamic = 'force-dynamic'`.
   - Client fetches MUST pass `{ cache: 'no-store' }`.
   - Postgres pooling MUST use `attachDatabasePool(pool)` from `@vercel/functions` and `pg_advisory_xact_lock` during cold-start schema/seed initialization.
   - SQLite fallback MUST write to `/tmp/expim.db` when `process.env.VERCEL === '1'` (never read-only `/var/task`) and `data/expim.db` locally.
   - `next.config.ts` MUST retain `serverExternalPackages: ['better-sqlite3', 'pg']` and `outputFileTracingIncludes` for `.sql` files.

---

## 3. Architecture & Strict Dependency Boundaries