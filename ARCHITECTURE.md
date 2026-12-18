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
The same physical good carries distinct channel identifiers (OZ-1001 on Ozon, WB-90412 on Wildberries). marketplace_listings resolves (marketplace_id, external_sku) to canonical products.id. All physical inventory lots and FIFO allocations attach strictly to products.id, enabling shared stock across channels.
Lot-Level FIFO Traceability (receipts → inventory_lots → fifo_allocations ← sales):
Purchases at varying prices (800 ₽, 1,000 ₽) create receipt headers (receipts) and individual cost layers (inventory_lots).
Every sale links to exact consumed layers via fifo_allocations (sale_id, lot_id, quantity_taken, unit_cost_minor).
Inserting a backdated receipt invokes recomputeProductFifoInTx(tx, productId) inside an atomic transaction (BEGIN IMMEDIATE on SQLite; SELECT ... FOR UPDATE SKU lock on PostgreSQL), replaying lots (received_at ASC, id ASC) against sales (sold_at ASC, id ASC) while enforcing lot.received_at <= sale.sold_at.
Financial Ledger & Retroactive Adjustments (financial_transactions + raw_marketplace_events):
Marketplace deductions (COMMISSION, LOGISTICS, ADS, RETURN_FEE, ADJUSTMENT) are stored as integer minor units (BIGINT / INTEGER kopecks). sale_id is nullable (ON DELETE SET NULL) so per-order commissions and SKU-level advertising campaigns aggregate accurately without losing sunk costs.
raw_marketplace_events hashes each inbound payload (payload_sha256). Identical replays are skipped idempotently; changed payloads emit compensating ADJUSTMENT delta entries without rewriting audit history.
Zero-Rework Plugin Extensibility:
New Channels: Implement IMarketplaceConnector (src/lib/connectors/interface.ts) and insert rows into marketplaces + marketplace_listings.
Automation & Procurement: Subscribe handlers to domainEventBus (LotReceived, SaleAllocated, LowStockDetected).
AI Assistants & Management Reporting: Query versioned CTE SQL endpoints/views directly without altering core operational tables.
Task 3: System Evolution, Live Cutover & Operations
0. Prototype-to-Live Database Migration Plan
Because the repository abstracts all persistence behind DbAdapter (src/lib/db/adapter.ts) and tests identical queries continuously against PostgreSQL 16 in GitHub Actions:
Provisioning: Attach Vercel-Managed Neon Postgres inside the Vercel Dashboard (injects DATABASE_URL).
Zero-Downtime Schema Cutover: On first boot, PostgresAdapter acquires pg_advisory_xact_lock(789456123) and applies src/lib/db/schema.postgres.sql cleanly; historical seed/spreadsheet imports load via transactional bulk endpoints.
Validation Gate: Run GET /api/health (isPersistent: true, storageMode: "Vercel Postgres (Persistent)") and verify SUM(inventory_lots.quantity_received) - SUM(fifo_allocations.quantity_taken) === SUM(inventory_lots.quantity_remaining).
1. Integrations (Ozon & Wildberries at Production Scale)
Automatic Data Retrieval: Hybrid Incremental Polling + Webhook workers orchestrated via scheduled Cron jobs + queued retry workers: Ozon (/v3/posting/fbs/list, /v3/posting/fbo/list, /v3/finance/transaction/list) and Wildberries (/api/v1/supplier/orders, /api/v1/supplier/reportDetailByPeriod via rrdid cursor) using overlapping safety lookback windows (T - 48h and weekly T - 30d reconciliation).
Handling Duplicate Operations: Two-tier idempotency: (a) SHA-256 payload deduplication in raw_marketplace_events, and (b) composite UNIQUE keys on sales (marketplace_id, external_sale_id) and financial_transactions (marketplace_id, external_event_id, category).
Handling Retroactive Marketplace Changes: Comparing payload_sha256 detects revised commissions/logistics (ADJUSTMENT delta entry) or order quantity/cancellation adjustments (replaying open periods via recomputeProductFifoInTx, or posting variance entries across closed period_locks).
Controlling Data Completeness: Nightly Reconciliation Job comparing local ingested counts, gross revenue, and net payout sums against Ozon/WB Daily Realization & Settlement Statements, flagging gaps or QUARANTINED unmapped SKUs immediately.
2. Performance (Diagnosing & Fixing a 40-Second Financial Report → < 2s)
Diagnostic Checklist: Run EXPLAIN (ANALYZE, BUFFERS) to identify sequential table scans, disk hash spills, N+1 ORM loops per SKU, Cartesian join multiplication (sales × allocations × transactions), or runtime full-history FIFO recalculation on read.
Technical Solutions:
Write-Time Materialized FIFO (fifo_allocations): Keep FIFO allocation strictly on write so analytical reads perform 
O
(
1
)
O(1)
 indexed sums.
