import type {
  BacktestConfig, BacktestResult, EquityPoint, MonthlyReturn, PerformanceMetrics, StrategyId, Trade,
} from '@/types';
import { getBenchmarkSymbol, getInstrument, getPriceSeries } from '@/data/marketData';
import { INSTRUMENTS } from '@/data/universe';
import { computeFactorScoresAtDate } from './factors';
import { bollingerBands, macd, rsi, sma, type IndicatorSeries } from './indicators';
import { annualizedReturn, annualizedVolatility, cumulativeReturn, sharpeRatio } from './performance';
import { drawdownSeries, linearRegression, maxDrawdown } from './statistics';
import { safeDivide } from './utils';

export const STRATEGY_OPTIONS: { id: StrategyId; label: string; description: string }[] = [
  { id: 'buy-hold', label: 'Buy & Hold', description: 'Enter at the start, hold until the end of the period.' },
  { id: 'ma-crossover', label: 'Dual MA Crossover', description: 'Long when the short MA is above the long MA, otherwise cash.' },
  { id: 'momentum', label: 'Momentum Strategy', description: 'Long when trailing momentum is positive, otherwise cash.' },
  { id: 'mean-reversion', label: 'Mean Reversion', description: 'Buy on low Z-scores, exit when the Z-score normalizes.' },
  { id: 'multi-factor', label: 'Multi-Factor Strategy', description: 'Periodically hold the top-ranked stocks from the five-factor model.' },
];

export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
  strategy: 'ma-crossover',
  symbol: 'AAPL',
  startDate: '2023-01-03',
  endDate: '2026-12-14',
  initialCapital: 100000,
  shortMa: 20,
  longMa: 60,
  momentumLookback: 60,
  meanReversionLookback: 60,
  entryThreshold: -2,
  exitThreshold: 0,
  commissionRate: 0.001,
  slippageRate: 0.0005,
  selectedStockCount: 5,
  rebalanceFrequency: 21,
  riskFreeRate: 0.03,
};

export function validateBacktestConfig(config: BacktestConfig): string[] {
  const errors: string[] = [];
  const instrument = getInstrument(config.symbol);
  if (!instrument) errors.push('Please select a valid stock ticker.');
  if (!config.startDate || !config.endDate) errors.push('Start and end dates are required.');
  else if (config.startDate >= config.endDate) errors.push('End date must be after start date.');
  if (!Number.isFinite(config.initialCapital) || config.initialCapital <= 0) errors.push('Initial capital must be positive.');
  if (!Number.isFinite(config.shortMa) || config.shortMa < 2) errors.push('Short MA period must be at least 2.');
  if (!Number.isFinite(config.longMa) || config.longMa < 3) errors.push('Long MA period must be at least 3.');
  if (config.shortMa >= config.longMa) errors.push('Short MA period must be smaller than long MA period.');
  if (!Number.isFinite(config.momentumLookback) || config.momentumLookback < 2) errors.push('Momentum lookback must be at least 2.');
  if (!Number.isFinite(config.meanReversionLookback) || config.meanReversionLookback < 2) errors.push('Mean reversion lookback must be at least 2.');
  if (!Number.isFinite(config.entryThreshold) || !Number.isFinite(config.exitThreshold) || config.entryThreshold >= config.exitThreshold) {
    errors.push('Entry threshold must be lower than exit threshold.');
  }
  if (!Number.isFinite(config.commissionRate) || config.commissionRate < 0 || config.commissionRate > 0.1) errors.push('Commission must be between 0% and 10%.');
  if (!Number.isFinite(config.slippageRate) || config.slippageRate < 0 || config.slippageRate > 0.1) errors.push('Slippage must be between 0% and 10%.');
  if (!Number.isFinite(config.selectedStockCount) || config.selectedStockCount < 1 || config.selectedStockCount > INSTRUMENTS.length) {
    errors.push('Selected stock count must be between 1 and the universe size.');
  }
  if (!Number.isFinite(config.rebalanceFrequency) || config.rebalanceFrequency < 1) errors.push('Rebalance frequency must be at least 1 day.');
  return errors;
}

interface Signal {
  weights: Record<string, number>;
  reason: string;
}

function valueAtPrices(cash: number, holdings: Record<string, number>, prices: Record<string, number>): number {
  return cash + Object.entries(holdings).reduce((sum, [symbol, qty]) => sum + qty * (prices[symbol] ?? 0), 0);
}

