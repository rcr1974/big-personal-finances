import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { createStressTestAssumption } from "@/domain/entities/StressTestAssumption";
import { createVehicle } from "@/domain/entities/Vehicle";
import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { createContainer } from "@/infrastructure/di/container";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleCustomStressCrisisRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCustomStressCrisisRepository";
import { DrizzleStressTestAssumptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleStressTestAssumptionRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { stressTestAssumptions } from "@/infrastructure/persistence/drizzle/schema";

const USER_A = "user-a";
const USER_B = "user-b";
const NOW_ISO = "2026-12-29T10:00:00.000Z";
const LATER_ISO = "2026-12-29T12:00:00.000Z";

describe("DrizzleStressTestRepositories — SQLite :memory: con migraciones 0000–0008 (Spec 21 — S59)", () => {
  let connection: DatabaseConnection;
  let vehicleRepo: DrizzleVehicleRepository;
  let assumptionRepo: DrizzleStressTestAssumptionRepository;
  let crisisRepo: DrizzleCustomStressCrisisRepository;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    vehicleRepo = new DrizzleVehicleRepository(connection.db);
    assumptionRepo = new DrizzleStressTestAssumptionRepository(connection.db);
    crisisRepo = new DrizzleCustomStressCrisisRepository(connection.db);
  });

  afterEach(async () => {
    await connection.close();
  });

  it("soporta upsert por (user_id, vehicle_id), aislamiento userId, deleteByVehicleId y ON DELETE CASCADE al borrar vehículo", async () => {
    const vehicleA = createVehicle({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "Vanguard Global Stock",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_000_000,
      startMonth: "2026-01",
      nowIso: NOW_ISO,
    });
    const vehicleB = createVehicle({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_B,
      name: "ETF Usuario B",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 500_000,
      startMonth: "2026-01",
      nowIso: NOW_ISO,
    });
    await vehicleRepo.save(USER_A, vehicleA);
    await vehicleRepo.save(USER_B, vehicleB);

    const initial = createStressTestAssumption({
      id: "33333333-3333-4333-8333-333333333333",
      userId: USER_A,
      vehicleId: vehicleA.id,
      mode: "proxy",
      proxyKey: "mixed_balanced_eur",
      notes: "Inicial",
      updatedAt: NOW_ISO,
    });
    await assumptionRepo.upsert(USER_A, initial);

    // Segundo upsert sobre el mismo vehículo actualiza sin duplicar
    const updated = createStressTestAssumption({
      id: "44444444-4444-4444-8444-444444444444",
      userId: USER_A,
      vehicleId: vehicleA.id,
      mode: "manual",
      proxyKey: "equity_global_eur",
      manualSensitivityBps: 11500,
      manualCrisisShockBps: -3500,
      notes: "Ajuste manual",
      updatedAt: LATER_ISO,
    });
    await assumptionRepo.upsert(USER_A, updated);

    const assumptionB = createStressTestAssumption({
      id: "55555555-5555-4555-8555-555555555555",
      userId: USER_B,
      vehicleId: vehicleB.id,
      mode: "proxy",
      proxyKey: "gold_eur",
      updatedAt: NOW_ISO,
    });
    await assumptionRepo.upsert(USER_B, assumptionB);

    expect(await assumptionRepo.countByUser(USER_A)).toBe(1);
    expect(await assumptionRepo.countByUser(USER_B)).toBe(1);

    const loadedA = await assumptionRepo.findByVehicleId(USER_A, vehicleA.id);
    expect(loadedA?.mode).toBe("manual");
    expect(loadedA?.manualSensitivityBps).toBe(11500);
    expect(loadedA?.manualCrisisShockBps).toBe(-3500);
    expect(loadedA?.notes).toBe("Ajuste manual");
    expect(await assumptionRepo.findByVehicleId(USER_A, vehicleB.id)).toBeNull();

    // Índice único SQLite impide inserción duplicada directa
    await expect(
      connection.db.insert(stressTestAssumptions).values({
        id: "dup-id",
        userId: USER_A,
        vehicleId: vehicleA.id,
        mode: "auto",
        updatedAt: LATER_ISO,
      }),
    ).rejects.toThrow();

    // ON DELETE CASCADE al borrar el vehículo del usuario A sin afectar al usuario B
    await vehicleRepo.delete(USER_A, vehicleA.id);
    expect(await assumptionRepo.countByUser(USER_A)).toBe(0);
    expect(await assumptionRepo.countByUser(USER_B)).toBe(1);

    // deleteByVehicleId borra únicamente el del usuario indicado
    await assumptionRepo.deleteByVehicleId(USER_B, vehicleB.id);
    expect(await assumptionRepo.countByUser(USER_B)).toBe(0);
  });

  it("soporta CRUD completo, ordenación por peakMonth y aislamiento userId en stress_test_custom_crises", async () => {
    const crisis2011 = createCustomStressCrisis({
      id: "66666666-6666-4666-8666-666666666666",
      userId: USER_A,
      name: "Crisis deuda soberana europea (2011–2012)",
      peakMonth: "2011-04",
      troughMonth: "2012-05",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1820,
      balanced6040DrawdownBps: -940,
      bondEurDrawdownBps: 310,
      cashEurDrawdownBps: 80,
      goldEurDrawdownBps: 1950,
      alternativesDrawdownBps: -1100,
      description: "Tensiones periféricas en EUR.",
      nowIso: NOW_ISO,
    });
    const crisis2000 = createCustomStressCrisis({
      id: "77777777-7777-4777-8777-777777777777",
      userId: USER_A,
      name: "Burbuja Dot-com (2000–2003)",
      peakMonth: "2000-08",
      troughMonth: "2003-03",
      recoveryMonths: 62,
      msciWorldDrawdownBps: -5350,
      balanced6040DrawdownBps: -2900,
      bondEurDrawdownBps: 1650,
      cashEurDrawdownBps: 820,
      goldEurDrawdownBps: 1400,
      alternativesDrawdownBps: -2200,
      nowIso: NOW_ISO,
    });
    const crisisB = createCustomStressCrisis({
      id: "88888888-8888-4888-8888-888888888888",
      userId: USER_B,
      name: "Episodio privado B",
      peakMonth: "2015-04",
      troughMonth: "2016-02",
      recoveryMonths: 10,
      msciWorldDrawdownBps: -1550,
      balanced6040DrawdownBps: -850,
      bondEurDrawdownBps: 180,
      cashEurDrawdownBps: -10,
      goldEurDrawdownBps: 500,
      alternativesDrawdownBps: -900,
      nowIso: NOW_ISO,
    });

    await crisisRepo.save(USER_A, crisis2011);
    await crisisRepo.save(USER_A, crisis2000);
    await crisisRepo.save(USER_B, crisisB);

    const listA = await crisisRepo.findAll(USER_A);
    expect(listA.map((c) => c.peakMonth)).toEqual(["2000-08", "2011-04"]);
    expect(await crisisRepo.findById(USER_A, crisisB.id)).toBeNull();

    // Update aislado por userId
    await crisisRepo.update(USER_A, {
      ...crisis2011,
      recoveryMonths: 16,
      description: "Actualizado",
      updatedAt: LATER_ISO,
    });
    const reloaded = await crisisRepo.findById(USER_A, crisis2011.id);
    expect(reloaded?.recoveryMonths).toBe(16);
    expect(reloaded?.description).toBe("Actualizado");

    // Delete por USER_A no afecta a USER_B
    await crisisRepo.delete(USER_A, crisisB.id);
    expect(await crisisRepo.countByUser(USER_B)).toBe(1);

    await crisisRepo.delete(USER_A, crisis2011.id);
    expect(await crisisRepo.countByUser(USER_A)).toBe(1);
  });

  it("LoadDemoData, ExportBackupJson (v7), Preview/ImportBackupJson (v7 y retrocompat v6) y ResetAppData operan atómicamente sobre las 20 tablas", async () => {
    const fixedClock: Clock = {
      now: () => new Date(NOW_ISO),
      nowIso: () => NOW_ISO,
      todayIso: () => NOW_ISO.slice(0, 10),
      currentYearMonth: () => YearMonth.parse("2026-12"),
    };

    const container = await createContainer({
      databaseUrl: ":memory:",
      clock: fixedClock,
      migrate: true,
    });

    try {
      const loaded = await container.useCases.settings.loadDemoData.execute(
        USER_A,
      );
      expect(loaded.counts.stressTestAssumptions).toBeGreaterThanOrEqual(2);
      expect(loaded.counts.stressTestCustomCrises).toBeGreaterThanOrEqual(1);

      const exportedV9 = await container.useCases.backup.exportJson.execute(
        USER_A,
      );
      expect(exportedV9.schemaVersion).toBe(11);
      expect(exportedV9.data.stressTestAssumptions).toHaveLength(
        loaded.counts.stressTestAssumptions,
      );
      expect(exportedV9.data.stressTestCustomCrises).toHaveLength(
        loaded.counts.stressTestCustomCrises,
      );

      // Reset limpia supuestos y crisis personalizadas
      await container.useCases.settings.resetAppData.execute(USER_A);
      expect(
        await container.repositories.stressTestAssumptions.countByUser(USER_A),
      ).toBe(0);
      expect(
        await container.repositories.stressTestCustomCrises.countByUser(USER_A),
      ).toBe(0);

      // Preview + Import de backup v9 restaura todo
      const previewV9 = await container.useCases.backup.previewImport.execute(
        USER_A,
        exportedV9,
      );
      expect(previewV9.isValid).toBe(true);
      expect(previewV9.schemaVersion).toBe(11);
      expect(previewV9.incomingCounts?.stressTestAssumptions).toBe(
        loaded.counts.stressTestAssumptions,
      );
      expect(previewV9.incomingCounts?.stressTestCustomCrises).toBe(
        loaded.counts.stressTestCustomCrises,
      );

      const importedV9 = await container.useCases.backup.importJson.execute(
        USER_A,
        exportedV9,
      );
      expect(importedV9.counts.stressTestAssumptions).toBe(
        loaded.counts.stressTestAssumptions,
      );
      expect(importedV9.counts.stressTestCustomCrises).toBe(
        loaded.counts.stressTestCustomCrises,
      );

      // Retrocompatibilidad v6 -> v11: importa sin errores con 0 en las tablas nuevas
      const {
        marketFundSheets: _mfs,
        marketFundMonthlyQuotes: _mfmq,
        retirementScenarios: _rs,
        catalogOptions: _co,
        stressTestAssumptions: _a,
        stressTestCustomCrises: _c,
        ...v6Base
      } = exportedV9.data;
      const backupV6 = {
        schemaVersion: 6 as const,
        exportedAt: exportedV9.exportedAt,
        appVersion: exportedV9.appVersion,
        data: {
          ...v6Base,
          instrumentXraySnapshots: v6Base.instrumentXraySnapshots.filter(
            (snap) =>
              snap.scope !== "vehicle" &&
              snap.yahooTicker !== null &&
              snap.fetchedAt !== null,
          ),
        },
      };
      const importedV6 = await container.useCases.backup.importJson.execute(
        USER_A,
        backupV6,
      );
      expect(importedV6.counts.stressTestAssumptions).toBe(0);
      expect(importedV6.counts.stressTestCustomCrises).toBe(0);
      expect(
        await container.repositories.stressTestAssumptions.countByUser(USER_A),
      ).toBe(0);
      expect(
        await container.repositories.stressTestCustomCrises.countByUser(USER_A),
      ).toBe(0);
    } finally {
      await container.close();
    }
  });
});
