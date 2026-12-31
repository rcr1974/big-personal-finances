import { Layers } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type {
  BucketsOverviewResponseDto,
  BulkAssignBucketsInput,
  UnassignedBucketSummaryDto,
  UpdateBucketTargetsInput,
} from "@/shared/contracts/buckets.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { formatCentsToEur } from "@/shared/formatters";
import {
  useBucketsOverview,
  useBulkAssignBuckets,
  useUpdateBucketTargets,
} from "@/ui/api/buckets.api";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Button } from "@/ui/components/ui/button";
import { getBucketsErrorMessage } from "@/ui/features/buckets/bucket-styles";
import { BucketsAnnualPerformanceTable } from "@/ui/features/buckets/BucketsAnnualPerformanceTable";
import { BucketsComparisonChart } from "@/ui/features/buckets/BucketsComparisonChart";
import { BucketsKpiGrid } from "@/ui/features/buckets/BucketsKpiGrid";
import { BucketsStatusTable } from "@/ui/features/buckets/BucketsStatusTable";
import { BucketTargetsDrawer } from "@/ui/features/buckets/BucketTargetsDrawer";
import {
  BulkAssignBucketsDrawer,
  type BulkAssignFilter,
} from "@/ui/features/buckets/BulkAssignBucketsDrawer";

const EMPTY_UNASSIGNED: UnassignedBucketSummaryDto = {
  valueCents: 0,
  shareBps: 0,
  assetsCount: 0,
  assets: [],
};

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

function BucketsOverviewBody({
  overview,
  catalogOptions,
  isLoading,
  onOpenAssign,
}: {
  overview: BucketsOverviewResponseDto | undefined;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
  isLoading: boolean;
  onOpenAssign: (filter: BulkAssignFilter) => void;
}) {
  const kpis = overview?.kpis;
  const hasPendingClassification =
    kpis !== undefined &&
    (kpis.unassignedAssetsCount > 0 || kpis.missingKidAssetsCount > 0);

  return (
    <>
      {hasPendingClassification && (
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
                onOpenAssign(
                  kpis.unassignedAssetsCount > 0 ? "unassigned" : "all",
                )
              }
            >
              Asignar ahora
            </Button>
          }
        />
      )}

      <BucketsKpiGrid kpis={kpis} isLoading={isLoading} />

      <BucketsStatusTable
        buckets={overview?.buckets ?? []}
        unassigned={overview?.unassigned ?? EMPTY_UNASSIGNED}
        catalogOptions={catalogOptions}
        totalPositiveAssetsCents={kpis?.totalPositiveAssetsCents ?? 0}
        weightedKidHundredths={kpis?.weightedKidHundredths ?? null}
        rebalanceRequiredCount={kpis?.rebalanceRequiredCount ?? 0}
        isLoading={isLoading}
      />

      <BucketsComparisonChart
        buckets={overview?.buckets ?? []}
        isLoading={isLoading}
      />

      <BucketsAnnualPerformanceTable
        rows={overview?.annualPerformance ?? []}
        isLoading={isLoading}
      />
    </>
  );
}

function useBucketsDrawerActions() {
  const updateTargetsMutation = useUpdateBucketTargets();
  const bulkAssignMutation = useBulkAssignBuckets();
  const [targetsDrawerOpen, setTargetsDrawerOpen] = useState(false);
  const [targetsError, setTargetsError] = useState<string | null>(null);
  const [assignDrawerOpen, setAssignDrawerOpen] = useState(false);
  const [assignInitialFilter, setAssignInitialFilter] =
    useState<BulkAssignFilter>("all");
  const [assignError, setAssignError] = useState<string | null>(null);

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

  return {
    targetsDrawerOpen,
    targetsError,
    isSavingTargets: updateTargetsMutation.isPending,
    assignDrawerOpen,
    assignInitialFilter,
    assignError,
    isSavingAssignments: bulkAssignMutation.isPending,
    openTargets: () => {
      setTargetsError(null);
      setTargetsDrawerOpen(true);
    },
    openAssign: (initialFilter: BulkAssignFilter = "all") => {
      setAssignError(null);
      setAssignInitialFilter(initialFilter);
      setAssignDrawerOpen(true);
    },
    handleTargetsOpenChange: (nextOpen: boolean) => {
      setTargetsDrawerOpen(nextOpen);
      if (!nextOpen) {
        setTargetsError(null);
      }
    },
    handleAssignOpenChange: (nextOpen: boolean) => {
      setAssignDrawerOpen(nextOpen);
      if (!nextOpen) {
        setAssignError(null);
      }
    },
    handleSaveTargets,
    handleSaveAssignments,
  };
}

export function BucketsPage() {
  const navigate = useNavigate();
  const overviewQuery = useBucketsOverview();
  const catalogQuery = useCatalogOptions();
  const drawers = useBucketsDrawerActions();

  const overview = overviewQuery.data;
  const isEmptyState =
    !overviewQuery.isLoading && overview !== undefined && !overview.hasData;
  const canAssign =
    overview !== undefined && overview.allAssignableAssets.length > 0;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Cubos patrimoniales
            </h1>
            <SectionHelpLink sectionId="buckets" />
          </div>
          <p className="text-[13px] text-ink-secondary">
            Distribución real frente a objetivos, bandas de tolerancia y
            rendimiento anual · Moneda EUR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={!canAssign}
            onClick={() => drawers.openAssign("all")}
          >
            Asignar activos
          </Button>
          <Button
            type="button"
            disabled={overview === undefined}
            onClick={drawers.openTargets}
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
      ) : isEmptyState ? (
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
        <BucketsOverviewBody
          overview={overview}
          catalogOptions={catalogQuery.data}
          isLoading={overviewQuery.isLoading}
          onOpenAssign={drawers.openAssign}
        />
      )}

      {overview !== undefined && (
        <>
          <BucketTargetsDrawer
            open={drawers.targetsDrawerOpen}
            onOpenChange={drawers.handleTargetsOpenChange}
            buckets={overview.buckets}
            onSubmit={drawers.handleSaveTargets}
            isSubmitting={drawers.isSavingTargets}
            submitError={drawers.targetsError}
          />

          <BulkAssignBucketsDrawer
            open={drawers.assignDrawerOpen}
            onOpenChange={drawers.handleAssignOpenChange}
            assets={overview.allAssignableAssets}
            catalogOptions={catalogQuery.data}
            initialFilter={drawers.assignInitialFilter}
            onSubmit={drawers.handleSaveAssignments}
            isSubmitting={drawers.isSavingAssignments}
            submitError={drawers.assignError}
          />
        </>
      )}
    </section>
  );
}