function buildMonthlyReturns(dates: string[], equity: number[], initialCapital: number): MonthlyReturn[] {
  const byMonth = new Map<string, { lastEquity: number; lastIndex: number }>();
  equity.forEach((value, i) => {
    const key = dates[i].slice(0, 7);
    byMonth.set(key, { lastEquity: value, lastIndex: i });
  });
  return [...byMonth.entries()].map(([month, entry], idx, all) => {
    const previous = idx === 0 ? initialCapital : all[idx - 1][1].lastEquity;
    const [year, monthIndex] = month.split('-').map(Number);
    return {
      month,
      year,
      monthIndex,
      ret: safeDivide(entry.lastEquity, previous, 1) - 1,
    };
  });
}

function computeMetrics(
  equity: number[],
  trades: Trade[],
  benchmarkReturns: number[],
  riskFreeRate: number,
  closedWins: number,
  closedTrades: number,
): PerformanceMetrics {
  const returns = equity.length > 1 ? equity.slice(1).map((value, i) => safeDivide(value, equity[i], 1) - 1) : [];
  const regression = linearRegression(benchmarkReturns.slice(0, returns.length), returns);
  const winRate = closedTrades > 0
    ? closedWins / closedTrades
    : (returns.length > 0 ? returns.filter((r) => r > 0).length / returns.length : 0);
  return {
    totalReturn: cumulativeReturn(equity),
    cagr: annualizedReturn(equity),
    annualizedVolatility: annualizedVolatility(returns),
    sharpeRatio: sharpeRatio(returns, riskFreeRate),
    maxDrawdown: maxDrawdown(equity),
    winRate,
    numberOfTrades: trades.length,
    alpha: regression.alpha * 252,
    beta: regression.beta,
    finalValue: equity.length > 0 ? equity[equity.length - 1] : 0,
  };
}

