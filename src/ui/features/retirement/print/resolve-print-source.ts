import type {
  GetRetirementDefaultsResponseDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import type { RetirementPrintRouteState } from "@/ui/features/retirement/print/retirement-print.helpers";
import {
  isEmptyRetirementDatabase,
  scenarioDtoToParams,
} from "@/ui/features/retirement/retirement.helpers";
import {
  pickAlternateScenarioId,
  pickInitialScenarioA,
} from "@/ui/features/retirement/useRetirementMutations";

export type ResolvedPrintSource =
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

export function resolvePrintSource(params: {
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
