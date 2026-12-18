import type { DbAdapter } from '@/lib/db/adapter';
import { loadSqlFile } from '@/lib/db/sql-loader';
import { safeMarginPct } from '@/lib/domain/money';
import type {
  AnalyticsDashboardDTO,
  ExecutiveInsight,
  ExpenseCategory,
  ExpenseLedgerRow,
  InventoryLotAsOfRow,
  MarketplaceCode,
  MarketplaceFilter,
  ProductMarketplaceMetric,
  SaleLedgerRow,
} from '@/lib/domain/types';

interface SqlPnlRow {
  marketplace_code: MarketplaceCode;
  marketplace_name: string;
  product_id: number;
  internal_sku: string;
  product_name: string;
  units_sold: number;
  units_returned: number;
  net_revenue_minor: number;
  cogs_minor: number;
  commission_minor: number;
  logistics_minor: number;
  ads_minor: number;
  other_fees_minor: number;
  total_expenses_minor: number;
  net_profit_minor: number;
  margin_pct: number | null;
}

interface SqlInventoryAsOfRow {
  lot_id: number;
  receipt_id: number | null;
  document_number: string | null;
  supplier_name: string;
  product_id: number;
  internal_sku: string;
  product_name: string;
  received_at: string;
  quantity_received: number;
  quantity_allocated_as_of: number;
  quantity_remaining_as_of: number;
  unit_cost_minor: number;
  remaining_value_minor: number;
}

