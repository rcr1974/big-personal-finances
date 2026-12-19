import { useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";
import { dashboardKeys, useDashboardSnapshot } from "@/ui/api/dashboard.api";
import { TransactionDrawer } from "@/ui/components/domain/TransactionDrawer";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { AccountsSummaryCard } from "@/ui/features/dashboard/AccountsSummaryCard";
import { DistributionCard } from "@/ui/features/dashboard/DistributionCard";
import { GoalsPulseCard } from "@/ui/features/dashboard/GoalsPulseCard";
import { NetWorthChart } from "@/ui/features/dashboard/NetWorthChart";
import {
  getDashboardErrorMessage,
  getDeltaBadgeVariant,
  getSavingsTone,
} from "@/ui/features/dashboard/utils";

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [range, setRange] = useState<ChartRange>("1y");
  const [txDrawerOpen, setTxDrawerOpen] = useState(false);

  const dashboardQuery = useDashboardSnapshot(range);
  const snapshot = dashboardQuery.data;

  const isLoading = dashboardQuery.isLoading;
  const errorMessage = dashboardQuery.isError
    ? getDashboardErrorMessage(
        dashboardQuery.error,
        "No se pudo cargar el resumen patrimonial.",
      )
    : null;

  const referenceMonthLabel =
    snapshot !== undefined ? formatYearMonthLong(snapshot.asOfMonth) : null;

  const kpis = snapshot?.kpis;

  const netWorthBadge =
    kpis !== undefined &&
    (kpis.hasEstimatedValues || kpis.netWorthMoMDeltaRatio !== null) ? (
      <div className="flex items-center gap-1.5">
        {kpis.hasEstimatedValues && <Badge variant="neutral">Est.</Badge>}
        {kpis.netWorthMoMDeltaRatio !== null && (
          <PercentBadge
            variant={getDeltaBadgeVariant(kpis.netWorthMoMDeltaRatio)}
          >
            {formatRatioToPercent(kpis.netWorthMoMDeltaRatio, {
              showSign: true,
            })}
          </PercentBadge>
        )}
      </div>
    ) : undefined;

  const netWorthSubtitle =
    kpis !== undefined
      ? kpis.netWorthMoMDeltaCents !== null
        ? `${formatCentsToEur(kpis.netWorthMoMDeltaCents, { showSign: true })} vs. mes anterior`
        : "Sin mes anterior de referencia"
      : undefined;

  const liquidityBadge =
    kpis !== undefined && kpis.liquidityShareRatio !== null ? (
      <PercentBadge variant="neutral">
        {formatRatioToPercent(kpis.liquidityShareRatio)}
      </PercentBadge>
    ) : undefined;

  const liquiditySubtitle =
    kpis !== undefined
      ? kpis.liquidityShareRatio !== null
        ? `${formatRatioToPercent(kpis.liquidityShareRatio)} del patrimonio`
        : "Sin patrimonio positivo"
      : undefined;

  const portfolioBadge =
    kpis !== undefined && kpis.portfolioGainLossRatio !== null ? (
      <PercentBadge
        variant={getDeltaBadgeVariant(kpis.portfolioGainLossRatio)}
      >
        {formatRatioToPercent(kpis.portfolioGainLossRatio, { showSign: true })}
      </PercentBadge>
    ) : undefined;

  const portfolioSubtitle =
    kpis !== undefined
      ? `${formatCentsToEur(kpis.portfolioGainLossCents, { showSign: true })} acumulado`
      : undefined;

  const savingsBadge =
    kpis !== undefined && kpis.savingsRateRatio !== null ? (
      <PercentBadge variant={getDeltaBadgeVariant(kpis.savingsRateRatio)}>
        {formatRatioToPercent(kpis.savingsRateRatio)}
      </PercentBadge>
    ) : undefined;

  const savingsSubtitle =
    kpis !== undefined
      ? kpis.savingsReferenceMonth !== null
        ? `${formatYearMonthLong(kpis.savingsReferenceMonth)}${
            kpis.isSavingsMonthClosed ? "" : " (en curso)"
          }`
        : "Sin flujos registrados todavía"
      : undefined;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Resumen patrimonial
          </h1>
          <p className="text-[13px] text-ink-secondary">
            {referenceMonthLabel !== null
              ? `Foto consolidada a ${referenceMonthLabel}`
              : "Foto consolidada de tu liquidez, cartera y objetivos"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {referenceMonthLabel !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-medium text-ink-secondary shadow-card">
              <Calendar className="h-3.5 w-3.5 text-ink-muted" />
              {referenceMonthLabel}
            </span>
          )}

          {snapshot?.hasData === true && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setTxDrawerOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Añadir movimiento
            </Button>
          )}
        </div>
      </header>

      {errorMessage !== null && (
        <InlineBanner
          variant="error"
          title="Error al cargar el Dashboard"
          message={errorMessage}
          onRetry={() => {
            void dashboardQuery.refetch();
          }}
        />
      )}

      {!isLoading && errorMessage === null && snapshot?.hasData === false ? (
        <div className="rounded-card border border-border bg-surface shadow-card">
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="Empieza a construir tu foto patrimonial"
            description="Añade tu primera cuenta bancaria o carga datos de ejemplo desde Ajustes para explorar el Dashboard completo."
            action={{
              label: "+ Añadir primera cuenta",
              onClick: () => {
                void navigate("/accounts");
              },
            }}
            className="border-0 pb-4 shadow-none"
          />
          <div className="flex justify-center pb-10">
            <Button variant="secondary" asChild>
              <Link to="/settings">Ir a Ajustes para cargar datos demo</Link>
            </Button>
          </div>
        </div>
      ) : (
        errorMessage === null && (
          <>
            {snapshot !== undefined && snapshot.pendingCloseMonth !== null && (
              <InlineBanner
                variant="warning"
                title={`Cierre mensual pendiente (${formatYearMonthLong(snapshot.pendingCloseMonth)})`}
                message="Todavía hay cuentas o valoraciones sin cerrar en el mes anterior. Completa el ritual para fijar tu foto histórica."
                action={
                  <Button size="sm" asChild>
                    <Link to="/monthly-close">Ir a Cierre Mensual</Link>
                  </Button>
                }
              />
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Patrimonio neto"
                value={
                  kpis !== undefined
                    ? formatCentsToEur(kpis.netWorthCents)
                    : ""
                }
                badge={netWorthBadge}
                subtitle={netWorthSubtitle}
                isLoading={isLoading}
              />
              <KpiCard
                title="Liquidez"
                value={
                  kpis !== undefined
                    ? formatCentsToEur(kpis.liquidityCents)
                    : ""
                }
                badge={liquidityBadge}
                subtitle={liquiditySubtitle}
                isLoading={isLoading}
              />
              <KpiCard
                title="Cartera"
                value={
                  kpis !== undefined
                    ? formatCentsToEur(kpis.portfolioCents)
                    : ""
                }
                badge={portfolioBadge}
                subtitle={portfolioSubtitle}
                isLoading={isLoading}
              />
              <KpiCard
                title="Ahorro del mes"
                value={
                  kpis !== undefined
                    ? formatCentsToEur(kpis.monthlySavingsCents, {
                        showSign: true,
                      })
                    : ""
                }
                tone={
                  kpis !== undefined
                    ? getSavingsTone(kpis.monthlySavingsCents)
                    : "default"
                }
                badge={savingsBadge}
                subtitle={savingsSubtitle}
                isLoading={isLoading}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <NetWorthChart
                  points={snapshot?.netWorthHistory ?? []}
                  range={range}
                  onRangeChange={setRange}
                  isLoading={isLoading}
                />
              </div>
              <div className="xl:col-span-1">
                <DistributionCard
                  distribution={snapshot?.distribution}
                  isLoading={isLoading}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <GoalsPulseCard
                goalsPulse={snapshot?.goalsPulse}
                isLoading={isLoading}
              />
              <AccountsSummaryCard
                accounts={snapshot?.accountsSummary ?? []}
                isLoading={isLoading}
              />
            </div>
          </>
        )
      )}

      <TransactionDrawer
        open={txDrawerOpen}
        onOpenChange={setTxDrawerOpen}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
        }}
      />
    </section>
  );
}
