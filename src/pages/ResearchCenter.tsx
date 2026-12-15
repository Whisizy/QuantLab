import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Calculator, Lightbulb, Target } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';

interface TheorySection {
  id: string;
  title: string;
  subtitle: string;
  formula: string;
  intuition: string;
  application: string;
  route?: string;
  routeLabel?: string;
  details?: { title: string; body: string; formula?: string }[];
}

function getTopics(tx: (text: string) => string): TheorySection[] {
  return [
  {
    id: 'capm',
    title: tx('Capital Asset Pricing Model'),
    subtitle: tx('Systematic risk and required expected return'),
    formula: 'E(Rᵢ) = R_f + βᵢ · [ E(Rₘ) − R_f ]',
    intuition: 'Investors are compensated only for risk that cannot be diversified away. Beta measures how strongly an asset moves with the overall market: β = 1 behaves like the market, β > 1 amplifies market moves, and β < 1 dampens them. The market risk premium E(Rₘ) − R_f is the extra return demanded for bearing one unit of systematic risk.',
    application: 'In Stock Analysis, regress daily stock returns on the benchmark (S&P 500 for US listings, CSI 300 for China listings). The slope is beta. In Backtesting, the same regression on strategy returns produces beta and the annualized alpha intercept — a measure of performance beyond market exposure.',
    route: '/stocks',
    routeLabel: tx('Try beta in Stock Analysis'),
    details: [
      { title: 'Decomposing total risk', body: 'Total variance splits into systematic variance (β²σ²ₘ) and idiosyncratic variance. Diversification removes the idiosyncratic part but never the systematic part.', formula: 'σ²ᵢ = βᵢ² σ²ₘ + σ²_εᵢ' },
      { title: 'Security Market Line', body: 'Plotting expected return against beta gives the SML. Assets above the line offered positive alpha historically; assets below offered negative alpha.' },
    ],
  },
  {
    id: 'mpt',
    title: tx('Modern Portfolio Theory'),
    subtitle: tx('Diversification, covariance and the efficient frontier'),
    formula: 'Rₚ = w′μ      σₚ² = w′Σw      Sharpe = (Rₚ − R_f) / σₚ',
    intuition: 'Portfolio risk is not the weighted average of asset risks. Covariance terms determine how much risks cancel. When assets are imperfectly correlated, combining them lowers portfolio volatility below the weighted average of individual volatilities. The efficient frontier traces the minimum volatility attainable at each expected return.',
    application: 'In Portfolio Optimization, expected returns and the covariance matrix are estimated from 504 days of sample history. Minimum-variance and maximum-Sharpe weights are solved with projected-gradient algorithms under long-only and full-investment constraints. You can override μ, σ and correlation assumptions to see how sensitive the optimum is.',
    route: '/portfolio',
    routeLabel: tx('Optimize a portfolio'),
    details: [
      { title: 'Two-asset variance', body: 'The covariance term can be positive or negative. Lower correlation reduces portfolio variance, with the strongest diversification benefit when ρ approaches −1.', formula: 'σₚ² = w₁²σ₁² + w₂²σ₂² + 2w₁w₂ρ₁₂σ₁σ₂' },
      { title: 'Tangency portfolio', body: 'With a risk-free asset, the portfolio that maximizes the Sharpe ratio is tangent to the efficient frontier. Its weights are proportional to Σ⁻¹(μ − R_f) before long-only constraints are applied.', formula: 'w* ∝ Σ⁻¹ ( μ − R_f · 1 )' },
    ],
  },
  {
    id: 'factors',
    title: tx('Multi-Factor Models'),
    subtitle: tx('Systematic sources of return beyond the market'),
    formula: 'Composite Score = Σⱼ wⱼ · Zⱼ      Zᵢ = (Xᵢ − μ_X) / σ_X',
    intuition: 'Factor investing decomposes returns into persistent style exposures. Size rewards smaller companies, value rewards cheap valuations, momentum rewards recent winners, low volatility rewards stability, and quality rewards profitable, low-leverage firms. Z-scores put incomparable raw metrics on a common scale, and winsorization prevents a single outlier from dominating the ranking.',
    application: 'Factor Lab computes all five factor scores across 42 sample instruments, applies your weights, and produces a 0–100 composite ranking. Strategy Backtesting uses the same model to select the top-ranked stocks at each rebalance date, using only price history available at that date.',
    route: '/factors',
    routeLabel: tx('Open Factor Lab'),
    details: [
      { title: 'Factor definitions used here', body: 'Size: −log(market cap). Value: mean of Z(−P/B), Z(earnings yield), Z(−P/E). Momentum: mean of Z(12-month return), Z(6-month return). Volatility: −annualized volatility. Quality: mean of Z(ROE), Z(profit margin), Z(−debt/equity).' },
      { title: 'Why standardize twice?', body: 'Component metrics are first standardized so units are comparable, then the averaged factor score is standardized again so every factor has approximately unit variance before weighting.' },
    ],
  },
  {
    id: 'technical',
    title: tx('Technical Trading Strategies'),
    subtitle: tx('Rules, signals and execution timing'),
    formula: 'MA short > MA long → long      Momentum = Pₜ / Pₜ₋ₖ − 1      Zₜ = (Pₜ − MAₜ) / σₜ',
    intuition: 'Moving-average crossovers trend-follow: a short average above a long one indicates upward momentum. Momentum strategies hold winners and avoid losers based on trailing returns. Mean reversion assumes prices that deviate far from a rolling average will normalize, so low Z-scores trigger entries and a return toward the mean triggers exits.',
    application: 'The backtester computes each signal using data through close of day t and executes at the open of day t+1. That one-period delay eliminates look-ahead bias. Thresholds, lookbacks, commission and slippage are all editable, so you can test how sensitive a rule is to trading costs.',
    route: '/backtesting',
    routeLabel: tx('Run a strategy backtest'),
    details: [
      { title: 'Indicator formulas', body: 'SMAₙ = (Pₜ + … + Pₜ₋ₙ₊₁) / n. EMA uses a 2/(n+1) smoothing multiplier. MACD = EMA₁₂ − EMA₂₆, with a 9-day signal line. RSI uses Wilder gains and losses. Bollinger Bands are MA₂₀ ± 2σ₂₀.', formula: 'MACD = EMA₁₂(P) − EMA₂₆(P)' },
      { title: 'Transaction costs', body: 'Each fill pays commission = |execution price × quantity| × rate. Slippage shifts the execution price against the trade direction, which is especially important for high-turnover strategies.' },
    ],
  },
  {
    id: 'performance',
    title: tx('Performance Evaluation'),
    subtitle: tx('Return, risk and risk-adjusted metrics'),
    formula: 'Sharpe = (R_ann − R_f) / σ_ann      MDD = min(Vₜ / max(V₀,…,Vₜ) − 1)',
    intuition: 'A high return alone says little — it may simply reflect leverage or a bull market. Sharpe measures return per unit of total volatility, alpha measures return beyond a benchmark-adjusted expectation, beta measures market sensitivity, and maximum drawdown captures the worst peak-to-trough loss an investor would have had to endure.',
    application: 'Every module reports metrics from the same simulated dataset with consistent assumptions: 252 trading days per year, sample standard deviation (n−1), a user-adjustable risk-free rate (default 3%), and the same benchmark period for strategy and index comparisons.',
    route: '/backtesting',
    routeLabel: tx('See metrics in action'),
    details: [
      { title: 'Metric definitions', body: 'CAGR = (V_end / V_start)^(252/days) − 1. Annualized volatility = σ_daily × √252. Alpha = 252 × OLS intercept of strategy returns on benchmark returns. Beta = Cov(Rₚ, R_b) / Var(R_b).', formula: 'CAGR = (V_end / V_start)^(252/N) − 1' },
      { title: 'Interpretation cautions', body: 'Sharpe assumes returns are approximately normally distributed and that volatility is an adequate risk measure. Drawdown captures path risk that volatility misses. Short sample periods produce unstable estimates.' },
    ],
  },
  ];
}

