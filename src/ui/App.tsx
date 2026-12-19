import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { bootstrapSession } from "@/ui/api/http-client";
import { EmptyState } from "@/ui/components/EmptyState";
import { Toaster } from "@/ui/components/ui/sonner";
import { AccountsPage } from "@/ui/features/accounts/AccountsPage";
import { MonthlyClosePage } from "@/ui/features/monthly-close/MonthlyClosePage";
import { PortfolioPage } from "@/ui/features/portfolio/PortfolioPage";
import { VehicleDetailPage } from "@/ui/features/portfolio/VehicleDetailPage";
import { TransactionsPage } from "@/ui/features/transactions/TransactionsPage";
import { AppShell } from "@/ui/layout/AppShell";

function PendingRoutePlaceholder({ title }: { title: string }) {
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
          {title}
        </h1>
      </header>
      <EmptyState
        icon={<Layers className="h-5 w-5" />}
        title="Módulo pendiente de implementación"
        description="Esta sección se construirá en las próximas especificaciones del MVP."
      />
    </section>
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
        <AppShell>
          <div data-session-ready={sessionReady ? "true" : "false"}>
            <Routes>
              <Route
                path="/"
                element={<PendingRoutePlaceholder title="Resumen patrimonial" />}
              />
              <Route path="/monthly-close" element={<MonthlyClosePage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/portfolio" element={<PortfolioPage />} />
              <Route path="/portfolio/:id" element={<VehicleDetailPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route
                path="/goals"
                element={<PendingRoutePlaceholder title="Objetivos" />}
              />
              <Route
                path="/settings"
                element={<PendingRoutePlaceholder title="Ajustes y Datos" />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </AppShell>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
