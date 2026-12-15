import { DatabaseZap, Search } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function NoDataState({ compact = false }: { compact?: boolean }) {
  const { tx } = useI18n();
  const { quotaExceeded, lookupCount, maxLookups } = useLiveData();
  return (
    <Card>
      <CardContent className={compact ? 'py-10 text-center' : 'flex flex-col items-center justify-center gap-3 py-24 text-center'}>
        <DatabaseZap className="h-8 w-8 text-brand-light" />
        <p className="text-sm font-semibold text-ink-primary">{tx('尚无实时数据')}</p>
        <p className="max-w-md text-xs text-ink-secondary">
          {quotaExceeded
            ? tx('查询额度已用完，已保留的数据仍在其它页面可用。')
            : tx('在顶部搜索框输入股票代码或公司名称即可拉取真实行情；每次加载新股票消耗 1 次查询额度。')}
        </p>
        <p className="font-mono text-[10px] text-ink-muted">{tx('已用额度')}: {lookupCount} / {maxLookups}</p>
        <div className="flex items-center gap-2 rounded border border-terminal-border bg-terminal-bg/40 px-3 py-2 font-mono text-[10px] text-ink-muted">
          <Search className="h-3 w-3" /> AAPL · MSFT · NVDA · 600519.SH
        </div>
        {!compact && <Button variant="outline" disabled>{tx('等待搜索')}</Button>}
      </CardContent>
    </Card>
  );
}
