import { describe, expect, it } from "vitest";
import {
  archiveVehicle,
  createVehicle,
  unarchiveVehicle,
  updateVehicle,
} from "@/domain/entities/Vehicle";
import {
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";

describe("Vehicle entity — factorías y reglas puras de dominio", () => {
  const NOW = "2026-03-01T10:00:00.000Z";
  const LATER = "2026-03-15T12:30:00.000Z";

  it("crea un vehículo válido normalizando isinOrTicker a mayúsculas y gestionando infoUpdatedAt", () => {
    const withInfo = createVehicle({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "  Vanguard Global Stock  ",
      isinOrTicker: "  ie00b03hcz61  ",
      yahooTicker: "  0p00000rqc.f  ",
      type: "fund",
      institution: "  MyInvestor  ",
      initialValueCents: 100_000,
      startMonth: "2026-01",
      infoUnits: "10.25",
      infoUnitPriceCents: 5_000,
      nowIso: NOW,
    });

    expect(withInfo).toEqual({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-01",
      infoUnits: "10.25",
      infoUnitPriceCents: 5_000,
      infoUpdatedAt: NOW,
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const withoutInfo = createVehicle({
      id: "550e8400-e29b-41d4-a716-446655440001",
      userId: "user-1",
      name: "Plan Pensiones",
      isinOrTicker: "   ",
      type: "pension_plan",
      institution: "Indexa",
      initialValueCents: 0,
      startMonth: "2026-02",
      infoUnits: null,
      infoUnitPriceCents: null,
      nowIso: NOW,
    });

    expect(withoutInfo.isinOrTicker).toBeNull();
    expect(withoutInfo.yahooTicker).toBeNull();
    expect(withoutInfo.infoUpdatedAt).toBeNull();

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440002",
        userId: "user-1",
        name: "Bad Yahoo",
        yahooTicker: "https://evil.com/vwce",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    const updatedYahoo = updateVehicle(
      withInfo,
      { yahooTicker: "  vwce.de " },
      LATER,
    );
    expect(updatedYahoo.yahooTicker).toBe("VWCE.DE");
    const clearedYahoo = updateVehicle(updatedYahoo, { yahooTicker: "" }, LATER);
    expect(clearedYahoo.yahooTicker).toBeNull();
  });

  it("rechaza initialValueCents negativo, name vacío o >100 chars, startMonth inválido e infoUnits inválidas", () => {
    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Fondo",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: -1,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "   ",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "a".repeat(101),
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Fondo",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-13",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Fondo",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
        infoUnits: "-5",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);
  });

  it("actualiza campos informativos sin alterar initialValueCents y limpia infoUpdatedAt cuando ambos son null", () => {
    const base = createVehicle({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "MSCI World",
      isinOrTicker: "ie00b4l5y983",
      type: "etf",
      institution: "Trade Republic",
      initialValueCents: 200_000,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    const withInfo = updateVehicle(
      base,
      { infoUnits: "20", infoUnitPriceCents: 9_500 },
      LATER,
    );
    expect(withInfo.initialValueCents).toBe(200_000);
    expect(withInfo.infoUnits).toBe("20");
    expect(withInfo.infoUnitPriceCents).toBe(9_500);
    expect(withInfo.infoUpdatedAt).toBe(LATER);

    const cleared = updateVehicle(
      withInfo,
      { infoUnits: null, infoUnitPriceCents: null },
      "2026-04-01T00:00:00.000Z",
    );
    expect(cleared.infoUnits).toBeNull();
    expect(cleared.infoUnitPriceCents).toBeNull();
    expect(cleared.infoUpdatedAt).toBeNull();

    expect(() => updateVehicle(base, {}, LATER)).toThrow(ValidationError);
  });

  it("gestiona bucketKey y kidRiskLevel (0..7) sin alterar infoUpdatedAt y rechaza valores inválidos", () => {
    const vehicle = createVehicle({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-01",
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      nowIso: NOW,
    });

    expect(vehicle.bucketKey).toBe("liquid_growth");
    expect(vehicle.kidRiskLevel).toBe(4);
    expect(vehicle.infoUpdatedAt).toBeNull();

    const updated = updateVehicle(
      vehicle,
      { bucketKey: "alternatives_illiquid", kidRiskLevel: 6 },
      LATER,
    );
    expect(updated.bucketKey).toBe("alternatives_illiquid");
    expect(updated.kidRiskLevel).toBe(6);
    expect(updated.infoUpdatedAt).toBeNull();
    expect(updated.updatedAt).toBe(LATER);

    const cleared = updateVehicle(
      updated,
      { bucketKey: null, kidRiskLevel: null },
      "2026-04-01T00:00:00.000Z",
    );
    expect(cleared.bucketKey).toBeNull();
    expect(cleared.kidRiskLevel).toBeNull();

    expect(() =>
      createVehicle({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Fondo",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
        kidRiskLevel: 8,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      updateVehicle(vehicle, { kidRiskLevel: -1 }, LATER),
    ).toThrow(ValidationError);
  });

  it("impone Zero-Balance Gate al archivar y soporta idempotencia en archivar/desarchivar", () => {
    const vehicle = createVehicle({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "ETF S&P 500",
      isinOrTicker: "SPY",
      type: "etf",
      institution: "Interactive Brokers",
      initialValueCents: 0,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    try {
      archiveVehicle(vehicle, Money.fromCents(1_000), LATER);
      expect.unreachable("Debe lanzar ZeroBalanceRequiredError");
    } catch (error) {
      expect(error).toBeInstanceOf(ZeroBalanceRequiredError);
      expect((error as ZeroBalanceRequiredError).code).toBe(
        "ZERO_BALANCE_REQUIRED",
      );
      expect((error as ZeroBalanceRequiredError).details).toEqual({
        currentValueCents: 1_000,
      });
    }

    const archived = archiveVehicle(vehicle, Money.zero(), LATER);
    expect(archived.archivedAt).toBe(LATER);
    expect(archiveVehicle(archived, Money.zero(), "2026-05-01T00:00:00.000Z")).toEqual(
      archived,
    );

    const unarchived = unarchiveVehicle(archived, "2026-05-01T00:00:00.000Z");
    expect(unarchived.archivedAt).toBeNull();
    expect(
      unarchiveVehicle(unarchived, "2026-06-01T00:00:00.000Z"),
    ).toEqual(unarchived);
  });
});
