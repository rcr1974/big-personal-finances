import type {
  RetirementPhase,
  RetirementReturnSource,
} from "@/shared/contracts/enums.contract";
import {
  type GetRetirementDefaultsResponseDto,
  type RetirementAnnualPointDto,
  type RetirementCorrectionLeversDto,
  type RetirementDiagnosticDto,
  type RetirementScenarioDto,
  type RetirementScenarioParamsDto,
  RetirementScenarioParamsSchema,
} from "@/shared/contracts/retirement.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
} from "@/shared/formatters";
import { ApiClientError } from "@/ui/api/http-client";

export interface TrajectoryChartPoint {
  readonly age: number;
  readonly phase: RetirementPhase;
  readonly capitalACents: number;
  readonly capitalBCents: number | null;
  readonly swrABps: number | null;
}

export type ScenarioValidationErrors = Readonly<Record<string, string>>;

export function formatTaxRatePercent(withdrawalTaxRateBps: number): string {
  const decimals = withdrawalTaxRateBps % 100 === 0 ? 0 : 1;
  return formatBpsToPercent(withdrawalTaxRateBps, { decimals });
}

export function formatTaxPillLabel(withdrawalTaxRateBps: number): string {
  return `Neto · Retención aplicada: ${formatTaxRatePercent(withdrawalTaxRateBps)} s/ plusvalía estimada`;
}

export function formatTaxKpiSubtitle(withdrawalTaxRateBps: number): string {
  return `Neto tras ${formatTaxRatePercent(withdrawalTaxRateBps)} s/ plusvalía`;
}

export function formatTaxChartSubtitle(withdrawalTaxRateBps: number): string {
  return `Evolución en euros constantes de hoy · Incluye retención estimada del ${formatTaxRatePercent(withdrawalTaxRateBps)} sobre plusvalías en rescates.`;
}

export function formatCoveredMonths(
  coveredMonthsTenths: number | null,
): string {
  if (coveredMonthsTenths === null || !Number.isFinite(coveredMonthsTenths)) {
    return "N/D";
  }
  const safeTenths = Math.max(0, Math.trunc(coveredMonthsTenths));
  const whole = Math.floor(safeTenths / 10);
  const fraction = safeTenths % 10;
  return `${whole},${fraction} meses`;
}

export function formatSwrPercent(bps: number | null): string {
  return formatBpsToPercent(bps, { decimals: 1 });
}

export function formatPhaseLabel(phase: RetirementPhase): string {
  switch (phase) {
    case "accumulation":
      return "Acumulación";
    case "bridge":
      return "Años puente";
    case "pension":
      return "Pensión";
  }
}

export function formatReturnSourceHint(
  returnSource: RetirementReturnSource,
): string {
  switch (returnSource) {
    case "buckets_weighted":
      return "Rentabilidad real anual derivada de tus 4 cubos actuales";
    case "default_preset":
      return "Rentabilidad real anual de referencia (sin patrimonio asignado a cubos)";
    case "manual_override":
      return "Rentabilidad real anual configurada manualmente";
  }
}

export function buildSolvencySentence(
  solvency: RetirementDiagnosticDto["solvency"],
): string {
  if (solvency.status === "surplus") {
    return `Tu plan cubre hasta los ${solvency.horizonAge} años con un remanente estimado de ${formatCentsToEur(solvency.finalCapitalCents)} en euros de hoy.`;
  }
  if (solvency.status === "tight") {
    return `Tu plan cubre hasta los ${solvency.horizonAge} años con un margen ajustado de ${formatCentsToEur(solvency.finalCapitalCents)} en euros de hoy.`;
  }
  const depletion = solvency.depletionAge ?? solvency.horizonAge;
  const yearsUnit = solvency.yearsShortOfHorizon === 1 ? "año" : "años";
  return `Tu capital estimado se agotaría a los ${depletion} años (${solvency.yearsShortOfHorizon} ${yearsUnit} antes del horizonte de ${solvency.horizonAge} años).`;
}

export function buildBridgeLiquiditySentence(
  bridge: RetirementDiagnosticDto["bridgeLiquidity"],
): string {
  if (bridge.status === "not_applicable") {
    return "Sin años puente: tu pensión pública comienza al mismo tiempo o antes de la edad objetivo de retiro.";
  }
  const safetyLabel = formatCentsToEur(bridge.safetyBucketCents);
  if (bridge.coversFullBridgePhase) {
    const yearsUnit = bridge.bridgeYearsCount === 1 ? "año" : "años";
    return `Tu Cubo 1 (${safetyLabel}) cubre íntegramente los ${bridge.bridgeYearsCount} ${yearsUnit} puente sin vender renta variable.`;
  }
  if (bridge.coveredMonthsTenths !== null) {
    return `Tu Cubo 1 (${safetyLabel}) cubre ${formatCoveredMonths(bridge.coveredMonthsTenths)} de déficit en los años puente sin vender renta variable.`;
  }
  return `Tus ingresos puente cubren el gasto previsto sin recurrir al Cubo 1 (${safetyLabel}).`;
}

