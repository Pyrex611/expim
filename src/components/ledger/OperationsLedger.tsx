'use client';

import { motion } from 'motion/react';
import type { AnalyticsDashboardDTO } from '@/lib/domain/types';
import { cn } from '@/lib/utils';
import { ExpensesTable } from './ExpensesTable';
import { InventoryLotsTable } from './InventoryLotsTable';
import { SalesProfitTable } from './SalesProfitTable';

export type LedgerTab = 'sales' | 'lots' | 'expenses';

interface OperationsLedgerProps {
  activeTab: LedgerTab;
  onTabChange: (tab: LedgerTab) => void;
  data: AnalyticsDashboardDTO;
  onResetFilters: () => void;
}

export function OperationsLedger({
  activeTab,
  onTabChange,
  data,
  onResetFilters,
}: OperationsLedgerProps) {
  const tabs: Array<{ id: LedgerTab; label: string; count: number }> = [
    {
      id: 'sales',
      label: 'Sales & Profit (FIFO Drill-Down)',
      count: data.salesLedger.length,
    },
    {
      id: 'lots',
      label: 'Receipts & Inventory Lots',
      count: data.inventoryLotsAsOf.length,
    },
    {
      id: 'expenses',
      label: 'Expenses & Fee Ledger',
      count: data.expensesLedger.length,
    },
  ];

  return (
    <section
      aria-label="Operations and Audit Ledger"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 pt-3">
        <div className="flex flex-wrap items-center gap-1" role="tablist">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  'relative flex items-center gap-2 px-3 pb-3 pt-1 text-xs font-semibold transition-colors',
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {tab.count}
                </span>
                {active ? (
                  <motion.div
                    layoutId="ledger-tab-indicator"
                    transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <span className="pb-2.5 text-[11px] text-slate-400">
          {activeTab === 'sales'
            ? 'Click any sale row to inspect exact FIFO cost batches'
            : activeTab === 'lots'
              ? 'Balances match Capital in Stock KPI as of end date'
              : 'Direct sale charges & SKU-level channel overhead'}
        </span>
      </div>

      <div>
        {activeTab === 'sales' ? (
          <SalesProfitTable
            sales={data.salesLedger}
            unattributedExpensesMinor={data.kpis.unattributedExpensesMinor}
            totalNetProfitMinor={data.kpis.netProfitMinor}
            onResetFilters={onResetFilters}
          />
        ) : activeTab === 'lots' ? (
          <InventoryLotsTable
            lots={data.inventoryLotsAsOf}
            stockAsOfDate={data.meta.stockAsOfDate}
          />
        ) : (
          <ExpensesTable
            expenses={data.expensesLedger}
            onResetFilters={onResetFilters}
          />
        )}
      </div>
    </section>
  );
}