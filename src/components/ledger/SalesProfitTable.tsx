'use client';

import { ArrowUpRight, ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Fragment, useState } from 'react';
import { ChannelBadge } from '@/components/ui/ChannelBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatPct, formatRub } from '@/lib/domain/money';
import type { MoneyMinor, SaleLedgerRow } from '@/lib/domain/types';
import { cn, formatDateShort } from '@/lib/utils';

interface SalesProfitTableProps {
  sales: SaleLedgerRow[];
  unattributedExpensesMinor: MoneyMinor;
  totalNetProfitMinor: MoneyMinor;
  onResetFilters: () => void;
}

export function SalesProfitTable({
  sales,
  unattributedExpensesMinor,
  totalNetProfitMinor,
  onResetFilters,
}: SalesProfitTableProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set([1]));

  const toggleRow = (saleId: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  if (sales.length === 0 && unattributedExpensesMinor === 0) {
    return (
      <EmptyState
        title="No sales matched current filters"
        description="Adjust the date range or marketplace switcher above to view sales and FIFO calculation breakdowns."
        actionLabel="Reset Filters"
        onAction={onResetFilters}
      />
    );
  }

  const totalRev = sales.reduce((acc, s) => acc + s.revenueMinor, 0);
  const totalCogs = sales.reduce((acc, s) => acc + s.cogsMinor, 0);
  const totalDirectFees = sales.reduce((acc, s) => acc + s.directExpensesMinor, 0);
  const totalQty = sales.reduce((acc, s) => acc + s.quantity, 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            <th className="w-8 py-2.5 pl-4" />
            <th className="py-2.5 px-3">Date</th>
            <th className="py-2.5 px-3">Channel</th>
            <th className="py-2.5 px-3">Product</th>
            <th className="py-2.5 px-3 text-right">Qty</th>
            <th className="py-2.5 px-3 text-right">Revenue</th>
            <th className="py-2.5 px-3 text-right">FIFO COGS</th>
            <th className="py-2.5 px-3 text-right">Direct Fees</th>
            <th className="py-2.5 px-3 text-right">Net Profit</th>
            <th className="py-2.5 pr-4 pl-3 text-right">Margin</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {sales.map((sale) => {
            const isExpanded = expandedIds.has(sale.saleId);
            const lotCount = sale.fifoAllocations.length;
            return (
              <Fragment key={sale.saleId}>
                <tr
                  onClick={() => toggleRow(sale.saleId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRow(sale.saleId);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-expanded={isExpanded}
                  className={cn(
                    'cursor-pointer transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none',
                    isExpanded && 'bg-slate-50/80',
                  )}
                >
                  <td className="py-3 pl-4 text-slate-400">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-slate-700" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                    {formatDateShort(sale.soldAt)}
                  </td>
                  <td className="py-3 px-3">
                    <ChannelBadge code={sale.marketplaceCode} />
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-slate-900">{sale.productName}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      #{sale.saleId}
                      {sale.externalSaleId ? ` · ${sale.externalSaleId}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {sale.quantity}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-slate-900">
                    {formatRub(sale.revenueMinor)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    <span>{formatRub(sale.cogsMinor)}</span>
                    {lotCount > 0 ? (
                      <span className="ml-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-500">
                        {lotCount} {lotCount === 1 ? 'lot' : 'lots'}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatRub(sale.directExpensesMinor)}
                  </td>
                  <td
                    className={cn(
                      'py-3 px-3 text-right font-mono font-semibold tabular-nums',
                      sale.netProfitMinor >= 0 ? 'text-emerald-700' : 'text-red-600',
                    )}
                  >
                    {sale.netProfitMinor > 0 ? '+' : ''}
                    {formatRub(sale.netProfitMinor)}
                  </td>
                  <td className="py-3 pr-4 pl-3 text-right font-mono tabular-nums text-slate-700">
                    {formatPct(sale.marginPct)}
                  </td>
                </tr>

                <AnimatePresence initial={false}>
                  {isExpanded ? (
                    <tr>
                      <td colSpan={10} className="bg-slate-50/90 p-0">
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.16 }}
                          className="overflow-hidden border-t border-slate-200/70"
                        >
                          <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-2">
                            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Calculation Breakdown · Sale #{sale.saleId}
                              </div>
                              <div className="mt-2 space-y-1.5 font-mono text-xs tabular-nums">
                                <div className="flex justify-between text-slate-700">
                                  <span>
                                    Gross Revenue ({sale.quantity} ×{' '}
                                    {formatRub(sale.unitPriceMinor)})
                                  </span>
                                  <span className="font-semibold text-slate-900">
                                    {formatRub(sale.revenueMinor)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-slate-600">
                                  <span>− FIFO Cost of Goods Sold</span>
                                  <span>−{formatRub(sale.cogsMinor)}</span>
                                </div>
                                <div className="flex justify-between text-slate-600">
                                  <span>
                                    − Direct Fees (Comm{' '}
                                    {formatRub(sale.directExpenseDetails.commissionMinor)} /
                                    Log {formatRub(sale.directExpenseDetails.logisticsMinor)} /
                                    Ads {formatRub(sale.directExpenseDetails.adsMinor)})
                                  </span>
                                  <span>−{formatRub(sale.directExpensesMinor)}</span>
                                </div>
                                <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
                                  <span className="text-slate-900">= Sale Net Profit</span>
                                  <span
                                    className={
                                      sale.netProfitMinor >= 0
                                        ? 'text-emerald-700'
                                        : 'text-red-600'
                                    }
                                  >
                                    {formatRub(sale.netProfitMinor)} (
                                    {formatPct(sale.marginPct)})
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                <Layers className="h-3.5 w-3.5" />
                                Consumed FIFO Purchase Batches
                              </div>
                              <div className="mt-2 space-y-2">
                                {sale.fifoAllocations.map((alloc) => (
                                  <div
                                    key={`${sale.saleId}-${alloc.lotId}`}
                                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 font-mono text-xs tabular-nums"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                        Lot #{alloc.lotId}
                                      </span>
                                      <span className="text-slate-600">
                                        {formatDateShort(alloc.lotReceivedAt)}
                                      </span>
                                      <ArrowUpRight className="h-3 w-3 text-slate-400" />
                                      <span className="text-slate-800">
                                        {alloc.quantityTaken}u × {formatRub(alloc.unitCostMinor)}
                                      </span>
                                    </div>
                                    <span className="font-semibold text-slate-900">
                                      {formatRub(alloc.subtotalMinor)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </td>
                    </tr>
                  ) : null}
                </AnimatePresence>
              </Fragment>
            );
          })}
        </tbody>

        <tfoot className="border-t border-slate-200 bg-slate-50/80 font-mono text-xs tabular-nums">
          {unattributedExpensesMinor !== 0 ? (
            <tr className="text-amber-800">
              <td colSpan={7} className="py-2 pl-4 text-right font-sans text-xs">
                Unattributed SKU/Channel Overhead (Ads / Adjustments not tied to a single sale)
              </td>
              <td className="py-2 px-3 text-right font-semibold">
                {formatRub(unattributedExpensesMinor)}
              </td>
              <td className="py-2 px-3 text-right font-semibold">
                −{formatRub(unattributedExpensesMinor)}
              </td>
              <td />
            </tr>
          ) : null}

          <tr className="font-semibold text-slate-900">
            <td colSpan={4} className="py-3 pl-4 font-sans text-xs uppercase tracking-wider text-slate-500">
              Period Total
            </td>
            <td className="py-3 px-3 text-right">{totalQty}</td>
            <td className="py-3 px-3 text-right">{formatRub(totalRev)}</td>
            <td className="py-3 px-3 text-right">{formatRub(totalCogs)}</td>
            <td className="py-3 px-3 text-right">
              {formatRub(totalDirectFees + unattributedExpensesMinor)}
            </td>
            <td
              className={cn(
                'py-3 px-3 text-right',
                totalNetProfitMinor >= 0 ? 'text-emerald-700' : 'text-red-600',
              )}
            >
              {formatRub(totalNetProfitMinor)}
            </td>
            <td className="py-3 pr-4 pl-3 text-right">
              {totalRev > 0
                ? `${((totalNetProfitMinor * 100) / totalRev).toFixed(1)}%`
                : '—'}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}