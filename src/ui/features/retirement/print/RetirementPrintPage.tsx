import { ArrowLeft, Compass, Printer } from "lucide-react";
import { useMemo } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type {
  EvaluateRetirementInput,
  EvaluateRetirementResponseDto,
  GetRetirementDefaultsResponseDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  useRetirementDefaults,
  useRetirementEvaluate,
  useRetirementScenarios,
} from "@/ui/api/retirement.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PrintRetirementHeader } from "@/ui/features/retirement/print/PrintRetirementHeader";
import { PrintRetirementMilestonesTable } from "@/ui/features/retirement/print/PrintRetirementMilestonesTable";
import { PrintRetirementParametersGrid } from "@/ui/features/retirement/print/PrintRetirementParametersGrid";
import { PrintRetirementSummary } from "@/ui/features/retirement/print/PrintRetirementSummary";
import { PrintRetirementTrajectoryChart } from "@/ui/features/retirement/print/PrintRetirementTrajectoryChart";
import {
  type RetirementPrintRouteState,
  parseRetirementPrintRouteState,
} from "@/ui/features/retirement/print/retirement-print.helpers";
import {
  getRetirementErrorMessage,
  scenarioDtoToParams,
} from "@/ui/features/retirement/retirement.helpers";
import {
  pickAlternateScenarioId,
  pickInitialScenarioA,
} from "@/ui/features/retirement/useRetirementMutations";

type ResolvedPrintSource =
  | { readonly kind: "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "not_found"; readonly scenarioAId: string }
  | {
      readonly kind: "ready";
      readonly scenarioA: RetirementScenarioParamsDto;
      readonly scenarioAName: string;
      readonly scenarioB: RetirementScenarioParamsDto | null;
      readonly scenarioBName: string | null;
    };

function resolveFromQueryParams(
  scenarios: readonly RetirementScenarioDto[],
  scenarioAId: string,
  scenarioBId: string | null,
): ResolvedPrintSource {
  const foundA = scenarios.find((item) => item.id === scenarioAId);
  if (foundA === undefined) {
    return { kind: "not_found", scenarioAId };
  }
  const foundB =
    scenarioBId !== null && scenarioBId !== foundA.id
      ? (scenarios.find((item) => item.id === scenarioBId) ?? null)
      : null;

  return {
    kind: "ready",
    scenarioA: scenarioDtoToParams(foundA),
    scenarioAName: foundA.name,
    scenarioB: foundB !== null ? scenarioDtoToParams(foundB) : null,
    scenarioBName: foundB?.name ?? null,
  };
}

function isEmptyRetirementDatabase(
  defaults: GetRetirementDefaultsResponseDto,
  scenarios: readonly RetirementScenarioDto[],
): boolean {
  return (
    defaults.initialLiquidCapitalCents === 0 &&
    defaults.illiquidAssetsCents === 0 &&
    defaults.closedMonthsSampleCount === 0 &&
    scenarios.length === 0
  );
}

function resolveDefaultPrintSource(
  defaults: GetRetirementDefaultsResponseDto,
  scenarios: readonly RetirementScenarioDto[],
): ResolvedPrintSource {
  if (isEmptyRetirementDatabase(defaults, scenarios)) {
    return { kind: "empty" };
  }

  const initialA = pickInitialScenarioA(scenarios);
  if (initialA === null) {
    return {
      kind: "ready",
      scenarioA: defaults.suggestedScenario,
      scenarioAName: defaults.suggestedScenario.name,
      scenarioB: null,
      scenarioBName: null,
    };
  }

  const altId = pickAlternateScenarioId(scenarios, initialA.id);
  const initialB =
    altId !== null ? (scenarios.find((item) => item.id === altId) ?? null) : null;

  return {
    kind: "ready",
    scenarioA: scenarioDtoToParams(initialA),
    scenarioAName: initialA.name,
    scenarioB: initialB !== null ? scenarioDtoToParams(initialB) : null,
    scenarioBName: initialB?.name ?? null,
  };
}

function resolvePrintSource(params: {
  readonly routeState: RetirementPrintRouteState | null;
  readonly scenarioAIdParam: string | null;
  readonly scenarioBIdParam: string | null;
  readonly defaults: GetRetirementDefaultsResponseDto | undefined;
  readonly scenarios: readonly RetirementScenarioDto[] | undefined;
}): ResolvedPrintSource {
  const { routeState, scenarioAIdParam, scenarioBIdParam, defaults, scenarios } =
    params;

  if (routeState !== null) {
    return { kind: "ready", ...routeState };
  }
  if (defaults === undefined || scenarios === undefined) {
    return { kind: "loading" };
  }
  if (scenarioAIdParam !== null) {
    return resolveFromQueryParams(scenarios, scenarioAIdParam, scenarioBIdParam);
  }
  return resolveDefaultPrintSource(defaults, scenarios);
}

function PrintRetirementSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando vista previa del plan de jubilación"
      className="mx-auto my-6 w-[794px] max-w-full space-y-5 rounded-card border border-border bg-surface px-10 py-9 shadow-overlay"
    >
      <div className="flex items-start justify-between gap-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-24 w-full" />
      <div className="grid grid-cols-4 gap-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      <Skeleton className="h-56 w-full" />
    </div>
  );
}

