import { hasAnyLiveData, isLoaded } from '@/data/liveData';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';
import { Badge } from '@/components/ui/badge';

export function StatusBadge({ symbol, compact = false }: { symbol?: string; compact?: boolean }) {
  const { tx } = useI18n();
  useLiveData();
  const live = symbol ? isLoaded(symbol) : hasAnyLiveData();
  const label = live
    ? (compact ? tx('LIVE') : tx('LIVE DATA'))
    : (compact ? tx('SIM') : tx('等待数据'));
  return <Badge variant={live ? 'positive' : 'outline'}>{label}</Badge>;
}
