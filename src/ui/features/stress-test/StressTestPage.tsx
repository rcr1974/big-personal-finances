import { useState } from "react";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type {
  StressTestEpisodeDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { Button } from "@/ui/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/components/ui/tabs";
import { BucketImpactChartCard } from "@/ui/features/stress-test/BucketImpactChartCard";
import { SensitivityControlsBar } from "@/ui/features/stress-test/SensitivityControlsBar";
import { SensitivityKpiRow } from "@/ui/features/stress-test/SensitivityKpiRow";
import { SensitivityVehiclesTable } from "@/ui/features/stress-test/SensitivityVehiclesTable";
import { VehicleConcentrationChartCard } from "@/ui/features/stress-test/VehicleConcentrationChartCard";
import { CrisisReplayTabPanel } from "@/ui/features/stress-test/crisis/CrisisReplayTabPanel";
import { CustomCrisisDialog } from "@/ui/features/stress-test/modals/CustomCrisisDialog";
import { StressTestAssumptionDrawer } from "@/ui/features/stress-test/modals/StressTestAssumptionDrawer";
import {
  DEFAULT_STRESS_SHOCK_BPS,
  type StressTestTab,
  getStressTestErrorMessage,
} from "@/ui/features/stress-test/stress-test.helpers";
import { useStressTestController } from "@/ui/features/stress-test/useStressTestController";

function StressTestPageHeader() {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Test de estrés histórico
          </h1>
          <SectionHelpLink sectionId="stress-test" />
        </div>
        <p className="text-[13px] text-ink-secondary">
          Simulación no destructiva de sensibilidad a caídas y crisis reales en EUR sobre tu patrimonio actual.
        </p>
      </div>
      <Button asChild variant="secondary">
        <Link to="/analysis">
          Completar históricos en Análisis
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </header>
  );
}

function StressTestLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <SensitivityKpiRow isLoading />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BucketImpactChartCard
          buckets={[]}
          shockBps={DEFAULT_STRESS_SHOCK_BPS}
          isLoading
        />
        <VehicleConcentrationChartCard
          vehicles={[]}
          totalImpactCents={0}
          topTwoLossShareBps={0}
          isLoading
        />
      </div>
      <TableSkeleton rows={5} columns={6} />
    </div>
  );
}

