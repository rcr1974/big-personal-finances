import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import {
  buildValidDemoBackupV2,
} from "./fixtures/backup-validator.fixtures";

describe("BackupIntegrityValidator (v2 — Análisis)", () => {
  it("en v2 valida integridad referencial de linkedVehicleId, unicidad de IDs y benchmarkKey, y textos en blanco de analysisInstruments", () => {
    const backup = buildValidDemoBackupV2();
    const missingVehicleId = "99999999-9999-4999-8999-999999999999";
    const benchmark = backup.data.analysisInstruments[0];
    const fund = backup.data.analysisInstruments[1];
    if (!benchmark || !fund) {
      return;
    }

    // linkedVehicleId inexistente en vehicles
    const brokenLinkedVehicle = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, linkedVehicleId: missingVehicleId },
        ],
      },
    });
    expect(
      brokenLinkedVehicle.some((e) => e.includes(missingVehicleId)),
    ).toBe(true);

    // ID duplicado en analysisInstruments
    const duplicateInstrumentId = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          ...backup.data.analysisInstruments,
          { ...fund, benchmarkKey: null },
        ],
      },
    });
    expect(
      duplicateInstrumentId.some((e) => e.includes(fund.id)),
    ).toBe(true);

    // benchmarkKey duplicado no nulo (incluyendo espacios alrededor)
    const duplicateBenchmarkKey = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, benchmarkKey: " msci_world_eur " },
        ],
      },
    });
    expect(
      duplicateBenchmarkKey.some((e) => e.includes("msci_world_eur")),
    ).toBe(true);

    // name y benchmarkKey de solo espacios
    const blankFields = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, name: "   ", benchmarkKey: "  " },
        ],
      },
    });
    expect(blankFields.some((e) => e.includes("name"))).toBe(true);
    expect(blankFields.some((e) => e.includes("benchmarkKey"))).toBe(true);

    // linkedVehicleId duplicado entre dos analysisInstruments (viola UNIQUE(user_id, linked_vehicle_id))
    const etf = backup.data.analysisInstruments[2];
    if (etf && fund.linkedVehicleId !== null) {
      const duplicateLinkedVehicle = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            benchmark,
            fund,
            { ...etf, linkedVehicleId: fund.linkedVehicleId },
          ],
        },
      });
      expect(
        duplicateLinkedVehicle.some((e) =>
          e.includes(fund.linkedVehicleId ?? ""),
        ),
      ).toBe(true);
    }

    // Índice de referencia en analysisInstruments no puede tener linkedVehicleId
    if (fund.linkedVehicleId !== null) {
      const indexWithVehicle = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...benchmark, linkedVehicleId: fund.linkedVehicleId },
            { ...fund, linkedVehicleId: null },
          ],
        },
      });
      expect(
        indexWithVehicle.some((e) => e.includes("linkedVehicleId")),
      ).toBe(true);
    }

    // Retrocompatibilidad v2: instrumento no-índice sin linkedVehicleId sigue siendo válido
    const legacyUnlinkedV2 = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, linkedVehicleId: null },
          ...backup.data.analysisInstruments.slice(2),
        ],
      },
    });
    expect(legacyUnlinkedV2).toEqual([]);
  });

  it("en v2 valida FKs de instrumentId, unicidad de ID y claves compuestas en instrumentAnnualReturns e instrumentMonthlyReturns", () => {
    const backup = buildValidDemoBackupV2();
    const missingInstrumentId = "88888888-8888-4888-8888-888888888888";
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Annual: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            { ...firstAnnual, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Annual: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            { ...firstAnnual, year: 2020 },
          ],
        },
      }).some((e) => e.includes(firstAnnual.id)),
    ).toBe(true);

    // Annual: clave compuesta (instrumentId, year) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            {
              ...firstAnnual,
              id: "77777777-7777-4777-8777-777777777771",
            },
          ],
        },
      }).some((e) => e.includes(String(firstAnnual.year))),
    ).toBe(true);

    // Monthly: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            { ...firstMonthly, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Monthly: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            { ...firstMonthly, yearMonth: "2024-01" },
          ],
        },
      }).some((e) => e.includes(firstMonthly.id)),
    ).toBe(true);

    // Monthly: clave compuesta (instrumentId, yearMonth) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            {
              ...firstMonthly,
              id: "77777777-7777-4777-8777-777777777772",
            },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);
  });

  it("en v2 valida el invariante mensual (closePrice !== null || returnBps !== null) y los rangos de año, returnBps y closePrice", () => {
    const backup = buildValidDemoBackupV2();
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Monthly con closePrice === null y returnBps === null
    const bothNullErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: null, returnBps: null },
        ],
      },
    });
    expect(bothNullErrors.length).toBeGreaterThan(0);
    expect(
      bothNullErrors.some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);

    // Monthly con closePrice inválido ("0" o más de 6 decimales) y returnBps fuera de rango
    const invalidMonthlyValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: "0", returnBps: -10001 },
        ],
      },
    });
    expect(invalidMonthlyValues.length).toBeGreaterThanOrEqual(2);

    // Annual con year y returnBps fuera de rango
    const invalidAnnualValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentAnnualReturns: [
          { ...firstAnnual, year: 1899, returnBps: 1_000_001 },
        ],
      },
    });
    expect(invalidAnnualValues.length).toBeGreaterThanOrEqual(2);

    // Coherencia isBenchmark <-> benchmarkKey
    const firstInstrument = backup.data.analysisInstruments[0];
    if (firstInstrument) {
      const mismatchedBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: "msci_world_eur", isBenchmark: false },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        mismatchedBenchmark.some((e) => e.includes("isBenchmark")),
      ).toBe(true);

      const missingKeyForBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: null, isBenchmark: true },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        missingKeyForBenchmark.some((e) => e.includes("benchmarkKey")),
      ).toBe(true);
    }
  });
});
