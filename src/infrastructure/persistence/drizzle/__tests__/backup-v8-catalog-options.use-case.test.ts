import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  BackupFileV11Schema,
  type BackupFileV7Dto,
} from "@/shared/contracts/backup.contract";
import { buildPortableBackupV7 } from "./fixtures/backup-import.fixtures";

const USER_ID = "user-s2b-catalog-backup";

describe("Backup v8, Reset y Demo con catalogOptions (Spec 22 — S2B)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-29T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ExportBackupJson genera schemaVersion 8 con catalogOptions custom y round-trip completo con Preview + Import", async () => {
    const customVeh = await container.useCases.settings.createCatalogOption.execute(
      USER_ID,
      {
        catalogType: "vehicle_type",
        label: "Crowdlending",
        shortLabel: "Crowd",
      },
    );
    const listedBefore = await container.useCases.settings.listCatalogOptions.execute(
      USER_ID,
    );
    const fundPortfolioOpt = listedBefore.vehicleTypes.find(
      (o) => o.key === "fund_portfolio",
    );
    expect(fundPortfolioOpt).toBeDefined();
    if (fundPortfolioOpt) {
      await container.useCases.settings.updateCatalogOption.execute(
        USER_ID,
        fundPortfolioOpt.id,
        { label: "Cartera Gestionada" },
      );
    }

    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Proyecto Urbanitae",
      type: customVeh.key,
      institution: "Urbanitae",
      initialValueCents: 200_000,
      startMonth: "2026-10",
    });

    // Exportar v10
    const exported = BackupFileV11Schema.parse(
      await container.useCases.backup.exportJson.execute(USER_ID),
    );
    expect(exported.schemaVersion).toBe(11);
    expect(exported.data.catalogOptions).toHaveLength(10); // 4 cuentas + 5 vehículos + 1 custom
    expect(
      exported.data.catalogOptions.some(
        (o) => o.key === "crowdlending" && o.isSystem === false,
      ),
    ).toBe(true);
    expect(
      exported.data.catalogOptions.some(
        (o) => o.key === "fund_portfolio" && o.label === "Cartera Gestionada",
      ),
    ).toBe(true);

    // Reset borra el tipo custom y restaura las 9 opciones por defecto
    await container.useCases.settings.resetAppData.execute(USER_ID);
    const afterReset =
      await container.useCases.settings.listCatalogOptions.execute(USER_ID);
    expect(afterReset.accountTypes).toHaveLength(4);
    expect(afterReset.vehicleTypes).toHaveLength(5);
    expect(
      afterReset.vehicleTypes.some((o) => o.key === "crowdlending"),
    ).toBe(false);
    expect(
      afterReset.vehicleTypes.find((o) => o.key === "fund_portfolio")?.label,
    ).toBe("Cartera de fondos");

    // Preview v9 tras reset
    const preview = await container.useCases.backup.previewImport.execute(
      USER_ID,
      exported,
    );
    expect(preview.isValid).toBe(true);
    expect(preview.schemaVersion).toBe(11);
    expect(preview.currentCounts.catalogOptions).toBe(9);
    expect(preview.incomingCounts?.catalogOptions).toBe(10);

    // Import v8 restaura el tipo custom, el renombrado y el vehículo
    const imported = await container.useCases.backup.importJson.execute(
      USER_ID,
      exported,
    );
    expect(imported.imported).toBe(true);
    expect(imported.counts.catalogOptions).toBe(10);

    const afterImport =
      await container.useCases.settings.listCatalogOptions.execute(USER_ID);
    expect(afterImport.vehicleTypes).toHaveLength(6);
    expect(
      afterImport.vehicleTypes.find((o) => o.key === "crowdlending")?.usageCount,
    ).toBe(1);
    expect(
      afterImport.vehicleTypes.find((o) => o.key === "fund_portfolio")?.label,
    ).toBe("Cartera Gestionada");

    const restoredVehicle = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(restoredVehicle?.type).toBe("crowdlending");
  });

  it("ImportBackupJson retrocompatible v7 siembra los 9 catálogos por defecto y LoadDemoData restaura catálogos limpios con count 9", async () => {
    // Crear opción custom antes de importar v7
    await container.useCases.settings.createCatalogOption.execute(USER_ID, {
      catalogType: "account_type",
      label: "Cuenta Temporal",
    });

    const backupV7: BackupFileV7Dto = buildPortableBackupV7(
      clock,
      "seed-v7-compat",
    );
    const previewV7 = await container.useCases.backup.previewImport.execute(
      USER_ID,
      backupV7,
    );
    expect(previewV7.isValid).toBe(true);
    expect(previewV7.schemaVersion).toBe(7);
    expect(previewV7.incomingCounts?.catalogOptions).toBe(0);
    expect(previewV7.currentCounts.catalogOptions).toBe(10);

    const importV7 = await container.useCases.backup.importJson.execute(
      USER_ID,
      backupV7,
    );
    expect(importV7.imported).toBe(true);
    expect(importV7.counts.catalogOptions).toBe(0);

    const afterV7 =
      await container.useCases.settings.listCatalogOptions.execute(USER_ID);
    expect(afterV7.accountTypes).toHaveLength(4);
    expect(afterV7.vehicleTypes).toHaveLength(5);
    expect(
      afterV7.vehicleTypes.some(
        (o) => o.key === "fund_portfolio" && o.label === "Cartera de fondos",
      ),
    ).toBe(true);

    // Añadir custom y cargar demo -> debe limpiar custom y dejar 9 opciones
    await container.useCases.settings.createCatalogOption.execute(USER_ID, {
      catalogType: "vehicle_type",
      label: "Cripto",
    });
    const demoResult =
      await container.useCases.settings.loadDemoData.execute(USER_ID);
    expect(demoResult.loaded).toBe(true);
    expect(demoResult.counts.catalogOptions).toBe(9);

    const afterDemo =
      await container.useCases.settings.listCatalogOptions.execute(USER_ID);
    expect(afterDemo.accountTypes).toHaveLength(4);
    expect(afterDemo.vehicleTypes).toHaveLength(5);
    expect(afterDemo.vehicleTypes.some((o) => o.key === "cripto")).toBe(false);
  });
});
