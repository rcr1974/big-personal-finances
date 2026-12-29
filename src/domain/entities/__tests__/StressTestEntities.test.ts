import { describe, expect, it } from "vitest";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { createStressTestAssumption } from "@/domain/entities/StressTestAssumption";
import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  CreateCustomStressCrisisInputSchema,
  EvaluateStressTestInputSchema,
  UpsertStressTestAssumptionInputSchema,
} from "@/shared/contracts/stress-test.contract";

const USER_ID = "user-s59";
const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const ASSUMPTION_ID = "22222222-2222-4222-8222-222222222222";
const CRISIS_ID = "33333333-3333-4333-8333-333333333333";
const NOW_ISO = "2026-12-29T10:00:00.000Z";

function buildValidCrisisParams() {
  return {
    id: CRISIS_ID,
    userId: USER_ID,
    name: "Crisis de deuda soberana europea (2011–2012)",
    peakMonth: "2011-04",
    troughMonth: "2012-05",
    recoveryMonths: 14,
    msciWorldDrawdownBps: -1820,
    balanced6040DrawdownBps: -940,
    bondEurDrawdownBps: 310,
    cashEurDrawdownBps: 80,
    goldEurDrawdownBps: 1950,
    alternativesDrawdownBps: -1100,
    description: "Tensiones periféricas en la Eurozona.",
    nowIso: NOW_ISO,
    maxYearMonth: YearMonth.parse("2026-12"),
  };
}

