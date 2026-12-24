import { Layers } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type {
  BulkAssignBucketsInput,
  UpdateBucketTargetsInput,
} from "@/shared/contracts/buckets.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatKidHundredths,
} from "@/shared/formatters";
import {
  useBucketsOverview,
  useBulkAssignBuckets,
  useUpdateBucketTargets,
} from "@/ui/api/buckets.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  BUCKET_ORDER_NUMBER,
  getBucketsErrorMessage,
} from "@/ui/features/buckets/bucket-styles";
import { BucketsAnnualPerformanceTable } from "@/ui/features/buckets/BucketsAnnualPerformanceTable";
import { BucketsComparisonChart } from "@/ui/features/buckets/BucketsComparisonChart";
import { BucketsStatusTable } from "@/ui/features/buckets/BucketsStatusTable";
import { BucketTargetsDrawer } from "@/ui/features/buckets/BucketTargetsDrawer";
import {
  BulkAssignBucketsDrawer,
  type BulkAssignFilter,
} from "@/ui/features/buckets/BulkAssignBucketsDrawer";

function buildPendingBannerMessage(
  unassignedAssetsCount: number,
  unassignedValueCents: number,
  missingKidAssetsCount: number,
): string {
  const parts: string[] = [];
  if (unassignedAssetsCount > 0) {
    const noun =
      unassignedAssetsCount === 1
        ? "1 activo sin cubo patrimonial"
        : `${unassignedAssetsCount} activos sin cubo patrimonial`;
    parts.push(`${noun} (${formatCentsToEur(unassignedValueCents)})`);
  }
  if (missingKidAssetsCount > 0) {
    const noun =
      missingKidAssetsCount === 1
        ? "1 activo sin nivel KID informado"
        : `${missingKidAssetsCount} activos sin nivel KID informado`;
    parts.push(noun);
  }
  return `Tienes ${parts.join(" y ")}. Clasifícalos para obtener un seguimiento preciso de tus bandas y del riesgo medio.`;
}

