'use client';

import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

const emptySubscribe = () => () => {};

export function MountedChartShell({
  heightClass = 'h-[300px]',
  children,
}: {
  heightClass?: string;
  children: React.ReactNode;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!isClient) {
    return (
      <div
        className={cn(
          'w-full animate-pulse rounded-xl bg-slate-100/80',
          heightClass,
        )}
      />
    );
  }

  return <div className={cn('w-full', heightClass)}>{children}</div>;
}