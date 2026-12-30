import { z } from "zod";
import type {
  RetirementMarketProfile,
  RetirementReturnSource,
} from "@/shared/contracts/enums.contract";
import {
  type CashFlowEventDto,
  type RetirementAnnualPointDto,
  type RetirementScenarioParamsDto,
  RetirementScenarioParamsSchema,
} from "@/shared/contracts/retirement.contract";
import { formatCentsToEur, formatYearMonthLong } from "@/shared/formatters";
import {
  formatPhaseLabel,
  formatSwrPercent,
} from "@/ui/features/retirement/retirement.helpers";

export const RetirementPrintRouteStateSchema = z.object({
  scenarioA: RetirementScenarioParamsSchema,
  scenarioAName: z.string().trim().min(1),
  scenarioB: RetirementScenarioParamsSchema.nullable().optional(),
  scenarioBName: z.string().trim().min(1).nullable().optional(),
});

export interface RetirementPrintRouteState {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly scenarioAName: string;
  readonly scenarioB: RetirementScenarioParamsDto | null;
  readonly scenarioBName: string | null;
}

export interface RetirementMilestoneRow {
  readonly point: RetirementAnnualPointDto;
  readonly phaseLabel: string;
}

export interface SelectRetirementMilestonesInput {
  readonly annualSeries: readonly RetirementAnnualPointDto[];
  readonly targetRetirementAge: number;
  readonly publicPensionStartAge: number;
  readonly horizonAge: number;
  readonly depletionAge: number | null;
}

export function buildRetirementPrintUrl(
  scenarioAId: string | null,
  scenarioBId: string | null,
): string {
  const params = new URLSearchParams();
  if (scenarioAId !== null && scenarioAId.trim().length > 0) {
    params.set("scenarioAId", scenarioAId);
  }
  if (
    scenarioBId !== null &&
    scenarioBId.trim().length > 0 &&
    scenarioBId !== scenarioAId
  ) {
    params.set("scenarioBId", scenarioBId);
  }
  const query = params.toString();
  return query.length > 0 ? `/retirement/print?${query}` : "/retirement/print";
}

export function parseRetirementPrintRouteState(
  state: unknown,
): RetirementPrintRouteState | null {
  const parsed = RetirementPrintRouteStateSchema.safeParse(state);
  if (!parsed.success) {
    return null;
  }
  return {
    scenarioA: parsed.data.scenarioA,
    scenarioAName: parsed.data.scenarioAName,
    scenarioB: parsed.data.scenarioB ?? null,
    scenarioBName: parsed.data.scenarioBName ?? null,
  };
}

export function formatPrintReferenceMonth(asOfMonth: string): string {
  return formatYearMonthLong(asOfMonth);
}

export function formatPrintMarketProfileLabel(
  profile: RetirementMarketProfile,
  returnSource: RetirementReturnSource,
): string {
  const profileLabel =
    profile === "prudent"
      ? "Perfil Prudente"
      : profile === "base"
        ? "Perfil Base"
        : profile === "optimistic"
          ? "Perfil Optimista"
          : "Rentabilidad manual";

  if (profile === "custom" || returnSource === "manual_override") {
    return `${profileLabel} (ajuste manual)`;
  }
  if (returnSource === "buckets_weighted") {
    return `${profileLabel} derivado de cubos`;
  }
  return `${profileLabel} de referencia`;
}

export function formatPrintEventCompact(event: CashFlowEventDto): string {
  const sign = event.kind === "income" ? "+" : "-";
  const amount = formatCentsToEur(event.amountCents);
  const indexLabel = event.isInflationIndexed ? "IPC" : "No indexado";

  if (event.frequency === "one_time") {
    return `${sign}${amount} · ${event.startAge} años · ${indexLabel}`;
  }
  const endAge = event.endAge ?? event.startAge;
  const ageRange =
    endAge > event.startAge
      ? `${event.startAge}–${endAge}`
      : `${event.startAge}`;
  return `${sign}${amount}/mes · ${ageRange} · ${indexLabel}`;
}

export function formatPrintSwrSummary(
  peakSwrBridgeBps: number | null,
  peakSwrPostPensionBps: number | null,
): string {
  if (peakSwrBridgeBps !== null && peakSwrPostPensionBps !== null) {
    return `${formatSwrPercent(peakSwrBridgeBps)} / ${formatSwrPercent(peakSwrPostPensionBps)}`;
  }
  if (peakSwrBridgeBps !== null) {
    return formatSwrPercent(peakSwrBridgeBps);
  }
  if (peakSwrPostPensionBps !== null) {
    return formatSwrPercent(peakSwrPostPensionBps);
  }
  return "0,0%";
}

function pickStableRetirementAge(
  pensionOrRetireAge: number,
  horizonAge: number,
): number | null {
  if (80 > pensionOrRetireAge + 2 && 80 < horizonAge - 2) {
    return 80;
  }
  if (horizonAge - pensionOrRetireAge >= 6) {
    return Math.floor((pensionOrRetireAge + horizonAge) / 2);
  }
  return null;
}

export function selectRetirementMilestones(
  input: SelectRetirementMilestonesInput,
): readonly RetirementMilestoneRow[] {
  const {
    annualSeries,
    targetRetirementAge,
    publicPensionStartAge,
    horizonAge,
    depletionAge,
  } = input;

  if (annualSeries.length === 0) {
    return [];
  }

  const byAge = new Map<number, RetirementAnnualPointDto>();
  for (const point of annualSeries) {
    byAge.set(point.age, point);
  }

  const labelsByAge = new Map<number, string>();
  const register = (age: number, label: string) => {
    if (byAge.has(age)) {
      labelsByAge.set(age, label);
    }
  };

  const first = annualSeries[0];
  const last = annualSeries[annualSeries.length - 1];
  if (first !== undefined) {
    register(first.age, formatPhaseLabel(first.phase));
  }

  const retirePoint = byAge.get(targetRetirementAge);
  if (retirePoint !== undefined) {
    register(
      targetRetirementAge,
      retirePoint.phase === "bridge" ? "Inicio puente" : "Inicio retiro",
    );
  }

  if (publicPensionStartAge - targetRetirementAge >= 3) {
    const midBridgeAge = Math.floor(
      (targetRetirementAge + publicPensionStartAge) / 2,
    );
    register(midBridgeAge, "Puente");
  }

  if (
    publicPensionStartAge > targetRetirementAge &&
    publicPensionStartAge < horizonAge
  ) {
    register(publicPensionStartAge, "Con pensión");
  }

  const stableAge = pickStableRetirementAge(
    Math.max(targetRetirementAge, publicPensionStartAge),
    horizonAge,
  );
  if (stableAge !== null) {
    register(stableAge, "Retiro estable");
  }

  if (depletionAge !== null) {
    register(depletionAge, "Agotamiento");
  }

  if (last !== undefined) {
    register(last.age, "Horizonte final");
  }

  return Array.from(labelsByAge.entries())
    .sort(([a], [b]) => a - b)
    .map(([age, phaseLabel]) => ({
      point: byAge.get(age) as RetirementAnnualPointDto,
      phaseLabel,
    }));
}