export function runBacktest(config: BacktestConfig): BacktestResult {
  const errors = validateBacktestConfig(config);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const instrument = getInstrument(config.symbol)!;
  const indexSymbol = getBenchmarkSymbol(instrument.market);
  const allBars = getPriceSeries(config.symbol);
  const indexBars = getPriceSeries(indexSymbol);
  const benchmarkBars = indexBars.length > 1 ? indexBars : allBars;
  const benchmarkSymbol = benchmarkBars === allBars ? config.symbol : indexSymbol;
  const bars = allBars.filter((bar) => bar.date >= config.startDate && bar.date <= config.endDate);
  const benchmarkByDate = new Map(benchmarkBars.map((bar) => [bar.date, bar.close]));
  const alignedBars = bars.filter((bar) => benchmarkByDate.has(bar.date));
  if (alignedBars.length < 30) throw new Error('Not enough overlapping trading days. Choose a longer backtest period.');

  const closes = alignedBars.map((bar) => bar.close);
  const benchmarkCloses = alignedBars.map((bar) => benchmarkByDate.get(bar.date)!);
  const n = alignedBars.length;
  const shortMa = sma(closes, Math.round(config.shortMa));
  const longMa = sma(closes, Math.round(config.longMa));

  const universe = config.strategy === 'multi-factor'
    ? INSTRUMENTS.filter((item) => item.market === instrument.market).map((item) => item.symbol)
    : [config.symbol];
  let mrState = false;
  let targetWeights: Record<string, number> = {};
  let rebalanceReason = 'Initial allocation';
  const signals: Signal[] = [];

  for (let i = 0; i < n; i++) {
    if (config.strategy === 'buy-hold') {
      signals.push({ weights: { [config.symbol]: 1 }, reason: 'Initial purchase' });
    } else if (config.strategy === 'ma-crossover') {
      const s = shortMa[i];
      const l = longMa[i];
      const isLong = s !== null && l !== null && s > l;
      signals.push({ weights: isLong ? { [config.symbol]: 1 } : {}, reason: isLong ? 'Short MA above long MA' : 'Short MA below long MA' });
    } else if (config.strategy === 'momentum') {
      const lookback = Math.round(config.momentumLookback);
      const past = closes[Math.max(0, i - lookback)];
      const momentum = safeDivide(closes[i], past, 1) - 1;
      signals.push({ weights: momentum > 0 ? { [config.symbol]: 1 } : {}, reason: `Momentum ${(momentum * 100).toFixed(2)}%` });
    } else if (config.strategy === 'mean-reversion') {
      const lookback = Math.round(config.meanReversionLookback);
      const window = closes.slice(Math.max(0, i - lookback + 1), i + 1);
      const avg = window.reduce((sum, v) => sum + v, 0) / window.length;
      const sigma = Math.sqrt(window.reduce((sum, v) => sum + (v - avg) ** 2, 0) / Math.max(window.length - 1, 1));
      const z = safeDivide(closes[i] - avg, sigma);
      if (z < config.entryThreshold) mrState = true;
      else if (z > config.exitThreshold) mrState = false;
      signals.push({ weights: mrState ? { [config.symbol]: 1 } : {}, reason: `Z-score ${z.toFixed(2)}` });
    } else {
      const freq = Math.max(1, Math.round(config.rebalanceFrequency));
      if (i % freq === 0 || i === 0) {
        const scores = computeFactorScoresAtDate(universe, i);
        const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, Math.round(config.selectedStockCount));
        targetWeights = {};
        ranked.forEach(([symbol]) => { targetWeights[symbol] = 1 / Math.max(ranked.length, 1); });
        rebalanceReason = `Rebalance: top ${ranked.length} factor stocks`;
      }
      signals.push({ weights: { ...targetWeights }, reason: rebalanceReason });
    }
  }

  let cash = config.initialCapital;
  let holdings: Record<string, number> = {};
  let averageCost: Record<string, number> = {};
  const trades: Trade[] = [];
  let closedWins = 0;
  let closedTrades = 0;
  const equity: number[] = [];
  const invested: number[] = [];
  const cashSeries: number[] = [];

  for (let i = 0; i < n; i++) {
    const bar = alignedBars[i];
    if (i > 0) {
      const pending = signals[i - 1];
      const relevantSymbols = new Set([...Object.keys(holdings), ...Object.keys(pending.weights)]);
      const openPrices: Record<string, number> = {};
      relevantSymbols.forEach((symbol) => {
        if (symbol === config.symbol) openPrices[symbol] = bar.open;
        else {
          const targetBars = getPriceSeries(symbol).find((b) => b.date === bar.date);
          openPrices[symbol] = targetBars?.open ?? 0;
        }
      });
      const startingValue = valueAtPrices(cash, holdings, openPrices);

      for (const [symbol, qty] of Object.entries(holdings)) {
        if (qty <= 0 || (pending.weights[symbol] ?? 0) > 0) continue;
        const open = openPrices[symbol];
        if (open <= 0) continue;
        const executionPrice = open * (1 - config.slippageRate);
        const proceeds = executionPrice * qty;
        const fee = proceeds * config.commissionRate;
        cash += proceeds - fee;
        const pnl = proceeds - fee - (averageCost[symbol] ?? 0) * qty;
        if (pnl > 0) closedWins += 1;
        closedTrades += 1;
        const newQty = 0;
        trades.push({
          date: bar.date,
          symbol,
          action: 'SELL',
          executionPrice,
          quantity: qty,
          transactionCost: fee,
          slippageCost: (open - executionPrice) * qty,
          portfolioValue: valueAtPrices(cash, { ...holdings, [symbol]: newQty }, openPrices),
          reason: pending.reason,
        });
        holdings[symbol] = 0;
        averageCost[symbol] = 0;
      }

      for (const [symbol, weight] of Object.entries(pending.weights)) {
        const open = openPrices[symbol];
        if (open <= 0 || weight <= 0) continue;
        const executionPrice = open * (1 + config.slippageRate);
        const desiredQty = (startingValue * weight) / open;
        const currentQty = holdings[symbol] ?? 0;
        const diff = desiredQty - currentQty;
        if (Math.abs(diff * open) < 1) continue;
        if (diff > 0) {
          const cost = executionPrice * diff;
          const fee = cost * config.commissionRate;
          cash -= cost + fee;
          const oldValue = (averageCost[symbol] ?? 0) * currentQty;
          averageCost[symbol] = safeDivide(oldValue + cost + fee, currentQty + diff);
          holdings[symbol] = currentQty + diff;
        } else {
          const qty = -diff;
          const proceeds = executionPrice * qty;
          const fee = proceeds * config.commissionRate;
          cash += proceeds - fee;
          const pnl = proceeds - fee - (averageCost[symbol] ?? 0) * qty;
          if (pnl > 0) closedWins += 1;
          closedTrades += 1;
          holdings[symbol] = currentQty - qty;
          averageCost[symbol] = holdings[symbol] < 1e-8 ? 0 : averageCost[symbol];
        }
        trades.push({
          date: bar.date,
          symbol,
          action: diff > 0 ? 'BUY' : 'SELL',
          executionPrice,
          quantity: Math.abs(diff),
          transactionCost: Math.abs(executionPrice * diff) * config.commissionRate,
          slippageCost: Math.abs(executionPrice - open) * Math.abs(diff),
          portfolioValue: valueAtPrices(cash, holdings, openPrices),
          reason: pending.reason,
        });
      }
    }

    const closePrices: Record<string, number> = { [config.symbol]: bar.close };
    Object.keys(holdings).forEach((symbol) => {
      if (symbol === config.symbol) return;
      const found = getPriceSeries(symbol).find((b) => b.date === bar.date);
      if (found) closePrices[symbol] = found.close;
    });
    const total = valueAtPrices(cash, holdings, closePrices);
    const investedValue = Object.entries(holdings).reduce((sum, [symbol, qty]) => sum + qty * (closePrices[symbol] ?? 0), 0);
    equity.push(total);
    invested.push(safeDivide(investedValue, total));
    cashSeries.push(cash);
  }

  const benchmarkEquity = benchmarkCloses.map((price) => config.initialCapital * safeDivide(price, benchmarkCloses[0], 1));
  const strategyDrawdowns = drawdownSeries(equity);
  const benchmarkDrawdowns = drawdownSeries(benchmarkEquity);
  const equityCurve: EquityPoint[] = alignedBars.map((bar, i) => ({
    date: bar.date,
    strategy: equity[i],
    benchmark: benchmarkEquity[i],
    drawdown: strategyDrawdowns[i],
    benchmarkDrawdown: benchmarkDrawdowns[i],
    position: invested[i],
    cash: cashSeries[i],
  }));

  const benchmarkReturns = benchmarkEquity.slice(1).map((value, i) => safeDivide(value, benchmarkEquity[i], 1) - 1);
  const metrics = computeMetrics(equity, trades, benchmarkReturns, config.riskFreeRate, closedWins, closedTrades);
  const benchmarkMetrics = computeMetrics(
    benchmarkEquity, [], benchmarkReturns, config.riskFreeRate, 0, 0,
  );

  return {
    config,
    equityCurve,
    metrics,
    benchmarkMetrics,
    trades,
    monthlyReturns: buildMonthlyReturns(alignedBars.map((b) => b.date), equity, config.initialCapital),
    benchmarkSymbol,
  };
}

