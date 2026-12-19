import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GetPortfolioOverviewUseCase } from "@/application/use-cases/vehicles/GetPortfolioOverview";
import { GetVehicleDetailUseCase } from "@/application/use-cases/vehicles/GetVehicleDetail";
import { NotFoundError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_ID = "user-portfolio-s13";
const OTHER_USER_ID = "other-user-s13";

describe("Casos de uso de Cartera (S13 — SQLite :memory: con migraciones reales)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let getPortfolioOverview: GetPortfolioOverviewUseCase;
  let getVehicleDetail: GetVehicleDetailUseCase;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    getPortfolioOverview = new GetPortfolioOverviewUseCase(
      container.repositories.vehicles,
      container.repositories.valuations,
      container.repositories.transactions,
      clock,
    );
    getVehicleDetail = new GetVehicleDetailUseCase(
      container.repositories.vehicles,
      container.repositories.valuations,
      container.repositories.transactions,
      clock,
    );
  });

  afterEach(async () => {
    await container.close();
  });

  it("usa clock.currentYearMonth() por defecto y devuelve cartera vacía limpia cuando no hay vehículos", async () => {
    const overview = await getPortfolioOverview.execute(USER_ID);

    expect(overview).toEqual({
      asOfMonth: "2026-11",
      range: "1y",
      kpis: {
        totalValueCents: 0,
        netContributedCents: 0,
        gainLossCents: 0,
        gainLossRatio: null,
        hasEstimatedPositions: false,
      },
      positions: [],
      portfolioHistory: [],
    });
  });

  it("calcula cartera global con traspasos neutros, venta total archivada, carry-forward e aislamiento estricto por userId", async () => {
    // Cuenta bancaria del usuario
    const checking = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Nómina",
      institution: "ING",
      type: "checking",
      initialBalanceCents: 500_000,
      startMonth: "2026-09",
    });

    // Vehículo A (activo) y Vehículo B (se traspasa y luego se vende totalmente)
    const fundA = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-09",
    });
    const fundB = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "iShares MSCI Europe",
      isinOrTicker: "IE00B4K48X80",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: "2026-09",
    });

    // Vehículo de otro usuario (NO debe contaminar cálculos ni weightRatio)
    const foreignFund = await container.useCases.vehicles.create.execute(
      OTHER_USER_ID,
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "BBVA",
        initialValueCents: 900_000,
        startMonth: "2026-09",
      },
    );
    await container.useCases.valuations.upsert.execute(
      OTHER_USER_ID,
      foreignFund.id,
      "2026-11",
      { totalValueCents: 950_000 },
    );

    // Septiembre: compra en A (+50k) y traspaso A -> B (40k)
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-09-10",
      type: "buy",
      sourceAccountId: checking.id,
      targetVehicleId: fundA.id,
      amountCents: 50_000,
    });
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-09-20",
      type: "switch",
      sourceVehicleId: fundA.id,
      targetVehicleId: fundB.id,
      amountCents: 40_000,
    });

    // Valoraciones septiembre
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fundA.id,
      "2026-09",
      { totalValueCents: 115_000 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fundB.id,
      "2026-09",
      { totalValueCents: 42_000 },
    );

    // Octubre: venta total de B por 45k (archivado + valoración 0€ automática)
    clock.setIso("2026-10-20T12:00:00.000Z");
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2026-10-20",
      type: "sell",
      sourceVehicleId: fundB.id,
      targetAccountId: checking.id,
      amountCents: 45_000,
      isFullLiquidation: true,
    });

    // Valoración octubre de A (125k); en noviembre NO se valora A (carry-forward -> estimado)
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fundA.id,
      "2026-10",
      { totalValueCents: 125_000 },
    );

    clock.setIso("2026-11-15T10:00:00.000Z");

    // 1. Overview sin archivados
    const overview = await getPortfolioOverview.execute(USER_ID, {
      range: "all",
      includeArchived: false,
    });

    // Global en 2026-11:
    // totalValue = A(125k carry-forward) + B(0) = 125_000
    // netContributed = initial(100k+0) + buy(50k) - sell(45k) = 105_000 (switch 40k neutro!)
    // gainLoss = 125k - 105k = +20_000 (+15k en A + 5k realizado en B)
    expect(overview.asOfMonth).toBe("2026-11");
    expect(overview.kpis).toEqual({
      totalValueCents: 125_000,
      netContributedCents: 105_000,
      gainLossCents: 20_000,
      gainLossRatio: 20_000 / 105_000,
      hasEstimatedPositions: true,
    });
    expect(overview.positions).toHaveLength(1);
    expect(overview.positions[0]).toMatchObject({
      currentValueCents: 125_000,
      netContributedCents: 110_000, // 100k + 50k - 40k(switch)
      gainLossCents: 15_000,
      weightRatio: 1,
      isEstimated: true,
      lastValuationMonth: "2026-10",
    });

    // 2. Overview con archivados muestra B al final
    const overviewWithArchived = await getPortfolioOverview.execute(USER_ID, {
      range: "all",
      includeArchived: true,
    });
    expect(overviewWithArchived.positions.map((p) => p.vehicle.id)).toEqual([
      fundA.id,
      fundB.id,
    ]);
    expect(overviewWithArchived.positions[1]).toMatchObject({
      currentValueCents: 0,
      netContributedCents: -5_000, // 0 + 40k(switch) - 45k(sell)
      gainLossCents: 5_000,
      gainLossRatio: null,
      weightRatio: 0,
    });

    // 3. Ficha individual de A: weightRatio calculado contra el resto de la cartera del usuario (1.0)
    const detailA = await getVehicleDetail.execute(USER_ID, fundA.id, {
      range: "all",
    });
    expect(detailA.asOfMonth).toBe("2026-11");
    expect(detailA.position).toMatchObject({
      currentValueCents: 125_000,
      netContributedCents: 110_000,
      gainLossCents: 15_000,
      weightRatio: 1,
      isEstimated: true,
    });
    expect(detailA.vehicleHistory.map((p) => p.yearMonth)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(detailA.vehicleHistory.map((p) => p.monthlyChangeCents)).toEqual([
      null, 10_000, 0,
    ]);
    expect(detailA.valuations.map((v) => v.yearMonth)).toEqual([
      "2026-10",
      "2026-09",
    ]);
    // Transacciones enriquecidas con nombres
    expect(detailA.transactions).toHaveLength(2);
    expect(detailA.transactions[0]).toMatchObject({
      type: "switch",
      sourceVehicleName: "Vanguard Global Stock",
      targetVehicleName: "iShares MSCI Europe",
    });
    expect(detailA.transactions[1]).toMatchObject({
      type: "buy",
      sourceAccountName: "Cuenta Nómina",
      targetVehicleName: "Vanguard Global Stock",
    });
  });

  it("calcula weightRatio relativo real en GetVehicleDetail cuando coexisten múltiples vehículos activos", async () => {
    const fundA = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Fondo A",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 60_000,
      startMonth: "2026-09",
    });
    const fundB = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Fondo B",
      type: "etf",
      institution: "Indexa",
      initialValueCents: 40_000,
      startMonth: "2026-09",
    });

    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fundA.id,
      "2026-11",
      { totalValueCents: 75_000 },
    );
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      fundB.id,
      "2026-11",
      { totalValueCents: 25_000 },
    );

    const detailA = await getVehicleDetail.execute(USER_ID, fundA.id);
    const detailB = await getVehicleDetail.execute(USER_ID, fundB.id);

    expect(detailA.position.weightRatio).toBeCloseTo(0.75, 10);
    expect(detailB.position.weightRatio).toBeCloseTo(0.25, 10);
  });

  it("lanza NotFoundError en GetVehicleDetail si el vehículo no existe o pertenece a otro usuario", async () => {
    const foreignFund = await container.useCases.vehicles.create.execute(
      OTHER_USER_ID,
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "ING",
        initialValueCents: 50_000,
        startMonth: "2026-09",
      },
    );

    await expect(
      getVehicleDetail.execute(
        USER_ID,
        "11111111-1111-4111-8111-111111111111",
      ),
    ).rejects.toThrow(NotFoundError);

    await expect(
      getVehicleDetail.execute(USER_ID, foreignFund.id),
    ).rejects.toThrow(NotFoundError);
  });
});
