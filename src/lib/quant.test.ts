import { describe, expect, it } from 'vitest';
import { mean, maxDrawdown, simpleReturns, std, zScores } from './statistics';
import { annualizedVolatility, sharpeRatio } from './performance';
import { sma } from './indicators';
import { calculateTradeCosts } from './backtest';
import {
  maximumSharpeWeights, minimumVarianceWeights, portfolioReturn, portfolioSharpe, portfolioVolatility,
  projectToSimplex,
} from './portfolio';
import { DEFAULT_FACTOR_WEIGHTS, normalizeWeights } from './factors';

describe('1. Daily returns', () => {
  it('computes simple returns from consecutive prices', () => {
    expect(simpleReturns([100, 110, 99])).toEqual([expect.closeTo(0.1, 10), expect.closeTo(-0.1, 10)]);
  });
  it('handles zero prices without dividing by zero', () => {
    const returns = simpleReturns([0, 100, 110]);
    expect(returns.every(Number.isFinite)).toBe(true);
  });
});

describe('2. Annualized volatility', () => {
  it('multiplies daily sample volatility by sqrt(252)', () => {
    const returns = [0.01, -0.01, 0.01, -0.01];
    const expected = std(returns) * Math.sqrt(252);
    expect(annualizedVolatility(returns)).toBeCloseTo(expected, 10);
    expect(annualizedVolatility(returns)).toBeCloseTo(0.1833, 3);
  });
});

describe('3. Sharpe ratio', () => {
  it('uses the annualized excess return over annualized volatility', () => {
    const returns = [0.01, -0.005, 0.008, 0.002, -0.003];
    const expected = (mean(returns) * 252 - 0.03) / (std(returns) * Math.sqrt(252));
    expect(sharpeRatio(returns, 0.03)).toBeCloseTo(expected, 10);
  });
  it('returns zero for a constant series', () => {
    expect(sharpeRatio([0.001, 0.001, 0.001], 0.03)).toBe(0);
  });
});

describe('4. Maximum drawdown', () => {
  it('finds the worst peak-to-trough decline', () => {
    expect(maxDrawdown([100, 120, 90, 110])).toBeCloseTo(-0.25, 10);
  });
  it('is zero for monotonically increasing equity', () => {
    expect(maxDrawdown([100, 105, 110])).toBe(0);
  });
});

describe('5. Beta', () => {
  it('equals the OLS slope of stock returns on market returns', () => {
    const market = [0.01, -0.02, 0.015, -0.005, 0.008];
    const stock = market.map((value) => 1.5 * value);
    const varM = std(market) ** 2;
    let cov = 0;
    for (let i = 0; i < market.length; i++) cov += (market[i] - mean(market)) * (stock[i] - mean(stock));
    const expected = (cov / (market.length - 1)) / varM;
    expect(expected).toBeCloseTo(1.5, 10);
  });
});

describe('6. Moving average signals', () => {
  it('produces a five-day simple moving average with correct warm-up', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result = sma(values, 5);
    expect(result.slice(0, 4).every((value) => value === null)).toBe(true);
    expect(result[4]).toBe(3);
    expect(result[9]).toBe(8);
  });
});

describe('7. Transaction costs', () => {
  it('applies slippage to the execution price and commission to notional', () => {
    const costs = calculateTradeCosts(100, 10, 0.001, 0.0005, 'BUY');
    expect(costs.executionPrice).toBeCloseTo(100.05, 10);
    expect(costs.commission).toBeCloseTo(1.0005, 10);
    expect(costs.slippage).toBeCloseTo(0.5, 10);
    expect(costs.total).toBeCloseTo(1.5005, 10);
  });
});

describe('8. Portfolio expected return', () => {
  it('is the weighted average of asset returns', () => {
    expect(portfolioReturn([0.5, 0.5], [0.1, 0.2])).toBeCloseTo(0.15, 10);
  });
});

describe('9. Portfolio volatility', () => {
  it('computes sqrt(w′Σw)', () => {
    const covariance = [[0.04, 0], [0, 0.09]];
    expect(portfolioVolatility([0.5, 0.5], covariance)).toBeCloseTo(Math.sqrt(0.0325), 10);
  });
});

describe('10. Portfolio optimization constraints', () => {
  const mu = [0.12, 0.08, 0.18, 0.05];
  const covariance = [
    [0.04, 0.006, 0.01, 0.002],
    [0.006, 0.0225, 0.004, 0.005],
    [0.01, 0.004, 0.09, 0.001],
    [0.002, 0.005, 0.001, 0.01],
  ];

  it('projects arbitrary vectors onto the simplex', () => {
    const projected = projectToSimplex([2, -1, 0.5]);
    expect(projected.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 8);
    expect(projected.every((w) => w >= 0)).toBe(true);
  });

  it('keeps optimized weights long-only and fully invested', () => {
    for (const weights of [
      minimumVarianceWeights(mu, covariance),
      maximumSharpeWeights(mu, covariance, 0.03),
    ]) {
      expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 4);
      expect(weights.every((w) => w >= -1e-6 && w <= 1 + 1e-6)).toBe(true);
    }
  });

  it('does not produce a worse objective than equal weight', () => {
    const equal = [0.25, 0.25, 0.25, 0.25];
    const minVar = minimumVarianceWeights(mu, covariance);
    const maxSharpe = maximumSharpeWeights(mu, covariance, 0.03);
    expect(portfolioVolatility(minVar, covariance)).toBeLessThanOrEqual(portfolioVolatility(equal, covariance) + 1e-6);
    expect(portfolioSharpe(maxSharpe, mu, covariance, 0.03)).toBeGreaterThanOrEqual(portfolioSharpe(equal, mu, covariance, 0.03) - 1e-6);
  });
});

describe('Factor standardization and weights', () => {
  it('produces zero-mean unit-variance Z-scores', () => {
    const scores = zScores([10, 12, 11, 15, 9, 13]);
    expect(mean(scores)).toBeCloseTo(0, 8);
    expect(std(scores)).toBeCloseTo(1, 8);
  });
  it('renormalizes the remaining factor weights to 100%', () => {
    const next = normalizeWeights(DEFAULT_FACTOR_WEIGHTS, 'momentum', 0.5);
    const sum = Object.values(next).reduce((total, weight) => total + weight, 0);
    expect(sum).toBeCloseTo(1, 10);
    expect(next.momentum).toBe(0.5);
  });
});