export function ResearchCenter() {
  const { tx } = useI18n();
  useLiveData();
  const TOPICS = getTopics(tx);
  const [active, setActive] = useState(TOPICS[0].id);
  const navigate = useNavigate();
  const topic = TOPICS.find((item) => item.id === active) ?? TOPICS[0];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx('Module 06 · Financial Engineering Reference')}
        title={tx('Research Center')}
        description={tx('Mathematical foundations behind every QuantLab calculation: formulas, intuition and how each model is applied in the platform.')}
      />

      <Tabs value={active} onValueChange={setActive}>
        <TabsList className="flex h-auto flex-wrap gap-1 p-1">
          {TOPICS.map((item) => <TabsTrigger key={item.id} value={item.id} className="h-8 px-3 text-xs">{item.title}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-brand-light" />
                <CardTitle className="text-base">{topic.title}</CardTitle>
              </div>
              <p className="text-xs text-ink-secondary">{topic.subtitle}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-brand/30 bg-brand/[0.07] px-4 py-3">
                <p className="mb-1.5 font-mono text-[10px] uppercase tracking-widest text-brand-light">{tx('Core formula')}</p>
                <p className="overflow-x-auto font-mono text-sm font-semibold text-ink-primary">{topic.formula}</p>
              </div>
              <div>
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary"><Lightbulb className="h-3.5 w-3.5 text-amber-400" />{tx('Intuitive explanation')}</h3>
                <p className="text-xs leading-relaxed text-ink-secondary">{topic.intuition}</p>
              </div>
              <div>
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary"><Target className="h-3.5 w-3.5 text-positive" />{tx('Practical application in QuantLab')}</h3>
                <p className="text-xs leading-relaxed text-ink-secondary">{topic.application}</p>
                {topic.route && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => navigate(topic.route!)}>
                    {topic.routeLabel} <ArrowRight className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {topic.details?.map((detail) => (
            <Card key={detail.title}>
              <CardHeader><CardTitle className="text-sm">{detail.title}</CardTitle></CardHeader>
              <CardContent>
                <p className="text-xs leading-relaxed text-ink-secondary">{detail.body}</p>
                {detail.formula && (
                  <div className="mt-3 overflow-x-auto rounded border border-terminal-border bg-terminal-bg/60 px-3 py-2 font-mono text-xs text-brand-light">{detail.formula}</div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Calculator className="h-4 w-4 text-brand-light" />{tx('Notation')}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {[
                ['R_f', tx('Risk-free rate (default 3% annual)')],
                ['μ / E(R)', tx('Expected return vector')],
                ['Σ', tx('Covariance matrix of asset returns')],
                ['w', tx('Portfolio weight vector, Σwᵢ = 1, wᵢ ≥ 0')],
                ['β', tx('Sensitivity to benchmark returns')],
                ['σ', tx('Standard deviation (annualized where noted)')],
                ['Z', tx('Standardized score after winsorization')],
              ].map(([symbol, description]) => (
                <div key={symbol} className="flex items-start gap-3 border-b border-terminal-border/60 pb-2 last:border-0">
                  <span className="min-w-[62px] font-mono font-semibold text-brand-light">{symbol}</span>
                  <span className="text-ink-secondary">{description}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{tx('Module Map')}</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              {[
                [tx('Market Dashboard'), tx('Index analytics, breadth, sector rotation'), '/market'],
                [tx('Stock Analysis'), tx('OHLCV, indicators, risk & beta'), '/stocks'],
                [tx('Factor Lab'), tx('Z-scores and composite ranking'), '/factors'],
                [tx('Strategy Backtesting'), tx('Five strategies with realistic costs'), '/backtesting'],
                [tx('Portfolio Optimization'), tx('MPT and constrained optimizers'), '/portfolio'],
              ].map(([title, description, route]) => (
                <button key={route} onClick={() => navigate(route)} className="flex w-full items-center justify-between rounded border border-terminal-border/70 px-2.5 py-2 text-left transition-colors hover:border-brand/50 hover:bg-brand/[0.06]">
                  <div><p className="text-xs font-semibold text-ink-primary">{title}</p><p className="text-[10px] text-ink-muted">{description}</p></div>
                  <ArrowRight className="h-3 w-3 shrink-0 text-ink-muted" />
                </button>
              ))}
            </CardContent>
          </Card>
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3">
            <Badge variant="warning">{tx('Educational use')}</Badge>
            <p className="mt-2 text-[10px] leading-relaxed text-amber-200/80">{tx('All results in QuantLab are computed from deterministic simulated data. They demonstrate model mechanics, not forecasts or investment recommendations.')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
