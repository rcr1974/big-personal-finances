import { BookOpen, Compass, Printer } from "lucide-react";
import { toast } from "sonner";
import type {
  GetRetirementDefaultsResponseDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { CoreParametersCard } from "@/ui/features/retirement/CoreParametersCard";
import { PreloadedSnapshotCard } from "@/ui/features/retirement/PreloadedSnapshotCard";
import {
  DeferredLeftAccordions,
  DeferredRightAccordions,
} from "@/ui/features/retirement/RetirementDeferredSections";
import { RetirementDiagnosticCard } from "@/ui/features/retirement/RetirementDiagnosticCard";
import { RetirementKpiRow } from "@/ui/features/retirement/RetirementKpiRow";
import { RetirementScenarioBar } from "@/ui/features/retirement/RetirementScenarioBar";
import { RetirementTrajectoryChart } from "@/ui/features/retirement/RetirementTrajectoryChart";
import { ScenarioNameDialog } from "@/ui/features/retirement/ScenarioNameDialog";
import { getRetirementErrorMessage } from "@/ui/features/retirement/retirement.helpers";
import { useRetirementController } from "@/ui/features/retirement/useRetirementController";

type RetirementController = ReturnType<typeof useRetirementController>;

function RetirementPageHeader({
  onOpenHelp,
  onOpenPrint,
}: {
  readonly onOpenHelp: () => void;
  readonly onOpenPrint: () => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
          Plan de jubilación
        </h1>
        <p className="text-[13px] text-ink-secondary">
          Proyección en euros constantes de hoy (poder adquisitivo real) y
          escenarios puente.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={onOpenHelp}>
          <BookOpen className="h-4 w-4" />
          ¿De dónde saco estos datos?
        </Button>
        <Button type="button" variant="secondary" onClick={onOpenPrint}>
          <Printer className="h-4 w-4" />
          Imprimir / PDF
        </Button>
      </div>
    </header>
  );
}

function RetirementLoadingState() {
  return (
    <div className="space-y-6">
      <div role="status" aria-label="Cargando plan de jubilación">
        <Skeleton className="h-14 w-full rounded-card" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <Skeleton className="h-52 w-full rounded-card" />
          <Skeleton className="h-80 w-full rounded-card" />
        </div>
        <div className="space-y-6 lg:col-span-7">
          <RetirementDiagnosticCard projection={null} isLoading />
          <RetirementKpiRow
            draft={null}
            projection={null}
            comparisonDelta={null}
            isLoading
          />
          <RetirementTrajectoryChart
            draftA={null}
            scenarioAName=""
            scenarioBName={null}
            projectionA={null}
            projectionB={null}
            isLoading
          />
        </div>
      </div>
    </div>
  );
}

function RetirementWorkspace({
  ctrl,
  draftA,
  defaults,
  onNotifyS74,
}: {
  readonly ctrl: RetirementController;
  readonly draftA: RetirementScenarioParamsDto;
  readonly defaults: GetRetirementDefaultsResponseDto;
  readonly onNotifyS74: () => void;
}) {
  const evaluation = ctrl.evaluateQuery.data;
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
            onOpenPensionConverter={onNotifyS74}
          />
          <DeferredLeftAccordions
            draft={draftA}
            onNotifyDeferred={onNotifyS74}
          />
        </div>

        <div className="space-y-6 lg:col-span-7">
          <RetirementDiagnosticCard
            projection={evaluation?.projectionA ?? null}
            isLoading={ctrl.evaluateQuery.isLoading}
          />
          <RetirementKpiRow
            draft={draftA}
            projection={evaluation?.projectionA ?? null}
            comparisonDelta={evaluation?.comparisonDelta ?? null}
            isLoading={ctrl.evaluateQuery.isLoading}
          />
          <RetirementTrajectoryChart
            draftA={draftA}
            scenarioAName={ctrl.selectedScenarioA?.name ?? draftA.name}
            scenarioBName={ctrl.selectedScenarioB?.name ?? null}
            projectionA={evaluation?.projectionA ?? null}
            projectionB={evaluation?.projectionB ?? null}
            isLoading={ctrl.evaluateQuery.isLoading}
            error={evaluateErrorMessage}
            onRetry={() => void ctrl.evaluateQuery.refetch()}
          />
          <DeferredRightAccordions
            draft={draftA}
            onNotifyDeferred={onNotifyS74}
          />
        </div>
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

export function RetirementPage() {
  const ctrl = useRetirementController();
  const isInitialLoading =
    ctrl.defaultsQuery.isLoading || ctrl.scenariosQuery.isLoading;
  const initialError = ctrl.defaultsQuery.isError
    ? ctrl.defaultsQuery.error
    : ctrl.scenariosQuery.isError
      ? ctrl.scenariosQuery.error
      : null;

  const notifyS74 = () =>
    toast.info(
      "Los eventos puente, ajustes avanzados, estrés Monte Carlo y guía interactiva se habilitarán en la sesión S74.",
    );
  const notifyS75 = () =>
    toast.info(
      "La vista imprimible A4 (/retirement/print) se habilitará en la sesión S75.",
    );

  return (
    <div className="space-y-6">
      <RetirementPageHeader
        onOpenHelp={notifyS74}
        onOpenPrint={notifyS75}
      />

      {initialError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el plan de jubilación"
          message={getRetirementErrorMessage(
            initialError,
            "Error al consultar tus datos de patrimonio.",
          )}
          onRetry={() => {
            void ctrl.defaultsQuery.refetch();
            void ctrl.scenariosQuery.refetch();
          }}
        />
      ) : isInitialLoading ? (
        <RetirementLoadingState />
      ) : ctrl.showEmptyState ? (
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title="Aún no hay patrimonio ni meses cerrados registrados"
          description="FinTrack precarga tu patrimonio líquido y ahorro medio desde tus cierres mensuales. También puedes iniciar una simulación manual ahora mismo."
          action={{
            label: "Empezar simulación manual",
            onClick: ctrl.startManualSimulation,
          }}
        />
      ) : ctrl.draftA !== null && ctrl.defaultsQuery.data !== undefined ? (
        <RetirementWorkspace
          ctrl={ctrl}
          draftA={ctrl.draftA}
          defaults={ctrl.defaultsQuery.data}
          onNotifyS74={notifyS74}
        />
      ) : null}
    </div>
  );
}