function PrintRetirementSheet({
  scenarioA,
  scenarioAName,
  scenarioBName,
  evaluation,
}: {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly scenarioAName: string;
  readonly scenarioBName: string | null;
  readonly evaluation: EvaluateRetirementResponseDto;
}) {
  return (
    <article className="mx-auto my-6 w-[794px] max-w-full space-y-5 rounded-card border border-border bg-surface px-10 py-9 shadow-overlay print:my-0 print:w-full print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <PrintRetirementHeader
        asOfMonth={evaluation.asOfMonth}
        scenarioAName={scenarioAName}
        scenarioBName={evaluation.projectionB !== null ? scenarioBName : null}
        withdrawalTaxRateBps={evaluation.projectionA.withdrawalTaxRateBps}
      />

      <PrintRetirementSummary
        scenarioA={scenarioA}
        projectionA={evaluation.projectionA}
        comparisonDelta={evaluation.comparisonDelta}
      />

      <PrintRetirementParametersGrid
        scenarioA={scenarioA}
        scenarioBName={evaluation.projectionB !== null ? scenarioBName : null}
        projectionA={evaluation.projectionA}
      />

      <PrintRetirementTrajectoryChart
        scenarioA={scenarioA}
        scenarioAName={scenarioAName}
        scenarioBName={scenarioBName}
        projectionA={evaluation.projectionA}
        projectionB={evaluation.projectionB}
      />

      <PrintRetirementMilestonesTable
        scenarioA={scenarioA}
        projectionA={evaluation.projectionA}
      />

      <footer className="border-t border-border pt-3 text-[11px] leading-4 text-ink-muted break-inside-avoid">
        FinTrack · Simulación orientativa local-first en euros constantes. No
        constituye asesoramiento financiero ni cálculo fiscal oficial FIFO.
      </footer>
    </article>
  );
}

interface PrintRetirementBodyProps {
  readonly lookupError: unknown;
  readonly resolved: ResolvedPrintSource;
  readonly isEvaluating: boolean;
  readonly evaluateError: unknown;
  readonly evaluation: EvaluateRetirementResponseDto | undefined;
  readonly onRetryLookup: () => void;
  readonly onRetryEvaluate: () => void;
  readonly onBack: () => void;
}

