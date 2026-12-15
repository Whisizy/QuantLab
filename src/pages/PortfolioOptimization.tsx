import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Scatter, Tooltip as RTooltip,
  XAxis, YAxis,
} from 'recharts';
import { AlertTriangle, RotateCcw, Sparkles, X } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { ChartTooltip } from '@/components/common/ChartKit';
import { MetricCard } from '@/components/common/MetricCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { getInstrument, getPriceSeries } from '@/data/marketData';
import { DEFAULT_PORTFOLIO_SYMBOLS, INSTRUMENTS } from '@/data/universe';
import {
  annualizedInputs, correlationMatrix, efficientFrontier, optimizeWeights, portfolioMetrics, randomPortfolios,
} from '@/lib/portfolio';
import { clamp, formatNumber, formatPercent, signedClass } from '@/lib/utils';
import type { OptimizationMethod } from '@/types';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

const ASSET_COLORS = ['#3B82F6', '#22C55E', '#F59E0B', '#A855F7', '#22D3EE', '#F472B6', '#84CC16', '#FB923C'];

function redistribute(values: number[], index: number, next: number): number[] {
  const value = clamp(Number.isFinite(next) ? next : 0, 0, 1);
  const others = values.map((_, i) => i).filter((i) => i !== index);
  const otherSum = others.reduce((sum, i) => sum + values[i], 0);
  const remaining = 1 - value;
  const result = [...values];
  result[index] = value;
  others.forEach((i) => {
    result[i] = otherSum > 1e-9 ? values[i] / otherSum * remaining : remaining / others.length;
  });
  return result;
}

