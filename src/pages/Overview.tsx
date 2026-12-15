import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Newspaper, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ChartTooltip, Sparkline } from '@/components/common/ChartKit';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  getBreadthHistory, getInstrument, getMarketBreadth, getPriceSeries, getQuote,
  getSectorPerformance, INDICES, NEWS_ITEMS, sliceByPeriod,
} from '@/data/marketData';
import { annualizedVolatility } from '@/lib/performance';
import { simpleReturns } from '@/lib/statistics';
import { cn, clamp, formatCompact, formatNumber, formatPercent, signedClass } from '@/lib/utils';
import type { PeriodKey } from '@/types';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

const PALETTE = ['#3B82F6', '#A855F7', '#F59E0B', '#22D3EE', '#F472B6', '#84CC16', '#FB923C', '#22C55E'];
const PERIODS: PeriodKey[] = ['1D', '1W', '1M', '3M', '6M', '1Y'];

export function Overview() {
  const { tx } = useI18n();
  const liveData = useLiveData();
  const [period, setPeriod] = useState<PeriodKey>('1M');
  const [selected, setSelected] = useState<string[]>(['SPX', 'IXIC', '000300.SH']);

  useEffect(() => {
    if (liveData.loadedSymbols.length > 0) setSelected(liveData.loadedSymbols.slice(0, 3));
  }, [liveData.loadedSymbols.join(',')]);

  const displaySymbols = useMemo(() => {
    const extras = liveData.loadedSymbols.filter((symbol) => !INDICES.some((index) => index.symbol === symbol));
    return [...INDICES.map((index) => index.symbol), ...extras];
  }, [liveData.loadedSymbols.join(',')]);

  const quotes = useMemo(() => displaySymbols.map((symbol) => getQuote(symbol)), [displaySymbols.join(','), liveData.version]);
  const breadth = useMemo(getMarketBreadth, [liveData.version]);
  const breadthHistory = useMemo(() => getBreadthHistory(60), [liveData.version]);
  const sectors = useMemo(() => getSectorPerformance(21), [liveData.version]);

  const chartData = useMemo(() => {
    const series = selected.map((symbol) => {
      const bars = sliceByPeriod(getPriceSeries(symbol), period);
      return { symbol, bars, base: bars[0]?.close ?? 1 };
    });
    const length = Math.min(...series.map((item) => item.bars.length), 400);
    return Array.from({ length }, (_, i) => {
      const row: Record<string, number | string> = { date: series[0]?.bars[i]?.date ?? '' };
      series.forEach(({ symbol, bars, base }) => { row[symbol] = ((bars[i]?.close ?? base) / base - 1) * 100; });
      return row;
    });
  }, [selected, period, liveData.version]);

  const insights = useMemo(() => {
    const first = selected[0] ?? displaySymbols[0];
    const bars = first ? sliceByPeriod(getPriceSeries(first), '1M') : [];
    if (bars.length < 2) return { trend: 0, realizedVol: 0 };
    return {
      trend: bars[bars.length - 1].close / bars[0].close - 1,
      realizedVol: annualizedVolatility(simpleReturns(bars.map((bar) => bar.close)).slice(-21)),
    };
  }, [selected.join(','), displaySymbols.join(','), liveData.version]);

  const toggle = (symbol: string) => setSelected((current) =>
    current.includes(symbol) ? current.filter((item) => item !== symbol) : [...current, symbol]);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={tx('Module 01 · Market Intelligence')} title={tx('Overview Dashboard')}
        description={tx('Simulated baseline data with real API snapshots replacing a symbol after search or refresh.')} />

      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">{tx('Global Index Monitor')}</h2>
          <span className="font-mono text-[10px] text-ink-muted">{tx('Green badge = real API snapshot · amber = simulated baseline')}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quotes.map((quote, i) => {
            const item = getInstrument(quote.symbol) ?? INDICES.find((index) => index.symbol === quote.symbol);
            const bars = sliceByPeriod(getPriceSeries(quote.symbol), '1M');
            return (
              <Card key={quote.symbol} className={cn('transition-all hover:border-brand/40', selected.includes(quote.symbol) && 'border-brand/50 shadow-glow')}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                        <p className="truncate text-xs font-semibold text-ink-primary">{tx(item?.name ?? quote.symbol)}</p>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                        {quote.symbol} <StatusBadge symbol={quote.symbol} compact />
                      </p>
                    </div>
                    <button onClick={() => toggle(quote.symbol)} className={cn('rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase transition-colors',
                      selected.includes(quote.symbol) ? 'border-brand/50 bg-brand/15 text-brand-light' : 'border-terminal-border text-ink-muted hover:text-ink-primary')}>
                      {selected.includes(quote.symbol) ? tx('Added') : tx('+ Compare')}
                    </button>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <div>
                      <p className="tabular font-mono text-xl font-semibold text-ink-primary">{formatNumber(quote.price)}</p>
                      <p className={cn('tabular mt-0.5 flex items-center gap-1 font-mono text-xs', signedClass(quote.change))}>
                        {quote.change >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                        {quote.change >= 0 ? '+' : ''}{formatNumber(quote.change)} ({formatPercent(quote.changePercent, 2, true)})
                      </p>
                    </div>
                    <div className="w-28 opacity-90"><Sparkline data={bars.slice(-30).map((bar) => bar.close)} /></div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <div><CardTitle>{tx('Market Performance Comparison')}</CardTitle><p className="mt-1 text-2xs text-ink-secondary">{tx('Percentage change from period start · click cards to add or remove')}</p></div>
            <Tabs value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}><TabsList>{PERIODS.map((item) => <TabsTrigger key={item} value={item}>{item}</TabsTrigger>)}</TabsList></Tabs>
          </CardHeader>
          <CardContent>
            <div className="mb-3 flex flex-wrap gap-3">
              {displaySymbols.map((symbol, i) => (
                <label key={symbol} className="flex cursor-pointer items-center gap-1.5 text-2xs text-ink-secondary">
                  <Checkbox checked={selected.includes(symbol)} onCheckedChange={() => toggle(symbol)} />
                  <span className="h-2 w-2 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />{symbol}
                </label>
              ))}
            </div>
            <div className="h-[300px]">
              {selected.length === 0 ? <div className="flex h-full items-center justify-center text-xs text-ink-muted">{tx('Select at least one index to compare.')}</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} minTickGap={50} tick={{ fill: '#64748B' }} />
                    <YAxis tickFormatter={(value: number) => `${value.toFixed(0)}%`} tick={{ fill: '#64748B' }} width={52} />
                    <RTooltip content={<ChartTooltip formatValue={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {selected.map((symbol) => (
                      <Line key={symbol} type="monotone" dataKey={symbol} name={symbol} stroke={PALETTE[displaySymbols.indexOf(symbol) % PALETTE.length]}
                        strokeWidth={1.8} dot={false} isAnimationActive={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{tx('Market Breadth')}</CardTitle><p className="text-2xs text-ink-secondary">{tx('Simulated baseline, real data where loaded')}</p></CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded border border-positive/25 bg-positive/10 p-2.5"><p className="text-[10px] uppercase text-positive/80">{tx('Advancing')}</p><p className="tabular mt-1 font-mono text-lg font-semibold text-positive">{breadth.advancing}</p></div>
              <div className="rounded border border-negative/25 bg-negative/10 p-2.5"><p className="text-[10px] uppercase text-negative/80">{tx('Declining')}</p><p className="tabular mt-1 font-mono text-lg font-semibold text-negative">{breadth.declining}</p></div>
              <div className="rounded border border-terminal-border bg-terminal-bg/50 p-2.5"><p className="text-[10px] uppercase text-ink-muted">{tx('Unchanged')}</p><p className="tabular mt-1 font-mono text-lg font-semibold text-ink-secondary">{breadth.unchanged}</p></div>
            </div>
            <div className="mt-3 flex items-center justify-between rounded border border-terminal-border bg-terminal-bg/40 px-3 py-2">
              <span className="text-2xs text-ink-secondary">{tx('Trading volume (universe)')}</span>
              <span className="tabular font-mono text-xs font-semibold text-ink-primary">{formatCompact(breadth.volume)}</span>
            </div>
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={breadthHistory} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} minTickGap={40} tick={{ fill: '#64748B' }} />
                  <YAxis tick={{ fill: '#64748B' }} width={48} />
                  <RTooltip content={<ChartTooltip />} />
                  <Line type="monotone" dataKey="advancing" name={tx('Advancing')} stroke="#22C55E" strokeWidth={1.2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="declining" name={tx('Declining')} stroke="#EF4444" strokeWidth={1.2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div><CardTitle>{tx('Sector Performance Heatmap')}</CardTitle><p className="mt-1 text-2xs text-ink-secondary">{tx('Trailing 21 sessions · simulated baseline with live overrides')}</p></div>
            <Badge variant="outline">{tx('Green = gain · Red = loss')}</Badge>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {sectors.map((sector) => {
                const intensity = clamp(Math.abs(sector.changePercent) / 0.14, 0.18, 1);
                const positive = sector.changePercent >= 0;
                return (
                  <div key={sector.sector} className="flex h-[74px] flex-col justify-between rounded border p-2.5"
                    style={{ background: positive ? `rgba(34,197,94,${intensity * 0.3})` : `rgba(239,68,68,${intensity * 0.3})`, borderColor: positive ? `rgba(34,197,94,${intensity * 0.65})` : `rgba(239,68,68,${intensity * 0.65})` }}>
                    <span className="text-[10px] font-semibold leading-tight text-ink-primary">{tx(sector.sector)}</span>
                    <span className={cn('tabular font-mono text-sm font-bold', positive ? 'text-positive' : 'text-negative')}>{formatPercent(sector.changePercent, 2, true)}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Newspaper className="h-3.5 w-3.5 text-brand-light" /> {tx('Market Insights')}</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-terminal-border bg-terminal-bg/40 p-2.5"><p className="text-[10px] uppercase text-ink-muted">{tx('1M trend')}</p><p className={cn('tabular mt-1 font-mono text-sm font-semibold', signedClass(insights.trend))}>{formatPercent(insights.trend, 2, true)}</p></div>
              <div className="rounded border border-terminal-border bg-terminal-bg/40 p-2.5"><p className="text-[10px] uppercase text-ink-muted">{tx('Realized vol')}</p><p className="tabular mt-1 font-mono text-sm font-semibold text-ink-primary">{formatPercent(insights.realizedVol, 1)}</p></div>
            </div>
            {sectors.length > 0 && <div className="rounded border border-terminal-border bg-terminal-bg/40 p-2.5 text-2xs leading-relaxed text-ink-secondary"><TrendingUp className="mr-1 inline h-3 w-3 text-brand-light" />{tx('Leading:')} <span className="text-ink-primary">{tx(sectors[0].sector)}</span> ({formatPercent(sectors[0].changePercent, 1, true)})</div>}
            <div>
              <div className="mb-1.5 flex items-center justify-between"><p className="text-2xs font-semibold uppercase tracking-wider text-ink-secondary">{tx('Latest headlines')}</p><Badge variant="warning">{tx('Demonstration')}</Badge></div>
              <div className="space-y-1.5">{NEWS_ITEMS.slice(0, 3).map((item) => (
                <div key={item.id} className="border-l-2 border-brand/50 pl-2">
                  <p className="font-mono text-[9px] text-ink-muted">{item.date} · {tx(item.category)}</p>
                  <p className="text-[11px] leading-snug text-ink-secondary">{tx(item.headline)}</p>
                </div>
              ))}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-2 rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[10px] text-amber-200/80">
        <Badge variant="warning">{tx('SIMULATED')}</Badge>
        {tx('未搜索加载的标的展示模拟样本数据；搜索或刷新成功后，该标的的全部数值与图表会被真实 API 数据整体替换。')}
      </div>
    </div>
  );
}
