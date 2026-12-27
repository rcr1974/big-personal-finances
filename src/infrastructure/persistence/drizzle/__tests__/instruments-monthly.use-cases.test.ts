import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  UpsertMonthlyReturnsUseCase,
  type UpsertMonthlyReturnsRepositories,
} from "@/application/use-cases/instruments";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { instrumentMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s29-a";
const USER_B = "user-s29-b";

describe("Casos de uso de Series Mensuales, Detalle y Aislamiento de Análisis (S29)", () => {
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
    ).rejects.toThrow(ZodError);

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
