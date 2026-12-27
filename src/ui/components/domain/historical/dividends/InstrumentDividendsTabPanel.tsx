import { toast } from "sonner";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import {
  useInstrumentDividends,
  useRefreshInstrumentDividends,
} from "@/ui/api/enrichment.api";
import { InstrumentDividendsDetailView } from "@/ui/components/domain/historical/dividends/InstrumentDividendsDetailView";

export interface InstrumentDividendsTabPanelProps {
  readonly scope: MarketDataScope;
  readonly instrumentId: string | undefined;
  readonly isin?: string | null | undefined;
}

export function InstrumentDividendsTabPanel({
  scope,
  instrumentId,
  isin,
}: InstrumentDividendsTabPanelProps) {
  const dividendsQuery = useInstrumentDividends(scope, instrumentId);
  const refreshMutation = useRefreshInstrumentDividends();

  const loadError = dividendsQuery.isError
    ? dividendsQuery.error instanceof Error
      ? dividendsQuery.error.message
      : "No se pudo cargar el historial de dividendos y splits."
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
          const payments = updated.summary.totalPaymentsCount;
          const splits = updated.summary.splitsCount;
          if (payments === 0 && splits === 0) {
            toast.info(
              "Consulta completada: sin dividendos ni splits reportados en Yahoo Finance.",
            );
            return;
          }
          toast.success(
            "Historial de dividendos y splits actualizado desde Yahoo Finance.",
          );
        },
      },
    );
  }

  return (
    <InstrumentDividendsDetailView
      data={dividendsQuery.data}
      isLoading={dividendsQuery.isLoading && dividendsQuery.data === undefined}
      error={loadError}
      isRefreshing={refreshMutation.isPending}
      refreshError={refreshError}
      isin={isin}
      onRetry={() => {
        void dividendsQuery.refetch();
      }}
      onRefresh={handleRefresh}
    />
  );
}
