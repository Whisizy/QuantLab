import { NavLink } from 'react-router-dom';
import {
  Activity, BarChart3, BookOpen, CandlestickChart, FlaskConical, GitBranch, LayoutDashboard, PieChart, X,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import { useLiveData } from '@/context/LiveDataContext';
import { cn } from '@/lib/utils';

export const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { to: '/market', label: 'Market Dashboard', icon: BarChart3, group: 'WORKSPACE' },
  { to: '/stocks', label: 'Stock Analysis', icon: CandlestickChart, group: 'ANALYSIS' },
  { to: '/factors', label: 'Factor Lab', icon: FlaskConical, group: 'ANALYSIS' },
  { to: '/backtesting', label: 'Strategy Backtesting', icon: GitBranch, group: 'STRATEGY' },
  { to: '/portfolio', label: 'Portfolio Optimization', icon: PieChart, group: 'STRATEGY' },
  { to: '/research', label: 'Research Center', icon: BookOpen, group: 'LEARNING' },
] as const;

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const { tx } = useI18n();
  const { loadedSymbols } = useLiveData();
  let lastGroup = '';
  return (
    <>
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[244px] flex-col border-r border-terminal-border bg-terminal-surface transition-transform duration-200 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-terminal-border px-4">
          <NavLink to="/overview" onClick={onClose} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-brand/40 bg-brand/15 shadow-glow">
              <Activity className="h-5 w-5 text-brand-light" strokeWidth={2.2} />
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-tight text-ink-primary">Quant<span className="text-brand-light">Lab</span></div>
              <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted">{tx('Research Terminal')}</div>
            </div>
          </NavLink>
          <button className="text-ink-secondary lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="h-4 w-4" /></button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <div key={item.to}>
                {showGroup && <p className="mb-1.5 px-2 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-ink-muted">{tx(item.group)}</p>}
                <NavLink
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) => cn(
                    'group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-xs font-medium transition-all',
                    isActive
                      ? 'bg-brand/15 text-brand-light shadow-[inset_2px_0_0_#3B82F6]'
                      : 'text-ink-secondary hover:bg-terminal-border/40 hover:text-ink-primary',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  <span className="truncate">{tx(item.label)}</span>
                </NavLink>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-terminal-border p-4">
          <div className="rounded-md border border-terminal-border bg-terminal-bg/60 p-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-400">{tx('Academic Edition')}</p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-ink-muted">
              {loadedSymbols.length > 0
                ? tx('模拟基线 · 已替换为真实数据：') + loadedSymbols.join(', ')
                : tx('模拟基线数据 · 搜索/刷新后替换为真实 API 数据。')}
            </p>
          </div>
          <p className="mt-3 text-center font-mono text-[9px] text-ink-muted">{tx('QuantLab v1.0 · Financial Engineering')}</p>
        </div>
      </aside>
    </>
  );
}