export function runAllStrategies(config: BacktestConfig): { strategy: StrategyId; label: string; result: BacktestResult }[] {
  return STRATEGY_OPTIONS.map((option) => {
    const result = runBacktest({ ...config, strategy: option.id });
    return { strategy: option.id, label: option.label, result };
  });
}

export function calculateTradeCosts(
  price: number,
  quantity: number,
  commissionRate: number,
  slippageRate: number,
  side: 'BUY' | 'SELL',
) {
  const executionPrice = side === 'BUY' ? price * (1 + slippageRate) : price * (1 - slippageRate);
  const notional = executionPrice * Math.abs(quantity);
  return {
    executionPrice,
    commission: notional * commissionRate,
    slippage: Math.abs(executionPrice - price) * Math.abs(quantity),
    total: notional * commissionRate + Math.abs(executionPrice - price) * Math.abs(quantity),
  };
}

export function indicatorSnapshot(closes: number[]) {
  const ma = (series: IndicatorSeries) => series[series.length - 1] ?? null;
  return {
    ma5: ma(sma(closes, 5)),
    ma10: ma(sma(closes, 10)),
    ma20: ma(sma(closes, 20)),
    ma60: ma(sma(closes, 60)),
    rsi: ma(rsi(closes, 14)),
    macd: ma(macd(closes).macd),
    macdSignal: ma(macd(closes).signal),
    bollUpper: ma(bollingerBands(closes, 20, 2).upper),
    bollLower: ma(bollingerBands(closes, 20, 2).lower),
  };
}
