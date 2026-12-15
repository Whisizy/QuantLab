import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart,
  ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDown, ArrowUp, ChevronsUpDown, Play, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { ChartTooltip } from '@/components/common/ChartKit';
import { MetricCard } from '@/components/common/MetricCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  computeFactorScores, DEFAULT_FACTOR_WEIGHTS, FACTOR_KEYS, FACTOR_METADATA, getAllSymbols,
  normalizeWeights, sectorFactorAverages, type FactorKey,
} from '@/lib/factors';
import { cn, clamp, formatNumber } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

type SortableKey = FactorKey | 'rank' | 'symbol' | 'sector' | 'composite';
const FACTOR_COLORS: Record<FactorKey, string> = {
  size: '#3B82F6', value: '#22C55E', momentum: '#F59E0B', volatility: '#A855F7', quality: '#22D3EE',
};
const normalizeScore = (value: number) => clamp(50 + 20 * value, 0, 100);

export function FactorLab() {
  const { tx } = useI18n();
  const liveData = useLiveData();
  const [weights, setWeights] = useState({ ...DEFAULT_FACTOR_WEIGHTS });
  const [universe, setUniverse] = useState<'ALL' | 'US' | 'CN'>('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [sort, setSort] = useState<{ key: SortableKey; direction: 'asc' | 'desc' }>({ key: 'composite', direction: 'desc' });
  const [selectedSymbol, setSelectedSymbol] = useState('AAPL');
  const [runVersion, setRunVersion] = useState(0);
  const [lastRun, setLastRun] = useState(tx('Not yet run this session'));
  const [running, setRunning] = useState(false);

  const symbols = useMemo(() => {
    const all = getAllSymbols();
    if (universe === 'ALL') return all;
    return all.filter((symbol) => universe === 'CN' ? symbol.endsWith('.SH') || symbol.endsWith('.SZ') : !symbol.endsWith('.SH') && !symbol.endsWith('.SZ'));
  }, [universe]);

  const rows = useMemo(() => {
    const computed = computeFactorScores(symbols, weights);
    void runVersion;
    return computed;
  }, [symbols, weights, runVersion, liveData.version]);

  const filteredRows = useMemo(() => {
    const filtered = sectorFilter === 'ALL' ? rows : rows.filter((row) => row.sector === sectorFilter);
    return [...filtered].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      const comparison = typeof av === 'string' && typeof bv === 'string'
        ? av.localeCompare(bv)
        : Number(av) - Number(bv);
      return sort.direction === 'asc' ? comparison : -comparison;
    });
  }, [rows, sectorFilter, sort]);

  const sectorAverages = useMemo(() => sectorFactorAverages(rows), [rows]);
  const selected = rows.find((row) => row.symbol === selectedSymbol) ?? rows[0];
  const sectors = useMemo(() => [...new Set(rows.map((row) => row.sector))].sort(), [rows]);

  const weightPie = FACTOR_KEYS.map((key) => ({ name: FACTOR_METADATA[key].label, value: weights[key] * 100, color: FACTOR_COLORS[key] }));
  const radarData = selected ? FACTOR_KEYS.map((key) => ({
    factor: FACTOR_METADATA[key].label,
    score: normalizeScore(selected[key]),
  })) : [];
  const barData = selected ? FACTOR_KEYS.map((key) => ({
    name: FACTOR_METADATA[key].label,
    score: selected[key],
    color: FACTOR_COLORS[key],
  })) : [];

  const changeWeight = (key: FactorKey, value: number) => setWeights((current) => normalizeWeights(current, key, value / 100));
  const reset = () => {
    setWeights({ ...DEFAULT_FACTOR_WEIGHTS });
    setUniverse('ALL');
    setSectorFilter('ALL');
    setSort({ key: 'composite', direction: 'desc' });
    setLastRun(tx('Weights reset to defaults'));
  };
  const runAnalysis = () => {
    setRunning(true);
    window.setTimeout(() => {
      setRunVersion((version) => version + 1);
      setLastRun(new Date().toLocaleTimeString('en-US', { hour12: false }));
      setRunning(false);
    }, 350);
  };
  const toggleSort = (key: SortableKey) => setSort((current) => ({
    key,
    direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc',
  }));
  const SortIcon = ({ column }: { column: SortableKey }) => sort.key === column
    ? (sort.direction === 'desc' ? <ArrowDown className="h-3 w-3 text-brand-light" /> : <ArrowUp className="h-3 w-3 text-brand-light" />)
    : <ChevronsUpDown className="h-3 w-3 text-ink-muted" />;

  const scoreColor = (value: number) => value > 0.35 ? 'text-positive' : value < -0.35 ? 'text-negative' : 'text-ink-secondary';
  
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx('Module 03 · Multi-Factor Stock Selection')}
        title={tx('Factor Lab')}
        description={tx('Construct a composite factor score from size, value, momentum, volatility and quality. Adjust weights, standardize with winsorized Z-scores, and rank the full universe.')}
        actions={<Button onClick={runAnalysis} disabled={running} className="min-w-[150px]">
          <Play className="h-3.5 w-3.5" /> {running ? tx('Running…') : tx('Run Factor Analysis')}
        </Button>}
      />

      <div className="grid gap-4 xl:grid-cols-4">
        <Card className="xl:col-span-1">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>{tx('Factor Weights')}</CardTitle>
            <Tooltip>
              <TooltipTrigger asChild><span className="cursor-help font-mono text-xs text-brand-light">100%</span></TooltipTrigger>
              <TooltipContent>{tx('Changing one weight redistributes the remaining four proportionally so the total always equals 100%.')}</TooltipContent>
            </Tooltip>
          </CardHeader>
          <CardContent className="space-y-4">
            {FACTOR_KEYS.map((key) => (
              <div key={key}>
                <div className="mb-1.5 flex items-center justify-between">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="flex cursor-help items-center gap-1.5 text-xs font-medium text-ink-primary">
                        <span className="h-2 w-2 rounded-sm" style={{ background: FACTOR_COLORS[key] }} />
                        {FACTOR_METADATA[key].label}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{FACTOR_METADATA[key].description}<br />{FACTOR_METADATA[key].direction}</TooltipContent>
                  </Tooltip>
                  <span className="tabular font-mono text-xs text-brand-light">{Math.round(weights[key] * 100)}%</span>
                </div>
                <Slider value={[weights[key] * 100]} max={100} step={1} onValueChange={(value) => changeWeight(key, value[0])} />
              </div>
            ))}
            <div className="flex gap-2 border-t border-terminal-border pt-3">
              <Button variant="outline" size="sm" onClick={reset} className="flex-1"><RotateCcw className="h-3 w-3" />{tx('Reset')}</Button>
              <Button variant="secondary" size="sm" onClick={runAnalysis} disabled={running} className="flex-1">{tx('Recalculate')}</Button>
            </div>
            <p className="font-mono text-[10px] text-ink-muted">Last run: {lastRun}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{tx('Weight Distribution')}</CardTitle></CardHeader>
          <CardContent>
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={weightPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={72} paddingAngle={2} stroke="#172338">
                    {weightPie.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Pie>
                  <RTooltip content={<ChartTooltip formatValue={(value, name) => `${name}: ${value.toFixed(0)}%`} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {weightPie.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between rounded border border-terminal-border/70 px-2 py-1 text-[10px]">
                  <span className="flex items-center gap-1 text-ink-secondary"><span className="h-1.5 w-1.5 rounded-sm" style={{ background: entry.color }} />{entry.name}</span>
                  <span className="tabular font-mono text-ink-primary">{entry.value.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tx('Factor Profile')}</CardTitle>
            <p className="mt-1 text-2xs text-ink-secondary">Normalized 0–100 score · {selected?.symbol ?? '—'}</p>
          </CardHeader>
          <CardContent>
            <div className="h-[190px]">
              {selected && (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="70%">
                    <PolarGrid stroke="#26354B" />
                    <PolarAngleAxis dataKey="factor" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                    <Radar dataKey="score" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.28} strokeWidth={1.8} isAnimationActive={false} />
                    <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(1)} />} />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </div>
            <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{rows.map((row) => <SelectItem key={row.symbol} value={row.symbol}>{row.symbol} · {row.name}</SelectItem>)}</SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{tx('Individual Factor Z-Scores')}</CardTitle></CardHeader>
          <CardContent>
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[-3, 3]} tick={{ fill: '#64748B', fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={62} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(2)} />} />
                  <ReferenceLine x={0} stroke="#64748B" />
                  <Bar dataKey="score" name="Z-score" radius={[0, 3, 3, 0]} isAnimationActive={false}>
                    {barData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">{tx('Winsorized 5%/95% before Z-score: Zᵢ = (Xᵢ − μ) / σ. Negative scores indicate below-universe-average exposure.')}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{tx('Composite Score Ranking')}</CardTitle>
              <p className="mt-1 text-2xs text-ink-secondary">{tx('Composite = Σ (factor Z-score × weight), rescaled to 0–100 · click headers to sort')}</p>
            </div>
            <div className="flex gap-2">
              <Select value={universe} onValueChange={(value) => setUniverse(value as 'ALL' | 'US' | 'CN')}>
                <SelectTrigger className="h-8 w-24"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ALL">{tx('All')}</SelectItem><SelectItem value="US">{tx('US')}</SelectItem><SelectItem value="CN">{tx('China')}</SelectItem></SelectContent>
              </Select>
              <Select value={sectorFilter} onValueChange={setSectorFilter}>
                <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ALL">{tx('All sectors')}</SelectItem>{sectors.map((sector) => <SelectItem key={sector} value={sector}>{sector}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <div className="max-h-[520px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow>
                    {([['rank', '#'], ['symbol', tx('Stock')], ['sector', tx('Sector')], ['size', tx('Size')], ['value', tx('Value')], ['momentum', tx('Momentum')], ['volatility', tx('Volatility')], ['quality', tx('Quality')], ['composite', tx('Composite')]] as [SortableKey, string][]).map(([key, label]) => (
                      <TableHead key={key} className={cn(key === 'composite' && 'text-right')}>
                        <button onClick={() => toggleSort(key)} className={cn('flex items-center gap-1 hover:text-ink-primary', key === 'composite' && 'ml-auto')}>
                          {label}<SortIcon column={key} />
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row) => (
                    <TableRow key={row.symbol} onClick={() => setSelectedSymbol(row.symbol)} className={cn('cursor-pointer', selectedSymbol === row.symbol && 'bg-brand/[0.08]')}>
                      <TableCell className="tabular font-mono text-ink-muted">{row.rank}</TableCell>
                      <TableCell>
                        <p className="font-mono font-semibold text-ink-primary">{row.symbol}</p>
                        <p className="max-w-[140px] truncate text-[10px] text-ink-muted">{row.name}</p>
                      </TableCell>
                      <TableCell className="text-[11px] text-ink-secondary">{row.sector}</TableCell>
                      {FACTOR_KEYS.map((key) => (
                        <TableCell key={key} className={cn('tabular font-mono text-[11px]', scoreColor(row[key]))}>{formatNumber(row[key], 2)}</TableCell>
                      ))}
                      <TableCell className="tabular text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-terminal-border sm:block">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${row.composite}%` }} />
                          </div>
                          <span className="font-mono font-semibold text-brand-light">{formatNumber(row.composite, 1)}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>{tx('Sector Comparison')}</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sectorAverages} layout="vertical" margin={{ top: 0, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid stroke="#26354B" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748B' }} />
                    <YAxis type="category" dataKey={'sector'} width={118} tick={{ fill: '#94A3B8', fontSize: 9 }} />
                    <RTooltip content={<ChartTooltip formatValue={(v) => v.toFixed(1)} />} />
                    <Bar dataKey="composite" name={tx('Avg composite')} fill="#3B82F6" radius={[0, 3, 3, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
          <MetricCard label={tx('Top Ranked')} value={rows[0]?.symbol ?? '—'} compact hint={tx('Highest composite score under current weights')} />
          <div className="rounded-lg border border-terminal-border bg-terminal-card/60 p-3 text-[10px] leading-relaxed text-ink-secondary">
            <p className="mb-1 font-semibold uppercase tracking-wider text-ink-primary">{tx('Methodology')}</p>{tx('Raw factor inputs are winsorized at the 5th/95th percentile, converted to Z-scores, and averaged into five factor scores. Each factor is re-standardized to unit variance, then combined using the displayed weights. The composite is rescaled to 0–100 for readability. Fundamental inputs are static sample snapshots; momentum and volatility use trailing price history.')}</div>
        </div>
      </div>
    </div>
  );
}
