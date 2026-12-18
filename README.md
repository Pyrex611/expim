# EXPIM Analytics — Multi-Marketplace Management & FIFO Cockpit

[![EXPIM CI/CD Verification](https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>/actions/workflows/ci.yml/badge.svg)](https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-0F172A?style=flat-square)
![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-2563EB?style=flat-square)
![Dual DB: PostgreSQL 16 + SQLite](https://img.shields.io/badge/DB-PostgreSQL%2016%20%2B%20SQLite-059669?style=flat-square)

An enterprise-grade prototype of an internal **Management Analytics, Unit Economics & Lot-Level FIFO Inventory Ledger** designed for an e-commerce operator selling shared physical stock simultaneously across **Ozon** and **Wildberries (WB)**.

Built to satisfy the **EXPIM Fullstack & AI Test Assignment** (Tasks 1, 2, and 3) with strict accounting invariants, zero floating-point drift, dual-dialect SQL parity (**Vercel Neon PostgreSQL** + **SQLite**), automated **GitHub Actions CI/CD**, and a **Swiss Financial Precision** executive interface.

---

## Executive Capabilities (08:30 AM Morning Check)

Opening the cockpit answers five core executive questions in under 60 seconds:

1. **Net Profit & Margin (`1,610 ₽ · 23.3%`):** Instant P&L after true chronological FIFO COGS and marketplace deductions, with clickable formula audit popovers on every KPI card.
2. **Product × Channel Profitability Matrix:** Interactive stacked Unit Economics chart & matrix comparing `Product A (Ozon 21.7%)`, `Product A (WB 13.3%)`, and `Product B (Ozon 31.7%)`.
3. **Expense Leakage Drivers:** Ranked cost breakdown separating Marketplace Commission (`690 ₽ / 53.5%`), Advertising (`330 ₽ / 25.6%`), and Logistics (`270 ₽ / 20.9%`).
4. **Capital Tied in Stock (`2,800 ₽ · 4 units`):** Point-in-time shared warehouse valuation evaluated dynamically **as of `dateTo`** (`5,000 ₽` as of `Dec 5` vs. `2,800 ₽` as of `Dec 7`), reconciled row-for-row with the Inventory Lots ledger.
5. **Lot-Level Auditability & Live Simulation:** Clicking any sale row expands the exact calculation equation and consumed purchase batches (`Lot #1: 1×800 ₽ + Lot #2: 1×1,000 ₽ = 1,800 ₽`). Adding a sale simulates FIFO depletion live *before* persisting.

---

## Verified Baseline Ground Truth (`2026-12-01` – `2026-12-07`)

| Product | Marketplace | Qty | Revenue | FIFO COGS | Expenses (Comm / Log / Ads) | Net Profit | Margin |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Product A** | Ozon | 2 | 3,000 ₽ | 1,800 ₽ (`1×800 + 1×1,000`) | 550 ₽ (`300 / 100 / 150`) | **650 ₽** | **21.7%** |
| **Product A** | Wildberries | 1 | 1,500 ₽ | 1,000 ₽ (`1×1,000`) | 300 ₽ (`150 / 50 / 100`) | **200 ₽** | **13.3%** |
| **Product B** | Ozon | 2 | 2,400 ₽ | 1,200 ₽ (`2×600`) | 440 ₽ (`240 / 120 / 80`) | **760 ₽** | **31.7%** |
| **TOTAL** | **All Channels** | **5** | **6,900 ₽** | **4,000 ₽** | **1,290 ₽** (`690 / 270 / 330`) | **1,610 ₽** | **23.3%** |

* **Remaining Stock (`as of 2026-12-07`):** Product A: `1 × 1,000 ₽` (`1,000 ₽`) + Product B: `3 × 600 ₽` (`1,800 ₽`) = **`2,800 ₽` (`4 units`)**.
* **Sub-Period Check (`2026-12-01` – `2026-12-05`):** Net Profit **`650 ₽` (`21.7%`)**, Capital in Stock *as of Dec 5* = **`5,000 ₽` (`7 units`)**.
* **Mock Marketplace Sync (`2026-12-08`):** Clicking **Sync Mock API** fetches mocked Ozon (`OZ-1001` → Product A, `1 × 1,550 ₽`, fees `250 ₽`) and Wildberries (`WB-90413` → Product B, `1 × 1,250 ₽`, fees `225 ₽`) events. Clicking a second time confirms SHA-256 idempotency (`0` inserted, `2` skipped). Clicking **Reset** restores the baseline atomically.

---

## Key Architectural Highlights

* **Integer Minor Units Only (`*_minor`):** All prices, unit costs, and marketplace fees are stored as integer kopecks (`1,500 ₽` = `150000`) to eliminate binary floating-point rounding drift.
* **Deterministic Chronological FIFO Replay (`computeFifoSchedule`):** Backdated receipts (`received_at`) automatically trigger a transactional per-SKU chronological replay (`received_at ASC, id ASC` vs. `sold_at ASC, id ASC`), enforcing `lot.received_at <= sale.sold_at` and rolling back invalid sales (`HTTP 422`).
* **Dual-Engine Persistence (`PostgreSQL 16` + `SQLite`):**
  * When `DATABASE_URL` is configured (e.g., **Vercel-Managed Neon Postgres**), the system connects via `pg` + `@vercel/functions` (`attachDatabasePool`) with `pg_advisory_xact_lock` cold-start initialization and `SELECT ... FOR UPDATE` SKU concurrency locks.
  * When `DATABASE_URL` is omitted, it boots zero-config on `better-sqlite3` (`/tmp/expim.db` on Vercel, `data/expim.db` locally, `:memory:` in CI tests) with `WAL` mode and serialized async `BEGIN IMMEDIATE` transactions.
* **Keyboard-First Executive UX:** Includes a **`⌘K` / `Ctrl+K` Command Palette** (`cmdk`), actionable `sonner` toasts (with 1-click period expansion if a new transaction falls outside current filters), and restrained `motion/react` transitions.

---

## Attached Authoritative SQL Report

The dashboard's core P&L aggregation executes **`src/sql/reports/product_marketplace_pnl.sql`** directly (accompanied by **`src/sql/reports/inventory_as_of.sql`** for point-in-time stock valuation).

**Why Isolated CTEs Matter:** Joining `sales` simultaneously to `fifo_allocations` (1:N) and `financial_transactions` (1:M) in a flat query creates a Cartesian fan-out that silently multiplies revenue and COGS totals—and drops unattributed channel advertising (`sale_id IS NULL`). Isolating `sales_agg`, `cogs_agg`, `returns_agg`, and `expenses_agg` into separate CTEs guarantees exact accounting reconciliation across both SQLite and PostgreSQL 16.

---

## Automated CI Verification (GitHub Actions)

Every push and pull request runs a 4-stage verification pipeline in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

1. **`quality`:** `next typegen && tsc --noEmit` + `eslint`
2. **`test-sqlite`:** Vitest running **11 tests** across pure FIFO math, SQLite `:memory:` CTE/rollback integration, and mocked Ozon/WB idempotency (`SAVEPOINT` fault isolation & retroactive fee deltas)
3. **`test-postgres`:** Vitest running the **exact same integration & SQL CTE suites** against a live **`postgres:16-alpine`** service container
4. **`build`:** Gated production `next build` verifying Vercel deployment bundle and `.sql` asset tracing

---

## Deploying to Vercel (GitHub + Vercel Native Stack)

1. **Import Repository:** In the Vercel Dashboard, click **Add New → Project** and select this GitHub repository.
2. **Instant Zero-Config Boot:** Deploy immediately with zero environment variables—the cockpit runs automatically on the ephemeral SQLite fallback (`/tmp/expim.db`) and auto-seeds the baseline dataset on first visit.
3. **Upgrade to Permanent Persistence (Recommended):** Inside your Vercel Project → **Storage → Marketplace → Neon Postgres (Vercel-Managed Integration)**, link a database to inject `DATABASE_URL` automatically and redeploy. Cold-start schema creation and baseline seeding run automatically under an advisory lock (`pg_advisory_xact_lock`).

*(For local inspection if desired: `npm install`, `npm run dev` on Node 22+.)*

---

## Scope Delivered, Prototype Limitations & Continuation Roadmap

*(Per Assignment Submission Format — Page 5)*

### What Was Delivered
* Full relational 10-table schema (`schema.sqlite.sql` & `schema.postgres.sql`) covering canonical SKUs, cross-marketplace mappings, receipts, FIFO cost layers, sales, FIFO allocations, returns, financial ledger, and raw webhook staging.
* Pure deterministic FIFO engine (`fifo-engine.ts`), transactional SKU replay, CTE SQL reporting engine, mocked Ozon/WB sync pipeline with SHA-256 deduplication and retroactive adjustment handling, and 11 automated tests verified on both SQLite and PostgreSQL 16.
* Interactive Executive Cockpit UI with period & channel filtering, clickable KPI audit popovers, Recharts Unit Economics visualization, Expense Leakage panel, 3-Tab Operations & Audit Ledger, live FIFO sale simulator, and `⌘K` Command Palette.

### Current Prototype Limitations
1. **Returns & Adjustments UI:** `returns` table and SQL CTE `returns_agg` are active in schema and reporting queries, while interactive UI entry drawers currently cover Receipts and Sales.
2. **Single-Tenant Open Access:** Authentication and RBAC roles (Owner vs. Accountant vs. Warehouse Manager) are omitted for frictionless executive demo evaluation.
3. **Mocked Marketplace Payloads:** Ozon and Wildberries adapters return deterministic mocked payloads rather than live OAuth/API-key HTTP polling.
4. **Open-Period Chronological Replay:** Backdated receipts replay across full SKU history without monthly accounting period locks.

### Sequenced Next Development Steps
1. **Phase A — Live Marketplace Workers & Reconciliation:** Wire live Ozon Seller API & Wildberries Supplier API credentials via encrypted Vercel env vars, scheduled Cron polling, and daily settlement report parity checks.
2. **Phase B — Returns UI, Accounting Period Locks & Provisional Stock:** Add Returns disposition drawer (`RESTOCK` vs `DEFECTIVE`), `period_locks` preventing retroactive mutations to closed months, and `PROVISIONAL_UNALLOCATED` pending-COGS handling.
3. **Phase C — Procurement Automation & AI Financial Agent:** Subscribe a procurement PO recommender to `LowStockDetected` domain events and expose read-only SQL CTE tools to an AI executive analyst chat drawer.
4. **Phase D — Multi-Warehouse FBO/FBS & Mutual Settlements:** Split inventory capital across own warehouse vs. Ozon/WB fulfillment centers and track accrual profit vs. bi-weekly marketplace cash payouts.

---

## Further Documentation
* [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Task 1 System & ER Mermaid Diagrams, technical justifications, and complete Task 3 Operational Deep-Dives (Integrations, 40s→<2s Performance, CI/CD Stability, AI Collaboration Log, Business Gaps).
* [`SPEC.md`](./SPEC.md) — Requirements, resolved accounting contradictions, API contracts, and Design Engineering tokens.
* [`AGENTS.md`](./AGENTS.md) — Non-negotiable engineering invariants and repository boundaries.