import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-s26-a";
const USER_B = "user-s26-b";

describe("Casos de uso CRUD de Instrumentos de Análisis (List, Create, Update)", () => {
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
