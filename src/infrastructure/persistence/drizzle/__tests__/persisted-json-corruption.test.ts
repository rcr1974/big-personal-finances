import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, runMigrations, type DatabaseConnection } from "@/infrastructure/persistence/drizzle/client";
import { PersistenceCorruptionError } from "@/infrastructure/persistence/drizzle/mappers/persisted-json";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleRetirementScenarioRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleRetirementScenarioRepository";
import { annualGoals, retirementScenarios } from "@/infrastructure/persistence/drizzle/schema";

const NOW = "2026-06-15T10:00:00.000Z";
const USER_ID = "local-user";

describe("Persisted JSON corruption handling (SEC-02)", () => {
  let connection: DatabaseConnection;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await connection.close();
  });

  it("goal.mapper lanza PersistenceCorruptionError y loguea error si scope_ids_json no es JSON válido", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const repo = new DrizzleAnnualGoalRepository(connection.db);

    await connection.db.insert(annualGoals).values({
      id: crypto.randomUUID(),
      userId: USER_ID,
      year: 2026,
      name: "Objetivo con JSON roto",
      type: "annual_savings",
      scope: "accounts",
      scopeIdsJson: "{not-valid-json",
      targetCents: 100_000,
      priorAccumulatedCents: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await expect(repo.findByYear(USER_ID, 2026)).rejects.toThrow(
      PersistenceCorruptionError,
    );
    expect(errorSpy).toHaveBeenCalled();
  });

  it("goal.mapper lanza PersistenceCorruptionError si scope_ids_json no es un array de strings", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const repo = new DrizzleAnnualGoalRepository(connection.db);

    await connection.db.insert(annualGoals).values({
      id: crypto.randomUUID(),
      userId: USER_ID,
      year: 2026,
      name: "Objetivo con tipo inválido",
      type: "annual_savings",
      scope: "accounts",
      scopeIdsJson: "[123, true]",
      targetCents: 100_000,
      priorAccumulatedCents: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await expect(repo.findByYear(USER_ID, 2026)).rejects.toThrow(
      PersistenceCorruptionError,
    );
    expect(errorSpy).toHaveBeenCalled();
  });

  it("retirement-scenario.mapper lanza PersistenceCorruptionError y no filtra events_json ni scenarioId en el mensaje", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const repo = new DrizzleRetirementScenarioRepository(connection.db);
    const scenarioId = "99999999-9999-4999-8999-999999999999";

    await connection.db.insert(retirementScenarios).values({
      id: scenarioId,
      userId: USER_ID,
      name: "Escenario corrupto",
      isDefault: false,
      currentAge: 45,
      targetRetirementAge: 60,
      horizonAge: 92,
      initialLiquidCapitalCents: null,
      includeIlliquidAssets: false,
      monthlyContributionCents: 100_000,
      monthlyRetirementExpenseCents: 200_000,
      publicPensionMonthlyNetCents: 150_000,
      publicPensionStartAge: 65,
      marketProfile: "base",
      customRealReturnBps: null,
      withdrawalTaxRateBps: 1900,
      referenceInflationBps: 200,
      eventsJson: "{broken-json",
      createdAt: NOW,
      updatedAt: NOW,
    });

    let caught: unknown;
    try {
      await repo.findAll(USER_ID);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(PersistenceCorruptionError);
    expect((caught as Error).message).not.toContain("events_json");
    expect((caught as Error).message).not.toContain(scenarioId);
    expect(errorSpy).toHaveBeenCalled();

    // También validamos JSON sintácticamente válido pero esquema inválido
    await connection.db.run(
      sql`UPDATE retirement_scenarios SET events_json = '[{"bad":true}]' WHERE id = ${scenarioId}`,
    );

    await expect(repo.findById(USER_ID, scenarioId)).rejects.toThrow(
      PersistenceCorruptionError,
    );
  });
});
