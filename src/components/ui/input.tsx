import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'h-9 w-full rounded-md border border-terminal-border bg-terminal-bg/70 px-3 text-xs text-ink-primary placeholder:text-ink-muted transition-colors focus:border-brand/70 focus:outline-none focus:ring-1 focus:ring-brand/40 disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={cn('mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-secondary', className)}
      {...props}
    />
  ),
);
Label.displayName = 'Label';
