import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

const FIXED_ISO = "2026-11-15T10:00:00.000Z";

function createTestClock(): Clock {
  return {
    now: () => new Date(FIXED_ISO),
    nowIso: () => FIXED_ISO,
    todayIso: () => "2026-11-15",
    currentYearMonth: () => YearMonth.of(2026, 11),
  };
}

function buildValidDemoBackup(): BackupFileDto {
  const demo = DemoDataBuilder.build("test-validator-user", createTestClock());
  return {
    schemaVersion: 1,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: demo.settings.anomalyThresholdPct,
        anomalyAlertsEnabled: demo.settings.anomalyAlertsEnabled,
      },
      accounts: demo.accounts.map(({ userId: _userId, ...rest }) => rest),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(({ userId: _userId, ...rest }) => rest),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
    },
  };
}

describe("BackupIntegrityValidator (S23)", () => {
  it("acepta un backup completo válido exportado desde DemoDataBuilder y un backup vacío válido", () => {
    const valid = buildValidDemoBackup();
    expect(BackupIntegrityValidator.validate(valid)).toEqual([]);

    const empty: BackupFileDto = {
      schemaVersion: 1,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: "EUR",
          anomalyThresholdPct: 25,
          anomalyAlertsEnabled: true,
        },
        accounts: [],
        monthlyFlows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        goals: [],
      },
    };
    expect(BackupIntegrityValidator.validate(empty)).toEqual([]);
  });

  it("detecta schemaVersion distinta de 1 en runtime", () => {
    const backup = buildValidDemoBackup();
    const invalidVersionBackup = {
      ...backup,
      schemaVersion: 2,
    } as unknown as BackupFileDto;

    const errors = BackupIntegrityValidator.validate(invalidVersionBackup);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("schemaVersion"))).toBe(true);
  });

  it("detecta IDs duplicados en accounts, vehicles, monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackup();
    const firstAccount = backup.data.accounts[0];
    const firstVehicle = backup.data.vehicles[0];
    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    const firstTx = backup.data.transactions[0];
    const firstGoal = backup.data.goals[0];

    expect(firstAccount).toBeDefined();
    expect(firstVehicle).toBeDefined();
    expect(firstFlow).toBeDefined();
    expect(firstVal).toBeDefined();
    expect(firstTx).toBeDefined();
    expect(firstGoal).toBeDefined();

    if (
      !firstAccount ||
      !firstVehicle ||
      !firstFlow ||
      !firstVal ||
      !firstTx ||
      !firstGoal
    ) {
      return;
    }

    const withDupAccounts: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        accounts: [...backup.data.accounts, { ...firstAccount }],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupAccounts).some((e) =>
        e.includes(firstAccount.id),
      ),
    ).toBe(true);

    const withDupVehicles: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        vehicles: [...backup.data.vehicles, { ...firstVehicle }],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupVehicles).some((e) =>
        e.includes(firstVehicle.id),
      ),
    ).toBe(true);

    const withDupFlows: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        monthlyFlows: [
          ...backup.data.monthlyFlows,
          { ...firstFlow, yearMonth: "2025-01" },
        ],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupFlows).some((e) =>
        e.includes(firstFlow.id),
      ),
    ).toBe(true);

    const withDupVals: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        valuations: [
          ...backup.data.valuations,
          { ...firstVal, yearMonth: "2025-01" },
        ],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupVals).some((e) =>
        e.includes(firstVal.id),
      ),
    ).toBe(true);

    const withDupTx: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        transactions: [...backup.data.transactions, { ...firstTx }],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupTx).some((e) =>
        e.includes(firstTx.id),
      ),
    ).toBe(true);

    const withDupGoals: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        goals: [...backup.data.goals, { ...firstGoal }],
      },
    };
    expect(
      BackupIntegrityValidator.validate(withDupGoals).some((e) =>
        e.includes(firstGoal.id),
      ),
    ).toBe(true);
  });

  it("detecta claves únicas compuestas duplicadas (accountId, yearMonth) en monthlyFlows y (vehicleId, yearMonth) en valuations", () => {
    const backup = buildValidDemoBackup();
    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    if (!firstFlow || !firstVal) {
      return;
    }

    const dupFlowKey: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        monthlyFlows: [
          ...backup.data.monthlyFlows,
          {
            ...firstFlow,
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
        ],
      },
    };
    const flowErrors = BackupIntegrityValidator.validate(dupFlowKey);
    expect(flowErrors.length).toBeGreaterThan(0);
    expect(flowErrors.some((e) => e.includes(firstFlow.yearMonth))).toBe(true);

    const dupValKey: BackupFileDto = {
      ...backup,
      data: {
        ...backup.data,
        valuations: [
          ...backup.data.valuations,
          {
            ...firstVal,
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          },
        ],
      },
    };
    const valErrors = BackupIntegrityValidator.validate(dupValKey);
    expect(valErrors.length).toBeGreaterThan(0);
    expect(valErrors.some((e) => e.includes(firstVal.yearMonth))).toBe(true);
  });

  it("detecta claves foráneas rotas en monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackup();
    const missingId = "99999999-9999-4999-8999-999999999999";

    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    const sellTx = backup.data.transactions.find((t) => t.type === "sell");
    const firstGoal = backup.data.goals[0];
    if (!firstFlow || !firstVal || !buyTx || !sellTx || !firstGoal) {
      return;
    }

    // monthlyFlow -> account inexistente
    const brokenFlow = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        monthlyFlows: [{ ...firstFlow, accountId: missingId }],
      },
    });
    expect(brokenFlow.some((e) => e.includes(missingId))).toBe(true);

    // valuation -> vehicle inexistente
    const brokenVal = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        valuations: [{ ...firstVal, vehicleId: missingId }],
      },
    });
    expect(brokenVal.some((e) => e.includes(missingId))).toBe(true);

    // transaction -> sourceAccountId / targetVehicleId / sourceVehicleId / targetAccountId inexistentes
    const brokenTx = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        transactions: [
          { ...buyTx, sourceAccountId: missingId, targetVehicleId: missingId },
          { ...sellTx, sourceVehicleId: missingId, targetAccountId: missingId },
        ],
      },
    });
    expect(brokenTx.length).toBeGreaterThanOrEqual(4);

    // goal scope=accounts -> scopeId huérfano
    const brokenGoalAccounts = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        goals: [
          {
            ...firstGoal,
            scope: "accounts",
            scopeIds: [missingId],
          },
        ],
      },
    });
    expect(brokenGoalAccounts.some((e) => e.includes(missingId))).toBe(true);

    // goal scope=vehicles -> scopeId huérfano
    const brokenGoalVehicles = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        goals: [
          {
            ...firstGoal,
            type: "annual_savings",
            scope: "vehicles",
            scopeIds: [missingId],
          },
        ],
      },
    });
    expect(brokenGoalVehicles.some((e) => e.includes(missingId))).toBe(true);
  });

  it("detecta violaciones de matriz de participantes y desajuste date/yearMonth en transactions", () => {
    const backup = buildValidDemoBackup();
    const account0 = backup.data.accounts[0];
    const vehicle0 = backup.data.vehicles[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    if (!account0 || !vehicle0 || !buyTx) {
      return;
    }

    // 1. buy con targetAccountId no nulo e isFullLiquidation = true
    const badParticipants = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        transactions: [
          {
            ...buyTx,
            targetAccountId: account0.id,
            isFullLiquidation: true,
          },
        ],
      },
    });
    expect(badParticipants.length).toBeGreaterThan(0);

    // 2. transfer con misma cuenta origen y destino
    const selfTransfer = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        transactions: [
          {
            ...buyTx,
            type: "transfer",
            sourceAccountId: account0.id,
            targetAccountId: account0.id,
            sourceVehicleId: null,
            targetVehicleId: null,
          },
        ],
      },
    });
    expect(selfTransfer.length).toBeGreaterThan(0);

    // 3. yearMonth incoherente con date
    const mismatchedMonth = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        transactions: [
          {
            ...buyTx,
            date: "2026-08-10",
            yearMonth: "2026-09",
          },
        ],
      },
    });
    expect(mismatchedMonth.some((e) => e.includes("yearMonth"))).toBe(true);
  });

  it("detecta violaciones de matriz type × scope en goals e importes monetarios no enteros seguros", () => {
    const backup = buildValidDemoBackup();
    const vehicle0 = backup.data.vehicles[0];
    const firstGoal = backup.data.goals[0];
    const firstAccount = backup.data.accounts[0];
    if (!vehicle0 || !firstGoal || !firstAccount) {
      return;
    }

    // spending_cap no admite scope vehicles
    const badGoalScope = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        goals: [
          {
            ...firstGoal,
            type: "spending_cap",
            scope: "vehicles",
            scopeIds: [vehicle0.id],
          },
        ],
      },
    });
    expect(badGoalScope.length).toBeGreaterThan(0);

    // net_worth_target no admite priorAccumulatedCents > 0
    const badNetWorthPrior = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        goals: [
          {
            ...firstGoal,
            type: "net_worth_target",
            scope: "global",
            scopeIds: [],
            priorAccumulatedCents: 100_000,
          },
        ],
      },
    });
    expect(badNetWorthPrior.length).toBeGreaterThan(0);

    // Importe monetario fuera de entero seguro (Money.fromCents)
    const unsafeCents = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        accounts: [
          {
            ...firstAccount,
            initialBalanceCents: Number.MAX_SAFE_INTEGER + 100,
          },
          ...backup.data.accounts.slice(1),
        ],
      },
    });
    expect(unsafeCents.length).toBeGreaterThan(0);
  });

  it("rechaza cadenas de solo espacios en name e institution de accounts y vehicles", () => {
    const backup = buildValidDemoBackup();
    const firstAccount = backup.data.accounts[0];
    const firstVehicle = backup.data.vehicles[0];
    if (!firstAccount || !firstVehicle) {
      return;
    }

    const blankAccountErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        accounts: [
          { ...firstAccount, name: "   ", institution: " \t " },
          ...backup.data.accounts.slice(1),
        ],
      },
    });
    expect(blankAccountErrors.some((e) => e.includes("name"))).toBe(true);
    expect(blankAccountErrors.some((e) => e.includes("institution"))).toBe(
      true,
    );

    const blankVehicleErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        vehicles: [
          { ...firstVehicle, name: "   ", institution: "   " },
          ...backup.data.vehicles.slice(1),
        ],
      },
    });
    expect(blankVehicleErrors.some((e) => e.includes("name"))).toBe(true);
    expect(blankVehicleErrors.some((e) => e.includes("institution"))).toBe(
      true,
    );
  });
});
