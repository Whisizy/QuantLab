import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar, CartesianGrid, ComposedChart, Line, LineChart, Area, Customized, ReferenceLine,
  ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts';
import { Activity, Search, Sigma } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ChartTooltip, LegendSwatch } from '@/components/common/ChartKit';
import { MetricCard } from '@/components/common/MetricCard';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getBenchmarkSymbol, getFundamentals, getInstrument, getPriceSeries, getQuote, searchInstruments, sliceByPeriod } from '@/data/marketData';
import { bollingerBands, macd, rsi, sma } from '@/lib/indicators';
import { computeRiskMetrics } from '@/lib/performance';
import { cn, clamp, formatCompact, formatCurrency, formatNumber, formatPercent, signedClass } from '@/lib/utils';
import type { PeriodKey } from '@/types';
import { useI18n } from '@/i18n';
import { hasLiveHistory } from '@/data/liveData';
import { useLiveData } from '@/context/LiveDataContext';

type ChartType = 'candle' | 'line' | 'area';
const PERIODS: PeriodKey[] = ['1M', '3M', '6M', '1Y', 'ALL'];
const QUICK = ['AAPL', 'MSFT', 'NVDA', 'TSLA', '600519.SH', '300750.SZ', '000858.SZ'];

interface Scale {
  (value: string | number): number;
  bandwidth?: () => number;
}

interface CandleProps {
  xAxisMap?: Record<string, { scale: Scale }>;
  yAxisMap?: Record<string, { scale: (value: number) => number }>;
  data: {
    date: string; open: number; close: number; high: number; low: number;
  }[];
}

function Candlesticks({ xAxisMap, yAxisMap, data }: CandleProps) {
  const xAxis = xAxisMap?.[0];
  const yAxis = yAxisMap?.[0];
  if (!xAxis || !yAxis) return null;
  const bandwidth = xAxis.scale.bandwidth?.() ?? 8;
  const bodyWidth = clamp(bandwidth * 0.62, 2, 14);
  return (
    <g>
      {data.map((candle, i) => {
        const center = xAxis.scale(candle.date) + bandwidth / 2;
        if (!Number.isFinite(center)) return null;
        const yOpen = yAxis.scale(candle.open);
        const yClose = yAxis.scale(candle.close);
        const yHigh = yAxis.scale(candle.high);
        const yLow = yAxis.scale(candle.low);
        if (![yOpen, yClose, yHigh, yLow].every(Number.isFinite)) return null;
        const rising = candle.close >= candle.open;
        const color = rising ? '#22C55E' : '#EF4444';
        const top = Math.min(yOpen, yClose);
        const bodyHeight = Math.max(1, Math.abs(yClose - yOpen));
        return (
          <g key={`${candle.date}-${i}`}>
            <line x1={center} x2={center} y1={yHigh} y2={yLow} stroke={color} strokeWidth={1} />
            <rect x={center - bodyWidth / 2} y={top} width={bodyWidth} height={bodyHeight} fill={color} stroke={color} opacity={0.9} rx={0.5} />
          </g>
        );
      })}
    </g>
  );
}

