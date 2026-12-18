'use client';

import {
  Calendar,
  Command,
  Database,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { ExecutiveInsight, MarketplaceFilter } from '@/lib/domain/types';
import { cn, formatDateCompact } from '@/lib/utils';
import { InsightsBell } from './InsightsBell';

export interface PeriodPreset {
  id: string;
  label: string;
  from: string;
  to: string;
}

export const PERIOD_PRESETS: PeriodPreset[] = [
  { id: 'dec-all', label: 'Dec 2026', from: '2026-12-01', to: '2026-12-31' },
  { id: 'baseline', label: 'Dec 1–7', from: '2026-12-01', to: '2026-12-07' },
  { id: 'early', label: 'Dec 1–5', from: '2026-12-01', to: '2026-12-05' },
  { id: 'late', label: 'Dec 6–7', from: '2026-12-06', to: '2026-12-07' },
];

interface CommandBarProps {
  dateFrom: string;
  dateTo: string;
  marketplace: MarketplaceFilter;
  storageMode: string;
  isPersistent: boolean;
  isRefreshing: boolean;
  isSyncing: boolean;
  isResetting: boolean;
  insights: ExecutiveInsight[];
  onPeriodChange: (from: string, to: string) => void;
  onMarketplaceChange: (mkt: MarketplaceFilter) => void;
  onOpenCommandPalette: () => void;
  onSyncMock: () => void;
  onResetDemo: () => void;
  onOpenReceiptDrawer: () => void;
  onOpenSaleDrawer: () => void;
  onNavigateToLots: () => void;
}

export function CommandBar({
  dateFrom,
  dateTo,
  marketplace,
  storageMode,
  isPersistent,
  isRefreshing,
  isSyncing,
  isResetting,
  insights,
  onPeriodChange,
  onMarketplaceChange,
  onOpenCommandPalette,
  onSyncMock,
  onResetDemo,
  onOpenReceiptDrawer,
  onOpenSaleDrawer,
  onNavigateToLots,
}: CommandBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const channels: Array<{ value: MarketplaceFilter; label: string }> = [
    { value: 'ALL', label: 'All Channels' },
    { value: 'OZON', label: 'Ozon' },
    { value: 'WB', label: 'WB' },
  ];

  const badgeText = isPersistent ? 'Live PostgreSQL' : 'Prototype · SQLite';
  const isCustomPeriod = dateFrom !== '2026-12-01' || dateTo !== '2026-12-31';
  const activeFilterCount =
    (isCustomPeriod ? 1 : 0) + (marketplace !== 'ALL' ? 1 : 0);

  const activePreset = PERIOD_PRESETS.find(
    (p) => p.from === dateFrom && p.to === dateTo,
  );
  const filterSummary = activePreset
    ? activePreset.label
    : `${formatDateCompact(dateFrom)} – ${formatDateCompact(dateTo)}`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 py-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs sm:h-9 sm:w-9">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 17l5-5 4 3 7-8" />
                <path d="M16 7h4v4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-slate-900">
                  EXPIM Analytics
                </span>
                <span
                  className={cn(
                    'hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium lg:inline-flex',
                    isPersistent
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600',
                  )}
                  title={`${storageMode} — PostgreSQL production cutover ready via DATABASE_URL`}
                >
                  <Database className="h-2.5 w-2.5" strokeWidth={2} />
                  {badgeText}
                </span>
                {isRefreshing ? (
                  <span
                    className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-600"
                    aria-label="Refreshing metrics"
                  />
                ) : null}
              </div>
              <p className="text-[11px] text-slate-500">
                Unit Economics &amp; FIFO Inventory Cockpit
              </p>
            </div>
          </div>

          {/* Right Controls: Filter Icon + Notification Bell + Quick Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-label="Toggle period and marketplace filters"
              title="Filter by period and marketplace"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                filtersOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : activeFilterCount > 0
                    ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100/70'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span className="hidden xl:inline">{filterSummary}</span>
              {activeFilterCount > 0 ? (
                <span
                  className={cn(
                    'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold',
                    filtersOpen
                      ? 'bg-white text-slate-900'
                      : 'bg-blue-600 text-white',
                  )}
                >
                  {activeFilterCount}
                </span>
              ) : null}
            </button>

            <InsightsBell
              insights={insights}
              onNavigateToLots={onNavigateToLots}
            />

            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 md:inline-flex"
              title="Quick Command Palette (Ctrl+K / ⌘K)"
            >
              <Command className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              <kbd className="font-mono text-[10px] text-slate-500">⌘K</kbd>
            </button>

            <div className="hidden h-4 w-px bg-slate-200 sm:block" />

            <button
              type="button"
              onClick={onResetDemo}
              disabled={isResetting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 sm:px-2.5"
              title="Restore exact assignment baseline dataset"
            >
              <RotateCcw
                className={cn('h-3.5 w-3.5', isResetting && 'animate-spin')}
                strokeWidth={1.75}
              />
              <span className="hidden md:inline">Reset</span>
            </button>

            {/* Desktop Primary Write & Sync Buttons */}
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={onSyncMock}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                title="Simulate Ozon & Wildberries API pull"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5 text-slate-500', isSyncing && 'animate-spin')}
                  strokeWidth={1.75}
                />
                {isSyncing ? 'Syncing…' : 'Sync Mock API'}
              </button>

              <button
                type="button"
                onClick={onOpenReceiptDrawer}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Receipt
              </button>

              <button
                type="button"
                onClick={onOpenSaleDrawer}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Sale
              </button>
            </div>
          </div>

          {/* Mobile Action Bar (Clean 3-Column Row) */}
          <div className="grid w-full grid-cols-3 gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={onSyncMock}
              disabled={isSyncing}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5 text-slate-500', isSyncing && 'animate-spin')}
                strokeWidth={1.75}
              />
              {isSyncing ? 'Sync…' : 'Sync API'}
            </button>

            <button
              type="button"
              onClick={onOpenReceiptDrawer}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Receipt
            </button>

            <button
              type="button"
              onClick={onOpenSaleDrawer}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Sale
            </button>
          </div>
        </div>

        {/* Collapsible Filter Ribbon (Toggled by Filter Icon) */}
        <AnimatePresence initial={false}>
          {filtersOpen ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-t border-slate-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
                    {PERIOD_PRESETS.map((preset) => {
                      const active = dateFrom === preset.from && dateTo === preset.to;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onPeriodChange(preset.from, preset.to)}
                          className={cn(
                            'whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors sm:text-xs',
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900',
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">
                    <Calendar
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      strokeWidth={1.75}
                    />
                    <input
                      type="date"
                      aria-label="Period start date"
                      value={dateFrom}
                      max={dateTo}
                      onChange={(e) => {
                        if (e.target.value) onPeriodChange(e.target.value, dateTo);
                      }}
                      className="w-[112px] bg-transparent font-mono text-[11px] tabular-nums text-slate-800 outline-none sm:w-[118px] sm:text-xs"
                    />
                    <span className="text-slate-400">→</span>
                    <input
                      type="date"
                      aria-label="Period end date"
                      value={dateTo}
                      min={dateFrom}
                      onChange={(e) => {
                        if (e.target.value) onPeriodChange(dateFrom, e.target.value);
                      }}
                      className="w-[112px] bg-transparent font-mono text-[11px] tabular-nums text-slate-800 outline-none sm:w-[118px] sm:text-xs"
                    />
                  </div>
                </div>

                <div
                  className="relative flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
                  role="group"
                  aria-label="Filter by marketplace"
                >
                  {channels.map((ch) => {
                    const active = marketplace === ch.value;
                    return (
                      <button
                        key={ch.value}
                        type="button"
                        onClick={() => onMarketplaceChange(ch.value)}
                        className={cn(
                          'relative z-10 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors sm:text-xs',
                          active
                            ? 'text-slate-900'
                            : 'text-slate-600 hover:text-slate-900',
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="channel-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 450,
                              damping: 35,
                            }}
                            className="absolute inset-0 -z-10 rounded-md bg-white shadow-xs"
                          />
                        ) : null}
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </header>
  );
}