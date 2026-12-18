'use client';

import { Layers, Receipt, ShoppingBag } from 'lucide-react';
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
  const tabs: Array<{
    id: LedgerTab;
    mobileLabel: string;
    desktopLabel: string;
    count: number;
    icon: React.ReactNode;
    helperText: string;
  }> = [
    {
      id: 'sales',
      mobileLabel: 'Sales & Profit',
      desktopLabel: 'Sales & Profit (FIFO Drill-Down)',
      count: data.salesLedger.length,
      icon: <ShoppingBag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />,
      helperText: 'Click any sale row to inspect exact FIFO cost batches',
    },
    {
      id: 'lots',
      mobileLabel: 'Receipts & Lots',
      desktopLabel: 'Receipts & Inventory Lots',
      count: data.inventoryLotsAsOf.length,
      icon: <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />,
      helperText: 'Lot balances reconcile directly to Capital in Stock KPI',
    },
    {
      id: 'expenses',
      mobileLabel: 'Expenses & Fees',
      desktopLabel: 'Expenses & Fee Ledger',
      count: data.expensesLedger.length,
      icon: <Receipt className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />,
      helperText: 'Direct sale deductions & SKU-level channel overhead',
    },
  ];

  const activeMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <section
      aria-label="Operations and Audit Ledger"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Attached Folder-Tab Category Header Strip */}
      <div className="relative bg-slate-100/75 px-2.5 pt-2.5 sm:px-4">
        {/* Continuous bottom border sitting behind tabs so active white tab masks it seamlessly */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-px bg-slate-200"
        />

        <div className="relative z-10 flex items-end justify-between gap-4">
          <div
            role="tablist"
            aria-label="Ledger categories"
            className="flex flex-nowrap items-end gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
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
                    'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-xl px-2.5 py-2 text-xs font-semibold tracking-tight transition-colors sm:gap-2 sm:px-4 sm:py-2.5 sm:text-[13px]',
                    active
                      ? 'border-x border-t border-b border-slate-200 border-b-white bg-white text-slate-900 shadow-[0_-1px_2px_rgba(15,23,42,0.03)]'
                      : 'border border-transparent text-slate-500 hover:bg-slate-200/60 hover:text-slate-800',
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="ledger-tab-top"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-3 top-0 h-[2px] rounded-b-full bg-slate-900"
                    />
                  ) : null}

                  <span
                    className={cn(
                      active ? 'text-slate-900' : 'text-slate-400',
                    )}
                  >
                    {tab.icon}
                  </span>

                  <span className="sm:hidden">{tab.mobileLabel}</span>
                  <span className="hidden sm:inline">{tab.desktopLabel}</span>

                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums',
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-200/80 text-slate-600',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="hidden pb-2.5 text-[11px] font-medium text-slate-500 lg:inline">
            {activeMeta.helperText}
          </span>
        </div>
      </div>

      {/* Subtle Mobile / Tablet Context Caption */}
      <div className="border-b border-slate-100 bg-white px-4 py-2 text-[11px] text-slate-500 lg:hidden">
        {activeMeta.helperText}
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