export async function getDashboardAnalytics(
  db: DbAdapter,
  filters: {
    from: string;
    to: string;
    marketplace: MarketplaceFilter;
  },
): Promise<AnalyticsDashboardDTO> {
  const pnlSql = loadSqlFile('src/sql/reports/product_marketplace_pnl.sql');
  const inventorySql = loadSqlFile('src/sql/reports/inventory_as_of.sql');

  const marketplaceParam =
    filters.marketplace === 'ALL' ? null : filters.marketplace;

  // 1. Authoritative CTE SQL Matrix
  const matrixRows = await db.query<SqlPnlRow>(pnlSql, [
    filters.from,
    filters.to,
    marketplaceParam,
  ]);

  const productMarketplaceMatrix: ProductMarketplaceMetric[] = matrixRows.map(
    (r) => ({
      marketplaceCode: r.marketplace_code,
      marketplaceName: r.marketplace_name,
      productId: Number(r.product_id),
      internalSku: r.internal_sku,
      productName: r.product_name,
      unitsSold: Number(r.units_sold),
      unitsReturned: Number(r.units_returned),
      netRevenueMinor: Number(r.net_revenue_minor),
      cogsMinor: Number(r.cogs_minor),
      commissionMinor: Number(r.commission_minor),
      logisticsMinor: Number(r.logistics_minor),
      adsMinor: Number(r.ads_minor),
      otherFeesMinor: Number(r.other_fees_minor),
      totalExpensesMinor: Number(r.total_expenses_minor),
      netProfitMinor: Number(r.net_profit_minor),
      marginPct: r.margin_pct !== null ? Number(r.margin_pct) : null,
    }),
  );

  // 2. Sales Ledger & Direct Allocations / Fees inside [from, to]
  const rawSales = await db.query<{
    sale_id: number;
    sold_at: string;
    marketplace_code: MarketplaceCode;
    product_id: number;
    internal_sku: string;
    product_name: string;
    external_sale_id: string | null;
    quantity: number;
    unit_price_minor: number;
  }>(
    `SELECT
       s.id AS sale_id,
       s.sold_at,
       m.code AS marketplace_code,
       p.id AS product_id,
       p.internal_sku,
       p.name AS product_name,
       s.external_sale_id,
       s.quantity,
       s.unit_price_minor
     FROM sales s
     INNER JOIN marketplaces m ON m.id = s.marketplace_id
     INNER JOIN products p ON p.id = s.product_id
     WHERE s.sold_at BETWEEN $1 AND $2
       AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
     ORDER BY s.sold_at DESC, s.id DESC`,
    [filters.from, filters.to, marketplaceParam],
  );

  const rawAllocations = await db.query<{
    sale_id: number;
    lot_id: number;
    lot_received_at: string;
    quantity_taken: number;
    unit_cost_minor: number;
  }>(
    `SELECT
       fa.sale_id,
       fa.lot_id,
       l.received_at AS lot_received_at,
       fa.quantity_taken,
       fa.unit_cost_minor
     FROM fifo_allocations fa
     INNER JOIN sales s ON s.id = fa.sale_id
     INNER JOIN marketplaces m ON m.id = s.marketplace_id
     INNER JOIN inventory_lots l ON l.id = fa.lot_id
     WHERE s.sold_at BETWEEN $1 AND $2
       AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
     ORDER BY l.received_at ASC, l.id ASC`,
    [filters.from, filters.to, marketplaceParam],
  );

  const rawExpenses = await db.query<{
    transaction_id: number;
    occurred_at: string;
    marketplace_code: MarketplaceCode;
    product_id: number;
    product_name: string;
    sale_id: number | null;
    category: ExpenseCategory;
    amount_minor: number;
    external_event_id: string | null;
    note: string | null;
  }>(
    `SELECT
       ft.id AS transaction_id,
       ft.occurred_at,
       m.code AS marketplace_code,
       p.id AS product_id,
       p.name AS product_name,
       ft.sale_id,
       ft.category,
       ft.amount_minor,
       ft.external_event_id,
       ft.note
     FROM financial_transactions ft
     INNER JOIN marketplaces m ON m.id = ft.marketplace_id
     INNER JOIN products p ON p.id = ft.product_id
     WHERE ft.occurred_at BETWEEN $1 AND $2
       AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
     ORDER BY ft.occurred_at DESC, ft.id DESC`,
    [filters.from, filters.to, marketplaceParam],
  );

  const allocsBySale = new Map<number, SaleLedgerRow['fifoAllocations']>();
  for (const a of rawAllocations) {
    const saleId = Number(a.sale_id);
    const qty = Number(a.quantity_taken);
    const cost = Number(a.unit_cost_minor);
    const list = allocsBySale.get(saleId) ?? [];
    list.push({
      lotId: Number(a.lot_id),
      lotReceivedAt: a.lot_received_at,
      quantityTaken: qty,
      unitCostMinor: cost,
      subtotalMinor: qty * cost,
    });
    allocsBySale.set(saleId, list);
  }

  const directFeesBySale = new Map<
    number,
    SaleLedgerRow['directExpenseDetails']
  >();
  for (const e of rawExpenses) {
    if (e.sale_id === null) continue;
    const saleId = Number(e.sale_id);
    const current = directFeesBySale.get(saleId) ?? {
      commissionMinor: 0,
      logisticsMinor: 0,
      adsMinor: 0,
      otherMinor: 0,
    };
    const amt = Number(e.amount_minor);
    if (e.category === 'COMMISSION') current.commissionMinor += amt;
    else if (e.category === 'LOGISTICS') current.logisticsMinor += amt;
    else if (e.category === 'ADS') current.adsMinor += amt;
    else current.otherMinor += amt;
    directFeesBySale.set(saleId, current);
  }

  let attributedDirectExpensesSum = 0;
  let grossRevenueMinor = 0;

  const salesLedger: SaleLedgerRow[] = rawSales.map((s) => {
    const saleId = Number(s.sale_id);
    const qty = Number(s.quantity);
    const unitPriceMinor = Number(s.unit_price_minor);
    const revenueMinor = qty * unitPriceMinor;
    grossRevenueMinor += revenueMinor;

    const fifoAllocations = allocsBySale.get(saleId) ?? [];
    const cogsMinor = fifoAllocations.reduce(
      (sum, item) => sum + item.subtotalMinor,
      0,
    );

    const directExpenseDetails = directFeesBySale.get(saleId) ?? {
      commissionMinor: 0,
      logisticsMinor: 0,
      adsMinor: 0,
      otherMinor: 0,
    };
    const directExpensesMinor =
      directExpenseDetails.commissionMinor +
      directExpenseDetails.logisticsMinor +
      directExpenseDetails.adsMinor +
      directExpenseDetails.otherMinor;
    attributedDirectExpensesSum += directExpensesMinor;

    const netProfitMinor = revenueMinor - cogsMinor - directExpensesMinor;

    return {
      saleId,
      soldAt: s.sold_at,
      marketplaceCode: s.marketplace_code,
      productId: Number(s.product_id),
      internalSku: s.internal_sku,
      productName: s.product_name,
      externalSaleId: s.external_sale_id,
      quantity: qty,
      unitPriceMinor,
      revenueMinor,
      cogsMinor,
      directExpensesMinor,
      directExpenseDetails,
      netProfitMinor,
      marginPct: safeMarginPct(netProfitMinor, revenueMinor),
      fifoAllocations,
    };
  });

  const expensesLedger: ExpenseLedgerRow[] = rawExpenses.map((e) => ({
    transactionId: Number(e.transaction_id),
    occurredAt: e.occurred_at,
    marketplaceCode: e.marketplace_code,
    productId: Number(e.product_id),
    productName: e.product_name,
    saleId: e.sale_id !== null ? Number(e.sale_id) : null,
    category: e.category,
    amountMinor: Number(e.amount_minor),
    externalEventId: e.external_event_id,
    note: e.note,
  }));

  // 3. Point-in-Time Inventory Valuation As Of `filters.to`
  const rawLots = await db.query<SqlInventoryAsOfRow>(inventorySql, [filters.to]);
  const lotConsumptionRows = await db.query<{
    lot_id: number;
    sale_id: number;
    sold_at: string;
    marketplace_code: MarketplaceCode;
    quantity_taken: number;
  }>(
    `SELECT
       fa.lot_id,
       fa.sale_id,
       s.sold_at,
       m.code AS marketplace_code,
       fa.quantity_taken
     FROM fifo_allocations fa
     INNER JOIN sales s ON s.id = fa.sale_id
     INNER JOIN marketplaces m ON m.id = s.marketplace_id
     WHERE s.sold_at <= $1
     ORDER BY s.sold_at ASC, s.id ASC`,
    [filters.to],
  );

  const consumedByLot = new Map<number, InventoryLotAsOfRow['consumedBySales']>();
  for (const row of lotConsumptionRows) {
    const lotId = Number(row.lot_id);
    const list = consumedByLot.get(lotId) ?? [];
    list.push({
      saleId: Number(row.sale_id),
      soldAt: row.sold_at,
      marketplaceCode: row.marketplace_code,
      quantityTaken: Number(row.quantity_taken),
    });
    consumedByLot.set(lotId, list);
  }

  const stockByProductMap = new Map<
    number,
    { productId: number; productName: string; unitsRemaining: number; capitalMinor: number }
  >();

  let capitalInStockMinor = 0;
  let unitsInStock = 0;

  const inventoryLotsAsOf: InventoryLotAsOfRow[] = rawLots.map((l) => {
    const lotId = Number(l.lot_id);
    const productId = Number(l.product_id);
    const qtyRemaining = Number(l.quantity_remaining_as_of);
    const remValue = Number(l.remaining_value_minor);

    capitalInStockMinor += remValue;
    unitsInStock += qtyRemaining;

    const existingSkuStock = stockByProductMap.get(productId) ?? {
      productId,
      productName: l.product_name,
      unitsRemaining: 0,
      capitalMinor: 0,
    };
    existingSkuStock.unitsRemaining += qtyRemaining;
    existingSkuStock.capitalMinor += remValue;
    stockByProductMap.set(productId, existingSkuStock);

    return {
      lotId,
      receiptId: l.receipt_id !== null ? Number(l.receipt_id) : null,
      documentNumber: l.document_number,
      supplierName: l.supplier_name,
      productId,
      internalSku: l.internal_sku,
      productName: l.product_name,
      receivedAt: l.received_at,
      inSelectedPeriod: l.received_at >= filters.from && l.received_at <= filters.to,
      quantityReceived: Number(l.quantity_received),
      quantityAllocatedAsOf: Number(l.quantity_allocated_as_of),
      quantityRemainingAsOf: qtyRemaining,
      unitCostMinor: Number(l.unit_cost_minor),
      remainingValueMinor: remValue,
      consumedBySales: consumedByLot.get(lotId) ?? [],
    };
  });

  // 4. Aggregate Hero KPIs directly from authoritative CTE Matrix
  let netRevenueMinor = 0;
  let unitsSold = 0;
  let fifoCogsMinor = 0;
  let commission = 0;
  let logistics = 0;
  let ads = 0;
  let other = 0;
  let totalExpensesMinor = 0;
  let netProfitMinor = 0;

  for (const row of productMarketplaceMatrix) {
    netRevenueMinor += row.netRevenueMinor;
    unitsSold += row.unitsSold;
    fifoCogsMinor += row.cogsMinor;
    commission += row.commissionMinor;
    logistics += row.logisticsMinor;
    ads += row.adsMinor;
    other += row.otherFeesMinor;
    totalExpensesMinor += row.totalExpensesMinor;
    netProfitMinor += row.netProfitMinor;
  }

  const unattributedExpensesMinor = totalExpensesMinor - attributedDirectExpensesSum;

  // 5. Available Date Bounds & Product Catalog + Channel Mappings
  const boundsRow = await db.queryOne<{ min_date: string | null; max_date: string | null }>(
    `SELECT MIN(dt) AS min_date, MAX(dt) AS max_date FROM (
       SELECT received_at AS dt FROM inventory_lots
       UNION ALL
       SELECT sold_at AS dt FROM sales
       UNION ALL
       SELECT occurred_at AS dt FROM financial_transactions
     ) AS all_dates`,
  );

  const catalogProducts = await db.query<{
    id: number;
    internal_sku: string;
    name: string;
  }>('SELECT id, internal_sku, name FROM products ORDER BY id ASC');

  const catalogMappings = await db.query<{
    product_id: number;
    marketplace_code: MarketplaceCode;
    external_sku: string;
  }>(
    `SELECT ml.product_id, m.code AS marketplace_code, ml.external_sku
     FROM marketplace_listings ml
     INNER JOIN marketplaces m ON m.id = ml.marketplace_id
     ORDER BY m.code ASC`,
  );

  const mappingsByProduct = new Map<
    number,
    Array<{ marketplaceCode: MarketplaceCode; externalSku: string }>
  >();
  for (const m of catalogMappings) {
    const pid = Number(m.product_id);
    const list = mappingsByProduct.get(pid) ?? [];
    list.push({
      marketplaceCode: m.marketplace_code,
      externalSku: m.external_sku,
    });
    mappingsByProduct.set(pid, list);
  }

  const stockByProduct = Array.from(stockByProductMap.values()).sort(
    (a, b) => a.productId - b.productId,
  );

  // 6. Deterministic Executive Insights
  const insights: ExecutiveInsight[] = [];

  for (const skuStock of stockByProduct) {
    if (skuStock.unitsRemaining === 0) {
      insights.push({
        id: `stockout-${skuStock.productId}`,
        severity: 'critical',
        title: `Stockout Alert · ${skuStock.productName}`,
        description: `0 units remaining as of ${filters.to}. Log a goods receipt to avoid lost marketplace buy-box velocity.`,
        relatedProductId: skuStock.productId,
      });
    } else if (skuStock.unitsRemaining <= 2) {
      insights.push({
        id: `low-stock-${skuStock.productId}`,
        severity: 'warning',
        title: `Reorder Threshold · ${skuStock.productName}`,
        description: `Only ${skuStock.unitsRemaining} unit${skuStock.unitsRemaining === 1 ? '' : 's'} remaining as of ${filters.to}.`,
        relatedProductId: skuStock.productId,
      });
    }
  }

  const byProductChannels = new Map<number, ProductMarketplaceMetric[]>();
  for (const row of productMarketplaceMatrix) {
    const list = byProductChannels.get(row.productId) ?? [];
    list.push(row);
    byProductChannels.set(row.productId, list);
  }
  for (const [productId, channelRows] of byProductChannels.entries()) {
    const valid = channelRows.filter((r) => r.marginPct !== null);
    if (valid.length >= 2) {
      const sorted = [...valid].sort(
        (a, b) => (b.marginPct ?? 0) - (a.marginPct ?? 0),
      );
      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      const spread = Math.round(((best.marginPct ?? 0) - (worst.marginPct ?? 0)) * 10) / 10;
      if (spread >= 5) {
        insights.push({
          id: `margin-spread-${productId}`,
          severity: 'info',
          title: `Channel Margin Spread · ${best.productName}`,
          description: `${best.marketplaceName} yields ${best.marginPct?.toFixed(1)}% vs ${worst.marketplaceName} at ${worst.marginPct?.toFixed(1)}% (${spread.toFixed(1)}pp gap).`,
          relatedProductId: productId,
        });
      }
    }
  }

  if (totalExpensesMinor > 0 && insights.length < 3) {
    const drivers = [
      { label: 'Marketplace Commission', amount: commission },
      { label: 'Advertising Spend', amount: ads },
      { label: 'Logistics & Fulfillment', amount: logistics },
    ].sort((a, b) => b.amount - a.amount);
    const topDriver = drivers[0];
    const sharePct = Math.round(((topDriver.amount * 100) / totalExpensesMinor) * 10) / 10;
    insights.push({
      id: 'top-expense-driver',
      severity: sharePct >= 60 ? 'warning' : 'positive',
      title: `Primary Cost Driver · ${topDriver.label}`,
      description: `Accounts for ${sharePct.toFixed(1)}% of total marketplace expenses in this period.`,
    });
  }

  return {
    meta: {
      dateFrom: filters.from,
      dateTo: filters.to,
      marketplace: filters.marketplace,
      stockAsOfDate: filters.to,
      storageMode: db.storageLabel,
      isPersistent: db.isPersistent,
      availableDateBounds: {
        minDate: boundsRow?.min_date ?? '2026-12-01',
        maxDate: boundsRow?.max_date ?? '2026-12-31',
      },
      generatedAt: new Date().toISOString(),
    },
    kpis: {
      netProfitMinor,
      marginPct: safeMarginPct(netProfitMinor, netRevenueMinor),
      grossRevenueMinor,
      netRevenueMinor,
      unitsSold,
      fifoCogsMinor,
      totalExpensesMinor,
      unattributedExpensesMinor,
      expenseRatioPct:
        netRevenueMinor > 0
          ? Math.round(((totalExpensesMinor * 100) / netRevenueMinor) * 10) / 10
          : null,
      expenseBreakdownMinor: {
        commission,
        logistics,
        ads,
        other,
      },
      capitalInStockMinor,
      unitsInStock,
      stockByProduct,
    },
    insights: insights.slice(0, 3),
    productMarketplaceMatrix,
    salesLedger,
    inventoryLotsAsOf,
    expensesLedger,
    catalog: {
      products: catalogProducts.map((p) => ({
        id: Number(p.id),
        internalSku: p.internal_sku,
        name: p.name,
        mappings: mappingsByProduct.get(Number(p.id)) ?? [],
      })),
    },
  };
}