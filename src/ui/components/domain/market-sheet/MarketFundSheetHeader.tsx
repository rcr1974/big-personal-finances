import { AlertTriangle, RefreshCw, Star } from "lucide-react";
import type { MarketFundSheetDto } from "@/shared/contracts/market-fund-sheet.contract";
import { formatFetchedAtEs } from "@/ui/components/domain/market-sheet/market-sheet-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface MarketFundSheetHeaderProps {
  readonly sheet: MarketFundSheetDto;
  readonly fallbackName?: string | null | undefined;
  readonly isSyncing: boolean;
  readonly syncError: string | null;
  readonly isArchived?: boolean | undefined;
  readonly onRefresh: () => void;
}

const STAR_POSITIONS = [1, 2, 3, 4, 5] as const;

function SyncStatusBadge({
  isSyncing,
  hasError,
  syncStatus,
}: {
  readonly isSyncing: boolean;
  readonly hasError: boolean;
  readonly syncStatus: MarketFundSheetDto["syncStatus"];
}) {
  if (isSyncing) {
    return (
      <Badge variant="brand" className="gap-1.5">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Sincronizando…
      </Badge>
    );
  }
  if (hasError) {
    return <Badge variant="negative">Error de sincronización</Badge>;
  }
  if (syncStatus === "syncing") {
    return <Badge variant="warning">Sincronización interrumpida</Badge>;
  }
  if (syncStatus === "ready") {
    return <Badge variant="positive">Actualizado</Badge>;
  }
  return <Badge variant="neutral">Sin sincronizar</Badge>;
}

function MorningstarRatingLine({ sheet }: { readonly sheet: MarketFundSheetDto }) {
  const rating = sheet.morningstarOverallRating;
  if (rating === null) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
      <div
        className="inline-flex items-center gap-0.5"
        aria-label={`Valoración Morningstar: ${rating} de 5 estrellas`}
      >
        {STAR_POSITIONS.map((pos) => (
          <Star
            key={pos}
            className={cn(
              "h-3.5 w-3.5",
              pos <= rating ? "fill-warning text-warning" : "text-border-strong",
            )}
          />
        ))}
      </div>
      <span className="font-medium text-ink-primary">Morningstar</span>
      {sheet.morningstarReturnRating !== null && (
        <span className="tabular-nums text-ink-muted">
          Rentab. {sheet.morningstarReturnRating}/5
        </span>
      )}
      {sheet.morningstarRiskRating !== null && (
        <span className="tabular-nums text-ink-muted">
          Riesgo {sheet.morningstarRiskRating}/5
        </span>
      )}
    </div>
  );
}

export function MarketFundSheetHeader({
  sheet,
  fallbackName,
  isSyncing,
  syncError,
  isArchived = false,
  onRefresh,
}: MarketFundSheetHeaderProps) {
  const displayName = sheet.shortName ?? fallbackName ?? sheet.yahooTicker;
  const currencyCode = sheet.currency?.trim().toUpperCase() ?? null;
  const isNonEur = currencyCode !== null && currencyCode !== "EUR";
  const fetchedLabel = formatFetchedAtEs(sheet.fetchedAt);
  const hasError = !isSyncing && (syncError !== null || sheet.syncStatus === "error");

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
              {displayName}
            </h2>
            <Badge variant="brand" className="tabular-nums">
              {sheet.yahooTicker}
            </Badge>
            {sheet.exchangeName !== null && <Badge variant="neutral">{sheet.exchangeName}</Badge>}
            {currencyCode !== null && (
              <Badge variant={isNonEur ? "warning" : "neutral"}>{currencyCode}</Badge>
            )}
            {isNonEur && (
              <Badge variant="warning" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                Divisa no EUR
              </Badge>
            )}
            {isArchived && <Badge variant="neutral">Archivado</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SyncStatusBadge
              isSyncing={isSyncing}
              hasError={hasError}
              syncStatus={sheet.syncStatus}
            />
            {fetchedLabel !== null && (
              <span className="text-xs text-ink-muted tabular-nums">
                Última sincronización: {fetchedLabel}
              </span>
            )}
            <MorningstarRatingLine sheet={sheet} />
          </div>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <Button type="button" variant="secondary" size="sm" disabled={isSyncing} onClick={onRefresh}>
            <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
            {isSyncing ? "Sincronizando…" : "Actualizar desde Yahoo Finance"}
          </Button>
          <p className="text-[11px] text-ink-muted">
            Reemplaza los datos de Yahoo Finance y conserva tus datos manuales y CSV.
          </p>
        </div>
      </div>
    </section>
  );
}
