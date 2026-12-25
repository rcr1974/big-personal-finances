import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DeleteAnalysisInstrumentUseCase,
  EnsureDefaultBenchmarkUseCase,
  type DeleteAnalysisInstrumentRepositories,
  type EnsureDefaultBenchmarkRepositories,
} from "@/application/use-cases/instruments";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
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

describe("Casos de uso de Benchmark por Defecto y Borrado de Instrumentos de Análisis", () => {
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
});
