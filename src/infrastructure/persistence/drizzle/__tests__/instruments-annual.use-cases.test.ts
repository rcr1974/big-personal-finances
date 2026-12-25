import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { ZodError } from "zod";
import {
  UpsertAnnualReturnsByYearUseCase,
  UpsertAnnualReturnsUseCase,
  type UpsertAnnualReturnsByYearRepositories,
  type UpsertAnnualReturnsRepositories,
} from "@/application/use-cases/instruments";
import {
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s26-a";
const USER_B = "user-s26-b";

describe("Casos de uso de Rentabilidades Anuales y Comparador de Análisis (SQLite :memory:)", () => {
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

  it("UpsertAnnualReturns guarda manuales, sobrescribe semilla pasando source a manual, elimina deletions atómicamente y hace rollback en fallo", async () => {
    const benchmark =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const fund = await container.useCases.instruments.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      type: "fund",
      linkedVehicleId: vehicle.id,
    });

    // 1. Insertar años en fondo propio
    const firstSave =
      await container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2023, returnBps: 1948 },
            { year: 2024, returnBps: 2641 },
            { year: 2025, returnBps: 662 },
          ],
          deletions: [],
        },
      );
    expect(firstSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    // 2. Actualizar 2025 y borrar 2023 en la misma operación atómica
    clock.setIso("2026-03-05T09:00:00.000Z");
    const secondSave =
      await container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2025, returnBps: 700 }],
          deletions: [2023],
        },
      );
    expect(secondSave).toEqual({
      instrumentId: fund.id,
      upsertedCount: 1,
      deletedCount: 1,
    });

    const fundAnnuals =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(fundAnnuals.map((r) => [r.year, r.returnBps, r.source])).toEqual([
      [2024, 2641, "manual"],
      [2025, 700, "manual"],
    ]);

    // 3. Sobrescribir año de semilla en MSCI World cambia source a "manual"
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      benchmark.id,
      {
        entries: [{ year: 2025, returnBps: 680 }],
        deletions: [],
      },
    );
    const msci2025 =
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2025,
      );
    expect(msci2025?.returnBps).toBe(680);
    expect(msci2025?.source).toBe("manual");
    expect(msci2025?.updatedAt).toBe("2026-03-05T09:00:00.000Z");

    // 4. Validaciones y aislamiento por usuario
    await expect(
      container.useCases.instruments.upsertAnnualReturns.execute(
        USER_B,
        fund.id,
        { entries: [{ year: 2025, returnBps: 100 }], deletions: [] },
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [
            { year: 2025, returnBps: 100 },
            { year: 2025, returnBps: 200 },
          ],
          deletions: [],
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        {
          entries: [{ year: 2024, returnBps: 100 }],
          deletions: [2024],
        },
      ),
    ).rejects.toThrow(ValidationError);

    // Validación Zod directa en caso de uso: límite máximo de 200 entradas
    const tooManyEntries = Array.from({ length: 201 }, (_, idx) => ({
      year: 1900 + idx,
      returnBps: 100,
    }));
    await expect(
      container.useCases.instruments.upsertAnnualReturns.execute(
        USER_A,
        fund.id,
        { entries: tooManyEntries, deletions: [] },
      ),
    ).rejects.toThrow(ZodError);

    // 5. Rollback real en UnitOfWork si falla upsertMany tras deleteByInstrumentAndYears
    const failingUow = new DrizzleUnitOfWork<UpsertAnnualReturnsRepositories>(
      container.db,
      (tx) => {
        const realReturns = new DrizzleInstrumentAnnualReturnRepository(tx);
        return {
          analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
          instrumentAnnualReturns: {
            deleteByInstrumentAndYears: (uId, instId, years) =>
              realReturns.deleteByInstrumentAndYears(uId, instId, years),
            upsertMany: async () => {
              throw new Error("Fallo controlado en upsertMany");
            },
          },
        };
      },
    );
    const failingUseCase = new UpsertAnnualReturnsUseCase(failingUow, clock);
    await expect(
      failingUseCase.execute(USER_A, fund.id, {
        entries: [{ year: 2026, returnBps: 500 }],
        deletions: [2024],
      }),
    ).rejects.toThrow("Fallo controlado en upsertMany");

    // El borrado de 2024 debe haberse revertido por el rollback SQLite
    const afterRollback =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(afterRollback.map((r) => r.year)).toEqual([2024, 2025]);
  });

  it("UpsertAnnualReturnsByYear guarda un año multi-instrumento atómicamente y evita escrituras parciales si falta un instrumentId o falla la transacción", async () => {
    const benchmark =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );
    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo A",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const vehicleB = await container.useCases.vehicles.create.execute(USER_B, {
      name: "Fondo Otro Usuario",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const fundA = await container.useCases.instruments.create.execute(USER_A, {
      name: "Fondo A",
      type: "fund",
      linkedVehicleId: vehicleA.id,
    });
    const fundB = await container.useCases.instruments.create.execute(USER_B, {
      name: "Fondo Otro Usuario",
      type: "fund",
      linkedVehicleId: vehicleB.id,
    });

    // 1. Si un instrumentId no existe -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.instruments.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: benchmark.id, returnBps: 1120 },
          {
            instrumentId: "99999999-9999-4999-8999-999999999999",
            returnBps: 900,
          },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2026,
      ),
    ).toBeNull();

    // 2. Si un instrumentId pertenece a otro usuario -> NotFoundError y 0 escrituras parciales
    await expect(
      container.useCases.instruments.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1050 },
          { instrumentId: fundB.id, returnBps: 900 },
        ],
      }),
    ).rejects.toThrow(NotFoundError);

    expect(
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        fundA.id,
        2026,
      ),
    ).toBeNull();

    // 3. Duplicado de instrumentId -> ValidationError
    await expect(
      container.useCases.instruments.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [
          { instrumentId: fundA.id, returnBps: 1000 },
          { instrumentId: fundA.id, returnBps: 1100 },
        ],
      }),
    ).rejects.toThrow(ValidationError);

    // 3b. Validación Zod directa en caso de uso: instrumentId no UUID
    await expect(
      container.useCases.instruments.upsertAnnualReturnsByYear.execute(USER_A, {
        year: 2026,
        entries: [{ instrumentId: "no-es-uuid", returnBps: 100 }],
      }),
    ).rejects.toThrow(ZodError);

    // 4. Batch válido -> guarda todos los instrumentos en el mismo año
    const saved =
      await container.useCases.instruments.upsertAnnualReturnsByYear.execute(
        USER_A,
        {
          year: 2026,
          entries: [
            { instrumentId: benchmark.id, returnBps: 1120 },
            { instrumentId: fundA.id, returnBps: 1085 },
          ],
        },
      );
    expect(saved).toEqual({ year: 2026, upsertedCount: 2 });

    const msci2026 =
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2026,
      );
    const fund2026 =
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        fundA.id,
        2026,
      );
    expect(msci2026?.returnBps).toBe(1120);
    expect(msci2026?.source).toBe("manual");
    expect(fund2026?.returnBps).toBe(1085);
    expect(fund2026?.source).toBe("manual");

    // 5. Rollback real en UnitOfWork ante error a mitad de upsertMany
    const failingUow =
      new DrizzleUnitOfWork<UpsertAnnualReturnsByYearRepositories>(
        container.db,
        (tx) => {
          const realReturns = new DrizzleInstrumentAnnualReturnRepository(tx);
          return {
            analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
            instrumentAnnualReturns: {
              upsertMany: async (uId, entries) => {
                const first = entries[0];
                if (first !== undefined) {
                  await realReturns.upsert(uId, first);
                }
                throw new Error("Fallo controlado a mitad de batch anual");
              },
            },
          };
        },
      );
    const failingBatchUseCase = new UpsertAnnualReturnsByYearUseCase(
      failingUow,
      clock,
    );
    await expect(
      failingBatchUseCase.execute(USER_A, {
        year: 2027,
        entries: [
          { instrumentId: benchmark.id, returnBps: 500 },
          { instrumentId: fundA.id, returnBps: 600 },
        ],
      }),
    ).rejects.toThrow("Fallo controlado a mitad de batch anual");

    expect(
      await container.repositories.instrumentAnnualReturns.findByInstrumentAndYear(
        USER_A,
        benchmark.id,
        2027,
      ),
    ).toBeNull();
  });

  it("DeleteAnnualReturn elimina un año existente y lanza 404 si falta el instrumento, el año o pertenece a otro usuario", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Borrable",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const fund = await container.useCases.instruments.create.execute(USER_A, {
      name: "Fondo Borrable",
      type: "fund",
      linkedVehicleId: vehicle.id,
    });

    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      fund.id,
      {
        entries: [
          { year: 2024, returnBps: 1500 },
          { year: 2025, returnBps: 800 },
        ],
        deletions: [],
      },
    );

    await expect(
      container.useCases.instruments.deleteAnnualReturn.execute(
        USER_B,
        fund.id,
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.deleteAnnualReturn.execute(
        USER_A,
        "99999999-9999-4999-8999-999999999999",
        2024,
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.deleteAnnualReturn.execute(
        USER_A,
        fund.id,
        2020,
      ),
    ).rejects.toThrow(NotFoundError);

    await container.useCases.instruments.deleteAnnualReturn.execute(
      USER_A,
      fund.id,
      2024,
    );

    const remaining =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        fund.id,
      );
    expect(remaining.map((r) => r.year)).toEqual([2025]);
  });

  it("GetInstrumentComparison garantiza MSCI World, aplica filtros fromYear/toYear y onlyCommonYears y aísla por usuario", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fidelity MSCI World",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const fidelity = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Fidelity MSCI World Index",
        isinOrTicker: "IE00BYX5NX33",
        type: "fund",
        linkedVehicleId: vehicle.id,
      },
    );
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_A,
      fidelity.id,
      {
        entries: [
          { year: 2023, returnBps: 1948 },
          { year: 2024, returnBps: 2641 },
          { year: 2025, returnBps: 662 },
        ],
        deletions: [],
      },
    );

    // Datos de otro usuario que no deben interferir
    const otherUserVehicle = await container.useCases.vehicles.create.execute(
      USER_B,
      {
        name: "Fondo Ajeno",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2026-01",
      },
    );
    const otherUserFund = await container.useCases.instruments.create.execute(
      USER_B,
      {
        name: "Fondo Ajeno",
        type: "etf",
        linkedVehicleId: otherUserVehicle.id,
      },
    );
    await container.useCases.instruments.upsertAnnualReturns.execute(
      USER_B,
      otherUserFund.id,
      {
        entries: [{ year: 2030, returnBps: 5000 }],
        deletions: [],
      },
    );

    const comparisonAll =
      await container.useCases.instruments.getComparison.execute(USER_A, {
        fromYear: 2022,
        toYear: 2025,
        onlyCommonYears: false,
      });

    expect(comparisonAll.availableMinYear).toBe(2001);
    expect(comparisonAll.availableMaxYear).toBe(2025);
    expect(comparisonAll.years).toEqual([2022, 2023, 2024, 2025]);
    expect(comparisonAll.onlyCommonYears).toBe(false);
    expect(comparisonAll.commonYearsCount).toBe(3); // 2023, 2024, 2025
    expect(comparisonAll.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Fidelity MSCI World Index",
    ]);

    const msciRowAll = comparisonAll.rows[0];
    const fidelityRowAll = comparisonAll.rows[1];
    expect(msciRowAll?.summary.yearsWithData).toBe(4);
    expect(fidelityRowAll?.instrument.linkedVehicleName).toBe(
      "Fidelity MSCI World",
    );
    expect(fidelityRowAll?.cellsByYear["2022"]).toEqual({
      year: 2022,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(fidelityRowAll?.base100ByYear["2022"]).toBeNull();
    expect(fidelityRowAll?.base100ByYear["2023"]).toBe(119.48);
    expect(fidelityRowAll?.summary.yearsWithData).toBe(3);

    // Con onlyCommonYears=true, MSCI World calcula métricas solo sobre 2023–2025
    const comparisonCommon =
      await container.useCases.instruments.getComparison.execute(USER_A, {
        fromYear: 2022,
        toYear: 2025,
        onlyCommonYears: true,
      });
    expect(comparisonCommon.onlyCommonYears).toBe(true);
    expect(comparisonCommon.commonYearsCount).toBe(3);
    expect(comparisonCommon.rows[0]?.summary.yearsWithData).toBe(3);
    expect(comparisonCommon.rows[0]?.summary.worstYear).toEqual({
      year: 2025,
      returnBps: 677,
    });
    expect(comparisonCommon.rows[0]?.summary.positiveYearsRatio).toBe(1);
  });
});
