import type { MarketplaceCode } from '@/lib/domain/types';
import { cn } from '@/lib/utils';

interface ChannelBadgeProps {
  code: MarketplaceCode;
  size?: 'sm' | 'md';
}

export function ChannelBadge({ code, size = 'sm' }: ChannelBadgeProps) {
  const isOzon = code === 'OZON';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium tracking-tight',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs',
        isOzon
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-purple-200 bg-purple-50 text-purple-700',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          isOzon ? 'bg-blue-600' : 'bg-purple-600',
        )}
      />
      {isOzon ? 'Ozon' : 'Wildberries'}
    </span>
  );
}