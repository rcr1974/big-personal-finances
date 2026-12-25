import { CheckCircle2, Lock } from "lucide-react";
import { useRef, useState } from "react";
import type { PreviewMonthlyCloseResponseDto } from "@/shared/contracts/monthly-close.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

export interface Step4ReviewAndCloseProps {
  yearMonth: string;
  isMonthClosed: boolean;
  preview: PreviewMonthlyCloseResponseDto | null;
  isLoading: boolean;
  previewError: string | null;
  executeError: string | null;
  isExecuting: boolean;
  onRetryPreview: () => void;
  onConfirmClose: () => Promise<void> | void;
}

function getRatioBadgeVariant(
  ratio: number | null,
): "positive" | "negative" | "neutral" {
  if (ratio === null || ratio === 0) {
    return "neutral";
  }
  return ratio > 0 ? "positive" : "negative";
}

function getDeltaTone(deltaCents: number | null | undefined): KpiCardTone {
  if (deltaCents === null || deltaCents === undefined || deltaCents === 0) {
    return "default";
  }
  return deltaCents > 0 ? "positive" : "negative";
}

function Step4SummaryKpis({
  preview,
  isLoading,
}: {
  preview: PreviewMonthlyCloseResponseDto | null;
  isLoading: boolean;
}) {
  const netWorthDeltaBadgeVariant = getRatioBadgeVariant(
    preview?.netWorthDeltaRatio ?? null,
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <KpiCard
        title="Liquidez"
        value={
          preview !== null ? formatCentsToEur(preview.after.liquidityCents) : "—"
        }
        subtitle={
          preview !== null
            ? `Antes: ${formatCentsToEur(preview.before.liquidityCents)}`
            : undefined
        }
        isLoading={isLoading}
      />

      <KpiCard
        title="Cartera"
        value={
          preview !== null ? formatCentsToEur(preview.after.portfolioCents) : "—"
        }
        subtitle={
          preview !== null
            ? `Antes: ${formatCentsToEur(preview.before.portfolioCents)}`
            : undefined
        }
        isLoading={isLoading}
      />

      <KpiCard
        title="Patrimonio Neto"
        value={
          preview !== null ? formatCentsToEur(preview.after.netWorthCents) : "—"
        }
        subtitle={
          preview !== null
            ? `Antes: ${formatCentsToEur(preview.before.netWorthCents)} · Variación: ${formatCentsToEur(preview.netWorthDeltaCents, { showSign: true })}`
            : undefined
        }
        badge={
          preview !== null ? (
            <PercentBadge variant={netWorthDeltaBadgeVariant}>
              {preview.netWorthDeltaRatio !== null
                ? formatRatioToPercent(preview.netWorthDeltaRatio, {
                    showSign: true,
                  })
                : "—"}
            </PercentBadge>
          ) : undefined
        }
        tone={getDeltaTone(preview?.netWorthDeltaCents)}
        isLoading={isLoading}
      />
    </div>
  );
}

function Step4MonthlySavingsCard({
  monthLabel,
  preview,
  isLoading,
}: {
  monthLabel: string;
  preview: PreviewMonthlyCloseResponseDto | null;
  isLoading: boolean;
}) {
  const savingsRateBadgeVariant = getRatioBadgeVariant(
    preview?.savingsRateRatio ?? null,
  );

  return (
    <section className="rounded-card border border-border bg-surface p-5 shadow-card">
      {isLoading ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-7 w-44" />
          </div>
          <Skeleton className="h-6 w-24" />
        </div>
      ) : preview !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-ink-secondary">
              Ahorro neto de {monthLabel}
            </p>
            <p
              className={cn(
                "font-display text-2xl font-bold tracking-tight tabular-nums",
                preview.monthlySavingsCents > 0
                  ? "text-positive-text"
                  : preview.monthlySavingsCents < 0
                    ? "text-negative"
                    : "text-ink-primary",
              )}
            >
              {formatCentsToEur(preview.monthlySavingsCents, { showSign: true })}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs text-ink-secondary">Tasa de ahorro:</span>
            <PercentBadge variant={savingsRateBadgeVariant}>
              {preview.savingsRateRatio !== null
                ? formatRatioToPercent(preview.savingsRateRatio)
                : "—"}
            </PercentBadge>
          </div>
        </div>
      ) : (
        <p className="text-sm text-ink-muted">
          Sin simulación disponible. Reintenta la previsualización para revisar
          los totales del mes.
        </p>
      )}
    </section>
  );
}

