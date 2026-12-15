import type { RiskMetrics } from '@/types';
import { correlation, linearRegression, maxDrawdown, simpleReturns, std } from './statistics';
import { safeDivide } from './utils';

export const TRADING_DAYS = 252;

export function cumulativeReturn(equity: number[]): number {
  if (equity.length < 2) return 0;
  return safeDivide(equity[equity.length - 1], equity[0], 1) - 1;
}

export function annualizedReturn(equity: number[], periodsPerYear = TRADING_DAYS): number {
  if (equity.length < 2) return 0;
  const growth = safeDivide(equity[equity.length - 1], equity[0], 1);
  if (growth <= 0) return -1;
  const years = safeDivide(equity.length - 1, periodsPerYear, 1);
  if (years <= 0) return 0;
  return growth ** (1 / years) - 1;
}

export function annualizedVolatility(returns: number[], periodsPerYear = TRADING_DAYS): number {
  if (returns.length < 2) return 0;
  return std(returns) * Math.sqrt(periodsPerYear);
}

export function sharpeRatio(returns: number[], riskFreeRate = 0.03, periodsPerYear = TRADING_DAYS): number {
  if (returns.length < 2) return 0;
  const annualReturn = meanReturn(returns) * periodsPerYear;
  const vol = annualizedVolatility(returns, periodsPerYear);
  if (vol === 0) return 0;
  return safeDivide(annualReturn - riskFreeRate, vol);
}

export function meanReturn(returns: number[]): number {
  if (returns.length === 0) return 0;
  return returns.reduce((sum, r) => sum + (Number.isFinite(r) ? r : 0), 0) / returns.length;
}

export function computeRiskMetrics(
  prices: number[],
  benchmarkPrices: number[],
  options: {
    periodStart: string;
    periodEnd: string;
    riskFreeRate?: number;
    benchmarkReturns?: number[];
  },
): RiskMetrics {
  const rf = options.riskFreeRate ?? 0.03;
  const returns = simpleReturns(prices);
  const benchmarkReturns = options.benchmarkReturns ?? simpleReturns(benchmarkPrices);
  const n = Math.min(returns.length, benchmarkReturns.length);
  const r = returns.slice(0, n);
  const b = benchmarkReturns.slice(0, n);
  const regression = linearRegression(b, r);
  const equity = prices.length > 0 ? prices : [1];

  return {
    dailyReturn: r.length > 0 ? r[r.length - 1] : 0,
    cumulativeReturn: cumulativeReturn(equity),
    annualizedReturn: annualizedReturn(equity),
    annualizedVolatility: annualizedVolatility(r),
    sharpeRatio: sharpeRatio(r, rf),
    maxDrawdown: maxDrawdown(equity),
    beta: regression.beta,
    correlation: correlation(r, b),
    periodStart: options.periodStart,
    periodEnd: options.periodEnd,
    observations: n,
  };
}
