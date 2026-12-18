import type { MarketplaceCode, MoneyMinor } from './types';

export type DomainEvent =
  | {
      type: 'LotReceived';
      productId: number;
      lotId: number;
      quantity: number;
      unitCostMinor: MoneyMinor;
      receivedAt: string;
    }
  | {
      type: 'SaleAllocated';
      saleId: number;
      productId: number;
      marketplaceCode: MarketplaceCode;
      quantity: number;
      cogsMinor: MoneyMinor;
      soldAt: string;
    }
  | {
      type: 'LowStockDetected';
      productId: number;
      remainingUnits: number;
      threshold: number;
    }
  | {
      type: 'SyncCompleted';
      inserted: number;
      skippedIdempotent: number;
      quarantinedCount: number;
    };

export type DomainEventListener = (event: DomainEvent) => void;

/**
 * Lightweight in-process Domain Event Bus.
 * Allows future Procurement Automation, Alerting Bots, and AI Agent modules
 * to subscribe without touching core ledger services.
 */
class DomainEventBus {
  private readonly listeners = new Set<DomainEventListener>();

  subscribe(listener: DomainEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: DomainEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Downstream subscriber failures must never break core accounting commits
      }
    }
  }
}

export const domainEventBus = new DomainEventBus();