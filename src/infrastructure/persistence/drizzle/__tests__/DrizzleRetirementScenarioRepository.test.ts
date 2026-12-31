import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRetirementScenario } from "@/domain/entities/RetirementScenario";
import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { BackupFileV11Schema } from "@/shared/contracts/backup.contract";

const FIXED_ISO = "2026-04-19T10:00:00.000Z";
const USER_A = "user-retirement-a";
const USER_B = "user-retirement-b";

class FixedClock implements Clock {
  now(): Date {
    return new Date(FIXED_ISO);
  }
  nowIso(): string {
    return FIXED_ISO;
  }
  todayIso(): string {
    return FIXED_ISO.slice(0, 10);
  }
  currentYearMonth(): YearMonth {
    return YearMonth.of(2026, 4);
  }
}

describe("DrizzleRetirementScenarioRepository & Backup v9 integration (SQLite :memory: 0000..0010)", () => {
  let container: AppContainer;

  beforeEach(async () => {
    container = await createContainer({
      databaseUrl: ":memory:",
      clock: new FixedClock(),
      migrate: true,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ejecuta CRUD completo, ordena isDefault primero y updatedAt desc, y serializa events_json", async () => {
    const repo = container.repositories.retirementScenarios;

    const olderNonDefault = createRetirementScenario({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "Escenario antiguo",
      isDefault: false,
      currentAge: 45,
      targetRetirementAge: 60,
      horizonAge: 92,
      initialLiquidCapitalCents: null,
      includeIlliquidAssets: false,
      monthlyContributionCents: 100_000,
      monthlyRetirementExpenseCents: 220_000,
      publicPensionMonthlyNetCents: 180_000,
      publicPensionStartAge: 65,
      marketProfile: "prudent",
      customRealReturnBps: null,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      events: [],
      createdAt: "2026-04-10T10:00:00.000Z",
      updatedAt: "2026-04-10T10:00:00.000Z",
    });

    const newerNonDefault = createRetirementScenario({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_A,
      name: "Escenario reciente",
      isDefault: false,
      currentAge: 45,
      targetRetirementAge: 58,
      horizonAge: 92,
      initialLiquidCapitalCents: 15_000_000,
      includeIlliquidAssets: true,
      monthlyContributionCents: 130_000,
      monthlyRetirementExpenseCents: 250_000,
      publicPensionMonthlyNetCents: 190_000,
      publicPensionStartAge: 65,
      marketProfile: "custom",
      customRealReturnBps: 375,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      events: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Convenio Especial SS",
          kind: "expense",
          frequency: "monthly",
          templateKey: "ss_special_agreement",
          amountCents: 45_000,
          startAge: 60,
          endAge: 65,
          isInflationIndexed: true,
        },
      ],
      createdAt: "2026-04-12T10:00:00.000Z",
      updatedAt: "2026-04-15T10:00:00.000Z",
    });

    const defaultScenario = createRetirementScenario({
      id: "33333333-3333-4333-8333-333333333333",
      userId: USER_A,
      name: "Escenario principal",
      isDefault: true,
      currentAge: 45,
      targetRetirementAge: 58,
      horizonAge: 92,
      initialLiquidCapitalCents: null,
      includeIlliquidAssets: false,
      monthlyContributionCents: 120_000,
      monthlyRetirementExpenseCents: 240_000,
      publicPensionMonthlyNetCents: 195_650,
      publicPensionStartAge: 65,
      marketProfile: "base",
      customRealReturnBps: null,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      events: [],
      createdAt: "2026-04-01T10:00:00.000Z",
      updatedAt: "2026-04-01T10:00:00.000Z",
    });

    await repo.save(USER_A, olderNonDefault);
    await repo.save(USER_A, newerNonDefault);
    await repo.save(USER_A, defaultScenario);

    expect(await repo.countByUser(USER_A)).toBe(3);

    const ordered = await repo.findAll(USER_A);
    expect(ordered.map((s) => s.id)).toEqual([
      defaultScenario.id,
      newerNonDefault.id,
      olderNonDefault.id,
    ]);
    expect(ordered[1]?.events).toHaveLength(1);
    expect(ordered[1]?.events[0]?.name).toBe("Convenio Especial SS");

    const updated = createRetirementScenario({
      ...newerNonDefault,
      name: "Escenario reciente editado",
      isDefault: true,
      events: [
        ...newerNonDefault.events,
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          name: "Bonus puntual",
          kind: "income",
          frequency: "one_time",
          templateKey: "lump_sum",
          amountCents: 2_500_000,
          startAge: 58,
          endAge: null,
          isInflationIndexed: false,
        },
      ],
      updatedAt: "2026-04-19T10:00:00.000Z",
    });

    await repo.clearDefaultByUser(USER_A, updated.id);
    await repo.update(USER_A, updated);

    const fetched = await repo.findById(USER_A, updated.id);
    expect(fetched?.name).toBe("Escenario reciente editado");
    expect(fetched?.isDefault).toBe(true);
    expect(fetched?.events).toHaveLength(2);

    const oldDefaultAfterClear = await repo.findById(USER_A, defaultScenario.id);
    expect(oldDefaultAfterClear?.isDefault).toBe(false);

    await repo.delete(USER_A, olderNonDefault.id);
    expect(await repo.countByUser(USER_A)).toBe(2);
    expect(await repo.findById(USER_A, olderNonDefault.id)).toBeNull();
  });

  it("garantiza aislamiento estricto por userId en lectura, actualización y borrado", async () => {
    const repo = container.repositories.retirementScenarios;
    const scenarioA = createRetirementScenario({
      id: "44444444-4444-4444-8444-444444444444",
      userId: USER_A,
      name: "Solo de A",
      isDefault: true,
      currentAge: 42,
      targetRetirementAge: 60,
      horizonAge: 92,
      initialLiquidCapitalCents: null,
      includeIlliquidAssets: false,
      monthlyContributionCents: 80_000,
      monthlyRetirementExpenseCents: 200_000,
      publicPensionMonthlyNetCents: 170_000,
      publicPensionStartAge: 65,
      marketProfile: "base",
      customRealReturnBps: null,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      events: [],
      nowIso: FIXED_ISO,
    });

    await repo.save(USER_A, scenarioA);

    expect(await repo.findAll(USER_B)).toEqual([]);
    expect(await repo.findById(USER_B, scenarioA.id)).toBeNull();
    expect(await repo.countByUser(USER_B)).toBe(0);

    await repo.clearDefaultByUser(USER_B);
    await repo.update(USER_B, { ...scenarioA, name: "Intento de B" });
    await repo.delete(USER_B, scenarioA.id);
    await repo.deleteAllByUser(USER_B);

    const intact = await repo.findById(USER_A, scenarioA.id);
    expect(intact?.name).toBe("Solo de A");
    expect(intact?.isDefault).toBe(true);
  });

  it("integra LoadDemoData (2 escenarios A/B), ExportBackupJson v9, Preview/Import round-trip v9, retrocompatibilidad v8 y ResetAppData", async () => {
    const loaded = await container.useCases.settings.loadDemoData.execute(USER_A);
    expect(loaded.counts.retirementScenarios).toBe(2);

    const demoScenarios =
      await container.repositories.retirementScenarios.findAll(USER_A);
    expect(demoScenarios).toHaveLength(2);
    expect(demoScenarios[0]?.name).toBe("Retiro 58 con convenio");
    expect(demoScenarios[0]?.isDefault).toBe(true);
    expect(demoScenarios[1]?.name).toBe("Retiro 58 sin convenio");

    const exportedV9 = BackupFileV11Schema.parse(
      await container.useCases.backup.exportJson.execute(USER_A),
    );
    expect(exportedV9.schemaVersion).toBe(11);
    expect(exportedV9.data.retirementScenarios).toHaveLength(2);

    await container.useCases.settings.resetAppData.execute(USER_A);
    expect(
      await container.repositories.retirementScenarios.countByUser(USER_A),
    ).toBe(0);

    const previewV9 = await container.useCases.backup.previewImport.execute(
      USER_A,
      exportedV9,
    );
    expect(previewV9.isValid).toBe(true);
    expect(previewV9.schemaVersion).toBe(11);
    expect(previewV9.incomingCounts?.retirementScenarios).toBe(2);
    expect(previewV9.currentCounts.retirementScenarios).toBe(0);

    const importedV9 = await container.useCases.backup.importJson.execute(
      USER_A,
      exportedV9,
    );
    expect(importedV9.counts.retirementScenarios).toBe(2);
    expect(
      await container.repositories.retirementScenarios.countByUser(USER_A),
    ).toBe(2);

    // Retrocompatibilidad v8 -> v11: un backup v8 sin retirementScenarios ni snapshots scope="vehicle" importa 0 escenarios
    const {
      marketFundSheets: _mfs,
      marketFundMonthlyQuotes: _mfmq,
      retirementScenarios: _omitted,
      ...v8Base
    } = exportedV9.data;
    const legacyV8Payload = {
      ...exportedV9,
      schemaVersion: 8 as const,
      data: {
        ...v8Base,
        instrumentXraySnapshots: v8Base.instrumentXraySnapshots.filter(
          (snap) =>
            snap.scope !== "vehicle" &&
            snap.yahooTicker !== null &&
            snap.fetchedAt !== null,
        ),
      },
    };

    const previewV8 = await container.useCases.backup.previewImport.execute(
      USER_A,
      legacyV8Payload,
    );
    expect(previewV8.isValid).toBe(true);
    expect(previewV8.schemaVersion).toBe(8);
    expect(previewV8.incomingCounts?.retirementScenarios).toBe(0);

    const importedV8 = await container.useCases.backup.importJson.execute(
      USER_A,
      legacyV8Payload,
    );
    expect(importedV8.counts.retirementScenarios).toBe(0);
    expect(
      await container.repositories.retirementScenarios.countByUser(USER_A),
    ).toBe(0);
  });

  it("hace rollback real en SQLite vía DrizzleUnitOfWork si falla save o update tras clearDefaultByUser", async () => {
    const baseInput = {
      name: "Escenario Principal",
      isDefault: true,
      currentAge: 45,
      targetRetirementAge: 58,
      horizonAge: 92,
      initialLiquidCapitalCents: null,
      includeIlliquidAssets: false,
      monthlyContributionCents: 120_000,
      monthlyRetirementExpenseCents: 240_000,
      publicPensionMonthlyNetCents: 180_000,
      publicPensionStartAge: 65,
      marketProfile: "base" as const,
      customRealReturnBps: null,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      events: [],
    };

    const scenarioA = await container.useCases.retirement.createScenario.execute(
      USER_A,
      baseInput,
    );
    const scenarioB = await container.useCases.retirement.createScenario.execute(
      USER_A,
      { ...baseInput, name: "Escenario Secundario", isDefault: false },
    );

    await container.db.run(
      sql.raw(`
        CREATE TRIGGER abort_retirement_insert
        BEFORE INSERT ON retirement_scenarios
        WHEN NEW.name = 'Trigger Fail Create'
        BEGIN
          SELECT RAISE(ABORT, 'simulated mid-tx insert failure');
        END;
      `),
    );

    await expect(
      container.useCases.retirement.createScenario.execute(USER_A, {
        ...baseInput,
        name: "Trigger Fail Create",
        isDefault: true,
      }),
    ).rejects.toThrow();

    const afterFailedCreateA =
      await container.repositories.retirementScenarios.findById(
        USER_A,
        scenarioA.id,
      );
    expect(afterFailedCreateA?.isDefault).toBe(true);
    expect(
      await container.repositories.retirementScenarios.countByUser(USER_A),
    ).toBe(2);

    await container.db.run(
      sql.raw(`
        CREATE TRIGGER abort_retirement_update
        BEFORE UPDATE ON retirement_scenarios
        WHEN NEW.name = 'Trigger Fail Update'
        BEGIN
          SELECT RAISE(ABORT, 'simulated mid-tx update failure');
        END;
      `),
    );

    await expect(
      container.useCases.retirement.updateScenario.execute(
        USER_A,
        scenarioB.id,
        {
          name: "Trigger Fail Update",
          isDefault: true,
        },
      ),
    ).rejects.toThrow();

    const afterFailedUpdateA =
      await container.repositories.retirementScenarios.findById(
        USER_A,
        scenarioA.id,
      );
    const afterFailedUpdateB =
      await container.repositories.retirementScenarios.findById(
        USER_A,
        scenarioB.id,
      );
    expect(afterFailedUpdateA?.isDefault).toBe(true);
    expect(afterFailedUpdateB?.isDefault).toBe(false);
    expect(afterFailedUpdateB?.name).toBe("Escenario Secundario");
  });
});
