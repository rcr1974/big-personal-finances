import { describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BackupFileDto,
  BackupFileV1Dto,
  BackupFileV2Dto,
} from "@/shared/contracts/backup.contract";

const FIXED_ISO = "2026-11-15T10:00:00.000Z";

function createTestClock(): Clock {
  return {
    now: () => new Date(FIXED_ISO),
    nowIso: () => FIXED_ISO,
    todayIso: () => "2026-11-15",
    currentYearMonth: () => YearMonth.of(2026, 11),
  };
}

function buildValidDemoBackupV1(): BackupFileV1Dto {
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

function buildValidDemoBackupV2(): BackupFileV2Dto {
  const v1 = buildValidDemoBackupV1();
  const linkedVehicleId = v1.data.vehicles[0]?.id ?? null;
  const benchmarkId = "11111111-1111-4111-8111-111111111111";
  const fundInstrumentId = "22222222-2222-4222-8222-222222222222";
  const etfInstrumentId = "33333333-3333-4333-8333-333333333333";

  return {
    schemaVersion: 2,
    exportedAt: FIXED_ISO,
    appVersion: "1.0.0",
    data: {
      ...v1.data,
      analysisInstruments: [
        {
          id: benchmarkId,
          name: "MSCI World (EUR, Acumulación)",
          isinOrTicker: "NDDUWI",
          type: "index",
          linkedVehicleId: null,
          benchmarkKey: "msci_world_eur",
          isBenchmark: true,
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: fundInstrumentId,
          name: "Vanguard Global Stock Index",
          isinOrTicker: "IE00B03HD191",
          type: "fund",
          linkedVehicleId,
          benchmarkKey: null,
          isBenchmark: false,
          notes: "Vinculado a cartera",
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
        {
          id: etfInstrumentId,
          name: "iShares Core MSCI World ETF",
          isinOrTicker: "IWDA",
          type: "etf",
          linkedVehicleId: null,
          benchmarkKey: null,
          isBenchmark: false,
          notes: null,
          createdAt: FIXED_ISO,
          updatedAt: FIXED_ISO,
        },
      ],
      instrumentAnnualReturns: [
        {
          id: "44444444-4444-4444-8444-444444444441",
          instrumentId: benchmarkId,
          year: 2024,
          returnBps: 2660,
          source: "system_seed",
          updatedAt: FIXED_ISO,
        },
        {
          id: "44444444-4444-4444-8444-444444444442",
          instrumentId: fundInstrumentId,
          year: 2024,
          returnBps: 2635,
          source: "manual",
          updatedAt: FIXED_ISO,
        },
      ],
      instrumentMonthlyReturns: [
        {
          id: "55555555-5555-4555-8555-555555555551",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-01",
          closePrice: "105.420",
          returnBps: 312,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
        {
          id: "55555555-5555-4555-8555-555555555552",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-02",
          closePrice: "104.800",
          returnBps: null,
          source: "csv",
          updatedAt: FIXED_ISO,
        },
        {
          id: "55555555-5555-4555-8555-555555555553",
          instrumentId: etfInstrumentId,
          yearMonth: "2025-03",
          closePrice: null,
          returnBps: -145,
          source: "manual",
          updatedAt: FIXED_ISO,
        },
      ],
    },
  };
}

describe("BackupIntegrityValidator (v1 y v2)", () => {
  it("acepta backups completos y vacíos válidos tanto en schemaVersion 1 como en schemaVersion 2", () => {
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV1())).toEqual(
      [],
    );
    expect(BackupIntegrityValidator.validate(buildValidDemoBackupV2())).toEqual(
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
  });

  it("detecta schemaVersion distinta de 1 y 2 en runtime", () => {
    const backup = buildValidDemoBackupV2();
    const invalidVersionBackup = {
      ...backup,
      schemaVersion: 3,
    } as unknown as BackupFileDto;

    const errors = BackupIntegrityValidator.validate(invalidVersionBackup);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("schemaVersion"))).toBe(true);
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

  it("en v2 valida integridad referencial de linkedVehicleId, unicidad de IDs y benchmarkKey, y textos en blanco de analysisInstruments", () => {
    const backup = buildValidDemoBackupV2();
    const missingVehicleId = "99999999-9999-4999-8999-999999999999";
    const benchmark = backup.data.analysisInstruments[0];
    const fund = backup.data.analysisInstruments[1];
    if (!benchmark || !fund) {
      return;
    }

    // linkedVehicleId inexistente en vehicles
    const brokenLinkedVehicle = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, linkedVehicleId: missingVehicleId },
        ],
      },
    });
    expect(
      brokenLinkedVehicle.some((e) => e.includes(missingVehicleId)),
    ).toBe(true);

    // ID duplicado en analysisInstruments
    const duplicateInstrumentId = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          ...backup.data.analysisInstruments,
          { ...fund, benchmarkKey: null },
        ],
      },
    });
    expect(
      duplicateInstrumentId.some((e) => e.includes(fund.id)),
    ).toBe(true);

    // benchmarkKey duplicado no nulo (incluyendo espacios alrededor)
    const duplicateBenchmarkKey = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, benchmarkKey: " msci_world_eur " },
        ],
      },
    });
    expect(
      duplicateBenchmarkKey.some((e) => e.includes("msci_world_eur")),
    ).toBe(true);

    // name y benchmarkKey de solo espacios
    const blankFields = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        analysisInstruments: [
          benchmark,
          { ...fund, name: "   ", benchmarkKey: "  " },
        ],
      },
    });
    expect(blankFields.some((e) => e.includes("name"))).toBe(true);
    expect(blankFields.some((e) => e.includes("benchmarkKey"))).toBe(true);
  });

  it("en v2 valida FKs de instrumentId, unicidad de ID y claves compuestas en instrumentAnnualReturns e instrumentMonthlyReturns", () => {
    const backup = buildValidDemoBackupV2();
    const missingInstrumentId = "88888888-8888-4888-8888-888888888888";
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Annual: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            { ...firstAnnual, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Annual: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            { ...firstAnnual, year: 2020 },
          ],
        },
      }).some((e) => e.includes(firstAnnual.id)),
    ).toBe(true);

    // Annual: clave compuesta (instrumentId, year) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentAnnualReturns: [
            ...backup.data.instrumentAnnualReturns,
            {
              ...firstAnnual,
              id: "77777777-7777-4777-8777-777777777771",
            },
          ],
        },
      }).some((e) => e.includes(String(firstAnnual.year))),
    ).toBe(true);

    // Monthly: FK instrumentId rota
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            { ...firstMonthly, instrumentId: missingInstrumentId },
          ],
        },
      }).some((e) => e.includes(missingInstrumentId)),
    ).toBe(true);

    // Monthly: ID duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            { ...firstMonthly, yearMonth: "2024-01" },
          ],
        },
      }).some((e) => e.includes(firstMonthly.id)),
    ).toBe(true);

    // Monthly: clave compuesta (instrumentId, yearMonth) duplicada
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          instrumentMonthlyReturns: [
            ...backup.data.instrumentMonthlyReturns,
            {
              ...firstMonthly,
              id: "77777777-7777-4777-8777-777777777772",
            },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);
  });

  it("en v2 valida el invariante mensual (closePrice !== null || returnBps !== null) y los rangos de año, returnBps y closePrice", () => {
    const backup = buildValidDemoBackupV2();
    const firstAnnual = backup.data.instrumentAnnualReturns[0];
    const firstMonthly = backup.data.instrumentMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Monthly con closePrice === null y returnBps === null
    const bothNullErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: null, returnBps: null },
        ],
      },
    });
    expect(bothNullErrors.length).toBeGreaterThan(0);
    expect(
      bothNullErrors.some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);

    // Monthly con closePrice inválido ("0" o más de 6 decimales) y returnBps fuera de rango
    const invalidMonthlyValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentMonthlyReturns: [
          { ...firstMonthly, closePrice: "0", returnBps: -10001 },
        ],
      },
    });
    expect(invalidMonthlyValues.length).toBeGreaterThanOrEqual(2);

    // Annual con year y returnBps fuera de rango
    const invalidAnnualValues = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        instrumentAnnualReturns: [
          { ...firstAnnual, year: 1899, returnBps: 1_000_001 },
        ],
      },
    });
    expect(invalidAnnualValues.length).toBeGreaterThanOrEqual(2);

    // Coherencia isBenchmark <-> benchmarkKey
    const firstInstrument = backup.data.analysisInstruments[0];
    if (firstInstrument) {
      const mismatchedBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: "msci_world_eur", isBenchmark: false },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        mismatchedBenchmark.some((e) => e.includes("isBenchmark")),
      ).toBe(true);

      const missingKeyForBenchmark = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          analysisInstruments: [
            { ...firstInstrument, benchmarkKey: null, isBenchmark: true },
            ...backup.data.analysisInstruments.slice(1),
          ],
        },
      });
      expect(
        missingKeyForBenchmark.some((e) => e.includes("benchmarkKey")),
      ).toBe(true);
    }
  });
});
