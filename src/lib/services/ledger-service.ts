import type { DbAdapter } from '@/lib/db/adapter';
import { recomputeProductFifoInTx } from '@/lib/db/fifo-persistence';
import { domainEventBus } from '@/lib/domain/domain-events';
import { previewSaleFifo } from '@/lib/domain/fifo-engine';
import type {
  FifoLotInput,
  FifoSaleInput,
  MarketplaceCode,
  MoneyMinor,
  SaleFifoPreviewDTO,
} from '@/lib/domain/types';
import type {
  CreateReceiptInput,
  CreateSaleInput,
  SalePreviewQueryInput,
} from '@/lib/domain/validators';

export class EntityNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EntityNotFoundError';
  }
}

export interface CreatedReceiptResult {
  receiptId: number;
  lotId: number;
  documentNumber: string;
}

export interface CreatedSaleResult {
  saleId: number;
  cogsMinor: MoneyMinor;
}

export async function createReceipt(
  db: DbAdapter,
  input: CreateReceiptInput,
): Promise<CreatedReceiptResult> {
  const result = await db.transaction(async (tx) => {
    const product = await tx.queryOne<{ id: number }>(
      'SELECT id FROM products WHERE id = $1',
      [input.productId],
    );
    if (!product) {
      throw new EntityNotFoundError(`Product #${input.productId} does not exist.`);
    }

    const receiptRow = await tx.queryOne<{ id: number }>(
      `INSERT INTO receipts (supplier_name, received_at, notes)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [input.supplierName, input.receivedAt, input.notes ?? null],
    );
    if (!receiptRow) {
      throw new Error('Failed to create receipt record.');
    }

    const receiptId = Number(receiptRow.id);
    const documentNumber = `RCP-${input.receivedAt.slice(0, 4)}-${String(receiptId).padStart(3, '0')}`;

    await tx.execute(
      'UPDATE receipts SET document_number = $1 WHERE id = $2',
      [documentNumber, receiptId],
    );

    const lotRow = await tx.queryOne<{ id: number }>(
      `INSERT INTO inventory_lots (
         receipt_id, product_id, source_type, received_at,
         quantity_received, quantity_remaining, unit_cost_minor
       ) VALUES ($1, $2, 'PURCHASE', $3, $4, $4, $5)
       RETURNING id`,
      [receiptId, input.productId, input.receivedAt, input.quantity, input.unitCostRub],
    );
    if (!lotRow) {
      throw new Error('Failed to create inventory lot record.');
    }

    // Recompute chronological FIFO in case this receipt was backdated before existing sales
    await recomputeProductFifoInTx(tx, input.productId);

    return {
      receiptId,
      lotId: Number(lotRow.id),
      documentNumber,
    };
  });

  domainEventBus.emit({
    type: 'LotReceived',
    productId: input.productId,
    lotId: result.lotId,
    quantity: input.quantity,
    unitCostMinor: input.unitCostRub,
    receivedAt: input.receivedAt,
  });

  return result;
}

export async function createSale(
  db: DbAdapter,
  input: CreateSaleInput,
): Promise<CreatedSaleResult> {
  let lowStockRemaining: number | null = null;

  const result = await db.transaction(async (tx) => {
    const product = await tx.queryOne<{ id: number }>(
      'SELECT id FROM products WHERE id = $1',
      [input.productId],
    );
    if (!product) {
      throw new EntityNotFoundError(`Product #${input.productId} does not exist.`);
    }

    const marketplace = await tx.queryOne<{ id: number; code: MarketplaceCode }>(
      'SELECT id, code FROM marketplaces WHERE code = $1',
      [input.marketplaceCode],
    );
    if (!marketplace) {
      throw new EntityNotFoundError(`Marketplace ${input.marketplaceCode} does not exist.`);
    }

    const saleRow = await tx.queryOne<{ id: number }>(
      `INSERT INTO sales (
         marketplace_id, product_id, sold_at, quantity, unit_price_minor, external_sale_id
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        marketplace.id,
        input.productId,
        input.soldAt,
        input.quantity,
        input.unitPriceRub,
        null,
      ],
    );
    if (!saleRow) {
      throw new Error('Failed to create sale record.');
    }
    const saleId = Number(saleRow.id);

    const fees: Array<['COMMISSION' | 'LOGISTICS' | 'ADS', number]> = [
      ['COMMISSION', input.commissionRub],
      ['LOGISTICS', input.logisticsRub],
      ['ADS', input.adsRub],
    ];
    for (const [category, amountMinor] of fees) {
      if (amountMinor > 0) {
        await tx.execute(
          `INSERT INTO financial_transactions (
             marketplace_id, product_id, sale_id, occurred_at,
             category, amount_minor, external_event_id, note
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            marketplace.id,
            input.productId,
            saleId,
            input.soldAt,
            category,
            amountMinor,
            null,
            'Manual entry linked fee',
          ],
        );
      }
    }

    // Throws InsufficientStockError and automatically rolls back tx if chronology/stock fails
    const schedule = await recomputeProductFifoInTx(tx, input.productId);
    const totalRemaining = Object.values(schedule.remainingByLotId).reduce(
      (sum, qty) => sum + qty,
      0,
    );
    if (totalRemaining <= 2) {
      lowStockRemaining = totalRemaining;
    }

    return {
      saleId,
      cogsMinor: schedule.cogsBySaleId[saleId] ?? 0,
    };
  });

  domainEventBus.emit({
    type: 'SaleAllocated',
    saleId: result.saleId,
    productId: input.productId,
    marketplaceCode: input.marketplaceCode,
    quantity: input.quantity,
    cogsMinor: result.cogsMinor,
    soldAt: input.soldAt,
  });

  if (lowStockRemaining !== null) {
    domainEventBus.emit({
      type: 'LowStockDetected',
      productId: input.productId,
      remainingUnits: lowStockRemaining,
      threshold: 2,
    });
  }

  return result;
}

export async function simulateSalePreview(
  db: DbAdapter,
  query: SalePreviewQueryInput,
): Promise<SaleFifoPreviewDTO> {
  const lotRows = await db.query<{
    id: number;
    product_id: number;
    received_at: string;
    quantity_received: number;
    unit_cost_minor: number;
  }>(
    `SELECT id, product_id, received_at, quantity_received, unit_cost_minor
     FROM inventory_lots
     WHERE product_id = $1
     ORDER BY received_at ASC, id ASC`,
    [query.productId],
  );

  const saleRows = await db.query<{
    id: number;
    product_id: number;
    sold_at: string;
    quantity: number;
  }>(
    `SELECT id, product_id, sold_at, quantity
     FROM sales
     WHERE product_id = $1
     ORDER BY sold_at ASC, id ASC`,
    [query.productId],
  );

  const lots: FifoLotInput[] = lotRows.map((r) => ({
    id: Number(r.id),
    productId: Number(r.product_id),
    receivedAt: r.received_at,
    quantityReceived: Number(r.quantity_received),
    unitCostMinor: Number(r.unit_cost_minor),
  }));

  const sales: FifoSaleInput[] = saleRows.map((r) => ({
    id: Number(r.id),
    productId: Number(r.product_id),
    soldAt: r.sold_at,
    quantity: Number(r.quantity),
  }));

  return previewSaleFifo(lots, sales, query);
}