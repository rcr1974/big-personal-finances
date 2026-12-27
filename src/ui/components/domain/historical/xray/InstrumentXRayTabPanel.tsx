import { toast } from "sonner";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import {
  useInstrumentXRay,
  useRefreshInstrumentXRay,
} from "@/ui/api/enrichment.api";
import { InstrumentXRayDetailView } from "@/ui/components/domain/historical/xray/InstrumentXRayDetailView";

export interface InstrumentXRayTabPanelProps {
  readonly scope: MarketDataScope;
  readonly instrumentId: string | undefined;
  readonly isin?: string | null | undefined;
}

export function InstrumentXRayTabPanel({
  scope,
  instrumentId,
  isin,
}: InstrumentXRayTabPanelProps) {
  const xrayQuery = useInstrumentXRay(scope, instrumentId);
  const refreshMutation = useRefreshInstrumentXRay();

  const loadError = xrayQuery.isError
    ? xrayQuery.error instanceof Error
      ? xrayQuery.error.message
      : "No se pudo cargar la radiografía X-Ray."
    : null;

  const refreshError = refreshMutation.isError
    ? refreshMutation.error instanceof Error
      ? refreshMutation.error.message
      : "No se pudo consultar Yahoo Finance."
    : null;

  function handleRefresh(yahooTicker: string) {
    if (instrumentId === undefined || instrumentId.length === 0) {
      return;
    }

    refreshMutation.mutate(
      {
        scope,
        instrumentId,
        yahooTicker,
        saveYahooTicker: true,
      },
      {
        onSuccess: (updated) => {
          if (updated.snapshot?.coverageStatus === "unavailable") {
            toast.info(
              "Consulta completada: Yahoo Finance no publica desglose X-Ray para este instrumento.",
            );
            return;
          }
          toast.success("Radiografía X-Ray actualizada desde Yahoo Finance.");
        },
      },
    );
  }

  return (
    <InstrumentXRayDetailView
      data={xrayQuery.data}
      isLoading={xrayQuery.isLoading && xrayQuery.data === undefined}
      error={loadError}
      isRefreshing={refreshMutation.isPending}
      refreshError={refreshError}
      isin={isin}
      onRetry={() => {
        void xrayQuery.refetch();
      }}
      onRefresh={handleRefresh}
    />
  );
}
