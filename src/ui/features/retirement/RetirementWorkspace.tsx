import type {
  GetRetirementDefaultsResponseDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CoreParametersCard } from "@/ui/features/retirement/CoreParametersCard";
import { PreloadedSnapshotCard } from "@/ui/features/retirement/PreloadedSnapshotCard";
import { RetirementDiagnosticCard } from "@/ui/features/retirement/RetirementDiagnosticCard";
import { RetirementKpiRow } from "@/ui/features/retirement/RetirementKpiRow";
import { RetirementScenarioBar } from "@/ui/features/retirement/RetirementScenarioBar";
import { RetirementTrajectoryChart } from "@/ui/features/retirement/RetirementTrajectoryChart";
import { ScenarioNameDialog } from "@/ui/features/retirement/ScenarioNameDialog";
import { AdvancedSettingsAccordion } from "@/ui/features/retirement/advanced/AdvancedSettingsAccordion";
import { BridgeEventsAccordion } from "@/ui/features/retirement/events/BridgeEventsAccordion";
import { getRetirementErrorMessage } from "@/ui/features/retirement/retirement.helpers";
import { AnnualTrajectoryAccordion } from "@/ui/features/retirement/stress/AnnualTrajectoryAccordion";
import { StressTestAccordion } from "@/ui/features/retirement/stress/StressTestAccordion";
import type { useRetirementController } from "@/ui/features/retirement/useRetirementController";

type RetirementController = ReturnType<typeof useRetirementController>;

function resolveRightColumnData(
  ctrl: RetirementController,
  draftA: RetirementScenarioParamsDto,
) {
  const evaluation = ctrl.evaluateQuery.data;
  const projectionA = evaluation ? evaluation.projectionA : null;
  const stressTest = projectionA ? projectionA.stressTest : null;
  const stressStatus = projectionA
    ? projectionA.diagnostic.withdrawalAndStress.stressStatus
    : null;
  const annualSeries = projectionA ? projectionA.annualSeries : [];

  return {
    projectionA,
    projectionB: evaluation ? evaluation.projectionB : null,
    comparisonDelta: evaluation ? evaluation.comparisonDelta : null,
    scenarioAName: ctrl.selectedScenarioA
      ? ctrl.selectedScenarioA.name
      : draftA.name,
    scenarioBName: ctrl.selectedScenarioB ? ctrl.selectedScenarioB.name : null,
    stressTest,
    stressStatus,
    annualSeries,
    isStressInitialLoading:
      ctrl.stressEnabled &&
      stressTest === null &&
      ctrl.evaluateQuery.isFetching,
    isStressRefreshing:
      ctrl.stressEnabled &&
      stressTest !== null &&
      ctrl.evaluateQuery.isFetching,
  };
}

function RetirementLeftColumn({
  ctrl,
  draftA,
  defaults,
  onOpenHelp,
}: {
  readonly ctrl: RetirementController;
  readonly draftA: RetirementScenarioParamsDto;
  readonly defaults: GetRetirementDefaultsResponseDto;
  readonly onOpenHelp: () => void;
}) {
  return (
    <div className="space-y-6 lg:col-span-5">
      <PreloadedSnapshotCard
        defaults={defaults}
        overrideInitialCapitalCents={draftA.initialLiquidCapitalCents}
        isReloading={ctrl.defaultsQuery.isFetching}
        onChangeInitialCapital={(cents) =>
          ctrl.updateDraftA({ initialLiquidCapitalCents: cents })
        }
        onReload={() => void ctrl.reloadFromDefaults()}
      />
      <CoreParametersCard
        draft={draftA}
        defaults={defaults}
        errors={ctrl.validationErrors}
        onUpdateDraft={ctrl.updateDraftA}
        onOpenPensionConverter={onOpenHelp}
      />
      <div className="space-y-3">
        <BridgeEventsAccordion
          events={draftA.events}
          targetRetirementAge={draftA.targetRetirementAge}
          publicPensionStartAge={draftA.publicPensionStartAge}
          horizonAge={draftA.horizonAge}
          referenceInflationBps={draftA.referenceInflationBps}
          onChangeEvents={(events) => ctrl.updateDraftA({ events })}
        />
        <AdvancedSettingsAccordion
          draft={draftA}
          illiquidAssetsCents={defaults.illiquidAssetsCents}
          errors={ctrl.validationErrors}
          onUpdateDraft={ctrl.updateDraftA}
        />
      </div>
    </div>
  );
}

