import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { bootstrapSession } from "@/ui/api/http-client";
import { Toaster } from "@/ui/components/ui/sonner";
import { AccountsPage } from "@/ui/features/accounts/AccountsPage";
import { AnalysisPage } from "@/ui/features/analysis/AnalysisPage";
import { InstrumentDetailPage } from "@/ui/features/analysis/InstrumentDetailPage";
import { BucketsPage } from "@/ui/features/buckets/BucketsPage";
import { DashboardPage } from "@/ui/features/dashboard/DashboardPage";
import { GoalsPage } from "@/ui/features/goals/GoalsPage";
import { HelpPage } from "@/ui/features/help/HelpPage";
import { MonthlyClosePage } from "@/ui/features/monthly-close/MonthlyClosePage";
import { PortfolioPage } from "@/ui/features/portfolio/PortfolioPage";
import { VehicleDetailPage } from "@/ui/features/portfolio/VehicleDetailPage";
import { ReportsPage } from "@/ui/features/reports/ReportsPage";
import { ExecutivePrintPage } from "@/ui/features/reports/print/ExecutivePrintPage";
import { RetirementPage } from "@/ui/features/retirement/RetirementPage";
import { RetirementPrintPage } from "@/ui/features/retirement/print/RetirementPrintPage";
import { SettingsPage } from "@/ui/features/settings/SettingsPage";
import { StressTestPage } from "@/ui/features/stress-test/StressTestPage";
import { TransactionsPage } from "@/ui/features/transactions/TransactionsPage";
import { WatchlistDetailPage } from "@/ui/features/watchlist/WatchlistDetailPage";
import { WatchlistPage } from "@/ui/features/watchlist/WatchlistPage";
import { AppShell } from "@/ui/layout/AppShell";

function AppShellLayout({ sessionReady }: { readonly sessionReady: boolean }) {
  return (
    <AppShell>
      <div data-session-ready={sessionReady ? "true" : "false"}>
        <Outlet />
      </div>
    </AppShell>
  );
}

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    let active = true;
    void bootstrapSession()
      .catch(() => {
        // El indicador de salud reflejará si la API local no está disponible.
      })
      .finally(() => {
        if (active) {
          setSessionReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route
            path="/reports/executive/print"
            element={
              <div data-session-ready={sessionReady ? "true" : "false"}>
                <ExecutivePrintPage />
              </div>
            }
          />
          <Route
            path="/retirement/print"
            element={
              <div data-session-ready={sessionReady ? "true" : "false"}>
                <RetirementPrintPage />
              </div>
            }
          />
          <Route element={<AppShellLayout sessionReady={sessionReady} />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/monthly-close" element={<MonthlyClosePage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/portfolio/:id" element={<VehicleDetailPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/buckets" element={<BucketsPage />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/analysis/:id" element={<InstrumentDetailPage />} />
            <Route path="/stress-test" element={<StressTestPage />} />
            <Route path="/retirement" element={<RetirementPage />} />
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/watchlist/:id" element={<WatchlistDetailPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/help/:sectionId" element={<HelpPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
