import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  DeleteAnalysisInstrumentUseCase,
  EnsureDefaultBenchmarkUseCase,
  UpsertAnnualReturnsByYearUseCase,
  UpsertAnnualReturnsUseCase,
  type DeleteAnalysisInstrumentRepositories,
  type EnsureDefaultBenchmarkRepositories,
  type UpsertAnnualReturnsByYearRepositories,
  type UpsertAnnualReturnsRepositories,
} from "@/application/use-cases/instruments";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import {
  analysisInstruments,
  instrumentAnnualReturns,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s26-a";
const USER_B = "user-s26-b";

describe("Casos de uso de Instrumentos de Análisis (SQLite :memory: con migraciones reales)", () => {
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

  it("EnsureDefaultBenchmark siembra MSCI World EUR (2001–2025) de forma idempotente, aislada por usuario y con rollback real en UnitOfWork", async () => {
    const first =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );
    const second =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );

    expect(second.id).toBe(first.id);
    expect(first.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(first.isBenchmark).toBe(true);
    expect(first.name).toBe("MSCI World (EUR, Acumulación)");
    expect(first.isinOrTicker).toBe("NDDUWI · Índice neto EUR");

    const annualsA =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        first.id,
      );
    expect(annualsA).toHaveLength(25);
    expect(annualsA[0]?.year).toBe(2001);
    expect(annualsA[0]?.returnBps).toBe(-1218);
    expect(annualsA[24]?.year).toBe(2025);
    expect(annualsA[24]?.returnBps).toBe(677);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_A),
    ).toBe(25);

    // Aislamiento por usuario: USER_B obtiene su propia semilla independiente
    const benchB =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_B,
      );
    expect(benchB.id).not.toBe(first.id);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_B),
    ).toBe(25);

    // Rollback real en UnitOfWork si falla la inserción de las rentabilidades anuales
    const failingUser = "user-s26-rollback";
    const failingUow = new DrizzleUnitOfWork<EnsureDefaultBenchmarkRepositories>(
      container.db,
      (tx) => ({
        analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
        instrumentAnnualReturns: {
          insertMany: async () => {
            throw new Error("Fallo controlado al insertar anuales MSCI World");
          },
        },
      }),
    );

    const failingUseCase = new EnsureDefaultBenchmarkUseCase(failingUow, clock);
    await expect(failingUseCase.execute(failingUser)).rejects.toThrow(
      "Fallo controlado al insertar anuales MSCI World",
    );

    expect(
      await container.repositories.analysisInstruments.countByUser(failingUser),
    ).toBe(0);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(
        failingUser,
      ),
    ).toBe(0);
  });

  it("ListAnalysisInstruments garantiza MSCI World primero, ordena alfabéticamente el resto y resuelve linkedVehicleName incluso si el vehículo está archivado", async () => {
    const activeVehicle = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      },
    );

    const archivedVehicle = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "ETF Archivado",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2026-01",
      },
    );
    await container.useCases.vehicles.archive.execute(
      USER_A,
      archivedVehicle.id,
    );

    await container.useCases.instruments.create.execute(USER_A, {
      name: "Zeta Fondo",
      type: "fund",
      linkedVehicleId: activeVehicle.id,
    });
    await container.useCases.instruments.create.execute(USER_A, {
      name: "Álfa ETF",
      isinOrTicker: "IE00B4L5Y983",
      type: "etf",
      linkedVehicleId: archivedVehicle.id,
      notes: "ETF seguimiento",
    });

    // Instrumento de otro usuario (índice propio) que nunca debe filtrarse en USER_A
    await container.useCases.instruments.create.execute(USER_B, {
      name: "Ajeno Índice",
      type: "index",
    });

    const list = await container.useCases.instruments.list.execute(USER_A);

    expect(list.instruments.map((i) => i.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Álfa ETF",
      "Zeta Fondo",
    ]);

    const msci = list.instruments[0];
    expect(msci?.isBenchmark).toBe(true);
    expect(msci?.benchmarkKey).toBe("msci_world_eur");
    expect(msci?.annualYearsCount).toBe(25);
    expect(msci?.monthlyRecordsCount).toBe(0);
    expect(msci?.firstYear).toBe(2001);
    expect(msci?.lastYear).toBe(2025);
    expect(msci?.linkedVehicleId).toBeNull();
    expect(msci?.linkedVehicleName).toBeNull();

    const alfa = list.instruments[1];
    expect(alfa?.linkedVehicleId).toBe(archivedVehicle.id);
    expect(alfa?.linkedVehicleName).toBe("ETF Archivado");
    expect(alfa?.annualYearsCount).toBe(0);
    expect(alfa?.monthlyRecordsCount).toBe(0);
    expect(alfa?.firstYear).toBeNull();
    expect(alfa?.lastYear).toBeNull();

    const zeta = list.instruments[2];
    expect(zeta?.linkedVehicleId).toBe(activeVehicle.id);
    expect(zeta?.linkedVehicleName).toBe("Vanguard Global Stock");
  });

  it("CreateAnalysisInstrument y UpdateAnalysisInstrument acotan /analysis a vehículos de Cartera (400/404/409) e índices propios (Spec 14)", async () => {
    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Cartera A",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const vehicleA2 = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Cartera A2",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const vehicleB = await container.useCases.vehicles.create.execute(USER_B, {
      name: "Fondo Cartera B",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    // 1. No-índice sin linkedVehicleId -> ValidationError (400)
    await expect(
      container.useCases.instruments.create.execute(USER_A, {
        name: "Sin vehículo",
        type: "fund",
      }),
    ).rejects.toThrow(ValidationError);

    // 2. Índice con linkedVehicleId informado -> ValidationError (400)
    await expect(
      container.useCases.instruments.create.execute(USER_A, {
        name: "Índice mal vinculado",
        type: "index",
        linkedVehicleId: vehicleA.id,
      }),
    ).rejects.toThrow(ValidationError);

    // 3. Vehículo inexistente o de otro usuario -> NotFoundError (404)
    await expect(
      container.useCases.instruments.create.execute(USER_A, {
        name: "Con vínculo inexistente",
        type: "fund",
        linkedVehicleId: "99999999-9999-4999-8999-999999999999",
      }),
    ).rejects.toThrow(NotFoundError);

    await expect(
      container.useCases.instruments.create.execute(USER_A, {
        name: "Con vínculo ajeno",
        type: "fund",
        linkedVehicleId: vehicleB.id,
      }),
    ).rejects.toThrow(NotFoundError);

    // 4. Alta válida vinculada a vehicleA
    const created = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Fondo Global",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        linkedVehicleId: vehicleA.id,
        notes: "Nota inicial",
      },
    );
    expect(created.linkedVehicleId).toBe(vehicleA.id);
    expect(created.linkedVehicleName).toBe("Fondo Cartera A");

    // 5. Duplicar linkedVehicleId para otro análisis del mismo usuario -> ConflictError (409)
    await expect(
      container.useCases.instruments.create.execute(USER_A, {
        name: "Fondo Duplicado",
        type: "fund",
        linkedVehicleId: vehicleA.id,
      }),
    ).rejects.toThrow(ConflictError);

    // 6. Índice personalizado (type = "index", linkedVehicleId = null) -> válido y eliminable
    const customIndex = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "S&P 500 EUR",
        isinOrTicker: "SPX",
        type: "index",
      },
    );
    expect(customIndex.type).toBe("index");
    expect(customIndex.linkedVehicleId).toBeNull();
    expect(customIndex.isBenchmark).toBe(false);
    expect(customIndex.benchmarkKey).toBeNull();

    // Update: desvincular no-índice -> ValidationError (400)
    await expect(
      container.useCases.instruments.update.execute(USER_A, created.id, {
        linkedVehicleId: null,
      }),
    ).rejects.toThrow(ValidationError);

    // Update: vincular índice a vehículo -> ValidationError (400)
    await expect(
      container.useCases.instruments.update.execute(USER_A, customIndex.id, {
        linkedVehicleId: vehicleA2.id,
      }),
    ).rejects.toThrow(ValidationError);

    // Update: cambiar a vehicleA2 libre -> válido
    clock.setIso("2026-03-08T12:00:00.000Z");
    const updated = await container.useCases.instruments.update.execute(
      USER_A,
      created.id,
      {
        name: "Fondo Global Editado",
        linkedVehicleId: vehicleA2.id,
        notes: "",
      },
    );
    expect(updated.name).toBe("Fondo Global Editado");
    expect(updated.linkedVehicleId).toBe(vehicleA2.id);
    expect(updated.linkedVehicleName).toBe("ETF Cartera A2");
    expect(updated.notes).toBeNull();
    expect(updated.updatedAt).toBe("2026-03-08T12:00:00.000Z");

    // Crear segundo instrumento en vehicleA y comprobar conflicto al reasignar -> 409
    const secondInst = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Segundo Análisis",
        type: "fund",
        linkedVehicleId: vehicleA.id,
      },
    );
    await expect(
      container.useCases.instruments.update.execute(USER_A, secondInst.id, {
        linkedVehicleId: vehicleA2.id,
      }),
    ).rejects.toThrow(ConflictError);

    // Actualizar con linkedVehicleId inexistente -> NotFoundError
    await expect(
      container.useCases.instruments.update.execute(USER_A, created.id, {
        linkedVehicleId: "99999999-9999-4999-8999-999999999999",
      }),
    ).rejects.toThrow(NotFoundError);

    // Benchmark del sistema no puede cambiar de tipo -> ValidationError
    const sysBench =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );
    await expect(
      container.useCases.instruments.update.execute(USER_A, sysBench.id, {
        type: "etf",
        linkedVehicleId: vehicleA.id,
      }),
    ).rejects.toThrow(ValidationError);

    // Índice personalizado SÍ puede eliminarse
    await container.useCases.instruments.remove.execute(USER_A, customIndex.id);
    expect(
      await container.repositories.analysisInstruments.findById(
        USER_A,
        customIndex.id,
      ),
    ).toBeNull();

    // Aislamiento por usuario
    await expect(
      container.useCases.instruments.update.execute(USER_B, created.id, {
        name: "Intrusión",
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it("DeleteAnalysisInstrument bloquea borrado de MSCI World (ConflictError), borra instrumento y anuales en cascada y sobrevive ON DELETE SET NULL al borrar vehículo vinculado", async () => {
    const benchmark =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        USER_A,
      );

    await expect(
      container.useCases.instruments.remove.execute(USER_A, benchmark.id),
    ).rejects.toThrow(ConflictError);

    // Crear vehículo sin historial e instrumento vinculado
    const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vehículo Efímero",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    const linked = await container.useCases.instruments.create.execute(USER_A, {
      name: "Instrumento Vinculado",
      type: "etf",
      linkedVehicleId: vehicle.id,
    });

    // Insertar rentabilidad anual y mensual para comprobar borrado en cascada y rollback
    await container.repositories.instrumentAnnualReturns.upsert(USER_A, {
      id: "55555555-5555-4555-8555-555555555555",
      userId: USER_A,
      instrumentId: linked.id,
      year: 2025,
      returnBps: 1450,
      source: "manual",
      updatedAt: clock.nowIso(),
    });
    await container.repositories.instrumentMonthlyReturns.upsert(USER_A, {
      id: "66666666-6666-4666-8666-666666666666",
      userId: USER_A,
      instrumentId: linked.id,
      yearMonth: "2025-12",
      closePrice: "120.500",
      returnBps: 185,
      source: "csv",
      updatedAt: clock.nowIso(),
    });

    // Borrar vehículo en Cartera -> ON DELETE SET NULL: fila sobrevive en SQLite pero queda excluida de List/Comparison (Spec 14)
    await container.useCases.vehicles.remove.execute(USER_A, vehicle.id);
    const survivingRow =
      await container.repositories.analysisInstruments.findById(
        USER_A,
        linked.id,
      );
    expect(survivingRow).not.toBeNull();
    expect(survivingRow?.linkedVehicleId).toBeNull();

    const listAfterVehicleDelete =
      await container.useCases.instruments.list.execute(USER_A);
    expect(
      listAfterVehicleDelete.instruments.find((i) => i.id === linked.id),
    ).toBeUndefined();

    const comparisonAfterVehicleDelete =
      await container.useCases.instruments.getComparison.execute(USER_A, {});
    expect(
      comparisonAfterVehicleDelete.rows.find(
        (r) => r.instrument.id === linked.id,
      ),
    ).toBeUndefined();

    // GetInstrumentDetail también excluye instrumentos huérfanos no-índice (404), mientras mantiene accesibles índices
    await expect(
      container.useCases.instruments.getDetail.execute(USER_A, linked.id),
    ).rejects.toThrow(NotFoundError);
    const benchDetail = await container.useCases.instruments.getDetail.execute(
      USER_A,
      benchmark.id,
    );
    expect(benchDetail.instrument.id).toBe(benchmark.id);

    // Aislamiento por usuario en Delete
    await expect(
      container.useCases.instruments.remove.execute(USER_B, linked.id),
    ).rejects.toThrow(NotFoundError);

    // Rollback real en UnitOfWork si falla delete del instrumento tras borrar sus anuales
    const failingDeleteUow =
      new DrizzleUnitOfWork<DeleteAnalysisInstrumentRepositories>(
        container.db,
        (tx) => {
          const realInstruments = new DrizzleAnalysisInstrumentRepository(tx);
          const realReturns = new DrizzleInstrumentAnnualReturnRepository(tx);
          const realMonthly = new DrizzleInstrumentMonthlyReturnRepository(tx);
          return {
            analysisInstruments: {
              findById: (uId, id) => realInstruments.findById(uId, id),
              delete: async () => {
                throw new Error(
                  "Fallo controlado al eliminar instrumento tras borrar anuales",
                );
              },
            },
            instrumentAnnualReturns: {
              deleteByInstrument: (uId, instId) =>
                realReturns.deleteByInstrument(uId, instId),
            },
            instrumentMonthlyReturns: {
              deleteByInstrument: (uId, instId) =>
                realMonthly.deleteByInstrument(uId, instId),
            },
          };
        },
      );
    const failingDeleteUseCase = new DeleteAnalysisInstrumentUseCase(
      failingDeleteUow,
    );
    await expect(
      failingDeleteUseCase.execute(USER_A, linked.id),
    ).rejects.toThrow(
      "Fallo controlado al eliminar instrumento tras borrar anuales",
    );

    const afterFailedDeleteReturns =
      await container.repositories.instrumentAnnualReturns.findByInstrument(
        USER_A,
        linked.id,
      );
    expect(afterFailedDeleteReturns).toHaveLength(1);
    expect(afterFailedDeleteReturns[0]?.year).toBe(2025);

    const afterFailedDeleteMonthly =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        linked.id,
      );
    expect(afterFailedDeleteMonthly).toHaveLength(1);
    expect(afterFailedDeleteMonthly[0]?.yearMonth).toBe("2025-12");

    // Borrar instrumento de usuario -> elimina instrumento + sus anuales y mensuales
    await container.useCases.instruments.remove.execute(USER_A, linked.id);
    const remainingInstrument = await container.db
      .select()
      .from(analysisInstruments)
      .where(eq(analysisInstruments.id, linked.id));
    const remainingReturns = await container.db
      .select()
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.instrumentId, linked.id));
    const remainingMonthly =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_A,
        linked.id,
      );

    expect(remainingInstrument).toHaveLength(0);
    expect(remainingReturns).toHaveLength(0);
    expect(remainingMonthly).toHaveLength(0);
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

  it("CreateAnalysisInstrument y UpdateAnalysisInstrument persisten yahooTicker y lo heredan del vehículo vinculado si se omite (Spec 17 — S41)", async () => {
    const vehicleWithTicker = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "vwce.de",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      },
    );
    const vehicleExplicitNull =
      await container.useCases.vehicles.create.execute(USER_A, {
        name: "iShares Core MSCI World",
        isinOrTicker: "IE00B4L5Y983",
        yahooTicker: "iwda.as",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      });

    // Omitir yahooTicker -> hereda del vehículo vinculado
    const inherited = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        type: "etf",
        linkedVehicleId: vehicleWithTicker.id,
      },
    );
    expect(inherited.yahooTicker).toBe("VWCE.DE");

    // Pasar yahooTicker: null explícito -> respeta null sin heredar
    const explicitNull = await container.useCases.instruments.create.execute(
      USER_A,
      {
        name: "iShares Core MSCI World",
        isinOrTicker: "IE00B4L5Y983",
        yahooTicker: null,
        type: "etf",
        linkedVehicleId: vehicleExplicitNull.id,
      },
    );
    expect(explicitNull.yahooTicker).toBeNull();

    // Update y limpieza
    const updated = await container.useCases.instruments.update.execute(
      USER_A,
      explicitNull.id,
      { yahooTicker: "  iwda.as " },
    );
    expect(updated.yahooTicker).toBe("IWDA.AS");

    const cleared = await container.useCases.instruments.update.execute(
      USER_A,
      explicitNull.id,
      { yahooTicker: null },
    );
    expect(cleared.yahooTicker).toBeNull();
  });
});
