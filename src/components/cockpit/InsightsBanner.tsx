import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import type { ExecutiveInsight } from '@/lib/domain/types';
import { cn } from '@/lib/utils';

export function InsightsBanner({ insights }: { insights: ExecutiveInsight[] }) {
  if (insights.length === 0) return null;

  return (
    <section
      aria-label="Executive Insights"
      className="grid grid-cols-1 gap-3 md:grid-cols-3"
    >
      {insights.map((insight) => {
        const styleMap = {
          critical: {
            wrap: 'border-red-200 bg-red-50/70 text-red-950',
            icon: <AlertTriangle className="h-4 w-4 text-red-600" strokeWidth={1.75} />,
          },
          warning: {
            wrap: 'border-amber-200 bg-amber-50/70 text-amber-950',
            icon: <AlertTriangle className="h-4 w-4 text-amber-600" strokeWidth={1.75} />,
          },
          info: {
            wrap: 'border-blue-200 bg-blue-50/60 text-slate-900',
            icon: <Info className="h-4 w-4 text-blue-600" strokeWidth={1.75} />,
          },
          positive: {
            wrap: 'border-emerald-200 bg-emerald-50/60 text-emerald-950',
            icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />,
          },
        }[insight.severity];

        return (
          <div
            key={insight.id}
            className={cn(
              'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5',
              styleMap.wrap,
            )}
          >
            <div className="mt-0.5 shrink-0">{styleMap.icon}</div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span>{insight.title}</span>
                <Sparkles className="h-3 w-3 opacity-40" />
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">
                {insight.description}
              </p>
            </div>
          </div>
        );
      })}
    </section>
  );
}