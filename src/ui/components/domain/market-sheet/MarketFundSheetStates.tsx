import { CloudDownload, Globe, RefreshCw } from "lucide-react";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { Skeleton } from "@/ui/components/ui/skeleton";

export function MarketFundSheetSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando ficha de mercado"
      className="space-y-6"
    >
      <div className="rounded-card border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-4 w-44" />
          </div>
          <Skeleton className="h-9 w-52" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
      </div>

      <Skeleton className="h-64 rounded-card" />
    </div>
  );
}

export interface MarketFundSheetNoTickerStateProps {
  readonly onEditTicker?: (() => void) | undefined;
}

export function MarketFundSheetNoTickerState({
  onEditTicker,
}: MarketFundSheetNoTickerStateProps) {
  return (
    <EmptyState
      icon={<Globe className="h-5 w-5" />}
      title="Sin ticker de Yahoo Finance vinculado"
      description="Añade el ticker de Yahoo Finance del fondo o ETF para consultar su perfil, ratings Morningstar, histórico mensual de mercado, rentabilidad y riesgo frente a su categoría."
      {...(onEditTicker !== undefined
        ? {
            action: {
              label: "Añadir ticker Yahoo",
              onClick: onEditTicker,
            },
          }
        : {})}
    />
  );
}

export interface MarketFundSheetUnsyncedStateProps {
  readonly yahooTicker: string;
  readonly isSyncing: boolean;
  readonly syncError: string | null;
  readonly onSync: () => void;
}

export function MarketFundSheetUnsyncedState({
  yahooTicker,
  isSyncing,
  syncError,
  onSync,
}: MarketFundSheetUnsyncedStateProps) {
  if (isSyncing) {
    return (
      <div className="space-y-4">
        <InlineBanner
          variant="info"
          title={`Sincronizando ${yahooTicker} desde Yahoo Finance…`}
          message="Estamos descargando el perfil del fondo, ratings, rentabilidad, riesgo y serie mensual histórica en segundo plano."
        />
        <MarketFundSheetSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {syncError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo sincronizar la ficha desde Yahoo Finance"
          message={syncError}
          onRetry={onSync}
        />
      )}

      <EmptyState
        icon={<CloudDownload className="h-5 w-5" />}
        title="Todavía no hay ficha de mercado sincronizada"
        description={`Pulsa para descargar la ficha completa de ${yahooTicker} desde Yahoo Finance. La sincronización conserva intactos tus datos manuales y CSV.`}
        action={{
          label: "Sincronizar desde Yahoo Finance",
          onClick: onSync,
        }}
      />

      <p className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
        <RefreshCw className="h-3.5 w-3.5" />
        Los datos de mercado son independientes de tu posición patrimonial.
      </p>
    </div>
  );
}
