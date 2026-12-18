# ARCHITECTURE.md — System Design & Production Evolution (Tasks 1 & 3)

This document fulfills **Task No. 1 (Architecture and Data Structure)** and **Task No. 3 (System Evolution and Operations)** from the EXPIM Test Assignment.

---

## Task 1: Architecture & Data Structure

### 1.1 High-Level System Architecture

```mermaid
flowchart TB
    subgraph External["External Sales Channels"]
        OZ["Ozon Seller API<br/>(offer_id / posting / finance tx)"]
        WB["Wildberries API<br/>(nmID / orders / realization)"]
    end

    subgraph Ingestion["Connector & Normalization Boundary"]
        CONN["IMarketplaceConnector<br/>(MockOzon / MockWB -> Live HTTP)"]
        STAGE["Raw Event Staging<br/>(raw_marketplace_events + SHA-256)"]
        MAP["SKU Mapper<br/>(marketplace_listings -> canonical product_id)"]
    end

    subgraph Core["Core Financial & Inventory Monolith"]
        FIFO["Pure FIFO Engine<br/>(computeFifoSchedule)"]
        LEDGER["Transactional Ledger Service<br/>(SAVEPOINT + FOR UPDATE / WAL)"]
        DB[("Dual SQL Adapter<br/>Vercel Neon PostgreSQL 16 / SQLite")]
        BUS["DomainEventBus<br/>(LotReceived, SaleAllocated, LowStock)"]
    end

    subgraph Analytics["Analytics & Executive Cockpit"]
        SQL["Authoritative CTE SQL<br/>(product_marketplace_pnl.sql & inventory_as_of.sql)"]
        UI["Executive Cockpit UI<br/>(KPIs, Charts, 3-Tab FIFO Drill-Down, Cmd+K)"]
    end

    subgraph Plugins["Future Modules (Zero Core Rework)"]
        PROC["Procurement & PO Automation<br/>(Subscribes to LowStockDetected)"]
        OPS["Ops Alerts & Automation Bots<br/>(Negative Margin / Fee Spike Alerts)"]
        AI["AI Executive Analyst Agent<br/>(Read-Only CTE Tool Layer)"]
    end

    OZ & WB --> CONN --> STAGE --> MAP --> LEDGER
    LEDGER <--> FIFO
    LEDGER --> DB
    LEDGER --> BUS
    DB --> SQL --> UI
    BUS -.-> PROC & OPS
    SQL -.-> AI
```	
1.2 Relational Database Structure (ER Diagram)
```mermaid
erDiagram
    products ||--o{ marketplace_listings : "mapped via"
    marketplaces ||--o{ marketplace_listings : "lists on"
    receipts ||--|{ inventory_lots : "spawns FIFO batches"
    products ||--o{ inventory_lots : "stocked in"
    marketplaces ||--o{ sales : "sold on"
    products ||--o{ sales : "sold as"
    sales ||--|{ fifo_allocations : "consumes"
    inventory_lots ||--o{ fifo_allocations : "depleted by"
    sales ||--o{ returns : "reversed by"
    returns |o--o| inventory_lots : "optionally restocks"
    marketplaces ||--o{ financial_transactions : "charges/adjusts"
    products ||--o{ financial_transactions : "attributed to"
    sales |o--o{ financial_transactions : "optionally linked"
    marketplaces ||--o{ raw_marketplace_events : "ingests raw payloads"
```
1.3 How Entities Link & Key Technical Decisions
Canonical Catalog Decoupling (products ↔ marketplace_listings):
The same physical good carries distinct channel identifiers (OZ-1001 on Ozon, WB-90412 on Wildberries). marketplace_listings resolves (marketplace_id, external_sku) to a canonical products.id. All physical inventory lots and FIFO allocations attach strictly to canonical products.id, allowing shared stock to serve both channels simultaneously.
Lot-Level FIFO Traceability (receipts → inventory_lots → fifo_allocations ← sales):
Purchases at varying prices (800 ₽, 1,000 ₽) create immutable receipt headers (receipts) and individual cost layers (inventory_lots).
Every sale links to exact consumed layers via fifo_allocations (sale_id, lot_id, quantity_taken, unit_cost_minor).
Inserting a backdated receipt invokes recomputeProductFifoInTx(tx, productId) inside an atomic transaction (BEGIN IMMEDIATE on SQLite; SELECT ... FOR UPDATE SKU lock on PostgreSQL), replaying lots (received_at ASC, id ASC) against sales (sold_at ASC, id ASC) while enforcing lot.received_at <= sale.sold_at.
Financial Ledger & Retroactive Adjustments (financial_transactions + raw_marketplace_events):
Marketplace deductions (COMMISSION, LOGISTICS, ADS, RETURN_FEE, ADJUSTMENT) are persisted in minor integer units (BIGINT / INTEGER kopecks). sale_id is nullable (ON DELETE SET NULL) so both per-order commissions and SKU-level advertising campaigns aggregate cleanly without losing sunk costs.
raw_marketplace_events hashes each inbound payload (payload_sha256). Identical replays are skipped idempotently; changed payloads emit compensating ADJUSTMENT delta entries without destroying historical audit trails.
Zero-Rework Plugin Extensibility:
New Sales Channels: Implement IMarketplaceConnector (src/lib/connectors/interface.ts) and insert rows into marketplaces + marketplace_listings.
Automation & Procurement: Subscribe handlers to domainEventBus (LotReceived, SaleAllocated, LowStockDetected).
AI Assistants & Management Reporting: Query versioned CTE SQL endpoints/views directly without altering core operational tables.
Task 3: System Evolution and Operations
1. Integrations (Ozon & Wildberries at Production Scale)
Automatic Data Retrieval:
Run a hybrid Incremental Polling + Webhook architecture orchestrated by scheduled background workers (Vercel Cron + queued job workers): poll Ozon (/v3/posting/fbs/list, /v3/posting/fbo/list, /v3/finance/transaction/list) and Wildberries (/api/v1/supplier/orders, /api/v1/supplier/reportDetailByPeriod via rrdid cursor) using overlapping safety lookback windows (T - 48h and weekly T - 30d reconciliation sweeps) with per-API token-bucket rate limiters.
Handling Duplicate Operations:
Enforce two-tier idempotency: (a) edge payload deduplication via raw_marketplace_events (UNIQUE(marketplace_id, external_event_id, event_type) + payload_sha256), and (b) database-level composite unique constraints on sales (marketplace_id, external_sale_id) and financial_transactions (marketplace_id, external_event_id, category).
Handling Retroactive Marketplace Changes:
When an inbound event carries an existing external ID whose payload_sha256 differs from the stored snapshot:
Fee/Penalty Deltas: Compute the difference against existing financial_transactions and insert an append-only compensating ADJUSTMENT entry (preserving closed accounting history).
Quantity/Cancellation Deltas: Within open accounting periods, update the order state and re-run deterministic SKU FIFO replay (recomputeProductFifoInTx); across closed periods (period_locks), route cost variance to an explicit COGS variance account.
Controlling Data Completeness:
Execute a nightly Completeness Reconciliation Job comparing local ingested counts, gross sales, and net payouts against Ozon/WB Official Daily Realization / Settlement Summaries. Surface discrepancies (|delta| > 0), cursor gaps, or unmapped-SKU quarantine items (status = 'QUARANTINED') in an Ops Alert queue before morning executive review.
2. Performance (Diagnosing & Fixing a 40-Second Financial Report → < 2s)
Diagnostic Checklist (What to Check First):
Run EXPLAIN (ANALYZE, BUFFERS) on the slow report query to locate sequential scans, hash spills to disk, or inefficient join order.
Inspect for N+1 queries (fetching FIFO lots/fees inside a per-SKU JavaScript loop) or runtime FIFO recalculation on read (replaying entire history on GET).
Check for Cartesian join multiplication (sales × fifo_allocations × financial_transactions) forcing massive intermediate sort/dedup buffers.
Verify database lock contention (long analytical reads blocking write transactions or exhausting serverless pool connections).
Technical Solutions to Achieve < 2s Latency:
Write-Time Materialized FIFO (fifo_allocations): Keep FIFO replay strictly on mutation (POST), so analytical reads sum pre-allocated rows directly in O(1) join lookups.
Covering Composite Indexes & Isolated CTEs: Index (sold_at, marketplace_id, product_id) and (occurred_at, marketplace_id, product_id) with INCLUDE columns so CTE aggregations perform fast Index-Only Scans.
Pre-Aggregated Daily Rollup Table (daily_sku_marketplace_pnl): Maintain an incrementally updated rollup table (date, marketplace_id, product_id, revenue_minor, cogs_minor, fees_minor, net_profit_minor). A 12-month executive report scans ~365 × SKUs rows instead of millions of raw events (< 50ms).
Read Replica + Immutable Period Caching: Route analytical reads to a PostgreSQL read replica and cache closed historical months in Redis/CDN with instant invalidation only for open-month writes.
3. Stability (Testing, CI/CD, Safe Updates & Preventing Bad Numbers)
Organizing Change Testing:
Enforce a 3-layer test pyramid: (1) pure unit tests on computeFifoSchedule covering cross-batch splits, backdated inserts, and cascade shortages; (2) Dual-DB integration tests verifying transactional rollbacks, SQL CTEs, and SAVEPOINT sync isolation; (3) Golden Financial Snapshot Regression Tests asserting exact kopeck outputs on a canonical multi-channel dataset.
CI/CD Gates:
Require every PR to pass .github/workflows/ci.yml: next typegen && tsc --noEmit, eslint, Vitest suite on both SQLite :memory: and PostgreSQL 16, production next build, and dry-run DB migration checks before merge.
Zero-Downtime Updates & Rollback:
Use Expand-and-Contract DB migrations (add nullable columns/tables first, backfill, deploy app code, remove old structures only in a subsequent release—making application rollback instant without breaking DB compatibility).
Utilize Vercel Instant Production Rollbacks / Git-revert deployments paired with automated Neon Postgres point-in-time recovery (PITR) snapshots prior to schema migrations.
Preventing Incorrect Financial Indicators Post-Deploy:
Execute automated post-deploy Accounting Invariant Smoke Checks (SUM(lots.quantity_received) - SUM(fifo_allocations.quantity_taken) === SUM(lots.quantity_remaining) across all SKUs; kpis.netProfitMinor === SUM(salesLedger) - unattributedExpenses).
For major calculation refactors, run Shadow Verification comparing old vs. new report outputs against production data before exposing the updated metric to executives.
4. Working with AI
Tools & Orchestration: Structured engineering workflow combining an AI principal-architect agent with strict specification-first governance: INTENT.md → SPEC.md (contradiction resolution) → IMPLEMENTATION_PLAN → AGENTS.md → 5 incremental Git branches verified automatically in GitHub Actions CI.
Independent Technical Decisions:
Enforced integer minor units (*_minor kopecks) everywhere to eliminate floating-point drift.
Designed the Dual-Engine DbAdapter (Vercel Neon Postgres + zero-config SQLite fallback) so the live deployment works out-of-the-box yet scales to persistent cloud ACID storage.
Designed point-in-time shared-warehouse valuation (as of dateTo) reconciled with [dateFrom, dateTo] P&L flow filters.
Implemented SAVEPOINT-isolated marketplace ingestion and CI verification against live PostgreSQL 16.
Concrete AI/Toolchain Mistakes Caught & Corrected:
better-sqlite3 Positional Binding Mismatch: Initial $1 -> ?1 translation caused RangeError: Too many parameter values were provided because better-sqlite3 treats ?1 as named object keys; replaced with a SQL-comment-safe, literal-safe $N -> ? left-to-right expander.
PostgreSQL Dialect Edge Cases: Prevented node-postgres local-timezone DATE shifts (by using ISO TEXT dates), BIGINT/NUMERIC string coercion (setTypeParser to JS number), nullable $3 type inference errors (CAST($3 AS TEXT)), and ROUND(double precision, int) errors (CAST(... AS NUMERIC)).
Greedy FIFO Backdating Bug: Replaced initial one-shot lot depletion with deterministic chronological SKU replay enforcing lot.received_at <= sale.sold_at.
Next.js 16 / Vitest 5 / React 19 Friction: Resolved Vitest 5 @types/node@^22 ERESOLVE, added next typegen ahead of tsc in CI, included react-is for Recharts + React 19, and replaced useEffect mount state with useSyncExternalStore to satisfy eslint-config-next@16 (set-state-in-effect).
5. Independent Problem Setting (4 Unanticipated Business Risks & Proposals)
#	Unanticipated Risk / Gap	Proposed Solution	Practical Business Value
1	Provisional / Negative Stock Timing Lag	Introduce PROVISIONAL_UNALLOCATED sale state for marketplace webhooks that arrive hours before supplier invoices are booked, auto-reconciling via FIFO replay once the receipt enters.	Prevents dropping real Ozon/WB revenue or stalling sync queues during warehouse paperwork delays while alerting finance to missing receipts.
2	Accrual Profit vs. Mutual Settlement Cashflow	Add a settlement_payouts table tracking actual bi-weekly Ozon/WB bank transfers, holdbacks, storage charges, and cross-docking penalties against accrual sales.	Stops executives from mistaking accrual Net Profit (1,610 ₽) for immediately spendable cash, preventing liquidity crunches during inventory restocks.
3	Multi-Warehouse Split (FBO vs. FBS vs. In-Transit)	Extend inventory_lots with warehouse_type (OWN_FBS, OZON_FBO, WB_FBO, IN_TRANSIT) and stock-transfer events preserving original FIFO lot cost.	Separates immediately sellable marketplace stock from frozen goods-in-transit capital and prevents false reorder alerts.
4	Bundles / Kits & Packaging Materials (BOM)	Add product_bom_items (bundle_product_id, component_product_id, qty) exploding one marketplace bundle sale into component SKU FIFO lot deductions.	Accurately accounts for multi-packs, promo sets, and box/label costs instead of misstating gross margin on bundle SKUs.

## Step 2: Commit Documentation, Merge, Tag `v1.0.0` & Push (Windows CMD)

Run in **Windows Command Prompt (`cmd.exe`)** inside `C:\Users\Owner\expim`:

```cmd
git checkout -B docs/architecture-and-readme && git add .env.example README.md ARCHITECTURE.md && git commit -m "docs: add senior-level README, Mermaid architecture, and Task 3 operations blueprint" && git checkout main && git merge --no-ff docs/architecture-and-readme -m "merge: finalize project documentation and Task 1/3 deliverables" && git tag -a v1.0.0 -m "Release v1.0.0: EXPIM Management Analytics & FIFO Prototype" && git push origin main --tags
```
(Note: After pushing, open README.md on GitHub or replace <YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME> on line 3 with your actual repo slug so the CI badge renders live!)
