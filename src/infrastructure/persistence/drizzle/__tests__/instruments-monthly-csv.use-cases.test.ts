import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ImportInstrumentCsvUseCase,
  UpsertMonthlyReturnsUseCase,
  type ImportInstrumentCsvRepositories,
  type UpsertMonthlyReturnsRepositories,
} from "@/application/use-cases/instruments";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { instrumentMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s29-a";
const USER_B = "user-s29-b";

describe("Casos de uso de series mensuales, CSV y detalle (Spec 13 — S29, SQLite :memory:)", () => {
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

  it("UpsertMonthlyReturns guarda, actualiza, borra deletions atómicamente y hace rollback en fallo; DeleteMonthlyReturn elimina y valida 404", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "iShares Core MSCI World",
      isinOrTicker: "IWDA",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2024-01",
    });
    const etf = await container.useCases.instruments.create.execute(USER_A, {
      name: "iShares Core MSCI World",
      isinOrTicker: "IWDA",
      type: "etf",
      linkedVehicleId: vehicle.id,
    });

    const firstSave =
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        etf.id,
        {
          entries: [
            { yearMonth: "2026-10", closePrice: "220.000", returnBps: 92 },
            { yearMonth: "2026-11", closePrice: "224.255", returnBps: 193 },
            { yearMonth: "2026-12", closePrice: "217.572", returnBps: -298 },
          ],
          deletions: [],
        },
      );

    expect(firstSave).toEqual({
      instrumentId: etf.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    // Actualizar 2026-12 y eliminar 2026-10 atómicamente
    clock.setIso("2026-03-05T12:00:00.000Z");
    const secondSave =
      await container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        etf.id,
        {
          entries: [
            { yearMonth: "2026-12", closePrice: "218.000", returnBps: null },
          ],
          deletions: ["2026-10"],
        },
      );
    expect(secondSave).toEqual({
      instrumentId: etf.id,
      upsertedCount: 1,
      deletedCount: 1,
    });

    const stored =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(stored.map((r) => r.yearMonth)).toEqual(["2026-11", "2026-12"]);
    expect(stored[1]?.closePrice).toBe("218.000");
    expect(stored[1]?.returnBps).toBeNull();
    expect(stored[1]?.source).toBe("manual");

    // Solapamiento entries y deletions -> ValidationError
    await expect(
      container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        etf.id,
        {
          entries: [
            { yearMonth: "2026-11", closePrice: "225.000", returnBps: null },
          ],
          deletions: ["2026-11"],
        },
      ),
    ).rejects.toThrow(ValidationError);

    // Rollback atómico ante fallo tras ejecutar deletions
    const failingUow = new DrizzleUnitOfWork<UpsertMonthlyReturnsRepositories>(
      container.db,
      (tx) => {
        const realInst = new DrizzleAnalysisInstrumentRepository(tx);
        const realMonthly = new DrizzleInstrumentMonthlyReturnRepository(tx);
        return {
          analysisInstruments: {
            findById: (uId, id) => realInst.findById(uId, id),
          },
          instrumentMonthlyReturns: {
            deleteByInstrumentAndYearMonths: (uId, iId, yms) =>
              realMonthly.deleteByInstrumentAndYearMonths(uId, iId, yms),
            upsertMany: async () => {
              throw new Error("Fallo simulado tras deletions mensuales");
            },
          },
        };
      },
    );
    const failingUpsert = new UpsertMonthlyReturnsUseCase(failingUow, clock);
    await expect(
      failingUpsert.execute(USER_A, etf.id, {
        entries: [
          { yearMonth: "2026-09", closePrice: "210.000", returnBps: 50 },
        ],
        deletions: ["2026-11"],
      }),
    ).rejects.toThrow("Fallo simulado tras deletions mensuales");

    // 2026-11 debe seguir intacto tras el rollback
    const afterRollback =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(afterRollback.map((r) => r.yearMonth)).toEqual([
      "2026-11",
      "2026-12",
    ]);

    // DeleteMonthlyReturn
    await container.useCases.instruments.deleteMonthlyReturn.execute(
      USER_A,
      etf.id,
      "2026-11",
    );
    const afterDelete =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        etf.id,
      );
    expect(afterDelete.map((r) => r.yearMonth)).toEqual(["2026-12"]);

    // 404 si ya no existe
    await expect(
      container.useCases.instruments.deleteMonthlyReturn.execute(
        USER_A,
        etf.id,
        "2026-11",
      ),
    ).rejects.toThrow(NotFoundError);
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

  it("GetInstrumentDetail, ListAnalysisInstruments y GetInstrumentComparison reflejan monthlyRecordsCount, Regla 2B, aislamiento userId y borrado en cascada", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard World Cartera",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2024-01",
    });

    const fund = await container.useCases.instruments.create.execute(USER_A, {
      name: "Vanguard World Análisis",
      type: "fund",
      linkedVehicleId: vehicle.id,
    });

    // Insertar 12 meses de 2024 (+1,00% c/u => compuesto 1268 bps) + 2 meses de 2025
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [
          ...Array.from({ length: 12 }, (_, idx) => ({
            yearMonth: `2024-${String(idx + 1).padStart(2, "0")}`,
            closePrice: null,
            returnBps: 100,
          })),
          { yearMonth: "2025-01", closePrice: "100.000", returnBps: 200 },
          { yearMonth: "2025-02", closePrice: "105.000", returnBps: null }, // deriva +500 bps
        ],
        deletions: [],
      },
    );

    // Otro usuario con datos propios (no debe filtrarse)
    const userBVehicle = await container.useCases.vehicles.create.execute(
      USER_B,
      {
        name: "Fondo B",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2024-01",
      },
    );
    const userBFund = await container.useCases.instruments.create.execute(
      USER_B,
      { name: "Fondo B", type: "etf", linkedVehicleId: userBVehicle.id },
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_B,
      userBFund.id,
      {
        entries: [{ yearMonth: "2024-01", closePrice: "50.00", returnBps: 500 }],
        deletions: [],
      },
    );

    // ListAnalysisInstruments refleja monthlyRecordsCount = 14 y firstYear/lastYear = 2024..2025
    const list = await container.useCases.instruments.list.execute(USER_A);
    const listedFund = list.instruments.find((i) => i.id === fund.id);
    expect(listedFund?.monthlyRecordsCount).toBe(14);
    expect(listedFund?.annualYearsCount).toBe(0);
    expect(listedFund?.firstYear).toBe(2024);
    expect(listedFund?.lastYear).toBe(2025);
    expect(listedFund?.linkedVehicleName).toBe("Vanguard World Cartera");

    // GetInstrumentComparison aplica Regla 2B (2024 computed_monthly = 1268 bps)
    const comparison =
      await container.useCases.instruments.getComparison.execute(USER_A, {
        fromYear: 2024,
        toYear: 2025,
      });
    const fundRow = comparison.rows.find((r) => r.instrument.id === fund.id);
    expect(fundRow?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: 1268,
      origin: "computed_monthly",
      source: null,
    });
    expect(fundRow?.cellsByYear["2025"]).toEqual({
      year: 2025,
      returnBps: null,
      origin: "missing",
      source: null,
    });

    // GetInstrumentDetail
    const detail = await container.useCases.instruments.getDetail.execute(
      USER_A,
      fund.id,
    );
    expect(detail.instrument.monthlyRecordsCount).toBe(14);
    expect(detail.instrument.linkedVehicleName).toBe("Vanguard World Cartera");
    expect(detail.availableYears).toEqual([2025, 2024]);
    expect(detail.selectedYear).toBe(2025);
    expect(detail.selectedYearSeries[1]?.effectiveReturnBps).toBe(500);
    expect(detail.selectedYearSeries[1]?.returnOrigin).toBe(
      "derived_from_price",
    );
    expect(detail.summary.yearsWithData).toBe(1);
    expect(detail.summary.cagrBps).toBe(1268);

    // Usuario B no puede leer el detalle del instrumento de Usuario A
    await expect(
      container.useCases.instruments.getDetail.execute(USER_B, fund.id),
    ).rejects.toThrow(NotFoundError);

    // Borrar instrumento limpia también instrument_monthly_returns
    await container.useCases.instruments.remove.execute(USER_A, fund.id);
    const remainingMonthly = await container.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.instrumentId, fund.id));
    expect(remainingMonthly).toHaveLength(0);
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

  it("aplica aislamiento BOLA por userId, 404 NotFoundError y validaciones de borde en todos los casos de uso mensuales y CSV", async () => {
    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Privado A",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2024-01",
    });
    const fundA = await container.useCases.instruments.create.execute(USER_A, {
      name: "Fondo Privado A",
      type: "etf",
      linkedVehicleId: vehicleA.id,
    });
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      USER_A,
      fundA.id,
      {
        entries: [{ yearMonth: "2026-01", closePrice: "100.00", returnBps: 100 }],
        deletions: [],
      },
    );

    const missingId = "00000000-0000-4000-8000-000000000000";
    const validAnnualCsv = "Año;% var.\n2025;+5,00%";

    // BOLA (USER_B -> NotFoundError) y NotFoundError por ID inexistente
    for (const [uId, targetId] of [
      [USER_B, fundA.id],
      [USER_A, missingId],
    ] as const) {
      await expect(
        container.useCases.instruments.upsertMonthlyReturns.execute(
          uId,
          targetId,
          {
            entries: [{ yearMonth: "2026-02", closePrice: "101.00", returnBps: null }],
            deletions: [],
          },
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.instruments.deleteMonthlyReturn.execute(
          uId,
          targetId,
          "2026-01",
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.instruments.previewCsvImport.execute(uId, targetId, {
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: validAnnualCsv,
        }),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.instruments.importCsv.execute(uId, targetId, {
          granularity: "annual",
          conflictPolicy: "overwrite_conflicts",
          csvContent: validAnnualCsv,
        }),
      ).rejects.toThrow(NotFoundError);
    }

    // Validaciones de borde: yearMonth duplicado, año fuera de rango y query.year inválido
    await expect(
      container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        fundA.id,
        {
          entries: [
            { yearMonth: "2026-03", closePrice: "101.00", returnBps: null },
            { yearMonth: "2026-03", closePrice: "102.00", returnBps: null },
          ],
          deletions: [],
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.instruments.upsertMonthlyReturns.execute(
        USER_A,
        fundA.id,
        {
          entries: [],
          deletions: ["1899-12"],
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.instruments.deleteMonthlyReturn.execute(
        USER_A,
        fundA.id,
        "2101-01",
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.instruments.getDetail.execute(USER_A, fundA.id, {
        year: 1899,
      }),
    ).rejects.toThrow(ValidationError);
  });
});
