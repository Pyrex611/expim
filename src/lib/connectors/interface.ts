import type { MarketplaceCode, MoneyMinor } from '@/lib/domain/types';

export interface NormalizedMarketplaceEvent {
  externalEventId: string;
  externalSku: string;
  occurredAt: string; // YYYY-MM-DD
  eventType: 'SALE';
  quantity: number;
  unitPriceMinor: MoneyMinor;
  fees: {
    commissionMinor: MoneyMinor;
    logisticsMinor: MoneyMinor;
    adsMinor: MoneyMinor;
  };
  rawPayload: Record<string, unknown>;
}

export interface IMarketplaceConnector {
  readonly marketplaceCode: MarketplaceCode;
  fetchUpdates(sinceCursor?: string): Promise<{
    events: NormalizedMarketplaceEvent[];
    nextCursor: string;
  }>;
}