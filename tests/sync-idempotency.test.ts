import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IMarketplaceConnector } from '@/lib/connectors/interface';
import type { DbAdapter } from '@/lib/db/adapter';
import { createTestDb } from '@/lib/db/client';
import { resetAndSeedDatabase } from '@/lib/db/seed';
import { getDashboardAnalytics } from '@/lib/services/analytics-service';
import { createSale } from '@/lib/services/ledger-service';
import { syncMarketplaceConnectors } from '@/lib/services/marketplace-sync-service';

describe('Marketplace Connector SKU Mapping, Idempotency & Savepoint Isolation', () => {
  let db: DbAdapter;

  beforeAll(async () => {
    db = await createTestDb();
  });

  beforeEach(async () => {
    await resetAndSeedDatabase(db);
  });

  afterAll(async () => {
    await db.close();
  });

  it('resolves external SKUs across Ozon/WB and deduplicates repeated sync calls', async () => {
    const firstSync = await syncMarketplaceConnectors(db);
    expect(firstSync).toEqual({
      processed: 2,
      inserted: 2,
      updated: 0,
      skippedIdempotent: 0,
      quarantined: [],
    });

    const afterFirst = await getDashboardAnalytics(db, {
      from: '2026-12-01',
      to: '2026-12-31',
      marketplace: 'ALL',
    });
    // Baseline 6,900 + Ozon 1,550 + WB 1,250 = 9,700 ₽
    expect(afterFirst.kpis.netRevenueMinor).toBe(970000);
    // Baseline profit 1,610 + Ozon (1550-1000-250=300) + WB (1250-600-225=425) = 2,335 ₽
    expect(afterFirst.kpis.netProfitMinor).toBe(233500);
    expect(afterFirst.kpis.unitsInStock).toBe(2); // 0 of A, 2 of B

    const secondSync = await syncMarketplaceConnectors(db);
    expect(secondSync).toEqual({
      processed: 2,
      inserted: 0,
      updated: 0,
      skippedIdempotent: 2,
      quarantined: [],
    });
  });

  it('quarantines stock-shortage events via SAVEPOINT without rolling back valid sibling events', async () => {
    // Exhaust the final 1 unit of Product A before sync
    await createSale(db, {
      soldAt: '2026-12-08',
      marketplaceCode: 'OZON',
      productId: 1,
      quantity: 1,
      unitPriceRub: 150000,
      commissionRub: 0,
      logisticsRub: 0,
      adsRub: 0,
    });

    const partialSync = await syncMarketplaceConnectors(db);
    expect(partialSync.inserted).toBe(1); // WB Product B succeeded
    expect(partialSync.quarantined).toHaveLength(1);
    expect(partialSync.quarantined[0]).toMatchObject({
      marketplaceCode: 'OZON',
      externalEventId: 'OZ-POST-88412',
    });

    const analytics = await getDashboardAnalytics(db, {
      from: '2026-12-01',
      to: '2026-12-31',
      marketplace: 'ALL',
    });
    // 3 seeded + 1 manual + 1 WB synced = 5 sales
    expect(analytics.salesLedger).toHaveLength(5);
  });

  it('records compensating ADJUSTMENT transaction when marketplace fees change retroactively', async () => {
    const initialConnector: IMarketplaceConnector = {
      marketplaceCode: 'OZON',
      async fetchUpdates() {
        return {
          nextCursor: 'c1',
          events: [
            {
              externalEventId: 'OZ-RETRO-1',
              externalSku: 'OZ-1001',
              occurredAt: '2026-12-08',
              eventType: 'SALE',
              quantity: 1,
              unitPriceMinor: 150000,
              fees: { commissionMinor: 15000, logisticsMinor: 5000, adsMinor: 0 },
              rawPayload: { version: 1, commission: 15000 },
            },
          ],
        };
      },
    };

    const updatedConnector: IMarketplaceConnector = {
      marketplaceCode: 'OZON',
      async fetchUpdates() {
        return {
          nextCursor: 'c2',
          events: [
            {
              externalEventId: 'OZ-RETRO-1',
              externalSku: 'OZ-1001',
              occurredAt: '2026-12-08',
              eventType: 'SALE',
              quantity: 1,
              unitPriceMinor: 150000,
              fees: { commissionMinor: 19000, logisticsMinor: 5000, adsMinor: 0 },
              rawPayload: { version: 2, commission: 19000 },
            },
          ],
        };
      },
    };

    const res1 = await syncMarketplaceConnectors(db, [initialConnector]);
    expect(res1.inserted).toBe(1);

    const res2 = await syncMarketplaceConnectors(db, [updatedConnector]);
    expect(res2.updated).toBe(1);

    const analytics = await getDashboardAnalytics(db, {
      from: '2026-12-01',
      to: '2026-12-31',
      marketplace: 'ALL',
    });
    const adjustmentRow = analytics.expensesLedger.find(
      (e) => e.category === 'ADJUSTMENT',
    );
    expect(adjustmentRow).toBeDefined();
    expect(adjustmentRow?.amountMinor).toBe(4000); // +40 ₽ delta
  });
});