export function buildWithdrawalAndStressSentence(
  ws: RetirementDiagnosticDto["withdrawalAndStress"],
): string {
  const stressSuffix =
    ws.survivalProbabilityBps !== null
      ? ` y ${formatBpsToPercent(ws.survivalProbabilityBps, { decimals: 0 })} de supervivencia en estrés.`
      : ".";

  if (ws.peakSwrBridgeBps !== null && ws.peakSwrPostPensionBps !== null) {
    return `Tasa máxima de retirada real del ${formatSwrPercent(ws.peakSwrBridgeBps)} en años puente (${formatSwrPercent(ws.peakSwrPostPensionBps)} tras pensión)${stressSuffix}`;
  }
  if (ws.peakSwrBridgeBps !== null) {
    return `Tasa máxima de retirada real del ${formatSwrPercent(ws.peakSwrBridgeBps)} en años puente${stressSuffix}`;
  }
  if (ws.peakSwrPostPensionBps !== null) {
    return `Tasa máxima de retirada real del ${formatSwrPercent(ws.peakSwrPostPensionBps)} tras inicio de pensión${stressSuffix}`;
  }
  return `Sin rescates necesarios sobre tu cartera durante el horizonte analizado${stressSuffix}`;
}

export function validateScenarioDraft(
  draft: RetirementScenarioParamsDto,
): ScenarioValidationErrors {
  const parsed = RetirementScenarioParamsSchema.safeParse(draft);
  if (parsed.success) {
    return {};
  }
  const errors = new Map<string, string>();
  for (const issue of parsed.error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!errors.has(key)) {
      errors.set(key, issue.message);
    }
  }
  return Object.fromEntries(errors);
}

export function scenarioDtoToParams(
  dto: RetirementScenarioDto,
): RetirementScenarioParamsDto {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...params } =
    dto;
  return params;
}

export function areScenarioParamsEqual(
  a: RetirementScenarioParamsDto,
  b: RetirementScenarioParamsDto,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function buildTrajectoryChartData(
  seriesA: readonly RetirementAnnualPointDto[],
  seriesB: readonly RetirementAnnualPointDto[] | null,
): readonly TrajectoryChartPoint[] {
  const capitalBByAge = new Map<number, number>();
  if (seriesB !== null) {
    for (const point of seriesB) {
      capitalBByAge.set(point.age, point.endingCapitalCents);
    }
  }

  return seriesA.map((point) => ({
    age: point.age,
    phase: point.phase,
    capitalACents: point.endingCapitalCents,
    capitalBCents: capitalBByAge.get(point.age) ?? null,
    swrABps: point.realWithdrawalRateBps,
  }));
}

export interface FormattedCorrectionLevers {
  readonly extraContribution: string;
  readonly expenseReduction: string;
  readonly extraRetirementYears: string;
}

export function formatCorrectionLevers(
  levers: RetirementCorrectionLeversDto,
): FormattedCorrectionLevers {
  return {
    extraContribution:
      levers.extraMonthlyContributionCents !== null
        ? `+${formatCentsToEur(levers.extraMonthlyContributionCents)}/mes`
        : "No aplicable",
    expenseReduction:
      levers.monthlyExpenseReductionCents !== null
        ? `-${formatCentsToEur(levers.monthlyExpenseReductionCents)}/mes`
        : "Insuficiente por sí sola",
    extraRetirementYears:
      levers.extraRetirementYears !== null
        ? `+${levers.extraRetirementYears} ${levers.extraRetirementYears === 1 ? "año" : "años"}`
        : "Fuera de horizonte",
  };
}

export function isEmptyRetirementDatabase(
  defaults: GetRetirementDefaultsResponseDto | undefined,
  scenarios: readonly RetirementScenarioDto[],
): boolean {
  if (defaults === undefined) {
    return false;
  }
  return (
    defaults.initialLiquidCapitalCents === 0 &&
    defaults.illiquidAssetsCents === 0 &&
    defaults.closedMonthsSampleCount === 0 &&
    scenarios.length === 0
  );
}

export function getRetirementErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ApiClientError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
