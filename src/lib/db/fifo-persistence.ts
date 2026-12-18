import { computeFifoSchedule } from '@/lib/domain/fifo-engine';
import type {
  FifoLotInput,
  FifoSaleInput,
  FifoScheduleResult,
} from '@/lib/domain/types';
import type { DbExecutor } from './adapter';

interface DbLotRow {
  id: number;
  product_id: number;
  received_at: string;
  quantity_received: number;
  unit_cost_minor: number;
}

interface DbSaleRow {
  id: number;
  product_id: number;
  sold_at: string;
  quantity: number;
}

/**
 * Replays the full chronological FIFO allocation schedule for one SKU inside an active transaction.
 * Locks the product row on PostgreSQL (`FOR UPDATE`) to prevent parallel overselling.
 */
export async function recomputeProductFifoInTx(
  tx: DbExecutor,
  productId: number,
): Promise<FifoScheduleResult> {
  if (tx.dialect === 'postgres') {
    await tx.queryOne<{ id: number }>(
      'SELECT id FROM products WHERE id = $1 FOR UPDATE',
      [productId],
    );
  }

  const lotRows = await tx.query<DbLotRow>(
    `SELECT id, product_id, received_at, quantity_received, unit_cost_minor
     FROM inventory_lots
     WHERE product_id = $1
     ORDER BY received_at ASC, id ASC`,
    [productId],
  );

  const saleRows = await tx.query<DbSaleRow>(
    `SELECT id, product_id, sold_at, quantity
     FROM sales
     WHERE product_id = $1
     ORDER BY sold_at ASC, id ASC`,
    [productId],
  );

  const lots: FifoLotInput[] = lotRows.map((row) => ({
    id: Number(row.id),
    productId: Number(row.product_id),
    receivedAt: row.received_at,
    quantityReceived: Number(row.quantity_received),
    unitCostMinor: Number(row.unit_cost_minor),
  }));

  const sales: FifoSaleInput[] = saleRows.map((row) => ({
    id: Number(row.id),
    productId: Number(row.product_id),
    soldAt: row.sold_at,
    quantity: Number(row.quantity),
  }));

  const schedule = computeFifoSchedule(lots, sales);

  await tx.execute(
    `DELETE FROM fifo_allocations
     WHERE sale_id IN (SELECT id FROM sales WHERE product_id = $1)`,
    [productId],
  );

  for (const alloc of schedule.allocations) {
    await tx.execute(
      `INSERT INTO fifo_allocations (sale_id, lot_id, quantity_taken, unit_cost_minor)
       VALUES ($1, $2, $3, $4)`,
      [alloc.saleId, alloc.lotId, alloc.quantityTaken, alloc.unitCostMinor],
    );
  }

  for (const lot of lots) {
    const remaining = schedule.remainingByLotId[lot.id] ?? 0;
    await tx.execute(
      `UPDATE inventory_lots SET quantity_remaining = $1 WHERE id = $2`,
      [remaining, lot.id],
    );
  }

  return schedule;
}