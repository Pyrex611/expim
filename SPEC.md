# SPEC.md — Requirements & Design Engineering Specification

**Project:** EXPIM Management Analytics & FIFO Inventory Cockpit  
**Version:** 2.1 (GitHub + Vercel Dual-Engine Ready)  
**Stack:** Next.js 16 (App Router) · TypeScript · Dual SQL (`Vercel Neon PostgreSQL` / `SQLite`) · Zod · Tailwind CSS v4 · Recharts · Motion · Sonner · cmdk · Vitest  
**Baseline Dataset Anchor:** December 2026 (`2026-12-01` – `2026-12-07`; active reference date `2026-12-17`)  

---

## 1. Executive Purpose
An auditable internal **Management Analytics & Unit Economics Cockpit** for an e-commerce business selling shared physical stock simultaneously across **Ozon** and **Wildberries (WB)**. Designed so an executive verifies net profit, top products, expense leaks, tied-up inventory capital, and lot-level FIFO audit proof in under 60 seconds.

---

## 2. Resolved Policy & Engineering Contradictions

1. **Immutable Audit Trail vs. Retroactive Updates & FIFO Replay:** Source fact tables (`receipts`, `inventory_lots`, `sales`, `returns`, `financial_transactions`) are authoritative facts; `fifo_allocations` is a **Deterministic Derived Allocation Ledger** recomputed chronologically (`received_at ASC, id ASC` vs `sold_at ASC, id ASC`) per SKU inside an atomic transaction whenever backdated receipts/sales arrive.
2. **Physical Stock Chronology (`received_at <= sold_at`) vs. Marketplace Webhook Latency:** Manual sales enforce strict `422 INSUFFICIENT_STOCK_ON_DATE`; external marketplace sync isolates per-event stock shortages inside SQL `SAVEPOINT` blocks and logs `QUARANTINED` without losing sibling events.
3. **Vercel Persistence vs. Zero-Config Prototype Boot:** `DbAdapter` runs **Vercel-Managed Neon PostgreSQL (`pg` + `@vercel/functions`)** whenever `DATABASE_URL` is configured, and gracefully falls back to **`better-sqlite3`** (`/tmp/expim.db` on Vercel, `data/expim.db` locally, `:memory:` in Vitest) with a transparent status indicator in the header.
4. **Period Flow Filters (`[dateFrom, dateTo]`) vs. Point-in-Time Stock (`as of dateTo`) & Shared Stock:** P&L KPIs filter strictly inside `[dateFrom, dateTo]` and selected channel; **Capital in Stock** and **Tab 2 Inventory Lots** evaluate shared warehouse inventory **as of `dateTo`** regardless of channel filter (`Shared Warehouse · As of [dateTo]`).
5. **Un-dated PDF Expenses vs. Unattributed Ads:** Seeded baseline expenses link 1:1 to seeded sales (`sale_id = 1, 2, 3`); `sale_id` remains nullable for SKU×Channel overhead (`Ads`), reconciled cleanly via independent SQL CTEs and a Tab 1 overhead reconciliation footer.
6. **Dataset Date Alignment:** Seed anchors to `2026-12-01`–`2026-12-07`; default UI period loads `2026-12-01`–`2026-12-31` (`Dec 2026`) so baseline numbers match immediately AND new `2026-12-17` entries appear automatically (plus `Dec 1–7 Baseline`, `Dec 1–5`, `Dec 6–7` preset pills and out-of-range toast CTA).

---

## 3. Ground-Truth Baseline (Acceptance Oracle)

| Product | Channel | Qty | Revenue | FIFO COGS | Expenses (Comm / Log / Ads) | Net Profit | Margin |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Product A | Ozon | 2 | 3,000 ₽ | 1,800 ₽ (`1×800 + 1×1,000`) | 550 ₽ (`300 / 100 / 150`) | **650 ₽** | **21.7%** |
| Product A | WB | 1 | 1,500 ₽ | 1,000 ₽ (`1×1,000`) | 300 ₽ (`150 / 50 / 100`) | **200 ₽** | **13.3%** |
| Product B | Ozon | 2 | 2,400 ₽ | 1,200 ₽ (`2×600`) | 440 ₽ (`240 / 120 / 80`) | **760 ₽** | **31.7%** |
| **TOTAL** | **All** | **5** | **6,900 ₽** | **4,000 ₽** | **1,290 ₽** (`690 / 270 / 330`) | **1,610 ₽** | **23.3%** |

* **Stock as of `2026-12-07`:** Product A `1 × 1,000 ₽` + Product B `3 × 600 ₽` = **`2,800 ₽` (`4 units`)**.
* **Sub-Period `2026-12-01`–`2026-12-05`:** Revenue `3,000 ₽`, COGS `1,800 ₽`, Expenses `550 ₽`, Net Profit `650 ₽` (`21.7%`), Stock as of `2026-12-05` = **`5,000 ₽` (`7 units`)**.
* **Mock Sync Fixture (`2026-12-08`):** `OZ-POST-88412` (`OZ-1001` → Product A, `1 × 1,550 ₽`, fees `155/50/45 = 250 ₽`) + `WB-ORD-55201` (`WB-90413` → Product B, `1 × 1,250 ₽`, fees `125/60/40 = 225 ₽`). Second click returns `{ inserted: 0, skippedIdempotent: 2 }`.

---

## 4. UI Design Engineering Tokens & Components
* **Palette:** Canvas `#F8FAFC`, Surface `#FFFFFF`, Subtle `#F1F5F9`, Hairline `#E2E8F0`, Ink `#0F172A` / `#475569` / `#64748B`.
* **Semantics:** Ozon `#2563EB`, WB `#9333EA`, Profit `#059669`, Warning `#D97706`, Critical `#DC2626`, COGS `#64748B`.
* **Typography:** `Inter` + `JetBrains Mono` (`tabular-nums` mandatory on all financial figures, quantities, dates, margins).
* **Layout:** Sticky Command Bar (`+ ⌘K` Command Palette) → 5 Clickable Audit KPI Cards → 2 Deterministic Insights Pills → 65/35 Analytics Grid (Stacked Unit Economics + Expense Leakage) → 3-Tab Operations Ledger (`Sales & Profit FIFO Drill-Down`, `Receipts & Inventory Lots`, `Expenses & Fees`) → Slide-Over Drawers (`+ Add Receipt`, `+ Add Sale` with live FIFO preview).

---

## 5. CI Acceptance Gates (GitHub Actions)
All verification runs automatically via `.github/workflows/ci.yml`:
1. `tsc --noEmit` & `eslint` (zero warnings/errors).
2. Vitest pure FIFO unit suite + SQLite `:memory:` integration & sync idempotency suite.
3. Vitest full SQL CTE & transaction concurrency suite against live **PostgreSQL 16**.
4. Production `next build` verifying Vercel deployment bundle & `.sql` asset tracing.