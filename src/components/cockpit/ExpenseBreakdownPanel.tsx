import { formatPct, formatRub } from '@/lib/domain/money';
import type { AnalyticsDashboardDTO } from '@/lib/domain/types';
import { cn } from '@/lib/utils';

interface ExpenseBreakdownPanelProps {
  kpis: AnalyticsDashboardDTO['kpis'];
}

export function ExpenseBreakdownPanel({ kpis }: ExpenseBreakdownPanelProps) {
  const total = kpis.totalExpensesMinor;
  const rev = kpis.netRevenueMinor;

  const categories = [
    {
      key: 'commission',
      label: 'Marketplace Commission',
      amount: kpis.expenseBreakdownMinor.commission,
      barColor: 'bg-blue-500',
      dotColor: 'bg-blue-500',
    },
    {
      key: 'ads',
      label: 'Advertising & Promo',
      amount: kpis.expenseBreakdownMinor.ads,
      barColor: 'bg-amber-500',
      dotColor: 'bg-amber-500',
    },
    {
      key: 'logistics',
      label: 'Logistics & Fulfillment',
      amount: kpis.expenseBreakdownMinor.logistics,
      barColor: 'bg-sky-500',
      dotColor: 'bg-sky-500',
    },
    ...(kpis.expenseBreakdownMinor.other !== 0
      ? [
          {
            key: 'other',
            label: 'Return Fees & Adjustments',
            amount: kpis.expenseBreakdownMinor.other,
            barColor: 'bg-slate-500',
            dotColor: 'bg-slate-500',
          },
        ]
      : []),
  ].sort((a, b) => b.amount - a.amount);

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Expense Leakage Drivers
            </h2>
            <p className="text-xs text-slate-500">
              Ranked cost categories vs. total fees &amp; revenue
            </p>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
            {formatRub(total)}
          </span>
        </div>

        <div className="mt-6 space-y-5">
          {total === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              No marketplace expenses recorded in this period.
            </p>
          ) : (
            categories.map((cat) => {
              const shareOfExpenses =
                total > 0 ? Math.max(0, (cat.amount * 100) / total) : 0;
              const shareOfRev =
                rev > 0 ? Math.round(((cat.amount * 100) / rev) * 10) / 10 : null;

              return (
                <div key={cat.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span className={cn('h-2.5 w-2.5 rounded-full', cat.dotColor)} />
                      {cat.label}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatRub(cat.amount)}
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn('h-full rounded-full transition-all', cat.barColor)}
                      style={{ width: `${Math.min(100, shareOfExpenses)}%` }}
                    />
                  </div>

                  <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
                    <span>{shareOfExpenses.toFixed(1)}% of expenses</span>
                    <span>{formatPct(shareOfRev)} of revenue</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
        <span className="font-semibold text-slate-800">Executive Takeaway:</span>{' '}
        {total === 0
          ? 'Select a period with sales or fee events to inspect expense share.'
          : `${categories[0].label} is the single largest deduction (${((categories[0].amount * 100) / total).toFixed(1)}% of fees).`}
      </div>
    </div>
  );
}