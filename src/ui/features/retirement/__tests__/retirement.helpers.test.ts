import { describe, expect, it, vi } from "vitest";
import type {
  RetirementAnnualPointDto,
  RetirementDiagnosticDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  generateEventUuid,
  validateCashFlowEventDraft,
} from "@/ui/features/retirement/events/event-templates";
import {
  areScenarioParamsEqual,
  buildBridgeLiquiditySentence,
  buildSolvencySentence,
  buildTrajectoryChartData,
  buildWithdrawalAndStressSentence,
  formatCoveredMonths,
  formatPhaseLabel,
  formatReturnSourceHint,
  formatSwrPercent,
  formatTaxChartSubtitle,
  formatTaxKpiSubtitle,
  formatTaxPillLabel,
  formatTaxRatePercent,
  getRetirementErrorMessage,
  scenarioDtoToParams,
  validateScenarioDraft,
} from "@/ui/features/retirement/retirement.helpers";

function createBaseParams(): RetirementScenarioParamsDto {
  return {
    name: "Retiro 58 con convenio",
    isDefault: true,
    currentAge: 45,
    targetRetirementAge: 58,
    horizonAge: 92,
    initialLiquidCapitalCents: null,
    includeIlliquidAssets: false,
    monthlyContributionCents: 145_000,
    monthlyRetirementExpenseCents: 220_000,
    publicPensionMonthlyNetCents: 165_000,
    publicPensionStartAge: 65,
    marketProfile: "base",
    customRealReturnBps: null,
    withdrawalTaxRateBps: 1900,
    referenceInflationBps: 200,
    events: [],
  };
}

function createAnnualPoint(
  age: number,
  endingCapitalCents: number,
  phase: RetirementAnnualPointDto["phase"],
  swrBps: number | null,
): RetirementAnnualPointDto {
  return {
    age,
    phase,
    startingCapitalCents: endingCapitalCents,
    annualContributionCents: 0,
    annualBaseExpenseCents: 0,
    annualPensionCents: 0,
    annualEventsNetCents: 0,
    annualNetWithdrawalCents: 0,
    annualGrossWithdrawalCents: 0,
    annualEstimatedTaxCents: 0,
    annualGrowthCents: 0,
    endingCapitalCents,
    endingCostBasisCents: endingCapitalCents,
    realWithdrawalRateBps: swrBps,
  };
}

describe("retirement.helpers — formateo fiscal y métricas", () => {
  it("formatea tasas fiscales enteras y decimales y construye las etiquetas fiscales visibles", () => {
    expect(formatTaxRatePercent(1900)).toBe("19%");
    expect(formatTaxRatePercent(1950)).toBe("19,5%");
    expect(formatTaxRatePercent(0)).toBe("0%");

    expect(formatTaxPillLabel(1900)).toBe(
      "Neto · Retención aplicada: 19% s/ plusvalía estimada",
    );
    expect(formatTaxKpiSubtitle(1900)).toBe("Neto tras 19% s/ plusvalía");
    expect(formatTaxChartSubtitle(1900)).toBe(
      "Evolución en euros constantes de hoy · Incluye retención estimada del 19% sobre plusvalías en rescates.",
    );
  });

  it("formatea décimas de meses cubiertos, SWR, fases y origen de rentabilidad", () => {
    expect(formatCoveredMonths(164)).toBe("16,4 meses");
    expect(formatCoveredMonths(240)).toBe("24,0 meses");
    expect(formatCoveredMonths(null)).toBe("N/D");

    expect(formatSwrPercent(460)).toBe("4,6%");
    expect(formatSwrPercent(210)).toBe("2,1%");
    expect(formatSwrPercent(null)).toBe("N/D");

    expect(formatPhaseLabel("accumulation")).toBe("Acumulación");
    expect(formatPhaseLabel("bridge")).toBe("Años puente");
    expect(formatPhaseLabel("pension")).toBe("Pensión");

    expect(formatReturnSourceHint("buckets_weighted")).toContain("4 cubos");
    expect(formatReturnSourceHint("default_preset")).toContain("referencia");
    expect(formatReturnSourceHint("manual_override")).toContain("manualmente");
  });
});

