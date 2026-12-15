import type { ReactNode } from 'react';
import { useI18n } from '@/i18n';
import { getDataInfo } from '@/data/marketData';
import { DataBadge } from './DataBadge';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  showDataBadge?: boolean;
  symbol?: string;
}

export function PageHeader({ eyebrow, title, description, actions, showDataBadge = true, symbol }: PageHeaderProps) {
  const { tx } = useI18n();
  return (
    <header className="mb-5 flex flex-col gap-3 border-b border-terminal-border pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 font-mono text-2xs uppercase tracking-[0.2em] text-brand-light">{tx(eyebrow)}</p>}
        <h1 className="text-xl font-semibold tracking-tight text-ink-primary">{tx(title)}</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-secondary">{tx(description)}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {showDataBadge && <DataBadge info={getDataInfo(symbol)} />}
        {actions}
      </div>
    </header>
  );
}
