import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronsUpDown, Newspaper } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Sparkline } from '@/components/common/ChartKit';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  getPriceSeries, getQuote, getSectorPerformance, getTopMovers, INDICES, INSTRUMENTS, NEWS_ITEMS,
} from '@/data/marketData';
import { annualizedVolatility } from '@/lib/performance';
import { correlation, simpleReturns } from '@/lib/statistics';
import { cn, clamp, formatNumber, formatPercent, signedClass } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

type SortKey = 'symbol' | 'price' | 'change' | 'ret1m' | 'ret3m' | 'ret1y' | 'vol';

export function MarketDashboard() {
  const navigate = useNavigate();
  const { tx } = useI18n();
  const liveData = useLiveData();
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'symbol', direction: 'asc' });

  const universe = useMemo(() => [
    ...INDICES.map((index) => ({ symbol: index.symbol, name: index.name, sector: index.region, market: index.currency === 'CNY' ? 'CN' as const : 'US' as const })),
    ...INSTRUMENTS.map((item) => ({ symbol: item.symbol, name: item.name, sector: item.sector, market: item.market })),
  ], []);

  const rows = useMemo(() => universe.map((item) => {
    const bars = getPriceSeries(item.symbol);
    const closes = bars.map((bar) => bar.close);
    const quote = getQuote(item.symbol);
    const ret = (days: number) => closes.length > 1 ? closes[closes.length - 1] / closes[Math.max(0, closes.length - 1 - days)] - 1 : 0;
    return {
      ...item, price: quote.price, change: quote.changePercent,
      ret1m: ret(21), ret3m: ret(63), ret1y: ret(Math.min(252, closes.length - 1)),
      vol: annualizedVolatility(simpleReturns(closes.slice(-126))), spark: closes.slice(-30),
    };
  }), [liveData.version]);

  const sortedRows = useMemo(() => [...rows].sort((a, b) => {
    const av = a[sort.key]; const bv = b[sort.key];
    const comparison = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : Number(av) - Number(bv);
    return sort.direction === 'asc' ? comparison : -comparison;
  }), [rows, sort]);

  const sectors = useMemo(() => getSectorPerformance(21), [liveData.version]);
  const moversUp = useMemo(() => getTopMovers('up', 5), [liveData.version]);
  const moversDown = useMemo(() => getTopMovers('down', 5), [liveData.version]);

  const corrSymbols = useMemo(() => INSTRUMENTS.slice(0, 8).map((item) => item.symbol), []);
  const corrMatrix = useMemo(() => {
    const returns = corrSymbols.map((symbol) => simpleReturns(getPriceSeries(symbol).slice(-253).map((bar) => bar.close)));
    return corrSymbols.map((_, i) => corrSymbols.map((__, j) => i === j ? 1 : correlation(returns[i], returns[j])));
  }, [corrSymbols.join(','), liveData.version]);

  const volTerm = useMemo(() => {
    const closes = getPriceSeries('SPX').map((bar) => bar.close);
    const returns = simpleReturns(closes);
    return [7, 21, 63, 126].map((window) => ({ label: `${window}D`, vol: annualizedVolatility(returns.slice(-window)) }));
  }, [liveData.version]);

  const toggleSort = (key: SortKey) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));
  const SortIcon = ({ column }: { column: SortKey }) => sort.key === column
    ? (sort.direction === 'desc' ? <ArrowDown className="h-3 w-3 text-brand-light" /> : <ArrowUp className="h-3 w-3 text-brand-light" />)
    : <ChevronsUpDown className="h-3 w-3 text-ink-muted" />;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={tx('Module 01 · Detailed View')} title={tx('Market Dashboard')}
        description={tx('Simulated baseline with real API snapshots replacing each loaded symbol completely.')} />

      <div className="grid gap-4 xl:grid-cols-4">
        {volTerm.map((item) => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-2xs font-semibold uppercase tracking-wider text-ink-secondary">{tx('S&P 500 realized vol ·')} {item.label}</p>
              <p className="tabular mt-2 font-mono text-2xl font-semibold text-ink-primary">{formatPercent(item.vol, 1)}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-terminal-border"><div className="h-full rounded-full bg-brand" style={{ width: `${clamp(item.vol / 0.45, 0.05, 1) * 100}%` }} /></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div><CardTitle>{tx('Global Index Monitor')}</CardTitle><p className="mt-1 text-2xs text-ink-secondary">{tx('Click any column header to sort · green badge = real data')}</p></div>
          <StatusBadge />
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                {([['symbol', tx('Index')], ['price', tx('Last')], ['change', '1D %'], ['ret1m', '1M %'], ['ret3m', '3M %'], ['ret1y', '1Y %'], ['vol', tx('Ann. Vol')]] as [SortKey, string][]).map(([key, label]) => (
                  <TableHead key={key}><button onClick={() => toggleSort(key)} className="flex items-center gap-1 hover:text-ink-primary">{label}<SortIcon column={key} /></button></TableHead>
                ))}
                <TableHead className="text-right">{tx('30D Trend')}</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {sortedRows.map((row) => (
                  <TableRow key={row.symbol}>
                    <TableCell><button onClick={() => navigate(`/stocks?symbol=${row.symbol}`)} className="text-left hover:text-brand-light">
                      <p className="font-semibold text-ink-primary">{row.symbol}</p>
                      <p className="text-[10px] text-ink-muted">{row.name}</p>
                    </button></TableCell>
                    <TableCell className="tabular font-mono font-semibold">{formatNumber(row.price)}</TableCell>
                    {[row.change, row.ret1m, row.ret3m, row.ret1y].map((value, i) => <TableCell key={i} className={cn('tabular font-mono', signedClass(value))}>{formatPercent(value, 2, true)}</TableCell>)}
                    <TableCell className="tabular font-mono text-ink-secondary">{formatPercent(row.vol, 1)}</TableCell>
                    <TableCell><div className="ml-auto w-24"><Sparkline data={row.spark} height={32} /></div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{tx('Sector Participation')}</CardTitle><p className="mt-1 text-2xs text-ink-secondary">{tx('Simulated baseline with live overrides')}</p></CardHeader>
          <CardContent className="space-y-2">
            {sectors.map((sector) => (
              <div key={sector.sector} className="grid grid-cols-[130px_1fr_64px] items-center gap-2">
                <span className="truncate text-[11px] text-ink-secondary">{tx(sector.sector)}</span>
                <div className="relative h-2 overflow-hidden rounded-full bg-terminal-border/70">
                  <div className={cn('absolute top-0 h-full rounded-full', sector.changePercent >= 0 ? 'bg-positive' : 'bg-negative')}
                    style={{ width: `${clamp(Math.abs(sector.changePercent) / 0.16, 0.04, 1) * 50}%`, left: sector.changePercent >= 0 ? '50%' : undefined, right: sector.changePercent < 0 ? '50%' : undefined }} />
                </div>
                <span className={cn('tabular text-right font-mono text-[11px]', signedClass(sector.changePercent))}>{formatPercent(sector.changePercent, 1, true)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{tx('Top Gainers')} / {tx('Top Decliners')}</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">{moversUp.map(({ item, quote }) => (
              <button key={item.symbol} onClick={() => navigate(`/stocks?symbol=${item.symbol}`)} className="flex w-full items-center justify-between rounded border border-terminal-border/60 px-2.5 py-2 text-left hover:border-positive/40">
                <span className="font-mono text-xs font-semibold">{item.symbol}</span><span className="tabular font-mono text-xs text-positive">{formatPercent(quote.changePercent, 2, true)}</span>
              </button>
            ))}</div>
            <div className="space-y-1.5">{moversDown.map(({ item, quote }) => (
              <button key={item.symbol} onClick={() => navigate(`/stocks?symbol=${item.symbol}`)} className="flex w-full items-center justify-between rounded border border-terminal-border/60 px-2.5 py-2 text-left hover:border-negative/40">
                <span className="font-mono text-xs font-semibold">{item.symbol}</span><span className="tabular font-mono text-xs text-negative">{formatPercent(quote.changePercent, 2, true)}</span>
              </button>
            ))}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2"><Newspaper className="h-3.5 w-3.5 text-brand-light" /> {tx('Wire')}</CardTitle>
          <Badge variant="warning">{tx('Demonstration')}</Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          {NEWS_ITEMS.map((item) => (
            <div key={item.id} className="border-b border-terminal-border/60 pb-1.5 last:border-0">
              <p className="font-mono text-[9px] text-ink-muted">{item.date} · {tx(item.category)}</p>
              <p className="text-[11px] leading-snug text-ink-secondary">{tx(item.headline)}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{tx('Correlation Matrix')}</CardTitle><p className="mt-1 text-2xs text-ink-secondary">{tx('Trailing 252-day correlations · live data replaces simulated rows')}</p></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <div className="grid min-w-[520px]" style={{ gridTemplateColumns: `76px repeat(${corrSymbols.length}, minmax(54px,1fr))`, gap: 4 }}>
              <div />
              {corrSymbols.map((symbol) => <div key={symbol} className="pb-1 text-center font-mono text-[10px] text-ink-secondary">{symbol}</div>)}
              {corrSymbols.map((rowSymbol, i) => (
                <div key={rowSymbol} className="contents">
                  <div className="flex items-center font-mono text-[10px] text-ink-secondary">{rowSymbol}</div>
                  {corrSymbols.map((columnSymbol, j) => {
                    const value = corrMatrix[i][j];
                    return <div key={columnSymbol} title={`${rowSymbol} / ${columnSymbol}: ρ = ${value.toFixed(3)}`}
                      className="flex h-9 items-center justify-center rounded border border-terminal-border"
                      style={{ background: `rgba(59,130,246,${clamp(Math.abs(value), 0.06, 1) * 0.45})` }}>
                      <span className="tabular font-mono text-[10px]">{value.toFixed(2)}</span>
                    </div>;
                  })}
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
