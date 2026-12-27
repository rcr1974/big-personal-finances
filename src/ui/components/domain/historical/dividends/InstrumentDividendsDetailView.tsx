import { Coins, Info, RefreshCw } from "lucide-react";
import type { GetInstrumentDividendsResponseDto } from "@/shared/contracts/dividends.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { EnrichmentTickerPrompt } from "@/ui/components/domain/historical/EnrichmentTickerPrompt";
import { DividendsAnnualChart } from "@/ui/components/domain/historical/dividends/DividendsAnnualChart";
import { DividendsAnnualTable } from "@/ui/components/domain/historical/dividends/DividendsAnnualTable";
import { SplitsHistoryCard } from "@/ui/components/domain/historical/dividends/SplitsHistoryCard";
import { formatDividendCurrencyAmount } from "@/ui/components/domain/historical/dividends/dividends-formatters";
import { formatUpdatedAtDateEs } from "@/ui/components/domain/historical/xray/xray-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface InstrumentDividendsDetailViewProps {
  readonly data: GetInstrumentDividendsResponseDto | undefined;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly isRefreshing: boolean;
  readonly refreshError: string | null;
  readonly isin?: string | null | undefined;
  readonly onRetry: () => void;
  readonly onRefresh: (yahooTicker: string) => void;
}

function DividendsLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando historial de dividendos y splits"
      className="space-y-6"
    >
      <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-52" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
        <KpiCard title="" value="" isLoading />
      </div>
      <Skeleton className="h-80 rounded-card" />
    </div>
  );
}

function DividendsNoSnapshotState({
  instrumentName,
  yahooTicker,
  isin,
  isRefreshing,
  refreshError,
  onRefresh,
}: {
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly isin?: string | null | undefined;
  readonly isRefreshing: boolean;
  readonly refreshError: string | null;
  readonly onRefresh: (ticker: string) => void;
}) {
  return (
    <div className="space-y-4">
      {refreshError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudieron consultar los dividendos en Yahoo Finance"
          message={refreshError}
        />
      )}
      <EmptyState
        icon={<Coins className="h-5 w-5" />}
        title="Todavía no hay historial de dividendos guardado"
        description={
          yahooTicker !== null
            ? `Consulta bajo demanda en Yahoo Finance (${yahooTicker}) los pagos históricos de dividendos y splits por participación.`
            : "Asocia un ticker de Yahoo Finance a este instrumento para consultar su historial de dividendos y splits bajo demanda."
        }
        {...(yahooTicker !== null
          ? {
              action: {
                label: isRefreshing
                  ? "Consultando Yahoo..."
                  : "Consultar dividendos en Yahoo",
                onClick: () => onRefresh(yahooTicker),
              },
            }
          : {})}
      />
      {yahooTicker === null && (
        <div className="rounded-card border border-border bg-surface p-6 shadow-card">
          <EnrichmentTickerPrompt
            instrumentName={instrumentName}
            isin={isin}
            submitLabel={
              isRefreshing
                ? "Consultando Yahoo..."
                : "Guardar y consultar dividendos"
            }
            isSubmitting={isRefreshing}
            onSubmitTicker={onRefresh}
          />
        </div>
      )}
    </div>
  );
}

function resolveSignedTone(
  value: number | null,
): "default" | "positive" | "negative" {
  if (value === null || value === 0) {
    return "default";
  }
  return value > 0 ? "positive" : "negative";
}

function resolveSignedBadgeVariant(
  value: number | null | undefined,
): "neutral" | "positive" | "negative" {
  if (value === null || value === undefined || value === 0) {
    return "neutral";
  }
  return value > 0 ? "positive" : "negative";
}

function resolveCurrencyBadgeVariant(
  currency: string | null,
  isNonEurCurrency: boolean,
): "neutral" | "warning" | "positive" {
  if (currency === null) {
    return "neutral";
  }
  return isNonEurCurrency ? "warning" : "positive";
}

function DividendsToolbar({
  currency,
  isNonEurCurrency,
  fetchedAt,
  yahooTicker,
  isRefreshing,
  onRefresh,
}: {
  readonly currency: string | null;
  readonly isNonEurCurrency: boolean;
  readonly fetchedAt: string | null;
  readonly yahooTicker: string | null;
  readonly isRefreshing: boolean;
  readonly onRefresh: (ticker: string) => void;
}) {
  const updatedLabel = formatUpdatedAtDateEs(fetchedAt);
  const currencyVariant = resolveCurrencyBadgeVariant(
    currency,
    isNonEurCurrency,
  );

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
      <Badge variant={currencyVariant}>Divisa: {currency ?? "N/D"}</Badge>
      {updatedLabel !== null && (
        <span className="text-xs text-ink-secondary tabular-nums">
          Actualizado el {updatedLabel}
        </span>
      )}
      {yahooTicker !== null && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isRefreshing}
          onClick={() => onRefresh(yahooTicker)}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          {isRefreshing ? "Consultando..." : "Consultar dividendos en Yahoo"}
        </Button>
      )}
    </div>
  );
}

