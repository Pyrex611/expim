'use client';

import { useState } from 'react';
import { ChannelBadge } from '@/components/ui/ChannelBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRub } from '@/lib/domain/money';
import type { InventoryLotAsOfRow } from '@/lib/domain/types';
import { cn, formatDateCompact, formatDateShort } from '@/lib/utils';

interface InventoryLotsTableProps {
  lots: InventoryLotAsOfRow[];
  stockAsOfDate: string;
}

export function InventoryLotsTable({ lots, stockAsOfDate }: InventoryLotsTableProps) {
  const [scope, setScope] = useState<'asOf' | 'inPeriod'>('asOf');

  const visibleLots =
    scope === 'asOf' ? lots : lots.filter((l) => l.inSelectedPeriod);

  const totalRemainingUnits = visibleLots.reduce(
    (sum, l) => sum + l.quantityRemainingAsOf,
    0,
  );
  const totalCapitalMinor = visibleLots.reduce(
    (sum, l) => sum + l.remainingValueMinor,
    0,
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setScope('asOf')}
            className={cn(
              'rounded-md px-2.5 py-1 font-medium transition-colors',
              scope === 'asOf'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            All Active Lots as of {formatDateCompact(stockAsOfDate)}
          </button>
          <button
            type="button"
            onClick={() => setScope('inPeriod')}
            className={cn(
              'rounded-md px-2.5 py-1 font-medium transition-colors',
              scope === 'inPeriod'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            Receipts Created in Period
          </button>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          Shared warehouse stock snapshot · {totalRemainingUnits}u ={' '}
          <strong className="text-slate-900">{formatRub(totalCapitalMinor)}</strong>
        </span>
      </div>

      {visibleLots.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="No inventory lots match this view"
            description="Switch to All Active Lots as of end date or log a new goods receipt."
            actionLabel={scope === 'inPeriod' ? 'Show All Active Lots' : undefined}
            onAction={scope === 'inPeriod' ? () => setScope('asOf') : undefined}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                <th className="py-2.5 pl-4 pr-3">Batch / Receipt</th>
                <th className="py-2.5 px-3">Received</th>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3 text-right">Unit Cost</th>
                <th className="py-2.5 px-3 text-right">Received</th>
                <th className="py-2.5 px-3 text-right">Remaining</th>
                <th className="w-32 py-2.5 px-3">Depletion</th>
                <th className="py-2.5 px-3 text-right">Capital Locked</th>
                <th className="py-2.5 pr-4 pl-3">Allocated To</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLots.map((lot) => {
                const remPct =
                  lot.quantityReceived > 0
                    ? (lot.quantityRemainingAsOf / lot.quantityReceived) * 100
                    : 0;

                return (
                  <tr key={lot.lotId} className="hover:bg-slate-50/60">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-mono font-semibold text-slate-900">
                        Lot #{lot.lotId}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lot.documentNumber ?? 'Batch'} · {lot.supplierName}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      <div>{formatDateShort(lot.receivedAt)}</div>
                      {lot.inSelectedPeriod ? (
                        <span className="mt-0.5 inline-block rounded bg-blue-50 px-1.5 py-0.2 font-sans text-[10px] font-medium text-blue-700">
                          In Period
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {lot.productName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatRub(lot.unitCostMinor)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {lot.quantityReceived}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {lot.quantityRemainingAsOf}
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            lot.quantityRemainingAsOf === 0
                              ? 'bg-slate-300'
                              : lot.quantityRemainingAsOf <= 1
                                ? 'bg-amber-500'
                                : 'bg-emerald-500',
                          )}
                          style={{ width: `${remPct}%` }}
                        />
                      </div>
                      <div className="mt-1 font-mono text-[10px] tabular-nums text-slate-400">
                        {lot.quantityAllocatedAsOf} sold · {Math.round(remPct)}% left
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatRub(lot.remainingValueMinor)}
                    </td>
                    <td className="py-3 pr-4 pl-3">
                      {lot.consumedBySales.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Unsold</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {lot.consumedBySales.map((c) => (
                            <span
                              key={`${lot.lotId}-${c.saleId}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                            >
                              <ChannelBadge code={c.marketplaceCode} />
                              <span>
                                #{c.saleId} ({c.quantityTaken}u)
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}