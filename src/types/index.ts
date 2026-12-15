export type Market = 'US' | 'CN';
export type Currency = 'USD' | 'CNY';
export type PeriodKey = '1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';

export interface PriceBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjustedClose: number;
  volume: number;
}

export interface Instrument {
  symbol: string;
  name: string;
  sector: string;
  market: Market;
  currency: Currency;
  sharesOutstanding: number;
  pe: number;
  pb: number;
  roe: number;
  profitMargin: number;
  debtToEquity: number;
  description: string;
  model: {
    startPrice: number;
    annualDrift: number;
    annualVol: number;
    beta: number;
    baseVolume: number;
  };
}

export interface IndexDefinition {
  symbol: string;
  name: string;
  shortName: string;
  region: string;
  currency: Currency;
  model: {
    startPrice: number;
    annualDrift: number;
    annualVol: number;
    beta: number;
  };
}

export interface Quote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose?: number;
  volume: number;
  currency: Currency;
}

export interface FactorScores {
  size: number;
  value: number;
  momentum: number;
  volatility: number;
  quality: number;
  composite: number;
}

export interface FactorRow extends FactorScores {
  symbol: string;
  name: string;
  sector: string;
  market: Market;
  rank: number;
}

export interface FactorWeights {
  size: number;
  value: number;
  momentum: number;
  volatility: number;
  quality: number;
}

export type StrategyId = 'buy-hold' | 'ma-crossover' | 'momentum' | 'mean-reversion' | 'multi-factor';

export interface BacktestConfig {
  strategy: StrategyId;
  symbol: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  shortMa: number;
  longMa: number;
  momentumLookback: number;
  meanReversionLookback: number;
  entryThreshold: number;
  exitThreshold: number;
  commissionRate: number;
  slippageRate: number;
  selectedStockCount: number;
  rebalanceFrequency: number;
  riskFreeRate: number;
}

export interface Trade {
  date: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  executionPrice: number;
  quantity: number;
  transactionCost: number;
  slippageCost: number;
  portfolioValue: number;
  reason: string;
}

export interface PerformanceMetrics {
  totalReturn: number;
  cagr: number;
  annualizedVolatility: number;
  sharpeRatio: number;
  maxDrawdown: number;
  winRate: number;
  numberOfTrades: number;
  alpha: number;
  beta: number;
  finalValue: number;
}

export interface EquityPoint {
  date: string;
  strategy: number;
  benchmark: number;
  drawdown: number;
  benchmarkDrawdown: number;
  position: number;
  cash: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  equityCurve: EquityPoint[];
  metrics: PerformanceMetrics;
  benchmarkMetrics: PerformanceMetrics;
  trades: Trade[];
  monthlyReturns: MonthlyReturn[];
  benchmarkSymbol: string;
}

export interface MonthlyReturn {
  month: string;
  year: number;
  monthIndex: number;
  ret: number;
}

export interface RiskMetrics {
  dailyReturn: number;
  cumulativeReturn: number;
  annualizedReturn: number;
  annualizedVolatility: number;
  sharpeRatio: number;
  maxDrawdown: number;
  beta: number;
  correlation: number;
  periodStart: string;
  periodEnd: string;
  observations: number;
}

export interface PortfolioMetrics {
  expectedReturn: number;
  volatility: number;
  sharpeRatio: number;
}

export type OptimizationMethod = 'equal' | 'min-variance' | 'max-sharpe' | 'manual';

export interface DataBadgeInfo {
  source: string;
  type: 'SIMULATED' | 'SAMPLE' | 'LIVE' | 'EMPTY';
  updated: string;
  detail?: string;
}
