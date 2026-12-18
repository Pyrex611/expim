'use client';

import { Calculator, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { formatPct, formatRub } from '@/lib/domain/money';
import type { AnalyticsDashboardDTO } from '@/lib/domain/types';
import { cn, formatDateCompact } from '@/lib/utils';

interface KpiStripProps {
  data: AnalyticsDashboardDTO;
}

type KpiId = 'profit' | 'revenue' | 'cogs' | 'expenses' | 'stock';

export function KpiStrip({ data }: KpiStripProps) {
  const [openAudit, setOpenAudit] = useState<KpiId | null>(null);
  const { kpis, meta } = data;

  const totalExp = kpis.totalExpensesMinor;
  const commShare =
    totalExp > 0 ? (kpis.expenseBreakdownMinor.commission / totalExp) * 100 : 0;
  const adsShare =
    totalExp > 0 ? (kpis.expenseBreakdownMinor.ads / totalExp) * 100 : 0;
  const logShare =
    totalExp > 0 ? (kpis.expenseBreakdownMinor.logistics / totalExp) * 100 : 0;

  const cogsSharePct =
    kpis.netRevenueMinor > 0
      ? Math.round(((kpis.fifoCogsMinor * 100) / kpis.netRevenueMinor) * 10) / 10
      : null;

  const profitTone =
    kpis.netProfitMinor < 0
      ? 'text-red-700 bg-red-50 border-red-200'
      : kpis.marginPct !== null && kpis.marginPct < 15
        ? 'text-amber-700 bg-amber-50 border-amber-200'
        : 'text-emerald-700 bg-emerald-50 border-emerald-200';

  const cards: Array<{
    id: KpiId;
    label: string;
    value: string;
    valueClass?: string;
    spanClass?: string;
    subline: React.ReactNode;
    formulaTitle: string;
    formulaLines: string[];
  }> = [
    {
      id: 'profit',
      label: 'Net Profit',
      value: formatRub(kpis.netProfitMinor),
      valueClass:
        kpis.netProfitMinor < 0
          ? 'text-red-600'
          : kpis.netProfitMinor > 0
            ? 'text-emerald-700'
            : 'text-slate-900',
      subline: (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
            profitTone,
          )}
        >
          {formatPct(kpis.marginPct)} net margin
        </span>
      ),
      formulaTitle: 'Net Profit Reconciliation',
      formulaLines: [
        `Net Revenue: ${formatRub(kpis.netRevenueMinor)}`,
        `− FIFO COGS: ${formatRub(kpis.fifoCogsMinor)}`,
        `− Marketplace Fees: ${formatRub(kpis.totalExpensesMinor)}`,
        `= Net Profit: ${formatRub(kpis.netProfitMinor)} (${formatPct(kpis.marginPct)})`,
      ],
    },
    {
      id: 'revenue',
      label: 'Net Revenue',
      value: formatRub(kpis.netRevenueMinor),
      subline: (
        <span className="font-mono text-[11px] tabular-nums text-slate-500 sm:text-xs">
          {kpis.unitsSold} unit{kpis.unitsSold === 1 ? '' : 's'} sold
        </span>
      ),
      formulaTitle: 'Channel Revenue Breakdown',
      formulaLines:
        data.productMarketplaceMatrix.length > 0
          ? data.productMarketplaceMatrix.map(
              (m) =>
                `${m.productName} (${m.marketplaceName}): ${m.unitsSold}u → ${formatRub(m.netRevenueMinor)}`,
            )
          : ['No sales in selected period.'],
    },
    {
      id: 'cogs',
      label: 'FIFO COGS',
      value: formatRub(kpis.fifoCogsMinor),
      subline: (
        <span className="font-mono text-[11px] tabular-nums text-slate-500 sm:text-xs">
          {formatPct(cogsSharePct)} of revenue
        </span>
      ),
      formulaTitle: 'Chronological Lot Consumption',
      formulaLines:
        data.salesLedger.length > 0
          ? data.salesLedger.map((s) => {
              const trace = s.fifoAllocations
                .map((a) => `${a.quantityTaken}×${formatRub(a.unitCostMinor)}`)
                .join(' + ');
              return `Sale #${s.saleId} (${s.productName}): ${trace || '—'} = ${formatRub(s.cogsMinor)}`;
            })
          : ['No sales allocated in selected filter.'],
    },
    {
      id: 'expenses',
      label: 'Marketplace Fees',
      value: formatRub(kpis.totalExpensesMinor),
      subline: (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] tabular-nums text-slate-500 sm:text-[11px]">
            <span>{formatPct(kpis.expenseRatioPct)} of rev</span>
            <span className="hidden sm:inline">
              Comm {formatRub(kpis.expenseBreakdownMinor.commission)} · Log{' '}
              {formatRub(kpis.expenseBreakdownMinor.logistics)} · Ads{' '}
              {formatRub(kpis.expenseBreakdownMinor.ads)}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              style={{ width: `${commShare}%` }}
              className="bg-blue-500"
              title="Commission"
            />
            <div
              style={{ width: `${logShare}%` }}
              className="bg-sky-400"
              title="Logistics"
            />
            <div
              style={{ width: `${adsShare}%` }}
              className="bg-amber-400"
              title="Advertising"
            />
          </div>
        </div>
      ),
      formulaTitle: 'Expense Split (Comm / Log / Ads)',
      formulaLines: [
        `Commission: ${formatRub(kpis.expenseBreakdownMinor.commission)}`,
        `Logistics: ${formatRub(kpis.expenseBreakdownMinor.logistics)}`,
        `Advertising: ${formatRub(kpis.expenseBreakdownMinor.ads)}`,
        ...(kpis.expenseBreakdownMinor.other !== 0
          ? [`Adjustments/Other: ${formatRub(kpis.expenseBreakdownMinor.other)}`]
          : []),
      ],
    },
    {
      id: 'stock',
      label: 'Capital in Stock',
      value: formatRub(kpis.capitalInStockMinor),
      spanClass: 'col-span-2 lg:col-span-1',
      subline: (
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
          <span>
            {kpis.unitsInStock} unit{kpis.unitsInStock === 1 ? '' : 's'}
          </span>
          <span>·</span>
          <span>As of {formatDateCompact(meta.stockAsOfDate)}</span>
          {meta.marketplace !== 'ALL' ? (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-600">
              Shared Warehouse
            </span>
          ) : null}
        </div>
      ),
      formulaTitle: `Inventory Valuation As Of ${meta.stockAsOfDate}`,
      formulaLines:
        kpis.stockByProduct.length > 0
          ? kpis.stockByProduct.map(
              (s) =>
                `${s.productName}: ${s.unitsRemaining} unit${s.unitsRemaining === 1 ? '' : 's'} → ${formatRub(s.capitalMinor)}`,
            )
          : ['No warehouse lots received on or before selected end date.'],
    },
  ];

  return (
    <section aria-label="Key Financial Indicators">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {cards.map((card) => {
          const isOpen = openAudit === card.id;
          return (
            <div key={card.id} className={cn('relative', card.spanClass)}>
              <button
                type="button"
                onClick={() => setOpenAudit(isOpen ? null : card.id)}
                aria-expanded={isOpen}
                className={cn(
                  'group flex h-full w-full flex-col justify-between rounded-2xl border bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-300 sm:p-4',
                  isOpen ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200',
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 sm:text-[11px]">
                    {card.label}
                  </span>
                  <Calculator
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 transition-colors',
                      isOpen
                        ? 'text-slate-900'
                        : 'text-slate-300 group-hover:text-slate-500',
                    )}
                    strokeWidth={1.75}
                  />
                </div>

                <div
                  className={cn(
                    'mt-2 font-mono text-[20px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 sm:mt-2.5 sm:text-[26px]',
                    card.valueClass,
                  )}
                >
                  {card.value}
                </div>

                <div className="mt-2.5 w-full sm:mt-3">{card.subline}</div>
              </button>

              <AnimatePresence>
                {isOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="fixed inset-x-4 bottom-4 z-40 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:right-0 sm:top-[calc(100%+8px)] sm:z-20 sm:rounded-xl sm:p-3.5 sm:shadow-xl"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {card.formulaTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenAudit(null)}
                        aria-label="Close audit popover"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <ul className="mt-2 space-y-1 font-mono text-[11px] tabular-nums text-slate-700">
                      {card.formulaLines.map((line, i) => (
                        <li
                          key={i}
                          className={cn(
                            i === card.formulaLines.length - 1 &&
                              card.id === 'profit' &&
                              'border-t border-slate-100 pt-1 font-semibold text-slate-900',
                          )}
                        >
                          {line}
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}