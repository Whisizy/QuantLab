import type { OptimizationMethod, PortfolioMetrics } from '@/types';
import { simpleReturns } from './statistics';
import { safeDivide } from './utils';

export function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
}

export function matVec(matrix: number[][], vector: number[]): number[] {
  return matrix.map((row) => dot(row, vector));
}

export function portfolioReturn(weights: number[], expectedReturns: number[]): number {
  return weights.reduce((sum, w, i) => sum + w * (expectedReturns[i] ?? 0), 0);
}

export function portfolioVariance(weights: number[], covarianceMatrix: number[][]): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    for (let j = 0; j < weights.length; j++) {
      total += weights[i] * weights[j] * (covarianceMatrix[i]?.[j] ?? 0);
    }
  }
  return Math.max(0, total);
}

export function portfolioVolatility(weights: number[], covarianceMatrix: number[][]): number {
  return Math.sqrt(portfolioVariance(weights, covarianceMatrix));
}

export function portfolioSharpe(
  weights: number[], expectedReturns: number[], covarianceMatrix: number[][], riskFreeRate: number,
): number {
  const vol = portfolioVolatility(weights, covarianceMatrix);
  if (vol < 1e-10) return 0;
  return safeDivide(portfolioReturn(weights, expectedReturns) - riskFreeRate, vol);
}

export function portfolioMetrics(
  weights: number[], expectedReturns: number[], covarianceMatrix: number[][], riskFreeRate: number,
): PortfolioMetrics {
  return {
    expectedReturn: portfolioReturn(weights, expectedReturns),
    volatility: portfolioVolatility(weights, covarianceMatrix),
    sharpeRatio: portfolioSharpe(weights, expectedReturns, covarianceMatrix, riskFreeRate),
  };
}

/** Euclidean projection of a vector onto the simplex {w | sum(w)=1, w>=0}. */
export function projectToSimplex(vector: number[]): number[] {
  const n = vector.length;
  if (n === 0) return [];
  const clean = vector.map((v) => (Number.isFinite(v) ? v : 0));
  const sorted = [...clean].sort((a, b) => b - a);
  let cumulative = 0;
  let theta = 0;
  for (let j = 0; j < n; j++) {
    cumulative += sorted[j];
    const candidate = (cumulative - 1) / (j + 1);
    if (sorted[j] - candidate > 0) theta = candidate;
  }
  return clean.map((value) => Math.max(0, value - theta));
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomSimplex(n: number, rng: () => number): number[] {
  const values = Array.from({ length: n }, () => -Math.log(Math.max(1e-12, rng())));
  const sum = values.reduce((a, b) => a + b, 0);
  return values.map((value) => value / sum);
}

function lipschitzEstimate(cov: number[][]): number {
  let maxRow = 0;
  for (const row of cov) maxRow = Math.max(maxRow, row.reduce((sum, value) => sum + Math.abs(value), 0));
  return Math.max(1e-8, 2 * maxRow);
}

export function minimumVarianceWeights(expectedReturns: number[], covarianceMatrix: number[][], iterations = 1200): number[] {
  const n = expectedReturns.length;
  if (n === 0) return [];
  if (n === 1) return [1];
  const rng = seededRandom(20261215);
  const step = 1 / lipschitzEstimate(covarianceMatrix);
  const starts = [Array(n).fill(1 / n), randomSimplex(n, rng), randomSimplex(n, rng)];
  let best = starts[0];
  let bestVariance = Infinity;
  for (const start of starts) {
    let weights = projectToSimplex(start);
    for (let k = 0; k < iterations; k++) {
      const grad = matVec(covarianceMatrix, weights).map((value) => 2 * value);
      const next = projectToSimplex(weights.map((w, i) => w - step * grad[i]));
      const delta = next.reduce((sum, value, i) => sum + Math.abs(value - weights[i]), 0);
      weights = next;
      if (delta < 1e-11) break;
    }
    const variance = portfolioVariance(weights, covarianceMatrix);
    if (variance < bestVariance) {
      bestVariance = variance;
      best = weights;
    }
  }
  return best;
}

export function maximumSharpeWeights(
  expectedReturns: number[], covarianceMatrix: number[][], riskFreeRate: number, iterations = 1500,
): number[] {
  const n = expectedReturns.length;
  if (n === 0) return [];
  if (n === 1) return [1];
  const rng = seededRandom(987654321);
  const starts = [
    Array(n).fill(1 / n),
    minimumVarianceWeights(expectedReturns, covarianceMatrix, 500),
    randomSimplex(n, rng),
    randomSimplex(n, rng),
    randomSimplex(n, rng),
  ];
  const objective = (w: number[]) => -portfolioSharpe(w, expectedReturns, covarianceMatrix, riskFreeRate);
  let best = starts[0];
  let bestScore = objective(best);
  for (const start of starts) {
    let weights = projectToSimplex(start);
    let score = objective(weights);
    let step = 0.05;
    for (let k = 0; k < iterations; k++) {
      const vol = Math.max(1e-8, portfolioVolatility(weights, covarianceMatrix));
      const er = portfolioReturn(weights, expectedReturns) - riskFreeRate;
      const sigmaW = matVec(covarianceMatrix, weights);
      const grad = expectedReturns.map((mu, i) => -(mu / vol - er * sigmaW[i] / (vol ** 3)));
      let improved = false;
      for (let attempt = 0; attempt < 24; attempt++) {
        const candidate = projectToSimplex(weights.map((w, i) => w - step * grad[i]));
        const candidateScore = objective(candidate);
        if (candidateScore < score - 1e-13) {
          const difference = Math.abs(candidateScore - score);
          weights = candidate;
          score = candidateScore;
          improved = difference > 1e-11;
          break;
        }
        step *= 0.5;
      }
      if (!improved) break;
      step = Math.min(step * 1.1, 0.5);
    }
    if (score < bestScore) {
      bestScore = score;
      best = weights;
    }
  }
  return best;
}

export function optimizeWeights(
  method: OptimizationMethod,
  expectedReturns: number[],
  covarianceMatrix: number[][],
  riskFreeRate: number,
): number[] {
  const n = expectedReturns.length;
  if (n === 0) return [];
  if (method === 'equal') return Array(n).fill(1 / n);
  if (method === 'min-variance') return minimumVarianceWeights(expectedReturns, covarianceMatrix);
  if (method === 'max-sharpe') return maximumSharpeWeights(expectedReturns, covarianceMatrix, riskFreeRate);
  return projectToSimplex(Array(n).fill(1 / n));
}

function varianceOf(values: number[]): number {
  if (values.length < 2) return 0;
  const m = meanOf(values);
  return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
}

function meanOf(values: number[]): number {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

export function computeCovarianceMatrix(returnsBySymbol: number[][]): number[][] {
  const n = returnsBySymbol.length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return Math.max(1e-10, varianceOf(returnsBySymbol[i]));
      const a = returnsBySymbol[i];
      const b = returnsBySymbol[j];
      const m = Math.min(a.length, b.length);
      if (m < 2) return 0;
      const ma = meanOf(a.slice(0, m));
      const mb = meanOf(b.slice(0, m));
      let sum = 0;
      for (let k = 0; k < m; k++) sum += (a[k] - ma) * (b[k] - mb);
      return sum / (m - 1);
    }),
  );
}

