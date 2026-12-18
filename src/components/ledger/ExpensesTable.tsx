import { ChannelBadge } from '@/components/ui/ChannelBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRub } from '@/lib/domain/money';
import type { ExpenseCategory, ExpenseLedgerRow } from '@/lib/domain/types';
import { cn, formatDateShort } from '@/lib/utils';

interface ExpensesTableProps {
  expenses: ExpenseLedgerRow[];
  onResetFilters: () => void;
}

const CATEGORY_STYLE: Record<ExpenseCategory, string> = {
  COMMISSION: 'border-blue-200 bg-blue-50 text-blue-700',
  LOGISTICS: 'border-sky-200 bg-sky-50 text-sky-700',
  ADS: 'border-amber-200 bg-amber-50 text-amber-800',
  RETURN_FEE: 'border-rose-200 bg-rose-50 text-rose-700',
  ADJUSTMENT: 'border-slate-300 bg-slate-100 text-slate-800',
};

export function ExpensesTable({ expenses, onResetFilters }: ExpensesTableProps) {
  if (expenses.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title="No fee transactions in selected range"
          description="Broaden your date window or clear channel filtering to view commission, logistics, and advertising expenses."
          actionLabel="Reset Filters"
          onAction={onResetFilters}
        />
      </div>
    );
  }

  const totalMinor = expenses.reduce((sum, e) => sum + e.amountMinor, 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            <th className="py-2.5 pl-4 pr-3">Date</th>
            <th className="py-2.5 px-3">Channel</th>
            <th className="py-2.5 px-3">Product</th>
            <th className="py-2.5 px-3">Category</th>
            <th className="py-2.5 px-3">Sale Ref</th>
            <th className="py-2.5 px-3">Note / External Event</th>
            <th className="py-2.5 pr-4 pl-3 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {expenses.map((exp) => (
            <tr key={exp.transactionId} className="hover:bg-slate-50/60">
              <td className="py-2.5 pl-4 pr-3 font-mono tabular-nums text-slate-700">
                {formatDateShort(exp.occurredAt)}
              </td>
              <td className="py-2.5 px-3">
                <ChannelBadge code={exp.marketplaceCode} />
              </td>
              <td className="py-2.5 px-3 font-medium text-slate-900">
                {exp.productName}
              </td>
              <td className="py-2.5 px-3">
                <span
                  className={cn(
                    'inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide',
                    CATEGORY_STYLE[exp.category],
                  )}
                >
                  {exp.category}
                </span>
              </td>
              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                {exp.saleId !== null ? `Sale #${exp.saleId}` : 'Unattributed'}
              </td>
              <td className="py-2.5 px-3 text-slate-500">
                <span>{exp.note ?? '—'}</span>
                {exp.externalEventId ? (
                  <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                    ({exp.externalEventId})
                  </span>
                ) : null}
              </td>
              <td className="py-2.5 pr-4 pl-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                {formatRub(exp.amountMinor)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-200 bg-slate-50/80 font-mono text-xs font-semibold tabular-nums text-slate-900">
          <tr>
            <td colSpan={6} className="py-3 pl-4 font-sans text-xs uppercase tracking-wider text-slate-500">
              Total Marketplace Fees
            </td>
            <td className="py-3 pr-4 pl-3 text-right">{formatRub(totalMinor)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}