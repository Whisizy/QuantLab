import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, ChevronDown, Languages, Menu, RotateCw, Search, ShieldCheck, UserRound, Wifi, WifiOff } from 'lucide-react';
import { searchInstruments } from '@/data/marketData';
import { isLoading } from '@/data/liveData';
import { useLiveData } from '@/context/LiveDataContext';
import { useI18n } from '@/i18n';
import { cn, formatDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

function marketStatus() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const open = !['Sat', 'Sun'].includes(weekday) && (hour * 60 + minute >= 570 && hour * 60 + minute < 960);
  return open ? 'US SESSION OPEN' : 'US SESSION CLOSED';
}

export function TopBar({ onMenuClick }: { onMenuClick: () => void }) {
  const navigate = useNavigate();
  const { tx, lang, setLang } = useI18n();
  const live = useLiveData();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [panel, setPanel] = useState<'none' | 'notifications' | 'profile' | 'language' | 'data'>('none');
  const searchRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => query.trim() ? searchInstruments(query, 7) : [], [query]);
  const status = useMemo(marketStatus, []);
  const today = new Date().toISOString().slice(0, 10);
  const hasData = live.loadedSymbols.length > 0;

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) setFocused(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const chooseSymbol = async (symbol: string) => {
    await live.load(symbol);
    navigate(`/stocks?symbol=${encodeURIComponent(symbol)}`);
    setQuery('');
    setFocused(false);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-terminal-border bg-terminal-bg/95 px-4 backdrop-blur-md lg:px-6">
      <button className="text-ink-secondary lg:hidden" onClick={onMenuClick} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>

      <div ref={searchRef} className="relative w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results.length > 0) void chooseSymbol(results[0].symbol);
            if (event.key === 'Escape') setFocused(false);
          }}
          placeholder={tx('搜索股票代码或公司名称（消耗一次查询）…')}
          className="h-9 w-full rounded-md border border-terminal-border bg-terminal-surface pl-9 pr-16 text-xs text-ink-primary placeholder:text-ink-muted focus:border-brand/60 focus:outline-none focus:ring-1 focus:ring-brand/30"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-terminal-border px-1.5 py-0.5 font-mono text-[9px] text-ink-muted">↵</kbd>
        {focused && query.trim() && (
          <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-md border border-terminal-border bg-terminal-card shadow-2xl">
            {results.length === 0 ? (
              <p className="px-3 py-3 text-xs text-ink-muted">{tx('无匹配标的')}</p>
            ) : results.map((item) => (
              <button key={item.symbol} onClick={() => void chooseSymbol(item.symbol)}
                className="flex w-full items-center justify-between gap-3 border-b border-terminal-border/60 px-3 py-2 text-left transition-colors last:border-0 hover:bg-brand/10">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-ink-primary">
                    {item.symbol} {isLoading(item.symbol) && <span className="text-brand-light">{tx('加载中…')}</span>}
                  </p>
                  <p className="truncate text-[10px] text-ink-secondary">{tx(item.name)}</p>
                </div>
                <Badge variant={live.loadedSymbols.includes(item.symbol) ? 'positive' : 'outline'} className="shrink-0">
                  {live.loadedSymbols.includes(item.symbol) ? tx('已加载') : tx('查询 1 次')}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2 lg:gap-3">
        <div className="relative">
          <button onClick={() => setPanel(panel === 'data' ? 'none' : 'data')}
            title={tx('实时数据来源与额度')}
            className={cn('hidden items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors sm:flex',
              live.quotaExceeded ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : hasData ? 'border-positive/50 bg-positive/10 text-positive' : 'border-terminal-border text-ink-secondary')}>
            {live.quotaExceeded ? <AlertTriangle className="h-3 w-3" /> : hasData ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {hasData ? tx('LIVE') : tx('等待数据')} · {live.lookupCount}/{live.maxLookups}
          </button>
          {panel === 'data' && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-md border border-terminal-border bg-terminal-card p-3 shadow-2xl">
              <p className="text-xs font-semibold text-ink-primary">{tx('实时数据说明')}</p>
              <p className="mt-1 text-[10px] leading-relaxed text-ink-secondary">
                {tx('默认使用模拟基线数据；搜索或刷新成功后，真实 API 数据会整体替换该标的。加载新股票消耗 1 次查询额度。')}
              </p>
              <div className="mt-2 flex items-center justify-between rounded border border-terminal-border bg-terminal-bg/40 px-2 py-1.5 text-[10px]">
                <span className="text-ink-secondary">{tx('已用查询额度')}</span>
                <span className="font-mono font-semibold text-brand-light">{live.lookupCount} / {live.maxLookups}</span>
              </div>
              {live.quotaExceeded && <p className="mt-2 text-[10px] text-amber-300">{tx('免费额度已用完，保留已加载的数据。')}</p>}
              {live.error && <p className="mt-2 text-[10px] text-negative">{live.error}</p>}
              {live.lastUpdated && <p className="mt-2 font-mono text-[10px] text-ink-muted">{tx('最后更新')}: {new Date(live.lastUpdated).toLocaleString()}</p>}
              <p className="mt-2 font-mono text-[10px] text-ink-muted">{tx('已加载')}: {live.loadedSymbols.join(', ') || '—'}</p>
            </div>
          )}
        </div>

        <button
          onClick={() => { void (hasData ? live.refresh() : live.load('AAPL')); }}
          disabled={live.status === 'loading'}
          title={hasData ? tx('手动刷新已加载标的的真实快照') : tx('尚未加载标的：点击将加载 AAPL 的真实数据')}
          className="flex h-8 items-center gap-1.5 rounded-md border border-terminal-border bg-terminal-surface px-2 text-ink-secondary transition-colors hover:border-brand/50 hover:text-brand-light disabled:opacity-40">
          <RotateCw className={cn('h-3.5 w-3.5', live.status === 'loading' && 'animate-spin')} />
          <span className="hidden text-[11px] xl:inline">{tx('刷新')}</span>
        </button>

        <div className="relative">
          <button onClick={() => setPanel(panel === 'language' ? 'none' : 'language')} title={tx('Language')}
            className="flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-ink-secondary transition-colors hover:border-terminal-border hover:bg-terminal-surface">
            <Languages className="h-4 w-4" />
            <span className="font-mono text-[10px] font-semibold">{lang === 'zh' ? '中' : 'EN'}</span>
            <ChevronDown className="h-3 w-3" />
          </button>
          {panel === 'language' && (
            <div className="absolute right-0 top-10 z-50 w-36 rounded-md border border-terminal-border bg-terminal-card p-1 shadow-2xl">
              {(['zh', 'en'] as const).map((item) => (
                <button key={item} onClick={() => { setLang(item); setPanel('none'); }}
                  className={cn('flex w-full items-center justify-between rounded px-2.5 py-2 text-xs hover:bg-brand/10', lang === item ? 'text-brand-light' : 'text-ink-secondary')}>
                  {item === 'zh' ? tx('中文') : tx('English')}
                  <span className="font-mono text-[10px]">{item.toUpperCase()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <span className={cn('h-1.5 w-1.5 rounded-full', status.includes('OPEN') ? 'animate-pulse-dot bg-positive' : 'bg-amber-400')} />
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">{tx(status)}</span>
        </div>
        <div className="hidden font-mono text-xs text-ink-secondary sm:block">{formatDate(today)}</div>

        <div className="relative">
          <button aria-label={tx('Notifications')} onClick={() => setPanel(panel === 'notifications' ? 'none' : 'notifications')}
            className="relative flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-secondary transition-colors hover:border-terminal-border hover:bg-terminal-surface">
            <Bell className="h-4 w-4" />
          </button>
          {panel === 'notifications' && (
            <div className="absolute right-0 top-10 z-50 w-72 rounded-md border border-terminal-border bg-terminal-card p-3 shadow-2xl">
              <p className="text-xs font-semibold">{tx('通知')}</p>
              <p className="mt-2 text-[11px] text-ink-secondary">{tx('当前没有实时资讯数据源。')}</p>
            </div>
          )}
        </div>

        <div className="relative">
          <button onClick={() => setPanel(panel === 'profile' ? 'none' : 'profile')}
            className="flex items-center gap-2 rounded-md border border-terminal-border bg-terminal-surface px-2 py-1 transition-colors hover:border-brand/50">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-brand/20 text-brand-light"><UserRound className="h-3.5 w-3.5" /></span>
            <span className="hidden text-xs font-medium text-ink-primary xl:block">{tx('Researcher')}</span>
            <ChevronDown className="hidden h-3 w-3 text-ink-muted xl:block" />
          </button>
          {panel === 'profile' && (
            <div className="absolute right-0 top-10 z-50 w-60 rounded-md border border-terminal-border bg-terminal-card p-3 shadow-2xl">
              <p className="text-xs font-semibold text-ink-primary">{tx('Academic Researcher')}</p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">QuantLab · Course Edition</p>
              <div className="mt-3 space-y-1.5 border-t border-terminal-border pt-3 text-[10px] text-ink-secondary">
                <p className="flex items-center gap-1.5"><ShieldCheck className="h-3 w-3 text-positive" /> {tx('Local session, no credentials')}</p>
                <p className="tabular font-mono">{tx('已加载')}: {live.loadedSymbols.length}</p>
                <p className="tabular font-mono">{tx('已用查询额度')}: {live.lookupCount}/{live.maxLookups}</p>
              </div>
            </div>
          )}
        </div>
      </div>

    </header>
  );
}
