import { cn } from '@/lib/utils';

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function Switch({ checked, onCheckedChange, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-brand bg-brand/70' : 'border-terminal-border bg-terminal-surface',
        className,
      )}
    >
      <span className={cn(
        'absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-transform',
        checked ? 'left-[18px]' : 'left-0.5',
      )} />
    </button>
  );
}