function DividendsKpiRow({
  data,
}: {
  readonly data: GetInstrumentDividendsResponseDto;
}) {
  const { summary, currency } = data;
  const lastFull = summary.lastFullYear;
  const cagrTone = resolveSignedTone(summary.cagr5yBps);
  const yoyVariant = resolveSignedBadgeVariant(lastFull?.yoyChangeBps);

  const splitsText = `${summary.splitsCount} ${summary.splitsCount === 1 ? "split registrado" : "splits registrados"}`;
  const splitsSubtitle =
    summary.firstEventYear !== null
      ? `${splitsText} desde ${summary.firstEventYear}`
      : splitsText;

  const cagrSubtitle =
    summary.cagrFromYear !== null && summary.cagrToYear !== null
      ? `Período ${summary.cagrFromYear}–${summary.cagrToYear} (años completos)`
      : "Requiere al menos 2 años completos";

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <KpiCard
        title={
          lastFull !== null
            ? `Dividendo último año completo (${lastFull.year})`
            : "Dividendo último año completo"
        }
        value={
          lastFull !== null
            ? formatDividendCurrencyAmount(lastFull.totalAmountText, currency)
            : "N/D"
        }
        badge={
          lastFull !== null && lastFull.yoyChangeBps !== null ? (
            <PercentBadge variant={yoyVariant}>
              {formatBpsToPercent(lastFull.yoyChangeBps, { showSign: true })}{" "}
              YoY
            </PercentBadge>
          ) : undefined
        }
        subtitle={
          lastFull !== null
            ? `${lastFull.paymentsCount} ${lastFull.paymentsCount === 1 ? "pago registrado" : "pagos registrados"}`
            : "Sin año completo registrado"
        }
      />

      <KpiCard
        title="Crecimiento anual compuesto (5A)"
        value={formatBpsToPercent(summary.cagr5yBps, { showSign: true })}
        tone={cagrTone}
        subtitle={cagrSubtitle}
      />

      <KpiCard
        title="Pagos y splits históricos"
        value={`${summary.totalPaymentsCount} ${summary.totalPaymentsCount === 1 ? "pago" : "pagos"}`}
        subtitle={splitsSubtitle}
      />
    </div>
  );
}

export function InstrumentDividendsDetailView({
  data,
  isLoading,
  error,
  isRefreshing,
  refreshError,
  isin,
  onRetry,
  onRefresh,
}: InstrumentDividendsDetailViewProps) {
  if (isLoading) {
    return <DividendsLoadingSkeleton />;
  }

  if (error !== null && data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar el historial de dividendos y splits"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (data === undefined) {
    return null;
  }

  if (!data.hasSnapshot) {
    return (
      <DividendsNoSnapshotState
        instrumentName={data.instrumentName}
        yahooTicker={data.yahooTicker}
        isin={isin}
        isRefreshing={isRefreshing}
        refreshError={refreshError}
        onRefresh={onRefresh}
      />
    );
  }

  const hasEvents = data.annualRows.length > 0 || data.splits.length > 0;
  const nonEurNote =
    data.isNonEurCurrency && data.currency !== null
      ? ` Los importes se muestran en su divisa nativa (${data.currency}) sin conversión a EUR.`
      : "";

  return (
    <div className="space-y-6">
      <DividendsToolbar
        currency={data.currency}
        isNonEurCurrency={data.isNonEurCurrency}
        fetchedAt={data.fetchedAt}
        yahooTicker={data.yahooTicker}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
      />

      {refreshError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar el historial desde Yahoo Finance"
          message={refreshError}
        />
      )}

      <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle/60 px-4 py-2.5 text-[13px] text-ink-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
        <p>
          Importes brutos por participación reportados por Yahoo Finance con fin
          estrictamente analítico (sin retenciones ni cálculo de IRPF).
          {nonEurNote}
        </p>
      </div>

      {!hasEvents ? (
        <section className="rounded-card border border-border bg-surface p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-card bg-surface-subtle text-ink-muted">
            <Coins className="h-5 w-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-ink-primary">
            Sin pagos de dividendos ni splits registrados
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-ink-secondary">
            Yahoo Finance no reporta distribuciones ni splits para este
            instrumento en el período consultado. Es el comportamiento esperado
            en fondos o ETFs de acumulación (Acc).
          </p>
        </section>
      ) : (
        <>
          <DividendsKpiRow data={data} />

          <DividendsAnnualChart
            annualRows={data.annualRows}
            currency={data.currency}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <DividendsAnnualTable
                annualRows={data.annualRows}
                currency={data.currency}
              />
            </div>
            <div className="lg:col-span-4">
              <SplitsHistoryCard splits={data.splits} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
