import { describe, expect, it } from "vitest";
import {
  createRetirementScenario,
  type CashFlowEvent,
  type CreateRetirementScenarioParams,
} from "@/domain/entities/RetirementScenario";
import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_RETIREMENT_EVENTS_PER_SCENARIO } from "@/shared/contracts/retirement.contract";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";
const VALID_UUID_3 = "33333333-3333-4333-8333-333333333333";

function buildValidEvent(overrides: Partial<CashFlowEvent> = {}): CashFlowEvent {
  return {
    id: VALID_UUID_2,
    name: "Convenio Especial SS",
    kind: "expense",
    frequency: "monthly",
    templateKey: "ss_special_agreement",
    amountCents: 45_000,
    startAge: 60,
    endAge: 65,
    isInflationIndexed: true,
    ...overrides,
  };
}

function buildValidParams(
  overrides: Partial<CreateRetirementScenarioParams> = {},
): CreateRetirementScenarioParams {
  return {
    id: VALID_UUID_1,
    userId: "local-user",
    name: "Retiro 58 con convenio",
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
    events: [buildValidEvent()],
    nowIso: "2026-04-19T10:00:00.000Z",
    ...overrides,
  };
}

describe("RetirementScenario entity", () => {
  it("crea un escenario válido recortando texto y normalizando -0", () => {
    const scenario = createRetirementScenario(
      buildValidParams({
        name: "  Retiro 58 con convenio  ",
        monthlyContributionCents: -0,
        publicPensionMonthlyNetCents: -0,
        withdrawalTaxRateBps: -0,
        referenceInflationBps: -0,
        events: [buildValidEvent({ name: "  Convenio Especial SS  " })],
      }),
    );

    expect(scenario.name).toBe("Retiro 58 con convenio");
    expect(Object.is(scenario.monthlyContributionCents, 0)).toBe(true);
    expect(Object.is(scenario.publicPensionMonthlyNetCents, 0)).toBe(true);
    expect(Object.is(scenario.withdrawalTaxRateBps, 0)).toBe(true);
    expect(Object.is(scenario.referenceInflationBps, 0)).toBe(true);
    expect(scenario.events[0]?.name).toBe("Convenio Especial SS");
    expect(scenario.createdAt).toBe("2026-04-19T10:00:00.000Z");
    expect(scenario.updatedAt).toBe("2026-04-19T10:00:00.000Z");
  });

  it("permite perfil custom con customRealReturnBps en [-500, 1500] y eventos one_time", () => {
    const scenario = createRetirementScenario(
      buildValidParams({
        marketProfile: "custom",
        customRealReturnBps: -0,
        initialLiquidCapitalCents: 25_000_000,
        includeIlliquidAssets: true,
        events: [
          buildValidEvent({
            id: VALID_UUID_3,
            name: "Indemnización puntual",
            kind: "income",
            frequency: "one_time",
            templateKey: "lump_sum",
            amountCents: 4_500_000,
            startAge: 58,
            endAge: null,
            isInflationIndexed: false,
          }),
        ],
      }),
    );

    expect(scenario.marketProfile).toBe("custom");
    expect(Object.is(scenario.customRealReturnBps, 0)).toBe(true);
    expect(scenario.initialLiquidCapitalCents).toBe(25_000_000);
    expect(scenario.events[0]?.endAge).toBeNull();
  });

  it("rechaza nombres vacíos o > 80 caracteres", () => {
    expect(() =>
      createRetirementScenario(buildValidParams({ name: "   " })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ name: "A".repeat(81) })),
    ).toThrow(ValidationError);
  });

  it("valida los invariantes de edades (currentAge, targetRetirementAge, horizonAge, publicPensionStartAge)", () => {
    expect(() =>
      createRetirementScenario(buildValidParams({ currentAge: 17 })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ currentAge: 91, targetRetirementAge: 92 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ currentAge: 55, targetRetirementAge: 54 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ targetRetirementAge: 96, horizonAge: 100 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ targetRetirementAge: 65, horizonAge: 65 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ horizonAge: 111 })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ publicPensionStartAge: 54 })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ publicPensionStartAge: 81 })),
    ).toThrow(ValidationError);
  });

  it("valida importes monetarios enteros, fiscalidad e inflación", () => {
    expect(() =>
      createRetirementScenario(
        buildValidParams({ initialLiquidCapitalCents: -1 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ monthlyContributionCents: -100 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ monthlyRetirementExpenseCents: 0 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({ monthlyRetirementExpenseCents: 1200.5 }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ withdrawalTaxRateBps: 5001 })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(buildValidParams({ referenceInflationBps: 1001 })),
    ).toThrow(ValidationError);
  });

  it("exige customRealReturnBps en perfil custom y null en el resto de perfiles", () => {
    expect(() =>
      createRetirementScenario(
        buildValidParams({
          marketProfile: "custom",
          customRealReturnBps: null,
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          marketProfile: "custom",
          customRealReturnBps: -501,
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          marketProfile: "custom",
          customRealReturnBps: 1501,
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          marketProfile: "base",
          customRealReturnBps: 350,
        }),
      ),
    ).toThrow(ValidationError);
  });

  it("valida límites y coherencia de eventos puente (máx. 30, IDs únicos, endAge y startAge <= horizonAge)", () => {
    const tooManyEvents = Array.from(
      { length: MAX_RETIREMENT_EVENTS_PER_SCENARIO + 1 },
      (_, idx) =>
        buildValidEvent({
          id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
          name: `Evento ${idx + 1}`,
        }),
    );
    expect(() =>
      createRetirementScenario(buildValidParams({ events: tooManyEvents })),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          events: [buildValidEvent(), buildValidEvent()],
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          events: [
            buildValidEvent({
              frequency: "one_time",
              startAge: 60,
              endAge: 62,
            }),
          ],
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          events: [
            buildValidEvent({
              frequency: "monthly",
              startAge: 62,
              endAge: null,
            }),
          ],
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          events: [
            buildValidEvent({
              frequency: "monthly",
              startAge: 65,
              endAge: 64,
            }),
          ],
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          horizonAge: 92,
          events: [
            buildValidEvent({
              frequency: "one_time",
              startAge: 93,
              endAge: null,
            }),
          ],
        }),
      ),
    ).toThrow(ValidationError);

    expect(() =>
      createRetirementScenario(
        buildValidParams({
          events: [buildValidEvent({ amountCents: 0 })],
        }),
      ),
    ).toThrow(ValidationError);
  });
});
