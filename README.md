# QuantLab — Quantitative Investment Research Platform

QuantLab is an interactive financial-engineering teaching application covering market monitoring, single-stock analysis, multi-factor stock selection, event-driven strategy backtesting and Modern Portfolio Theory optimization.

> **Data notice:** The app starts with a clearly labeled **simulated baseline** for all instruments and indices. Searching or refreshing a symbol replaces that symbol's entire quote/history with a **real API snapshot**; previously replaced symbols keep their last real snapshot. Simulated and real observations are never merged for one symbol. Nothing here is investment advice.

## Technology

- React 18 + TypeScript (strict mode)
- Vite 6
- Tailwind CSS 3 + shadcn-style Radix UI primitives
- Recharts (charts, candlesticks via `Customized`)
- Lucide React icons
- Vitest for calculation tests

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # calculation unit tests
npm run build      # type-check + production build
npm run preview    # serve the production build locally
```

The Vite build outputs a static `dist/` directory that can be deployed to any static host (including Lovable deployment or an equivalent static-site service).

### Live market data

The preconfigured key uses two free endpoints:

- **Finnhub `/quote`** — real-time US stock quote (price, change, previous close, high/low).
- **Alpha Vantage `TIME_SERIES_DAILY` (compact)** — about 100 recent trading days of real OHLCV history. `outputsize=full` is premium and is not used.

**Search consumes quota:** selecting a new ticker in the top bar fetches its quote and daily history and increments the lookup counter (maximum 20 symbols per session). Searching an already-loaded symbol costs nothing. The manual refresh button is always enabled: with no loaded symbols it fetches real AAPL data; otherwise it re-fetches both quotes and histories for all loaded symbols, replacing their previous real snapshots. If a free quota is reached, cached data from the last successful call is retained and a warning is shown — failed requests never overwrite good data.

Per-symbol badges show `LIVE` for API-backed snapshots and `SIM` for simulated baseline values. Fundamentals and the sample news feed remain demonstration data and are labeled as such.

The key is embedded in the client bundle for coursework use. For a public deployment, replace it with a server-side proxy.

### Language

Use the language button in the top bar to switch between **中文** and **English**. The selection is persisted in `localStorage`; all navigation, tables, chart labels, tooltips and research content are translated.

## Modules

| Route | Module | What works |
| --- | --- | --- |
| `/overview` | Overview Dashboard | 6 index cards with sparklines, normalized multi-index comparison (1D–1Y), market breadth, sector heatmap, derived insights, sample news |
| `/market` | Market Dashboard | Sortable index table, volatility term structure, advance/decline line, sector participation, top movers, index correlation matrix |
| `/stocks` | Stock Analysis | Ticker/company search, OHLCV info, candlestick / line / area charts, MA5/10/20/60, MACD, RSI, Bollinger Bands, 8 risk metrics with formulas |
| `/factors` | Factor Lab | Five factors, weight sliders with proportional normalization, winsorized Z-scores, radar/profile charts, sortable 42-stock ranking, sector comparison |
| `/backtesting` | Strategy Backtesting | Five strategies, 15 editable parameters, next-open execution, commission/slippage, equity/drawdown/monthly-heatmap charts, trade log, five-strategy comparison |
| `/portfolio` | Portfolio Optimization | Asset add/remove, editable μ/σ/correlation assumptions, projected-gradient min-variance and max-Sharpe optimizers, efficient frontier, correlation matrix, manual weights |
| `/research` | Research Center | CAPM, MPT, factor models, technical strategies and performance evaluation with formulas, intuition and platform links |

## Architecture

```
src/
  i18n/               # Chinese/English dictionary, provider and translation hook
  context/            # live-data polling provider
  data/
    universe.ts       # 42 instruments, 6 indices, sectors, defaults
    marketData.ts     # simulated baseline generator + real API override service
    liveData.ts       # Finnhub / Alpha Vantage adapter with cache and fallback
  lib/
    utils.ts          # formatting and safe arithmetic
    statistics.ts     # mean, variance, covariance, regression, Z-scores, drawdown
    performance.ts    # returns, CAGR, volatility, Sharpe, risk metrics
    indicators.ts     # SMA, EMA, MACD, RSI, Bollinger Bands
    factors.ts        # five-factor model, composite scores, weight normalization
    backtest.ts       # event-driven backtesting engine and strategy comparison
    portfolio.ts      # MPT math and constrained numerical optimizers
    quant.test.ts     # 17 unit tests for all required calculations
  components/
    ui/               # reusable shadcn-style primitives
    layout/           # sidebar, top bar, app shell
    common/           # metric cards, data badge, chart helpers
  pages/              # one file per functional module
```

Calculation logic is completely separated from UI components. All modules consume the same centralized data service and shared statistics utilities.

## Key modelling assumptions

- 252 trading days per year; sample standard deviation (`n − 1`).
- Simple daily returns `rₜ = Pₜ / Pₜ₋₁ − 1`; annualized volatility `σ_daily × √252`.
- Sharpe `(R_annual − R_f) / σ_annual`, with `R_f` default 3% and editable per module.
- Beta from OLS of asset/strategy returns on the benchmark (S&P 500 for US listings, CSI 300 for China listings).
- Backtest signals use data through day `t` close and execute at day `t + 1` open, avoiding look-ahead bias.
- Portfolio weights satisfy `Σwᵢ = 1` and `0 ≤ wᵢ ≤ 1` through Euclidean simplex projection; optimizers use deterministic multi-start projected gradient descent.
- Factor inputs are winsorized at 5%/95%, standardized to Z-scores, standardized again after averaging, then combined with user weights and rescaled to 0–100.

## Tests

`npm test` covers daily returns, annualized volatility, Sharpe ratio, maximum drawdown, beta, moving-average signals, transaction costs, portfolio expected return, portfolio volatility, optimizer constraints, Z-score standardization and weight normalization.
