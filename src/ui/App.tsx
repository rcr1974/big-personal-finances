import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { bootstrapSession } from "@/ui/api/http-client";
import { EmptyState } from "@/ui/components/EmptyState";
import { Toaster } from "@/ui/components/ui/sonner";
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
              <Route
                path="/monthly-close"
                element={<PendingRoutePlaceholder title="Cierre Mensual" />}
              />
              <Route
                path="/accounts"
                element={<PendingRoutePlaceholder title="Cuentas y Flujo" />}
              />
              <Route
                path="/portfolio"
                element={<PendingRoutePlaceholder title="Cartera" />}
              />
              <Route
                path="/portfolio/:id"
                element={<PendingRoutePlaceholder title="Detalle del vehículo" />}
              />
              <Route
                path="/transactions"
                element={<PendingRoutePlaceholder title="Transacciones" />}
              />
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