function PrintRetirementBody({
  lookupError,
  resolved,
  isEvaluating,
  evaluateError,
  evaluation,
  onRetryLookup,
  onRetryEvaluate,
  onBack,
}: PrintRetirementBodyProps) {
  if (lookupError !== null) {
    return (
      <div className="mx-auto my-8 max-w-[794px]">
        <InlineBanner
          variant="error"
          title="No se pudieron cargar los escenarios de jubilación"
          message={getRetirementErrorMessage(
            lookupError,
            "Error al consultar los escenarios guardados.",
          )}
          onRetry={onRetryLookup}
        />
      </div>
    );
  }

  if (resolved.kind === "not_found") {
    return (
      <div className="mx-auto my-8 max-w-[794px] space-y-4">
        <InlineBanner
          variant="error"
          title="Escenario no encontrado"
          message="El escenario indicado en la URL no existe o fue eliminado. Vuelve a Plan de jubilación para seleccionar otro escenario."
        />
        <Button type="button" variant="secondary" onClick={onBack}>
          Volver a Plan de jubilación
        </Button>
      </div>
    );
  }

  if (resolved.kind === "empty") {
    return (
      <div className="mx-auto my-8 max-w-[794px]">
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title="No hay datos suficientes para imprimir el plan"
          description="Configura una simulación o registra patrimonio y cierres mensuales en Plan de jubilación antes de generar la vista A4."
          action={{
            label: "Volver a Plan de jubilación",
            onClick: onBack,
          }}
        />
      </div>
    );
  }

  if (resolved.kind === "loading" || isEvaluating) {
    return <PrintRetirementSkeleton />;
  }

  if (evaluateError !== null || evaluation === undefined) {
    return (
      <div className="mx-auto my-8 max-w-[794px]">
        <InlineBanner
          variant="error"
          title="No se pudo generar la vista imprimible"
          message={getRetirementErrorMessage(
            evaluateError,
            "Error al evaluar la proyección del plan de jubilación.",
          )}
          onRetry={onRetryEvaluate}
        />
      </div>
    );
  }

  return (
    <PrintRetirementSheet
      scenarioA={resolved.scenarioA}
      scenarioAName={resolved.scenarioAName}
      scenarioBName={resolved.scenarioBName}
      evaluation={evaluation}
    />
  );
}

export function RetirementPrintPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const routeState = useMemo(
    () => parseRetirementPrintRouteState(location.state),
    [location.state],
  );
  const scenarioAIdParam = searchParams.get("scenarioAId");
  const scenarioBIdParam = searchParams.get("scenarioBId");

  const needsLookup = routeState === null;
  const defaultsQuery = useRetirementDefaults({ enabled: needsLookup });
  const scenariosQuery = useRetirementScenarios({ enabled: needsLookup });

  const lookupError = needsLookup
    ? defaultsQuery.isError
      ? defaultsQuery.error
      : scenariosQuery.isError
        ? scenariosQuery.error
        : null
    : null;

  const resolved = useMemo(
    () =>
      resolvePrintSource({
        routeState,
        scenarioAIdParam,
        scenarioBIdParam,
        defaults: defaultsQuery.data,
        scenarios: scenariosQuery.data?.scenarios,
      }),
    [
      routeState,
      scenarioAIdParam,
      scenarioBIdParam,
      defaultsQuery.data,
      scenariosQuery.data?.scenarios,
    ],
  );

  const evaluateInput = useMemo<EvaluateRetirementInput | null>(() => {
    if (resolved.kind !== "ready") {
      return null;
    }
    return {
      scenarioA: resolved.scenarioA,
      scenarioB: resolved.scenarioB,
      includeStressTest: true,
    };
  }, [resolved]);

  const evaluateQuery = useRetirementEvaluate(evaluateInput, {
    enabled: resolved.kind === "ready",
    keepPrevious: false,
  });

  const canPrint =
    resolved.kind === "ready" &&
    evaluateQuery.data !== undefined &&
    !evaluateQuery.isLoading &&
    !evaluateQuery.isError;

  return (
    <div className="min-h-screen bg-surface-subtle text-ink-primary print:bg-white">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-4 px-4 sm:px-6">
          <Button asChild variant="ghost" size="sm">
            <Link to="/retirement">
              <ArrowLeft className="h-4 w-4" />
              Volver a Plan de jubilación
            </Link>
          </Button>
          <p className="hidden truncate text-xs font-medium text-ink-secondary sm:block">
            Vista previa de impresión · Formato A4 vertical
          </p>
          <Button
            type="button"
            size="sm"
            disabled={!canPrint}
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Imprimir / Guardar como PDF
          </Button>
        </div>
      </header>

      <main className="px-4 py-2 print:p-0">
        <PrintRetirementBody
          lookupError={lookupError}
          resolved={resolved}
          isEvaluating={evaluateQuery.isLoading}
          evaluateError={evaluateQuery.isError ? evaluateQuery.error : null}
          evaluation={evaluateQuery.data}
          onRetryLookup={() => {
            void defaultsQuery.refetch();
            void scenariosQuery.refetch();
          }}
          onRetryEvaluate={() => void evaluateQuery.refetch()}
          onBack={() => navigate("/retirement")}
        />
      </main>
    </div>
  );
}
