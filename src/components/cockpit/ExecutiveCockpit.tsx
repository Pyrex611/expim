'use client';

import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AddReceiptDrawer } from '@/components/drawers/AddReceiptDrawer';
import { AddSaleDrawer } from '@/components/drawers/AddSaleDrawer';
import {
  OperationsLedger,
  type LedgerTab,
} from '@/components/ledger/OperationsLedger';
import { SkeletonCockpit } from '@/components/ui/SkeletonCockpit';
import type {
  AnalyticsDashboardDTO,
  MarketplaceFilter,
  MockSyncResultDTO,
} from '@/lib/domain/types';
import { CommandBar } from './CommandBar';
import { CommandPalette } from './CommandPalette';
import { ExpenseBreakdownPanel } from './ExpenseBreakdownPanel';
import { InsightsBanner } from './InsightsBanner';
import { KpiStrip } from './KpiStrip';
import { UnitEconomicsPanel } from './UnitEconomicsPanel';

interface ExecutiveCockpitProps {
  initialData: AnalyticsDashboardDTO;
}

export function ExecutiveCockpit({ initialData }: ExecutiveCockpitProps) {
  const [data, setData] = useState<AnalyticsDashboardDTO>(initialData);
  const [dateFrom, setDateFrom] = useState(initialData.meta.dateFrom);
  const [dateTo, setDateTo] = useState(initialData.meta.dateTo);
  const [marketplace, setMarketplace] = useState<MarketplaceFilter>(
    initialData.meta.marketplace,
  );
  const [activeTab, setActiveTab] = useState<LedgerTab>('sales');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [receiptDrawerOpen, setReceiptDrawerOpen] = useState(false);
  const [saleDrawerOpen, setSaleDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const fetchAnalytics = useCallback(
    async (nextFrom: string, nextTo: string, nextMkt: MarketplaceFilter) => {
      setIsRefreshing(true);
      try {
        const qs = new URLSearchParams({
          from: nextFrom,
          to: nextTo,
          marketplace: nextMkt,
        });
        const res = await fetch(`/api/analytics?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error('Failed to load analytics');
        }
        const payload = (await res.json()) as AnalyticsDashboardDTO;
        setData(payload);
      } catch {
        toast.error('Unable to refresh analytics dashboard.');
      } finally {
        setIsRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (receiptDrawerOpen || saleDrawerOpen) return;
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receiptDrawerOpen, saleDrawerOpen]);

  const handlePeriodChange = (from: string, to: string) => {
    setDateFrom(from);
    setDateTo(to);
    void fetchAnalytics(from, to, marketplace);
  };

  const handleMarketplaceChange = (mkt: MarketplaceFilter) => {
    setMarketplace(mkt);
    void fetchAnalytics(dateFrom, dateTo, mkt);
  };

  const handleResetFilters = () => {
    const defaultFrom = '2026-12-01';
    const defaultTo = '2026-12-31';
    setDateFrom(defaultFrom);
    setDateTo(defaultTo);
    setMarketplace('ALL');
    void fetchAnalytics(defaultFrom, defaultTo, 'ALL');
  };

  const handleSyncMock = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/sync/mock', { method: 'POST' });
      const summary = (await res.json()) as MockSyncResultDTO;
      if (!res.ok) {
        toast.error('Mock marketplace sync failed.');
        return;
      }

      if (summary.inserted === 0 && summary.skippedIdempotent > 0) {
        toast.info(
          `Already synced: ${summary.skippedIdempotent} marketplace events verified idempotent.`,
        );
      } else if (summary.quarantined.length > 0) {
        toast.warning(
          `Synced ${summary.inserted} sale(s); ${summary.quarantined.length} quarantined due to stock shortage.`,
        );
      } else {
        toast.success(
          `Synced ${summary.inserted} marketplace sale(s) via Ozon & WB connectors.`,
        );
      }

      await fetchAnalytics(dateFrom, dateTo, marketplace);
    } catch {
      toast.error('Network error while syncing mock marketplaces.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      const res = await fetch('/api/admin/reset', { method: 'POST' });
      if (!res.ok) {
        toast.error('Failed to restore demo baseline.');
        return;
      }
      toast.success('Demo dataset restored to exact baseline (1,610 ₽ profit / 2,800 ₽ stock).');
      await fetchAnalytics(dateFrom, dateTo, marketplace);
    } catch {
      toast.error('Network error while resetting demo dataset.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleMutationSuccess = async (createdDate: string, message: string) => {
    setReceiptDrawerOpen(false);
    setSaleDrawerOpen(false);

    const isOutsidePeriod = createdDate < dateFrom || createdDate > dateTo;
    if (isOutsidePeriod) {
      toast.success(message, {
        action: {
          label: `Include ${createdDate}`,
          onClick: () => {
            const nextFrom = createdDate < dateFrom ? createdDate : dateFrom;
            const nextTo = createdDate > dateTo ? createdDate : dateTo;
            handlePeriodChange(nextFrom, nextTo);
          },
        },
      });
    } else {
      toast.success(message);
    }

    await fetchAnalytics(dateFrom, dateTo, marketplace);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <CommandBar
        dateFrom={dateFrom}
        dateTo={dateTo}
        marketplace={marketplace}
        storageMode={data.meta.storageMode}
        isPersistent={data.meta.isPersistent}
        isRefreshing={isRefreshing}
        isSyncing={isSyncing}
        isResetting={isResetting}
        onPeriodChange={handlePeriodChange}
        onMarketplaceChange={handleMarketplaceChange}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onSyncMock={() => void handleSyncMock()}
        onResetDemo={() => void handleResetDemo()}
        onOpenReceiptDrawer={() => setReceiptDrawerOpen(true)}
        onOpenSaleDrawer={() => setSaleDrawerOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {!data ? (
          <SkeletonCockpit />
        ) : (
          <>
            <KpiStrip data={data} />

            <InsightsBanner insights={data.insights} />

            <section
              aria-label="Unit Economics and Expense Leakage"
              className="grid grid-cols-1 gap-4 lg:grid-cols-12"
            >
              <UnitEconomicsPanel
                metrics={data.productMarketplaceMatrix}
                onResetFilters={handleResetFilters}
              />
              <ExpenseBreakdownPanel kpis={data.kpis} />
            </section>

            <OperationsLedger
              activeTab={activeTab}
              onTabChange={setActiveTab}
              data={data}
              onResetFilters={handleResetFilters}
            />

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 pb-6 text-[11px] text-slate-500">
              <span>
                EXPIM Management Analytics Prototype · Chronological FIFO Ledger &amp; Dual-Engine SQL (PostgreSQL 16 + SQLite)
              </span>
              <span className="font-mono text-slate-400">
                Press ⌘K / Ctrl+K for Quick Actions
              </span>
            </footer>
          </>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenReceipt={() => setReceiptDrawerOpen(true)}
        onOpenSale={() => setSaleDrawerOpen(true)}
        onSyncMock={() => void handleSyncMock()}
        onResetDemo={() => void handleResetDemo()}
        onSetChannel={handleMarketplaceChange}
        onSetPeriod={handlePeriodChange}
        onSelectTab={setActiveTab}
      />

      <AnimatePresence>
        {receiptDrawerOpen ? (
          <AddReceiptDrawer
            key="receipt-drawer"
            products={data.catalog.products}
            onClose={() => setReceiptDrawerOpen(false)}
            onSuccess={(createdDate, msg) =>
              void handleMutationSuccess(createdDate, msg)
            }
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {saleDrawerOpen ? (
          <AddSaleDrawer
            key="sale-drawer"
            products={data.catalog.products}
            onClose={() => setSaleDrawerOpen(false)}
            onSuccess={(createdDate, msg) =>
              void handleMutationSuccess(createdDate, msg)
            }
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}