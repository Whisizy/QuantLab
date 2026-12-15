import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { LiveDataProvider } from '@/context/LiveDataContext';
import { AppShell } from '@/components/layout/AppShell';
import { Overview } from '@/pages/Overview';
import { MarketDashboard } from '@/pages/MarketDashboard';
import { StockAnalysis } from '@/pages/StockAnalysis';
import { FactorLab } from '@/pages/FactorLab';
import { Backtesting } from '@/pages/Backtesting';
import { PortfolioOptimization } from '@/pages/PortfolioOptimization';
import { ResearchCenter } from '@/pages/ResearchCenter';

export default function App() {
  return (
    <I18nProvider>
      <LiveDataProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<Overview />} />
          <Route path="/market" element={<MarketDashboard />} />
          <Route path="/stocks" element={<StockAnalysis />} />
          <Route path="/factors" element={<FactorLab />} />
          <Route path="/backtesting" element={<Backtesting />} />
          <Route path="/portfolio" element={<PortfolioOptimization />} />
          <Route path="/research" element={<ResearchCenter />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Route>
          </Routes>
        </BrowserRouter>
      </LiveDataProvider>
    </I18nProvider>
  );
}