export function PortfolioOptimization() {
  const { tx } = useI18n();
  const liveData = useLiveData();
  const [symbols, setSymbols] = useState<string[]>(DEFAULT_PORTFOLIO_SYMBOLS);
  const [weights, setWeights] = useState<number[]>(Array(DEFAULT_PORTFOLIO_SYMBOLS.length).fill(1 / DEFAULT_PORTFOLIO_SYMBOLS.length));
  const [muOverrides, setMuOverrides] = useState<Record<string, number>>({});
  const [volOverrides, setVolOverrides] = useState<Record<string, number>>({});
  const [corrScale, setCorrScale] = useState(1);
  const [riskFreeRate, setRiskFreeRate] = useState(0.03);
  const [method, setMethod] = useState<OptimizationMethod | 'manual'>('equal');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setWeights(Array(symbols.length).fill(1 / Math.max(symbols.length, 1)));
    setMethod('equal');
  }, [symbols]);

  const inputs = useMemo(() => {
    const history = Object.fromEntries(symbols.map((symbol) => [
      symbol, getPriceSeries(symbol).slice(-504).map((bar) => bar.close),
    ]));
    const base = annualizedInputs(symbols, history);
    const expectedReturns = symbols.map((symbol, i) => muOverrides[symbol] ?? base.expectedReturns[i] ?? 0);
    const vols = symbols.map((symbol, i) => volOverrides[symbol] ?? base.annualVolatility[i] ?? 0.01);
    const baseCorr = correlationMatrix(base.covarianceMatrix);
    const covarianceMatrix = symbols.map((_, i) => symbols.map((_, j) => {
      if (i === j) return vols[i] * vols[i];
      const adjusted = clamp(baseCorr[i][j] * corrScale, -0.98, 0.98);
      return adjusted * vols[i] * vols[j];
    }));
    return { expectedReturns, vols, covarianceMatrix, correlation: baseCorr };
  }, [symbols, muOverrides, volOverrides, corrScale, liveData.version]);

  const metrics = useMemo(() => portfolioMetrics(weights, inputs.expectedReturns, inputs.covarianceMatrix, riskFreeRate), [weights, inputs, riskFreeRate]);
  const frontier = useMemo(() => efficientFrontier(inputs.expectedReturns, inputs.covarianceMatrix, 30), [inputs]);
  const cloud = useMemo(() => randomPortfolios(inputs.expectedReturns, inputs.covarianceMatrix, 700), [inputs]);
  const pieData = symbols.map((symbol, i) => ({ name: symbol, value: weights[i] * 100, color: ASSET_COLORS[i % ASSET_COLORS.length] }));

  const applyOptimization = (nextMethod: Exclude<OptimizationMethod, 'manual'>) => {
    if (symbols.length === 0) { setError(tx('Select at least one asset.')); return; }
    try {
      const optimized = optimizeWeights(nextMethod, inputs.expectedReturns, inputs.covarianceMatrix, riskFreeRate);
      setWeights(optimized);
      setMethod(nextMethod);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tx('Optimization failed.'));
    }
  };

  const resetAll = () => {
    setSymbols([...DEFAULT_PORTFOLIO_SYMBOLS]);
    setWeights(Array(DEFAULT_PORTFOLIO_SYMBOLS.length).fill(1 / DEFAULT_PORTFOLIO_SYMBOLS.length));
    setMuOverrides({});
    setVolOverrides({});
    setCorrScale(1);
    setRiskFreeRate(0.03);
    setMethod('equal');
    setError(null);
  };

  const addSymbol = (symbol: string) => {
    if (!symbol || symbols.includes(symbol)) return;
    setSymbols((current) => [...current, symbol]);
  };
  const removeSymbol = (symbol: string) => {
    setSymbols((current) => current.filter((item) => item !== symbol));
    setMuOverrides((current) => { const next = { ...current }; delete next[symbol]; return next; });
    setVolOverrides((current) => { const next = { ...current }; delete next[symbol]; return next; });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx('Module 05 · Modern Portfolio Theory')}
        title={tx('Portfolio Optimization')}
        description={tx('Build a long-only portfolio, edit return / volatility / correlation assumptions, and solve minimum-variance and maximum-Sharpe allocations numerically under Σwᵢ = 1.')}
        actions={<Button variant="outline" onClick={resetAll}><RotateCcw className="h-3.5 w-3.5" />{tx('Reset Weights')}</Button>}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-xs text-negative">
          <AlertTriangle className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{tx('Asset Universe & Assumptions')}</CardTitle>
              <p className="mt-1 text-2xs text-ink-secondary">{tx('Historical estimates from 504 trading days · override expected returns or volatility as needed')}</p>
            </div>
            <Select value="" onValueChange={addSymbol}>
              <SelectTrigger className="h-8 w-40"><SelectValue placeholder="+ Add asset" /></SelectTrigger>
              <SelectContent>
                {INSTRUMENTS.filter((item) => !symbols.includes(item.symbol)).map((item) => (
                  <SelectItem key={item.symbol} value={item.symbol}>{item.symbol} · {item.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <div className="max-h-[380px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-terminal-bg/60 text-2xs uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-3 py-2 text-left">{tx('Asset')}</th>
                    <th className="px-2 py-2 text-right">{tx('Exp. Return')}</th>
                    <th className="px-2 py-2 text-right">{tx('Ann. Vol')}</th>
                    <th className="px-3 py-2 text-left">{tx('Weight')}</th>
                    <th className="px-2 py-2 text-right">{tx('Contribution')}</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-terminal-border/70">
                  {symbols.map((symbol, i) => {
                    const instrument = getInstrument(symbol);
                    return (
                      <tr key={symbol} className="hover:bg-brand/[0.05]">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-sm" style={{ background: ASSET_COLORS[i % ASSET_COLORS.length] }} />
                            <div><p className="font-mono font-semibold">{symbol}</p><p className="max-w-[130px] truncate text-[10px] text-ink-muted">{instrument?.name}</p></div>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <Input type="number" step="0.5" value={Number((inputs.expectedReturns[i] * 100).toFixed(2))}
                            onChange={(event) => setMuOverrides((current) => ({ ...current, [symbol]: Number(event.target.value) / 100 }))}
                            className="h-7 w-20 px-1.5 text-right" />
                        </td>
                        <td className="px-2 py-2">
                          <Input type="number" step="0.5" min={0.1} value={Number((inputs.vols[i] * 100).toFixed(2))}
                            onChange={(event) => setVolOverrides((current) => ({ ...current, [symbol]: Number(event.target.value) / 100 }))}
                            className="h-7 w-20 px-1.5 text-right" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Slider value={[weights[i] * 100]} max={100} step={1}
                              onValueChange={(value) => { setWeights((current) => redistribute(current, i, value[0] / 100)); setMethod('manual'); }}
                              className="w-24" />
                            <span className="tabular w-10 text-right font-mono text-[11px] text-brand-light">{(weights[i] * 100).toFixed(0)}%</span>
                          </div>
                        </td>
                        <td className="tabular px-2 py-2 text-right font-mono text-ink-secondary">{formatPercent(weights[i] * inputs.expectedReturns[i], 2)}</td>
                        <td className="px-2 py-2"><button onClick={() => removeSymbol(symbol)} aria-label={`Remove ${symbol}`} className="text-ink-muted hover:text-negative"><X className="h-3.5 w-3.5" /></button></td>
                      </tr>
                    );
                  })}
                  {symbols.length === 0 && (
                    <tr><td colSpan={6} className="py-8 text-center text-ink-muted">{tx('No assets selected. Add one from the dropdown above.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>{tx('Optimization Models')}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button onClick={() => applyOptimization('max-sharpe')} className="w-full"><Sparkles className="h-3.5 w-3.5" />{tx('Optimize Portfolio (Max Sharpe)')}</Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => applyOptimization('min-variance')}>{tx('Minimum Variance')}</Button>
                <Button variant="outline" onClick={() => applyOptimization('max-sharpe')}>{tx('Maximum Sharpe')}</Button>
                <Button variant="outline" onClick={() => applyOptimization('equal')}>{tx('Equal Weight')}</Button>
                <Button variant="outline" onClick={() => { setWeights(Array(symbols.length).fill(1 / Math.max(symbols.length, 1))); setMethod('equal'); }}>{tx('Reset Weights')}</Button>
              </div>
              <div className="border-t border-terminal-border pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <Label className="mb-0">{tx('Risk-free rate')}</Label>
                  <span className="tabular font-mono text-xs text-brand-light">{formatPercent(riskFreeRate, 2)}</span>
                </div>
                <Slider value={[riskFreeRate * 100]} max={15} step={0.25} onValueChange={(value) => setRiskFreeRate(value[0] / 100)} />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label className="mb-0">{tx('Correlation scaling')}</Label>
                  <span className="tabular font-mono text-xs text-brand-light">{formatNumber(corrScale, 2)}×</span>
                </div>
                <Slider value={[corrScale]} min={0} max={1.5} step={0.05} onValueChange={(value) => setCorrScale(value[0])} />
                <p className="mt-1 text-[10px] leading-snug text-ink-muted">{tx('Scales all off-diagonal correlations; diagonal remains 1.0.')}</p>
              </div>
              <p className="font-mono text-[10px] text-ink-muted">{tx('Current solution:')}<span className="text-brand-light">{method.toUpperCase()}</span></p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{tx('Allocation')}</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={1} stroke="#172338">
                      {pieData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                    </Pie>
                    <RTooltip content={<ChartTooltip formatValue={(value, name) => `${name}: ${value.toFixed(1)}%`} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label={tx('Expected Annual Return')} value={formatPercent(metrics.expectedReturn, 2)} hint="Rₚ = w′μ" valueClassName={signedClass(metrics.expectedReturn)} />
        <MetricCard label={tx('Expected Annual Volatility')} value={formatPercent(metrics.volatility, 2)} hint="σₚ = √(w′Σw)" />
        <MetricCard label={tx('Sharpe Ratio')} value={formatNumber(metrics.sharpeRatio)} hint="(Rₚ − R_f) / σₚ" valueClassName={signedClass(metrics.sharpeRatio)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tx('Efficient Frontier & Risk–Return Scatter')}</CardTitle>
            <p className="mt-1 text-2xs text-ink-secondary">{tx('700 random long-only portfolios (grey) vs constrained frontier (blue) and current allocation (amber)')}</p>
          </CardHeader>
          <CardContent>
            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart margin={{ top: 8, right: 14, left: -6, bottom: 8 }}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="risk" name={tx('Volatility')} tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`} tick={{ fill: '#64748B' }} domain={['dataMin - 0.01', 'dataMax + 0.02']} label={{ value: tx('Annualized volatility'), position: 'insideBottom', offset: -4, fill: '#64748B', fontSize: 10 }} />
                  <YAxis type="number" dataKey="ret" name={tx('Expected return')} tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`} tick={{ fill: '#64748B' }} domain={['auto', 'auto']} width={52} />
                  <RTooltip content={<ChartTooltip formatValue={(v, name) => name === tx('Volatility') || name === tx('Expected return') ? formatPercent(v, 2) : v.toFixed(2)} />} />
                  <Scatter data={cloud} dataKey="ret" name={tx('Random portfolio')} fill="#475569" fillOpacity={0.45} shape="circle" isAnimationActive={false} />
                  <Line data={frontier} dataKey="ret" name={tx('Efficient frontier')} stroke="#3B82F6" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Scatter data={[{ risk: metrics.volatility, ret: metrics.expectedReturn }]} dataKey="ret" name={tx('Current portfolio')} fill="#F59E0B" shape="star" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tx('Correlation Matrix')}</CardTitle>
            <p className="mt-1 text-2xs text-ink-secondary">{tx('Trailing 504-day daily return correlations before scaling · hover for exact ρ')}</p>
          </CardHeader>
          <CardContent>
            {symbols.length > 0 ? (
              <div className="overflow-x-auto">
                <div className="min-w-fit" style={{ display: 'grid', gridTemplateColumns: `72px repeat(${symbols.length}, minmax(44px, 1fr))`, gap: 3 }}>
                  <div />
                  {symbols.map((symbol) => <div key={symbol} className="pb-1 text-center font-mono text-[9px] text-ink-secondary">{symbol}</div>)}
                  {symbols.map((rowSymbol, i) => (
                    <div key={rowSymbol} className="contents">
                      <div className="flex items-center font-mono text-[10px] text-ink-secondary">{rowSymbol}</div>
                      {symbols.map((columnSymbol, j) => {
                        const value = inputs.correlation[i][j];
                        return (
                          <div key={columnSymbol} title={`${rowSymbol} / ${columnSymbol}: ρ = ${value.toFixed(3)}`}
                            className="flex h-9 items-center justify-center rounded border border-terminal-border"
                            style={{ background: `rgba(59,130,246,${clamp(Math.abs(value), 0.06, 1) * 0.45})` }}>
                            <span className="tabular font-mono text-[10px]">{value.toFixed(2)}</span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ) : <p className="py-10 text-center text-xs text-ink-muted">{tx('Add assets to view correlations.')}</p>}
            <div className="mt-3 rounded border border-terminal-border bg-terminal-bg/40 p-2.5 text-[10px] leading-relaxed text-ink-secondary">
              <p className="font-semibold text-ink-primary">{tx('Model')}</p>{tx('Rₚ = w′μ · σₚ² = w′Σw · Sharpe = (Rₚ − R_f) / σₚ. Minimum variance and maximum Sharpe use projected-gradient numerical optimization with multiple starting points, subject to wᵢ ≥ 0 and Σwᵢ = 1.')}</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
