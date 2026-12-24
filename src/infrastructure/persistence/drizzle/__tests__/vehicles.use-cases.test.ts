import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HistoryExistsError,
  NotFoundError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import { createContainer, type AppContainer } from "@/infrastructure/di/container";
import {
  accounts,
  capitalTransactions,
  valuations,
  vehicles,
} from "@/infrastructure/persistence/drizzle/schema";

const USER_A = "user-a";
const USER_B = "user-b";

describe("Casos de uso de Vehículos (SQLite :memory: con migraciones reales)", () => {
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

  it("CreateVehicle y ListVehicles: filtra por search (nombre e ISIN), type, institution e includeArchived, ordena y aísla por userId", async () => {
    const zeta = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Zeta Acción",
      isinOrTicker: "US0378331005",
      type: "stock",
      institution: "Interactive Brokers",
      initialValueCents: 120_000,
      startMonth: "2026-01",
    });

    const alfa = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Alfa MSCI World",
      isinOrTicker: "ie00b4l5y983",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 300_000,
      startMonth: "2026-01",
    });

    const archivedZero = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Beta Plan Pensiones",
        isinOrTicker: null,
        type: "pension_plan",
        institution: "Indexa",
        initialValueCents: 0,
        startMonth: "2026-02",
      },
    );

    // Vehículo de otro usuario que nunca debe filtrarse en USER_A
    await container.useCases.vehicles.create.execute(USER_B, {
      name: "Ajeno MSCI",
      isinOrTicker: "IE00B4L5Y983",
      type: "etf",
      institution: "Banco Ajeno",
      initialValueCents: 999_900,
      startMonth: "2026-01",
    });

    expect(alfa.isinOrTicker).toBe("IE00B4L5Y983");
    expect(alfa.currentValueCents).toBe(300_000);
    expect(alfa.hasHistory).toBe(false);
    expect(alfa.infoUpdatedAt).toBeNull();

    await container.useCases.vehicles.archive.execute(USER_A, archivedZero.id);

    // Listado por defecto (solo activos), ordenados alfabéticamente por name
    const activeOnly = await container.useCases.vehicles.list.execute(USER_A);
    expect(activeOnly.vehicles.map((v) => v.id)).toEqual([alfa.id, zeta.id]);
    expect(activeOnly.totalActiveValueCents).toBe(420_000);
    expect(activeOnly.availableInstitutions).toEqual([
      "Indexa",
      "Interactive Brokers",
      "MyInvestor",
    ]);

    // Con archivados: activos primero, archivados al final
    const withArchived = await container.useCases.vehicles.list.execute(
      USER_A,
      { includeArchived: true },
    );
    expect(withArchived.vehicles.map((v) => v.id)).toEqual([
      alfa.id,
      zeta.id,
      archivedZero.id,
    ]);
    expect(withArchived.totalActiveValueCents).toBe(420_000);

    // Búsqueda por nombre case-insensitive
    const byName = await container.useCases.vehicles.list.execute(USER_A, {
      search: "msci",
    });
    expect(byName.vehicles.map((v) => v.id)).toEqual([alfa.id]);

    // Búsqueda por ISIN case-insensitive
    const byIsin = await container.useCases.vehicles.list.execute(USER_A, {
      search: "us037833",
    });
    expect(byIsin.vehicles.map((v) => v.id)).toEqual([zeta.id]);

    // Filtro por tipo e institución
    const byTypeAndInst = await container.useCases.vehicles.list.execute(
      USER_A,
      {
        type: "etf",
        institution: "MyInvestor",
      },
    );
    expect(byTypeAndInst.vehicles.map((v) => v.id)).toEqual([alfa.id]);
  });

  it("Campos informativos: nunca alteran initialValueCents/currentValueCents, actualizan infoUpdatedAt y se limpian al pasar a null", async () => {
    const created = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Indexado",
      isinOrTicker: "IE00B03HCZ61",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 250_000,
      startMonth: "2026-01",
      infoUnits: "10.5",
      infoUnitPriceCents: 10_000,
    });

    expect(created.initialValueCents).toBe(250_000);
    expect(created.currentValueCents).toBe(250_000);
    expect(created.infoUnits).toBe("10.5");
    expect(created.infoUnitPriceCents).toBe(10_000);
    expect(created.infoUpdatedAt).toBe("2026-03-01T10:00:00.000Z");

    clock.setIso("2026-03-10T14:00:00.000Z");
    const updatedInfo = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      {
        infoUnits: "12.0",
        infoUnitPriceCents: 11_000,
      },
    );

    expect(updatedInfo.initialValueCents).toBe(250_000);
    expect(updatedInfo.currentValueCents).toBe(250_000);
    expect(updatedInfo.infoUpdatedAt).toBe("2026-03-10T14:00:00.000Z");

    clock.setIso("2026-03-12T09:00:00.000Z");
    const clearedInfo = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      {
        infoUnits: null,
        infoUnitPriceCents: null,
      },
    );
    expect(clearedInfo.infoUnits).toBeNull();
    expect(clearedInfo.infoUnitPriceCents).toBeNull();
    expect(clearedInfo.infoUpdatedAt).toBeNull();

    // Aislamiento por usuario en UpdateVehicle
    await expect(
      container.useCases.vehicles.update.execute(USER_B, created.id, {
        name: "Intrusión",
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it("ArchiveVehicle aplica Zero-Balance Gate (initialValueCents y valoración más reciente) y es idempotente", async () => {
    const withInitial = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Con valor inicial",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-01",
      },
    );

    await expect(
      container.useCases.vehicles.archive.execute(USER_A, withInitial.id),
    ).rejects.toThrow(ZeroBalanceRequiredError);

    // Valoración más reciente > 0 bloquea archivado aunque otra anterior fuese 0
    await container.db.insert(valuations).values([
      {
        id: "val-1",
        userId: USER_A,
        vehicleId: withInitial.id,
        yearMonth: "2026-01",
        totalValueCents: 0,
        infoUnits: null,
        infoUnitPriceCents: null,
        updatedAt: "2026-01-31T10:00:00.000Z",
      },
      {
        id: "val-2",
        userId: USER_A,
        vehicleId: withInitial.id,
        yearMonth: "2026-02",
        totalValueCents: 15_000,
        infoUnits: null,
        infoUnitPriceCents: null,
        updatedAt: "2026-02-28T10:00:00.000Z",
      },
    ]);

    try {
      await container.useCases.vehicles.archive.execute(USER_A, withInitial.id);
      expect.unreachable("Debe rechazar por Zero-Balance Gate");
    } catch (error) {
      expect(error).toBeInstanceOf(ZeroBalanceRequiredError);
      expect((error as ZeroBalanceRequiredError).details).toEqual({
        currentValueCents: 15_000,
      });
    }

    // Nueva valoración más reciente a 0 permite archivar
    await container.db.insert(valuations).values({
      id: "val-3",
      userId: USER_A,
      vehicleId: withInitial.id,
      yearMonth: "2026-03",
      totalValueCents: 0,
      infoUnits: null,
      infoUnitPriceCents: null,
      updatedAt: "2026-03-01T10:00:00.000Z",
    });

    clock.setIso("2026-03-05T12:00:00.000Z");
    const archived = await container.useCases.vehicles.archive.execute(
      USER_A,
      withInitial.id,
    );
    expect(archived.archivedAt).toBe("2026-03-05T12:00:00.000Z");
    expect(archived.currentValueCents).toBe(0);
    expect(archived.hasHistory).toBe(true);

    // Idempotencia
    clock.setIso("2026-03-09T12:00:00.000Z");
    const archivedAgain = await container.useCases.vehicles.archive.execute(
      USER_A,
      withInitial.id,
    );
    expect(archivedAgain.archivedAt).toBe("2026-03-05T12:00:00.000Z");
  });

  it("UnarchiveVehicle limpia archivedAt y devuelve el vehículo al listado activo", async () => {
    const created = await container.useCases.vehicles.create.execute(USER_A, {
      name: "ETF Temporal",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: "2026-01",
    });

    clock.setIso("2026-03-04T08:00:00.000Z");
    await container.useCases.vehicles.archive.execute(USER_A, created.id);
    expect(
      (await container.useCases.vehicles.list.execute(USER_A)).vehicles,
    ).toHaveLength(0);

    clock.setIso("2026-03-06T08:00:00.000Z");
    const unarchived = await container.useCases.vehicles.unarchive.execute(
      USER_A,
      created.id,
    );
    expect(unarchived.archivedAt).toBeNull();
    expect(unarchived.updatedAt).toBe("2026-03-06T08:00:00.000Z");
    expect(
      (await container.useCases.vehicles.list.execute(USER_A)).vehicles,
    ).toHaveLength(1);
  });

  it("DeleteVehicle borra físicamente sin historial y lanza HistoryExistsError si hay valuations o capital_transactions", async () => {
    const cleanVehicle = await container.useCases.vehicles.create.execute(
      USER_A,
      {
        name: "Sin historial",
        type: "stock",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2026-01",
      },
    );

    await container.useCases.vehicles.remove.execute(USER_A, cleanVehicle.id);
    const rows = await container.db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, cleanVehicle.id));
    expect(rows).toHaveLength(0);

    // Con historial en valuations
    const withVal = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Con valoración",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 10_000,
      startMonth: "2026-01",
    });
    await container.db.insert(valuations).values({
      id: "val-del-1",
      userId: USER_A,
      vehicleId: withVal.id,
      yearMonth: "2026-01",
      totalValueCents: 10_000,
      infoUnits: null,
      infoUnitPriceCents: null,
      updatedAt: "2026-01-31T00:00:00.000Z",
    });
    await expect(
      container.useCases.vehicles.remove.execute(USER_A, withVal.id),
    ).rejects.toThrow(HistoryExistsError);

    // Con historial en capital_transactions (como source y como target)
    const txSource = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Origen Traspaso",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    const txTarget = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Destino Traspaso",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-01",
    });
    await container.db.insert(accounts).values({
      id: "acc-helper",
      userId: USER_A,
      name: "Cuenta",
      institution: "MyInvestor",
      type: "broker_cash",
      initialBalanceCents: 0,
      startMonth: "2026-01",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    await container.db.insert(capitalTransactions).values({
      id: "tx-del-1",
      userId: USER_A,
      date: "2026-02-10",
      yearMonth: "2026-02",
      type: "switch",
      sourceAccountId: null,
      targetAccountId: null,
      sourceVehicleId: txSource.id,
      targetVehicleId: txTarget.id,
      amountCents: 10_000,
      isFullLiquidation: false,
      notes: null,
      createdAt: "2026-02-10T10:00:00.000Z",
    });

    await expect(
      container.useCases.vehicles.remove.execute(USER_A, txSource.id),
    ).rejects.toThrow(HistoryExistsError);
    await expect(
      container.useCases.vehicles.remove.execute(USER_A, txTarget.id),
    ).rejects.toThrow(HistoryExistsError);

    // Aislamiento por usuario
    await expect(
      container.useCases.vehicles.remove.execute(USER_B, txSource.id),
    ).rejects.toThrow(NotFoundError);
  });

  it("CreateVehicle, UpdateVehicle, ListVehicles y PortfolioOverview propagan bucketKey y kidRiskLevel", async () => {
    const created = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HD191",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 300_000,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
    });

    expect(created.bucketKey).toBe("liquid_growth");
    expect(created.kidRiskLevel).toBe(4);

    const overview = await container.useCases.portfolio.getOverview.execute(
      USER_A,
      { asOfMonth: "2026-03", range: "6m", includeArchived: false },
    );
    expect(overview.positions[0]?.vehicle.bucketKey).toBe("liquid_growth");
    expect(overview.positions[0]?.vehicle.kidRiskLevel).toBe(4);

    const updated = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      { bucketKey: "alternatives_illiquid", kidRiskLevel: 6 },
    );
    expect(updated.bucketKey).toBe("alternatives_illiquid");
    expect(updated.kidRiskLevel).toBe(6);

    const cleared = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      { bucketKey: null, kidRiskLevel: null },
    );
    expect(cleared.bucketKey).toBeNull();
    expect(cleared.kidRiskLevel).toBeNull();

    const listed = await container.useCases.vehicles.list.execute(USER_A);
    expect(listed.vehicles[0]?.bucketKey).toBeNull();
    expect(listed.vehicles[0]?.kidRiskLevel).toBeNull();
  });

  it("CreateVehicle, UpdateVehicle, ListVehicles y PortfolioOverview propagan yahooTicker normalizado (Spec 17 — S41)", async () => {
    const created = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard FTSE All-World",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "  vwce.de ",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 250_000,
      startMonth: "2026-01",
    });
    expect(created.yahooTicker).toBe("VWCE.DE");

    const overview = await container.useCases.portfolio.getOverview.execute(
      USER_A,
      { asOfMonth: "2026-03", range: "6m", includeArchived: false },
    );
    expect(overview.positions[0]?.vehicle.yahooTicker).toBe("VWCE.DE");

    const updated = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      { yahooTicker: "0p00000rqc.f" },
    );
    expect(updated.yahooTicker).toBe("0P00000RQC.F");

    const cleared = await container.useCases.vehicles.update.execute(
      USER_A,
      created.id,
      { yahooTicker: "" },
    );
    expect(cleared.yahooTicker).toBeNull();

    const listed = await container.useCases.vehicles.list.execute(USER_A);
    expect(listed.vehicles[0]?.yahooTicker).toBeNull();
  });
});
