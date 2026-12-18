# EXPIM Analytics — Multi-Marketplace Management & FIFO Cockpit

[![EXPIM CI/CD Verification](https://github.com/Pyrex611/expim/actions/workflows/ci.yml/badge.svg)](https://github.com/Pyrex611/expim/actions/workflows/ci.yml)
![Live Demo](https://img.shields.io/badge/Live%20Demo-expim.vercel.app-0F172A?style=flat-square)
![Next.js 16](https://img.shields.io/badge/Next.js-16-2563EB?style=flat-square)
![Dual DB: PostgreSQL 16 + SQLite](https://img.shields.io/badge/DB-PostgreSQL%2016%20%2B%20SQLite-059669?style=flat-square)

**Live Prototype:** [expim.vercel.app](https://expim.vercel.app)

An enterprise-grade prototype of an internal **Management Analytics, Unit Economics & Lot-Level FIFO Inventory Ledger** designed for an e-commerce operator selling shared physical stock simultaneously across **Ozon** and **Wildberries (WB)**.

Built to fulfill the **EXPIM Fullstack & AI Test Assignment** (Tasks 1, 2, and 3) with deterministic FIFO accounting, zero floating-point drift, dual-dialect SQL parity (**SQLite** prototype mode + **PostgreSQL 16** production adapter), automated **GitHub Actions CI/CD**, and an executive-first cockpit interface.

---

## Executive Capabilities (08:30 AM Morning Check)

Opening the cockpit answers five executive questions in under 60 seconds:

1. **Net Profit & Margin (`1,610 ₽ · 23.3%`):** Instant P&L after chronological FIFO COGS and marketplace deductions, with clickable live formula audit popovers on every KPI card.
2. **Product × Channel Profitability:** Interactive stacked Unit Economics chart & matrix comparing `Product B · Ozon (31.7%)`, `Product A · Ozon (21.7%)`, and `Product A · WB (13.3%)`.
3. **Expense Leakage Drivers:** Ranked cost breakdown separating Marketplace Commission (`690 ₽ / 53.5%`), Advertising (`330 ₽ / 25.6%`), and Logistics (`270 ₽ / 20.9%`).
4. **Capital Tied in Stock (`2,800 ₽ · 4 units`):** Point-in-time shared warehouse valuation evaluated dynamically **as of `dateTo`** (`5,000 ₽` as of `Dec 5` vs. `2,800 ₽` as of `Dec 7`), reconciled row-for-row with the Inventory Lots ledger.
5. **Lot-Level Auditability & Live Simulation:** Clicking any sale row expands the calculation equation and exact consumed purchase batches (`Lot #1: 1×800 ₽ + Lot #2: 1×1,000 ₽ = 1,800 ₽`). Adding a sale simulates FIFO depletion live *before* committing.

---

## Verified Baseline Ground Truth (`2026-12-01` – `2026-12-07`)

| Product | Marketplace | Qty | Revenue | FIFO COGS | Expenses (Comm / Log / Ads) | Net Profit | Margin |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Product A** | Ozon | 2 | 3,000 ₽ | 1,800 ₽ (`1×800 + 1×1,000`) | 550 ₽ (`300 / 100 / 150`) | **650 ₽** | **21.7%** |
| **Product A** | Wildberries | 1 | 1,500 ₽ | 1,000 ₽ (`1×1,000`) | 300 ₽ (`150 / 50 / 100`) | **200 ₽** | **13.3%** |
| **Product B** | Ozon | 2 | 2,400 ₽ | 1,200 ₽ (`2×600`) | 440 ₽ (`240 / 120 / 80`) | **760 ₽** | **31.7%** |
| **TOTAL** | **All Channels** | **5** | **6,900 ₽** | **4,000 ₽** | **1,290 ₽** (`690 / 270 / 330`) | **1,610 ₽** | **23.3%** |

* **Remaining Stock (`as of 2026-12-07`):** Product A `1 × 1,000 ₽` + Product B `3 × 600 ₽` = **`2,800 ₽` (`4 units`)**.
* **Sub-Period Check (`2026-12-01` – `2026-12-05`):** Net Profit **`650 ₽` (`21.7%`)**, Capital in Stock *as of Dec 5* = **`5,000 ₽` (`7 units`)**.
* **Mock Marketplace Sync (`2026-12-08`):** Clicking **Sync Mock API** pulls mocked Ozon (`OZ-1001` → Product A, `1 × 1,550 ₽`, fees `250 ₽`) and WB (`WB-90413` → Product B, `1 × 1,250 ₽`, fees `225 ₽`) events. Clicking twice confirms SHA-256 idempotency (`0` inserted, `2` skipped). Clicking **Reset** restores the baseline atomically.

---

## Key Engineering Highlights

* **Integer Minor Units Only (`*_minor`):** All prices, costs, and fees are stored in integer kopecks (`1,500 ₽` = `150000`) to prevent floating-point drift.
* **Deterministic Chronological FIFO Replay (`computeFifoSchedule`):** Backdated receipts automatically trigger a per-SKU chronological replay (`received_at ASC, id ASC` vs. `sold_at ASC, id ASC`), enforcing `lot.received_at <= sale.sold_at` and rejecting time-travel sales (`HTTP 422`).
* **Dual-Engine Ready (`SQLite` Prototype + `PostgreSQL 16` Production Adapter):**
  * **Prototype Demo Mode (Current Live Vercel Deployment):** Runs zero-config on `better-sqlite3` (`/tmp/expim.db` on Vercel, `data/expim.db` locally, `:memory:` in CI) with `WAL` mode and serialized async `BEGIN IMMEDIATE` transactions.
  * **Production Cutover Mode (Zero Code Changes):** Setting `DATABASE_URL` automatically switches to `pg` + `@vercel/functions` (`attachDatabasePool`) with `pg_advisory_xact_lock` cold-start initialization and `SELECT ... FOR UPDATE` SKU concurrency locks—already continuously verified in CI against PostgreSQL 16.
* **Keyboard-First Executive UX:** Includes a **`⌘K` / `Ctrl+K` Command Palette** (`cmdk`), actionable `sonner` toasts (with 1-click period expansion for out-of-range dates), and functional `motion/react` transitions.

---

## Attached Authoritative SQL Report

Core P&L aggregation executes **`src/sql/reports/product_marketplace_pnl.sql`** directly (paired with **`src/sql/reports/inventory_as_of.sql`** for point-in-time stock valuation).

**Why 4 Isolated CTEs Matter:** Joining `sales` simultaneously to `fifo_allocations` (1:N) and `financial_transactions` (1:M) in a flat `GROUP BY` causes Cartesian multiplication that inflates Revenue/COGS and drops unattributed channel advertising (`sale_id IS NULL`). Aggregating `sales_agg`, `cogs_agg`, `returns_agg`, and `expenses_agg` independently before joining guarantees kopeck-exact reconciliation across both SQLite and PostgreSQL 16.

---

## Automated CI Verification (GitHub Actions)

Every push and pull request runs a 4-stage pipeline in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

1. **`quality`:** `next typegen && tsc --noEmit` + `eslint`
2. **`test-sqlite`:** Vitest executing **11 tests** across pure FIFO math, SQLite `:memory:` CTE/rollback integration, and mocked Ozon/WB idempotency (`SAVEPOINT` isolation & retroactive fee deltas)
3. **`test-postgres`:** Vitest executing the **exact same integration & SQL CTE suites** against a live **`postgres:16-alpine`** container
4. **`build`:** Gated production `next build` verifying Vercel deployment bundle and `.sql` tracing

---

## Production Go-Live Execution Plan (Moving from Mock Prototype to Live System)

The hosted demo intentionally runs on the zero-config SQLite prototype database with mocked marketplace connectors so evaluators can test and reset state safely. **If approved to move into production, cutover executes across 4 non-disruptive phases without rewriting core FIFO or reporting logic:**

| Phase | Target Objective | Concrete Engineering Actions |
| :--- | :--- | :--- |
| **Phase 1: Live Managed DB Cutover (Day 1)** | Replace ephemeral `/tmp` SQLite with permanent ACID cloud persistence | 1. Provision **Vercel-Managed Neon Postgres** via Vercel Storage Marketplace (auto-injects `DATABASE_URL`).<br>2. Re-deploy (`PostgresAdapter` activates automatically, runs `schema.postgres.sql` under advisory lock).<br>3. Enable automated PITR backups & connection pooling (`attachDatabasePool`). |
| **Phase 2: Live Ozon & WB Ingestion (Week 1–2)** | Replace mocked connectors with real marketplace APIs & SKU onboarding | 1. Implement `LiveOzonConnector` (`/v3/posting/*`, `/v3/finance/transaction/list`) and `LiveWBConnector` (`/api/v1/supplier/reportDetailByPeriod`) behind `IMarketplaceConnector`.<br>2. Configure scheduled Vercel Cron incremental polling + webhook listeners.<br>3. Add SKU Mapping & Quarantine resolution screen for newly launched SKUs. |
| **Phase 3: Accounting Hardening (Week 3–4)** | Support returns, closed accounting periods, and webhook timing gaps | 1. Enable interactive Returns UI drawer (`RESTOCK` vs `DEFECTIVE` stock disposition).<br>2. Add monthly `period_locks` preventing retroactive replay past closed financial books.<br>3. Enable `PROVISIONAL_UNALLOCATED` pending-COGS handling when orders precede invoices. |
| **Phase 4: Scale, Automation & AI Agents (Month 2)** | Support millions of ledger lines & autonomous workflows | 1. Add `daily_sku_marketplace_pnl` incremental rollup table (`40s → <2s` report latency).<br>2. Subscribe Procurement PO recommender & Telegram margin-drop alerts to `DomainEventBus`.<br>3. Expose read-only SQL CTE tools to an internal AI Financial Analyst assistant. |

---

## Prototype Limitations & Assessment Transparency

1. **Ephemeral Demo Storage:** On Vercel without `DATABASE_URL`, `/tmp/expim.db` persists across warm requests inside an instance and resets cleanly on cold start (easily resolved via Phase 1 above).
2. **Returns UI Deferred:** `returns` schema and SQL `returns_agg` CTE are implemented and tested; interactive Returns UI entry is scoped for Phase 3.
3. **Open Single-Tenant Demo Workspace:** Auth/RBAC (`Owner`, `Accountant`, `Warehouse`) is omitted to keep reviewer verification frictionless.

---

## Further Documentation
* [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Task 1 System & ER Mermaid Diagrams, entity linkage, and Task 3 Production Operations Deep-Dives.
* [`SPEC.md`](./SPEC.md) — Requirements, resolved accounting contradictions, API contracts, and Design Engineering tokens.
* [`AGENTS.md`](./AGENTS.md) — Non-negotiable engineering invariants and repository boundaries.