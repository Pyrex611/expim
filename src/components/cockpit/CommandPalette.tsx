'use client';

import { Command } from 'cmdk';
import {
  Calendar,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import type { MarketplaceFilter } from '@/lib/domain/types';
import { PERIOD_PRESETS } from './CommandBar';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenReceipt: () => void;
  onOpenSale: () => void;
  onSyncMock: () => void;
  onResetDemo: () => void;
  onSetChannel: (mkt: MarketplaceFilter) => void;
  onSetPeriod: (from: string, to: string) => void;
  onSelectTab: (tab: 'sales' | 'lots' | 'expenses') => void;
}

export function CommandPalette({
  open,
  onClose,
  onOpenReceipt,
  onOpenSale,
  onSyncMock,
  onResetDemo,
  onSetChannel,
  onSetPeriod,
  onSelectTab,
}: CommandPaletteProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const runAndClose = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick command palette"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -8 }}
            transition={{ duration: 0.14 }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl mx-4"
          >
            <Command label="Executive Command Palette">
              <div className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
                <Search className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                <Command.Input
                  autoFocus
                  placeholder="Jump to action, channel filter, period, or ledger tab…"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                />
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                  ESC
                </kbd>
              </div>

              <Command.List className="max-h-80 overflow-y-auto p-2 text-xs">
                <Command.Empty className="py-6 text-center text-xs text-slate-500">
                  No matching commands found.
                </Command.Empty>

                <Command.Group
                  heading="Operations"
                  className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  <Command.Item
                    onSelect={() => runAndClose(onOpenSale)}
                    className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100 data-[selected=true]:text-slate-900"
                  >
                    <ShoppingBag className="h-4 w-4 text-slate-500" />
                    Add New Sale (with Live FIFO Preview)
                  </Command.Item>
                  <Command.Item
                    onSelect={() => runAndClose(onOpenReceipt)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100 data-[selected=true]:text-slate-900"
                  >
                    <Plus className="h-4 w-4 text-slate-500" />
                    Add Goods Receipt Batch
                  </Command.Item>
                  <Command.Item
                    onSelect={() => runAndClose(onSyncMock)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100 data-[selected=true]:text-slate-900"
                  >
                    <RefreshCw className="h-4 w-4 text-slate-500" />
                    Sync Mock Ozon &amp; Wildberries API
                  </Command.Item>
                  <Command.Item
                    onSelect={() => runAndClose(onResetDemo)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100 data-[selected=true]:text-slate-900"
                  >
                    <RotateCcw className="h-4 w-4 text-slate-500" />
                    Reset Baseline Demo Dataset
                  </Command.Item>
                </Command.Group>

                <Command.Group
                  heading="Channel Filters"
                  className="mt-2 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  <Command.Item
                    onSelect={() => runAndClose(() => onSetChannel('ALL'))}
                    className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100"
                  >
                    Filter: All Marketplaces
                  </Command.Item>
                  <Command.Item
                    onSelect={() => runAndClose(() => onSetChannel('OZON'))}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-blue-700 data-[selected=true]:bg-blue-50"
                  >
                    Filter: Ozon Only
                  </Command.Item>
                  <Command.Item
                    onSelect={() => runAndClose(() => onSetChannel('WB'))}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-purple-700 data-[selected=true]:bg-purple-50"
                  >
                    Filter: Wildberries Only
                  </Command.Item>
                </Command.Group>

                <Command.Group
                  heading="Date Presets & Ledger Views"
                  className="mt-2 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  {PERIOD_PRESETS.map((preset) => (
                    <Command.Item
                      key={preset.id}
                      onSelect={() =>
                        runAndClose(() => onSetPeriod(preset.from, preset.to))
                      }
                      className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100"
                    >
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Period: {preset.label} ({preset.from} → {preset.to})
                    </Command.Item>
                  ))}
                  <Command.Item
                    onSelect={() => runAndClose(() => onSelectTab('lots'))}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 data-[selected=true]:bg-slate-100"
                  >
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    Inspect Tab: Inventory Lots (FIFO Layers)
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}