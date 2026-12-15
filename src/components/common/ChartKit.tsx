import type { ReactNode } from 'react';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { cn } from '@/lib/utils';

export function Sparkline({ data, positive, height = 42 }: { data: number[]; positive?: boolean; height?: number }) {
  const chartData = data.map((value, i) => ({ i, value }));
  const color = positive ?? (data.length > 1 ? data[data.length - 1] >= data[0] : true) ? '#22C55E' : '#EF4444';
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string; dataKey?: string; payload?: Record<string, unknown> }[];
  label?: string | number;
  formatValue?: (value: number, name: string) => string;
  formatLabel?: (label: string | number | undefined) => string;
}

export function ChartTooltip({ active, payload, label, formatValue, formatLabel }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-terminal-border bg-terminal-card/95 px-3 py-2 shadow-xl backdrop-blur">
      {label !== undefined && (
        <div className="mb-1.5 font-mono text-2xs text-ink-secondary">
          {formatLabel ? formatLabel(label) : String(label)}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, index) => (
          <div key={`${entry.dataKey}-${index}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
              {entry.name ?? entry.dataKey}
            </span>
            <span className="tabular font-mono font-semibold text-ink-primary">
              {typeof entry.value === 'number'
                ? formatValue ? formatValue(entry.value, String(entry.name ?? entry.dataKey)) : entry.value.toLocaleString('en-US', { maximumFractionDigits: 2 })
                : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartEmpty({ message = 'No data available for the selected range.' }: { message?: string }) {
  return (
    <div className="flex h-full min-h-[220px] items-center justify-center rounded-md border border-dashed border-terminal-border text-xs text-ink-muted">
      {message}
    </div>
  );
}

export function LegendSwatch({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-2xs text-ink-secondary', className)}>
      <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
      {children}
    </span>
  );
}