describe("retirement.helpers — diagnóstico en 3 frases", () => {
  it("genera las 3 frases en estado surplus con puente y estrés calculado", () => {
    const diagnostic: RetirementDiagnosticDto = {
      solvency: {
        status: "surplus",
        horizonAge: 92,
        finalCapitalCents: 14_820_000,
        depletionAge: null,
        yearsShortOfHorizon: 0,
        levers: null,
      },
      bridgeLiquidity: {
        status: "moderate",
        bridgeYearsCount: 7,
        safetyBucketCents: 3_600_000,
        averageBridgeMonthlyDeficitCents: 219_500,
        coveredMonthsTenths: 164,
        coversFullBridgePhase: false,
      },
      withdrawalAndStress: {
        peakSwrBridgeBps: 460,
        peakSwrPostPensionBps: 210,
        swrStatus: "elevated",
        survivalProbabilityBps: 8400,
        stressStatus: "robust",
      },
    };

    expect(buildSolvencySentence(diagnostic.solvency)).toBe(
      "Tu plan cubre hasta los 92 años con un remanente estimado de 148.200,00 € en euros de hoy.",
    );
    expect(buildBridgeLiquiditySentence(diagnostic.bridgeLiquidity)).toBe(
      "Tu Cubo 1 (36.000,00 €) cubre 16,4 meses de déficit en los años puente sin vender renta variable.",
    );
    expect(
      buildWithdrawalAndStressSentence(diagnostic.withdrawalAndStress),
    ).toBe(
      "Tasa máxima de retirada real del 4,6% en años puente (2,1% tras pensión) y 84% de supervivencia en estrés.",
    );
  });

  it("genera frases adecuadas para estados tight, depleted, sin años puente y sin estrés", () => {
    expect(
      buildSolvencySentence({
        status: "tight",
        horizonAge: 92,
        finalCapitalCents: 500_000,
        depletionAge: null,
        yearsShortOfHorizon: 0,
        levers: null,
      }),
    ).toContain("margen ajustado");

    expect(
      buildSolvencySentence({
        status: "depleted",
        horizonAge: 92,
        finalCapitalCents: 0,
        depletionAge: 84,
        yearsShortOfHorizon: 8,
        levers: {
          extraMonthlyContributionCents: 25_000,
          monthlyExpenseReductionCents: 18_000,
          extraRetirementYears: 2,
        },
      }),
    ).toBe(
      "Tu capital estimado se agotaría a los 84 años (8 años antes del horizonte de 92 años).",
    );

    expect(
      buildBridgeLiquiditySentence({
        status: "not_applicable",
        bridgeYearsCount: 0,
        safetyBucketCents: 3_600_000,
        averageBridgeMonthlyDeficitCents: 0,
        coveredMonthsTenths: null,
        coversFullBridgePhase: true,
      }),
    ).toContain("Sin años puente");

    expect(
      buildBridgeLiquiditySentence({
        status: "strong",
        bridgeYearsCount: 3,
        safetyBucketCents: 8_000_000,
        averageBridgeMonthlyDeficitCents: 150_000,
        coveredMonthsTenths: 533,
        coversFullBridgePhase: true,
      }),
    ).toContain("íntegramente los 3 años puente");

    expect(
      buildWithdrawalAndStressSentence({
        peakSwrBridgeBps: null,
        peakSwrPostPensionBps: 320,
        swrStatus: "comfortable",
        survivalProbabilityBps: null,
        stressStatus: null,
      }),
    ).toBe("Tasa máxima de retirada real del 3,2% tras inicio de pensión.");
  });
});

describe("retirement.helpers — validación Zod y utilidades de series", () => {
  it("valida un borrador correcto y reporta errores por campo cuando hay inconsistencias", () => {
    const valid = createBaseParams();
    expect(validateScenarioDraft(valid)).toEqual({});

    const invalidAges = {
      ...valid,
      currentAge: 60,
      targetRetirementAge: 55,
      monthlyRetirementExpenseCents: 0,
      marketProfile: "custom" as const,
      customRealReturnBps: null,
    };
    const errors = validateScenarioDraft(invalidAges);
    expect(errors.targetRetirementAge).toBeTruthy();
    expect(errors.monthlyRetirementExpenseCents).toBeTruthy();
    expect(errors.customRealReturnBps).toBeTruthy();
  });

  it("convierte DTO a parámetros, compara igualdad y combina series A vs. B", () => {
    const params = createBaseParams();
    const dto: RetirementScenarioDto = {
      ...params,
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    };

    const stripped = scenarioDtoToParams(dto);
    expect(areScenarioParamsEqual(stripped, params)).toBe(true);
    expect(
      areScenarioParamsEqual(stripped, {
        ...params,
        monthlyContributionCents: 150_000,
      }),
    ).toBe(false);

    const seriesA = [
      createAnnualPoint(58, 49_260_000, "bridge", 440),
      createAnnualPoint(65, 38_000_000, "pension", 210),
    ];
    const seriesB = [
      createAnnualPoint(58, 49_260_000, "bridge", 440),
      createAnnualPoint(65, 35_000_000, "pension", 240),
    ];

    expect(buildTrajectoryChartData(seriesA, seriesB)).toEqual([
      {
        age: 58,
        phase: "bridge",
        capitalACents: 49_260_000,
        capitalBCents: 49_260_000,
        swrABps: 440,
      },
      {
        age: 65,
        phase: "pension",
        capitalACents: 38_000_000,
        capitalBCents: 35_000_000,
        swrABps: 210,
      },
    ]);

    expect(getRetirementErrorMessage(new Error("Fallo API"), "Fallback")).toBe(
      "Fallo API",
    );
    expect(getRetirementErrorMessage("otro", "Fallback")).toBe("Fallback");
  });
});

describe("event-templates — generación segura de UUID y validación", () => {
  it("genera UUID v4 usando crypto.getRandomValues sin Math.random cuando randomUUID no existe", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    const originalCrypto = globalThis.crypto;
    const mockCrypto = {
      getRandomValues: <T extends ArrayBufferView>(arr: T): T => {
        const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
        for (let i = 0; i < view.length; i += 1) {
          view[i] = (i * 17 + 3) & 0xff;
        }
        return arr;
      },
    };
    vi.stubGlobal("crypto", mockCrypto);

    try {
      const uuid = generateEventUuid();
      expect(uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(mathRandomSpy).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal("crypto", originalCrypto);
      mathRandomSpy.mockRestore();
    }
  });

  it("valida borradores de eventos devolviendo errores en objeto seguro", () => {
    const result = validateCashFlowEventDraft(
      {
        id: "not-a-uuid",
        name: "",
        kind: "income",
        frequency: "monthly",
        templateKey: "custom",
        amountCents: -100,
        startAge: 95,
        endAge: 90,
        isInflationIndexed: true,
      },
      92,
    );
    expect(result.data).toBeNull();
    expect(result.errors.name).toBeTruthy();
    expect(result.errors.startAge).toContain("92");
  });
});
