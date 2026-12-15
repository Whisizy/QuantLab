import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { PeriodKey } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatCurrency(value: number, digits = 2, currency = 'USD'): string {
  if (!Number.isFinite(value)) return '—';
  const symbol = currency === 'CNY' ? '¥' : '$';
  return `${symbol}${formatNumber(value, digits)}`;
}

export function formatCompact(value: number, currency = ''): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${currency}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${currency}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${currency}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${currency}${(abs / 1e3).toFixed(2)}K`;
  return `${sign}${currency}${abs.toFixed(2)}`;
}

export function formatPercent(value: number, digits = 2, includeSign = false): string {
  if (!Number.isFinite(value)) return '—';
  const sign = includeSign && value > 0 ? '+' : '';
  return `${sign}${formatNumber(value * 100, digits)}%`;
}

export function formatDate(value: string): string {
  if (!value) return '—';
  const [y, m, d] = value.split('-');
  if (!y || !m || !d) return value;
  return `${m}/${d}/${y}`;
}

export function formatMonth(value: string): string {
  const [y, m] = value.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Number(m) - 1]} ${y}`;
}

export function signedClass(value: number): string {
  if (!Number.isFinite(value) || value === 0) return 'text-ink-secondary';
  return value > 0 ? 'text-positive' : 'text-negative';
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function periodToDays(period: PeriodKey): number {
  switch (period) {
    case '1D': return 1;
    case '1W': return 5;
    case '1M': return 21;
    case '3M': return 63;
    case '6M': return 126;
    case '1Y': return 252;
    case 'ALL': return Number.MAX_SAFE_INTEGER;
  }
}

export function safeDivide(a: number, b: number, fallback = 0): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b) < 1e-12) return fallback;
  return a / b;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