describe("StressTestAssumption entity & Zod contracts (Spec 21 — S59)", () => {
  it("crea supuestos válidos en modos auto, proxy y manual normalizando notas y -0", () => {
    const autoAssumption = createStressTestAssumption({
      id: ASSUMPTION_ID,
      userId: USER_ID,
      vehicleId: VEHICLE_ID,
      mode: "auto",
      proxyKey: null,
      manualSensitivityBps: null,
      manualCrisisShockBps: null,
      notes: "   ",
      updatedAt: NOW_ISO,
    });
    expect(autoAssumption.mode).toBe("auto");
    expect(autoAssumption.notes).toBeNull();

    const proxyAssumption = createStressTestAssumption({
      id: ASSUMPTION_ID,
      userId: USER_ID,
      vehicleId: VEHICLE_ID,
      mode: "proxy",
      proxyKey: "mixed_balanced_eur",
      manualSensitivityBps: null,
      manualCrisisShockBps: null,
      notes: "  Carácter mixto 60/40  ",
      updatedAt: NOW_ISO,
    });
    expect(proxyAssumption.proxyKey).toBe("mixed_balanced_eur");
    expect(proxyAssumption.notes).toBe("Carácter mixto 60/40");

    const manualAssumption = createStressTestAssumption({
      id: ASSUMPTION_ID,
      userId: USER_ID,
      vehicleId: VEHICLE_ID,
      mode: "manual",
      proxyKey: "equity_global_eur",
      manualSensitivityBps: -0,
      manualCrisisShockBps: -3500,
      notes: "Estimación conservadora",
      updatedAt: NOW_ISO,
    });
    expect(Object.is(manualAssumption.manualSensitivityBps, 0)).toBe(true);
    expect(manualAssumption.manualCrisisShockBps).toBe(-3500);
  });

  it("rechaza modo proxy sin proxyKey, modo manual incompleto, rangos inválidos y notas > 400", () => {
    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "proxy",
        proxyKey: null,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "manual",
        manualSensitivityBps: 10000,
        manualCrisisShockBps: null,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "manual",
        manualSensitivityBps: null,
        manualCrisisShockBps: -2500,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "manual",
        manualSensitivityBps: 30001,
        manualCrisisShockBps: -2500,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "manual",
        manualSensitivityBps: 10000,
        manualCrisisShockBps: -9901,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createStressTestAssumption({
        id: ASSUMPTION_ID,
        userId: USER_ID,
        vehicleId: VEHICLE_ID,
        mode: "auto",
        notes: "x".repeat(401),
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("valida UpsertStressTestAssumptionInputSchema y EvaluateStressTestInputSchema", () => {
    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({
        mode: "proxy",
        proxyKey: null,
      }).success,
    ).toBe(false);

    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({
        mode: "manual",
        manualSensitivityBps: 11500,
      }).success,
    ).toBe(false);

    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({
        mode: "manual",
        manualSensitivityBps: 11500,
        manualCrisisShockBps: -3500,
      }).success,
    ).toBe(true);

    expect(
      EvaluateStressTestInputSchema.safeParse({
        shockBps: -2000,
        customMonthlyExpenseCents: 220_000,
      }).success,
    ).toBe(true);

    expect(
      EvaluateStressTestInputSchema.safeParse({ shockBps: 0 }).success,
    ).toBe(false);
    expect(
      EvaluateStressTestInputSchema.safeParse({ shockBps: -9500 }).success,
    ).toBe(false);
  });
});

describe("CustomStressCrisis entity & strict 10-field validation (Spec 21 — S59)", () => {
  it("crea una crisis personalizada válida con los 10 campos obligatorios y normaliza texto", () => {
    const crisis = createCustomStressCrisis({
      ...buildValidCrisisParams(),
      name: "  Burbuja Dot-com (2000–2003)  ",
      description: "   ",
    });

    expect(crisis.name).toBe("Burbuja Dot-com (2000–2003)");
    expect(crisis.peakMonth).toBe("2011-04");
    expect(crisis.troughMonth).toBe("2012-05");
    expect(crisis.recoveryMonths).toBe(14);
    expect(crisis.msciWorldDrawdownBps).toBe(-1820);
    expect(crisis.description).toBeNull();
    expect(crisis.createdAt).toBe(NOW_ISO);
    expect(crisis.updatedAt).toBe(NOW_ISO);
  });

  it("permite peakMonth === troughMonth (episodio de un solo mes)", () => {
    const crisis = createCustomStressCrisis({
      ...buildValidCrisisParams(),
      peakMonth: "2020-03",
      troughMonth: "2020-03",
    });
    expect(crisis.peakMonth).toBe("2020-03");
    expect(crisis.troughMonth).toBe("2020-03");
  });

  it("rechaza nombre corto/largo, fechas incoherentes, futuras o anteriores a 1970-01", () => {
    expect(() =>
      createCustomStressCrisis({ ...buildValidCrisisParams(), name: "AB" }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        name: "a".repeat(81),
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        peakMonth: "1969-12",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        peakMonth: "2022-09",
        troughMonth: "2022-08",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        troughMonth: "2027-01",
      }),
    ).toThrow(ValidationError);
  });

  it("rechaza signos/rangos inválidos en recoveryMonths y las 6 caídas en EUR", () => {
    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        recoveryMonths: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        recoveryMonths: 241,
      }),
    ).toThrow(ValidationError);

    // msciWorldDrawdownBps debe ser estrictamente negativo (-9900..-1)
    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        msciWorldDrawdownBps: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        msciWorldDrawdownBps: 100,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        msciWorldDrawdownBps: -9901,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        balanced6040DrawdownBps: 5001,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        bondEurDrawdownBps: -9901,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        cashEurDrawdownBps: 2001,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        goldEurDrawdownBps: 15001,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        alternativesDrawdownBps: 5001,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createCustomStressCrisis({
        ...buildValidCrisisParams(),
        description: "d".repeat(401),
      }),
    ).toThrow(ValidationError);
  });

  it("valida CreateCustomStressCrisisInputSchema con sus 10 campos obligatorios y coherencia peak <= trough", () => {
    const valid = CreateCustomStressCrisisInputSchema.safeParse({
      name: "Crisis 2011",
      peakMonth: "2011-04",
      troughMonth: "2012-05",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1820,
      balanced6040DrawdownBps: -940,
      bondEurDrawdownBps: 310,
      cashEurDrawdownBps: 80,
      goldEurDrawdownBps: 1950,
      alternativesDrawdownBps: -1100,
    });
    expect(valid.success).toBe(true);

    const missingField = CreateCustomStressCrisisInputSchema.safeParse({
      name: "Incompleta",
      peakMonth: "2011-04",
      troughMonth: "2012-05",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1820,
    });
    expect(missingField.success).toBe(false);

    const invertedDates = CreateCustomStressCrisisInputSchema.safeParse({
      name: "Fechas invertidas",
      peakMonth: "2022-09",
      troughMonth: "2022-01",
      recoveryMonths: 12,
      msciWorldDrawdownBps: -1670,
      balanced6040DrawdownBps: -1560,
      bondEurDrawdownBps: -1640,
      cashEurDrawdownBps: -20,
      goldEurDrawdownBps: 680,
      alternativesDrawdownBps: -1200,
    });
    expect(invertedDates.success).toBe(false);
  });
});