export function StressTestPage() {
  const navigate = useNavigate();
  const catalogQuery = useCatalogOptions();
  const ctrl = useStressTestController();
  const { data, isLoading, isError, error, refetch } = ctrl.query;
  const [configuringVehicleId, setConfiguringVehicleId] = useState<
    string | null
  >(null);
  const [crisisDialogOpen, setCrisisDialogOpen] = useState(false);
  const [editingEpisode, setEditingEpisode] =
    useState<StressTestEpisodeDto | null>(null);

  const configuringVehicle =
    configuringVehicleId !== null
      ? (data?.sensitivity.vehicles.find(
          (v) => v.vehicleId === configuringVehicleId,
        ) ?? null)
      : null;

  function handleConfigureVehicle(vehicle: StressTestVehicleImpactDto) {
    setConfiguringVehicleId(vehicle.vehicleId);
  }

  function handleAddCustomCrisis() {
    setEditingEpisode(null);
    setCrisisDialogOpen(true);
  }

  function handleEditCustomCrisis(episode: StressTestEpisodeDto) {
    setEditingEpisode(episode);
    setCrisisDialogOpen(true);
  }

  const hasUnassignedVehicles =
    data?.sensitivity.vehicles.some((v) => v.bucketKey === null) ?? false;

  return (
    <div className="space-y-6">
      <StressTestPageHeader />

      <InlineBanner
        variant="warning"
        message="Simulación orientativa basada en comportamiento histórico y supuestos configurados. No modifica tus saldos reales ni garantiza caídas o recuperaciones futuras."
      />

      {isError && (
        <InlineBanner
          variant="error"
          title="No se pudo calcular el test de estrés"
          message={getStressTestErrorMessage(error, "No se pudo completar la evaluación con el servidor local.")}
          onRetry={() => void refetch()}
        />
      )}

      {isLoading && data === undefined && <StressTestLoadingSkeleton />}

      {!isLoading && !isError && data !== undefined && !data.hasData && (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Aún no tienes patrimonio activo para simular"
          description="Registra tus cuentas bancarias o vehículos de inversión con saldo positivo para evaluar su sensibilidad ante caídas de mercado."
          action={{ label: "Ir a Cartera", onClick: () => void navigate("/portfolio") }}
        />
      )}

      {data !== undefined && data.hasData && (
        <>
          {data.warnings.map((warning) => (
            <InlineBanner key={warning} variant="info" message={warning} />
          ))}

          <Tabs
            value={ctrl.activeTab}
            onValueChange={(value) => ctrl.setActiveTab(value as StressTestTab)}
          >
            <div className="border-b border-border">
              <TabsList>
                <TabsTrigger value="sensitivity">Sensibilidad a caídas</TabsTrigger>
                <TabsTrigger value="crisis">Replay de crisis históricas</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="sensitivity" className="space-y-6">
              <SensitivityControlsBar
                shockBps={ctrl.shockBps}
                customShockDraft={ctrl.customShockDraft}
                customShockError={ctrl.customShockError}
                customMonthlyExpenseCents={ctrl.customMonthlyExpenseCents}
                customExpenseError={ctrl.customExpenseError}
                runway={data.runway}
                onSelectPresetShock={ctrl.selectPresetShock}
                onCustomShockChange={ctrl.handleCustomShockChange}
                onExpenseChange={ctrl.handleExpenseChange}
                onResetExpense={ctrl.handleResetExpense}
              />
              <SensitivityKpiRow sensitivity={data.sensitivity} runway={data.runway} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <BucketImpactChartCard buckets={data.sensitivity.buckets} shockBps={data.sensitivity.shockBps} />
                <VehicleConcentrationChartCard
                  vehicles={data.sensitivity.vehicles}
                  totalImpactCents={data.sensitivity.estimatedImpactCents}
                  topTwoLossShareBps={data.sensitivity.topTwoLossShareBps}
                />
              </div>
              <SensitivityVehiclesTable
                vehicles={ctrl.filteredVehicles}
                catalogOptions={catalogQuery.data}
                hasUnassignedVehicles={hasUnassignedVehicles}
                bucketFilter={ctrl.bucketFilter}
                sourceFilter={ctrl.sourceFilter}
                sortBy={ctrl.sortBy}
                cashAccountsTotalCents={data.sensitivity.cashAccountsTotalCents}
                analyzedPortfolioCents={data.sensitivity.analyzedPortfolioCents}
                excludedZeroValueVehiclesCount={data.excludedZeroValueVehiclesCount}
                onBucketFilterChange={ctrl.setBucketFilter}
                onSourceFilterChange={ctrl.setSourceFilter}
                onSortByChange={ctrl.setSortBy}
                onResetFilters={ctrl.resetTableFilters}
                onConfigureVehicle={handleConfigureVehicle}
              />
            </TabsContent>

            <TabsContent value="crisis" className="space-y-6">
              <CrisisReplayTabPanel
                crisisReplay={data.crisisReplay}
                episodes={data.episodes}
                runway={data.runway}
                catalogOptions={catalogQuery.data}
                selectedCrisisId={ctrl.selectedCrisisId}
                excludedZeroValueVehiclesCount={data.excludedZeroValueVehiclesCount}
                onSelectCrisis={ctrl.setSelectedCrisisId}
                onAddCustomCrisis={handleAddCustomCrisis}
                onEditCustomCrisis={handleEditCustomCrisis}
                onConfigureVehicle={handleConfigureVehicle}
              />
            </TabsContent>
          </Tabs>

          <StressTestAssumptionDrawer
            open={configuringVehicle !== null}
            vehicle={configuringVehicle}
            proxyCatalog={data.proxyCatalog}
            catalogOptions={catalogQuery.data}
            onOpenChange={(open) => {
              if (!open) {
                setConfiguringVehicleId(null);
              }
            }}
          />

          <CustomCrisisDialog
            open={crisisDialogOpen}
            episode={editingEpisode}
            maxYearMonth={data.asOfMonth}
            onOpenChange={(open) => {
              setCrisisDialogOpen(open);
              if (!open) {
                setEditingEpisode(null);
              }
            }}
          />
        </>
      )}
    </div>
  );
}
