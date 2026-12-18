import type { IMarketplaceConnector, NormalizedMarketplaceEvent } from './interface';

export class MockOzonConnector implements IMarketplaceConnector {
  public readonly marketplaceCode = 'OZON' as const;

  async fetchUpdates(): Promise<{
    events: NormalizedMarketplaceEvent[];
    nextCursor: string;
  }> {
    const events: NormalizedMarketplaceEvent[] = [
      {
        externalEventId: 'OZ-POST-88412',
        externalSku: 'OZ-1001', // Maps to Product A via marketplace_listings
        occurredAt: '2026-12-08',
        eventType: 'SALE',
        quantity: 1,
        unitPriceMinor: 155000, // 1,550 ₽
        fees: {
          commissionMinor: 15500, // 155 ₽
          logisticsMinor: 5000,   // 50 ₽
          adsMinor: 4500,         // 45 ₽
        },
        rawPayload: {
          posting_number: 'OZ-POST-88412',
          offer_id: 'OZ-1001',
          status: 'delivered',
          date: '2026-12-08',
          quantity: 1,
          price_minor: 155000,
          services: { commission: 15500, logistics: 5000, ads: 4500 },
        },
      },
    ];

    return {
      events,
      nextCursor: '2026-12-08T23:59:59Z',
    };
  }
}