export function BucketsPage() {
  const navigate = useNavigate();
  const overviewQuery = useBucketsOverview();
  const updateTargetsMutation = useUpdateBucketTargets();
  const bulkAssignMutation = useBulkAssignBuckets();

  const [targetsDrawerOpen, setTargetsDrawerOpen] = useState(false);
  const [targetsError, setTargetsError] = useState<string | null>(null);

  const [assignDrawerOpen, setAssignDrawerOpen] = useState(false);
  const [assignInitialFilter, setAssignInitialFilter] =
    useState<BulkAssignFilter>("all");
  const [assignError, setAssignError] = useState<string | null>(null);

  const overview = overviewQuery.data;
  const kpis = overview?.kpis;

  function handleOpenTargets() {
    setTargetsError(null);
    setTargetsDrawerOpen(true);
  }

  function handleOpenAssign(initialFilter: BulkAssignFilter = "all") {
    setAssignError(null);
    setAssignInitialFilter(initialFilter);
    setAssignDrawerOpen(true);
  }

  async function handleSaveTargets(input: UpdateBucketTargetsInput) {
    setTargetsError(null);
    try {
      await updateTargetsMutation.mutateAsync(input);
      toast.success("Objetivos y bandas de cubos actualizados correctamente.");
      setTargetsDrawerOpen(false);
    } catch (err) {
      const message = getBucketsErrorMessage(
        err,
        "No se pudieron guardar los objetivos de los cubos.",
      );
      setTargetsError(message);
      toast.error(message);
    }
  }

  async function handleSaveAssignments(input: BulkAssignBucketsInput) {
    setAssignError(null);
    try {
      const result = await bulkAssignMutation.mutateAsync(input);
      const totalUpdated =
        result.updatedAccountsCount + result.updatedVehiclesCount;
      toast.success(
        totalUpdated === 1
          ? "Clasificación de 1 activo actualizada correctamente."
          : `Clasificación de ${totalUpdated} activos actualizada correctamente.`,
      );
      setAssignDrawerOpen(false);
    } catch (err) {
      const message = getBucketsErrorMessage(
        err,
        "No se pudieron guardar las asignaciones.",
      );
      setAssignError(message);
      toast.error(message);
    }
  }

  const ytdTone: KpiCardTone =
    kpis?.ytdReturnBps !== null && kpis?.ytdReturnBps !== undefined
      ? kpis.ytdReturnBps > 0
        ? "positive"
        : kpis.ytdReturnBps < 0
          ? "negative"
          : "default"
      : "default";

  const maxDeviationSubtitle =
    kpis !== undefined &&
    kpis.maxAbsDeviationBucketKey !== null &&
    kpis.maxAbsDeviationBps !== null
      ? `Desviación máx. ${formatBpsToPercent(kpis.maxAbsDeviationBps, {
          showSign: true,
          decimals: 2,
        }).replace("%", " pp")} en Cubo ${BUCKET_ORDER_NUMBER[kpis.maxAbsDeviationBucketKey]}`
      : "Sin desviaciones registradas";

  const accountsLabel =
    kpis !== undefined
      ? `${kpis.activeAccountsCount} ${kpis.activeAccountsCount === 1 ? "cuenta" : "cuentas"} · ${kpis.activeVehiclesCount} ${kpis.activeVehiclesCount === 1 ? "vehículo activo" : "vehículos activos"}`
      : undefined;

  const ytdSubtitle =
    kpis !== undefined
      ? `${formatCentsToEur(kpis.ytdGainLossCents, { showSign: true })} ${kpis.ytdGainLossCents < 0 ? "pérdida neta" : "ganancia neta"}`
      : undefined;

  const hasPendingClassification =
    kpis !== undefined &&
    (kpis.unassignedAssetsCount > 0 || kpis.missingKidAssetsCount > 0);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Cubos patrimoniales
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Distribución real frente a objetivos, bandas de tolerancia y
            rendimiento anual · Moneda EUR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={
              overview === undefined || overview.allAssignableAssets.length === 0
            }
            onClick={() => handleOpenAssign("all")}
          >
            Asignar activos
          </Button>
          <Button
            type="button"
            disabled={overview === undefined}
            onClick={handleOpenTargets}
          >
            Editar objetivos
          </Button>
        </div>
      </header>

      {overviewQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el panel de cubos patrimoniales"
          message={getBucketsErrorMessage(
            overviewQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : !overviewQuery.isLoading &&
        overview !== undefined &&
        !overview.hasData ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="Aún no tienes patrimonio positivo clasificado"
          description="Añade al menos una cuenta con saldo positivo o un vehículo en cartera para analizar tus cubos patrimoniales, bandas de rebalanceo y nivel KID."
          action={{
            label: "Ir a Cuentas y Flujo",
            onClick: () => {
              void navigate("/accounts");
            },
          }}
        />
      ) : (
        <>
          {hasPendingClassification && kpis !== undefined && (
            <InlineBanner
              variant="warning"
              title="Clasificación pendiente"
              message={buildPendingBannerMessage(
                kpis.unassignedAssetsCount,
                kpis.unassignedValueCents,
                kpis.missingKidAssetsCount,
              )}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    handleOpenAssign(
                      kpis.unassignedAssetsCount > 0 ? "unassigned" : "all",
                    )
                  }
                >
                  Asignar ahora
                </Button>
              }
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Patrimonio total"
              value={formatCentsToEur(kpis?.totalPositiveAssetsCents ?? 0)}
              subtitle={accountsLabel}
              isLoading={overviewQuery.isLoading}
            />

            <KpiCard
              title="Estado de rebalanceo"
              value={`${kpis?.rebalanceRequiredCount ?? 0} de 4 cubos`}
              subtitle={maxDeviationSubtitle}
              badge={
                kpis !== undefined ? (
                  kpis.rebalanceRequiredCount > 0 ? (
                    <Badge variant="warning">Rebalancear</Badge>
                  ) : (
                    <Badge variant="positive">En rango</Badge>
                  )
                ) : undefined
              }
              isLoading={overviewQuery.isLoading}
            />

            <KpiCard
              title="Riesgo medio (KID)"
              value={formatKidHundredths(kpis?.weightedKidHundredths ?? null, {
                decimals: 2,
              })}
              subtitle={
                kpis !== undefined
                  ? `Cobertura ${formatBpsToPercent(kpis.kidCoverageBps, { decimals: 1 })} del patrimonio`
                  : undefined
              }
              isLoading={overviewQuery.isLoading}
            />

            <KpiCard
              title={`Rentabilidad YTD (${kpis?.ytdYear ?? ""})`}
              value={formatBpsToPercent(kpis?.ytdReturnBps ?? null, {
                showSign: true,
                decimals: 2,
              })}
              tone={ytdTone}
              subtitle={ytdSubtitle}
              isLoading={overviewQuery.isLoading}
            />
          </div>

          <BucketsStatusTable
            buckets={overview?.buckets ?? []}
            unassigned={
              overview?.unassigned ?? {
                valueCents: 0,
                shareBps: 0,
                assetsCount: 0,
                assets: [],
              }
            }
            totalPositiveAssetsCents={kpis?.totalPositiveAssetsCents ?? 0}
            weightedKidHundredths={kpis?.weightedKidHundredths ?? null}
            rebalanceRequiredCount={kpis?.rebalanceRequiredCount ?? 0}
            isLoading={overviewQuery.isLoading}
          />

          <BucketsComparisonChart
            buckets={overview?.buckets ?? []}
            isLoading={overviewQuery.isLoading}
          />

          <BucketsAnnualPerformanceTable
            rows={overview?.annualPerformance ?? []}
            isLoading={overviewQuery.isLoading}
          />
        </>
      )}

      {overview !== undefined && (
        <>
          <BucketTargetsDrawer
            open={targetsDrawerOpen}
            onOpenChange={(nextOpen) => {
              setTargetsDrawerOpen(nextOpen);
              if (!nextOpen) {
                setTargetsError(null);
              }
            }}
            buckets={overview.buckets}
            onSubmit={handleSaveTargets}
            isSubmitting={updateTargetsMutation.isPending}
            submitError={targetsError}
          />

          <BulkAssignBucketsDrawer
            open={assignDrawerOpen}
            onOpenChange={(nextOpen) => {
              setAssignDrawerOpen(nextOpen);
              if (!nextOpen) {
                setAssignError(null);
              }
            }}
            assets={overview.allAssignableAssets}
            initialFilter={assignInitialFilter}
            onSubmit={handleSaveAssignments}
            isSubmitting={bulkAssignMutation.isPending}
            submitError={assignError}
          />
        </>
      )}
    </section>
  );
}
