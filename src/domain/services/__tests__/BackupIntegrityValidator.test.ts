import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import type {
  BackupFileDto,
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";
import {
  FIXED_ISO,
  buildValidDemoBackupV1,
  buildValidDemoBackupV2,
  buildValidDemoBackupV3,
  buildValidDemoBackupV4,
  buildValidDemoBackupV5,
} from "./fixtures/backup-validator.fixtures";

describe("BackupIntegrityValidator (v1, v2, v3, v4 y v5 — integridad core)", () => {
  it("acepta backups completos y vacíos válidos en schemaVersion 1, 2, 3, 4 y 5", () => {
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV1())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV2())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV3())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV4())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV5())).toEqual(
      [],
    );

    const emptyV1: BackupFileV1Dto = {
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
    expect(BackupIntegrityValidator.validate(emptyV1)).toEqual([]);

    const emptyV2: BackupFileV2Dto = {
      schemaVersion: 2,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV1.data,
        analysisInstruments: [],
        instrumentAnnualReturns: [],
        instrumentMonthlyReturns: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV2)).toEqual([]);

    const emptyV3: BackupFileV3Dto = {
      schemaVersion: 3,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV2.data,
        watchlistInstruments: [],
        watchlistLinks: [],
        watchlistTags: [],
        watchlistAnnualReturns: [],
        watchlistMonthlyReturns: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV3)).toEqual([]);

    const emptyV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV3.data,
        accounts: [],
        vehicles: [],
        bucketTargets: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV4)).toEqual([]);

    const emptyV5: BackupFileV5Dto = {
      schemaVersion: 5,
      exportedAt: FIXED_ISO,
      appVersion: "1.0.0",
      data: {
        ...emptyV4.data,
        vehicles: [],
        analysisInstruments: [],
        watchlistInstruments: [],
      },
    };
    expect(BackupIntegrityValidator.validate(emptyV5)).toEqual([]);
  });

  it("detecta schemaVersion distinta de 1, 2, 3, 4, 5 y 6 en runtime y valida yahooTicker en v5", () => {
    const backup = buildValidDemoBackupV5();
    const invalidVersionBackup = {
      ...backup,
      schemaVersion: 7,
    } as unknown as BackupFileDto;

    const errors = BackupIntegrityValidator.validate(invalidVersionBackup);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("schemaVersion"))).toBe(true);

    const firstVeh = backup.data.vehicles[0];
    const firstAi = backup.data.analysisInstruments[0];
    const firstWl = backup.data.watchlistInstruments[0];
    if (!firstVeh || !firstAi || !firstWl) {
      return;
    }

    const badTickersErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        vehicles: [{ ...firstVeh, yahooTicker: "https://evil.com" }],
        analysisInstruments: [{ ...firstAi, yahooTicker: "bad ticker" }],
        watchlistInstruments: [{ ...firstWl, yahooTicker: "../etc" }],
      },
    });
    expect(badTickersErrors.filter((e) => e.includes("yahooTicker"))).toHaveLength(
      3,
    );
  });

  it("detecta IDs duplicados en accounts, vehicles, monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackupV1();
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

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          accounts: [...backup.data.accounts, { ...firstAccount }],
        },
      }).some((e) => e.includes(firstAccount.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          vehicles: [...backup.data.vehicles, { ...firstVehicle }],
        },
      }).some((e) => e.includes(firstVehicle.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          monthlyFlows: [
            ...backup.data.monthlyFlows,
            { ...firstFlow, yearMonth: "2025-01" },
          ],
        },
      }).some((e) => e.includes(firstFlow.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          valuations: [
            ...backup.data.valuations,
            { ...firstVal, yearMonth: "2025-01" },
          ],
        },
      }).some((e) => e.includes(firstVal.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [...backup.data.transactions, { ...firstTx }],
        },
      }).some((e) => e.includes(firstTx.id)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [...backup.data.goals, { ...firstGoal }],
        },
      }).some((e) => e.includes(firstGoal.id)),
    ).toBe(true);
  });

  it("detecta claves únicas compuestas duplicadas (accountId, yearMonth) en monthlyFlows y (vehicleId, yearMonth) en valuations", () => {
    const backup = buildValidDemoBackupV1();
    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    if (!firstFlow || !firstVal) {
      return;
    }

    const flowErrors = BackupIntegrityValidator.validate({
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
    });
    expect(flowErrors.some((e) => e.includes(firstFlow.yearMonth))).toBe(true);

    const valErrors = BackupIntegrityValidator.validate({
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
    });
    expect(valErrors.some((e) => e.includes(firstVal.yearMonth))).toBe(true);
  });

  it("detecta claves foráneas rotas en monthlyFlows, valuations, transactions y goals", () => {
    const backup = buildValidDemoBackupV1();
    const missingId = "99999999-9999-4999-8999-999999999999";

    const firstFlow = backup.data.monthlyFlows[0];
    const firstVal = backup.data.valuations[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    const sellTx = backup.data.transactions.find((t) => t.type === "sell");
    const firstGoal = backup.data.goals[0];
    if (!firstFlow || !firstVal || !buyTx || !sellTx || !firstGoal) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          monthlyFlows: [{ ...firstFlow, accountId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          valuations: [{ ...firstVal, vehicleId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, sourceAccountId: missingId, targetVehicleId: missingId },
            { ...sellTx, sourceVehicleId: missingId, targetAccountId: missingId },
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(4);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          goals: [{ ...firstGoal, scope: "accounts", scopeIds: [missingId] }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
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
      }).some((e) => e.includes(missingId)),
    ).toBe(true);
  });

  it("detecta violaciones de matriz de participantes y desajuste date/yearMonth en transactions", () => {
    const backup = buildValidDemoBackupV1();
    const account0 = backup.data.accounts[0];
    const vehicle0 = backup.data.vehicles[0];
    const buyTx = backup.data.transactions.find((t) => t.type === "buy");
    if (!account0 || !vehicle0 || !buyTx) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, targetAccountId: account0.id, isFullLiquidation: true },
          ],
        },
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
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
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          transactions: [
            { ...buyTx, date: "2026-08-10", yearMonth: "2026-09" },
          ],
        },
      }).some((e) => e.includes("yearMonth")),
    ).toBe(true);
  });

  it("detecta violaciones de matriz type × scope en goals e importes monetarios no enteros seguros", () => {
    const backup = buildValidDemoBackupV1();
    const vehicle0 = backup.data.vehicles[0];
    const firstGoal = backup.data.goals[0];
    const firstAccount = backup.data.accounts[0];
    if (!vehicle0 || !firstGoal || !firstAccount) {
      return;
    }

    expect(
      BackupIntegrityValidator.validate({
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
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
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
      }).length,
    ).toBeGreaterThan(0);

    expect(
      BackupIntegrityValidator.validate({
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
      }).length,
    ).toBeGreaterThan(0);
  });

  it("rechaza cadenas de solo espacios en name e institution de accounts y vehicles", () => {
    const backup = buildValidDemoBackupV1();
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
