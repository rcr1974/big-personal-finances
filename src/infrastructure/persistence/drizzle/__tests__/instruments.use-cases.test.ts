import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EnsureDefaultBenchmarkUseCase,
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

    // Instrumento de otro usuario que nunca debe filtrarse en USER_A
    await container.useCases.instruments.create.execute(USER_B, {
      name: "Ajeno Fondo",
      type: "fund",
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

  it("CreateAnalysisInstrument y UpdateAnalysisInstrument validan linkedVehicleId por usuario y actualizan metadatos", async () => {
    const vehicleA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Cartera A",
      type: "fund",
      institution: "MyInvestor",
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

    // Vehículo inexistente o de otro usuario -> NotFoundError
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

    clock.setIso("2026-03-08T12:00:00.000Z");
    const updated = await container.useCases.instruments.update.execute(
      USER_A,
      created.id,
      {
        name: "Fondo Global Editado",
        linkedVehicleId: null,
        notes: "",
      },
    );
    expect(updated.name).toBe("Fondo Global Editado");
    expect(updated.linkedVehicleId).toBeNull();
    expect(updated.linkedVehicleName).toBeNull();
    expect(updated.notes).toBeNull();
    expect(updated.updatedAt).toBe("2026-03-08T12:00:00.000Z");

    // Actualizar con linkedVehicleId inexistente -> NotFoundError
    await expect(
      container.useCases.instruments.update.execute(USER_A, created.id, {
        linkedVehicleId: "99999999-9999-4999-8999-999999999999",
      }),
    ).rejects.toThrow(NotFoundError);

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

    // Insertar rentabilidad anual para comprobar borrado en cascada
    await container.repositories.instrumentAnnualReturns.upsert(USER_A, {
      id: "55555555-5555-4555-8555-555555555555",
      userId: USER_A,
      instrumentId: linked.id,
      year: 2025,
      returnBps: 1450,
      source: "manual",
      updatedAt: clock.nowIso(),
    });

    // Borrar vehículo en Cartera -> ON DELETE SET NULL, instrumento sobrevive
    await container.useCases.vehicles.remove.execute(USER_A, vehicle.id);
    const listAfterVehicleDelete =
      await container.useCases.instruments.list.execute(USER_A);
    const surviving = listAfterVehicleDelete.instruments.find(
      (i) => i.id === linked.id,
    );
    expect(surviving).toBeDefined();
    expect(surviving?.linkedVehicleId).toBeNull();
    expect(surviving?.linkedVehicleName).toBeNull();
    expect(surviving?.annualYearsCount).toBe(1);

    // Aislamiento por usuario en Delete
    await expect(
      container.useCases.instruments.remove.execute(USER_B, linked.id),
    ).rejects.toThrow(NotFoundError);

    // Borrar instrumento de usuario -> elimina instrumento + sus anuales
    await container.useCases.instruments.remove.execute(USER_A, linked.id);
    const remainingInstrument = await container.db
      .select()
      .from(analysisInstruments)
      .where(eq(analysisInstruments.id, linked.id));
    const remainingReturns = await container.db
      .select()
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.instrumentId, linked.id));

    expect(remainingInstrument).toHaveLength(0);
    expect(remainingReturns).toHaveLength(0);
  });
});
