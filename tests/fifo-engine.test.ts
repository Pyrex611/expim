import { describe, expect, it } from 'vitest';
import { computeFifoSchedule, previewSaleFifo } from '@/lib/domain/fifo-engine';
import { rublesInputToMinor } from '@/lib/domain/money';
import {
  InsufficientStockError,
  type FifoLotInput,
  type FifoSaleInput,
} from '@/lib/domain/types';

describe('Pure FIFO Cost Allocation Engine', () => {
  const baselineLots: FifoLotInput[] = [
    { id: 1, productId: 1, receivedAt: '2026-12-01', quantityReceived: 1, unitCostMinor: 80000 },
    { id: 2, productId: 1, receivedAt: '2026-12-03', quantityReceived: 3, unitCostMinor: 100000 },
  ];

  const baselineSales: FifoSaleInput[] = [
    { id: 1, productId: 1, soldAt: '2026-12-05', quantity: 2 },
    { id: 2, productId: 1, soldAt: '2026-12-06', quantity: 1 },
  ];

  it('allocates cross-batch FIFO COGS and exact remaining lot balances', () => {
    const result = computeFifoSchedule(baselineLots, baselineSales);

    expect(result.cogsBySaleId[1]).toBe(180000); // 1x800 + 1x1000
    expect(result.cogsBySaleId[2]).toBe(100000); // 1x1000
    expect(result.remainingByLotId[1]).toBe(0);
    expect(result.remainingByLotId[2]).toBe(1);

    const sale1Lots = result.allocations.filter((a) => a.saleId === 1);
    expect(sale1Lots).toHaveLength(2);
    expect(sale1Lots[0]).toMatchObject({ lotId: 1, quantityTaken: 1, unitCostMinor: 80000 });
    expect(sale1Lots[1]).toMatchObject({ lotId: 2, quantityTaken: 1, unitCostMinor: 100000 });
  });

  it('recomputes downstream COGS accurately when a backdated receipt is inserted', () => {
    const withBackdatedReceipt: FifoLotInput[] = [
      ...baselineLots,
      { id: 3, productId: 1, receivedAt: '2026-12-02', quantityReceived: 1, unitCostMinor: 70000 },
    ];

    const result = computeFifoSchedule(withBackdatedReceipt, baselineSales);

    // Sale 1 (05.12, qty 2) shifts to 01.12 (800) + 02.12 (700) = 1,500 ₽
    expect(result.cogsBySaleId[1]).toBe(150000);
    // Sale 2 (06.12, qty 1) consumes 1 from 03.12 (1,000 ₽)
    expect(result.cogsBySaleId[2]).toBe(100000);
    expect(result.remainingByLotId[1]).toBe(0);
    expect(result.remainingByLotId[3]).toBe(0);
    expect(result.remainingByLotId[2]).toBe(2);
  });

  it('rejects time-travel sales dated before sufficient inventory arrived', () => {
    const invalidSales: FifoSaleInput[] = [
      { id: 99, productId: 1, soldAt: '2026-12-02', quantity: 2 },
    ];

    expect(() => computeFifoSchedule(baselineLots, invalidSales)).toThrow(
      InsufficientStockError,
    );

    try {
      computeFifoSchedule(baselineLots, invalidSales);
    } catch (err) {
      expect(err).toBeInstanceOf(InsufficientStockError);
      const stockErr = err as InsufficientStockError;
      expect(stockErr.available).toBe(1);
      expect(stockErr.requested).toBe(2);
    }
  });

  it('detects downstream cascade shortages during dry-run sale preview', () => {
    const preview = previewSaleFifo(
      baselineLots,
      [{ id: 2, productId: 1, soldAt: '2026-12-06', quantity: 3 }],
      { productId: 1, soldAt: '2026-12-05', quantity: 2 },
    );

    expect(preview.feasible).toBe(false);
    expect(preview.errorMessage).toContain('Insufficient stock');
  });

  it('converts decimal ruble inputs to exact integer minor units without float drift', () => {
    expect(rublesInputToMinor('19.99')).toBe(1999);
    expect(rublesInputToMinor('1 500,50')).toBe(150050);
    expect(rublesInputToMinor(800)).toBe(80000);
  });
});