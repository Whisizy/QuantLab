import { useMemo, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip as RTooltip,
  XAxis, YAxis,
} from 'recharts';
import { AlertTriangle, Play, RotateCcw, Settings2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ChartTooltip } from '@/components/common/ChartKit';
import { MetricCard } from '@/components/common/MetricCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_BACKTEST_CONFIG, runAllStrategies, runBacktest, STRATEGY_OPTIONS, validateBacktestConfig } from '@/lib/backtest';
import { getInstrument, INSTRUMENTS, TRADING_DATES } from '@/data/marketData';
import { cn, clamp, formatCurrency, formatNumber, formatPercent, signedClass } from '@/lib/utils';
import type { BacktestConfig, BacktestResult, StrategyId } from '@/types';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

function NumericField({ label, value, onChange, step = 1, min, max, hint }: {
  label: string; value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; hint?: string;
}) {
  return (
    <div>
      <Label title={hint}>{label}</Label>
      <Input type="number" value={value} step={step} min={min} max={max}
        onChange={(event) => onChange(Number(event.target.value))} className="tabular" />
    </div>
  );
}

export function Backtesting() {
  const { tx } = useI18n();
  useLiveData();
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_BACKTEST_CONFIG);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [comparison, setComparison] = useState<{ strategy: StrategyId; label: string; result: BacktestResult }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const setField = <K extends keyof BacktestConfig>(key: K, value: BacktestConfig[K]) => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const run = () => {
    const errors = validateBacktestConfig(config);
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    setRunning(true);
    setError(null);
    window.setTimeout(() => {
      try {
        const next = runBacktest(config);
        const all = runAllStrategies(config);
        setResult(next);
        setComparison(all);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Backtest failed. Check your parameters.');
        setResult(null);
        setComparison([]);
      } finally {
        setRunning(false);
      }
    }, 300);
  };

  const reset = () => {
    setConfig({ ...DEFAULT_BACKTEST_CONFIG });
    setError(null);
  };

  const tradeMarkers = useMemo(() => {
    if (!result) return [];
    const buyDates = new Set(result.trades.filter((trade) => trade.action === 'BUY').map((trade) => trade.date));
    const sellDates = new Set(result.trades.filter((trade) => trade.action === 'SELL').map((trade) => trade.date));
    return result.equityCurve.map((point) => ({
      ...point,
      buyMarker: buyDates.has(point.date) ? point.strategy : null,
      sellMarker: sellDates.has(point.date) ? point.strategy : null,
    }));
  }, [result]);

  const best = useMemo(() => comparison.length > 0
    ? [...comparison].sort((a, b) => b.result.metrics.sharpeRatio - a.result.metrics.sharpeRatio)[0]
    : null, [comparison]);

  const strategyLabel = STRATEGY_OPTIONS.find((option) => option.id === config.strategy)?.label ?? '';
  const instrument = getInstrument(config.symbol);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx('Module 04 · Quantitative Strategy Engine')}
        title={tx('Strategy Backtesting')}
        symbol={config.symbol}
        description={tx('Configure a strategy, run an event-driven simulation with next-day execution, and compare risk-adjusted results against the same benchmark and period.')}
        actions={<Button onClick={run} disabled={running} size="lg" className="min-w-[160px]">
          <Play className="h-4 w-4" /> {running ? tx('Running…') : tx('Run Backtest')}
        </Button>}
      />

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-negative/40 bg-negative/10 px-3 py-2.5 text-xs text-negative">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div><p className="font-semibold">{tx('Unable to run backtest')}</p><p className="mt-0.5 text-negative/90">{error}</p></div>
        </div>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2"><Settings2 className="h-4 w-4 text-brand-light" />{tx('Strategy Configuration')}</CardTitle>
          <Button variant="ghost" size="sm" onClick={reset}><RotateCcw className="h-3 w-3" />{tx('Reset parameters')}</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="md:col-span-2">
              <Label>{tx('Strategy')}</Label>
              <Select value={config.strategy} onValueChange={(value) => setField('strategy', value as StrategyId)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STRATEGY_OPTIONS.map((option) => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
              <p className="mt-1 text-[10px] text-ink-muted">{STRATEGY_OPTIONS.find((option) => option.id === config.strategy)?.description}</p>
            </div>
            <div>
              <Label>{tx('Stock Ticker')}</Label>
              <Select value={config.symbol} onValueChange={(value) => setField('symbol', value)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INSTRUMENTS.map((item) => <SelectItem key={item.symbol} value={item.symbol}>{item.symbol} · {item.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>{tx('Benchmark')}</Label>
              <Input value={instrument?.market === 'CN' ? 'CSI 300 (000300.SH)' : 'S&P 500 (SPX)'} readOnly className="text-ink-secondary" />
            </div>
            <div><Label>{tx('Start Date')}</Label><Input type="date" min={TRADING_DATES[0]} max={config.endDate} value={config.startDate} onChange={(e) => setField('startDate', e.target.value)} /></div>
            <div><Label>{tx('End Date')}</Label><Input type="date" min={config.startDate} max={TRADING_DATES[TRADING_DATES.length - 1]} value={config.endDate} onChange={(e) => setField('endDate', e.target.value)} /></div>
            <NumericField label={tx('Initial Capital ($)')} value={config.initialCapital} step={10000} min={1} onChange={(v) => setField('initialCapital', v)} />
            <NumericField label={tx('Risk-Free Rate (%)')} value={config.riskFreeRate * 100} step={0.5} min={0} max={20} onChange={(v) => setField('riskFreeRate', v / 100)} />
            <NumericField label={tx('Short MA (days)')} value={config.shortMa} min={2} onChange={(v) => setField('shortMa', Math.round(v))} />
            <NumericField label={tx('Long MA (days)')} value={config.longMa} min={3} onChange={(v) => setField('longMa', Math.round(v))} />
            <NumericField label={tx('Momentum Lookback')} value={config.momentumLookback} min={2} onChange={(v) => setField('momentumLookback', Math.round(v))} />
            <NumericField label={tx('Mean Rev. Lookback')} value={config.meanReversionLookback} min={2} onChange={(v) => setField('meanReversionLookback', Math.round(v))} />
            <NumericField label={tx('Entry Z Threshold')} value={config.entryThreshold} step={0.1} max={0} onChange={(v) => setField('entryThreshold', v)} />
            <NumericField label={tx('Exit Z Threshold')} value={config.exitThreshold} step={0.1} onChange={(v) => setField('exitThreshold', v)} />
            <NumericField label={tx('Commission (%)')} value={config.commissionRate * 100} step={0.05} min={0} max={10} onChange={(v) => setField('commissionRate', v / 100)} />
            <NumericField label={tx('Slippage (%)')} value={config.slippageRate * 100} step={0.05} min={0} max={10} onChange={(v) => setField('slippageRate', v / 100)} />
            <NumericField label={tx('Selected Stocks (multi-factor)')} value={config.selectedStockCount} min={1} max={INSTRUMENTS.length} onChange={(v) => setField('selectedStockCount', Math.round(v))} />
            <NumericField label={tx('Rebalance Every (days)')} value={config.rebalanceFrequency} min={1} onChange={(v) => setField('rebalanceFrequency', Math.round(v))} />
          </div>
          <div className="rounded border border-terminal-border bg-terminal-bg/40 px-3 py-2 text-[10px] leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink-primary">{tx('Execution model:')}</span> Signals computed at day <span className="font-mono">t</span> close are executed at day
            <span className="font-mono"> t+1 </span>open (no look-ahead). Commission and slippage are charged on every fill. Fractional shares allowed.
            Annualization: 252 trading days · Sharpe uses R<sub>f</sub> = {formatPercent(config.riskFreeRate, 1)} · Alpha is annualized OLS intercept.
          </div>
        </CardContent>
      </Card>

      {result && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="blue">{strategyLabel}</Badge>
            <Badge variant="outline">{config.symbol}</Badge>
            <Badge variant="outline">{result.equityCurve[0]?.date} → {result.equityCurve[result.equityCurve.length - 1]?.date}</Badge>
            <Badge variant="outline">{result.equityCurve.length} {tx('sessions')}</Badge>
            <StatusBadge symbol={config.symbol} />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <MetricCard label={tx('Total Return')} value={formatPercent(result.metrics.totalReturn, 2, true)} valueClassName={signedClass(result.metrics.totalReturn)} hint={tx('Final equity / initial capital − 1')} />
            <MetricCard label={tx('CAGR')} value={formatPercent(result.metrics.cagr, 2, true)} valueClassName={signedClass(result.metrics.cagr)} hint="(End / Start)^(252 / days) − 1" />
            <MetricCard label={tx('Sharpe Ratio')} value={formatNumber(result.metrics.sharpeRatio)} valueClassName={signedClass(result.metrics.sharpeRatio)} hint="(annualized return − Rf) / annualized volatility" />
            <MetricCard label={tx('Max Drawdown')} value={formatPercent(result.metrics.maxDrawdown, 2)} valueClassName="text-negative" hint={tx('Largest peak-to-trough equity decline')} />
            <MetricCard label={tx('Ann. Volatility')} value={formatPercent(result.metrics.annualizedVolatility, 2)} hint={tx('Daily return std × √252')} />
            <MetricCard label={tx('Win Rate')} value={formatPercent(result.metrics.winRate, 1)} hint={tx('Winning closed trades / total closed trades')} />
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>{tx('Strategy Equity Curve')}</CardTitle>
                <p className="mt-1 text-2xs text-ink-secondary">Strategy vs {result.benchmarkSymbol} benchmark, normalized to {formatCurrency(config.initialCapital, 0)} · ▲ entry / ◆ exit markers</p>
              </div>
              <div className="flex gap-3 text-2xs text-ink-secondary">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand" />{tx('Strategy')}</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-400" />{tx('Benchmark')}</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={tradeMarkers} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
                    <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(0, 7)} minTickGap={45} tick={{ fill: '#64748B' }} />
                    <YAxis tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`} tick={{ fill: '#64748B' }} width={58} />
                    <RTooltip content={<ChartTooltip formatValue={(v, name) => name === 'Position %' ? `${v.toFixed(0)}%` : formatCurrency(v)} />} />
                    <Area type="monotone" dataKey="strategy" name={tx('Strategy')} stroke="#3B82F6" strokeWidth={2} fill="rgba(59,130,246,0.13)" isAnimationActive={false} />
                    <Line type="monotone" dataKey="benchmark" name={tx('Benchmark')} stroke="#F59E0B" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                    <Scatter dataKey="buyMarker" name="Buy" fill="#22C55E" shape="triangle" isAnimationActive={false} />
                    <Scatter dataKey="sellMarker" name="Sell" fill="#EF4444" shape="diamond" isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>{tx('Drawdown Curve')}</CardTitle></CardHeader>
              <CardContent>
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.equityCurve} margin={{ top: 6, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(0, 7)} minTickGap={40} tick={{ fill: '#64748B' }} />
                      <YAxis tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`} tick={{ fill: '#64748B' }} width={48} />
                      <RTooltip content={<ChartTooltip formatValue={(v) => formatPercent(v, 2)} />} />
                      <Area type="monotone" dataKey="drawdown" name={tx('Strategy drawdown')} stroke="#EF4444" fill="rgba(239,68,68,0.22)" isAnimationActive={false} />
                      <Area type="monotone" dataKey="benchmarkDrawdown" name={tx('Benchmark drawdown')} stroke="#94A3B8" fill="rgba(148,163,184,0.05)" strokeOpacity={0.6} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{tx('Monthly Return Heatmap')}</CardTitle>
                <p className="mt-1 text-2xs text-ink-secondary">{tx('Monthly strategy returns · green positive, red negative')}</p>
              </CardHeader>
              <CardContent>
                <MonthlyHeatmap returns={result.monthlyReturns} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>{tx('Trading History')}</CardTitle>
                <p className="mt-1 text-2xs text-ink-secondary">{result.trades.length} fills · execution at next trading day open</p>
              </div>
              <Badge variant="outline">{formatNumber(result.metrics.numberOfTrades)} {tx('trades')}</Badge>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <div className="max-h-[360px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow>
                      {[tx('Trade Date'), tx('Stock'), tx('Action'), tx('Execution Price'), tx('Quantity'), tx('Transaction Cost'), tx('Slippage'), tx('Portfolio Value')].map((head) => (
                        <TableHead key={head} className={cn(
                          [tx('Execution Price'), tx('Quantity'), tx('Transaction Cost'), tx('Slippage'), tx('Portfolio Value')].includes(head) && 'text-right',
                        )}>{head}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.trades.length === 0 ? (
                      <TableRow><TableCell colSpan={8} className="py-6 text-center text-ink-muted">{tx('No trades were triggered in this period.')}</TableCell></TableRow>
                    ) : result.trades.slice().reverse().map((trade, i) => (
                      <TableRow key={`${trade.date}-${trade.symbol}-${i}`}>
                        <TableCell className="font-mono text-ink-secondary">{trade.date}</TableCell>
                        <TableCell className="font-mono font-semibold">{trade.symbol}</TableCell>
                        <TableCell><Badge variant={trade.action === 'BUY' ? 'positive' : 'negative'}>{trade.action}</Badge></TableCell>
                        <TableCell className="tabular text-right font-mono">{formatCurrency(trade.executionPrice, 2, instrument?.currency)}</TableCell>
                        <TableCell className="tabular text-right font-mono">{formatNumber(trade.quantity, 4)}</TableCell>
                        <TableCell className="tabular text-right font-mono text-ink-secondary">{formatCurrency(trade.transactionCost, 2)}</TableCell>
                        <TableCell className="tabular text-right font-mono text-ink-secondary">{formatCurrency(trade.slippageCost, 2)}</TableCell>
                        <TableCell className="tabular text-right font-mono">{formatCurrency(trade.portfolioValue, 0)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{tx('Strategy Comparison')}</CardTitle>
              <p className="mt-1 text-2xs text-ink-secondary">{tx('All strategies run on the same symbol, date range, capital and cost assumptions')}</p>
            </CardHeader>
            <CardContent>
              {best && (
                <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-brand/40 bg-brand/[0.08] px-3 py-2.5">
                  <Badge variant="blue">{tx('Highest Sharpe')}</Badge>
                  <span className="text-sm font-semibold text-ink-primary">{best.label}</span>
                  <span className="tabular font-mono text-xs text-brand-light">Sharpe {formatNumber(best.result.metrics.sharpeRatio)}</span>
                  <span className="tabular font-mono text-xs text-negative">Max DD {formatPercent(best.result.metrics.maxDrawdown, 2)}</span>
                </div>
              )}
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {[tx('Strategy'), tx('Total Return'), tx('CAGR'), 'Sharpe', 'Max DD', tx('Ann. Vol'), tx('Trades')].map((head, i) => (
                          <TableHead key={head} className={cn(i > 0 && 'text-right')}>{head}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparison.map((entry) => {
                        const m = entry.result.metrics;
                        const isBest = best?.strategy === entry.strategy;
                        return (
                          <TableRow key={entry.strategy} className={cn(isBest && 'bg-brand/[0.07]')}>
                            <TableCell className="font-semibold">{entry.label}{isBest && <Badge variant="blue" className="ml-2">{tx('Best')}</Badge>}</TableCell>
                            <TableCell className={cn('tabular text-right font-mono', signedClass(m.totalReturn))}>{formatPercent(m.totalReturn, 2, true)}</TableCell>
                            <TableCell className={cn('tabular text-right font-mono', signedClass(m.cagr))}>{formatPercent(m.cagr, 2, true)}</TableCell>
                            <TableCell className="tabular text-right font-mono font-semibold">{formatNumber(m.sharpeRatio)}</TableCell>
                            <TableCell className="tabular text-right font-mono text-negative">{formatPercent(m.maxDrawdown, 2)}</TableCell>
                            <TableCell className="tabular text-right font-mono text-ink-secondary">{formatPercent(m.annualizedVolatility, 2)}</TableCell>
                            <TableCell className="tabular text-right font-mono text-ink-secondary">{m.numberOfTrades}</TableCell>
                          </TableRow>
                        );
                      })}
                      <TableRow className="border-t-2 border-terminal-border bg-terminal-bg/50">
                        <TableCell className="font-semibold text-amber-400">Benchmark ({result.benchmarkSymbol})</TableCell>
                        <TableCell className={cn('tabular text-right font-mono', signedClass(result.benchmarkMetrics.totalReturn))}>{formatPercent(result.benchmarkMetrics.totalReturn, 2, true)}</TableCell>
                        <TableCell className={cn('tabular text-right font-mono', signedClass(result.benchmarkMetrics.cagr))}>{formatPercent(result.benchmarkMetrics.cagr, 2, true)}</TableCell>
                        <TableCell className="tabular text-right font-mono">{formatNumber(result.benchmarkMetrics.sharpeRatio)}</TableCell>
                        <TableCell className="tabular text-right font-mono text-negative">{formatPercent(result.benchmarkMetrics.maxDrawdown, 2)}</TableCell>
                        <TableCell className="tabular text-right font-mono text-ink-secondary">{formatPercent(result.benchmarkMetrics.annualizedVolatility, 2)}</TableCell>
                        <TableCell className="text-right font-mono text-ink-muted">—</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
                <div>
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison.map((entry) => ({ name: entry.label.split(' ')[0], sharpe: entry.result.metrics.sharpeRatio }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 9 }} interval={0} />
                        <YAxis tick={{ fill: '#64748B' }} width={42} />
                        <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(3)} />} />
                        <Bar dataKey="sharpe" name={tx('Sharpe ratio')} fill="#3B82F6" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1 rounded border border-terminal-border bg-terminal-bg/40 p-2.5 text-[10px] text-ink-secondary">
                    <p><span className="font-semibold text-ink-primary">{tx('Alpha:')}</span> {formatPercent(result.metrics.alpha, 2, true)} annualized vs benchmark</p>
                    <p><span className="font-semibold text-ink-primary">{tx('Beta:')}</span> {formatNumber(result.metrics.beta)} from OLS on benchmark returns</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {!result && !running && !error && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Play className="h-8 w-8 text-ink-muted" />
            <p className="text-sm font-semibold text-ink-secondary">{tx('Ready to backtest')}</p>
            <p className="max-w-md text-xs text-ink-muted">{tx('Adjust parameters above and click')} <span className="text-brand-light">{tx('Run Backtest')}</span> {tx('to generate equity curves, trade logs, monthly returns and a five-strategy comparison.')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function MonthlyHeatmap({ returns }: { returns: { month: string; year: number; monthIndex: number; ret: number }[] }) {
  const years = [...new Set(returns.map((item) => item.year))].sort();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const lookup = new Map(returns.map((item) => [`${item.year}-${item.monthIndex}`, item.ret]));
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]">
        <div className="mb-1 grid grid-cols-[48px_repeat(12,minmax(28px,1fr))] gap-1">
          <div />
          {monthNames.map((name) => <div key={name} className="text-center font-mono text-[9px] text-ink-muted">{name}</div>)}
        </div>
        <div className="space-y-1">
          {years.map((year) => (
            <div key={year} className="grid grid-cols-[48px_repeat(12,minmax(28px,1fr))] gap-1">
              <div className="flex items-center font-mono text-[10px] text-ink-secondary">{year}</div>
              {monthNames.map((_, monthIndex) => {
                const value = lookup.get(`${year}-${monthIndex + 1}`);
                if (value === undefined) return <div key={monthIndex} className="h-7 rounded bg-terminal-bg/40" />;
                const intensity = clamp(Math.abs(value) / 0.1, 0.12, 1);
                return (
                  <div
                    key={monthIndex}
                    title={`${year}-${String(monthIndex + 1).padStart(2, '0')}: ${formatPercent(value, 2, true)}`}
                    className="flex h-7 cursor-help items-center justify-center rounded text-[9px] font-semibold text-white/90"
                    style={{ background: value >= 0 ? `rgba(34,197,94,${intensity * 0.85})` : `rgba(239,68,68,${intensity * 0.85})` }}
                  >
                    {(value * 100).toFixed(0)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
