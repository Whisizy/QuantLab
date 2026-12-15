import type { DataBadgeInfo, IndexDefinition, Instrument, Market, PeriodKey, PriceBar, Quote } from '@/types';
import { INDICES, INSTRUMENTS, BENCHMARK_BY_MARKET } from './universe';
import {
  getLastUpdated, getLiveQuote, getLiveHistory, getLoadedSymbols, getLookupCount, getMaxLookups,
  getQuotaExceeded, hasLiveQuote, hasLiveHistory, providerLabel,
} from './liveData';
import { periodToDays } from '@/lib/utils';

export { INDICES, INSTRUMENTS } from './universe';

export const DATA_INFO: DataBadgeInfo = {
  source: 'QuantLab deterministic market simulator (fallback) + live API overrides',
  type: 'SIMULATED',
  updated: 'Baseline dataset · 2021–2026',
  detail: 'Unloaded symbols use clearly labeled simulated sample data. Search or refresh replaces a symbol entirely with real API data.',
};

export const NEWS_ITEMS = [
  { id: 1, date: '2026-12-14', category: 'Macro', headline: 'Inflation expectations ease as core price growth moderates', source: 'Demonstration feed' },
  { id: 2, date: '2026-12-13', category: 'Equities', headline: 'Technology sector leads gains on strong semiconductor demand', source: 'Demonstration feed' },
  { id: 3, date: '2026-12-12', category: 'Rates', headline: 'Treasury yields stabilize ahead of policy meeting', source: 'Demonstration feed' },
  { id: 4, date: '2026-12-11', category: 'China', headline: 'Manufacturing sentiment improves on new export orders', source: 'Demonstration feed' },
  { id: 5, date: '2026-12-10', category: 'Factors', headline: 'Low-volatility factors outperform during elevated uncertainty', source: 'Demonstration feed' },
  { id: 6, date: '2026-12-09', category: 'Energy', headline: 'Crude prices retreat as supply outlook improves', source: 'Demonstration feed' },
];

const START = Date.UTC(2021, 0, 4);
const END = Date.UTC(2026, 11, 14);

