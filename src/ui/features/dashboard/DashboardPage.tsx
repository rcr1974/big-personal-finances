import { useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { dashboardKeys, useDashboardSnapshot } from "@/ui/api/dashboard.api";
import { TransactionDrawer } from "@/ui/components/domain/TransactionDrawer";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Button } from "@/ui/components/ui/button";
import { AccountsSummaryCard } from "@/ui/features/dashboard/AccountsSummaryCard";
import { DashboardKpiGrid } from "@/ui/features/dashboard/DashboardKpiGrid";
import { DistributionCard } from "@/ui/features/dashboard/DistributionCard";
import { GoalsPulseCard } from "@/ui/features/dashboard/GoalsPulseCard";
import { NetWorthChart } from "@/ui/features/dashboard/NetWorthChart";
import { getDashboardErrorMessage } from "@/ui/features/dashboard/utils";

function DashboardEmptyCard({ onGoToAccounts }: { onGoToAccounts: () => void }) {
  return (
    <div className="rounded-card border border-border bg-surface shadow-card">
      <EmptyState
        icon={<Wallet className="h-5 w-5" />}
        title="Empieza a construir tu foto patrimonial"
        description="Añade tu primera cuenta bancaria o carga datos de ejemplo desde Ajustes para explorar el Dashboard completo."
        action={{
          label: "+ Añadir primera cuenta",
          onClick: onGoToAccounts,
        }}
        className="border-0 pb-4 shadow-none"
      />
      <div className="flex justify-center pb-10">
        <Button variant="secondary" asChild>
          <Link to="/settings">Ir a Ajustes para cargar datos demo</Link>
        </Button>
      </div>
    </div>
  );
}

function DashboardSnapshotContent({
  snapshot,
  catalogOptions,
  range,
  isLoading,
  onRangeChange,
}: {
  snapshot: GetDashboardSnapshotResponseDto | undefined;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
  range: ChartRange;
  isLoading: boolean;
  onRangeChange: (nextRange: ChartRange) => void;
}) {
  return (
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

      <DashboardKpiGrid kpis={snapshot?.kpis} isLoading={isLoading} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <NetWorthChart
            points={snapshot?.netWorthHistory ?? []}
            range={range}
            onRangeChange={onRangeChange}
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
          catalogOptions={catalogOptions}
          isLoading={isLoading}
        />
      </div>
    </>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [range, setRange] = useState<ChartRange>("1y");
  const [txDrawerOpen, setTxDrawerOpen] = useState(false);

  const dashboardQuery = useDashboardSnapshot(range);
  const catalogQuery = useCatalogOptions();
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
  const isEmptyState =
    !isLoading && errorMessage === null && snapshot?.hasData === false;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Resumen patrimonial
            </h1>
            <SectionHelpLink sectionId="dashboard" />
          </div>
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
              onClick={() => setTxDrawerOpen(true)}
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

      {isEmptyState ? (
        <DashboardEmptyCard
          onGoToAccounts={() => {
            void navigate("/accounts");
          }}
        />
      ) : (
        errorMessage === null && (
          <DashboardSnapshotContent
            snapshot={snapshot}
            catalogOptions={catalogQuery.data}
            range={range}
            isLoading={isLoading}
            onRangeChange={setRange}
          />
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