export function annualizedInputs(symbols: string[], priceHistory: Record<string, number[]>) {
  const returnsBySymbol = symbols.map((symbol) => simpleReturns(priceHistory[symbol] ?? []));
  const covarianceDaily = computeCovarianceMatrix(returnsBySymbol);
  return {
    expectedReturns: returnsBySymbol.map((returns) => meanOf(returns) * 252),
    covarianceMatrix: covarianceDaily.map((row) => row.map((v) => v * 252)),
    annualVolatility: returnsBySymbol.map((returns) => Math.sqrt(varianceOf(returns) * 252)),
  };
}

export interface FrontierPoint {
  risk: number;
  ret: number;
  weights: number[];
}

function minVarianceForTarget(mu: number[], cov: number[][], target: number, iterations = 700): number[] {
  const n = mu.length;
  const step = 1 / lipschitzEstimate(cov);
  const penalty = 60;
  const rng = seededRandom(12345 + Math.round(target * 100000));
  const starts = [Array(n).fill(1 / n), randomSimplex(n, rng), randomSimplex(n, rng)];
  let best = starts[0];
  let bestScore = Infinity;
  const score = (w: number[]) => {
    const shortfall = Math.max(0, target - portfolioReturn(w, mu));
    return portfolioVariance(w, cov) + penalty * shortfall * shortfall;
  };
  for (const start of starts) {
    let weights = projectToSimplex(start);
    let currentScore = score(weights);
    for (let k = 0; k < iterations; k++) {
      const shortfall = Math.max(0, target - portfolioReturn(weights, mu));
      const gradSigma = matVec(cov, weights).map((v) => 2 * v);
      const grad = gradSigma.map((g, i) => g - 2 * penalty * shortfall * mu[i]);
      const next = projectToSimplex(weights.map((w, i) => w - step * grad[i]));
      const nextScore = score(next);
      weights = next;
      if (Math.abs(nextScore - currentScore) < 1e-13) break;
      currentScore = nextScore;
    }
    if (currentScore < bestScore) {
      bestScore = currentScore;
      best = weights;
    }
  }
  return best;
}

export function efficientFrontier(mu: number[], cov: number[][], points = 28): FrontierPoint[] {
  if (mu.length === 0) return [];
  const minVar = minimumVarianceWeights(mu, cov, 600);
  const lowReturn = portfolioReturn(minVar, mu);
  const highReturn = Math.max(...mu);
  if (highReturn <= lowReturn + 1e-9) {
    return [{ risk: portfolioVolatility(minVar, cov), ret: lowReturn, weights: minVar }];
  }
  return Array.from({ length: points }, (_, i) => {
    const target = lowReturn + (highReturn - lowReturn) * (i / (points - 1));
    const weights = minVarianceForTarget(mu, cov, target);
    return { risk: portfolioVolatility(weights, cov), ret: portfolioReturn(weights, mu), weights };
  });
}

export function randomPortfolios(mu: number[], cov: number[][], count = 900): { risk: number; ret: number }[] {
  if (mu.length === 0) return [];
  const rng = seededRandom(424242);
  return Array.from({ length: count }, () => {
    const weights = randomSimplex(mu.length, rng);
    return { risk: portfolioVolatility(weights, cov), ret: portfolioReturn(weights, mu) };
  });
}

export function correlationMatrix(covarianceMatrix: number[][]): number[][] {
  const diag = covarianceMatrix.map((row, i) => Math.sqrt(Math.max(1e-12, row[i] ?? 0)));
  return covarianceMatrix.map((row, i) => row.map((value, j) => safeDivide(value, diag[i] * diag[j], 0)));
}
