import { std } from './statistics';

export type IndicatorSeries = (number | null)[];

export function sma(values: number[], period: number): IndicatorSeries {
  const out: IndicatorSeries = [];
  if (period <= 0) return values.map(() => null);
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += values[j];
    out.push(sum / period);
  }
  return out;
}

export function ema(values: number[], period: number): IndicatorSeries {
  const out: IndicatorSeries = [];
  if (period <= 0 || values.length === 0) return values.map(() => null);
  const multiplier = 2 / (period + 1);
  let previous = values[0];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    if (i === period - 1) {
      let sum = 0;
      for (let j = 0; j < period; j++) sum += values[j];
      previous = sum / period;
    } else {
      previous = (values[i] - previous) * multiplier + previous;
    }
    out.push(previous);
  }
  return out;
}

export interface MacdResult {
  macd: IndicatorSeries;
  signal: IndicatorSeries;
  histogram: IndicatorSeries;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9): MacdResult {
  const fastEma = ema(values, fast);
  const slowEma = ema(values, slow);
  const macdLine: IndicatorSeries = values.map((_, i) => {
    const f = fastEma[i];
    const s = slowEma[i];
    return f === null || s === null ? null : f - s;
  });
  const validMacd = macdLine.filter((v): v is number => v !== null);
  const signalValues = ema(validMacd, signalPeriod);
  let cursor = 0;
  const signalLine: IndicatorSeries = macdLine.map((v) => {
    if (v === null) return null;
    const value = signalValues[cursor];
    cursor += 1;
    return value ?? null;
  });
  const histogram: IndicatorSeries = macdLine.map((v, i) => {
    const s = signalLine[i];
    return v === null || s === null ? null : v - s;
  });
  return { macd: macdLine, signal: signalLine, histogram };
}

export function rsi(values: number[], period = 14): IndicatorSeries {
  const out: IndicatorSeries = values.map(() => null);
  if (values.length <= period) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export interface BollingerResult {
  upper: IndicatorSeries;
  middle: IndicatorSeries;
  lower: IndicatorSeries;
}

export function bollingerBands(values: number[], period = 20, multiplier = 2): BollingerResult {
  const middle = sma(values, period);
  const upper: IndicatorSeries = [];
  const lower: IndicatorSeries = [];
  for (let i = 0; i < values.length; i++) {
    const m = middle[i];
    if (m === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    const window = values.slice(i - period + 1, i + 1);
    const sigma = std(window, false);
    upper.push(m + multiplier * sigma);
    lower.push(m - multiplier * sigma);
  }
  return { upper, middle, lower };
}

export function previousValue(series: IndicatorSeries, index: number): number | null {
  if (index <= 0) return null;
  return series[index - 1] ?? null;
}
