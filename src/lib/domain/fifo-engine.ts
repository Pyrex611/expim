import {
  InsufficientStockError,
  type FifoAllocationRecord,
  type FifoLotInput,
  type FifoSaleInput,
  type FifoScheduleResult,
  type MoneyMinor,
  type SaleFifoPreviewDTO,
} from './types';

function compareLotsChronologically(a: FifoLotInput, b: FifoLotInput): number {
  if (a.receivedAt !== b.receivedAt) {
    return a.receivedAt < b.receivedAt ? -1 : 1;
  }
  return a.id - b.id;
}

function compareSalesChronologically(a: FifoSaleInput, b: FifoSaleInput): number {
  if (a.soldAt !== b.soldAt) {
    return a.soldAt < b.soldAt ? -1 : 1;
  }
  return a.id - b.id;
}

/**
 * Pure deterministic chronological FIFO scheduler for a single product SKU.
 * Strictly enforces physical chronology: a lot may only fulfill sales on or after lot.receivedAt.
 */
export function computeFifoSchedule(
  lots: readonly FifoLotInput[],
  sales: readonly FifoSaleInput[],
): FifoScheduleResult {
  const sortedLots = [...lots].sort(compareLotsChronologically);
  const sortedSales = [...sales].sort(compareSalesChronologically);

  const remaining = new Map<number, number>();
  for (const lot of sortedLots) {
    remaining.set(lot.id, lot.quantityReceived);
  }

  const allocations: FifoAllocationRecord[] = [];
  const cogsBySaleId: Record<number, MoneyMinor> = {};

  for (const sale of sortedSales) {
    let qtyNeeded = sale.quantity;
    let saleCogsMinor = 0;

    let totalEligible = 0;
    for (const lot of sortedLots) {
      if (lot.receivedAt <= sale.soldAt) {
        totalEligible += remaining.get(lot.id) ?? 0;
      }
    }

    if (totalEligible < qtyNeeded) {
      throw new InsufficientStockError(
        sale.productId,
        sale.soldAt,
        sale.quantity,
        totalEligible,
      );
    }

    for (const lot of sortedLots) {
      if (qtyNeeded === 0) break;
      if (lot.receivedAt > sale.soldAt) continue;

      const availableInLot = remaining.get(lot.id) ?? 0;
      if (availableInLot <= 0) continue;

      const take = Math.min(availableInLot, qtyNeeded);
      remaining.set(lot.id, availableInLot - take);
      qtyNeeded -= take;
      saleCogsMinor += take * lot.unitCostMinor;

      allocations.push({
        saleId: sale.id,
        lotId: lot.id,
        quantityTaken: take,
        unitCostMinor: lot.unitCostMinor,
        lotReceivedAt: lot.receivedAt,
      });
    }

    cogsBySaleId[sale.id] = saleCogsMinor;
  }

  const remainingByLotId: Record<number, number> = {};
  for (const lot of sortedLots) {
    remainingByLotId[lot.id] = remaining.get(lot.id) ?? 0;
  }

  return {
    allocations,
    remainingByLotId,
    cogsBySaleId,
  };
}

/**
 * Dry-run simulation of adding a new sale onto an existing SKU timeline.
 * Catches both direct shortages on soldAt and downstream cascade shortages on later sales.
 */
export function previewSaleFifo(
  lots: readonly FifoLotInput[],
  existingSales: readonly FifoSaleInput[],
  candidate: { productId: number; soldAt: string; quantity: number },
): SaleFifoPreviewDTO {
  const candidateSaleId = Number.MAX_SAFE_INTEGER;
  const candidateSale: FifoSaleInput = {
    id: candidateSaleId,
    productId: candidate.productId,
    soldAt: candidate.soldAt,
    quantity: candidate.quantity,
  };

  // Compute remaining stock on candidate.soldAt prior to inserting candidate
  let availableOnDate = 0;
  try {
    const baselineSalesBeforeOrOn = existingSales.filter(
      (s) => s.soldAt <= candidate.soldAt,
    );
    const baselineSchedule = computeFifoSchedule(lots, baselineSalesBeforeOrOn);
    for (const lot of lots) {
      if (lot.receivedAt <= candidate.soldAt) {
        availableOnDate += baselineSchedule.remainingByLotId[lot.id] ?? 0;
      }
    }
  } catch {
    availableOnDate = 0;
  }

  try {
    const fullSchedule = computeFifoSchedule(lots, [...existingSales, candidateSale]);
    const candidateAllocations = fullSchedule.allocations
      .filter((a) => a.saleId === candidateSaleId)
      .map((a) => ({
        lotId: a.lotId,
        lotReceivedAt: a.lotReceivedAt,
        quantityTaken: a.quantityTaken,
        unitCostMinor: a.unitCostMinor,
        subtotalMinor: a.quantityTaken * a.unitCostMinor,
      }));

    return {
      feasible: true,
      productId: candidate.productId,
      soldAt: candidate.soldAt,
      requestedQuantity: candidate.quantity,
      availableQuantityOnDate: availableOnDate,
      estimatedCogsMinor: fullSchedule.cogsBySaleId[candidateSaleId] ?? 0,
      allocations: candidateAllocations,
    };
  } catch (err) {
    const message =
      err instanceof InsufficientStockError
        ? err.message
        : 'Unable to allocate FIFO stock for the selected date and quantity.';

    return {
      feasible: false,
      productId: candidate.productId,
      soldAt: candidate.soldAt,
      requestedQuantity: candidate.quantity,
      availableQuantityOnDate:
        err instanceof InsufficientStockError ? err.available : availableOnDate,
      estimatedCogsMinor: 0,
      allocations: [],
      errorMessage: message,
    };
  }
}