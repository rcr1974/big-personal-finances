import { BookOpen, Compass, Printer } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { formatCentsToEur } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { RetirementDiagnosticCard } from "@/ui/features/retirement/RetirementDiagnosticCard";
import { RetirementKpiRow } from "@/ui/features/retirement/RetirementKpiRow";
import { RetirementTrajectoryChart } from "@/ui/features/retirement/RetirementTrajectoryChart";
import { RetirementWorkspace } from "@/ui/features/retirement/RetirementWorkspace";
import { RetirementHelpDrawer } from "@/ui/features/retirement/help/RetirementHelpDrawer";
import {
  type RetirementPrintRouteState,
  buildRetirementPrintUrl,
} from "@/ui/features/retirement/print/retirement-print.helpers";
import {
  getRetirementErrorMessage,
  scenarioDtoToParams,
} from "@/ui/features/retirement/retirement.helpers";
import { useRetirementController } from "@/ui/features/retirement/useRetirementController";

function RetirementPageHeader({
  canPrint,
  onOpenHelp,
  onOpenPrint,
}: {
  readonly canPrint: boolean;
  readonly onOpenHelp: () => void;
  readonly onOpenPrint: () => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Plan de jubilación
          </h1>
          <SectionHelpLink sectionId="retirement" />
        </div>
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
        <Button
          type="button"
          variant="secondary"
          disabled={!canPrint}
          onClick={onOpenPrint}
        >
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

export function RetirementPage() {
  const navigate = useNavigate();
  const ctrl = useRetirementController();
  const [helpDrawerOpen, setHelpDrawerOpen] = useState(false);

  const isInitialLoading =
    ctrl.defaultsQuery.isLoading || ctrl.scenariosQuery.isLoading;
  const initialError = ctrl.defaultsQuery.isError
    ? ctrl.defaultsQuery.error
    : ctrl.scenariosQuery.isError
      ? ctrl.scenariosQuery.error
      : null;

  const canPrint =
    !isInitialLoading &&
    initialError === null &&
    !ctrl.showEmptyState &&
    ctrl.draftA !== null &&
    ctrl.isDraftValid;

  function handleOpenPrint() {
    if (ctrl.draftA === null || !ctrl.isDraftValid) {
      return;
    }
    const url = buildRetirementPrintUrl(
      ctrl.selectedScenarioAId,
      ctrl.compareEnabled ? ctrl.selectedScenarioBId : null,
    );
    const state: RetirementPrintRouteState = {
      scenarioA: ctrl.draftA,
      scenarioAName: ctrl.selectedScenarioA?.name ?? ctrl.draftA.name,
      scenarioB:
        ctrl.selectedScenarioB !== null
          ? scenarioDtoToParams(ctrl.selectedScenarioB)
          : null,
      scenarioBName: ctrl.selectedScenarioB?.name ?? null,
    };
    navigate(url, { state });
  }

  function handleApplyPensionNetCents(cents: number) {
    ctrl.updateDraftA({ publicPensionMonthlyNetCents: cents });
    toast.success(
      `Pensión neta de ${formatCentsToEur(cents)}/mes aplicada al escenario.`,
    );
    setHelpDrawerOpen(false);
  }

  return (
    <div className="space-y-6">
      <RetirementPageHeader
        canPrint={canPrint}
        onOpenHelp={() => setHelpDrawerOpen(true)}
        onOpenPrint={handleOpenPrint}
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
          onOpenHelp={() => setHelpDrawerOpen(true)}
        />
      ) : null}

      <RetirementHelpDrawer
        open={helpDrawerOpen}
        onOpenChange={setHelpDrawerOpen}
        withdrawalTaxRateBps={ctrl.draftA?.withdrawalTaxRateBps ?? 1900}
        onApplyPensionNetCents={handleApplyPensionNetCents}
      />
    </div>
  );
}
