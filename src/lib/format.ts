import { CURRENCIES } from './validation';
import type { CurrencyCode } from './types';

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR', compact = false): string {
  const meta = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : amount % 1 === 0 ? 0 : 2,
      minimumFractionDigits: compact ? 0 : amount % 1 === 0 ? 0 : 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${meta.symbol}${amount.toFixed(2)}`;
  }
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (m > 0) {
    return s > 0 && m < 5 ? `${m}m ${s}s` : `${m}m`;
  }
  return `${s}s`;
}

export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) {
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function formatHoursDecimal(seconds: number): string {
  const hours = Math.max(0, seconds) / 3600;
  return `${hours.toFixed(1)}h`;
}

export function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
