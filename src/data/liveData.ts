import type { PriceBar } from '@/types';

export type LiveStatus = 'idle' | 'loading' | 'live' | 'error';
const API_KEY = (import.meta.env.VITE_MARKET_API_KEY as string | undefined)?.trim() || 'dcgfibpr01qi6q9j47ogdcgfibpr01qi6q9j47p0';
const MAX_NEW_SYMBOLS = 20;

export interface LiveQuote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  high: number;
  low: number;
  volume: number;
  timestamp: string;
}

export interface QuotaError extends Error { quota?: boolean }

const quoteCache: Record<string, LiveQuote> = {};
const historyCache: Record<string, PriceBar[]> = {};
const listeners = new Set<() => void>();
const loadingSymbols = new Set<string>();

let status: LiveStatus = 'idle';
let errorMessage: string | null = null;
let lastUpdated: string | null = null;
let lookupCount = 0;
let quotaExceeded = false;

function notify() { listeners.forEach((listener) => listener()); }
export function subscribeToLiveData(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getLiveStatus() { return status; }
export function getLiveError() { return errorMessage; }
export function getLastUpdated() { return lastUpdated; }
export function getLookupCount() { return lookupCount; }
export function getMaxLookups() { return MAX_NEW_SYMBOLS; }
export function getQuotaExceeded() { return quotaExceeded; }
export function getLoadedSymbols() { return Object.keys(historyCache).sort(); }
export function getLoadedQuotes() { return quoteCache; }
export function isLoaded(symbol: string) { return Boolean(historyCache[symbol] && quoteCache[symbol]); }
export function isLoading(symbol: string) { return loadingSymbols.has(symbol); }
export function getLiveQuote(symbol: string) { return quoteCache[symbol]; }
export function getLiveHistory(symbol: string) { return historyCache[symbol]; }
export function hasLiveQuote(symbol: string) { return Boolean(quoteCache[symbol]); }
export function hasLiveHistory(symbol: string) { return Boolean(historyCache[symbol]); }
export function hasAnyLiveData() { return Object.keys(historyCache).length > 0; }

function quotaError(message: string): QuotaError {
  const error = new Error(message) as QuotaError;
  error.quota = true;
  return error;
}
function isQuotaError(caught: unknown): boolean {
  return Boolean(caught && typeof caught === 'object' && (caught as QuotaError).quota);
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const body = await response.text().catch(() => '');
    if (!response.ok) {
      const message = `HTTP ${response.status}${body ? `: ${body.slice(0, 90)}` : ''}`;
      throw response.status === 429 || /rate limit|quota|usage/i.test(body) ? quotaError(message) : new Error(message);
    }
    return JSON.parse(body) as Record<string, unknown>;
  } finally { window.clearTimeout(timer); }
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function fetchQuote(symbol: string): Promise<LiveQuote> {
  const data = await fetchJson(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(API_KEY)}`);
  if (typeof data.error === 'string') {
    throw /rate limit|quota|usage/i.test(data.error) ? quotaError(data.error) : new Error(data.error);
  }
  const price = num(data.c);
  if (!price) throw new Error(`${symbol}: no quote available`);
  return {
    symbol,
    price,
    change: num(data.d),
    changePercent: num(data.dp),
    previousClose: num(data.pc) || price,
    high: num(data.h),
    low: num(data.l),
    volume: 0,
    timestamp: new Date(num(data.t) * 1000).toISOString(),
  };
}

async function fetchHistory(symbol: string): Promise<PriceBar[]> {
  const data = await fetchJson(`https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=compact&apikey=${encodeURIComponent(API_KEY)}`);
  const notice = data['Note'] ?? data['Information'];
  if (typeof notice === 'string') {
    throw /rate limit|quota|premium|threshold|usage/i.test(notice) ? quotaError(notice) : new Error(notice);
  }
  const series = data['Time Series (Daily)'] as Record<string, Record<string, string>> | undefined;
  if (!series) throw new Error(`${symbol}: no daily history available`);
  return Object.entries(series)
    .map(([date, values]) => ({
      date,
      open: num(values['1. open']),
      high: num(values['2. high']),
      low: num(values['3. low']),
      close: num(values['4. close']),
      adjustedClose: num(values['4. close']),
      volume: num(values['5. volume']),
    }))
    .filter((bar) => bar.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function loadSymbol(symbol: string): Promise<boolean> {
  const ticker = symbol.trim().toUpperCase();
  if (!ticker) return false;
  if (isLoaded(ticker)) return true;
  if (lookupCount >= MAX_NEW_SYMBOLS || quotaExceeded) {
    quotaExceeded = true;
    errorMessage = '免费查询次数已用完，保留已加载的数据。';
    notify();
    return false;
  }
  loadingSymbols.add(ticker);
  status = 'loading';
  errorMessage = null;
  notify();
  try {
    const [quote, bars] = await Promise.all([fetchQuote(ticker), fetchHistory(ticker)]);
    quoteCache[ticker] = { ...quote, volume: bars[bars.length - 1]?.volume ?? 0 };
    historyCache[ticker] = bars;
    lookupCount++;
    quotaExceeded = false;
    status = 'live';
    lastUpdated = new Date().toISOString();
    errorMessage = null;
    return true;
  } catch (caught) {
    if (isQuotaError(caught)) quotaExceeded = true;
    status = hasAnyLiveData() ? 'live' : 'error';
    errorMessage = isQuotaError(caught)
      ? '免费额度已用完，保留已加载的数据，请稍后重试。'
      : (caught instanceof Error ? caught.message : '加载失败');
    return false;
  } finally {
    loadingSymbols.delete(ticker);
    notify();
  }
}

export async function refreshLoaded(): Promise<void> {
  const symbols = getLoadedSymbols();
  if (symbols.length === 0) return;
  status = 'loading';
  notify();
  let successes = 0;
  let hitQuota = false;
  let lastError = '';
  for (const symbol of symbols) {
    try {
      const quote = await fetchQuote(symbol);
      const bars = await fetchHistory(symbol);
      quoteCache[symbol] = { ...quote, volume: bars[bars.length - 1]?.volume ?? 0 };
      historyCache[symbol] = bars;
      lookupCount++;
      successes++;
    } catch (caught) {
      lastError = caught instanceof Error ? caught.message : String(caught);
      if (isQuotaError(caught)) { hitQuota = true; break; }
    }
  }
  quotaExceeded = hitQuota;
  status = 'live';
  if (successes > 0) {
    lastUpdated = new Date().toISOString();
    errorMessage = hitQuota ? '免费额度已用完，保留最后一次成功刷新的数据。' : null;
  } else {
    errorMessage = hitQuota
      ? `免费额度已用完，保留已加载的数据。${lastError}`
      : `刷新失败，保留已加载的数据。${lastError}`;
  }
  notify();
}

export async function testConnection(symbol: string): Promise<{ ok: boolean; message: string }> {
  try {
    const quote = await fetchQuote(symbol.trim().toUpperCase() || 'AAPL');
    return { ok: true, message: `$${quote.price.toFixed(2)} · ${new Date(quote.timestamp).toLocaleString()}` };
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : 'Connection failed' };
  }
}

export function providerLabel() { return 'Finnhub + Alpha Vantage'; }
