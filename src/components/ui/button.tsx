import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';

type Variant = 'default' | 'secondary' | 'outline' | 'ghost' | 'positive' | 'destructive';
type Size = 'default' | 'sm' | 'lg' | 'icon';

const variants: Record<Variant, string> = {
  default: 'bg-brand text-white hover:bg-brand-dark border border-transparent',
  secondary: 'bg-terminal-border/60 text-ink-primary hover:bg-terminal-border border border-transparent',
  outline: 'border border-terminal-border bg-transparent text-ink-primary hover:border-brand/70 hover:bg-brand/10',
  ghost: 'bg-transparent text-ink-secondary hover:bg-terminal-border/50 hover:text-ink-primary',
  positive: 'bg-positive/15 text-positive border border-positive/40 hover:bg-positive/25',
  destructive: 'bg-negative/15 text-negative border border-negative/40 hover:bg-negative/25',
};

const sizes: Record<Size, string> = {
  default: 'h-9 px-4 text-xs',
  sm: 'h-7 px-2.5 text-2xs',
  lg: 'h-11 px-6 text-sm',
  icon: 'h-9 w-9',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold tracking-wide transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98]',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
