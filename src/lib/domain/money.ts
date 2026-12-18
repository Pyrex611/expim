import type { MoneyMinor } from './types';

const RUB_INPUT_REGEX = /^\d+(?:\.\d{1,2})?$/;

/**
 * Converts user-entered Rubles (e.g., "1500", "800.50", "800,50")
 * into exact integer kopecks without binary floating-point drift.
 */
export function rublesInputToMinor(input: string | number): MoneyMinor {
  const normalized = String(input).trim().replace(/\s+/g, '').replace(',', '.');
  if (!RUB_INPUT_REGEX.test(normalized)) {
    throw new Error(`Invalid monetary amount: "${input}"`);
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid monetary amount: "${input}"`);
  }
  return Math.round(value * 100);
}

/**
 * Formats integer kopecks into clean Russian executive currency display (e.g., "1,610 ₽" or "1,610.50 ₽").
 */
export function formatRub(minor: MoneyMinor): string {
  const sign = minor < 0 ? '-' : '';
  const absMinor = Math.abs(minor);
  const hasKopecks = absMinor % 100 !== 0;
  const rubles = absMinor / 100;

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasKopecks ? 2 : 0,
    maximumFractionDigits: hasKopecks ? 2 : 0,
  }).format(rubles);

  return `${sign}${formatted} ₽`;
}

export function formatPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) {
    return '—';
  }
  return `${pct.toFixed(1)}%`;
}

export function safeMarginPct(
  profitMinor: MoneyMinor,
  revenueMinor: MoneyMinor,
): number | null {
  if (revenueMinor <= 0) {
    return null;
  }
  return Math.round(((profitMinor * 100) / revenueMinor) * 10) / 10;
}