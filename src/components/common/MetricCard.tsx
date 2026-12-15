import { useI18n } from '@/i18n';
import { cn, signedClass, formatPercent } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Info } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string;
  delta?: number;
  deltaLabel?: string;
  hint?: string;
  className?: string;
  valueClassName?: string;
  compact?: boolean;
}

export function MetricCard({
  label, value, delta, deltaLabel, hint, className, valueClassName, compact = false,
}: MetricCardProps) {
  const { tx } = useI18n();
  return (
    <div className={cn(
      'rounded-lg border border-terminal-border bg-terminal-card/80 transition-colors hover:border-brand/30',
      compact ? 'px-3 py-2.5' : 'p-4',
      className,
    )}
    >
      <div className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-secondary">
        <span className="truncate">{tx(label)}</span>
        {hint && (
          <Tooltip>
            <TooltipTrigger asChild><Info className="h-3 w-3 shrink-0 cursor-help text-ink-muted" /></TooltipTrigger>
            <TooltipContent>{tx(hint)}</TooltipContent>
          </Tooltip>
        )}
      </div>
      <div className={cn('tabular mt-1.5 font-mono font-semibold text-ink-primary', compact ? 'text-base' : 'text-xl', valueClassName)}>
        {value}
      </div>
      {delta !== undefined && (
        <div className={cn('tabular mt-1 font-mono text-2xs', signedClass(delta))}>
          {deltaLabel ? `${deltaLabel} ` : ''}{formatPercent(delta, 2, true)}
        </div>
      )}
    </div>
  );
}