function buildTradingDates(): string[] {
  const dates: string[] = [];
  for (let t = START; t <= END; t += 86_400_000) {
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) dates.push(new Date(t).toISOString().slice(0, 10));
  }
  return dates;
}
export const TRADING_DATES = buildTradingDates();

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussian(rng: () => number): number {
  const u = Math.max(1e-12, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function regimeMultiplier(date: string): number {
  if (date >= '2022-01-01' && date < '2022-11-01') return 1.38;
  if (date >= '2025-02-01' && date < '2025-05-01') return 1.22;
  if (date >= '2026-08-01' && date < '2026-10-01') return 1.16;
  return 1;
}
function buildFactors(key: string, drift: number, baseVol: number, correlationToGlobal = 0, global: number[] = []): number[] {
  const rng = mulberry32(hashString(key));
  return TRADING_DATES.map((date, i) => {
    const regime = regimeMultiplier(date);
    const shock = i === 461 || i === 1042 ? -0.018 : 0;
    const idio = baseVol * regime * gaussian(rng);
    return drift / 252 + idio + 0.00035 * Math.sin(i / 52) + shock + correlationToGlobal * (global[i] ?? 0);
  });
}
const GLOBAL_FACTOR = buildFactors('QUANTLAB_GLOBAL_MARKET_FACTOR', 0.10, 0.0092);
const CN_FACTOR = buildFactors('QUANTLAB_CN_MARKET_FACTOR', 0.055, 0.0105, 0.32, GLOBAL_FACTOR);
function round2(value: number): number { return Math.round(value * 100) / 100; }

function buildBars(
  model: { startPrice: number; annualDrift: number; annualVol: number; beta: number; baseVolume: number },
  factor: number[],
  seed: string,
): PriceBar[] {
  const rng = mulberry32(hashString(seed));
  const dailyVol = model.annualVol / Math.sqrt(252);
  let previous = model.startPrice;
  return TRADING_DATES.map((date, i) => {
    const idio = dailyVol * gaussian(rng);
    const ret = model.annualDrift / 252 + model.beta * (factor[i] - 0.00035) + idio;
    const close = Math.max(0.01, previous * (1 + ret));
    const open = Math.max(0.01, previous * (1 + 0.12 * dailyVol * gaussian(rng)));
    const range = Math.abs(gaussian(rng)) * 0.35 * dailyVol + 0.0008;
    const high = Math.max(open, close) * (1 + range);
    const low = Math.max(0.01, Math.min(open, close) * (1 - Math.min(range, 0.08)));
    const activity = Math.min(2.5, Math.abs(ret) / Math.max(dailyVol, 1e-6) * 0.28);
    const volume = Math.round(model.baseVolume * Math.exp(0.28 * gaussian(rng)) * (1 + activity));
    previous = close;
    return { date, open: round2(open), high: round2(high), low: round2(low), close: round2(close), adjustedClose: round2(close), volume };
  });
}
function buildIndexBars(index: IndexDefinition): PriceBar[] {
  const factor = index.currency === 'CNY' ? CN_FACTOR : GLOBAL_FACTOR;
  return buildBars({ ...index.model, baseVolume: 1_000_000 }, factor, `INDEX_${index.symbol}`);
}

const PRICE_CACHE = new Map<string, PriceBar[]>();
for (const instrument of INSTRUMENTS) {
  const factor = instrument.market === 'CN' ? CN_FACTOR : GLOBAL_FACTOR;
  PRICE_CACHE.set(instrument.symbol, buildBars(instrument.model, factor, `STOCK_${instrument.symbol}`));
}
for (const index of INDICES) PRICE_CACHE.set(index.symbol, buildIndexBars(index));

export function getPriceSeries(symbol: string): PriceBar[] {
  return getLiveHistory(symbol) ?? PRICE_CACHE.get(symbol) ?? [];
}

export function getQuote(symbol: string): Quote {
  const live = getLiveQuote(symbol);
  const bars = getPriceSeries(symbol);
  const last = bars[bars.length - 1];
  const previous = bars[bars.length - 2] ?? last;
  const instrument = getInstrument(symbol);
  const index = getIndex(symbol);
  const item = instrument ?? index;
  if (!item || !last) throw new Error(`Unknown symbol: ${symbol}`);
  const change = live?.change ?? last.close - previous.close;
  return {
    symbol,
    name: item.name,
    price: live?.price ?? last.close,
    change,
    changePercent: live?.changePercent ?? (previous.close === 0 ? 0 : change / previous.close),
    previousClose: live?.previousClose ?? previous.close,
    volume: live?.volume || last.volume,
    currency: item.currency,
  };
}

export function getInstrument(symbol: string): Instrument | undefined {
  return INSTRUMENTS.find((item) => item.symbol === symbol);
}
export function getIndex(symbol: string): IndexDefinition | undefined {
  return INDICES.find((item) => item.symbol === symbol);
}
export function getBenchmarkSymbol(market: Market): string { return BENCHMARK_BY_MARKET[market]; }

export function searchInstruments(query: string, limit = 12): Instrument[] {
  const q = query.trim().toLowerCase();
  if (!q) return INSTRUMENTS.slice(0, limit);
  return INSTRUMENTS.filter((item) =>
    item.symbol.toLowerCase().includes(q) ||
    item.name.toLowerCase().includes(q) ||
    item.sector.toLowerCase().includes(q),
  ).slice(0, limit);
}

export function sliceByPeriod(bars: PriceBar[], period: PeriodKey): PriceBar[] {
  if (period === 'ALL') return bars;
  const days = periodToDays(period);
  return bars.slice(Math.max(0, bars.length - days - 1));
}
export function getSliceByDateRange(bars: PriceBar[], start: string, end: string): PriceBar[] {
  return bars.filter((bar) => bar.date >= start && bar.date <= end);
}

export function getFundamentals(symbol: string) {
  const instrument = getInstrument(symbol);
  if (!instrument) return null;
  const bars = getPriceSeries(symbol);
  const price = bars[bars.length - 1]?.close ?? 0;
  return {
    marketCap: price * instrument.sharesOutstanding,
    pe: instrument.pe,
    pb: instrument.pb,
    roe: instrument.roe,
    profitMargin: instrument.profitMargin,
    debtToEquity: instrument.debtToEquity,
    earningsYield: instrument.pe > 0 ? 1 / instrument.pe : 0,
  };
}

export function isLiveSymbol(symbol: string): boolean {
  return hasLiveQuote(symbol) || hasLiveHistory(symbol);
}

export function getDataInfo(symbol?: string): DataBadgeInfo {
  if (symbol && isLiveSymbol(symbol)) {
    return {
      source: `${providerLabel()} (real API data)`,
      type: 'LIVE',
      updated: getLastUpdated() ?? new Date().toISOString(),
      detail: getQuotaExceeded()
        ? 'Real API data from the last successful query, retained after the free quota was reached. No mixing with simulated observations for this symbol.'
        : `Real API data replacing the simulated baseline for this symbol · ${getLookupCount()}/${getMaxLookups()} lookups used.`,
    };
  }
  if (getLoadedSymbols().length > 0) {
    return {
      source: `${providerLabel()} + QuantLab simulator`,
      type: 'SIMULATED',
      updated: getLastUpdated() ?? new Date().toISOString(),
      detail: `Live symbols: ${getLoadedSymbols().join(', ')}. All other symbols use labeled simulated sample data.`,
    };
  }
  return DATA_INFO;
}

export interface SectorPerformanceRow { sector: string; changePercent: number; constituents: number; volume: number }

export function getSectorPerformance(lookback = 21): SectorPerformanceRow[] {
  return Object.keys(Object.fromEntries(INSTRUMENTS.map((i) => [i.sector, true]))).map((sector) => {
    const members = INSTRUMENTS.filter((item) => item.sector === sector);
    const changes = members.map((item) => {
      const bars = getPriceSeries(item.symbol);
      const start = bars[Math.max(0, bars.length - lookback - 1)]?.close ?? 0;
      const end = bars[bars.length - 1]?.close ?? 0;
      return start === 0 ? 0 : end / start - 1;
    });
    return {
      sector,
      changePercent: changes.reduce((sum, value) => sum + value, 0) / Math.max(changes.length, 1),
      constituents: members.length,
      volume: members.reduce((sum, item) => {
        const bars = getPriceSeries(item.symbol);
        return sum + (bars[bars.length - 1]?.volume ?? 0);
      }, 0),
    };
  }).sort((a, b) => b.changePercent - a.changePercent);
}

export interface BreadthPoint { date: string; advancing: number; declining: number; unchanged: number; ratio: number }

export function getBreadthHistory(count = 60): BreadthPoint[] {
  const dates = TRADING_DATES.slice(-count);
  return dates.map((date) => {
    const globalIndex = TRADING_DATES.indexOf(date);
    let advancing = 0; let declining = 0; let unchanged = 0;
    INSTRUMENTS.forEach((item) => {
      const bars = getPriceSeries(item.symbol);
      const bar = bars.find((b) => b.date === date);
      const previous = bars.find((b) => b.date === TRADING_DATES[Math.max(0, globalIndex - 1)]);
      if (!bar || !previous) return;
      if (bar.close > previous.close) advancing++;
      else if (bar.close < previous.close) declining++;
      else unchanged++;
    });
    return { date, advancing, declining, unchanged, ratio: advancing / Math.max(declining, 1) };
  });
}

export function getMarketBreadth() {
  const point = getBreadthHistory(1)[0] ?? { advancing: 0, declining: 0, unchanged: 0 };
  const volumeOf = (index: number) => INSTRUMENTS.reduce((sum, item) => {
    const bars = getPriceSeries(item.symbol);
    return sum + (bars[Math.max(0, bars.length - 1 - index)]?.volume ?? 0);
  }, 0);
  return { ...point, volume: volumeOf(0), previousVolume: volumeOf(1) };
}

export function getTopMovers(direction: 'up' | 'down', limit = 5) {
  return INSTRUMENTS
    .map((item) => ({ item, quote: getQuote(item.symbol) }))
    .sort((a, b) => direction === 'up'
      ? b.quote.changePercent - a.quote.changePercent
      : a.quote.changePercent - b.quote.changePercent)
    .slice(0, limit);
}
