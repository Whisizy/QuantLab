import { Database, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DATA_INFO } from '@/data/marketData';
import { useI18n } from '@/i18n';
import type { DataBadgeInfo } from '@/types';

export function DataBadge({ info = DATA_INFO, compact = false }: { info?: DataBadgeInfo; compact?: boolean }) {
  const { tx } = useI18n();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex cursor-help items-center">
          <Badge variant={info.type === 'LIVE' ? 'positive' : info.type === 'EMPTY' ? 'outline' : 'warning'}>
            <Database className="h-2.5 w-2.5" />
            {info.type === 'LIVE' ? (compact ? tx('LIVE') : tx('LIVE DATA')) : info.type === 'EMPTY' ? tx('等待数据') : info.type}
          </Badge>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm space-y-1 p-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
          <Info className="h-3 w-3" /> {tx('Data provenance')}
        </div>
        <p className="leading-relaxed text-ink-secondary">{tx(info.detail ?? info.source)}</p>
        <p className="font-mono text-[10px] text-ink-muted">{tx('Data source')}: {tx(info.source)}</p>
        <p className="font-mono text-[10px] text-ink-muted">{tx('Last updated')}: {info.updated}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export function DataFootnote({ className = '' }: { className?: string }) {
  const { tx } = useI18n();
  return (
    <p className={`text-[10px] leading-relaxed text-ink-muted ${className}`}>
      {tx('Simulated deterministic historical data for educational demonstration. Not investment advice or real-time market information.')}
    </p>
  );
}
