import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";

const USER_ID = "user-a";
const OTHER_USER_ID = "user-b";

describe("GetDashboardSnapshotUseCase sobre SQLite :memory: (S20)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("devuelve snapshot vacío coherente (hasData: false) sin contaminarse con datos de otro usuario", async () => {
    // Datos de otro usuario que no deben aparecer en USER_ID
    const otherAcc = await container.useCases.accounts.create.execute(
      OTHER_USER_ID,
      {
        name: "Cuenta Ajena",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 9_999_999,
        startMonth: "2026-01",
      },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      OTHER_USER_ID,
      otherAcc.id,
      "2026-05",
      { incomeCents: 500_000, expenseCents: 100_000, adjustmentCents: 0 },
    );
    await container.useCases.vehicles.create.execute(OTHER_USER_ID, {
      name: "Fondo Ajeno",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 5_000_000,
      startMonth: "2026-01",
    });
    await container.useCases.goals.create.execute(OTHER_USER_ID, {
      year: 2026,
      name: "Objetivo Ajeno",
      type: "annual_savings",
      scope: "global",
      targetCents: 1_000_000,
    });

    const snapshot =
      await container.useCases.dashboard.getSnapshot.execute(USER_ID);

    expect(GetDashboardSnapshotResponseSchema.parse(snapshot)).toEqual({
      asOfMonth: "2026-06",
      range: "1y",
      hasData: false,
      pendingCloseMonth: null,
      kpis: {
        netWorthCents: 0,
        netWorthMoMDeltaCents: null,
        netWorthMoMDeltaRatio: null,
        hasEstimatedValues: false,
        liquidityCents: 0,
        liquidityShareRatio: null,
        portfolioCents: 0,
        portfolioGainLossCents: 0,
        portfolioGainLossRatio: null,
        monthlySavingsCents: 0,
        savingsRateRatio: null,
        savingsReferenceMonth: null,
        isSavingsMonthClosed: false,
      },
      netWorthHistory: [],
      distribution: {
        totalPositiveAssetsCents: 0,
        byAssetType: [],
        byInstitution: [],
      },
      goalsPulse: {
        year: 2026,
        totalGoalsCount: 0,
        topGoals: [],
      },
      accountsSummary: [],
    });
  });

  it("compone patrimonio completo multi-mes con coherencia exacta frente a calculadoras, MoM, pendingCloseMonth, top 4 objetivos, cuentas activas y solo lectura", async () => {
    // Datos de otro usuario para validar aislamiento
    await container.useCases.accounts.create.execute(OTHER_USER_ID, {
      name: "Ajena",
      institution: "Santander",
      type: "checking",
      initialBalanceCents: 8_000_000,
      startMonth: "2026-04",
    });

    // 2 cuentas activas + 1 archivada (inician en 2026-04)
    const checking = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Nómina",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 500_000,
      startMonth: "2026-04",
    });
    const savings = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 1_000_000,
      startMonth: "2026-04",
    });
    const archived = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Vieja",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: "2026-04",
    });
    clock.setIso("2026-04-20T10:00:00.000Z");
    await container.useCases.accounts.archive.execute(USER_ID, archived.id);

    // 2 vehículos (inician en 2026-04)
    clock.setIso("2026-06-15T10:00:00.000Z");
    const fund = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard Global",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 2_000_000,
      startMonth: "2026-04",
    });
    const etf = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "iShares MSCI World",
      type: "etf",
      institution: "Trade Republic",
      initialValueCents: 500_000,
      startMonth: "2026-04",
    });

    // 2026-04 cerrado completamente:
    // checking: +300k inc, -100k exp -> +200k => closing 700k
    // savings: 0/0 => closing 1_000k (total liquidity 2026-04 = 1_700k)
    // fund val 2_100k, etf val 550k (total portfolio 2026-04 = 2_650k; netWorth = 4_350k)
    await container.useCases.monthlyClose.execute.execute(USER_ID, {
      yearMonth: "2026-04",
      flows: [
        {
          accountId: checking.id,
          incomeCents: 300_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        },
        {
          accountId: savings.id,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
        },
        {
          accountId: archived.id,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        { vehicleId: fund.id, totalValueCents: 2_100_000 },
        { vehicleId: etf.id, totalValueCents: 550_000 },
      ],
    });

    // 2026-05 abierto (flujos sin cerrar + compra de 200k al fondo + valoraciones explícitas):
    // checking: opening 700k + 300k - 100k - 200k(buy) = 700k
    // savings: opening 1_000k => 1_000k (total liquidity 2026-05 = 1_700k)
    // fund val 2_400k, etf val 600k (total portfolio 2026-05 = 3_000k; netWorth 2026-05 = 4_700k)
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-05-10",
      type: "buy",
      sourceAccountId: checking.id,
      targetVehicleId: fund.id,
      amountCents: 200_000,
    });
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      checking.id,
      "2026-05",
      { incomeCents: 300_000, expenseCents: 100_000, adjustmentCents: 0 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fund.id,
      "2026-05",
      { totalValueCents: 2_400_000 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      etf.id,
      "2026-05",
      { totalValueCents: 600_000 },
    );

    // 2026-06 (asOfMonth) abierto:
    // checking: opening 700k + 400k - 150k = 950k; savings: 1_050k (+50k inc) => liquidity 2026-06 = 2_000k
    // fund val 2_600k (explícita), etf sin valoración en 2026-06 (carry-forward 600k -> estimado)
    // portfolio 2026-06 = 3_200k; netContributed = 2_000k + 500k + 200k = 2_700k; gainLoss = +500k
    // netWorth 2026-06 = 2_000k + 3_200k = 5_200k
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      checking.id,
      "2026-06",
      { incomeCents: 400_000, expenseCents: 150_000, adjustmentCents: 0 },
    );
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      savings.id,
      "2026-06",
      { incomeCents: 50_000, expenseCents: 0, adjustmentCents: 0 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fund.id,
      "2026-06",
      { totalValueCents: 2_600_000 },
    );

    // 5 objetivos en 2026: completed, ahead, on_track, behind, exceeded
    // Total gastos 2026 = 100k + 100k + 150k = 350k
    // Total ahorro 2026 = (300-100) + (300-100) + (450-150) = 700k
    // Mes 6/12 => expectedPaceRatio = 0.50
    clock.setIso("2026-06-01T10:00:00.000Z");
    const goalCompleted = await container.useCases.goals.create.execute(
      USER_ID,
      {
        year: 2026,
        name: "Objetivo Completed",
        type: "net_worth_target",
        scope: "global",
        targetCents: 4_000_000, // 5_200k >= 4_000k -> completed
      },
    );
    clock.setIso("2026-06-02T10:00:00.000Z");
    const goalAhead = await container.useCases.goals.create.execute(USER_ID, {
      year: 2026,
      name: "Objetivo Ahead",
      type: "annual_savings",
      scope: "global",
      targetCents: 1_000_000, // 700k / 1_000k = 70% -> ahead
    });
    clock.setIso("2026-06-03T10:00:00.000Z");
    const goalOnTrack = await container.useCases.goals.create.execute(USER_ID, {
      year: 2026,
      name: "Objetivo OnTrack",
      type: "annual_savings",
      scope: "global",
      targetCents: 1_400_000, // 700k / 1_400k = 50% -> on_track
    });
    clock.setIso("2026-06-04T10:00:00.000Z");
    const goalBehind = await container.useCases.goals.create.execute(USER_ID, {
      year: 2026,
      name: "Objetivo Behind",
      type: "annual_savings",
      scope: "global",
      targetCents: 3_000_000, // 700k / 3_000k = 23.3% -> behind
    });
    clock.setIso("2026-06-05T10:00:00.000Z");
    const goalExceeded = await container.useCases.goals.create.execute(
      USER_ID,
      {
        year: 2026,
        name: "Objetivo Exceeded",
        type: "spending_cap",
        scope: "global",
        targetCents: 300_000, // 350k > 300k -> exceeded
      },
    );

    clock.setIso("2026-06-15T10:00:00.000Z");

    // Capturar conteos antes para verificar solo lectura
    const flowsBefore = await container.repositories.monthlyFlows.findAll(USER_ID);
    const valsBefore = await container.repositories.valuations.findAll(USER_ID);

    const snapshot =
      await container.useCases.dashboard.getSnapshot.execute(USER_ID);

    expect(GetDashboardSnapshotResponseSchema.parse(snapshot)).toEqual(snapshot);
    expect(snapshot.hasData).toBe(true);
    expect(snapshot.asOfMonth).toBe("2026-06");
    expect(snapshot.range).toBe("1y");

    // 2026-05 está abierto -> pendingCloseMonth debe ser "2026-05"
    expect(snapshot.pendingCloseMonth).toBe("2026-05");

    // Coherencia exacta con BalanceCalculator y PortfolioCalculator
    const expectedFlows = await container.useCases.monthlyFlows.getByMonth.execute(
      USER_ID,
      "2026-06",
    );
    const expectedPortfolio =
      await container.useCases.portfolio.getOverview.execute(USER_ID, {
        asOfMonth: "2026-06",
        range: "1y",
      });

    expect(snapshot.kpis.liquidityCents).toBe(
      expectedFlows.totals.closingBalanceCents,
    );
    expect(snapshot.kpis.liquidityCents).toBe(2_000_000);
    expect(snapshot.kpis.portfolioCents).toBe(
      expectedPortfolio.kpis.totalValueCents,
    );
    expect(snapshot.kpis.portfolioCents).toBe(3_200_000);
    expect(snapshot.kpis.netWorthCents).toBe(5_200_000);
    expect(snapshot.kpis.netWorthCents).toBe(
      snapshot.kpis.liquidityCents + snapshot.kpis.portfolioCents,
    );
    expect(snapshot.kpis.netWorthMoMDeltaCents).toBe(500_000); // 5_200k - 4_700k
    expect(snapshot.kpis.netWorthMoMDeltaRatio).toBeCloseTo(
      500_000 / 4_700_000,
      10,
    );
    expect(snapshot.kpis.hasEstimatedValues).toBe(true);
    expect(snapshot.kpis.liquidityShareRatio).toBeCloseTo(
      2_000_000 / 5_200_000,
      10,
    );
    expect(snapshot.kpis.portfolioGainLossCents).toBe(
      expectedPortfolio.kpis.gainLossCents,
    );
    expect(snapshot.kpis.portfolioGainLossCents).toBe(500_000);
    expect(snapshot.kpis.portfolioGainLossRatio).toBeCloseTo(
      500_000 / 2_700_000,
      10,
    );
    expect(snapshot.kpis.monthlySavingsCents).toBe(300_000); // 450k - 150k
    expect(snapshot.kpis.savingsRateRatio).toBeCloseTo(300_000 / 450_000, 10);
    expect(snapshot.kpis.savingsReferenceMonth).toBe("2026-06");
    expect(snapshot.kpis.isSavingsMonthClosed).toBe(false);

    // Serie histórica sin ceros previos (solo 2026-04, 2026-05, 2026-06)
    expect(snapshot.netWorthHistory).toEqual([
      {
        yearMonth: "2026-04",
        liquidityCents: 1_700_000,
        portfolioCents: 2_650_000,
        netWorthCents: 4_350_000,
        isEstimated: false,
      },
      {
        yearMonth: "2026-05",
        liquidityCents: 1_700_000,
        portfolioCents: 3_000_000,
        netWorthCents: 4_700_000,
        isEstimated: true,
      },
      {
        yearMonth: "2026-06",
        liquidityCents: 2_000_000,
        portfolioCents: 3_200_000,
        netWorthCents: 5_200_000,
        isEstimated: true,
      },
    ]);

    // Distribución patrimonial a 2026-06 (total = 5_200k)
    // byAssetType: fund 2_600k (50%), liquidity 2_000k, etf 600k
    // byInstitution: MyInvestor = savings(1_050k) + fund(2_600k) = 3_650k; ING = 950k; Trade Republic = 600k
    expect(snapshot.distribution.totalPositiveAssetsCents).toBe(5_200_000);
    expect(
      snapshot.distribution.byAssetType.map((s) => [s.key, s.amountCents]),
    ).toEqual([
      ["fund", 2_600_000],
      ["liquidity", 2_000_000],
      ["etf", 600_000],
    ]);
    expect(
      snapshot.distribution.byInstitution.map((s) => [s.key, s.amountCents]),
    ).toEqual([
      ["MyInvestor", 3_650_000],
      ["ING", 950_000],
      ["Trade Republic", 600_000],
    ]);

    // Pulso de objetivos: 5 totales, top 4 priorizando behind/exceeded antes que ahead/on_track, excluyendo completed
    expect(snapshot.goalsPulse.year).toBe(2026);
    expect(snapshot.goalsPulse.totalGoalsCount).toBe(5);
    expect(snapshot.goalsPulse.topGoals).toHaveLength(4);
    expect(snapshot.goalsPulse.topGoals.map((g) => g.id)).toEqual([
      goalBehind.id,
      goalExceeded.id,
      goalAhead.id,
      goalOnTrack.id,
    ]);
    expect(
      snapshot.goalsPulse.topGoals.some((g) => g.id === goalCompleted.id),
    ).toBe(false);

    // Resumen de cuentas: solo activas (sin archived), ordenadas por closingBalanceCents DESC
    expect(snapshot.accountsSummary).toEqual([
      {
        accountId: savings.id,
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        closingBalanceCents: 1_050_000,
        isClosed: false,
      },
      {
        accountId: checking.id,
        name: "Cuenta Nómina",
        institution: "ING",
        type: "checking",
        closingBalanceCents: 950_000,
        isClosed: false,
      },
    ]);

    // Verificar operación 100% de solo lectura
    expect(
      await container.repositories.monthlyFlows.findAll(USER_ID),
    ).toHaveLength(flowsBefore.length);
    expect(
      await container.repositories.valuations.findAll(USER_ID),
    ).toHaveLength(valsBefore.length);

    // Ahora cerramos 2026-05 -> pendingCloseMonth debe pasar a null
    await container.useCases.monthlyClose.execute.execute(USER_ID, {
      yearMonth: "2026-05",
      flows: [
        {
          accountId: checking.id,
          incomeCents: 300_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        },
        {
          accountId: savings.id,
          incomeCents: 0,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        { vehicleId: fund.id, totalValueCents: 2_400_000 },
        { vehicleId: etf.id, totalValueCents: 600_000 },
      ],
    });

    const afterClose =
      await container.useCases.dashboard.getSnapshot.execute(USER_ID);
    expect(afterClose.pendingCloseMonth).toBeNull();
    expect(afterClose.netWorthHistory[1]?.isEstimated).toBe(false);
  });

  it("resuelve KPI 4 de ahorro con fallback al último mes cerrado cuando asOfMonth aún no tiene flujos", async () => {
    const acc = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Nómina",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 500_000,
      startMonth: "2026-04",
    });

    // Sin ningún flujo todavía -> 0 y savingsReferenceMonth = null
    const noFlows =
      await container.useCases.dashboard.getSnapshot.execute(USER_ID);
    expect(noFlows.kpis.monthlySavingsCents).toBe(0);
    expect(noFlows.kpis.savingsRateRatio).toBeNull();
    expect(noFlows.kpis.savingsReferenceMonth).toBeNull();
    expect(noFlows.kpis.isSavingsMonthClosed).toBe(false);

    // Cerrar 2026-04 con ingreso 500k, gasto 200k -> ahorro 300k (60%)
    await container.useCases.monthlyClose.execute.execute(USER_ID, {
      yearMonth: "2026-04",
      flows: [
        {
          accountId: acc.id,
          incomeCents: 500_000,
          expenseCents: 200_000,
          adjustmentCents: 0,
        },
      ],
      valuations: [],
    });

    // Guardar borrador sin cerrar en 2026-05 (no es mes cerrado ni asOfMonth)
    await container.useCases.monthlyFlows.upsert.execute(
      USER_ID,
      acc.id,
      "2026-05",
      { incomeCents: 100_000, expenseCents: 90_000, adjustmentCents: 0 },
    );

    const fallback =
      await container.useCases.dashboard.getSnapshot.execute(USER_ID);
    expect(fallback.kpis.savingsReferenceMonth).toBe("2026-04");
    expect(fallback.kpis.isSavingsMonthClosed).toBe(true);
    expect(fallback.kpis.monthlySavingsCents).toBe(300_000);
    expect(fallback.kpis.savingsRateRatio).toBeCloseTo(0.6, 10);
  });

  it("respeta rangos 6m/1y/all, omite MoM sin historial previo y maneja cuentas en descubierto y solo vehículos", async () => {
    // 1. Historial largo de 18 meses (2025-01 .. 2026-06)
    await container.useCases.accounts.create.execute(USER_ID, {
      name: "Histórica",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2025-01",
    });

    const snap6m = await container.useCases.dashboard.getSnapshot.execute(
      USER_ID,
      { range: "6m" },
    );
    const snap1y = await container.useCases.dashboard.getSnapshot.execute(
      USER_ID,
      { range: "1y" },
    );
    const snapAll = await container.useCases.dashboard.getSnapshot.execute(
      USER_ID,
      { range: "all" },
    );

    expect(snap6m.netWorthHistory).toHaveLength(6);
    expect(snap6m.netWorthHistory[0]?.yearMonth).toBe("2026-01");
    expect(snap6m.netWorthHistory[5]?.yearMonth).toBe("2026-06");

    expect(snap1y.netWorthHistory).toHaveLength(12);
    expect(snap1y.netWorthHistory[0]?.yearMonth).toBe("2025-07");

    expect(snapAll.netWorthHistory).toHaveLength(18);
    expect(snapAll.netWorthHistory[0]?.yearMonth).toBe("2025-01");

    // 2. Usuario nuevo que empieza exactamente en asOfMonth (2026-06) con descubierto + vehículo positivo
    const USER_NEW = "user-new";
    const overdraftAcc = await container.useCases.accounts.create.execute(
      USER_NEW,
      {
        name: "Cuenta Descubierto",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: -100_000,
        startMonth: "2026-06",
      },
    );
    expect(overdraftAcc.initialBalanceCents).toBe(-100_000);
    await container.useCases.vehicles.create.execute(USER_NEW, {
      name: "ETF Único",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2026-06",
    });

    const newSnap =
      await container.useCases.dashboard.getSnapshot.execute(USER_NEW);
    expect(newSnap.kpis.netWorthMoMDeltaCents).toBeNull();
    expect(newSnap.kpis.netWorthMoMDeltaRatio).toBeNull();
    expect(newSnap.kpis.liquidityShareRatio).toBeNull();
    expect(newSnap.kpis.netWorthCents).toBe(400_000);
    expect(newSnap.pendingCloseMonth).toBeNull();
    expect(newSnap.distribution.totalPositiveAssetsCents).toBe(500_000);
    expect(newSnap.distribution.byAssetType).toEqual([
      {
        key: "etf",
        label: "ETFs",
        amountCents: 500_000,
        shareRatio: 1,
      },
    ]);

    // 3. Usuario con solo vehículos: sin valoración en 2026-05 -> cierre pendiente; tras valorar 2026-05 y 2026-06 -> no estimado ni cierre pendiente
    const USER_VEH_ONLY = "user-veh-only";
    const veh = await container.useCases.vehicles.create.execute(
      USER_VEH_ONLY,
      {
        name: "Fondo Único",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-05",
      },
    );

    const vehOnlyUnvaluedSnap =
      await container.useCases.dashboard.getSnapshot.execute(USER_VEH_ONLY);
    expect(vehOnlyUnvaluedSnap.kpis.hasEstimatedValues).toBe(true);
    expect(vehOnlyUnvaluedSnap.pendingCloseMonth).toBe("2026-05");

    await container.useCases.valuations.upsert.execute(
      USER_VEH_ONLY,
      veh.id,
      "2026-05",
      { totalValueCents: 1_100_000 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_VEH_ONLY,
      veh.id,
      "2026-06",
      { totalValueCents: 1_210_000 },
    );

    const vehOnlySnap =
      await container.useCases.dashboard.getSnapshot.execute(USER_VEH_ONLY);
    expect(vehOnlySnap.kpis.hasEstimatedValues).toBe(false);
    expect(vehOnlySnap.pendingCloseMonth).toBeNull();
    expect(vehOnlySnap.kpis.netWorthMoMDeltaCents).toBe(110_000);
    expect(vehOnlySnap.kpis.netWorthMoMDeltaRatio).toBeCloseTo(0.1, 10);
  });
});
