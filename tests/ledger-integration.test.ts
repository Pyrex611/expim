import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DbAdapter } from '@/lib/db/adapter';
import { createTestDb } from '@/lib/db/client';
import { resetAndSeedDatabase } from '@/lib/db/seed';
import { InsufficientStockError } from '@/lib/domain/types';
import { getDashboardAnalytics } from '@/lib/services/analytics-service';
import { createReceipt, createSale } from '@/lib/services/ledger-service';

describe('Dual-DB Ledger & Authoritative SQL CTE Integration', () => {
  let db: DbAdapter | undefined;

  beforeAll(async () => {
    db = await createTestDb();
  });

  beforeEach(async () => {
    if (!db) throw new Error('Test database failed to initialize.');
    await resetAndSeedDatabase(db);
  });

  afterAll(async () => {
    if (db) {
      await db.close();
    }
  });

  it('computes exact ground-truth KPIs and product x marketplace PnL via SQL CTEs', async () => {
    const analytics = await getDashboardAnalytics(db!, {
      from: '2026-12-01',
      to: '2026-12-07',
      marketplace: 'ALL',
    });

    expect(analytics.kpis.grossRevenueMinor).toBe(690000);
    expect(analytics.kpis.fifoCogsMinor).toBe(400000);
    expect(analytics.kpis.totalExpensesMinor).toBe(129000);
    expect(analytics.kpis.netProfitMinor).toBe(161000);
    expect(analytics.kpis.marginPct).toBe(23.3);
    expect(analytics.kpis.capitalInStockMinor).toBe(280000);
    expect(analytics.kpis.unitsInStock).toBe(4);
    expect(analytics.kpis.unattributedExpensesMinor).toBe(0);

    const prodAOzon = analytics.productMarketplaceMatrix.find(
      (r) => r.productName === 'Product A' && r.marketplaceCode === 'OZON',
    );
    const prodAWb = analytics.productMarketplaceMatrix.find(
      (r) => r.productName === 'Product A' && r.marketplaceCode === 'WB',
    );
    const prodBOzon = analytics.productMarketplaceMatrix.find(
      (r) => r.productName === 'Product B' && r.marketplaceCode === 'OZON',
    );

    expect(prodAOzon).toMatchObject({
      netRevenueMinor: 300000,
      cogsMinor: 180000,
      totalExpensesMinor: 55000,
      netProfitMinor: 65000,
      marginPct: 21.7,
    });
    expect(prodAWb).toMatchObject({
      netRevenueMinor: 150000,
      cogsMinor: 100000,
      totalExpensesMinor: 30000,
      netProfitMinor: 20000,
      marginPct: 13.3,
    });
    expect(prodBOzon).toMatchObject({
      netRevenueMinor: 240000,
      cogsMinor: 120000,
      totalExpensesMinor: 44000,
      netProfitMinor: 76000,
      marginPct: 31.7,
    });
  });

  it('evaluates point-in-time inventory capital as of dateTo across sub-periods', async () => {
    const midWeek = await getDashboardAnalytics(db!, {
      from: '2026-12-01',
      to: '2026-12-05',
      marketplace: 'ALL',
    });

    expect(midWeek.kpis.netRevenueMinor).toBe(300000);
    expect(midWeek.kpis.fifoCogsMinor).toBe(180000);
    expect(midWeek.kpis.netProfitMinor).toBe(65000);
    // Stock as of Dec 5: 2x Product A @ 1,000 + 5x Product B @ 600 = 5,000 ₽ (7 units)
    expect(midWeek.kpis.unitsInStock).toBe(7);
    expect(midWeek.kpis.capitalInStockMinor).toBe(500000);

    const lateWeek = await getDashboardAnalytics(db!, {
      from: '2026-12-06',
      to: '2026-12-07',
      marketplace: 'ALL',
    });

    expect(lateWeek.kpis.netRevenueMinor).toBe(390000);
    expect(lateWeek.kpis.fifoCogsMinor).toBe(220000);
    expect(lateWeek.kpis.totalExpensesMinor).toBe(74000);
    expect(lateWeek.kpis.netProfitMinor).toBe(96000);
    // Stock as of Dec 7 remains 2,800 ₽ (4 units) — never negative!
    expect(lateWeek.kpis.unitsInStock).toBe(4);
    expect(lateWeek.kpis.capitalInStockMinor).toBe(280000);
  });

  it('rolls back failed sale atomically and handles backdated receipts + unattributed ads cleanly', async () => {
    // 1. Add unattributed channel ad expense (sale_id = NULL) -> must not cause Cartesian inflation
    await db!.execute(
      `INSERT INTO financial_transactions (
         marketplace_id, product_id, sale_id, occurred_at, category, amount_minor, note
       ) VALUES (1, 1, NULL, '2026-12-05', 'ADS', 10000, 'Promo campaign')`,
    );

    // 2. Attempt invalid sale (Product A only has 1 unit left, try selling 2)
    await expect(
      createSale(db!, {
        soldAt: '2026-12-08',
        marketplaceCode: 'OZON',
        productId: 1,
        quantity: 2,
        unitPriceRub: 160000,
        commissionRub: 16000,
        logisticsRub: 0,
        adsRub: 0,
      }),
    ).rejects.toThrow(InsufficientStockError);

    // Confirm failed sale left zero orphan sales or commissions
    const afterFailed = await getDashboardAnalytics(db!, {
      from: '2026-12-01',
      to: '2026-12-31',
      marketplace: 'ALL',
    });
    expect(afterFailed.salesLedger).toHaveLength(3);
    expect(afterFailed.kpis.totalExpensesMinor).toBe(139000);
    expect(afterFailed.kpis.unattributedExpensesMinor).toBe(10000);
    expect(afterFailed.kpis.netProfitMinor).toBe(151000);

    // 3. Add backdated receipt on Dec 2 (1 x 700 ₽) -> replays Product A FIFO cleanly
    await createReceipt(db!, {
      receivedAt: '2026-12-02',
      productId: 1,
      quantity: 1,
      unitCostRub: 70000,
      supplierName: 'Express Restock',
    });

    const afterBackdate = await getDashboardAnalytics(db!, {
      from: '2026-12-01',
      to: '2026-12-31',
      marketplace: 'ALL',
    });
    expect(afterBackdate.kpis.fifoCogsMinor).toBe(370000);
    expect(afterBackdate.kpis.unitsInStock).toBe(5);
    expect(afterBackdate.kpis.capitalInStockMinor).toBe(380000);
  });
});