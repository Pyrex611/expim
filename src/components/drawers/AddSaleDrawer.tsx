'use client';

import { AlertCircle, CheckCircle2, Layers, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatRub } from '@/lib/domain/money';
import type {
  AnalyticsDashboardDTO,
  MarketplaceCode,
  SaleFifoPreviewDTO,
} from '@/lib/domain/types';
import { cn, formatDateShort } from '@/lib/utils';

interface AddSaleDrawerProps {
  products: AnalyticsDashboardDTO['catalog']['products'];
  onClose: () => void;
  onSuccess: (createdDate: string, message: string) => void;
}

export function AddSaleDrawer({
  products,
  onClose,
  onSuccess,
}: AddSaleDrawerProps) {
  const [soldAt, setSoldAt] = useState('2026-12-08');
  const [marketplaceCode, setMarketplaceCode] = useState<MarketplaceCode>('OZON');
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 1);
  const [quantity, setQuantity] = useState('1');
  const [unitPriceRub, setUnitPriceRub] = useState('1600');
  const [commissionRub, setCommissionRub] = useState('160');
  const [logisticsRub, setLogisticsRub] = useState('50');
  const [adsRub, setAdsRub] = useState('40');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedQty = Math.max(0, Math.floor(Number(quantity) || 0));
  const currentQueryKey =
    productId > 0 && /^\d{4}-\d{2}-\d{2}$/.test(soldAt) && parsedQty >= 1
      ? `${productId}|${soldAt}|${parsedQty}`
      : null;

  const [previewState, setPreviewState] = useState<{
    key: string;
    data: SaleFifoPreviewDTO;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose]);

  useEffect(() => {
    if (!currentQueryKey) return;
    let cancelled = false;
    const keySnapshot = currentQueryKey;

    const timer = setTimeout(() => {
      const qs = new URLSearchParams({
        productId: String(productId),
        soldAt,
        quantity: String(parsedQty),
      });
      void fetch(`/api/sales/preview?${qs.toString()}`, { cache: 'no-store' })
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as SaleFifoPreviewDTO;
        })
        .then((data) => {
          if (!cancelled && data) {
            setPreviewState({ key: keySnapshot, data });
          }
        })
        .catch(() => {
          // Non-blocking preview failure
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentQueryKey, productId, soldAt, parsedQty]);

  const activePreview =
    currentQueryKey && previewState?.key === currentQueryKey
      ? previewState.data
      : null;
  const isPreviewLoading =
    currentQueryKey !== null && previewState?.key !== currentQueryKey;

  const isBlockedByStock =
    activePreview !== null && activePreview.feasible === false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlockedByStock) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          soldAt,
          marketplaceCode,
          productId,
          quantity: Number(quantity),
          unitPriceRub,
          commissionRub: commissionRub.trim() || '0',
          logisticsRub: logisticsRub.trim() || '0',
          adsRub: adsRub.trim() || '0',
        }),
      });

      const body = (await response.json()) as {
        saleId?: number;
        cogsMinor?: number;
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMsg(body.error?.message ?? 'Failed to record sale.');
        setIsSubmitting(false);
        return;
      }

      onSuccess(
        soldAt,
        `Sale #${body.saleId ?? ''} recorded on ${marketplaceCode} (FIFO COGS: ${formatRub(body.cogsMinor ?? 0)}).`,
      );
    } catch {
      setErrorMsg('Network error while saving sale.');
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Add Sale"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="relative z-10 flex h-full w-full max-w-[480px] flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Record Marketplace Sale</h3>
            <p className="text-xs text-slate-500">
              Simulates chronological FIFO batch depletion before saving
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close sale drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between overflow-y-auto p-6">
          <div className="space-y-4">
            {errorMsg ? (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sale Date
                </label>
                <input
                  type="date"
                  required
                  value={soldAt}
                  onChange={(e) => setSoldAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Marketplace
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  {(['OZON', 'WB'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setMarketplaceCode(code)}
                      className={cn(
                        'rounded-md py-1.5 text-xs font-semibold transition-colors',
                        marketplaceCode === code
                          ? code === 'OZON'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-purple-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      {code === 'OZON' ? 'Ozon' : 'Wildberries'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Product SKU
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.internalSku})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Qty
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Selling Unit Price (₽)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={unitPriceRub}
                onChange={(e) => setUnitPriceRub(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-slate-900"
              />
            </div>

            {/* Live FIFO Batch Preview */}
            <div
              aria-live="polite"
              className={cn(
                'rounded-xl border p-3.5 text-xs',
                isPreviewLoading
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : isBlockedByStock
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
              )}
            >
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  Live FIFO Allocation Simulation
                </span>
                {activePreview ? (
                  activePreview.feasible ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      COGS: {formatRub(activePreview.estimatedCogsMinor)}
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] text-red-700">
                      Blocked
                    </span>
                  )
                ) : null}
              </div>

              {isPreviewLoading ? (
                <p className="mt-2 text-[11px] text-slate-500">
                  Simulating chronological warehouse lots…
                </p>
              ) : activePreview ? (
                activePreview.feasible ? (
                  <ul className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                    {activePreview.allocations.map((a) => (
                      <li key={a.lotId} className="flex justify-between">
                        <span>
                          Lot #{a.lotId} ({formatDateShort(a.lotReceivedAt)}):{' '}
                          {a.quantityTaken}u × {formatRub(a.unitCostMinor)}
                        </span>
                        <span className="font-semibold">
                          {formatRub(a.subtotalMinor)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[11px] text-red-700">
                    {activePreview.errorMessage}
                  </p>
                )
              ) : null}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Linked Marketplace Expenses (Optional)
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600">
                    Commission (₽)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={commissionRub}
                    onChange={(e) => setCommissionRub(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600">
                    Logistics (₽)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={logisticsRub}
                    onChange={(e) => setLogisticsRub(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600">
                    Advertising (₽)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={adsRub}
                    onChange={(e) => setAdsRub(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isBlockedByStock}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSubmitting ? 'Allocating FIFO…' : 'Confirm Sale'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}