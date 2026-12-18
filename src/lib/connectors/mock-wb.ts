import type { IMarketplaceConnector, NormalizedMarketplaceEvent } from './interface';

export class MockWBConnector implements IMarketplaceConnector {
  public readonly marketplaceCode = 'WB' as const;

  async fetchUpdates(): Promise<{
    events: NormalizedMarketplaceEvent[];
    nextCursor: string;
  }> {
    const events: NormalizedMarketplaceEvent[] = [
      {
        externalEventId: 'WB-ORD-55201',
        externalSku: 'WB-90413', // Maps to Product B via marketplace_listings
        occurredAt: '2026-12-08',
        eventType: 'SALE',
        quantity: 1,
        unitPriceMinor: 125000, // 1,250 ₽
        fees: {
          commissionMinor: 12500, // 125 ₽
          logisticsMinor: 6000,   // 60 ₽
          adsMinor: 4000,         // 40 ₽
        },
        rawPayload: {
          srid: 'WB-ORD-55201',
          nmId: 'WB-90413',
          sale_dt: '2026-12-08',
          qty: 1,
          retail_price_minor: 125000,
          deductions: { commission: 12500, logistics: 6000, ads: 4000 },
        },
      },
    ];

    return {
      events,
      nextCursor: '2026-12-08T23:59:59Z',
    };
  }
}