export type MoneyMinor = number; // Integer kopecks (100 minor = 1.00 RUB)
export type MarketplaceCode = 'OZON' | 'WB';
export type MarketplaceFilter = 'ALL' | MarketplaceCode;
export type ExpenseCategory = 'COMMISSION' | 'LOGISTICS' | 'ADS' | 'RETURN_FEE' | 'ADJUSTMENT';

export interface FifoLotInput {
  id: number;
  productId: number;
  receivedAt: string; // YYYY-MM-DD
  quantityReceived: number;
  unitCostMinor: MoneyMinor;
}

export interface FifoSaleInput {
  id: number;
  productId: number;
  soldAt: string; // YYYY-MM-DD
  quantity: number;
}

export interface FifoAllocationRecord {
  saleId: number;
  lotId: number;
  quantityTaken: number;
  unitCostMinor: MoneyMinor;
  lotReceivedAt: string;
}

export interface FifoScheduleResult {
  allocations: FifoAllocationRecord[];
  remainingByLotId: Record<number, number>;
  cogsBySaleId: Record<number, MoneyMinor>;
}

export class InsufficientStockError extends Error {
  public readonly code = 'INSUFFICIENT_STOCK_ON_DATE';

  constructor(
    public readonly productId: number,
    public readonly soldAt: string,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(
      `Insufficient stock for product #${productId} on ${soldAt}: requested ${requested}, available ${available}.`,
    );
    this.name = 'InsufficientStockError';
  }
}

export interface SaleFifoPreviewDTO {
  feasible: boolean;
  productId: number;
  soldAt: string;
  requestedQuantity: number;
  availableQuantityOnDate: number;
  estimatedCogsMinor: MoneyMinor;
  allocations: Array<{
    lotId: number;
    lotReceivedAt: string;
    quantityTaken: number;
    unitCostMinor: MoneyMinor;
    subtotalMinor: MoneyMinor;
  }>;
  errorMessage?: string;
}

export interface ProductMarketplaceMetric {
  marketplaceCode: MarketplaceCode;
  marketplaceName: string;
  productId: number;
  internalSku: string;
  productName: string;
  unitsSold: number;
  unitsReturned: number;
  netRevenueMinor: MoneyMinor;
  cogsMinor: MoneyMinor;
  commissionMinor: MoneyMinor;
  logisticsMinor: MoneyMinor;
  adsMinor: MoneyMinor;
  otherFeesMinor: MoneyMinor;
  totalExpensesMinor: MoneyMinor;
  netProfitMinor: MoneyMinor;
  marginPct: number | null;
}

export interface SaleLedgerRow {
  saleId: number;
  soldAt: string;
  marketplaceCode: MarketplaceCode;
  productId: number;
  internalSku: string;
  productName: string;
  externalSaleId: string | null;
  quantity: number;
  unitPriceMinor: MoneyMinor;
  revenueMinor: MoneyMinor;
  cogsMinor: MoneyMinor;
  directExpensesMinor: MoneyMinor;
  directExpenseDetails: {
    commissionMinor: MoneyMinor;
    logisticsMinor: MoneyMinor;
    adsMinor: MoneyMinor;
    otherMinor: MoneyMinor;
  };
  netProfitMinor: MoneyMinor;
  marginPct: number | null;
  fifoAllocations: Array<{
    lotId: number;
    lotReceivedAt: string;
    quantityTaken: number;
    unitCostMinor: MoneyMinor;
    subtotalMinor: MoneyMinor;
  }>;
}

export interface InventoryLotAsOfRow {
  lotId: number;
  receiptId: number | null;
  documentNumber: string | null;
  supplierName: string;
  productId: number;
  internalSku: string;
  productName: string;
  receivedAt: string;
  inSelectedPeriod: boolean;
  quantityReceived: number;
  quantityAllocatedAsOf: number;
  quantityRemainingAsOf: number;
  unitCostMinor: MoneyMinor;
  remainingValueMinor: MoneyMinor;
  consumedBySales: Array<{
    saleId: number;
    soldAt: string;
    marketplaceCode: MarketplaceCode;
    quantityTaken: number;
  }>;
}

export interface ExpenseLedgerRow {
  transactionId: number;
  occurredAt: string;
  marketplaceCode: MarketplaceCode;
  productId: number;
  productName: string;
  saleId: number | null;
  category: ExpenseCategory;
  amountMinor: MoneyMinor;
  externalEventId: string | null;
  note: string | null;
}

export interface ExecutiveInsight {
  id: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  title: string;
  description: string;
  relatedProductId?: number;
}

export interface AnalyticsDashboardDTO {
  meta: {
    dateFrom: string;
    dateTo: string;
    marketplace: MarketplaceFilter;
    stockAsOfDate: string;
    storageMode: string;
    isPersistent: boolean;
    availableDateBounds: {
      minDate: string;
      maxDate: string;
    };
    generatedAt: string;
  };
  kpis: {
    netProfitMinor: MoneyMinor;
    marginPct: number | null;
    grossRevenueMinor: MoneyMinor;
    netRevenueMinor: MoneyMinor;
    unitsSold: number;
    fifoCogsMinor: MoneyMinor;
    totalExpensesMinor: MoneyMinor;
    unattributedExpensesMinor: MoneyMinor;
    expenseRatioPct: number | null;
    expenseBreakdownMinor: {
      commission: MoneyMinor;
      logistics: MoneyMinor;
      ads: MoneyMinor;
      other: MoneyMinor;
    };
    capitalInStockMinor: MoneyMinor;
    unitsInStock: number;
    stockByProduct: Array<{
      productId: number;
      productName: string;
      unitsRemaining: number;
      capitalMinor: MoneyMinor;
    }>;
  };
  insights: ExecutiveInsight[];
  productMarketplaceMatrix: ProductMarketplaceMetric[];
  salesLedger: SaleLedgerRow[];
  inventoryLotsAsOf: InventoryLotAsOfRow[];
  expensesLedger: ExpenseLedgerRow[];
  catalog: {
    products: Array<{
      id: number;
      internalSku: string;
      name: string;
      mappings: Array<{
        marketplaceCode: MarketplaceCode;
        externalSku: string;
      }>;
    }>;
  };
}

export interface MockSyncResultDTO {
  processed: number;
  inserted: number;
  updated: number;
  skippedIdempotent: number;
  quarantined: Array<{
    marketplaceCode: MarketplaceCode;
    externalEventId: string;
    reason: string;
  }>;
}