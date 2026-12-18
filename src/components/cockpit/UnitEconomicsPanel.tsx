'use client';

import { BarChart3, Table2 } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChannelBadge } from '@/components/ui/ChannelBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatPct, formatRub } from '@/lib/domain/money';
import type { MarketplaceCode, ProductMarketplaceMetric } from '@/lib/domain/types';
import { cn } from '@/lib/utils';
import { MountedChartShell } from './MountedChartShell';

interface UnitEconomicsPanelProps {
  metrics: ProductMarketplaceMetric[];
  onResetFilters: () => void;
}

interface ChartItem {
  label: string;
  productName: string;
  marketplaceCode: MarketplaceCode;
  revenueRub: number;
  cogsRub: number;
  expensesRub: number;
  netProfitRub: number;
  revenueMinor: number;
  cogsMinor: number;
  expensesMinor: number;
  netProfitMinor: number;
  marginPct: number | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartItem }>;
}

function CustomUnitEconomicsTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0].payload;

  return (
    <div className="min-w-[225px] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <span className="text-xs font-semibold text-slate-900">{item.productName}</span>
        <ChannelBadge code={item.marketplaceCode} />
      </div>
      <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between text-slate-600">
          <span>Net Revenue</span>
          <span className="font-semibold text-slate-900">
            {formatRub(item.revenueMinor)}
          </span>
        </div>
        <div className="flex justify-between text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-slate-500" />
            FIFO COGS
          </span>
          <span>{formatRub(item.cogsMinor)}</span>
        </div>
        <div className="flex justify-between text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-amber-500" />
            Marketplace Fees
          </span>
          <span>{formatRub(item.expensesMinor)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold">
          <span className="flex items-center gap-1.5 text-slate-800">
            <span
              className={cn(
                'h-2 w-2 rounded-xs',
                item.netProfitMinor >= 0 ? 'bg-emerald-500' : 'bg-red-500',
              )}
            />
            Net Profit
          </span>
          <span
            className={
              item.netProfitMinor >= 0 ? 'text-emerald-700' : 'text-red-600'
            }
          >
            {formatRub(item.netProfitMinor)} ({formatPct(item.marginPct)})
          </span>
        </div>
      </div>
    </div>
  );
}

export function UnitEconomicsPanel({
  metrics,
  onResetFilters,
}: UnitEconomicsPanelProps) {
  const [viewMode, setViewMode] = useState<'chart' | 'matrix'>('chart');

  const chartData: ChartItem[] = metrics.map((m) => {
    const channelLabel = m.marketplaceCode === 'OZON' ? 'Ozon' : 'WB';
    const shortName =
      m.productName.length > 14 ? `${m.productName.slice(0, 14)}…` : m.productName;
    return {
      label: `${shortName} · ${channelLabel}`,
      productName: m.productName,
      marketplaceCode: m.marketplaceCode,
      revenueRub: m.netRevenueMinor / 100,
      cogsRub: m.cogsMinor / 100,
      expensesRub: m.totalExpensesMinor / 100,
      netProfitRub: Math.max(0, m.netProfitMinor / 100),
      revenueMinor: m.netRevenueMinor,
      cogsMinor: m.cogsMinor,
      expensesMinor: m.totalExpensesMinor,
      netProfitMinor: m.netProfitMinor,
      marginPct: m.marginPct,
    };
  });

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 lg:col-span-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Unit Economics by Product &amp; Channel
          </h2>
          <p className="text-xs text-slate-500">
            Revenue stack decomposed into FIFO COGS, channel fees, and net profit
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('chart')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'chart'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} />
            Chart
          </button>
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'matrix'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <Table2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            Matrix
          </button>
        </div>
      </div>

      {metrics.length === 0 ? (
        <EmptyState
          title="No channel activity in selected range"
          description="Try broadening your period filter or switching back to All Channels."
          actionLabel="Reset Filters"
          onAction={onResetFilters}
        />
      ) : viewMode === 'chart' ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-500" />
              FIFO COGS
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Marketplace Fees
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Net Profit
            </span>
          </div>

          <MountedChartShell heightClass="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                barSize={52}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) => `${val.toLocaleString('en-US')} ₽`}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                  content={<CustomUnitEconomicsTooltip />}
                />
                <Bar dataKey="cogsRub" stackId="unit" fill="#64748B" radius={[0, 0, 4, 4]} />
                <Bar dataKey="expensesRub" stackId="unit" fill="#F59E0B" />
                <Bar
                  dataKey="netProfitRub"
                  stackId="unit"
                  fill="#10B981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </MountedChartShell>
        </>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 px-2">Channel</th>
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">Revenue</th>
                <th className="py-2 px-2 text-right">COGS</th>
                <th className="py-2 px-2 text-right">Fees</th>
                <th className="py-2 px-2 text-right">Profit</th>
                <th className="py-2 pl-2 text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.map((row) => (
                <tr
                  key={`${row.productId}-${row.marketplaceCode}`}
                  className="hover:bg-slate-50/70"
                >
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {row.productName}
                  </td>
                  <td className="py-2.5 px-2">
                    <ChannelBadge code={row.marketplaceCode} />
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {row.unitsSold}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                    {formatRub(row.netRevenueMinor)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {formatRub(row.cogsMinor)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {formatRub(row.totalExpensesMinor)}
                  </td>
                  <td
                    className={cn(
                      'py-2.5 px-2 text-right font-mono font-semibold tabular-nums',
                      row.netProfitMinor >= 0 ? 'text-emerald-700' : 'text-red-600',
                    )}
                  >
                    {formatRub(row.netProfitMinor)}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-700">
                    {formatPct(row.marginPct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}