import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getLastUpdated, getLiveError, getLiveStatus, getLoadedSymbols, getLookupCount, getMaxLookups,
  getQuotaExceeded, loadSymbol, refreshLoaded, subscribeToLiveData, testConnection,
} from '@/data/liveData';

interface LiveDataContextValue {
  status: string;
  error: string | null;
  lastUpdated: string | null;
  loadedSymbols: string[];
  lookupCount: number;
  maxLookups: number;
  quotaExceeded: boolean;
  version: number;
  load: (symbol: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  test: (symbol: string) => Promise<{ ok: boolean; message: string }>;
}

const LiveDataContext = createContext<LiveDataContextValue | null>(null);

export function LiveDataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(getLiveStatus);
  const [error, setError] = useState(getLiveError);
  const [lastUpdated, setLastUpdated] = useState(getLastUpdated);
  const [loadedSymbols, setLoadedSymbols] = useState(getLoadedSymbols);
  const [lookupCount, setLookupCount] = useState(getLookupCount);
  const [quotaExceeded, setQuotaExceeded] = useState(getQuotaExceeded);
  const [version, setVersion] = useState(0);

  useEffect(() => subscribeToLiveData(() => {
    setVersion((value) => value + 1);
    setStatus(getLiveStatus());
    setError(getLiveError());
    setLastUpdated(getLastUpdated());
    setLoadedSymbols(getLoadedSymbols());
    setLookupCount(getLookupCount());
    setQuotaExceeded(getQuotaExceeded());
  }), []);

  const load = useCallback(async (symbol: string) => { return loadSymbol(symbol); }, []);
  const refresh = useCallback(async () => { await refreshLoaded(); }, []);

  const value = useMemo<LiveDataContextValue>(() => ({
    status, error, lastUpdated, loadedSymbols, lookupCount,
    maxLookups: getMaxLookups(), quotaExceeded, version, load, refresh, test: testConnection,
  }), [status, error, lastUpdated, loadedSymbols, lookupCount, quotaExceeded, version, load, refresh]);

  return <LiveDataContext.Provider value={value}>{children}</LiveDataContext.Provider>;
}

export function useLiveData(): LiveDataContextValue {
  const context = useContext(LiveDataContext);
  if (!context) throw new Error('useLiveData must be used inside LiveDataProvider');
  return context;
}
