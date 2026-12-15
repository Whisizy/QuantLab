import { safeDivide } from './utils';

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += Number.isFinite(value) ? value : 0;
  return sum / values.length;
}

export function variance(values: number[], sample = true): number {
  const n = values.length;
  if (n < 2) return 0;
  const m = mean(values);
  let sumSq = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    sumSq += (value - m) ** 2;
  }
  return safeDivide(sumSq, sample ? n - 1 : n);
}

export function std(values: number[], sample = true): number {
  return Math.sqrt(variance(values, sample));
}

export function covariance(a: number[], b: number[], sample = true): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) continue;
    sum += (a[i] - ma) * (b[i] - mb);
  }
  return safeDivide(sum, sample ? n - 1 : n);
}

export function correlation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const sa = std(a.slice(0, n));
  const sb = std(b.slice(0, n));
  if (sa === 0 || sb === 0) return 0;
  return safeDivide(covariance(a.slice(0, n), b.slice(0, n)), sa * sb);
}

export function simpleReturns(prices: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    out.push(safeDivide(prices[i], prices[i - 1], 1) - 1);
  }
  return out;
}

export function winsorize(values: number[], lowerPct = 0.05, upperPct = 0.05): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return values.map(() => 0);
  const lowerIndex = Math.floor(lowerPct * (sorted.length - 1));
  const upperIndex = Math.ceil((1 - upperPct) * (sorted.length - 1));
  const lower = sorted[Math.max(0, lowerIndex)];
  const upper = sorted[Math.min(sorted.length - 1, upperIndex)];
  return values.map((v) => {
    if (!Number.isFinite(v)) return lower;
    return Math.min(upper, Math.max(lower, v));
  });
}

export function zScores(values: number[], winsorizeInput = true): number[] {
  if (values.length === 0) return [];
  const clean = winsorizeInput ? winsorize(values) : values;
  const m = mean(clean);
  const s = std(clean);
  if (s === 0) return clean.map(() => 0);
  return clean.map((v) => safeDivide(v - m, s));
}

export interface RegressionResult {
  alpha: number;
  beta: number;
  rSquared: number;
}

export function linearRegression(independent: number[], dependent: number[]): RegressionResult {
  const n = Math.min(independent.length, dependent.length);
  if (n < 2) return { alpha: 0, beta: 0, rSquared: 0 };
  const x = independent.slice(0, n);
  const y = dependent.slice(0, n);
  const varX = variance(x);
  if (varX === 0) return { alpha: 0, beta: 0, rSquared: 0 };
  const cov = covariance(x, y);
  const beta = safeDivide(cov, varX);
  const alpha = mean(y) - beta * mean(x);
  let ssRes = 0;
  let ssTot = 0;
  const my = mean(y);
  for (let i = 0; i < n; i++) {
    const predicted = alpha + beta * x[i];
    ssRes += (y[i] - predicted) ** 2;
    ssTot += (y[i] - my) ** 2;
  }
  return { alpha, beta, rSquared: safeDivide(ssTot - ssRes, ssTot, 0) };
}

export function drawdownSeries(equity: number[]): number[] {
  let peak = equity.length > 0 ? equity[0] : 0;
  return equity.map((value) => {
    if (value > peak) peak = value;
    return safeDivide(value, peak, 1) - 1;
  });
}

export function maxDrawdown(equity: number[]): number {
  if (equity.length === 0) return 0;
  let peak = equity[0];
  let mdd = 0;
  for (const value of equity) {
    if (value > peak) peak = value;
    const dd = safeDivide(value, peak, 1) - 1;
    if (dd < mdd) mdd = dd;
  }
  return mdd;
}
