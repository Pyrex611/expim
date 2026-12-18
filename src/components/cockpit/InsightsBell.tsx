'use client';

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { ExecutiveInsight } from '@/lib/domain/types';
import { cn } from '@/lib/utils';

interface InsightsBellProps {
  insights: ExecutiveInsight[];
  onNavigateToLots: () => void;
}

export function InsightsBell({
  insights,
  onNavigateToLots,
}: InsightsBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const hasCritical = insights.some((i) => i.severity === 'critical');
  const hasWarning = insights.some((i) => i.severity === 'warning');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Executive signals and alerts (${insights.length})`}
        title="Executive Signals & Alerts"
        className={cn(
          'relative inline-flex items-center justify-center rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
          open
            ? 'border-slate-900 bg-slate-900 text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
        )}
      >
        <Bell className="h-3.5 w-3.5" strokeWidth={1.85} />
        {insights.length > 0 ? (
          <span
            className={cn(
              'ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold tabular-nums',
              open
                ? 'bg-white text-slate-900'
                : hasCritical
                  ? 'bg-red-100 text-red-700'
                  : hasWarning
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-700',
            )}
          >
            {insights.length}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            role="region"
            aria-label="Executive signals list"
            className="fixed inset-x-4 top-14 z-50 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[390px]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Executive Signals &amp; Alerts
                </h3>
                <p className="text-[11px] text-slate-500">
                  Automated inventory, margin &amp; cost-driver checks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {insights.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No active threshold alerts for the current filter window.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {insights.map((insight) => {
                  const tone = {
                    critical: {
                      wrap: 'border-red-200 bg-red-50/70 text-red-950',
                      icon: (
                        <AlertTriangle
                          className="h-4 w-4 text-red-600"
                          strokeWidth={1.75}
                        />
                      ),
                    },
                    warning: {
                      wrap: 'border-amber-200 bg-amber-50/70 text-amber-950',
                      icon: (
                        <AlertTriangle
                          className="h-4 w-4 text-amber-600"
                          strokeWidth={1.75}
                        />
                      ),
                    },
                    info: {
                      wrap: 'border-blue-200 bg-blue-50/60 text-slate-900',
                      icon: (
                        <Info
                          className="h-4 w-4 text-blue-600"
                          strokeWidth={1.75}
                        />
                      ),
                    },
                    positive: {
                      wrap: 'border-emerald-200 bg-emerald-50/60 text-emerald-950',
                      icon: (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600"
                          strokeWidth={1.75}
                        />
                      ),
                    },
                  }[insight.severity];

                  const isStockAlert =
                    insight.id.startsWith('low-stock') ||
                    insight.id.startsWith('stockout');

                  return (
                    <div
                      key={insight.id}
                      className={cn(
                        'rounded-xl border px-3 py-2.5',
                        tone.wrap,
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 shrink-0">{tone.icon}</div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold">
                            {insight.title}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed opacity-85">
                            {insight.description}
                          </p>
                          {isStockAlert ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpen(false);
                                onNavigateToLots();
                              }}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold underline decoration-current/40 underline-offset-2 hover:opacity-80"
                            >
                              Inspect Inventory Lots
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}