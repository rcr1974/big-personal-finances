import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ImportInstrumentCsvUseCase,
  type ImportInstrumentCsvRepositories,
} from "@/application/use-cases/instruments";
import { ValidationError } from "@/domain/errors/DomainError";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s29-a";

describe("Casos de uso de Importación CSV Mensual y Anual de Análisis (S29)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("PreviewInstrumentCsvImport autodetecta Investing.com ES sin escribir en BD y clasifica new, overwrite, skipped, ignored_empty y error", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard FTSE All-World",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2024-01",
    });
    const etf = await container.useCases.instruments.create.execute(USER_A, {
      name: "Vanguard FTSE All-World",
      type: "etf",
      linkedVehicleId: vehicle.id,
    });

    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      etf.id,
      {
        entries: [
          { yearMonth: "2026-11", closePrice: "224.000", returnBps: 180 },
        ],
        deletions: [],
      },
    );

    const investingCsv = [
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
      '"Dic 2026","217,572","224,100","225,000","216,200","-2,98%"',
      '"Nov 2026","224,255","220,000","226,400","219,500","+1,93%"',
      '"Oct 2026","-","","","","N/D"',
    ].join("\n");

    const previewOverwrite =
      await container.useCases.instruments.previewCsvImport.execute(
        USER_A,
        etf.id,
        {
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: investingCsv,
        },
      );

    expect(previewOverwrite.isValid).toBe(true);
    expect(previewOverwrite.detectedFormat).toBe("investing_monthly");
    expect(previewOverwrite.detectedGranularity).toBe("monthly");
    expect(previewOverwrite.totalDataRows).toBe(3);
    expect(previewOverwrite.validCount).toBe(2);
    expect(previewOverwrite.newCount).toBe(1);
    expect(previewOverwrite.overwriteCount).toBe(1);
    expect(previewOverwrite.skippedCount).toBe(0);
    expect(previewOverwrite.ignoredEmptyCount).toBe(1);
    expect(previewOverwrite.errorCount).toBe(0);
    expect(previewOverwrite.rows[0]?.status).toBe("new");
    expect(previewOverwrite.rows[1]?.status).toBe("overwrite");
    expect(previewOverwrite.rows[1]?.existingSource).toBe("manual");
    expect(previewOverwrite.rows[2]?.status).toBe("ignored_empty");

    // Política skip_conflicts marca 2026-11 como skipped
    const previewSkip =
      await container.useCases.instruments.previewCsvImport.execute(
        USER_A,
        etf.id,
        {
          granularity: "auto",
          conflictPolicy: "skip_conflicts",
          csvContent: investingCsv,
        },
      );
    expect(previewSkip.newCount).toBe(1);
    expect(previewSkip.overwriteCount).toBe(0);
    expect(previewSkip.skippedCount).toBe(1);
    expect(previewSkip.rows[1]?.status).toBe("skipped");
    expect(previewSkip.rows[1]?.existingSource).toBe("manual");

    // Verificar que preview NO ha escrito nada en BD (solo sigue existiendo 2026-11 manual)
    const rowsInDb =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(rowsInDb).toHaveLength(1);
    expect(rowsInDb[0]?.closePrice).toBe("224.000");
  });

  it("ImportInstrumentCsv aplica skip_conflicts, overwrite_conflicts y replace_all de forma atómica con rollback ante fallo", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Global",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2024-01",
    });
    const etf = await container.useCases.instruments.create.execute(USER_A, {
      name: "ETF Global",
      type: "etf",
      linkedVehicleId: vehicle.id,
    });

    // Datos iniciales: 1 anual explícito (2023) y 2 mensuales manuales (2026-10 y 2026-11)
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      etf.id,
      {
        entries: [{ year: 2023, returnBps: 1850 }],
        deletions: [],
      },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      etf.id,
      {
        entries: [
          { yearMonth: "2026-10", closePrice: "220.000", returnBps: 90 },
          { yearMonth: "2026-11", closePrice: "224.000", returnBps: 180 },
        ],
        deletions: [],
      },
    );

    const csv = [
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
      '"Dic 2026","217,572","224,100","225,000","216,200","-2,98%"',
      '"Nov 2026","224,255","220,000","226,400","219,500","+1,93%"',
      '"Sep 2026","-","","","","N/D"',
    ].join("\n");

    // 1. skip_conflicts: inserta 2026-12, omite 2026-11, ignora 2026-09
    const skipRes = await container.useCases.instruments.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "skip_conflicts",
        csvContent: csv,
      },
    );
    expect(skipRes).toEqual({
      importedCount: 1,
      skippedCount: 1,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    });

    let stored =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(stored.find((r) => r.yearMonth === "2026-11")?.closePrice).toBe(
      "224.000",
    );
    expect(stored.find((r) => r.yearMonth === "2026-12")?.source).toBe("csv");

    // 2. overwrite_conflicts: sobrescribe 2026-11 y 2026-12, conserva 2026-10
    const overwriteRes = await container.useCases.instruments.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "overwrite_conflicts",
        csvContent: csv,
      },
    );
    expect(overwriteRes).toEqual({
      importedCount: 2,
      skippedCount: 0,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    });

    stored =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(stored.map((r) => r.yearMonth)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(stored.find((r) => r.yearMonth === "2026-11")?.closePrice).toBe(
      "224.255",
    );
    expect(stored.find((r) => r.yearMonth === "2026-11")?.source).toBe("csv");

    // 3. Rollback atómico en replace_all si falla upsertMany tras deleteByInstrument
    const failingImportUow =
      new DrizzleUnitOfWork<ImportInstrumentCsvRepositories>(
        container.db,
        (tx) => {
          const realInst = new DrizzleAnalysisInstrumentRepository(tx);
          const realAnnual = new DrizzleInstrumentAnnualReturnRepository(tx);
          const realMonthly = new DrizzleInstrumentMonthlyReturnRepository(tx);
          return {
            analysisInstruments: {
              findById: (uId, id) => realInst.findById(uId, id),
            },
            instrumentAnnualReturns: {
              findByInstrument: (uId, iId) =>
                realAnnual.findByInstrument(uId, iId),
              upsertMany: (uId, items) => realAnnual.upsertMany(uId, items),
              deleteByInstrument: (uId, iId) =>
                realAnnual.deleteByInstrument(uId, iId),
            },
            instrumentMonthlyReturns: {
              findByInstrument: (uId, iId) =>
                realMonthly.findByInstrument(uId, iId),
              deleteByInstrument: (uId, iId) =>
                realMonthly.deleteByInstrument(uId, iId),
              upsertMany: async () => {
                throw new Error("Fallo simulado en replace_all mensual");
              },
            },
          };
        },
      );
    const failingImport = new ImportInstrumentCsvUseCase(
      failingImportUow,
      clock,
    );
    await expect(
      failingImport.execute(USER_A, etf.id, {
        granularity: "monthly",
        conflictPolicy: "replace_all",
        csvContent: csv,
      }),
    ).rejects.toThrow("Fallo simulado en replace_all mensual");

    // Los 3 registros mensuales anteriores deben seguir intactos tras el rollback
    stored =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(stored.map((r) => r.yearMonth)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);

    // 4. replace_all real: borra 2026-10 (no está en el CSV), inserta 2026-11 y 2026-12, y NO toca el anual 2023
    const replaceRes = await container.useCases.instruments.importCsv.execute(
      USER_A,
      etf.id,
      {
        granularity: "monthly",
        conflictPolicy: "replace_all",
        csvContent: csv,
      },
    );
    expect(replaceRes).toEqual({
      importedCount: 2,
      skippedCount: 0,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    });

    stored =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(stored.map((r) => r.yearMonth)).toEqual(["2026-11", "2026-12"]);

    const annualsAfterMonthlyReplace =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(annualsAfterMonthlyReplace).toHaveLength(1);
    expect(annualsAfterMonthlyReplace[0]?.year).toBe(2023);
  });

  it("PreviewInstrumentCsvImport e ImportInstrumentCsv soportan granularidad anual (skip/overwrite/replace_all + rollback) y rechazan CSV con errores o 0 filas válidas", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Anual CSV",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2024-01",
    });
    const fund = await container.useCases.instruments.create.execute(USER_A, {
      name: "Fondo Anual CSV",
      type: "fund",
      linkedVehicleId: vehicle.id,
    });

    // Datos previos: 2 anuales manuales (2022, 2023) y 1 mensual (2026-01, no debe borrarse en replace_all anual)
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [
          { year: 2022, returnBps: -1200 },
          { year: 2023, returnBps: 1500 },
        ],
        deletions: [],
      },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [{ yearMonth: "2026-01", closePrice: "100.00", returnBps: 100 }],
        deletions: [],
      },
    );

    const annualCsv = [
      "Año;% var.",
      "2023;+16,50%",
      "2024;+24,10%",
      "2025;N/D",
    ].join("\n");

    const preview =
      await container.useCases.instruments.previewCsvImport.execute(
        USER_A,
        fund.id,
        {
          granularity: "auto",
          conflictPolicy: "skip_conflicts",
          csvContent: annualCsv,
        },
      );
    expect(preview.isValid).toBe(true);
    expect(preview.detectedFormat).toBe("annual");
    expect(preview.detectedGranularity).toBe("annual");
    expect(preview.newCount).toBe(1);
    expect(preview.skippedCount).toBe(1);
    expect(preview.ignoredEmptyCount).toBe(1);

    // 1. skip_conflicts anual: añade 2024, mantiene 2023 manual
    const skipAnnual = await container.useCases.instruments.importCsv.execute(
      USER_A,
      fund.id,
      {
        granularity: "annual",
        conflictPolicy: "skip_conflicts",
        csvContent: annualCsv,
      },
    );
    expect(skipAnnual).toEqual({
      importedCount: 1,
      skippedCount: 1,
      ignoredEmptyCount: 1,
      granularity: "annual",
    });
    let annuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(annuals.find((a) => a.year === 2023)?.returnBps).toBe(1500);
    expect(annuals.find((a) => a.year === 2024)?.source).toBe("csv");

    // 2. overwrite_conflicts anual: sobrescribe 2023 a +1650 bps y conserva 2022
    await container.useCases.instruments.importCsv.execute(USER_A, fund.id, {
      granularity: "annual",
      conflictPolicy: "overwrite_conflicts",
      csvContent: annualCsv,
    });
    annuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(annuals.map((a) => a.year)).toEqual([2022, 2023, 2024]);
    expect(annuals.find((a) => a.year === 2023)?.returnBps).toBe(1650);

    // 3. Rollback atómico en replace_all anual si falla upsertMany tras deleteByInstrument
    const failingAnnualUow =
      new DrizzleUnitOfWork<ImportInstrumentCsvRepositories>(
        container.db,
        (tx) => {
          const realInst = new DrizzleAnalysisInstrumentRepository(tx);
          const realAnnual = new DrizzleInstrumentAnnualReturnRepository(tx);
          const realMonthly = new DrizzleInstrumentMonthlyReturnRepository(tx);
          return {
            analysisInstruments: {
              findById: (uId, id) => realInst.findById(uId, id),
            },
            instrumentAnnualReturns: {
              findByInstrument: (uId, iId) =>
                realAnnual.findByInstrument(uId, iId),
              deleteByInstrument: (uId, iId) =>
                realAnnual.deleteByInstrument(uId, iId),
              upsertMany: async () => {
                throw new Error("Fallo simulado en replace_all anual");
              },
            },
            instrumentMonthlyReturns: {
              findByInstrument: (uId, iId) =>
                realMonthly.findByInstrument(uId, iId),
              upsertMany: (uId, items) => realMonthly.upsertMany(uId, items),
              deleteByInstrument: (uId, iId) =>
                realMonthly.deleteByInstrument(uId, iId),
            },
          };
        },
      );
    const failingAnnualImport = new ImportInstrumentCsvUseCase(
      failingAnnualUow,
      clock,
    );
    await expect(
      failingAnnualImport.execute(USER_A, fund.id, {
        granularity: "annual",
        conflictPolicy: "replace_all",
        csvContent: annualCsv,
      }),
    ).rejects.toThrow("Fallo simulado en replace_all anual");

    annuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(annuals.map((a) => a.year)).toEqual([2022, 2023, 2024]);

    // 4. replace_all anual real: elimina 2022, conserva 2023-2024 y NO borra mensuales
    await container.useCases.instruments.importCsv.execute(USER_A, fund.id, {
      granularity: "annual",
      conflictPolicy: "replace_all",
      csvContent: annualCsv,
    });
    annuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(annuals.map((a) => a.year)).toEqual([2023, 2024]);
    const monthlyUntouched =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(monthlyUntouched).toHaveLength(1);

    // 5. Rechaza CSV con errores bloqueantes y CSV con solo filas N/D (0 válidas)
    await expect(
      container.useCases.instruments.importCsv.execute(USER_A, fund.id, {
        granularity: "annual",
        conflictPolicy: "overwrite_conflicts",
        csvContent: "Año;% var.\n2024;no-valido",
      }),
    ).rejects.toThrow(ValidationError);

    const allEmptyPreview =
      await container.useCases.instruments.previewCsvImport.execute(
        USER_A,
        fund.id,
        {
          granularity: "annual",
          conflictPolicy: "overwrite_conflicts",
          csvContent: "Año;% var.\n2024;N/D",
        },
      );
    expect(allEmptyPreview.isValid).toBe(false);
    expect(allEmptyPreview.validCount).toBe(0);
    expect(allEmptyPreview.ignoredEmptyCount).toBe(1);

    await expect(
      container.useCases.instruments.importCsv.execute(USER_A, fund.id, {
        granularity: "annual",
        conflictPolicy: "overwrite_conflicts",
        csvContent: "Año;% var.\n2024;N/D",
      }),
    ).rejects.toThrow(ValidationError);
  });
});
