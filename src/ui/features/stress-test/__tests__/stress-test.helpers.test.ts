import { describe, expect, it } from "vitest";
import {
  SAMPLE_SENSITIVITY_BUCKETS,
  SAMPLE_SENSITIVITY_VEHICLES,
  SAMPLE_VEHICLE_MIXTO_ID,
  SAMPLE_VEHICLE_NASDAQ_ID,
  SAMPLE_VEHICLE_PENSION_ID,
  SAMPLE_VEHICLE_UNASSIGNED_ID,
  SAMPLE_VEHICLE_VANGUARD_ID,
} from "@/ui/features/stress-test/__tests__/fixtures";
import {
  buildBucketChartData,
  buildVehicleConcentrationData,
} from "@/ui/features/stress-test/stress-test-charts.helpers";
import {
  countTotalAccounts,
  filterAndSortSensitivityVehicles,
  formatDegradationReason,
  formatRunwayMonths,
  formatRunwayYears,
  formatVehicleDiagnosticsSummary,
  parseAndValidateCustomShockInput,
  validateCustomExpenseCents,
} from "@/ui/features/stress-test/stress-test.helpers";

describe("stress-test.helpers", () => {
  describe("parseAndValidateCustomShockInput", () => {
    it("parsea caídas negativas válidas en formato es-ES o decimal", () => {
      expect(parseAndValidateCustomShockInput("-25")).toEqual({
        shockBps: -2500,
        error: null,
      });
      expect(parseAndValidateCustomShockInput("-12,5%")).toEqual({
        shockBps: -1250,
        error: null,
      });
      expect(parseAndValidateCustomShockInput("-1")).toEqual({
        shockBps: -100,
        error: null,
      });
      expect(parseAndValidateCustomShockInput("-90")).toEqual({
        shockBps: -9000,
        error: null,
      });
    });

    it("devuelve estado neutro sin error para cadena vacía", () => {
      expect(parseAndValidateCustomShockInput("   ")).toEqual({
        shockBps: null,
        error: null,
      });
    });

    it("rechaza valores positivos, cero, fuera de rango o no numéricos", () => {
      expect(parseAndValidateCustomShockInput("+10").error).not.toBeNull();
      expect(parseAndValidateCustomShockInput("0").error).not.toBeNull();
      expect(parseAndValidateCustomShockInput("-0,5").error).not.toBeNull();
      expect(parseAndValidateCustomShockInput("-95").error).not.toBeNull();
      expect(parseAndValidateCustomShockInput("abc").error).not.toBeNull();
    });
  });

  describe("validateCustomExpenseCents", () => {
    it("acepta null y céntimos positivos, y rechaza cero o negativos", () => {
      expect(validateCustomExpenseCents(null)).toBeNull();
      expect(validateCustomExpenseCents(250_000)).toBeNull();
      expect(validateCustomExpenseCents(0)).not.toBeNull();
      expect(validateCustomExpenseCents(-100)).not.toBeNull();
    });
  });

  describe("formatRunwayMonths y formatRunwayYears", () => {
    it("formatea décimas de mes en es-ES y convierte a años orientativos", () => {
      expect(formatRunwayMonths(113)).toBe("11,3 meses");
      expect(formatRunwayMonths(10)).toBe("1,0 mes");
      expect(formatRunwayMonths(null)).toBe("N/D");

      expect(formatRunwayYears(113)).toBe("0,9 años");
      expect(formatRunwayYears(120)).toBe("1,0 año");
      expect(formatRunwayYears(null)).toBeNull();
    });
  });

  describe("formatDegradationReason y formatVehicleDiagnosticsSummary", () => {
    it("explica la degradación por R² bajo incluyendo el valor observado", () => {
      const mixto = SAMPLE_SENSITIVITY_VEHICLES.find(
        (v) => v.vehicleId === SAMPLE_VEHICLE_MIXTO_ID,
      )!;
      expect(formatDegradationReason(mixto)).toBe("R² 14% < 30% · usa proxy");
      expect(formatVehicleDiagnosticsSummary(mixto)).toBe(
        "65% · R² 14% · 48m (16 baj.)",
      );
    });

    it("formatea correctamente vehículos en modo real_data y manual_override", () => {
      const vanguard = SAMPLE_SENSITIVITY_VEHICLES.find(
        (v) => v.vehicleId === SAMPLE_VEHICLE_VANGUARD_ID,
      )!;
      const pension = SAMPLE_SENSITIVITY_VEHICLES.find(
        (v) => v.vehicleId === SAMPLE_VEHICLE_PENSION_ID,
      )!;

      expect(formatDegradationReason(vanguard)).toBeNull();
      expect(formatVehicleDiagnosticsSummary(vanguard)).toBe(
        "102% · R² 91% · 60m (21 baj.)",
      );
      expect(formatVehicleDiagnosticsSummary(pension)).toBe(
        "85% · Estimación fija",
      );
    });

    it("explica degradaciones por falta de instrumento, muestra insuficiente y proxy forzado", () => {
      const base = SAMPLE_SENSITIVITY_VEHICLES[0]!;
      expect(
        formatDegradationReason({
          ...base,
          resolvedSource: "category_proxy",
          degradationReason: "no_analysis_instrument",
        }),
      ).toContain("Sin histórico en Análisis");
      expect(
        formatDegradationReason({
          ...base,
          resolvedSource: "category_proxy",
          degradationReason: "insufficient_sample",
          diagnostics: {
            ...base.diagnostics,
            commonMonthsCount: 18,
            downMonthsCount: 4,
          },
        }),
      ).toContain("18m");
      expect(
        formatDegradationReason({
          ...base,
          resolvedSource: "category_proxy",
          degradationReason: "forced_proxy",
        }),
      ).toContain("Proxy manual");
    });
  });

  describe("filterAndSortSensitivityVehicles", () => {
    it("ordena por defecto por mayor pérdida en EUR y permite cambiar a mayor caída % o valor actual", () => {
      const byLoss = filterAndSortSensitivityVehicles(
        SAMPLE_SENSITIVITY_VEHICLES,
        {
          bucketFilter: "all",
          sourceFilter: "all",
          sortBy: "loss_desc",
        },
      );
      expect(byLoss.map((v) => v.vehicleId)).toEqual([
        SAMPLE_VEHICLE_VANGUARD_ID,
        SAMPLE_VEHICLE_NASDAQ_ID,
        SAMPLE_VEHICLE_MIXTO_ID,
        SAMPLE_VEHICLE_PENSION_ID,
        "55555555-5555-4555-8555-555555555555",
      ]);

      const byShock = filterAndSortSensitivityVehicles(
        SAMPLE_SENSITIVITY_VEHICLES,
        {
          bucketFilter: "all",
          sourceFilter: "all",
          sortBy: "shock_desc",
        },
      );
      expect(byShock[0]?.vehicleId).toBe(SAMPLE_VEHICLE_NASDAQ_ID);

      const byValue = filterAndSortSensitivityVehicles(
        SAMPLE_SENSITIVITY_VEHICLES,
        {
          bucketFilter: "all",
          sourceFilter: "all",
          sortBy: "value_desc",
        },
      );
      expect(byValue[0]?.vehicleId).toBe(SAMPLE_VEHICLE_VANGUARD_ID);
      expect(byValue[1]?.vehicleId).toBe(SAMPLE_VEHICLE_MIXTO_ID);
    });

    it("filtra por cubo (incluido Sin asignar) y por origen de datos", () => {
      const withUnassigned = [
        ...SAMPLE_SENSITIVITY_VEHICLES,
        {
          ...SAMPLE_SENSITIVITY_VEHICLES[0]!,
          vehicleId: SAMPLE_VEHICLE_UNASSIGNED_ID,
          vehicleName: "Fondo sin asignar",
          bucketKey: null,
        },
      ];

      const onlyDefensive = filterAndSortSensitivityVehicles(withUnassigned, {
        bucketFilter: "defensive_income",
        sourceFilter: "all",
        sortBy: "loss_desc",
      });
      expect(onlyDefensive).toHaveLength(1);
      expect(onlyDefensive[0]?.vehicleId).toBe(SAMPLE_VEHICLE_MIXTO_ID);

      const onlyUnassigned = filterAndSortSensitivityVehicles(withUnassigned, {
        bucketFilter: "unassigned",
        sourceFilter: "all",
        sortBy: "loss_desc",
      });
      expect(onlyUnassigned).toHaveLength(1);
      expect(onlyUnassigned[0]?.vehicleId).toBe(SAMPLE_VEHICLE_UNASSIGNED_ID);

      const onlyManual = filterAndSortSensitivityVehicles(withUnassigned, {
        bucketFilter: "all",
        sourceFilter: "manual_override",
        sortBy: "loss_desc",
      });
      expect(onlyManual).toHaveLength(1);
      expect(onlyManual[0]?.vehicleId).toBe(SAMPLE_VEHICLE_PENSION_ID);
    });
  });

  describe("buildBucketChartData, buildVehicleConcentrationData y countTotalAccounts", () => {
    it("prepara datos ordenados para gráficas y suma cuentas activas", () => {
      expect(countTotalAccounts(SAMPLE_SENSITIVITY_BUCKETS)).toBe(3);

      const bucketData = buildBucketChartData(SAMPLE_SENSITIVITY_BUCKETS);
      expect(bucketData).toHaveLength(4);
      expect(bucketData[0]?.label).toBe("Seguridad y liquidez");
      expect(bucketData[2]?.absShockBps).toBe(2152);

      const concentration = buildVehicleConcentrationData(
        SAMPLE_SENSITIVITY_VEHICLES,
        3,
      );
      expect(concentration).toHaveLength(3);
      expect(concentration[0]?.vehicleName).toBe(
        "Vanguard Global Stock Index EUR",
      );
      expect(concentration[2]?.isWarningHighlight).toBe(true);
    });
  });
});