export function StockAnalysis() {
  const { tx } = useI18n();
  const liveData = useLiveData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [symbol, setSymbol] = useState(searchParams.get('symbol') ?? 'AAPL');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [period, setPeriod] = useState<PeriodKey>('6M');
  const [riskFreeRate, setRiskFreeRate] = useState(0.03);
  const [indicators, setIndicators] = useState({
    ma5: false, ma10: false, ma20: true, ma60: false, macd: false, rsi: false, boll: false,
  });

  useEffect(() => {
    const next = searchParams.get('symbol');
    if (next && next !== symbol) setSymbol(next);
  }, [searchParams, symbol]);

  const instrument = getInstrument(symbol) ?? getInstrument('AAPL')!;
  const activeSymbol = getInstrument(symbol) ? symbol : 'AAPL';
  const allBars = useMemo(() => getPriceSeries(activeSymbol), [activeSymbol, liveData.version]);
  const fundamentals = useMemo(() => getFundamentals(activeSymbol), [activeSymbol, liveData.version]);
  const marketQuote = useMemo(() => getQuote(activeSymbol), [activeSymbol, liveData.version]);
  const lastBar = allBars[allBars.length - 1];
  const quote = { ...(lastBar ?? { close: 0, volume: 0 }), close: marketQuote?.price ?? 0 };
  const previous = { close: marketQuote?.previousClose ?? allBars[allBars.length - 2]?.close ?? marketQuote?.price ?? 0 };
  const dailyReturn = marketQuote?.changePercent ?? 0;

  const indicatorSeries = useMemo(() => {
    const closes = allBars.map((bar) => bar.close);
    const boll = bollingerBands(closes, 20, 2);
    const macdData = macd(closes);
    return {
      ma5: sma(closes, 5), ma10: sma(closes, 10), ma20: sma(closes, 20), ma60: sma(closes, 60),
      bollUpper: boll.upper, bollLower: boll.lower, bollMiddle: boll.middle,
      macd: macdData.macd, macdSignal: macdData.signal, macdHist: macdData.histogram,
      rsi: rsi(closes, 14),
    };
  }, [allBars]);

  const fullData = useMemo(() => allBars.map((bar, i) => ({
    ...bar,
    ma5: indicatorSeries.ma5[i], ma10: indicatorSeries.ma10[i], ma20: indicatorSeries.ma20[i], ma60: indicatorSeries.ma60[i],
    bollUpper: indicatorSeries.bollUpper[i], bollLower: indicatorSeries.bollLower[i], bollMiddle: indicatorSeries.bollMiddle[i],
    macd: indicatorSeries.macd[i], macdSignal: indicatorSeries.macdSignal[i], macdHist: indicatorSeries.macdHist[i],
    rsi: indicatorSeries.rsi[i],
  })), [allBars, indicatorSeries]);

  const windowData = useMemo(() => {
    const sliced = sliceByPeriod(fullData, period);
    return chartType === 'candle' ? sliced.slice(-120) : sliced;
  }, [fullData, period, chartType]);

  const riskMetrics = useMemo(() => {
    const bars = sliceByPeriod(allBars, period === 'ALL' ? 'ALL' : period);
    if (bars.length < 2) return computeRiskMetrics([1, 1], [1, 1], { periodStart: '', periodEnd: '', riskFreeRate });
    const indexBars = getPriceSeries(getBenchmarkSymbol(instrument.market));
    const source = indexBars.length > 1 ? indexBars : allBars;
    const benchmark = source.filter((bar) => bar.date >= bars[0].date && bar.date <= bars[bars.length - 1].date);
    return computeRiskMetrics(bars.map((bar) => bar.close), benchmark.map((bar) => bar.close), {
      periodStart: bars[0].date,
      periodEnd: bars[bars.length - 1].date,
      riskFreeRate,
    });
  }, [allBars, period, instrument.market, riskFreeRate]);

  const searchResults = useMemo(() => query.trim() ? searchInstruments(query, 8) : [], [query]);

  const selectSymbol = async (next: string) => {
    await liveData.load(next);
    setSymbol(next);
    setSearchParams({ symbol: next });
    setQuery('');
    setSearchOpen(false);
  };

  const toggle = (key: keyof typeof indicators) => setIndicators((current) => ({ ...current, [key]: !current[key] }));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx('Module 02 · Single-Asset Analytics')}
        title={tx('Stock Analysis')}
        symbol={activeSymbol}
        description={tx('Search the instrument universe, inspect price action with technical overlays, and evaluate risk-adjusted return with transparent annualization.')}
        actions={
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <Input value={query} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)} placeholder={tx('Search ticker or company…')} className="pl-8" />
            {searchOpen && query.trim() && (
              <div className="absolute left-0 right-0 top-10 z-50 rounded-md border border-terminal-border bg-terminal-card shadow-2xl">
                {searchResults.length === 0 ? <p className="px-3 py-2 text-xs text-ink-muted">{tx('No matches.')}</p> : searchResults.map((item) => (
                  <button key={item.symbol} onClick={() => void selectSymbol(item.symbol)} className="flex w-full items-center justify-between border-b border-terminal-border/60 px-3 py-2 text-left last:border-0 hover:bg-brand/10">
                    <div><p className="font-mono text-xs font-semibold">{item.symbol}</p><p className="text-[10px] text-ink-secondary">{item.name}</p></div>
                    <Badge variant="outline">{item.market}</Badge>
                  </button>
                ))}
              </div>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-ink-muted">{tx('Quick select')}</span>
        {QUICK.map((item) => (
          <button key={item} onClick={() => void selectSymbol(item)}
            className={cn('rounded border px-2 py-1 font-mono text-[10px] transition-colors',
              activeSymbol === item ? 'border-brand/60 bg-brand/15 text-brand-light' : 'border-terminal-border text-ink-secondary hover:border-brand/40 hover:text-ink-primary')}>
            {item}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blue">{activeSymbol}</Badge>
              <span className="text-lg font-semibold text-ink-primary">{instrument.name}</span>
              <Badge variant="outline">{instrument.sector}</Badge>
              <Badge variant="outline">{instrument.market} · {instrument.currency}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">{instrument.description}</p>
          </div>
          <div className="flex items-end gap-6">
            <div>
              <div className="mb-1 flex items-center gap-2"><StatusBadge symbol={activeSymbol} /><span className="font-mono text-[9px] text-ink-muted">Finnhub</span></div>
              <p className="tabular font-mono text-3xl font-bold text-ink-primary">{formatCurrency(quote.close, 2, instrument.currency)}</p>
              <p className={cn('tabular mt-0.5 font-mono text-xs', signedClass(dailyReturn))}>
                {dailyReturn >= 0 ? '+' : ''}{formatCurrency(quote.close - previous.close, 2, instrument.currency)} ({formatPercent(dailyReturn, 2, true)})
              </p>
            </div>
            <div className="hidden border-l border-terminal-border pl-6 sm:block">
              <p className="text-2xs uppercase tracking-wider text-ink-muted">{tx('Market cap')}</p>
              <p className="tabular mt-1 font-mono text-lg font-semibold text-ink-primary">{formatCompact(fundamentals?.marketCap ?? 0, instrument.currency === 'CNY' ? '¥' : '$')}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <MetricCard compact label={tx('Volume')} value={formatCompact(quote.volume)} />
        <MetricCard compact label={tx('P/E Ratio')} value={formatNumber(fundamentals?.pe ?? 0)} hint={tx('Price / Earnings per share')} />
        <MetricCard compact label={tx('P/B Ratio')} value={formatNumber(fundamentals?.pb ?? 0)} hint={tx('Price / Book value per share')} />
        <MetricCard compact label={tx('Beta vs Benchmark')} value={formatNumber(riskMetrics.beta)} hint={tx('Cov(stock, benchmark) / Var(benchmark)')} />
        <MetricCard compact label={tx('ROE')} value={formatPercent((fundamentals?.roe ?? 0) / 100, 1)} />
        <MetricCard compact label={tx('Profit Margin')} value={formatPercent((fundamentals?.profitMargin ?? 0) / 100, 1)} />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-brand-light" />{tx('Price Chart & Technical Indicators')}</CardTitle>
            <p className="mt-1 text-2xs text-ink-secondary">{hasLiveHistory(activeSymbol) ? tx('Live history from the configured provider when available · falls back to simulated OHLC') : tx('Simulated OHLC history · adjusted close equals close (no dividends in sample data)')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={chartType} onValueChange={(value) => setChartType(value as ChartType)}>
              <TabsList>
                <TabsTrigger value="candle">{tx('Candlestick')}</TabsTrigger>
                <TabsTrigger value="line">{tx('Line')}</TabsTrigger>
                <TabsTrigger value="area">{tx('Area')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Tabs value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}>
              <TabsList>
                {PERIODS.map((item) => <TabsTrigger key={item} value={item}>{item}</TabsTrigger>)}
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded border border-terminal-border bg-terminal-bg/40 px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">{tx('Overlays')}</span>
            {([['ma5', 'MA5', '#F59E0B'], ['ma10', 'MA10', '#A855F7'], ['ma20', 'MA20', '#3B82F6'], ['ma60', 'MA60', '#22D3EE'], ['boll', tx('Bollinger'), '#94A3B8'], ['macd', 'MACD', '#F472B6'], ['rsi', 'RSI', '#84CC16']] as const).map(([key, label, color]) => (
              <label key={key} className="flex cursor-pointer items-center gap-1.5 text-2xs text-ink-secondary">
                <Checkbox checked={indicators[key]} onCheckedChange={() => toggle(key)} />
                <LegendSwatch color={color}>{label}</LegendSwatch>
              </label>
            ))}
          </div>

          <div className={cn('w-full', chartType === 'candle' ? 'h-[400px]' : 'h-[340px]')}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={windowData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} minTickGap={55} tick={{ fill: '#64748B' }} />
                <YAxis domain={['auto', 'auto']} tickFormatter={(value: number) => value >= 1000 ? value.toFixed(0) : value.toFixed(1)} tick={{ fill: '#64748B' }} width={58} orientation="right" />
                <RTooltip content={<ChartTooltip formatValue={(value) => `${instrument.currency === 'CNY' ? '¥' : '$'}${value.toFixed(2)}`} />} />
                {chartType === 'candle' && (
                  <>
                    <Line dataKey="close" stroke="none" dot={false} isAnimationActive={false} legendType="none" />
                    <Customized component={<Candlesticks data={windowData} />} />
                  </>
                )}
                {chartType === 'line' && <Line type="monotone" dataKey="close" name={tx('Close')} stroke="#3B82F6" strokeWidth={2} dot={false} isAnimationActive={false} />}
                {chartType === 'area' && <Area type="monotone" dataKey="close" name={tx('Close')} stroke="#3B82F6" strokeWidth={2} fill="rgba(59,130,246,0.18)" isAnimationActive={false} />}
                {indicators.ma5 && <Line type="monotone" dataKey="ma5" name="MA5" stroke="#F59E0B" strokeWidth={1.2} dot={false} connectNulls isAnimationActive={false} />}
                {indicators.ma10 && <Line type="monotone" dataKey="ma10" name="MA10" stroke="#A855F7" strokeWidth={1.2} dot={false} connectNulls isAnimationActive={false} />}
                {indicators.ma20 && <Line type="monotone" dataKey="ma20" name="MA20" stroke="#3B82F6" strokeWidth={1.2} dot={false} connectNulls isAnimationActive={false} />}
                {indicators.ma60 && <Line type="monotone" dataKey="ma60" name="MA60" stroke="#22D3EE" strokeWidth={1.2} dot={false} connectNulls isAnimationActive={false} />}
                {indicators.boll && (
                  <>
                    <Line type="monotone" dataKey="bollUpper" name={tx('Boll Upper')} stroke="#94A3B8" strokeDasharray="4 3" strokeWidth={1} dot={false} connectNulls isAnimationActive={false} />
                    <Line type="monotone" dataKey="bollMiddle" name={tx('Boll Mid')} stroke="#94A3B8" strokeOpacity={0.55} strokeWidth={1} dot={false} connectNulls isAnimationActive={false} />
                    <Line type="monotone" dataKey="bollLower" name={tx('Boll Lower')} stroke="#94A3B8" strokeDasharray="4 3" strokeWidth={1} dot={false} connectNulls isAnimationActive={false} />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {(indicators.macd || indicators.rsi) && (
            <div className="mt-2 grid gap-3 lg:grid-cols-2">
              {indicators.macd && (
                <div className="rounded border border-terminal-border bg-terminal-bg/30 p-2">
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">{tx('MACD (12, 26, 9)')}</p>
                  <div className="h-[130px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={windowData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} minTickGap={60} tick={{ fill: '#64748B' }} />
                        <YAxis tick={{ fill: '#64748B' }} width={44} />
                        <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(3)} />} />
                        <ReferenceLine y={0} stroke="#64748B" />
                        <Bar dataKey="macdHist" name={tx('Histogram')} fill="#3B82F6" opacity={0.65} isAnimationActive={false} />
                        <Line dataKey="macd" name="MACD" stroke="#F472B6" strokeWidth={1.3} dot={false} connectNulls isAnimationActive={false} />
                        <Line dataKey="macdSignal" name={tx('Signal')} stroke="#F59E0B" strokeWidth={1.3} dot={false} connectNulls isAnimationActive={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              {indicators.rsi && (
                <div className="rounded border border-terminal-border bg-terminal-bg/30 p-2">
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">{tx('RSI (14)')}</p>
                  <div className="h-[130px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={windowData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} minTickGap={60} tick={{ fill: '#64748B' }} />
                        <YAxis domain={[0, 100]} ticks={[0, 30, 70, 100]} tick={{ fill: '#64748B' }} width={36} />
                        <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(1)} />} />
                        <ReferenceLine y={70} stroke="#EF4444" strokeDasharray="3 3" />
                        <ReferenceLine y={30} stroke="#22C55E" strokeDasharray="3 3" />
                        <Line type="monotone" dataKey="rsi" name="RSI" stroke="#84CC16" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><Sigma className="h-4 w-4 text-brand-light" />{tx('Risk & Return Analysis')}</CardTitle>
            <p className="mt-1 text-2xs text-ink-secondary">
              Period: {riskMetrics.periodStart} → {riskMetrics.periodEnd} · {riskMetrics.observations} daily observations · benchmark {getBenchmarkSymbol(instrument.market)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild><span className="cursor-help text-2xs text-ink-secondary underline decoration-dotted">{tx('Assumptions')}</span></TooltipTrigger>
              <TooltipContent className="max-w-xs">{tx('252 trading days per year. Sample standard deviation (n−1). Risk-free rate applied to Sharpe ratio. Beta from OLS of stock returns on benchmark returns.')}</TooltipContent>
            </Tooltip>
            <label className="flex items-center gap-1.5 text-2xs text-ink-secondary">
              R<sub>f</sub>
              <Input type="number" step="0.01" min="0" max="0.2" value={riskFreeRate}
                onChange={(event) => setRiskFreeRate(clamp(Number(event.target.value) || 0, 0, 0.2))}
                className="h-7 w-20 px-2 text-center" />
            </label>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label={tx('Daily Return')} value={formatPercent(riskMetrics.dailyReturn, 3, true)} hint={tx('rₜ = Pₜ / Pₜ₋₁ − 1')} valueClassName={signedClass(riskMetrics.dailyReturn)} />
            <MetricCard label={tx('Cumulative Return')} value={formatPercent(riskMetrics.cumulativeReturn, 2, true)} hint={tx('P_end / P_start − 1')} valueClassName={signedClass(riskMetrics.cumulativeReturn)} />
            <MetricCard label={tx('Annualized Return')} value={formatPercent(riskMetrics.annualizedReturn, 2, true)} hint={tx('(1 + total return)^(252 / days) − 1')} valueClassName={signedClass(riskMetrics.annualizedReturn)} />
            <MetricCard label={tx('Annualized Volatility')} value={formatPercent(riskMetrics.annualizedVolatility, 2)} hint={tx('σ_daily × √252')} />
            <MetricCard label={tx('Sharpe Ratio')} value={formatNumber(riskMetrics.sharpeRatio)} hint={tx('(R_annual − R_f) / σ_annual')} valueClassName={signedClass(riskMetrics.sharpeRatio)} />
            <MetricCard label={tx('Maximum Drawdown')} value={formatPercent(riskMetrics.maxDrawdown, 2)} hint={tx('min(Vₜ / max(V₀…Vₜ) − 1)')} valueClassName="text-negative" />
            <MetricCard label={tx('Beta')} value={formatNumber(riskMetrics.beta)} hint="Cov(R_stock, R_market) / Var(R_market)" />
            <MetricCard label={tx('Correlation')} value={formatNumber(riskMetrics.correlation)} hint={tx('Pearson correlation of daily returns with benchmark')} />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[10px] text-amber-200/80">
        <Badge variant="warning">{tx('SIMULATED')}</Badge>{tx('OHLCV series and fundamentals are deterministic sample data. Technical indicators and risk statistics are computed live from this dataset.')}</div>
    </div>
  );
}
