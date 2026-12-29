import { describe, expect, it } from "vitest";
import {
  BackupCustomStressCrisisSchema,
  BackupStressTestAssumptionSchema,
} from "@/shared/contracts/backup-v7.contract";
import {
  CreateCustomStressCrisisInputSchema,
  EvaluateStressTestInputSchema,
  ManualCrisisShockBpsSchema,
  ManualSensitivityBpsSchema,
  UpsertStressTestAssumptionInputSchema,
} from "@/shared/contracts/stress-test.contract";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const VALID_ISO = "2026-06-15T10:00:00.000Z";

const BASE_CUSTOM_CRISIS = {
  name: "Crisis de deuda soberana europea",
  peakMonth: "2011-04",
  troughMonth: "2011-09",
  recoveryMonths: 15,
  msciWorldDrawdownBps: -1850,
  balanced6040DrawdownBps: -980,
  bondEurDrawdownBps: 150,
  cashEurDrawdownBps: 40,
  goldEurDrawdownBps: 1450,
  alternativesDrawdownBps: -1100,
  description: "Episodio de tensión en zona euro.",
};

describe("stress-test.contract & backup-v7.contract — límites Zod", () => {
  it("valida fronteras de EvaluateStressTestInputSchema", () => {
    expect(EvaluateStressTestInputSchema.safeParse({}).success).toBe(true);
    expect(
      EvaluateStressTestInputSchema.safeParse({
        shockBps: -9000,
        crisisId: "gfc_2007_2009",
        customMonthlyExpenseCents: 1,
      }).success,
    ).toBe(true);
    expect(
      EvaluateStressTestInputSchema.safeParse({
        shockBps: -100,
        customMonthlyExpenseCents: null,
      }).success,
    ).toBe(true);

    for (const invalid of [
      { shockBps: -9001 },
      { shockBps: -99 },
      { shockBps: -1500.5 },
      { crisisId: "   " },
      { crisisId: "a".repeat(81) },
      { customMonthlyExpenseCents: 0 },
      { customMonthlyExpenseCents: -100 },
      { customMonthlyExpenseCents: 120.5 },
    ]) {
      expect(EvaluateStressTestInputSchema.safeParse(invalid).success).toBe(
        false,
      );
    }
  });

  it("valida límites inferiores y superiores de ManualSensitivityBps y ManualCrisisShockBps", () => {
    expect(ManualSensitivityBpsSchema.safeParse(-20000).success).toBe(true);
    expect(ManualSensitivityBpsSchema.safeParse(30000).success).toBe(true);
    expect(ManualSensitivityBpsSchema.safeParse(-20001).success).toBe(false);
    expect(ManualSensitivityBpsSchema.safeParse(30001).success).toBe(false);
    expect(ManualSensitivityBpsSchema.safeParse(100.5).success).toBe(false);

    expect(ManualCrisisShockBpsSchema.safeParse(-9900).success).toBe(true);
    expect(ManualCrisisShockBpsSchema.safeParse(5000).success).toBe(true);
    expect(ManualCrisisShockBpsSchema.safeParse(-9901).success).toBe(false);
    expect(ManualCrisisShockBpsSchema.safeParse(5001).success).toBe(false);
  });

  it("valida fronteras de CreateCustomStressCrisisInputSchema (cash, gold, msci, recovery y fechas)", () => {
    expect(
      CreateCustomStressCrisisInputSchema.safeParse({
        ...BASE_CUSTOM_CRISIS,
        peakMonth: "2020-03",
        troughMonth: "2020-03",
        recoveryMonths: 1,
        msciWorldDrawdownBps: -1,
        cashEurDrawdownBps: -2000,
        goldEurDrawdownBps: -9900,
      }).success,
    ).toBe(true);

    expect(
      CreateCustomStressCrisisInputSchema.safeParse({
        ...BASE_CUSTOM_CRISIS,
        recoveryMonths: 240,
        cashEurDrawdownBps: 2000,
        goldEurDrawdownBps: 15000,
      }).success,
    ).toBe(true);

    for (const invalidPatch of [
      { name: "ab" },
      { name: "x".repeat(81) },
      { recoveryMonths: 0 },
      { recoveryMonths: 241 },
      { msciWorldDrawdownBps: 0 },
      { msciWorldDrawdownBps: -9901 },
      { cashEurDrawdownBps: -2001 },
      { cashEurDrawdownBps: 2001 },
      { goldEurDrawdownBps: -9901 },
      { goldEurDrawdownBps: 15001 },
      { peakMonth: "2022-09", troughMonth: "2022-08" },
    ]) {
      expect(
        CreateCustomStressCrisisInputSchema.safeParse({
          ...BASE_CUSTOM_CRISIS,
          ...invalidPatch,
        }).success,
      ).toBe(false);
    }
  });

  it("valida reglas cruzadas de UpsertStressTestAssumptionInputSchema y backup-v7.contract.ts", () => {
    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({ mode: "auto" }).success,
    ).toBe(true);
    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({
        mode: "proxy",
        proxyKey: null,
      }).success,
    ).toBe(false);
    expect(
      UpsertStressTestAssumptionInputSchema.safeParse({
        mode: "manual",
        manualSensitivityBps: 10000,
        manualCrisisShockBps: null,
      }).success,
    ).toBe(false);

    // BackupStressTestAssumptionSchema refuerza reglas de modo
    expect(
      BackupStressTestAssumptionSchema.safeParse({
        id: VALID_UUID,
        vehicleId: VALID_UUID,
        mode: "proxy",
        proxyKey: null,
        manualSensitivityBps: null,
        manualCrisisShockBps: null,
        notes: null,
        updatedAt: VALID_ISO,
      }).success,
    ).toBe(false);

    expect(
      BackupStressTestAssumptionSchema.safeParse({
        id: VALID_UUID,
        vehicleId: VALID_UUID,
        mode: "manual",
        proxyKey: "equity_global_eur",
        manualSensitivityBps: null,
        manualCrisisShockBps: -3000,
        notes: null,
        updatedAt: VALID_ISO,
      }).success,
    ).toBe(false);

    // BackupCustomStressCrisisSchema rechaza fechas invertidas
    expect(
      BackupCustomStressCrisisSchema.safeParse({
        id: VALID_UUID,
        ...BASE_CUSTOM_CRISIS,
        peakMonth: "2020-05",
        troughMonth: "2020-04",
        createdAt: VALID_ISO,
        updatedAt: VALID_ISO,
      }).success,
    ).toBe(false);
  });
});
