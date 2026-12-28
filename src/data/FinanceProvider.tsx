import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { IFinanceStore } from '../domain/store';
import { getFinanceStore } from './store';

interface FinanceContextValue {
  store: IFinanceStore;
  version: number;
  refresh: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => getFinanceStore(), []);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  const value = useMemo(() => ({ store, version, refresh }), [store, version, refresh]);
  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used inside FinanceProvider');
  }
  return ctx;
}
