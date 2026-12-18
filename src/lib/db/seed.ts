import type { DbAdapter, DbExecutor } from './adapter';
import { recomputeProductFifoInTx } from './fifo-persistence';

async function clearAllTablesInTx(tx: DbExecutor): Promise<void> {
  if (tx.dialect === 'postgres') {
    await tx.execRaw(`
      TRUNCATE TABLE
        fifo_allocations,
        financial_transactions,
        returns,
        sales,
        inventory_lots,
        receipts,
        raw_marketplace_events,
        marketplace_listings,
        products,
        marketplaces
      RESTART IDENTITY CASCADE;
    `);
    return;
  }

  // Strict bottom-up deletion respecting ON DELETE RESTRICT foreign keys
  await tx.execute('DELETE FROM fifo_allocations');
  await tx.execute('DELETE FROM financial_transactions');
  await tx.execute('DELETE FROM returns');
  await tx.execute('DELETE FROM sales');
  await tx.execute('DELETE FROM inventory_lots');
  await tx.execute('DELETE FROM receipts');
  await tx.execute('DELETE FROM raw_marketplace_events');
  await tx.execute('DELETE FROM marketplace_listings');
  await tx.execute('DELETE FROM products');
  await tx.execute('DELETE FROM marketplaces');

  const seqTable = await tx.queryOne<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'`,
  );
  if (seqTable) {
    await tx.execute('DELETE FROM sqlite_sequence');
  }
}

async function seedExactBaselineInTx(tx: DbExecutor): Promise<void> {
  // 1. Marketplaces
  const ozon = await tx.queryOne<{ id: number }>(
    `INSERT INTO marketplaces (code, name) VALUES ($1, $2) RETURNING id`,
    ['OZON', 'Ozon'],
  );
  const wb = await tx.queryOne<{ id: number }>(
    `INSERT INTO marketplaces (code, name) VALUES ($1, $2) RETURNING id`,
    ['WB', 'Wildberries'],
  );
  if (!ozon || !wb) throw new Error('Failed to seed marketplaces.');

  // 2. Canonical Products
  const prodA = await tx.queryOne<{ id: number }>(
    `INSERT INTO products (internal_sku, name) VALUES ($1, $2) RETURNING id`,
    ['SKU-A', 'Product A'],
  );
  const prodB = await tx.queryOne<{ id: number }>(
    `INSERT INTO products (internal_sku, name) VALUES ($1, $2) RETURNING id`,
    ['SKU-B', 'Product B'],
  );
  if (!prodA || !prodB) throw new Error('Failed to seed products.');

  // 3. Cross-marketplace SKU Mappings
  const mappings: Array<[number, number, string, string]> = [
    [prodA.id, ozon.id, 'OZ-1001', 'Product A (Ozon FBO)'],
    [prodA.id, wb.id, 'WB-90412', 'Product A (WB Warehouse)'],
    [prodB.id, ozon.id, 'OZ-2002', 'Product B (Ozon FBO)'],
    [prodB.id, wb.id, 'WB-90413', 'Product B (WB Warehouse)'],
  ];
  for (const [productId, marketplaceId, extSku, extName] of mappings) {
    await tx.execute(
      `INSERT INTO marketplace_listings (product_id, marketplace_id, external_sku, external_name)
       VALUES ($1, $2, $3, $4)`,
      [productId, marketplaceId, extSku, extName],
    );
  }

  // 4. Goods Receipts & Inventory Lots
  const baselineReceipts: Array<{
    doc: string;
    date: string;
    productId: number;
    qty: number;
    costMinor: number;
  }> = [
    { doc: 'RCP-2026-001', date: '2026-12-01', productId: prodA.id, qty: 1, costMinor: 80000 },
    { doc: 'RCP-2026-002', date: '2026-12-03', productId: prodA.id, qty: 3, costMinor: 100000 },
    { doc: 'RCP-2026-003', date: '2026-12-04', productId: prodB.id, qty: 5, costMinor: 60000 },
  ];

  for (const r of baselineReceipts) {
    const receipt = await tx.queryOne<{ id: number }>(
      `INSERT INTO receipts (document_number, supplier_name, received_at, notes)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [r.doc, 'Baseline Supplier', r.date, 'Seeded test dataset batch'],
    );
    if (!receipt) throw new Error('Failed to seed receipt.');

    await tx.execute(
      `INSERT INTO inventory_lots (
         receipt_id, product_id, source_type, received_at,
         quantity_received, quantity_remaining, unit_cost_minor
       ) VALUES ($1, $2, 'PURCHASE', $3, $4, $4, $5)`,
      [receipt.id, r.productId, r.date, r.qty, r.costMinor],
    );
  }

  // 5. Sales & Linked Marketplace Expenses
  const baselineSales: Array<{
    date: string;
    marketplaceId: number;
    productId: number;
    qty: number;
    unitPriceMinor: number;
    extSaleId: string;
    commMinor: number;
    logMinor: number;
    adsMinor: number;
  }> = [
    {
      date: '2026-12-05',
      marketplaceId: ozon.id,
      productId: prodA.id,
      qty: 2,
      unitPriceMinor: 150000,
      extSaleId: 'SEED-OZ-001',
      commMinor: 30000,
      logMinor: 10000,
      adsMinor: 15000,
    },
    {
      date: '2026-12-06',
      marketplaceId: wb.id,
      productId: prodA.id,
      qty: 1,
      unitPriceMinor: 150000,
      extSaleId: 'SEED-WB-001',
      commMinor: 15000,
      logMinor: 5000,
      adsMinor: 10000,
    },
    {
      date: '2026-12-07',
      marketplaceId: ozon.id,
      productId: prodB.id,
      qty: 2,
      unitPriceMinor: 120000,
      extSaleId: 'SEED-OZ-002',
      commMinor: 24000,
      logMinor: 12000,
      adsMinor: 8000,
    },
  ];

  for (const s of baselineSales) {
    const sale = await tx.queryOne<{ id: number }>(
      `INSERT INTO sales (
         marketplace_id, product_id, sold_at, quantity, unit_price_minor, external_sale_id
       ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [s.marketplaceId, s.productId, s.date, s.qty, s.unitPriceMinor, s.extSaleId],
    );
    if (!sale) throw new Error('Failed to seed sale.');

    const feeRows: Array<['COMMISSION' | 'LOGISTICS' | 'ADS', number]> = [
      ['COMMISSION', s.commMinor],
      ['LOGISTICS', s.logMinor],
      ['ADS', s.adsMinor],
    ];
    for (const [category, amountMinor] of feeRows) {
      await tx.execute(
        `INSERT INTO financial_transactions (
           marketplace_id, product_id, sale_id, occurred_at,
           category, amount_minor, external_event_id, note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          s.marketplaceId,
          s.productId,
          sale.id,
          s.date,
          category,
          amountMinor,
          `${s.extSaleId}-${category}`,
          'Seeded baseline marketplace expense',
        ],
      );
    }
  }

  // 6. Compute authoritative FIFO allocations through the real engine
  await recomputeProductFifoInTx(tx, prodA.id);
  await recomputeProductFifoInTx(tx, prodB.id);
}

export async function seedDatabaseIfEmptyInTx(tx: DbExecutor): Promise<void> {
  const row = await tx.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM marketplaces',
  );
  if (Number(row?.cnt ?? 0) === 0) {
    await seedExactBaselineInTx(tx);
  }
}

export async function resetAndSeedDatabase(adapter: DbAdapter): Promise<void> {
  await adapter.transaction(async (tx) => {
    await clearAllTablesInTx(tx);
    await seedExactBaselineInTx(tx);
  });
}