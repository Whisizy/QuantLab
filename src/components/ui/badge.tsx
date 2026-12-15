import * as React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'positive' | 'negative' | 'outline' | 'warning' | 'blue';

const variants: Record<BadgeVariant, string> = {
  default: 'bg-terminal-border/70 text-ink-secondary border-terminal-border',
  positive: 'bg-positive/12 text-positive border-positive/35',
  negative: 'bg-negative/12 text-negative border-negative/35',
  outline: 'bg-transparent text-ink-secondary border-terminal-border',
  warning: 'bg-amber-500/12 text-amber-400 border-amber-500/35',
  blue: 'bg-brand/12 text-brand-light border-brand/40',
};

export function Badge({
  className, variant = 'default', ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
