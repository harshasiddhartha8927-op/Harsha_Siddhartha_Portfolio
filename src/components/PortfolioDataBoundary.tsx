import type { ReactNode } from 'react';
import { usePortfolio } from '../context/PortfolioContext';

export function PortfolioDataBoundary({ children }: { children: ReactNode }) {
  const { hasData, isDataLoading, dataError, refreshPortfolioData } = usePortfolio();
  if (hasData) return children;
  return (
    <div className="min-h-screen bg-canvas text-champagne font-kanit flex flex-col items-center justify-center gap-4 p-6 text-center" role={dataError ? 'alert' : 'status'}>
      <p>{isDataLoading ? 'Loading portfolio…' : dataError || 'Portfolio content is unavailable.'}</p>
      {!isDataLoading && <button className="button-primary rounded-full px-6 py-3" onClick={() => void refreshPortfolioData()}>Try again</button>}
    </div>
  );
}
