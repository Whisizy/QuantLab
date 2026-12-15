import type { FactorRow, FactorScores, FactorWeights, PriceBar } from '@/types';
import { getFundamentals, getInstrument, getPriceSeries } from '@/data/marketData';
import { INSTRUMENTS } from '@/data/universe';
import { annualizedVolatility, cumulativeReturn } from './performance';
import { simpleReturns, zScores } from './statistics';
import { clamp } from './utils';

export const DEFAULT_FACTOR_WEIGHTS: FactorWeights = {
  size: 0.15,
  value: 0.25,
  momentum: 0.25,
  volatility: 0.15,
  quality: 0.20,
};

export const FACTOR_KEYS = ['size', 'value', 'momentum', 'volatility', 'quality'] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export const FACTOR_METADATA: Record<FactorKey, { label: string; description: string; direction: string }> = {
  size: { label: 'Size', description: 'Market capitalization (log)', direction: 'Smaller companies score higher' },
  value: { label: 'Value', description: 'P/B, earnings yield, P/E', direction: 'Cheaper valuations score higher' },
  momentum: { label: 'Momentum', description: '12-month and 6-month price momentum', direction: 'Higher past returns score higher' },
  volatility: { label: 'Volatility', description: 'Annualized historical volatility', direction: 'Lower volatility scores higher' },
  quality: { label: 'Quality', description: 'ROE, profit margin, debt-to-equity', direction: 'Higher profitability and lower leverage score higher' },
};

interface RawFactorBundle {
  symbol: string;
  size: number;
  value: number[];
  momentum: number[];
  volatility: number;
  quality: number[];
}

function rawFactors(symbol: string, bars: PriceBar[]): RawFactorBundle | null {
  const fundamentals = getFundamentals(symbol);
  const instrument = getInstrument(symbol);
  if (!fundamentals || !instrument || bars.length < 30) return null;
  const closes = bars.map((bar) => bar.close);
  const returns = simpleReturns(closes);
  const momWindow12 = closes.slice(Math.max(0, closes.length - 253));
  const momWindow6 = closes.slice(Math.max(0, closes.length - 127));
  const volWindow = returns.slice(Math.max(0, returns.length - 126));
  return {
    symbol,
    size: -Math.log(Math.max(fundamentals.marketCap, 1)),
    value: [-Math.log(Math.max(fundamentals.pb, 0.01)), fundamentals.earningsYield, -Math.log(Math.max(fundamentals.pe, 0.01))],
    momentum: [cumulativeReturn(momWindow12), cumulativeReturn(momWindow6)],
    volatility: -annualizedVolatility(volWindow),
    quality: [fundamentals.roe, fundamentals.profitMargin, -fundamentals.debtToEquity],
  };
}

function average(values: number[]): number {
  return values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
}

export function computeFactorScores(
  symbols: string[],
  weights: FactorWeights,
  barsProvider: (symbol: string) => PriceBar[] = getPriceSeries,
): FactorRow[] {
  const raws = symbols
    .map((symbol) => rawFactors(symbol, barsProvider(symbol)))
    .filter((item): item is RawFactorBundle => item !== null);
  if (raws.length === 0) return [];

  const z = (values: number[]) => zScores(values);
  const valueParts = [0, 1, 2].map((idx) => z(raws.map((r) => r.value[idx])));
  const momentumParts = [0, 1].map((idx) => z(raws.map((r) => r.momentum[idx])));
  const qualityParts = [0, 1, 2].map((idx) => z(raws.map((r) => r.quality[idx])));

  const factorMatrix = raws.map((raw, i) => {
    const score: FactorScores = {
      size: 0,
      value: average(valueParts.map((part) => part[i])),
      momentum: average(momentumParts.map((part) => part[i])),
      volatility: 0,
      quality: average(qualityParts.map((part) => part[i])),
      composite: 0,
    };
    return { raw, score };
  });

  const sizeZ = z(factorMatrix.map((item) => item.raw.size));
  const volZ = z(factorMatrix.map((item) => item.raw.volatility));
  factorMatrix.forEach((item, i) => { item.score.size = sizeZ[i]; item.score.volatility = volZ[i]; });

  (Object.keys(weights) as FactorKey[]).forEach((key) => {
    const standardized = z(factorMatrix.map((item) => item.score[key]));
    factorMatrix.forEach((item, i) => { item.score[key] = standardized[i]; });
  });

  const composites = factorMatrix.map((item) =>
    FACTOR_KEYS.reduce((sum, key) => sum + item.score[key] * weights[key], 0),
  );

  const rows: FactorRow[] = factorMatrix.map((item, i) => ({
    symbol: item.raw.symbol,
    name: getInstrument(item.raw.symbol)?.name ?? item.raw.symbol,
    sector: getInstrument(item.raw.symbol)?.sector ?? 'Unknown',
    market: getInstrument(item.raw.symbol)?.market ?? 'US',
    size: item.score.size,
    value: item.score.value,
    momentum: item.score.momentum,
    volatility: item.score.volatility,
    quality: item.score.quality,
    composite: clamp(50 + 20 * composites[i], 0, 100),
    rank: 0,
  }));

  return rows.sort((a, b) => b.composite - a.composite).map((row, i) => ({ ...row, rank: i + 1 }));
}

export function computeFactorScoresAtDate(symbols: string[], asOfIndex: number): Map<string, number> {
  const provider = (symbol: string) => getPriceSeries(symbol).slice(0, asOfIndex + 1);
  const rows = computeFactorScores(symbols, DEFAULT_FACTOR_WEIGHTS, provider);
  const map = new Map<string, number>();
  rows.forEach((row) => map.set(row.symbol, row.composite));
  return map;
}

export function normalizeWeights(current: FactorWeights, changed: FactorKey, nextValue: number): FactorWeights {
  const value = clamp(Number.isFinite(nextValue) ? nextValue : 0, 0, 1);
  const others = FACTOR_KEYS.filter((key) => key !== changed);
  const otherSum = others.reduce((sum, key) => sum + current[key], 0);
  const remaining = 1 - value;
  const result = { ...current, [changed]: value } as FactorWeights;
  others.forEach((key) => {
    result[key] = otherSum > 1e-9 ? current[key] / otherSum * remaining : remaining / others.length;
  });
  return result;
}

export function sectorFactorAverages(rows: FactorRow[]): { sector: string; composite: number; count: number }[] {
  const map = new Map<string, { sum: number; count: number }>();
  rows.forEach((row) => {
    const entry = map.get(row.sector) ?? { sum: 0, count: 0 };
    entry.sum += row.composite;
    entry.count += 1;
    map.set(row.sector, entry);
  });
  return [...map.entries()]
    .map(([sector, entry]) => ({ sector, composite: entry.sum / entry.count, count: entry.count }))
    .sort((a, b) => b.composite - a.composite);
}

export function getAllSymbols(): string[] {
  return INSTRUMENTS.map((item) => item.symbol);
}