Covering Composite Indexes & Isolated CTEs: Index (sold_at, marketplace_id, product_id) and (occurred_at, marketplace_id, product_id) with INCLUDE columns.
Incremental Daily Rollup Table (daily_sku_marketplace_pnl): Maintain daily pre-aggregated SKU×Channel totals updated on write/ingestion, reducing 12-month queries from millions of ledger rows to ~365 × SKUs rows (< 50ms).
Read Replicas & Closed-Period Caching: Offload heavy analytical queries to a PostgreSQL read replica and cache immutable closed months in Redis/CDN.
3. Stability (Testing, CI/CD, Safe Updates & Preventing Bad Numbers)
Testing Strategy: 3-tier automated suite — Pure FIFO unit tests (fifo-engine.test.ts), Dual-DB integration & SQL CTE tests (ledger-integration.test.ts, sync-idempotency.test.ts), and Golden Financial Snapshot regression tests.
CI/CD Gates: PR merge blocked unless quality (next typegen && tsc --noEmit + eslint), test-sqlite, test-postgres (PostgreSQL 16 service), and build (next build) all pass green.
Safe Rollout & Recovery: Expand-and-Contract non-breaking schema migrations, Vercel Instant Rollback / Git-revert deploys, and pre-migration Neon Postgres PITR snapshots.
Preventing Wrong Financial Indicators: Post-deploy invariant smoke assertions (received - allocated === remaining and Tab 1 Total === Hero Net Profit) plus shadow-run parity comparison before exposing altered metric definitions.
4. Working with AI
Workflow & Decisions: Spec-driven architecture (INTENT.md → SPEC.md → IMPLEMENTATION_PLAN → AGENTS.md → incremental CI-gated Git branches). Independently designed minor-unit kopeck math, Dual-Engine DbAdapter, SAVEPOINT fault isolation, shared-warehouse point-in-time valuation (as of dateTo), and live PostgreSQL 16 CI verification.
Real Defects Caught & Fixed: Fixed better-sqlite3 ?1, ?2 parameter mismatch (RangeError) with a comment-safe $N -> ? expander; resolved PostgreSQL DATE timezone coercion and ROUND(float8, 1) type mismatch; replaced greedy FIFO depletion with chronological SKU replay; caught Next.js 16 LayoutProps typegen CI requirement, Vitest 5 @types/node@^22 peer resolution, Recharts + React 19 react-is peer dependency, eslint-config-next@16 useSyncExternalStore hydration guard, and mobile serif font cascade / ₽ Cyrillic subsetting.
5. Independent Problem Setting (4 Unanticipated Business Risks & Proposals)
#	Unanticipated Risk / Gap	Proposed Solution	Practical Business Value
1	Provisional / Negative Stock Timing Lag	Add PROVISIONAL_UNALLOCATED sale state for marketplace orders arriving before invoice entry, auto-reconciling via FIFO replay once receipt arrives.	Prevents dropping real Ozon/WB revenue during warehouse paperwork lag while alerting finance to missing receipts.
2	Accrual Profit vs. Mutual Settlement Cashflow	Add settlement_payouts ledger reconciling bi-weekly Ozon/WB bank transfers, storage fees, and penalty holdbacks against accrual P&L.	Prevents executives from confusing accrual Net Profit (1,610 ₽) with spendable cash in the bank.
3	Multi-Warehouse Split (FBO vs. FBS vs. In-Transit)	Track warehouse_type (OWN_FBS, OZON_FBO, WB_FBO, IN_TRANSIT) on inventory_lots and inter-warehouse transfers preserving original FIFO cost.	Separates immediately sellable marketplace stock from transit capital and eliminates false stockout alerts.
4	Bundles / Kits & Packaging BOM	Add product_bom_items mapping bundle SKUs to component physical SKUs and box/label materials.	Correctly deducts multiple component FIFO cost layers per bundle order instead of distorting unit margin.
