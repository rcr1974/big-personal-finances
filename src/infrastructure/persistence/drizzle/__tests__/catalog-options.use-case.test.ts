import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import type {
  SpreadsheetGenerator,
  SpreadsheetWorkbook,
} from "@/domain/ports/SpreadsheetGenerator";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_ID = "local-user";

describe("Integración de catalog_options en escrituras y etiquetas dinámicas (Spec 22 S2A)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let capturedWorkbook: SpreadsheetWorkbook | null;

  beforeEach(async () => {
    capturedWorkbook = null;
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    const captureGenerator: SpreadsheetGenerator = {
      async generate(workbook: SpreadsheetWorkbook): Promise<Uint8Array> {
        capturedWorkbook = workbook;
        return new Uint8Array([1, 2, 3]);
      },
    };
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      spreadsheetGenerator: captureGenerator,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("permite tipos personalizados y semilla fund_portfolio, y rechaza claves inexistentes en todos los módulos", async () => {
    const customAccountType =
      await container.useCases.settings.createCatalogOption.execute(USER_ID, {
        catalogType: "account_type",
        label: "Depósito a plazo",
        shortLabel: "Depósito",
      });
    const customVehicleType =
      await container.useCases.settings.createCatalogOption.execute(USER_ID, {
        catalogType: "vehicle_type",
        label: "Criptomoneda",
        shortLabel: "Cripto",
      });

    // Cuenta válida con tipo custom, e inválida con tipo inexistente
    const acc = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Depósito 12m",
      institution: "Renault Bank",
      type: customAccountType.key,
      initialBalanceCents: 1_000_000,
      startMonth: "2026-01",
    });
    expect(acc.type).toBe(customAccountType.key);

    await expect(
      container.useCases.accounts.create.execute(USER_ID, {
        name: "Cuenta Inválida",
        institution: "Banco X",
        type: "tipo_inexistente",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    ).rejects.toThrow(ValidationError);

    // Vehículos válidos con fund_portfolio y tipo custom, e inválido con inexistente
    const cartera = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Cartera Indexada Banco",
      type: "fund_portfolio",
      institution: "Bankinter",
      initialValueCents: 2_000_000,
      startMonth: "2026-01",
    });
    expect(cartera.type).toBe("fund_portfolio");

    const cripto = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Bitcoin Spot",
      type: customVehicleType.key,
      institution: "Kraken",
      initialValueCents: 500_000,
      startMonth: "2026-01",
    });
    expect(cripto.type).toBe(customVehicleType.key);

    await expect(
      container.useCases.vehicles.create.execute(USER_ID, {
        name: "Vehículo Inválido",
        type: "no_existe",
        institution: "Banco",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    ).rejects.toThrow(ValidationError);

    // Análisis y Watchlist aceptan fund_portfolio, custom e index, y rechazan inexistente
    const analysisInst = await container.useCases.instruments.create.execute(
      USER_ID,
      {
        name: "Cartera Indexada Banco",
        type: "fund_portfolio",
        linkedVehicleId: cartera.id,
      },
    );
    expect(analysisInst.type).toBe("fund_portfolio");

    await expect(
      container.useCases.instruments.create.execute(USER_ID, {
        name: "Instrumento Malo",
        type: "no_existe",
        linkedVehicleId: cartera.id,
      }),
    ).rejects.toThrow(ValidationError);

    const watchlistInst = await container.useCases.watchlist.create.execute(
      USER_ID,
      {
        name: "Ethereum Radar",
        type: customVehicleType.key,
      },
    );
    expect(watchlistInst.type).toBe(customVehicleType.key);

    await expect(
      container.useCases.watchlist.create.execute(USER_ID, {
        name: "Watchlist Malo",
        type: "no_existe",
      }),
    ).rejects.toThrow(ValidationError);

    // Objetivos por vehicle_types aceptan fund_portfolio y custom, y rechazan inexistente
    const goal = await container.useCases.goals.create.execute(USER_ID, {
      year: 2026,
      name: "Crecer en carteras y cripto",
      type: "net_worth_target",
      scope: "vehicle_types",
      scopeIds: ["fund_portfolio", customVehicleType.key],
      targetCents: 5_000_000,
    });
    expect(goal.scopeLabels).toEqual(["Cartera de fondos", "Criptomoneda"]);

    await expect(
      container.useCases.goals.create.execute(USER_ID, {
        year: 2026,
        name: "Objetivo Inválido",
        type: "net_worth_target",
        scope: "vehicle_types",
        scopeIds: ["no_existe"],
        targetCents: 1_000_000,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("impide asignar una opción oculta a nuevos registros, pero permite editar entidades que ya la tenían", async () => {
    const customVehicleType =
      await container.useCases.settings.createCatalogOption.execute(USER_ID, {
        catalogType: "vehicle_type",
        label: "Inmobiliario",
      });

    const v1 = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "REIT 1",
      type: customVehicleType.key,
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-01",
    });
    const v2 = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Fondo Normal",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-01",
    });

    // Ocultar opción
    await container.useCases.settings.updateCatalogOption.execute(
      USER_ID,
      customVehicleType.id,
      { isActive: false },
    );

    // No se puede crear nuevo vehículo con opción oculta
    await expect(
      container.useCases.vehicles.create.execute(USER_ID, {
        name: "REIT 2",
        type: customVehicleType.key,
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      }),
    ).rejects.toThrow(ValidationError);

    // No se puede cambiar v2 al tipo oculto
    await expect(
      container.useCases.vehicles.update.execute(USER_ID, v2.id, {
        type: customVehicleType.key,
      }),
    ).rejects.toThrow(ValidationError);

    // Sí se puede editar v1 conservando su tipo ya asignado
    const updatedV1 = await container.useCases.vehicles.update.execute(
      USER_ID,
      v1.id,
      {
        name: "REIT 1 Renombrado",
        type: customVehicleType.key,
      },
    );
    expect(updatedV1.name).toBe("REIT 1 Renombrado");
    expect(updatedV1.type).toBe(customVehicleType.key);
  });

  it("refleja etiquetas personalizadas y renombradas en Dashboard, Objetivos, Informe Ejecutivo y Libro Excel", async () => {
    const listed =
      await container.useCases.settings.listCatalogOptions.execute(USER_ID);
    const carteraOpt = listed.vehicleTypes.find(
      (item) => item.key === "fund_portfolio",
    );
    const checkingOpt = listed.accountTypes.find(
      (item) => item.key === "checking",
    );
    expect(carteraOpt).toBeDefined();
    expect(checkingOpt).toBeDefined();

    await container.useCases.settings.updateCatalogOption.execute(
      USER_ID,
      carteraOpt!.id,
      { label: "Cartera Gestionada Bancaria" },
    );
    await container.useCases.settings.updateCatalogOption.execute(
      USER_ID,
      checkingOpt!.id,
      { label: "Cuenta Nómina Principal" },
    );

    await container.useCases.accounts.create.execute(USER_ID, {
      name: "BBVA",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 300_000,
      startMonth: "2026-01",
    });
    await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Cartera Popcoin",
      type: "fund_portfolio",
      institution: "Bankinter",
      initialValueCents: 700_000,
      startMonth: "2026-01",
    });
    await container.useCases.goals.create.execute(USER_ID, {
      year: 2026,
      name: "Meta Carteras",
      type: "net_worth_target",
      scope: "vehicle_types",
      scopeIds: ["fund_portfolio"],
      targetCents: 1_000_000,
    });

    const dashboard = await container.useCases.dashboard.getSnapshot.execute(
      USER_ID,
      {},
    );
    const carteraSlice = dashboard.distribution.byAssetType.find(
      (slice) => slice.key === "fund_portfolio",
    );
    expect(carteraSlice?.label).toBe("Cartera Gestionada Bancaria");

    const goals = await container.useCases.goals.getAnnual.execute(USER_ID, {
      year: 2026,
    });
    expect(goals.goals[0]?.scopeLabels).toEqual([
      "Cartera Gestionada Bancaria",
    ]);

    const executive = await container.useCases.reports.getExecutive.execute(
      USER_ID,
      { fromMonth: "2026-01", toMonth: "2026-06" },
    );
    expect(
      executive.distribution.byAssetType.find(
        (slice) => slice.key === "fund_portfolio",
      )?.label,
    ).toBe("Cartera Gestionada Bancaria");
    expect(executive.goals.goals[0]?.scopeLabels).toEqual([
      "Cartera Gestionada Bancaria",
    ]);

    await container.useCases.reports.generateLedger.execute(USER_ID, {
      asOfMonth: "2026-06",
    });
    expect(capturedWorkbook).not.toBeNull();
    const accountsSheet = capturedWorkbook?.sheets.find(
      (s) => s.name === "Cuentas",
    );
    const vehiclesSheet = capturedWorkbook?.sheets.find(
      (s) => s.name === "Vehículos",
    );
    expect(accountsSheet?.rows[0]?.cells[3]).toEqual({
      kind: "string",
      value: "Cuenta Nómina Principal",
    });
    expect(vehiclesSheet?.rows[0]?.cells[4]).toEqual({
      kind: "string",
      value: "Cartera Gestionada Bancaria",
    });
  });

  it("UpdateWatchlistInstrument siembra catalog_options faltantes usando clock.nowIso() y no existing.updatedAt", async () => {
    const wl = await container.useCases.watchlist.create.execute(USER_ID, {
      name: "Fondo Watchlist",
      type: "fund",
    });

    await container.repositories.catalogOptions.deleteAllByUser(USER_ID);
    clock.setIso("2026-07-01T12:30:00.000Z");

    await container.useCases.watchlist.update.execute(USER_ID, wl.id, {
      type: "fund_portfolio",
    });

    const seeded = await container.repositories.catalogOptions.findAll(USER_ID);
    expect(seeded.length).toBeGreaterThanOrEqual(9);
    expect(
      seeded.every((opt) => opt.createdAt === "2026-07-01T12:30:00.000Z"),
    ).toBe(true);
  });
});