function Step4AnomaliesSection({
  anomalies,
}: {
  anomalies: PreviewMonthlyCloseResponseDto["anomalies"];
}) {
  return (
    <section aria-label="Alertas del detector de erratas" className="space-y-3">
      {anomalies.length > 0 ? (
        <>
          <div className="space-y-0.5">
            <h2 className="font-display text-[15px] font-semibold text-ink-primary">
              Alertas de revisión ({anomalies.length})
            </h2>
            <p className="text-xs text-ink-secondary">
              Revisa estas variaciones inusuales antes de confirmar. Estos
              avisos son informativos y no bloquean el cierre del mes.
            </p>
          </div>
          <div className="space-y-2.5">
            {anomalies.map((anomaly) => (
              <InlineBanner
                key={`${anomaly.code}-${anomaly.entityId}`}
                variant="warning"
                title={`Revisión: ${anomaly.entityName} (${formatRatioToPercent(anomaly.deviationRatio, { showSign: true })})`}
                message={`${anomaly.message} Base esperada: ${formatCentsToEur(anomaly.baselineCents)} → Propuesto: ${formatCentsToEur(anomaly.proposedCents)}.`}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2.5 rounded-card border border-positive/25 bg-positive-soft px-4 py-3 text-[13px] text-positive-ink">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
          <span>
            Sin variaciones inusuales detectadas respecto al mes anterior.
          </span>
        </div>
      )}
    </section>
  );
}

export function Step4ReviewAndClose({
  yearMonth,
  isMonthClosed,
  preview,
  isLoading,
  previewError,
  executeError,
  isExecuting,
  onRetryPreview,
  onConfirmClose,
}: Step4ReviewAndCloseProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const submittingGuardRef = useRef(false);

  const monthLabel = formatYearMonthLong(yearMonth);
  const isBusy = isExecuting || submittingGuardRef.current;

  async function handleConfirm() {
    if (submittingGuardRef.current || isExecuting) {
      return;
    }
    submittingGuardRef.current = true;
    try {
      await onConfirmClose();
    } finally {
      submittingGuardRef.current = false;
      setConfirmOpen(false);
    }
  }

  const anomaliesCount = preview?.anomalies.length ?? 0;

  return (
    <div className="space-y-6">
      {previewError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo calcular la previsualización del cierre"
          message={previewError}
          onRetry={onRetryPreview}
        />
      )}

      {executeError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo confirmar el cierre mensual"
          message={executeError}
        />
      )}

      <Step4SummaryKpis preview={preview} isLoading={isLoading} />

      <Step4MonthlySavingsCard
        monthLabel={monthLabel}
        preview={preview}
        isLoading={isLoading}
      />

      {!isLoading && preview !== null && (
        <Step4AnomaliesSection anomalies={preview.anomalies} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink-primary">
            {isMonthClosed
              ? `Actualizar cierre de ${monthLabel}`
              : `Cerrar definitivamente ${monthLabel}`}
          </p>
          <p className="text-xs text-ink-secondary">
            Se guardarán los flujos de cuentas como cerrados y las valoraciones
            de cartera de forma atómica.
          </p>
        </div>

        <Button
          type="button"
          disabled={isLoading || preview === null || isBusy}
          onClick={() => {
            if (!isBusy) {
              setConfirmOpen(true);
            }
          }}
          className="bg-brand text-white hover:bg-brand-hover"
        >
          <Lock className="h-4 w-4" />
          {isExecuting ? "Cerrando mes..." : "Confirmar y cerrar mes"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(nextOpen) => {
          if (!isBusy) {
            setConfirmOpen(nextOpen);
          }
        }}
        title={`¿Confirmar el cierre de ${monthLabel}?`}
        description={
          anomaliesCount > 0
            ? `Hay ${anomaliesCount} ${anomaliesCount === 1 ? "aviso de variación inusual" : "avisos de variación inusual"} pendiente de verificación. Si ya los has revisado, el cierre guardará de forma atómica los flujos de cuentas y las valoraciones de cartera.`
            : `Se marcarán como cerradas todas las cuentas visibles de ${monthLabel} y se registrarán las valoraciones definitivas de tu cartera.`
        }
        confirmLabel="Sí, cerrar mes"
        isLoading={isExecuting}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