function RetirementRightColumn({
  ctrl,
  draftA,
  evaluateErrorMessage,
}: {
  readonly ctrl: RetirementController;
  readonly draftA: RetirementScenarioParamsDto;
  readonly evaluateErrorMessage: string | null;
}) {
  const vm = resolveRightColumnData(ctrl, draftA);

  return (
    <div className="space-y-6 lg:col-span-7">
      <RetirementDiagnosticCard
        projection={vm.projectionA}
        isLoading={ctrl.evaluateQuery.isLoading}
      />
      <RetirementKpiRow
        draft={draftA}
        projection={vm.projectionA}
        comparisonDelta={vm.comparisonDelta}
        isLoading={ctrl.evaluateQuery.isLoading}
      />
      <RetirementTrajectoryChart
        draftA={draftA}
        scenarioAName={vm.scenarioAName}
        scenarioBName={vm.scenarioBName}
        projectionA={vm.projectionA}
        projectionB={vm.projectionB}
        isLoading={ctrl.evaluateQuery.isLoading}
        error={evaluateErrorMessage}
        onRetry={() => void ctrl.evaluateQuery.refetch()}
      />
      <div className="space-y-3">
        <StressTestAccordion
          stressTest={vm.stressTest}
          stressStatus={vm.stressStatus}
          withdrawalTaxRateBps={draftA.withdrawalTaxRateBps}
          horizonAge={draftA.horizonAge}
          targetRetirementAge={draftA.targetRetirementAge}
          publicPensionStartAge={draftA.publicPensionStartAge}
          isLoading={vm.isStressInitialLoading}
          isRefreshing={vm.isStressRefreshing}
          error={evaluateErrorMessage}
          onRequestStress={ctrl.requestStressTest}
          onRecalculate={ctrl.recalculateStressTest}
        />
        <AnnualTrajectoryAccordion
          currentAge={draftA.currentAge}
          horizonAge={draftA.horizonAge}
          annualSeries={vm.annualSeries}
          isLoading={ctrl.evaluateQuery.isLoading}
        />
      </div>
    </div>
  );
}

export function RetirementWorkspace({
  ctrl,
  draftA,
  defaults,
  onOpenHelp,
}: {
  readonly ctrl: RetirementController;
  readonly draftA: RetirementScenarioParamsDto;
  readonly defaults: GetRetirementDefaultsResponseDto;
  readonly onOpenHelp: () => void;
}) {
  const evaluateErrorMessage = ctrl.evaluateQuery.isError
    ? getRetirementErrorMessage(
        ctrl.evaluateQuery.error,
        "No se pudo evaluar la proyección de jubilación.",
      )
    : null;

  return (
    <>
      <RetirementScenarioBar
        scenarios={ctrl.scenarios}
        selectedScenarioAId={ctrl.selectedScenarioAId}
        selectedScenarioBId={ctrl.selectedScenarioBId}
        compareEnabled={ctrl.compareEnabled}
        isDirty={ctrl.isDirty}
        isDraftValid={ctrl.isDraftValid}
        isSaving={ctrl.isSaving}
        onSelectScenarioA={ctrl.selectScenarioA}
        onSelectScenarioB={ctrl.selectScenarioB}
        onToggleCompare={ctrl.toggleCompare}
        onSave={() => void ctrl.saveScenarioA()}
        onCreateNew={() => ctrl.setNameDialogMode("create")}
        onDuplicate={() => ctrl.setNameDialogMode("duplicate")}
        onDelete={() => ctrl.setDeleteDialogOpen(true)}
      />

      {evaluateErrorMessage !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo calcular la proyección"
          message={evaluateErrorMessage}
          onRetry={() => void ctrl.evaluateQuery.refetch()}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <RetirementLeftColumn
          ctrl={ctrl}
          draftA={draftA}
          defaults={defaults}
          onOpenHelp={onOpenHelp}
        />
        <RetirementRightColumn
          ctrl={ctrl}
          draftA={draftA}
          evaluateErrorMessage={evaluateErrorMessage}
        />
      </div>

      <ScenarioNameDialog
        mode={ctrl.nameDialogMode}
        defaultName={`${draftA.name} (copia)`}
        isSubmitting={ctrl.isSaving}
        onOpenChange={(open) => {
          if (!open) ctrl.setNameDialogMode(null);
        }}
        onSubmit={ctrl.submitScenarioName}
      />
      <ConfirmDialog
        open={ctrl.deleteDialogOpen}
        onOpenChange={ctrl.setDeleteDialogOpen}
        title="¿Eliminar escenario?"
        description={`Se eliminará definitivamente «${ctrl.selectedScenarioA?.name ?? ""}».`}
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={ctrl.isDeleting}
        onConfirm={ctrl.confirmDeleteScenarioA}
      />
    </>
  );
}
